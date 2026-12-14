import { MongoClient } from 'mongodb'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from './app.js'
import { makeRebuilder } from './rebuild.js'

const need = (k) => { if (!process.env[k]) { console.error(`Missing ${k} in the environment`); process.exit(1) } return process.env[k] }

const config = {
  adminPasswordHash: need('ADMIN_PASSWORD_HASH'),
  tokenSecret: need('TOKEN_SECRET'),
  webDir: process.env.WEB_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web', 'dist'),
  adminOrigins: (process.env.ADMIN_ORIGINS || 'https://buildwithkulshresth.com,http://localhost:5173,http://127.0.0.1:5173').split(','),
}
const client = new MongoClient(need('MONGO_URL'))
await client.connect()
const db = client.db(process.env.MONGO_DB || 'blogdb')
await db.collection('posts').createIndex({ slug: 1 }, { unique: true })
await db.collection('revisions').createIndex({ slug: 1, savedAt: -1 })

const rebuilder = makeRebuilder({ cmd: process.env.REBUILD_CMD, logFile: process.env.REBUILD_LOG || '/tmp/blog-rebuild.log' })
const port = Number(process.env.PORT || 3010)
createApp({ db, config, rebuilder }).listen(port, '127.0.0.1', () => console.log(`blog-api on 127.0.0.1:${port}`))
