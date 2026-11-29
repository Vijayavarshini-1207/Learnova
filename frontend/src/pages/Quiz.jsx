import { useEffect, useRef, useState } from 'react'
import { Sparkles, RotateCcw, BookmarkPlus, CheckCircle2, XCircle, Upload, Timer } from 'lucide-react'
import { api } from '../api'
import { toast, Btn, Card, Err, Field, Head, Bar } from '../ui'

const norm = s => String(s ?? '').trim().toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ')
const isRight = (q, a) => {
  if (!a) return false
  const ans = norm(q.answer), got = norm(a)
  if (q.type === 'mcq') { const i = q.options?.findIndex(o => o === a); const letter = 'abcd'[i]; return got === ans || (letter && (ans === letter || ans.startsWith(letter + ' '))) }
  if (q.type === 'short_answer') return got === ans || (got.length > 3 && (ans.includes(got) || got.includes(ans)))
  return got === ans
}
const TYPES = [['mcq', 'Multiple choice'], ['true_false', 'True / False'], ['fill_blank', 'Fill in the blanks'], ['short_answer', 'Short answer']]

export default function Quiz() {
  const [stage, setStage] = useState('setup')
  const [f, setF] = useState({ source_text: '', topic: '', subject: '', difficulty: 'medium', count: 5, types: ['mcq'], timer: 0 })
  const [qs, setQs] = useState([]), [ans, setAns] = useState({}), [res, setRes] = useState(null), [left, setLeft] = useState(0)
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [msg, setMsg] = useState(''), file = useRef(), started = useRef(0)
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const toggle = t => setF({ ...f, types: f.types.includes(t) ? f.types.filter(x => x !== t) : [...f.types, t] })

  async function upload(e) {
    const x = e.target.files[0]; if (!x) return; setErr('')
    try { const fd = new FormData(); fd.append('file', x); setF(p => ({ ...p, source_text: '' })); const r = await api('/extract', { method: 'POST', form: fd }); setF(p => ({ ...p, source_text: r.text })) } catch (z) { setErr(z.message) }
    e.target.value = ''
  }
  async function generate() {
    if (!f.source_text.trim() && !f.topic.trim()) return setErr('Provide notes or a topic.')
    if (!f.types.length) return setErr('Pick at least one question type.')
    setErr(''); setBusy(true)
    try {
      const d = await api('/ai/quiz', { method: 'POST', body: { source_text: f.source_text, topic: f.topic, subject: f.subject, difficulty: f.difficulty, count: Number(f.count), types: f.types } })
      if (!d.questions?.length) throw new Error('No questions were generated. Try again.')
      start(d.questions)
    } catch (z) { setErr(z.message) } finally { setBusy(false) }
  }
  function start(questions) { setQs(questions); setAns({}); setRes(null); toast(''); setLeft(Number(f.timer) * 60); started.current = Date.now(); setStage('take') }
  async function submit() {
    const details = qs.map((q, i) => ({ ...q, given: ans[i] || '', correct: isRight(q, ans[i]) }))
    const toCheck = details.map((d, i) => i).filter(i => !details[i].correct && details[i].given && ['short_answer', 'fill_blank'].includes(details[i].type))
    if (toCheck.length) { try { const g = await api('/ai/grade', { method: 'POST', body: { items: toCheck.map(i => ({ question: details[i].question, answer: details[i].answer, given: details[i].given })) } }); toCheck.forEach((i, k) => { if (g.correct[k]) details[i].correct = true }) } catch {} }
    const score = details.filter(d => d.correct).length
    const byType = {}; details.forEach(d => { byType[d.type] ??= { c: 0, t: 0 }; byType[d.type].t++; if (d.correct) byType[d.type].c++ })
    const r = { score, total: qs.length, percentage: Math.round(score / qs.length * 100), seconds: Math.round((Date.now() - started.current) / 1000), byType, details }
    setRes(r); setStage('result')
    try { await api('/library', { method: 'POST', body: { kind: 'result', title: `${f.topic || f.subject || 'Quiz'} – ${r.percentage}%`, subject: f.subject, content: r } }) } catch (z) { setErr(z.message) }
  }
  useEffect(() => {
    if (stage !== 'take' || !Number(f.timer)) return
    if (left <= 0) { submit(); return }
    const id = setTimeout(() => setLeft(l => l - 1), 1000); return () => clearTimeout(id)
  }, [left, stage])
  async function saveQuiz() { try { await api('/library', { method: 'POST', body: { kind: 'quiz', title: `${f.topic || f.subject || 'Quiz'} (${qs.length} Qs)`, subject: f.subject, content: { questions: qs, difficulty: f.difficulty } } }); toast('Quiz saved to your library.') } catch (z) { setErr(z.message) } }

  if (stage === 'setup') return (
    <div><Head title="Quiz Generator" sub="Turn notes or any topic into an interactive quiz." />
      <Card className="max-w-3xl space-y-4">
        <div className="flex items-center justify-between"><span className="text-sm font-medium text-slate-500">Notes (optional)</span><Btn variant="ghost" onClick={() => file.current.click()}><Upload className="h-4 w-4" />Upload file</Btn><input ref={file} type="file" hidden accept=".pdf,.docx,.txt" onChange={upload} /></div>
        <textarea className="input h-32" placeholder="Paste notes or upload a file…" value={f.source_text} onChange={set('source_text')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Or enter a topic"><input className="input" value={f.topic} onChange={set('topic')} /></Field>
          <Field label="Subject"><input className="input" value={f.subject} onChange={set('subject')} /></Field>
          <Field label="Difficulty"><select className="input" value={f.difficulty} onChange={set('difficulty')}><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></Field>
          <Field label="Number of questions"><input type="number" min="1" max="30" className="input" value={f.count} onChange={set('count')} /></Field>
          <Field label="Timer (minutes, 0 = off)"><input type="number" min="0" max="180" className="input" value={f.timer} onChange={set('timer')} /></Field>
        </div>
        <div className="flex flex-wrap gap-3">{TYPES.map(([v, l]) => <label key={v} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.types.includes(v)} onChange={() => toggle(v)} />{l}</label>)}</div>
        <Err msg={err} /><Btn onClick={generate} loading={busy}><Sparkles className="h-4 w-4" />Generate quiz</Btn>
      </Card></div>)

  if (stage === 'take') return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between"><Head title={f.topic || f.subject || 'Quiz'} sub={`${Object.keys(ans).length}/${qs.length} answered`} />
        {Number(f.timer) > 0 && <div className="flex items-center gap-2 rounded-xl bg-brand-mint/40 px-3 py-2 font-mono text-brand"><Timer className="h-4 w-4" />{String(Math.floor(left / 60)).padStart(2, '0')}:{String(left % 60).padStart(2, '0')}</div>}</div>
      {qs.map((q, i) => <Card key={i}><p className="font-medium">{i + 1}. {q.question}</p>
        <div className="mt-3 space-y-2">
          {q.type === 'mcq' && q.options?.map(o => <label key={o} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 p-2 text-sm hover:bg-slate-50"><input type="radio" name={'q' + i} checked={ans[i] === o} onChange={() => setAns({ ...ans, [i]: o })} />{o}</label>)}
          {q.type === 'true_false' && ['True', 'False'].map(o => <label key={o} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 p-2 text-sm hover:bg-slate-50"><input type="radio" name={'q' + i} checked={ans[i] === o} onChange={() => setAns({ ...ans, [i]: o })} />{o}</label>)}
          {(q.type === 'fill_blank' || q.type === 'short_answer') && <input className="input" placeholder="Your answer" value={ans[i] || ''} onChange={e => setAns({ ...ans, [i]: e.target.value })} />}
        </div></Card>)}
      <Btn onClick={submit} className="w-full">Submit answers</Btn></div>)

  return (
    <div className="mx-auto max-w-3xl space-y-4"><Head title="Results" />
      <Card className="text-center"><div className="text-5xl font-bold text-brand">{res.percentage}%</div>
        <p className="mt-1 text-sm text-brand-muted">{res.score} / {res.total} marks · {Math.floor(res.seconds / 60)}m {res.seconds % 60}s</p>
        <div className="mx-auto mt-4 max-w-sm space-y-2 text-left text-sm">{Object.entries(res.byType).map(([t, v]) => <div key={t}><div className="flex justify-between"><span>{TYPES.find(x => x[0] === t)?.[1] || t}</span><span>{v.c}/{v.t}</span></div><Bar pct={v.c / v.t * 100} /></div>)}</div>
        <p className="mt-4 text-sm">{res.percentage >= 80 ? 'Excellent work!' : res.percentage >= 50 ? 'Good effort — review the explanations below.' : 'Keep practising — go through each explanation and retake the quiz.'}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2"><Btn onClick={() => start(qs)}><RotateCcw className="h-4 w-4" />Retake</Btn><Btn variant="soft" onClick={saveQuiz}><BookmarkPlus className="h-4 w-4" />Save quiz</Btn><Btn variant="ghost" onClick={() => setStage('setup')}>New quiz</Btn></div>
        {msg && <p className="mt-2 text-sm text-teal-700">{msg}</p>}<Err msg={err} /></Card>
      {res.details.map((d, i) => <Card key={i}><div className="flex gap-2">{d.correct ? <CheckCircle2 className="h-5 w-5 shrink-0 text-teal-600" /> : <XCircle className="h-5 w-5 shrink-0 text-red-500" />}
        <div className="text-sm"><p className="font-medium">{i + 1}. {d.question}</p><p className="mt-1">Your answer: <span className={d.correct ? 'text-teal-700' : 'text-red-600'}>{d.given || '—'}</span></p>
          {!d.correct && <p>Correct answer: <b>{d.answer}</b></p>}<p className="mt-1 text-brand-muted">{d.explanation}</p></div></div></Card>)}</div>)
}