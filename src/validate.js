// Validation for a blog post. Mirrors the Post / PostBlock types in the site (src/data/posts.ts).
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
const BLOCKS = new Set(['h2', 'p', 'ul', 'code', 'sources'])
export const CTA_VARIANTS = new Set(['exposure', 'backend', 'auth'])

const str = (v) => typeof v === 'string' && v.trim().length > 0

function checkBlock(b, i, errs) {
  const at = `body[${i}]`
  if (!b || typeof b !== 'object' || !BLOCKS.has(b.t)) return errs.push(`${at}: unknown block type`)
  if (b.t === 'h2' || b.t === 'p') { if (!str(b.text)) errs.push(`${at}: text is empty`) }
  else if (b.t === 'ul') {
    if (!Array.isArray(b.items) || !b.items.length || !b.items.every(str)) errs.push(`${at}: items must be non-empty strings`)
  } else if (b.t === 'code') {
    if (typeof b.code !== 'string' || !b.code.length) errs.push(`${at}: code is empty`)
    if (typeof b.lang !== 'string') errs.push(`${at}: lang must be a string`)
  } else if (b.t === 'sources') {
    if (!Array.isArray(b.items) || !b.items.length || !b.items.every((s) => s && str(s.label) && /^https?:\/\//.test(s.url || ''))) {
      errs.push(`${at}: sources need label and http(s) url`)
    }
  }
}

/** Returns { errors, post }. `post` is a clean copy holding only known fields. */
export function validatePost(input, { slugFromPath } = {}) {
  const errors = []
  const p = input && typeof input === 'object' ? input : {}
  if (!SLUG.test(p.slug || '')) errors.push('slug: lowercase letters, digits and hyphens only')
  if (slugFromPath && p.slug !== slugFromPath) errors.push('slug in body does not match the URL')
  for (const k of ['title', 'description', 'h1', 'excerpt']) if (!str(p[k])) errors.push(`${k}: required`)
  if (typeof p.projectId !== 'string') errors.push('projectId: must be a string (empty means no related case study)')
  for (const k of ['datePublished', 'dateModified']) if (!DATE.test(p[k] || '')) errors.push(`${k}: use YYYY-MM-DD`)
  if (!Array.isArray(p.tags) || !p.tags.every(str)) errors.push('tags: array of non-empty strings')
  if (p.cta != null && (!CTA_VARIANTS.has(p.cta.variant) || !str(p.cta.hook))) errors.push('cta: needs a known variant and a hook')
  if (!Array.isArray(p.body) || !p.body.length) errors.push('body: needs at least one block')
  else p.body.forEach((b, i) => checkBlock(b, i, errors))
  const status = p.status === 'draft' ? 'draft' : 'published'
  if (errors.length) return { errors }
  const post = {
    slug: p.slug, title: p.title, description: p.description, h1: p.h1, excerpt: p.excerpt,
    datePublished: p.datePublished, dateModified: p.dateModified, tags: p.tags, projectId: p.projectId,
    ...(p.cta ? { cta: { variant: p.cta.variant, hook: p.cta.hook } } : {}),
    body: p.body, status,
  }
  return { errors, post }
}
