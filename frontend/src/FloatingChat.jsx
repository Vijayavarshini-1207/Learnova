import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { MessageCircle, X, Send, Bot, Maximize2 } from 'lucide-react'
import { streamChat } from './api'
import { MD } from './ui'

export default function FloatingChat() {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false), [msgs, setMsgs] = useState([]), [text, setText] = useState('')
  const [cid, setCid] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState(''), end = useRef()
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }) }, [msgs, busy, open])
  if (pathname === '/chat') return null
  async function send() {
    const m = text.trim(); if (!m || busy) return
    setText(''); setErr(''); setMsgs(x => [...x, { role: 'user', text: m }]); setBusy(true)
    try {
      setMsgs(x => [...x, { role: 'model', text: '' }])
      await streamChat({ conversation_id: cid, message: m }, id => setCid(id),
        t => setMsgs(x => { const c = [...x]; c[c.length - 1] = { ...c[c.length - 1], text: c[c.length - 1].text + t }; return c }))
    } catch (e) { setErr(e.message); setMsgs(x => x.filter((y, i) => !(i === x.length - 1 && y.role === 'model' && !y.text))) } finally { setBusy(false) }
  }
  return (
    <>
      {open && (
        <div className="fixed bottom-24 right-4 z-50 flex h-[28rem] w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:right-6 sm:w-96 dark:bg-slate-800">
          <div className="flex items-center gap-2 bg-brand px-4 py-3 text-white">
            <Bot className="h-5 w-5" /><span className="flex-1 font-semibold">Learnova AI</span>
            <Link to="/chat" title="Open full chat" onClick={() => setOpen(false)}><Maximize2 className="h-4 w-4" /></Link>
            <button onClick={() => setOpen(false)}><X className="h-5 w-5" /></button>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto p-3">
            {!msgs.length && <div className="mt-8 text-center text-sm text-brand-muted"><Bot className="mx-auto mb-2 h-8 w-8 text-brand-light" />Hi! Ask me any study question.</div>}
            {msgs.filter(m => m.text || m.role === 'user').map((m, i) => <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : ''}`}>
              <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.role === 'user' ? 'bg-brand text-white' : 'bg-slate-100 dark:bg-slate-700'}`}>{m.role === 'user' ? m.text : <MD text={m.text} />}</div></div>)}
            {busy && !msgs[msgs.length - 1]?.text && <div className="flex gap-1 rounded-2xl bg-slate-100 px-4 py-3 w-fit">{[0, 150, 300].map(d => <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-brand-light" style={{ animationDelay: d + 'ms' }} />)}</div>}
            {err && <p className="text-xs text-red-600">{err}</p>}
            <div ref={end} />
          </div>
          <div className="flex gap-2 border-t border-slate-100 p-3">
            <input className="input" placeholder="Ask anything…" value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} />
            <button onClick={send} disabled={busy || !text.trim()} className="btn btn-primary px-3"><Send className="h-4 w-4" /></button>
          </div>
        </div>)}
      <button onClick={() => setOpen(!open)} aria-label="AI assistant"
        className="fixed bottom-5 right-4 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-brand text-white shadow-lg ring-4 ring-amber-200 transition hover:scale-105 hover:bg-teal-700 sm:right-6">
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
      </button>
    </>)
}
