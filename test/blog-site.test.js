import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, existsSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { buildFiles, writeAtomic } from '../blog-site/build.mjs'

process.env.BLOG_CONTACT_EMAIL = 'test@example.com'
const BLOG = 'https://blog.example.test'
const post = (o = {}) => ({
  slug: 'first-post', title: 'First post', description: 'About the first post.', h1: 'The first post', excerpt: 'Short.', datePublished: '2026-12-01',
  dateModified: '2026-12-02', tags: ['Auth', 'Backend'], projectId: 'sso-platform', body: [{ t: 'h2', text: 'Heading' }, { t: 'p', text: 'Use `x < y` safely.' }], ...o,
})

test('builds landing, posts, sitemap, feed, robots and 404', () => {
  const { files, errors } = buildFiles(BLOG, [post(), post({ slug: 'second', datePublished: '2026-12-05' })])
  assert.deepEqual(errors, [])
  for (const f of ['index.html', 'first-post.html', 'second.html', '404.html', 'sitemap.xml', 'feed.xml', 'robots.txt', 'style.css']) assert.ok(files[f], f)
  assert.match(files['index.html'], /rel="canonical" href="https:\/\/blog\.example\.test\/"/)
  assert.match(files['first-post.html'], /rel="canonical" href="https:\/\/blog\.example\.test\/first-post"/)
  assert.ok(files['index.html'].indexOf('/second') < files['index.html'].indexOf('/first-post'), 'newest first')
  assert.match(files['sitemap.xml'], /<loc>https:\/\/blog\.example\.test\/second<\/loc><lastmod>2026-12-02<\/lastmod>/)
  assert.match(files['robots.txt'], /Sitemap: https:\/\/blog\.example\.test\/sitemap\.xml/)
  assert.match(files['first-post.html'], /mailto:test@example\.com/)
})

test('escapes HTML, inline code and JSON-LD so a post cannot inject markup', () => {
  const evil = post({ title: 'A <script>alert(1)</script> "q"', h1: '<img src=x onerror=alert(1)>', body: [{ t: 'p', text: '<b>x</b> `<i>y</i>`' }, { t: 'code', lang: 'js"><x', code: '</code></pre><script>alert(2)</script>' }] })
  const { files, errors } = buildFiles(BLOG, [evil])
  assert.deepEqual(errors, [])
  const h = files['first-post.html']
  assert.equal(/<img src=x/.test(h), false); assert.equal(/<script>alert/.test(h), false); assert.equal(/<b>x<\/b>/.test(h), false)
  for (const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => JSON.parse(m[1]))
})

test('refuses bad input instead of publishing it', () => {
  assert.ok(buildFiles(BLOG, []).errors.length)
  assert.ok(buildFiles(BLOG, [post({ slug: 'Bad Slug' })]).errors.length)
  assert.ok(buildFiles(BLOG, [post({ slug: 'sitemap.xml' })]).errors.length)
  assert.ok(buildFiles(BLOG, [post(), post()]).errors.length)
  delete process.env.BLOG_CONTACT_EMAIL
  assert.ok(buildFiles(BLOG, [post()]).errors.some((e) => /BLOG_CONTACT_EMAIL/.test(e)))
  process.env.BLOG_CONTACT_EMAIL = 'test@example.com'
})

test('warns about over-long titles and descriptions without blocking', () => {
  const { errors, warnings } = buildFiles(BLOG, [post({ title: 'x'.repeat(61), description: 'y'.repeat(156) })])
  assert.deepEqual(errors, []); assert.equal(warnings.length, 2)
})

test('related case study link only when the portfolio page exists', () => {
  assert.equal(/case study on my portfolio/.test(buildFiles(BLOG, [post()]).files['first-post.html']), false)
  assert.match(buildFiles(BLOG, [post()], { projectOk: () => true }).files['first-post.html'], /buildwithkulshresth\.com\/projects\/sso-platform/)
})

test('atomic write replaces the live directory and leaves no temp dirs', () => {
  const out = path.join(mkdtempSync(path.join(tmpdir(), 'blog-')), 'live')
  writeAtomic(out, { 'index.html': 'one' }); assert.equal(readFileSync(path.join(out, 'index.html'), 'utf8'), 'one')
  writeAtomic(out, { 'index.html': 'two' }); assert.equal(readFileSync(path.join(out, 'index.html'), 'utf8'), 'two')
  assert.equal(existsSync(out + '.next') || existsSync(out + '.prev'), false)
})

test('every page loads analytics.js and the build ships it, with the same GA4 id as the portfolio', () => {
  const { files, errors } = buildFiles(BLOG, [post()])
  assert.deepEqual(errors, [])
  for (const f of Object.keys(files).filter((n) => n.endsWith('.html'))) assert.ok(files[f].includes('<script src="/analytics.js" defer></script>'), f)
  assert.match(files['analytics.js'], /G-NJTQN165Z3/)
  assert.match(files['analytics.js'], /Europe\//)
})

test('every post page has the reactions section and engage.js; the landing page does not', () => {
  const { files, errors } = buildFiles(BLOG, [post()])
  assert.deepEqual(errors, [])
  assert.ok(files['engage.js'], 'engage.js is shipped')
  assert.match(files['first-post.html'], /<section class="engage" id="engage" data-slug="first-post" data-api="https:\/\/admin\.buildwithkulshresth\.com"/)
  assert.ok(files['first-post.html'].includes('<script src="/engage.js" defer></script>'))
  assert.equal(files['index.html'].includes('engage.js'), false)
  assert.equal(/AggregateRating|"Review"/.test(files['first-post.html']), false, 'no self-serving rating markup')
  assert.equal(/innerHTML|insertAdjacentHTML|document\.write/.test(files['engage.js']), false, 'engage.js only uses textContent')
})
