// Reader reactions + optional name/note ("feedback") for blog posts.
// One record per visitor per post. The visitor key is an HMAC of IP + user agent (never the raw IP), so a reader
// can change their reaction but not stack votes. Counts are public at once; a name or note is shown publicly
// only after the admin approves it. Everything a visitor types is stored as plain text and rendered with textContent.
import { createHmac } from 'node:crypto'
import { ObjectId } from 'mongodb'
import { makeThrottle } from './auth.js'

export const KINDS = ['useful', 'love', 'learned']
const NAME_MAX = 40
const NOTE_MAX = 500
const MIN_FILL_MS = 1500 // a human needs more than this to type a note; scripts submit instantly
const LINK = /https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|ru|cn|xyz|top|shop|biz|info|co)\b/i

const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)

/** Pure: validate a visitor submission. Returns { error } or { kind, name, note }. */
export function parseSubmission(body) {
  if (!body || typeof body !== 'object') return { error: 'invalid request' }
  if (!KINDS.includes(body.kind)) return { error: 'pick a reaction' }
  const name = clean(body.name, NAME_MAX)
  const note = clean(body.note, NOTE_MAX)
  if (note && !name) return { error: 'add your name with the note' }
  if (name && LINK.test(name)) return { error: 'names cannot contain links' }
  if (note && LINK.test(note)) return { error: 'links are not allowed in notes' }
  return { kind: body.kind, name, note }
}

export function registerFeedback(app, { db, config }) {
  const posts = db.collection('posts')
  const col = db.collection('feedback')
  const throttle = makeThrottle(20, 10 * 60 * 1000) // 20 writes / 10 min / IP
  const ipOf = (req) => (config.trustCfIp && req.headers['cf-connecting-ip']) || req.ip
  const visitor = (req) => createHmac('sha256', config.tokenSecret).update(`${ipOf(req)}|${req.headers['user-agent'] || ''}`).digest('hex').slice(0, 32)
  const originOk = (req) => !req.headers.origin || config.publicOrigins.includes(req.headers.origin)
  const published = (slug) => posts.findOne({ slug, status: 'published' }, { projection: { slug: 1 } })

  async function summary(slug) {
    const rows = await col.aggregate([{ $match: { slug } }, { $group: { _id: '$kind', n: { $sum: 1 } } }]).toArray()
    const counts = Object.fromEntries(KINDS.map((k) => [k, 0]))
    for (const r of rows) if (r._id in counts) counts[r._id] = r.n
    const notes = await col.find({ slug, status: 'approved' }, { projection: { _id: 0, name: 1, note: 1, kind: 1, createdAt: 1 } })
      .sort({ createdAt: -1 }).limit(50).toArray()
    return { counts, notes: notes.map((n) => ({ name: n.name, note: n.note, kind: n.kind, at: n.createdAt })) }
  }

  // ---- public ----
  app.get('/v1/posts/:slug/feedback', async (req, res) => {
    if (!(await published(req.params.slug))) return res.status(404).json({ error: 'not found' })
    res.set('Cache-Control', 'public, max-age=15').json(await summary(req.params.slug))
  })

  app.post('/v1/posts/:slug/feedback', async (req, res) => {
    if (!originOk(req)) return res.status(403).json({ error: 'not allowed' })
    const ip = ipOf(req)
    if (throttle.blocked(ip)) return res.status(429).json({ error: 'too many requests, try again later' })
    throttle.fail(ip)
    const slug = req.params.slug
    if (!(await published(slug))) return res.status(404).json({ error: 'not found' })
    const s = parseSubmission(req.body)
    if (s.error) return res.status(400).json({ error: s.error })
    // Bots: a filled honeypot or an instant note get a success reply and are dropped, so they learn nothing.
    const filledMs = Number(req.body.elapsed)
    if (req.body.website || ((s.name || s.note) && !(filledMs >= MIN_FILL_MS))) return res.status(202).json({ ok: true, ...(await summary(slug)) })

    const now = new Date()
    const vh = visitor(req)
    const set = { kind: s.kind, updatedAt: now }
    let pending = false
    if (s.name) {
      const old = await col.findOne({ slug, vh }, { projection: { name: 1, note: 1, status: 1 } })
      const same = old && old.name === s.name && old.note === s.note
      if (!same) { Object.assign(set, { name: s.name, note: s.note, status: 'pending' }); pending = true }
    }
    try {
      await col.updateOne({ slug, vh }, { $set: set, $setOnInsert: { slug, vh, createdAt: now, ...(s.name ? {} : { name: '', note: '', status: 'none' }) } }, { upsert: true })
    } catch (e) {
      if (e?.code !== 11000) throw e // a double-click raced the upsert: the other write already stored it
    }
    res.status(201).json({ ok: true, pending, ...(await summary(slug)) })
  })

  // ---- admin (guarded by the same token as the post editor) ----
  app.get('/v1/admin/feedback', async (req, res) => {
    const status = ['pending', 'approved'].includes(req.query.status) ? req.query.status : 'pending'
    const items = await col.find({ status }, { projection: { vh: 0 } }).sort({ updatedAt: -1 }).limit(200).toArray()
    const pending = await col.countDocuments({ status: 'pending' })
    res.json({ pending, items: items.map(({ _id, ...i }) => ({ id: String(_id), ...i })) })
  })

  const oid = (id) => (ObjectId.isValid(id) && String(new ObjectId(id)) === id ? new ObjectId(id) : null)
  app.put('/v1/admin/feedback/:id', async (req, res) => {
    const _id = oid(req.params.id)
    if (!_id) return res.status(400).json({ error: 'bad id' })
    const action = req.body?.action
    if (!['approve', 'reject'].includes(action)) return res.status(400).json({ error: 'action must be approve or reject' })
    const update = action === 'approve' ? { $set: { status: 'approved' } } : { $set: { status: 'none', name: '', note: '' } }
    const r = await col.updateOne({ _id, status: { $in: ['pending', 'approved'] } }, update)
    return r.matchedCount ? res.json({ ok: true }) : res.status(404).json({ error: 'not found' })
  })
  app.delete('/v1/admin/feedback/:id', async (req, res) => {
    const _id = oid(req.params.id)
    if (!_id) return res.status(400).json({ error: 'bad id' })
    const r = await col.deleteOne({ _id })
    return r.deletedCount ? res.json({ ok: true }) : res.status(404).json({ error: 'not found' })
  })
}

export async function ensureFeedbackIndexes(db) {
  const col = db.collection('feedback')
  await col.createIndex({ slug: 1, vh: 1 }, { unique: true })
  await col.createIndex({ status: 1, updatedAt: -1 })
}
