import { Fragment } from 'react'
import type { PostBlock } from './types'

function Inline({ text }: { text: string }) {
  return <>{text.split('`').map((part, i) => (i % 2 === 1
    ? <code key={i} className="rounded bg-neutral-800 px-1.5 py-0.5 text-[0.9em] text-emerald-300">{part}</code>
    : <Fragment key={i}>{part}</Fragment>))}</>
}

export function Block({ block }: { block: PostBlock }) {
  switch (block.t) {
    case 'h2': return <h2 className="pt-4 text-2xl font-semibold text-neutral-100">{block.text}</h2>
    case 'p': return <p className="leading-relaxed text-neutral-300"><Inline text={block.text} /></p>
    case 'ul': return <ul className="list-disc space-y-1 pl-6 text-neutral-300">{block.items.map((it, i) => <li key={i}><Inline text={it} /></li>)}</ul>
    case 'sources': return <ul className="list-disc space-y-1 pl-6">{block.items.map((s, i) => <li key={i}><a className="text-emerald-400 underline" href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a></li>)}</ul>
    case 'code': return <pre className="overflow-x-auto rounded bg-neutral-900 p-4 text-xs leading-relaxed text-neutral-200"><code data-lang={block.lang}>{block.code}</code></pre>
  }
}
