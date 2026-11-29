import { useEffect, useMemo, useState } from 'react'
import { Search, Trash2, ChevronDown, ChevronUp, MessageSquare, Pencil, Check, X, Tag } from 'lucide-react'
import { api } from '../api'
import { Btn, Card, Err, Head, MD, Skel, exportAs, toast } from '../ui'
import { EmptyArt } from '../art'

const TABS = [['', 'All'], ['summary', 'Summaries'], ['quiz', 'Quizzes'], ['result', 'Quiz results'], ['concept', 'Concepts'], ['plan', 'Study plans'], ['chat', 'Chats']]
const text = i => { const c = i.content || {}
  if (i.kind === 'summary') return c.summary; if (i.kind === 'concept') return c.explanation
  if (i.kind === 'quiz') return c.questions.map((q, n) => `${n + 1}. ${q.question}\n${(q.options || []).map(o => '   - ' + o).join('\n')}\n   Answer: ${q.answer}\n   ${q.explanation || ''}`).join('\n\n')
  if (i.kind === 'result') return `Score: ${c.score}/${c.total} (${c.percentage}%)\n\n` + c.details.map((d, n) => `${n + 1}. ${d.question}\n   Your answer: ${d.given || '-'} ${d.correct ? '(correct)' : '(wrong, correct: ' + d.answer + ')'}`).join('\n')
  if (i.kind === 'plan') return (c.tasks || []).filter(t => t.type !== 'break').map(t => `- ${t.date} ${t.start}: ${t.subject} - ${t.topic} (${t.minutes} min)${t.done ? ' [done]' : ''}`).join('\n')
  return '' }

export default function LibraryPage() {
  const [kind, setKind] = useState(''), [q, setQ] = useState(''), [subject, setSubject] = useState(''), [tag, setTag] = useState('')
  const [items, setItems] = useState(null), [chats, setChats] = useState([]), [open, setOpen] = useState(null), [err, setErr] = useState('')
  const [edit, setEdit] = useState(null)  // {id,title,subject,tags}
  const load = () => { setItems(null); Promise.all([api(`/library?${kind && kind !== 'chat' ? 'kind=' + kind + '&' : ''}q=${encodeURIComponent(q)}`), api('/chat/conversations')])
    .then(([l, c]) => { setItems(l); setChats(c.filter(x => x.title.toLowerCase().includes(q.toLowerCase()))) }).catch(e => { setErr(e.message); setItems([]) }) }
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t) }, [kind, q])
  const subjects = useMemo(() => [...new Set((items || []).map(i => i.subject).filter(Boolean))], [items])
  const tags = useMemo(() => [...new Set((items || []).flatMap(i => i.content?._tags || []))], [items])
  const shown = (kind === 'chat' ? [] : items || []).filter(i => (!subject || i.subject === subject) && (!tag || (i.content?._tags || []).includes(tag)))

  async function del(id, chat) { if (!confirm('Delete this item permanently?')) return; try { await api((chat ? '/chat/conversations/' : '/library/') + id, { method: 'DELETE' }); toast('Deleted'); load() } catch (e) { setErr(e.message) } }
  async function saveEdit() {
    const tags = edit.tags.split(',').map(t => t.trim()).filter(Boolean)
    try { await api('/library/' + edit.id, { method: 'PATCH', body: { title: edit.title, subject: edit.subject, tags } })
      setItems(items.map(i => i.id === edit.id ? { ...i, title: edit.title, subject: edit.subject, content: { ...i.content, _tags: tags } } : i)); setEdit(null); toast('Saved') } catch (e) { setErr(e.message) }
  }
  async function chatText(c) { const d = await api('/chat/conversations/' + c.id); return d.messages.map(m => `**${m.role === 'user' ? 'You' : 'Learnova'}:** ${m.text}`).join('\n\n') }
  const Export = ({ name, get }) => <div className="flex gap-1">{[['md', 'MD'], ['doc', 'Word'], ['pdf', 'PDF']].map(([k, l]) =>
    <button key={k} title={`Download as ${l}`} onClick={async () => { try { exportAs(k, name, await get()) } catch (e) { setErr(e.message) } }} className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-brand-mint/40">{l}</button>)}</div>

  return (
    <div><Head title="My Library" sub="Everything you've saved, organised your way." />
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" /><input className="input pl-9" placeholder="Search your library…" value={q} onChange={e => setQ(e.target.value)} /></div>
        <select className="input lg:w-44" value={subject} onChange={e => setSubject(e.target.value)}><option value="">All subjects</option>{subjects.map(s => <option key={s}>{s}</option>)}</select>
        <select className="input lg:w-40" value={tag} onChange={e => setTag(e.target.value)}><option value="">All tags</option>{tags.map(s => <option key={s}>{s}</option>)}</select></div>
      <div className="mb-5 flex flex-wrap gap-1">{TABS.map(([v, l]) => <button key={v} onClick={() => setKind(v)} className={`rounded-full px-3 py-1.5 text-xs font-medium ${kind === v ? 'bg-brand text-white' : 'border border-slate-200 bg-white text-slate-600 hover:bg-brand-mint/40'}`}>{l}</button>)}</div>
      <Err msg={err} />{!items ? <Skel n={4} /> : <div className="space-y-3">
        {shown.map(i => <Card key={i.id}>
          {edit?.id === i.id ? <div className="grid gap-2 sm:grid-cols-3"><input className="input" value={edit.title} onChange={e => setEdit({ ...edit, title: e.target.value })} placeholder="Title" />
            <input className="input" value={edit.subject} onChange={e => setEdit({ ...edit, subject: e.target.value })} placeholder="Subject" />
            <div className="flex gap-2"><input className="input" value={edit.tags} onChange={e => setEdit({ ...edit, tags: e.target.value })} placeholder="tags, comma separated" />
              <Btn onClick={saveEdit} disabled={!edit.title.trim()}><Check className="h-4 w-4" /></Btn><Btn variant="ghost" onClick={() => setEdit(null)}><X className="h-4 w-4" /></Btn></div></div>
          : <div className="flex flex-wrap items-center gap-3"><button className="min-w-0 flex-1 text-left" onClick={() => setOpen(open === i.id ? null : i.id)}>
              <div className="truncate font-semibold">{i.title}</div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-brand-muted"><span className="capitalize">{i.kind}</span>{i.subject && <span>· {i.subject}</span>}<span>· {new Date(i.created_at + 'Z').toLocaleDateString()}</span>
                {(i.content?._tags || []).map(t => <span key={t} className="inline-flex items-center gap-1 rounded-full bg-brand-mint/50 px-2 py-0.5 text-brand"><Tag className="h-3 w-3" />{t}</span>)}</div></button>
            <Export name={i.title} get={async () => text(i)} />
            <Btn variant="ghost" title="Rename / organise" onClick={() => setEdit({ id: i.id, title: i.title, subject: i.subject || '', tags: (i.content?._tags || []).join(', ') })}><Pencil className="h-4 w-4" /></Btn>
            <Btn variant="danger" onClick={() => del(i.id)}><Trash2 className="h-4 w-4" /></Btn>
            <button onClick={() => setOpen(open === i.id ? null : i.id)}>{open === i.id ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}</button></div>}
          {open === i.id && !edit && <div className="mt-4 border-t border-slate-100 pt-4">{['summary', 'concept'].includes(i.kind) ? <MD text={text(i)} /> : <pre className="whitespace-pre-wrap text-sm">{text(i)}</pre>}</div>}</Card>)}
        {(!kind || kind === 'chat') && !subject && !tag && chats.map(c => <Card key={'c' + c.id}><div className="flex flex-wrap items-center gap-3"><MessageSquare className="h-5 w-5 text-brand-light" />
          <div className="min-w-0 flex-1"><div className="truncate font-semibold">{c.title}</div><div className="text-xs text-brand-muted">Chat · {new Date(c.created_at + 'Z').toLocaleDateString()}</div></div>
          <Export name={c.title} get={() => chatText(c)} /><Btn variant="danger" onClick={() => del(c.id, true)}><Trash2 className="h-4 w-4" /></Btn></div></Card>)}
        {!shown.length && !((!kind || kind === 'chat') && !subject && !tag && chats.length) && <div className="py-10 text-center text-sm text-brand-muted"><EmptyArt className="mx-auto mb-2 w-32" />Nothing here yet.</div>}</div>}</div>)
}