import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { MongoClient } from 'mongodb'
import { createApp } from '../src/app.js'
import { hashPassword } from '../src/auth.js'
import { validatePost } from '../src/validate.js'
import { makeRebuilder } from '../src/rebuild.js'
import { parseSubmission, ensureFeedbackIndexes } from '../src/feedback.js'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const URL = process.env.TEST_MONGO_URL || 'mongodb://127.0.0.1:27018'
let client, server, base, token
const post = (o = {}) => ({
  slug: 'hello-world', title: 'Hello', description: 'd', h1: 'Hello', excerpt: 'e', datePublished: '2026-01-01',
  dateModified: '2026-01-01', tags: ['a'], projectId: 'p', body: [{ t: 'p', text: 'hi' }], ...o,
})
const call = (p, { method = 'GET', body, auth = true } = {}) => fetch(base + p, {
  method, headers: { 'Content-Type': 'application/json', ...(auth && token ? { Authorization: 'Bearer ' + token } : {}) },
  body: body ? JSON.stringify(body) : undefined,
})

before(async () => {
  client = new MongoClient(URL); await client.connect()
  const db = client.db('blogdb_test_' + process.pid); await db.dropDatabase(); await ensureFeedbackIndexes(db)
  const webDir = mkdtempSync(path.join(tmpdir(), 'web-')); writeFileSync(path.join(webDir, 'index.html'), '<html>editor</html>')
  const config = { adminPasswordHash: hashPassword('pw-123'), tokenSecret: 's3cret', adminOrigins: ['https://site.test'], publicOrigins: ['https://blog.test'], webDir }
  const rebuilder = makeRebuilder({ cmd: 'echo built', logFile: '/tmp/blog-api-test-rebuild.log' })
  server = createApp({ db, config, rebuilder }).listen(0)
  base = 'http://127.0.0.1:' + server.address().port
})
after(async () => { server.close(); await client.close() })

test('validation rejects bad posts and keeps only known fields', () => {
  assert.ok(validatePost(post({ slug: 'Bad Slug' })).errors.length)
  assert.ok(validatePost(post({ body: [{ t: 'nope' }] })).errors.length)
  assert.ok(validatePost(post({ cta: { variant: 'x', hook: 'h' } })).errors.length)
  assert.ok(validatePost(post({ body: [{ t: 'sources', items: [{ label: 'a', url: 'ftp://x' }] }] })).errors.length)
  assert.deepEqual(validatePost(post({ projectId: '' })).errors, [])
  assert.ok(validatePost(post({ projectId: 5 })).errors.length)
  const ok = validatePost({ ...post(), junk: 1 })
  assert.deepEqual(ok.errors, []); assert.equal('junk' in ok.post, false); assert.equal(ok.post.status, 'published')
})

test('admin routes need a token; wrong password is refused', async () => {
  assert.equal((await call('/v1/admin/posts', { auth: false })).status, 401)
  assert.equal((await call('/v1/admin/login', { method: 'POST', body: { password: 'nope' }, auth: false })).status, 401)
  const r = await call('/v1/admin/login', { method: 'POST', body: { password: 'pw-123' }, auth: false })
  assert.equal(r.status, 200); token = (await r.json()).token; assert.ok(token)
})

test('create, read publicly, update with revision, drafts hidden, delete', async () => {
  assert.equal((await call('/v1/admin/posts', { method: 'POST', body: post() })).status, 201)
  assert.equal((await call('/v1/admin/posts', { method: 'POST', body: post() })).status, 409)
  const pub = await (await call('/v1/posts', { auth: false })).json()
  assert.equal(pub.count, 1); assert.equal('status' in pub.posts[0], false); assert.equal('_id' in pub.posts[0], false)
  assert.equal((await call('/v1/admin/posts/hello-world', { method: 'PUT', body: post({ title: 'Hello 2' }) })).status, 200)
  assert.equal((await (await call('/v1/posts/hello-world', { auth: false })).json()).title, 'Hello 2')
  const revs = await (await call('/v1/admin/posts/hello-world/revisions')).json()
  assert.equal(revs.revisions.length, 1); assert.equal(revs.revisions[0].post.title, 'Hello')
  await call('/v1/admin/posts/hello-world', { method: 'PUT', body: post({ title: 'Hello 2', status: 'draft' }) })
  assert.equal((await call('/v1/posts/hello-world', { auth: false })).status, 404)
  assert.equal((await (await call('/v1/admin/posts')).json()).count, 1)
  assert.equal((await call('/v1/admin/posts/hello-world', { method: 'PUT', body: post({ slug: 'other' }) })).status, 400)
  assert.equal((await call('/v1/admin/posts/hello-world', { method: 'DELETE' })).status, 200)
  assert.equal((await call('/v1/admin/posts/hello-world')).status, 404)
})

test('rebuild runs the command once and reports status', async () => {
  assert.equal((await call('/v1/admin/rebuild', { method: 'POST' })).status, 202)
  assert.equal((await call('/v1/admin/rebuild', { method: 'POST' })).status, 409)
  for (let i = 0; i < 30; i++) {
    const s = await (await call('/v1/admin/rebuild')).json()
    if (!s.running) { assert.equal(s.exitCode, 0); assert.match(s.log, /built/); return }
    await new Promise((r) => setTimeout(r, 100))
  }
  assert.fail('rebuild did not finish')
})

test('admin CORS only for listed origins; public reads open', async () => {
  const a = await fetch(base + '/v1/admin/posts', { method: 'OPTIONS', headers: { Origin: 'https://evil.test' } })
  assert.equal(a.headers.get('access-control-allow-origin'), null)
  const b = await fetch(base + '/v1/admin/posts', { method: 'OPTIONS', headers: { Origin: 'https://site.test' } })
  assert.equal(b.headers.get('access-control-allow-origin'), 'https://site.test')
  assert.equal((await fetch(base + '/v1/posts')).headers.get('access-control-allow-origin'), '*')
})

test('serves the editor with a SPA fallback, never over API paths', async () => {
  const home = await fetch(base + '/some/page')
  assert.equal(home.status, 200); assert.match(await home.text(), /editor/)
  assert.equal(home.headers.get('x-frame-options'), 'DENY'); assert.equal(home.headers.get('x-robots-tag'), 'noindex')
  assert.equal((await fetch(base + '/v1/nope')).headers.get('content-type')?.includes('html'), false)
})

const fb = (ua, body, headers = {}) => fetch(base + '/v1/posts/fb-post/feedback', {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': ua, ...headers }, body: JSON.stringify(body),
})

test('feedback input is validated: reaction required, no links, name needed with a note', () => {
  assert.ok(parseSubmission({}).error); assert.ok(parseSubmission({ kind: 'nope' }).error)
  assert.ok(parseSubmission({ kind: 'love', note: 'nice' }).error)
  assert.ok(parseSubmission({ kind: 'love', name: 'Bob', note: 'see http://spam.xyz' }).error)
  assert.ok(parseSubmission({ kind: 'love', name: 'buy at spam.com' }).error)
  assert.deepEqual(parseSubmission({ kind: 'useful' }), { kind: 'useful', name: '', note: '' })
  const ok = parseSubmission({ kind: 'learned', name: '  Asha\u0000  K ', note: 'x'.repeat(900) })
  assert.equal(ok.name, 'Asha K'); assert.equal(ok.note.length, 500)
})

test('reactions count at once and dedupe per visitor; names wait for approval; bots are dropped', async () => {
  await call('/v1/admin/posts', { method: 'POST', body: post({ slug: 'fb-post' }) })
  assert.equal((await fb('a', { kind: 'nope' })).status, 400)
  assert.equal((await fb('a', { kind: 'love' }, { Origin: 'https://evil.test' })).status, 403)
  let r = await (await fb('visitor-a', { kind: 'love' })).json()
  assert.equal(r.counts.love, 1)
  r = await (await fb('visitor-a', { kind: 'useful' })).json() // same visitor changes their mind: still one vote
  assert.deepEqual([r.counts.love, r.counts.useful], [0, 1])
  r = await (await fb('visitor-b', { kind: 'useful', name: 'Asha', note: 'Fixed my setup', elapsed: 9000 })).json()
  assert.equal(r.counts.useful, 2); assert.equal(r.pending, true); assert.equal(r.notes.length, 0, 'not public before approval')
  await fb('visitor-c', { kind: 'love', name: 'Bot', note: 'hi', elapsed: 100 }) // too fast: dropped silently
  await fb('visitor-d', { kind: 'love', website: 'x' }) // honeypot: dropped silently
  const pend = await (await call('/v1/admin/feedback')).json()
  assert.equal(pend.pending, 1); assert.equal(pend.items[0].name, 'Asha'); assert.equal('vh' in pend.items[0], false)
  assert.equal((await call('/v1/admin/feedback', { auth: false })).status, 401)
  assert.equal((await call('/v1/admin/feedback/' + pend.items[0].id, { method: 'PUT', body: { action: 'approve' } })).status, 200)
  const pub = await (await call('/v1/posts/fb-post/feedback', { auth: false })).json()
  assert.equal(pub.notes.length, 1); assert.equal(pub.notes[0].name, 'Asha'); assert.equal(pub.counts.useful, 2); assert.equal(pub.counts.love, 0)
  assert.equal(JSON.stringify(pub).includes('vh'), false)
})

test('rejecting clears the text but keeps the vote; delete removes it; drafts and unknown slugs 404', async () => {
  await fb('visitor-e', { kind: 'love', name: 'Spammer', note: 'rude', elapsed: 5000 })
  const pend = await (await call('/v1/admin/feedback')).json()
  const id = pend.items.find((i) => i.name === 'Spammer').id
  assert.equal((await call('/v1/admin/feedback/' + id, { method: 'PUT', body: { action: 'reject' } })).status, 200)
  assert.equal((await (await call('/v1/admin/feedback')).json()).pending, 0)
  assert.equal((await (await call('/v1/posts/fb-post/feedback', { auth: false })).json()).counts.love, 1)
  assert.equal((await call('/v1/admin/feedback/' + id, { method: 'DELETE' })).status, 200)
  assert.equal((await call('/v1/admin/feedback/not-an-id', { method: 'DELETE' })).status, 400)
  assert.equal((await call('/v1/posts/missing/feedback', { auth: false })).status, 404)
})

test('feedback CORS is limited to the blog origin', async () => {
  const ok = await fetch(base + '/v1/posts/fb-post/feedback', { method: 'OPTIONS', headers: { Origin: 'https://blog.test' } })
  assert.equal(ok.headers.get('access-control-allow-origin'), 'https://blog.test')
  const no = await fetch(base + '/v1/posts/fb-post/feedback', { method: 'OPTIONS', headers: { Origin: 'https://evil.test' } })
  assert.equal(no.headers.get('access-control-allow-origin'), null)
})
