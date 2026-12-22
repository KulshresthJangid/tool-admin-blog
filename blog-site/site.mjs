// Renders the blog (https://blog.buildwithkulshresth.com) as plain static HTML from a list of posts.
// No dependencies, no client framework: fast pages that search engines read without running JavaScript.
import { CTA_REPLY_PROMISE, CTA, DEFAULT_CTA } from './cta.mjs'

export const PORTFOLIO = 'https://buildwithkulshresth.com'
// The contact address comes from the environment (BLOG_CONTACT_EMAIL), never from this file.
export const contactEmail = () => process.env.BLOG_CONTACT_EMAIL || ''
// Reactions and notes are stored by the blog API; the page talks to it from the browser (see engage.js).
export const engageApi = () => (process.env.BLOG_ENGAGE_API || 'https://admin.buildwithkulshresth.com').replace(/\/$/, '')
export const LINKS = {
  github: 'https://github.com/KulshresthJangid',
  linkedin: 'https://www.linkedin.com/in/kulshresth-jangid/',
  x: 'https://x.com/nerdy_ge3k',
}
export const RESERVED = new Set(['index', '404', 'feed.xml', 'sitemap.xml', 'robots.txt', 'style.css', 'favicon.ico'])
const AUTHOR = { '@type': 'Person', name: 'Kulshresth Jangid', url: PORTFOLIO }
const OG_IMAGE = PORTFOLIO + '/og-image.png'

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
const jsonLd = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`
const isoDate = (d) => (/T/.test(d) ? d : `${d}T09:00:00+05:30`)
const fmtDate = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

function inline(text) {
  return String(text).split('`').map((part, i) => (i % 2 === 1 ? `<code>${esc(part)}</code>` : esc(part))).join('')
}

function renderBlock(b) {
  switch (b.t) {
    case 'h2': return `<h2>${esc(b.text)}</h2>`
    case 'p': return `<p>${inline(b.text)}</p>`
    case 'ul': return `<ul>${b.items.map((i) => `<li>${inline(i)}</li>`).join('')}</ul>`
    case 'sources': return `<ul class="sources">${b.items.map((s) => `<li><a href="${esc(s.url)}" rel="noopener noreferrer" target="_blank">${esc(s.label)}</a></li>`).join('')}</ul>`
    case 'code': return `<pre><code${b.lang ? ` class="language-${esc(b.lang)}"` : ''}>${esc(b.code)}</code></pre>`
    default: return ''
  }
}

function renderCta(post) {
  const { variant, hook } = post.cta || DEFAULT_CTA
  const c = CTA[variant] || CTA[DEFAULT_CTA.variant]
  const subject = `${c.subjectPrefix}: ${post.title}`
  const body = `Hi Kulshresth,\n\nI read "${post.title}".\n\nWhat I would like checked:\n\nDetails (${c.send}):\n`
  const href = `mailto:${contactEmail()}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  return `<aside class="cta" aria-label="${esc(c.eyebrow)}">
  <p class="eyebrow">${esc(c.eyebrow)}</p>
  <p class="cta-hook">${esc(hook)}</p>
  <ul>${c.gets.map((g) => `<li>${esc(g)}</li>`).join('')}</ul>
  <p class="muted">Email me ${esc(c.send)}.</p>
  <p><!--email_off--><a class="btn" href="${esc(href)}" data-cta="post-cta-${esc(post.slug)}">${esc(c.button)}</a><!--/email_off--> <span class="muted">${esc(CTA_REPLY_PROMISE)}</span></p>
</aside>`
}

function renderEngage(post) {
  return `<section class="engage" id="engage" data-slug="${esc(post.slug)}" data-api="${esc(engageApi())}" aria-labelledby="engage-h">
  <h2 id="engage-h" class="section-title">Was this useful?</h2>
  <noscript><p class="muted">Reactions and notes need JavaScript turned on.</p></noscript>
</section>`
}

function shell({ blog, title, description, canonical, type = 'website', ld = [], body, noindex = false, extraScript = '' }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
${noindex ? '<meta name="robots" content="noindex">' : '<meta name="robots" content="index, follow, max-image-preview:large">'}
<meta name="author" content="Kulshresth Jangid">
<meta property="og:site_name" content="Notes by Kulshresth Jangid">
<meta property="og:type" content="${type}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${OG_IMAGE}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${OG_IMAGE}">
<link rel="icon" href="${PORTFOLIO}/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${PORTFOLIO}/apple-touch-icon.png">
<link rel="alternate" type="application/rss+xml" title="Notes by Kulshresth Jangid" href="${blog}/feed.xml">
<link rel="stylesheet" href="/style.css">
${ld.map(jsonLd).join('\n')}
</head>
<body>
<header class="top"><div class="wrap bar">
  <a class="brand" href="/">Notes <span class="muted">by Kulshresth Jangid</span></a>
  <nav aria-label="Primary"><a href="/">All notes</a><a href="${PORTFOLIO}/projects">Case studies</a><a href="${PORTFOLIO}/">Portfolio ↗</a><a href="/feed.xml">RSS</a></nav>
</div></header>
<main class="wrap">
${body}
</main>
<footer class="foot"><div class="wrap">
  <p>© ${new Date().getFullYear()} Kulshresth Jangid. Software engineer, Jaipur, India.</p>
  <p><a href="${PORTFOLIO}/">Portfolio</a> · <a href="${LINKS.github}" rel="noopener noreferrer">GitHub</a> · <a href="${LINKS.linkedin}" rel="noopener noreferrer">LinkedIn</a> · <a href="${LINKS.x}" rel="noopener noreferrer">X</a> · <!--email_off--><a href="mailto:${contactEmail()}">Email</a><!--/email_off--> · <a href="/feed.xml">RSS</a> · <a href="${PORTFOLIO}/privacy">Privacy</a></p>
</div></footer>
<script src="/analytics.js" defer></script>${extraScript}
</body>
</html>
`
}

function postCard(p) {
  return `<li class="post" data-tags="${esc(p.tags.join('|'))}">
  <a href="/${esc(p.slug)}">
    <span class="meta"><time datetime="${esc(p.datePublished)}">${esc(fmtDate(p.datePublished))}</time> · ${esc(p.tags.slice(0, 3).join(' · '))}</span>
    <span class="post-title">${esc(p.h1)}</span>
    <span class="post-excerpt">${esc(p.excerpt)}</span>
  </a>
</li>`
}

export function renderLanding(blog, posts) {
  const tagCount = new Map()
  for (const p of posts) for (const t of p.tags) tagCount.set(t, (tagCount.get(t) || 0) + 1)
  const topics = [...tagCount.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 12)
  const latest = posts[0]
  const title = 'Engineering Notes by Kulshresth Jangid'
  const description = 'Backend, auth and security notes by Kulshresth Jangid: webhooks, SSO, SLO alerting and CVE explainers, with code and what to check.'
  const body = `<section class="hero">
  <p class="eyebrow">Engineering notes</p>
  <h1>Backend, auth and security, written down after I build or break it.</h1>
  <p class="lede">I'm Kulshresth Jangid, a software engineer. These notes come from systems I built and ran: webhooks, single sign-on, alerting, and the security news that affects them. Each one has the code and what to check.</p>
  <p class="hero-links"><a class="btn" href="/${esc(latest.slug)}">Read the latest note</a> <a href="/feed.xml">Follow by RSS</a> <a href="${PORTFOLIO}/">See my case studies ↗</a></p>
</section>
<section aria-labelledby="latest">
  <h2 id="latest" class="section-title">Latest</h2>
  <article class="featured">
    <p class="meta"><time datetime="${esc(latest.datePublished)}">${esc(fmtDate(latest.datePublished))}</time> · ${esc(latest.tags.slice(0, 3).join(' · '))}</p>
    <h3><a href="/${esc(latest.slug)}">${esc(latest.h1)}</a></h3>
    <p>${esc(latest.excerpt)}</p>
    <a class="more" href="/${esc(latest.slug)}">Read the note →</a>
  </article>
</section>
<section aria-labelledby="all">
  <h2 id="all" class="section-title">All notes <span class="muted">(${posts.length})</span></h2>
  <div class="chips" role="group" aria-label="Filter by topic">${topics.map(([t, n]) => `<button type="button" class="chip" data-tag="${esc(t)}" aria-pressed="false">${esc(t)} <span>${n}</span></button>`).join('')}</div>
  <ul class="posts">
${posts.map(postCard).join('\n')}
  </ul>
</section>
<section class="about" aria-labelledby="about">
  <h2 id="about" class="section-title">About these notes</h2>
  <p>I write about systems I have built or run, and I say when I did not test something myself. Posts about news name their sources. If one helps, or you think it is wrong, <!--email_off--><a href="mailto:${contactEmail()}">email me</a><!--/email_off-->.</p>
  <p><a href="${PORTFOLIO}/about">About me</a> · <a href="${PORTFOLIO}/projects">Case studies</a> · <a href="${PORTFOLIO}/tools">Tools</a></p>
</section>
<script>
(function(){var chips=[].slice.call(document.querySelectorAll('.chip')),items=[].slice.call(document.querySelectorAll('.post')),on=null;
chips.forEach(function(c){c.addEventListener('click',function(){var t=c.getAttribute('data-tag');on=(on===t)?null:t;
chips.forEach(function(x){x.setAttribute('aria-pressed',String(x.getAttribute('data-tag')===on))});
items.forEach(function(i){i.hidden=!!on&&i.getAttribute('data-tags').split('|').indexOf(on)<0})})})})();
</script>`
  return shell({
    blog, title, description, canonical: blog + '/', body,
    ld: [
      { '@context': 'https://schema.org', '@type': 'Blog', name: 'Notes by Kulshresth Jangid', url: blog + '/', description, inLanguage: 'en', author: AUTHOR, publisher: AUTHOR,
        blogPost: posts.map((p) => ({ '@type': 'BlogPosting', headline: p.h1, url: `${blog}/${p.slug}`, datePublished: isoDate(p.datePublished), dateModified: isoDate(p.dateModified) })) },
      { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Notes by Kulshresth Jangid', url: blog + '/', inLanguage: 'en', publisher: AUTHOR },
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Kulshresth Jangid', item: PORTFOLIO + '/' },
        { '@type': 'ListItem', position: 2, name: 'Notes', item: blog + '/' } ] },
    ],
  })
}

export function renderPost(blog, post, posts, { projectLinkOk = false } = {}) {
  const url = `${blog}/${post.slug}`
  const more = posts.filter((p) => p.slug !== post.slug)
    .sort((a, b) => b.tags.filter((t) => post.tags.includes(t)).length - a.tags.filter((t) => post.tags.includes(t)).length || b.datePublished.localeCompare(a.datePublished))
    .slice(0, 3)
  const project = post.projectId && projectLinkOk
    ? `<aside class="case"><p>This note expands on a <a href="${PORTFOLIO}/projects/${esc(post.projectId)}">case study on my portfolio</a>.</p></aside>` : ''
  const body = `<article class="article">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="${PORTFOLIO}/">Kulshresth Jangid</a> / <a href="/">Notes</a></nav>
  <h1>${esc(post.h1)}</h1>
  <p class="byline">By <a href="${PORTFOLIO}/about">Kulshresth Jangid</a> · Published <time datetime="${esc(post.datePublished)}">${esc(fmtDate(post.datePublished))}</time>${post.dateModified !== post.datePublished ? ` · Updated <time datetime="${esc(post.dateModified)}">${esc(fmtDate(post.dateModified))}</time>` : ''}</p>
  <div class="prose">
${post.body.map(renderBlock).join('\n')}
  </div>
  ${renderCta(post)}
  ${renderEngage(post)}
  ${project}
  <p class="tags">${post.tags.map((t) => `<span>${esc(t)}</span>`).join('')}</p>
</article>
<section class="more-notes" aria-labelledby="more"><h2 id="more" class="section-title">More notes</h2><ul class="posts">
${more.map(postCard).join('\n')}
</ul><p><a href="/">All notes →</a></p></section>`
  return shell({
    blog, title: post.title, description: post.description, canonical: url, type: 'article', body,
    extraScript: '\n<script src="/engage.js" defer></script>',
    ld: [
      { '@context': 'https://schema.org', '@type': 'TechArticle', headline: post.h1, description: post.description, url, mainEntityOfPage: url, image: OG_IMAGE,
        datePublished: isoDate(post.datePublished), dateModified: isoDate(post.dateModified), author: AUTHOR, publisher: AUTHOR, keywords: post.tags.join(', '), inLanguage: 'en' },
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Kulshresth Jangid', item: PORTFOLIO + '/' },
        { '@type': 'ListItem', position: 2, name: 'Notes', item: blog + '/' },
        { '@type': 'ListItem', position: 3, name: post.h1, item: url } ] },
    ],
  })
}

export function renderNotFound(blog) {
  return shell({
    blog, title: 'Page not found | Notes by Kulshresth Jangid', description: 'This page does not exist. Browse all notes.', canonical: blog + '/404', noindex: true,
    body: `<section class="hero"><p class="eyebrow">404</p><h1>That note is not here.</h1><p class="lede">It may have moved or never existed. <a href="/">Browse all notes</a>.</p></section>`,
  })
}

export function renderSitemap(blog, posts) {
  const newest = posts.map((p) => p.dateModified).sort().pop()
  const url = (loc, lastmod) => `  <url><loc>${esc(loc)}</loc><lastmod>${lastmod}</lastmod></url>`
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[url(blog + '/', newest), ...posts.map((p) => url(`${blog}/${p.slug}`, p.dateModified))].join('\n')}\n</urlset>\n`
}

export function renderRss(blog, posts) {
  const rfc = (d) => new Date(d + 'T09:00:00+05:30').toUTCString()
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>Notes by Kulshresth Jangid</title><link>${blog}/</link>
<description>Backend, auth and security notes with code and what to check.</description><language>en</language>
<atom:link href="${blog}/feed.xml" rel="self" type="application/rss+xml"/>
${posts.map((p) => `<item><title>${esc(p.h1)}</title><link>${esc(blog + '/' + p.slug)}</link><guid isPermaLink="true">${esc(blog + '/' + p.slug)}</guid><pubDate>${rfc(p.datePublished)}</pubDate><description>${esc(p.excerpt)}</description></item>`).join('\n')}
</channel></rss>
`
}

export const renderRobots = (blog) => `User-agent: *\nAllow: /\n\nSitemap: ${blog}/sitemap.xml\n`
