import express from 'express'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { validatePost } from './validate.js'
import { checkPassword, makeToken, verifyToken, makeThrottle } from './auth.js'
import { registerFeedback } from './feedback.js'

const PUBLIC_FIELDS = { _id: 0, status: 0 }

export function createApp({ db, config: cfg, rebuilder }) {
  const config = { publicOrigins: ['https://blog.buildwithkulshresth.com'], ...cfg }
  const posts = db.collection('posts')
  const revisions = db.collection('revisions')
  const throttle = makeThrottle()
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', 1)
  app.use(express.json({ limit: '2mb' }))
  app.use((_req, res, next) => { res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'X-Robots-Tag': 'noindex' }); next() })

  // Public reads are open to any origin. Admin calls only from the site and local dev.
  app.use((req, res, next) => {
    const origin = req.headers.origin
    const isAdmin = req.path.startsWith('/v1/admin')
    const isFeedback = /^\/v1\/posts\/[^/]+\/feedback$/.test(req.path) // reader reactions: only the blog origin may call these
    if (isFeedback) { if (origin && config.publicOrigins.includes(origin)) res.set({ 'Access-Control-Allow-Origin': origin, Vary: 'Origin' }) }
    else if (!isAdmin) res.set('Access-Control-Allow-Origin', '*')
    else if (origin && config.adminOrigins.includes(origin)) res.set({ 'Access-Control-Allow-Origin': origin, Vary: 'Origin' })
    res.set({ 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS' })
    if (req.method === 'OPTIONS') return res.sendStatus(204)
    next()
  })

  app.get('/health', (_req, res) => res.json({ ok: true }))

  // ---- public ----
  app.get('/v1/posts', async (_req, res) => {
    const list = await posts.find({ status: 'published' }, { projection: PUBLIC_FIELDS }).sort({ datePublished: -1, slug: 1 }).toArray()
    res.set('Cache-Control', 'public, max-age=60').json({ count: list.length, posts: list })
  })
  app.get('/v1/posts/:slug', async (req, res) => {
    const p = await posts.findOne({ slug: req.params.slug, status: 'published' }, { projection: PUBLIC_FIELDS })
    if (!p) return res.status(404).json({ error: 'not found' })
    res.set('Cache-Control', 'public, max-age=60').json(p)
  })

  // ---- admin ----
  app.post('/v1/admin/login', (req, res) => {
    const ip = req.ip
    if (throttle.blocked(ip)) return res.status(429).json({ error: 'too many attempts, try again later' })
    if (!checkPassword(req.body?.password, config.adminPasswordHash)) {
      throttle.fail(ip)
      return res.status(401).json({ error: 'wrong password' })
    }
    throttle.clear(ip)
    res.json({ token: makeToken(config.tokenSecret) })
  })

  const guard = (req, res, next) => {
    const t = (req.headers.authorization || '').replace(/^Bearer /, '')
    if (!verifyToken(t, config.tokenSecret)) return res.status(401).json({ error: 'sign in required' })
    next()
  }
  app.use('/v1/admin', (req, res, next) => (req.path === '/login' ? next() : guard(req, res, next)))

  registerFeedback(app, { db, config }) // public /v1/posts/:slug/feedback + admin /v1/admin/feedback (after the guard above)

  app.get('/v1/admin/posts', async (_req, res) => {
    const list = await posts.find({}, { projection: { _id: 0 } }).sort({ dateModified: -1, slug: 1 }).toArray()
    res.json({ count: list.length, posts: list })
  })
  app.get('/v1/admin/posts/:slug', async (req, res) => {
    const p = await posts.findOne({ slug: req.params.slug }, { projection: { _id: 0 } })
    return p ? res.json(p) : res.status(404).json({ error: 'not found' })
  })

  async function save(req, res, slug) {
    const { errors, post } = validatePost(req.body, { slugFromPath: slug })
    if (errors.length) return res.status(400).json({ error: 'invalid post', details: errors })
    const old = await posts.findOne({ slug: post.slug })
    if (old && !slug) return res.status(409).json({ error: 'a post with this slug already exists' })
    if (!old && slug) return res.status(404).json({ error: 'not found' })
    if (old) {
      const { _id, ...prev } = old
      await revisions.insertOne({ slug: post.slug, savedAt: new Date(), post: prev })
    }
    await posts.replaceOne({ slug: post.slug }, post, { upsert: true })
    res.status(old ? 200 : 201).json(post)
  }
  app.post('/v1/admin/posts', (req, res) => save(req, res, null))
  app.put('/v1/admin/posts/:slug', (req, res) => save(req, res, req.params.slug))

  app.delete('/v1/admin/posts/:slug', async (req, res) => {
    const old = await posts.findOne({ slug: req.params.slug })
    if (!old) return res.status(404).json({ error: 'not found' })
    const { _id, ...prev } = old
    await revisions.insertOne({ slug: prev.slug, savedAt: new Date(), deleted: true, post: prev })
    await posts.deleteOne({ slug: req.params.slug })
    res.json({ deleted: req.params.slug })
  })
  app.get('/v1/admin/posts/:slug/revisions', async (req, res) => {
    const list = await revisions.find({ slug: req.params.slug }, { projection: { _id: 0 } }).sort({ savedAt: -1 }).limit(30).toArray()
    res.json({ revisions: list })
  })

  app.get('/v1/admin/rebuild', (_req, res) => res.json({ ...rebuilder.state(), log: rebuilder.tail() }))
  app.post('/v1/admin/rebuild', (_req, res) => {
    const r = rebuilder.start()
    res.status(r.ok ? 202 : 409).json(r.ok ? { started: true } : { error: r.reason })
  })

  app.use('/v1', (_req, res) => res.status(404).json({ error: 'not found' }))

  // The editor (web/dist) is served from the same origin, so the browser needs no CORS for admin calls.
  const index = config.webDir && path.join(config.webDir, 'index.html')
  if (index && existsSync(index)) {
    app.use(express.static(config.webDir, { index: false }))
    app.get(/^\/(?!v1\/|health$).*/, (_req, res) => res.set('Cache-Control', 'no-cache').sendFile(index))
  }

  app.use((err, _req, res, _next) => {
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'invalid JSON' })
    console.error(err)
    res.status(500).json({ error: 'server error' })
  })
  return app
}
