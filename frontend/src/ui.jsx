import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import rehypeHighlight from 'rehype-highlight'
import 'katex/dist/katex.min.css'
import 'highlight.js/styles/github-dark.css'

export const Card = ({ className = '', children }) => <div className={`card ${className}`}>{children}</div>
export const Btn = ({ loading, variant = 'primary', className = '', children, ...p }) =>
  <button {...p} disabled={loading || p.disabled} className={`btn btn-${variant} ${className}`}>{loading && <Loader2 className="h-4 w-4 animate-spin" />}{children}</button>
export const Err = ({ msg }) => msg ? <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{msg}</div> : null
export const Field = ({ label, children }) => <label className="block"><span className="text-sm font-medium text-slate-500">{label}</span><div className="mt-1">{children}</div></label>
export const Head = ({ title, sub }) => <div className="mb-6"><h1 className="text-2xl font-bold">{title}</h1>{sub && <p className="text-sm text-brand-muted">{sub}</p>}</div>
export const MD = ({ text }) => (
  <div className="prose prose-sm prose-slate dark:prose-invert max-w-none prose-headings:text-brand prose-pre:bg-slate-900 prose-pre:text-slate-100">
    <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex, rehypeHighlight]}>{text}</ReactMarkdown>
  </div>)
export const Spin = () => <div className="flex justify-center p-8"><Loader2 className="h-6 w-6 animate-spin text-brand" /></div>
export const Skel = ({ n = 3 }) => <div className="space-y-3">{Array.from({ length: n }).map((_, i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-700" />)}</div>
export const Bar = ({ pct }) => <div className="h-2 w-full rounded-full bg-slate-100"><div className="h-2 rounded-full bg-brand-light transition-all" style={{ width: `${Math.min(100, pct)}%` }} /></div>

// ---- toasts ----
export const toast = (msg, type = 'ok') => { if (msg) window.dispatchEvent(new CustomEvent('toast', { detail: { msg, type, id: Date.now() + Math.random() } })) }
export function Toaster() {
  const [list, setList] = useState([])
  useEffect(() => {
    const h = e => { setList(l => [...l, e.detail]); setTimeout(() => setList(l => l.filter(x => x.id !== e.detail.id)), 3500) }
    window.addEventListener('toast', h); return () => window.removeEventListener('toast', h)
  }, [])
  return <div className="fixed bottom-24 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2">{list.map(t =>
    <div key={t.id} className={`rounded-xl px-4 py-2 text-sm text-white shadow-lg ${t.type === 'err' ? 'bg-red-600' : 'bg-slate-800'}`}>{t.msg}</div>)}</div>
}

// ---- export helpers: Markdown / Word / PDF ----
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const inline = s => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>')
function mdToHtml(md) {
  let out = '', list = false
  for (const l of esc(md || '').split('\n')) {
    const li = l.match(/^\s*[-*] (.*)/) || l.match(/^\s*\d+\. (.*)/)
    if (li) { if (!list) { out += '<ul>'; list = true } out += `<li>${inline(li[1])}</li>`; continue }
    if (list) { out += '</ul>'; list = false }
    const h = l.match(/^(#{1,4}) (.*)/)
    if (h) out += `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`
    else if (l.trim()) out += `<p>${inline(l)}</p>`
  }
  return list ? out + '</ul>' : out
}
const fname = n => n.replace(/[^\w-]+/g, '_')
const download = (name, blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click() }
export const save = (name, text) => download(fname(name) + '.md', new Blob([text], { type: 'text/markdown' }))
export function exportAs(kind, name, md) {
  if (kind === 'md') return save(name, md)
  const html = `<html><head><meta charset="utf-8"><title>${esc(name)}</title><style>body{font-family:Calibri,Arial,sans-serif;line-height:1.55;max-width:720px;margin:28px auto;color:#1e293b}h1,h2,h3{color:#0F766E}code{background:#eef2f7;padding:1px 4px}</style></head><body><h1>${esc(name)}</h1>${mdToHtml(md)}</body></html>`
  if (kind === 'doc') return download(fname(name) + '.doc', new Blob(['\ufeff', html], { type: 'application/msword' }))
  const w = window.open('', '_blank')
  if (!w) return toast('Allow pop-ups to export a PDF', 'err')
  w.document.write(html); w.document.close(); w.focus(); setTimeout(() => w.print(), 400)
}