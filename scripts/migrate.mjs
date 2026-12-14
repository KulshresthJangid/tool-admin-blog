// One-off: load posts from a JSON file ({ "posts": [...] }, e.g. the site's src/data/posts.snapshot.json) into blogDB.
// Safe to re-run (upsert by slug).
// usage: MONGO_URL=... node scripts/migrate.mjs <posts.json> [--dry]
import { MongoClient } from 'mongodb'
import { readFileSync } from 'node:fs'
import { validatePost } from '../src/validate.js'

const file = process.argv[2]
const dry = process.argv.includes('--dry')
if (!file) { console.error('usage: node scripts/migrate.mjs <posts.json> [--dry]'); process.exit(1) }
const mod = JSON.parse(readFileSync(file, 'utf8'))

const clean = []
for (const p of mod.posts) {
  const { errors, post } = validatePost({ ...p, status: 'published' })
  if (errors.length) { console.error(`INVALID ${p.slug}:`, errors); process.exit(1) }
  clean.push(post)
}
console.log(`${clean.length} posts read, all valid`)
if (dry) process.exit(0)

const client = new MongoClient(process.env.MONGO_URL)
await client.connect()
const col = client.db(process.env.MONGO_DB || 'blogdb').collection('posts')
await col.createIndex({ slug: 1 }, { unique: true })
for (const p of clean) await col.replaceOne({ slug: p.slug }, p, { upsert: true })
console.log(`blogDB.posts now holds ${await col.countDocuments()} posts`)
await client.close()
