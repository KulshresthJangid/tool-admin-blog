// Interactive blog editor for blogDB. Same-origin with the API (served by tool-admin-blog), single admin, password login.
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Post, PostBlock } from './types'
import { Block } from './Preview'

const BLOG = 'https://blog.buildwithkulshresth.com'
const API = '' // same origin: the editor is served by the API server itself
const TOKEN_KEY = 'blog-admin-token'
const CTA_VARIANTS = ['exposure', 'backend', 'auth'] as const
type Draft = Post & { status: 'draft' | 'published' }
type FeedbackItem = { id: string; slug: string; kind: string; name: string; note: string; status: string; updatedAt: string }
const KIND_ICON: Record<string, string> = { useful: '👍', love: '🔥', learned: '💡' }
type RebuildState = { enabled: boolean; running: boolean; exitCode: number | null; startedAt: string | null; log: string }

const today = () => new Date().toISOString().slice(0, 10)
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
const blank = (): Draft => ({
  slug: '', title: '', description: '', h1: '', excerpt: '', datePublished: today(), dateModified: today(), tags: [],
  projectId: '', body: [{ t: 'p', text: '' }], status: 'draft',
})

const input = 'w-full rounded border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 outline-none focus:border-emerald-500'
const btn = 'rounded border border-neutral-600 px-3 py-1.5 text-sm text-neutral-200 hover:border-emerald-500 disabled:opacity-40'
const primary = 'rounded bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-40'

function Counter({ value, max }: { value: string; max: number }) {
  return <span className={value.length > max ? 'text-red-400' : 'text-neutral-500'}>{value.length}/{max}</span>
}

function BlockEditor({ block, onChange }: { block: PostBlock; onChange: (b: PostBlock) => void }) {
  switch (block.t) {
    case 'h2':
      return <input className={input} placeholder="Heading" value={block.text} onChange={(e) => onChange({ t: 'h2', text: e.target.value })} />
    case 'p':
      return <textarea className={input + ' min-h-[110px]'} placeholder="Paragraph. Use `backticks` for inline code." value={block.text} onChange={(e) => onChange({ t: 'p', text: e.target.value })} />
    case 'ul':
      return <textarea className={input + ' min-h-[90px]'} placeholder="One bullet per line" value={block.items.join('\n')} onChange={(e) => onChange({ t: 'ul', items: e.target.value.split('\n') })} />
    case 'code':
      return (
        <div className="space-y-2">
          <input className={input + ' max-w-[160px]'} placeholder="language" value={block.lang} onChange={(e) => onChange({ ...block, lang: e.target.value })} />
          <textarea className={input + ' min-h-[140px] font-mono text-xs'} spellCheck={false} value={block.code} onChange={(e) => onChange({ ...block, code: e.target.value })} />
        </div>
      )
    case 'sources':
      return (
        <textarea
          className={input + ' min-h-[90px]'} placeholder="One per line:  Label | https://url"
          value={block.items.map((i) => `${i.label} | ${i.url}`).join('\n')}
          onChange={(e) => onChange({ t: 'sources', items: e.target.value.split('\n').map((l) => { const [label, ...u] = l.split('|'); return { label: (label ?? '').trim(), url: u.join('|').trim() } }) })}
        />
      )
  }
}

const NEW_BLOCK: Record<PostBlock['t'], PostBlock> = {
  h2: { t: 'h2', text: '' }, p: { t: 'p', text: '' }, ul: { t: 'ul', items: [''] },
  code: { t: 'code', lang: 'js', code: '' }, sources: { t: 'sources', items: [{ label: '', url: 'https://' }] },
}

/** Drop empty lines/blocks the editor allows while typing but the API would reject. */
function tidy(d: Draft): Draft {
  const body = d.body
    .map((b): PostBlock => (b.t === 'ul' ? { t: 'ul', items: b.items.map((i) => i.trim()).filter(Boolean) }
      : b.t === 'sources' ? { t: 'sources', items: b.items.filter((i) => i.label.trim() && i.url.trim()) } : b))
    .filter((b) => (b.t === 'h2' || b.t === 'p' ? b.text.trim() : b.t === 'code' ? b.code.length : b.items.length))
  return { ...d, body, dateModified: today() }
}

export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY) ?? '')
  const [password, setPassword] = useState('')
  const [list, setList] = useState<Draft[]>([])
  const [draft, setDraft] = useState<Draft | null>(null)
  const [isNew, setIsNew] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState(true)
  const [rebuild, setRebuild] = useState<RebuildState | null>(null)
  const [view, setView] = useState<'posts' | 'feedback'>('posts')
  const [fbStatus, setFbStatus] = useState<'pending' | 'approved'>('pending')
  const [fb, setFb] = useState<FeedbackItem[]>([])
  const [pendingCount, setPendingCount] = useState(0)

  const api = useCallback(async (path: string, init: RequestInit = {}) => {
    const res = await fetch(API + path, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    })
    const data = await res.json().catch(() => ({}))
    if (res.status === 401 && token) { sessionStorage.removeItem(TOKEN_KEY); setToken('') }
    return { ok: res.ok, status: res.status, data }
  }, [token])

  const refresh = useCallback(async () => {
    const r = await api('/v1/admin/posts')
    if (r.ok) setList(r.data.posts)
  }, [api])

  useEffect(() => { if (token) refresh() }, [token, refresh])
  const loadFeedback = useCallback(async () => {
    const r = await api('/v1/admin/feedback?status=' + fbStatus)
    if (r.ok) { setFb(r.data.items); setPendingCount(r.data.pending) }
  }, [api, fbStatus])
  useEffect(() => { if (token) loadFeedback() }, [token, loadFeedback, view])
  async function moderate(id: string, action: 'approve' | 'reject' | 'delete') {
    if (action === 'delete' && !confirm('Delete this reaction completely?')) return
    const r = action === 'delete' ? await api('/v1/admin/feedback/' + id, { method: 'DELETE' })
      : await api('/v1/admin/feedback/' + id, { method: 'PUT', body: JSON.stringify({ action }) })
    if (r.ok) loadFeedback(); else setMsg({ ok: false, text: r.data.error ?? 'Could not update' })
  }
  useEffect(() => {
    if (!token) return
    let stop = false
    const poll = async () => {
      const r = await api('/v1/admin/rebuild')
      if (!stop && r.ok) setRebuild(r.data)
    }
    poll()
    const t = setInterval(() => { if (rebuild?.running) poll() }, 3000)
    return () => { stop = true; clearInterval(t) }
  }, [token, api, rebuild?.running])
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const set = (patch: Partial<Draft>) => { setDraft((d) => (d ? { ...d, ...patch } : d)); setDirty(true) }
  const setBlock = (i: number, b: PostBlock) => set({ body: draft!.body.map((x, j) => (j === i ? b : x)) })
  const move = (i: number, by: number) => {
    const body = [...draft!.body]; const j = i + by
    if (j < 0 || j >= body.length) return
    ;[body[i], body[j]] = [body[j], body[i]]; set({ body })
  }

  async function login(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null)
    const res = await fetch(API + '/v1/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (res.ok) { sessionStorage.setItem(TOKEN_KEY, data.token); setToken(data.token); setPassword('') }
    else setMsg({ ok: false, text: data.error ?? 'Sign-in failed' })
  }

  function open(p: Draft | null) {
    if (dirty && !confirm('Discard unsaved changes?')) return
    setDraft(p ? structuredClone(p) : blank()); setIsNew(!p); setDirty(false); setMsg(null)
  }

  async function save(status?: Draft['status']) {
    if (!draft) return
    const d = tidy({ ...draft, status: status ?? draft.status })
    if (isNew && !d.slug) d.slug = slugify(d.h1 || d.title)
    setBusy(true); setMsg(null)
    const r = isNew ? await api('/v1/admin/posts', { method: 'POST', body: JSON.stringify(d) })
      : await api('/v1/admin/posts/' + encodeURIComponent(d.slug), { method: 'PUT', body: JSON.stringify(d) })
    setBusy(false)
    if (!r.ok) return setMsg({ ok: false, text: [r.data.error, ...(r.data.details ?? [])].join(' · ') })
    setDraft(r.data); setIsNew(false); setDirty(false)
    setMsg({ ok: true, text: d.status === 'published' ? 'Saved. Press “Publish to site” to put it live (takes a few seconds).' : 'Draft saved.' })
    refresh()
  }

  async function remove() {
    if (!draft || isNew || !confirm(`Delete "${draft.title}"? (A copy stays in revisions.)`)) return
    const r = await api('/v1/admin/posts/' + encodeURIComponent(draft.slug), { method: 'DELETE' })
    if (r.ok) { setDraft(null); setDirty(false); setMsg({ ok: true, text: 'Deleted.' }); refresh() }
    else setMsg({ ok: false, text: r.data.error ?? 'Delete failed' })
  }

  async function publishSite() {
    if (dirty && !confirm('You have unsaved changes that will not be in the rebuild. Continue?')) return
    const r = await api('/v1/admin/rebuild', { method: 'POST' })
    if (r.ok) setRebuild((s) => ({ ...(s ?? { enabled: true, exitCode: null, startedAt: null, log: '' }), running: true }))
    else setMsg({ ok: false, text: r.data.error ?? 'Could not start the rebuild' })
  }

  const projectIds = useMemo(() => [...new Set(list.map((p) => p.projectId).filter(Boolean))].sort(), [list])

  if (!token) {
    return (
      <div className="min-h-screen bg-neutral-950 grid place-items-center p-6">
        <form onSubmit={login} className="w-full max-w-sm space-y-4">
          <h1 className="text-xl font-semibold text-neutral-100">Blog editor</h1>
          <input className={input} type="password" autoFocus placeholder="Admin password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className={primary + ' w-full'} disabled={busy || !password}>Sign in</button>
          {msg && <p className="text-sm text-red-400">{msg.text}</p>}
        </form>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100">
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-neutral-800 bg-neutral-950/95 px-4 py-2.5 backdrop-blur">
        <h1 className="font-semibold">Blog editor</h1>
        <span className="text-xs text-neutral-500">{list.length} posts in blogDB</span>
        <div className="ml-auto flex items-center gap-2">
          {rebuild?.running && <span className="text-xs text-amber-400">rebuilding site…</span>}
          {rebuild && !rebuild.running && rebuild.exitCode !== null && (
            <span className={'text-xs ' + (rebuild.exitCode === 0 ? 'text-emerald-400' : 'text-red-400')}>
              last rebuild {rebuild.exitCode === 0 ? 'succeeded' : 'FAILED'}
            </span>
          )}
          <button className={btn + (view === 'feedback' ? ' !border-emerald-500' : '')} onClick={() => setView(view === 'feedback' ? 'posts' : 'feedback')}>
            Feedback{pendingCount > 0 && <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 text-xs font-semibold text-black">{pendingCount}</span>}
          </button>
          <a className={btn} href={BLOG} target="_blank" rel="noopener noreferrer">View blog ↗</a>
          <button className={btn} onClick={publishSite} disabled={!rebuild?.enabled || rebuild.running}>Publish to site</button>
          <button className={btn} onClick={() => { sessionStorage.removeItem(TOKEN_KEY); setToken('') }}>Sign out</button>
        </div>
      </header>

      <div className="grid gap-0 lg:grid-cols-[280px_1fr]">
        <aside className="border-b border-neutral-800 p-3 lg:min-h-[calc(100vh-49px)] lg:border-b-0 lg:border-r">
          <button className={primary + ' mb-3 w-full'} onClick={() => open(null)}>+ New post</button>
          <ul className="space-y-1">
            {list.map((p) => (
              <li key={p.slug}>
                <button onClick={() => open(p)} className={'w-full rounded px-2 py-2 text-left text-sm hover:bg-neutral-900 ' + (draft?.slug === p.slug && !isNew ? 'bg-neutral-900' : '')}>
                  <span className="block truncate">{p.title}</span>
                  <span className="text-xs text-neutral-500">{p.dateModified} · {p.status === 'draft' ? <span className="text-amber-400">draft</span> : 'published'}</span>
                </button>
              </li>
            ))}
          </ul>
          {rebuild?.log && (
            <details className="mt-4 text-xs text-neutral-400">
              <summary className="cursor-pointer">Rebuild log</summary>
              <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded bg-neutral-900 p-2">{rebuild.log}</pre>
            </details>
          )}
        </aside>

        <main className="p-4">
          {view === 'feedback' ? (
            <section className="mx-auto max-w-3xl space-y-3">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-medium text-neutral-300">Reader feedback</h2>
                <button className={btn + (fbStatus === 'pending' ? ' !border-emerald-500' : '')} onClick={() => setFbStatus('pending')}>Waiting for review</button>
                <button className={btn + (fbStatus === 'approved' ? ' !border-emerald-500' : '')} onClick={() => setFbStatus('approved')}>Shown on the blog</button>
              </div>
              {fb.length === 0 && <p className="mt-8 text-center text-neutral-500">{fbStatus === 'pending' ? 'Nothing waiting.' : 'No approved notes yet.'}</p>}
              {fb.map((i) => (
                <div key={i.id} className="rounded border border-neutral-800 p-3">
                  <p className="text-xs text-neutral-500">{i.slug} · {new Date(i.updatedAt).toLocaleString()}</p>
                  <p className="mt-1 text-sm"><strong>{i.name}</strong> {KIND_ICON[i.kind] ?? ''}{!i.note && <span className="text-neutral-500"> reacted</span>}</p>
                  {i.note && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-neutral-300">{i.note}</p>}
                  <div className="mt-3 flex gap-2">
                    {i.status === 'pending' && <button className={primary + ' !py-1'} onClick={() => moderate(i.id, 'approve')}>Approve</button>}
                    <button className={btn} onClick={() => moderate(i.id, 'reject')}>{i.status === 'pending' ? 'Reject' : 'Hide'}</button>
                    <button className={btn + ' ml-auto !text-red-400'} onClick={() => moderate(i.id, 'delete')}>Delete</button>
                  </div>
                </div>
              ))}
              <p className="text-xs text-neutral-500">Reject and Hide remove the name and note but keep the vote count. Delete removes the vote too.</p>
            </section>
          ) : !draft ? (
            <p className="mt-10 text-center text-neutral-500">Pick a post on the left, or start a new one.</p>
          ) : (
            <div className={'grid gap-6 ' + (preview ? 'xl:grid-cols-2' : '')}>
              <div className="space-y-4">
                <div className="sticky top-[49px] z-[5] flex flex-wrap items-center gap-2 bg-neutral-950/95 py-2">
                  <button className={primary} disabled={busy} onClick={() => save('published')}>{draft.status === 'published' ? 'Save' : 'Publish'}</button>
                  <button className={btn} disabled={busy} onClick={() => save('draft')}>Save as draft</button>
                  <button className={btn} onClick={() => setPreview((v) => !v)}>{preview ? 'Hide preview' : 'Show preview'}</button>
                  {!isNew && draft.status === 'published' && <a className={btn} href={`${BLOG}/${draft.slug}`} target="_blank" rel="noopener noreferrer">View live ↗</a>}
                  {!isNew && <button className={btn + ' ml-auto !text-red-400'} onClick={remove}>Delete</button>}
                  {dirty && <span className="text-xs text-amber-400">unsaved</span>}
                  {msg && <span className={'text-sm ' + (msg.ok ? 'text-emerald-400' : 'text-red-400')}>{msg.text}</span>}
                </div>

                <label className="block text-xs text-neutral-400">Headline (H1)
                  <input className={input} value={draft.h1} onChange={(e) => set({ h1: e.target.value })} />
                </label>
                <label className="block text-xs text-neutral-400">Title tag <Counter value={draft.title} max={60} />
                  <input className={input} value={draft.title} onChange={(e) => set({ title: e.target.value })} />
                </label>
                <label className="block text-xs text-neutral-400">Meta description <Counter value={draft.description} max={155} />
                  <textarea className={input + ' min-h-[64px]'} value={draft.description} onChange={(e) => set({ description: e.target.value })} />
                </label>
                <label className="block text-xs text-neutral-400">Excerpt
                  <textarea className={input + ' min-h-[64px]'} value={draft.excerpt} onChange={(e) => set({ excerpt: e.target.value })} />
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs text-neutral-400">URL slug {isNew ? '' : '(fixed)'}
                    <input className={input} disabled={!isNew} placeholder={slugify(draft.h1 || draft.title) || 'my-post'} value={draft.slug} onChange={(e) => set({ slug: slugify(e.target.value) })} />
                  </label>
                  <label className="block text-xs text-neutral-400">Related case study id (optional)
                    <input className={input} list="project-ids" value={draft.projectId} onChange={(e) => set({ projectId: e.target.value })} />
                    <datalist id="project-ids">{projectIds.map((id) => <option key={id} value={id} />)}</datalist>
                  </label>
                  <label className="block text-xs text-neutral-400">Tags (comma separated)
                    <input className={input} value={draft.tags.join(', ')} onChange={(e) => set({ tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) })} />
                  </label>
                  <label className="block text-xs text-neutral-400">Published on
                    <input className={input} type="date" value={draft.datePublished} onChange={(e) => set({ datePublished: e.target.value })} />
                  </label>
                </div>
                <fieldset className="rounded border border-neutral-800 p-3">
                  <legend className="px-1 text-xs text-neutral-400">End-of-post call to action</legend>
                  <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
                    <select className={input} value={draft.cta?.variant ?? ''} onChange={(e) => set({ cta: e.target.value ? { variant: e.target.value as (typeof CTA_VARIANTS)[number], hook: draft.cta?.hook ?? '' } : undefined })}>
                      <option value="">default</option>
                      {CTA_VARIANTS.map((v) => <option key={v}>{v}</option>)}
                    </select>
                    <input className={input} placeholder="One-line hook" disabled={!draft.cta} value={draft.cta?.hook ?? ''} onChange={(e) => set({ cta: { variant: draft.cta!.variant, hook: e.target.value } })} />
                  </div>
                </fieldset>

                <h2 className="pt-2 text-sm font-medium text-neutral-300">Body</h2>
                {draft.body.map((b, i) => (
                  <div key={i} className="rounded border border-neutral-800 p-3">
                    <div className="mb-2 flex items-center gap-1 text-xs text-neutral-500">
                      <span className="mr-auto uppercase tracking-wide">{b.t === 'h2' ? 'Heading' : b.t === 'p' ? 'Paragraph' : b.t === 'ul' ? 'Bullets' : b.t === 'code' ? 'Code' : 'Sources'}</span>
                      <button className={btn + ' !px-2 !py-0.5'} onClick={() => move(i, -1)} disabled={i === 0}>↑</button>
                      <button className={btn + ' !px-2 !py-0.5'} onClick={() => move(i, 1)} disabled={i === draft.body.length - 1}>↓</button>
                      <button className={btn + ' !px-2 !py-0.5 !text-red-400'} onClick={() => set({ body: draft.body.filter((_, j) => j !== i) })}>✕</button>
                    </div>
                    <BlockEditor block={b} onChange={(nb) => setBlock(i, nb)} />
                  </div>
                ))}
                <div className="flex flex-wrap gap-2">
                  {(['h2', 'p', 'ul', 'code', 'sources'] as const).map((t) => (
                    <button key={t} className={btn} onClick={() => set({ body: [...draft.body, structuredClone(NEW_BLOCK[t])] })}>+ {t === 'h2' ? 'Heading' : t === 'p' ? 'Paragraph' : t === 'ul' ? 'Bullets' : t === 'code' ? 'Code' : 'Sources'}</button>
                  ))}
                </div>
              </div>

              {preview && (
                <div className="rounded border border-neutral-800 p-6 xl:sticky xl:top-[57px] xl:max-h-[calc(100vh-70px)] xl:overflow-auto">
                  <article className="max-w-3xl space-y-6">
                    <p className="text-xs uppercase tracking-widest text-emerald-400">Preview</p>
                    <h1 className="text-3xl font-semibold leading-tight text-neutral-100">{draft.h1 || 'Headline'}</h1>
                    {draft.body.map((b, i) => <Block key={i} block={b.t === 'ul' ? { t: 'ul', items: b.items.filter(Boolean) } : b} />)}
                  </article>
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  )
}
