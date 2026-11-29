import { useEffect, useRef, useState } from 'react'
import { Send, Plus, Trash2, Bot, User as UserIcon, MessagesSquare } from 'lucide-react'
import { api, streamChat } from '../api'
import { Err, MD, Btn } from '../ui'
import { EmptyArt } from '../art'

const SUGGEST = ['Explain recursion with an example', 'Solve 2x² − 5x + 3 = 0 step by step', 'What is the difference between mitosis and meiosis?', 'Simplify Newton\'s laws of motion']
export default function Chat() {
  const [convs, setConvs] = useState([]), [cid, setCid] = useState(null), [msgs, setMsgs] = useState([]), [text, setText] = useState('')
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [list, setList] = useState(false), end = useRef()
  const load = () => api('/chat/conversations').then(setConvs).catch(e => setErr(e.message))
  useEffect(() => { load() }, [])
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }) }, [msgs, busy])
  async function open(id) { setErr(''); setList(false); try { const c = await api('/chat/conversations/' + id); setCid(id); setMsgs(c.messages) } catch (e) { setErr(e.message) } }
  async function del(id) { try { await api('/chat/conversations/' + id, { method: 'DELETE' }); if (id === cid) { setCid(null); setMsgs([]) }; load() } catch (e) { setErr(e.message) } }
  async function send(m = text) {
    if (!m.trim() || busy) return
    setText(''); setErr(''); setMsgs(x => [...x, { role: 'user', text: m }]); setBusy(true)
    try {
      setMsgs(x => [...x, { role: 'model', text: '' }])
      await streamChat({ conversation_id: cid, message: m }, id => setCid(id),
        t => setMsgs(x => { const c = [...x]; c[c.length - 1] = { ...c[c.length - 1], text: c[c.length - 1].text + t }; return c }))
      if (!cid) load()
    } catch (e) { setErr(e.message); setMsgs(x => x.filter((y, i) => !(i === x.length - 1 && y.role === 'model' && !y.text))) } finally { setBusy(false) }
  }
  const newChat = () => { setCid(null); setMsgs([]); setList(false) }
  return (
    <div className="relative flex h-[calc(100vh-8rem)] gap-4">
      <div className={`${list ? 'absolute inset-0 z-10 flex' : 'hidden'} w-full flex-col rounded-2xl border border-slate-200 bg-white p-3 md:static md:flex md:w-64 md:shrink-0 dark:bg-slate-800`}>
        <Btn onClick={newChat} className="mb-3 w-full"><Plus className="h-4 w-4" />New chat</Btn>
        <div className="flex-1 space-y-1 overflow-y-auto">{convs.map(c => <div key={c.id} className={`group flex items-center gap-1 rounded-lg px-2 py-2 text-sm ${c.id === cid ? 'bg-brand-mint/50' : 'hover:bg-slate-50'}`}>
          <button className="flex-1 truncate text-left" onClick={() => open(c.id)}>{c.title}</button>
          <button onClick={() => del(c.id)} className="text-slate-400 hover:text-red-500"><Trash2 className="h-4 w-4" /></button></div>)}
          {!convs.length && <p className="p-2 text-xs text-brand-muted">No conversations yet.</p>}</div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white dark:bg-slate-800">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3"><span className="font-semibold">AI Chat Assistant</span>
          <button className="md:hidden" onClick={() => setList(true)}><MessagesSquare className="h-5 w-5 text-brand" /></button></div>
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {!msgs.length && <div className="mx-auto mt-10 max-w-md text-center"><EmptyArt className="mx-auto w-32" /><p className="mt-2 font-semibold">Ask me anything academic</p>
            <div className="mt-4 grid gap-2">{SUGGEST.map(s => <button key={s} onClick={() => send(s)} className="rounded-xl border border-slate-200 px-3 py-2 text-left text-sm hover:bg-brand-mint/30">{s}</button>)}</div></div>}
          {msgs.filter(m => m.text || m.role === 'user').map((m, i) => <div key={i} className={`flex gap-2 ${m.role === 'user' ? 'justify-end' : ''}`}>
            {m.role !== 'user' && <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-white"><Bot className="h-4 w-4" /></div>}
            <div className={`max-w-[85%] rounded-2xl px-4 py-2 ${m.role === 'user' ? 'bg-brand text-white' : 'bg-slate-100 dark:bg-slate-700'}`}>{m.role === 'user' ? <p className="whitespace-pre-wrap text-sm">{m.text}</p> : <MD text={m.text} />}</div>
            {m.role === 'user' && <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-mint text-brand"><UserIcon className="h-4 w-4" /></div>}</div>)}
          {busy && !msgs[msgs.length - 1]?.text && <div className="flex gap-2"><div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-white"><Bot className="h-4 w-4" /></div>
            <div className="flex items-center gap-1 rounded-2xl bg-slate-100 px-4 py-3">{[0, 150, 300].map(d => <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-brand-light" style={{ animationDelay: d + 'ms' }} />)}</div></div>}
          <div ref={end} />
        </div>
        <div className="border-t border-slate-100 p-3"><Err msg={err} />
          <div className="mt-2 flex gap-2"><textarea rows={1} className="input resize-none" placeholder="Type your question…" value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }} />
            <Btn onClick={() => send()} disabled={busy || !text.trim()}><Send className="h-4 w-4" /></Btn></div></div>
      </div></div>)
}