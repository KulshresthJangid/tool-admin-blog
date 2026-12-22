// Builds the static blog from the posts API into a directory, verifies it, and only then swaps it live.
//   BLOG_CONTACT_EMAIL=... node blog-site/build.mjs --api http://127.0.0.1:3010 --out /var/www/blog-site
// A failed verification leaves the live site untouched.
import { mkdirSync, writeFileSync, readFileSync, rmSync, renameSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PORTFOLIO, RESERVED, contactEmail, renderLanding, renderPost, renderNotFound, renderSitemap, renderRss, renderRobots } from './site.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Pure: posts -> { 'index.html': '...', ... } plus problems found. */
export function buildFiles(blog, posts, { projectOk = () => false } = {}) {
  const errors = [], warnings = []
  if (!contactEmail()) errors.push('BLOG_CONTACT_EMAIL is not set (needed for the email links and CTA)')
  if (!posts.length) errors.push('no published posts')
  const seen = new Set()
  for (const p of posts) {
    if (!SLUG.test(p.slug)) errors.push(`${p.slug}: invalid slug`)
    if (RESERVED.has(p.slug)) errors.push(`${p.slug}: reserved name`)
    if (seen.has(p.slug)) errors.push(`${p.slug}: duplicate slug`)
    seen.add(p.slug)
    if (p.title.length > 60) warnings.push(`${p.slug}: title is ${p.title.length} chars (limit 60)`)
    if (p.description.length > 155) warnings.push(`${p.slug}: description is ${p.description.length} chars (limit 155)`)
  }
  if (errors.length) return { files: {}, errors, warnings }
  const sorted = [...posts].sort((a, b) => b.datePublished.localeCompare(a.datePublished) || a.slug.localeCompare(b.slug))
  const files = {
    'index.html': renderLanding(blog, sorted),
    '404.html': renderNotFound(blog),
    'sitemap.xml': renderSitemap(blog, sorted),
    'feed.xml': renderRss(blog, sorted),
    'robots.txt': renderRobots(blog),
    'style.css': readFileSync(path.join(here, 'style.css'), 'utf8'),
    'analytics.js': readFileSync(path.join(here, 'analytics.js'), 'utf8'),
    'engage.js': readFileSync(path.join(here, 'engage.js'), 'utf8'),
  }
  for (const p of sorted) files[`${p.slug}.html`] = renderPost(blog, p, sorted, { projectLinkOk: projectOk(p.projectId) })
  errors.push(...verify(blog, files, sorted))
  return { files, errors, warnings }
}

/** Structural checks on the rendered output. */
export function verify(blog, files, posts) {
  const errs = []
  const pages = Object.keys(files).filter((f) => f.endsWith('.html') && f !== '404.html')
  for (const f of pages) {
    const h = files[f]
    const where = f === 'index.html' ? '/' : '/' + f.replace(/\.html$/, '')
    const count = (re) => (h.match(re) || []).length
    if (count(/<h1[ >]/g) !== 1) errs.push(`${where}: needs exactly one h1`)
    if (!/<title>[^<]+<\/title>/.test(h)) errs.push(`${where}: missing title`)
    if (!/<meta name="description" content="[^"]+">/.test(h)) errs.push(`${where}: missing description`)
    const canon = h.match(/<link rel="canonical" href="([^"]+)"/)
    if (!canon || canon[1] !== blog + (where === '/' ? '/' : where)) errs.push(`${where}: canonical is wrong or missing`)
    for (const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      try { JSON.parse(m[1]) } catch { errs.push(`${where}: invalid JSON-LD`) }
    }
    for (const m of h.matchAll(/href="(\/[^"#?]*)"/g)) {
      const t = m[1]
      if (t === '/' || t === '/style.css' || t === '/feed.xml') continue
      if (!files[t.slice(1) + '.html']) errs.push(`${where}: broken internal link ${t}`)
    }
    const isPost = f !== 'index.html'
    const allowedScripts = count(/<script type="application\/ld\+json">/g) + (f === 'index.html' ? 1 : 0) + 1 + (isPost ? 1 : 0) // + analytics.js, + engage.js on posts
    if (isPost && !h.includes('<script src="/engage.js" defer></script>')) errs.push(`${where}: engage.js tag missing`)
    if (isPost && !/<section class="engage" id="engage" data-slug="[^"]+" data-api="https?:\/\/[^"]+"/.test(h)) errs.push(`${where}: reactions section missing`)
    if (!h.includes('<script src="/analytics.js" defer></script>')) errs.push(`${where}: analytics.js tag missing`)
    if (count(/<script[\s>]/gi) !== allowedScripts) errs.push(`${where}: unexpected <script> tag in the page`)
  }
  for (const p of posts) if (!files[`${p.slug}.html`]) errs.push(`${p.slug}: page not generated`)
  const locs = [...files['sitemap.xml'].matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
  if (locs.length !== posts.length + 1) errs.push(`sitemap lists ${locs.length} URLs, expected ${posts.length + 1}`)
  return errs
}

/** Write to `out`.next then swap, so the live directory is never half written. */
export function writeAtomic(out, files) {
  const next = out + '.next', prev = out + '.prev'
  rmSync(next, { recursive: true, force: true })
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(next, name)), { recursive: true })
    writeFileSync(path.join(next, name), content)
  }
  rmSync(prev, { recursive: true, force: true })
  if (existsSync(out)) renameSync(out, prev)
  renameSync(next, out)
  rmSync(prev, { recursive: true, force: true })
}

async function projectChecker(posts) {
  if (process.env.SKIP_LINK_CHECK === '1') return () => false
  const ok = new Set()
  await Promise.all([...new Set(posts.map((p) => p.projectId).filter(Boolean))].map(async (id) => {
    try {
      const r = await fetch(`${PORTFOLIO}/projects/${id}`, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(6000) })
      if (r.status === 200) ok.add(id)
    } catch { /* link omitted when the portfolio cannot be reached */ }
  }))
  return (id) => ok.has(id)
}

async function main() {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d }
  const api = arg('--api', process.env.BLOG_API_URL || 'http://127.0.0.1:3010').replace(/\/$/, '')
  const out = arg('--out', '/var/www/blog-site')
  const blog = (process.env.BLOG_URL || 'https://blog.buildwithkulshresth.com').replace(/\/$/, '')
  const res = await fetch(api + '/v1/posts', { signal: AbortSignal.timeout(15000) })
  if (!res.ok) throw new Error(`API answered ${res.status}`)
  const { posts } = await res.json()
  const { files, errors, warnings } = buildFiles(blog, posts, { projectOk: await projectChecker(posts) })
  warnings.forEach((w) => console.warn('[blog] WARN ' + w))
  if (errors.length) { errors.forEach((e) => console.error('[blog] ERROR ' + e)); console.error('[blog] not published: live site left unchanged'); process.exit(1) }
  writeAtomic(out, files)
  console.log(`[blog] built ${posts.length} posts + landing, sitemap, feed -> ${out}`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error('[blog] ' + e.message); process.exit(1) })
