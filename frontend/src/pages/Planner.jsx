import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2, Sparkles, RefreshCw, Bell, Coffee } from 'lucide-react'
import { api } from '../api'
import { toast, Btn, Card, Err, Field, Head, Bar, Spin } from '../ui'

const blank = () => ({ name: '', topics: '', exam_date: '', weak: false })
export default function Planner() {
  const [subs, setSubs] = useState([blank()]), [hours, setHours] = useState(3), [goals, setGoals] = useState(''), [horizon, setHorizon] = useState('weekly')
  const [plan, setPlan] = useState(null), [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [msg, setMsg] = useState('')
  const [plans, setPlans] = useState([])
  useEffect(() => { api('/library?kind=plan').then(p => { setPlans(p); setPlan(p[0] || null) }).catch(e => setErr(e.message)).finally(() => setLoading(false)) }, [])
  const upd = (i, k, v) => setSubs(subs.map((s, j) => j === i ? { ...s, [k]: v } : s))

  async function generate() {
    const valid = subs.filter(s => s.name.trim())
    if (!valid.length) return setErr('Add at least one subject.')
    setErr(''); setBusy(true)
    try {
      const body = { subjects: valid.map(s => ({ ...s, topics: s.topics.split(',').map(t => t.trim()).filter(Boolean), exam_date: s.exam_date || null })), daily_hours: Number(hours), goals, horizon }
      const content = await api('/ai/plan', { method: 'POST', body })
      const { id } = await api('/library', { method: 'POST', body: { kind: 'plan', title: `Study plan – ${valid.map(s => s.name).join(', ').slice(0, 80)}`, content } })
      const np = { id, title: `Study plan - ${valid.map(s => s.name).join(', ').slice(0, 60)}`, content }; setPlan(np); setPlans(x => [np, ...x])
    } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  async function persist(content) {
    setPlan({ ...plan, content })
    try { await api('/library/' + plan.id, { method: 'PUT', body: { kind: 'plan', title: plan.title, subject: '', content } }) } catch (x) { setErr(x.message) }
  }
  const tasks = plan?.content?.tasks || []
  const [nt, setNt] = useState({ date: '', start: '09:00', minutes: 30, subject: '', topic: '' })
  useEffect(() => { if (plan) setPlans(ps => ps.map(p => p.id === plan.id ? plan : p)) }, [plan])
  async function renamePlan() { const t = prompt('Rename plan', plan.title); if (!t || !t.trim()) return; try { await api('/library/' + plan.id, { method: 'PATCH', body: { title: t.trim() } }); setPlan({ ...plan, title: t.trim() }) } catch (x) { setErr(x.message) } }
  async function deletePlan() { if (!confirm('Delete this plan?')) return; try { await api('/library/' + plan.id, { method: 'DELETE' }); const rest = plans.filter(p => p.id !== plan.id); setPlans(rest); setPlan(rest[0] || null) } catch (x) { setErr(x.message) } }
  function addTask(e) { e.preventDefault(); if (!nt.date || !nt.subject.trim() || !nt.topic.trim()) return setErr('Fill in date, subject and topic.'); setErr(''); const id = Math.max(-1, ...tasks.map(t => t.id)) + 1; persist({ ...plan.content, tasks: [...tasks, { id, date: nt.date, start: nt.start, minutes: Number(nt.minutes) || 30, subject: nt.subject.trim(), topic: nt.topic.trim(), type: 'study', done: false }] }); setNt({ ...nt, topic: '' }) }
  const toggle = id => persist({ ...plan.content, tasks: tasks.map(t => t.id === id ? { ...t, done: !t.done } : t) })
  const today = new Date().toISOString().slice(0, 10)
  const overdue = tasks.filter(t => !t.done && t.date < today && t.type !== 'break')
  function reschedule() { persist({ ...plan.content, tasks: tasks.map(t => !t.done && t.date < today && t.type !== 'break' ? { ...t, date: today } : t) }); toast(`Moved ${overdue.length} pending task(s) to today.`) }
  async function remind() {
    if (!('Notification' in window)) return setErr('Notifications are not supported in this browser.')
    if (await Notification.requestPermission() !== 'granted') return setErr('Notification permission was denied.')
    const now = Date.now(); let n = 0
    tasks.filter(t => t.date === today && !t.done && t.type !== 'break').forEach(t => {
      const at = new Date(`${t.date}T${t.start}`).getTime() - now
      if (at > 0) { setTimeout(() => new Notification('Time to study', { body: `${t.subject}: ${t.topic}` }), at); n++ }
    })
    toast(n ? `Reminders set for ${n} session(s) today (keep this tab open).` : 'No upcoming sessions left today.')
  }
  const days = useMemo(() => { const m = {}; tasks.forEach(t => (m[t.date] ??= []).push(t)); return Object.entries(m).sort() }, [tasks])
  const study = tasks.filter(t => t.type !== 'break'), pct = study.length ? study.filter(t => t.done).length / study.length * 100 : 0
  const bySubject = useMemo(() => { const m = {}; study.forEach(t => { m[t.subject] ??= { d: 0, t: 0 }; m[t.subject].t++; if (t.done) m[t.subject].d++ }); return m }, [tasks])

  return (
    <div><Head title="Study Planner" sub="Build a schedule around your exams and available time." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="space-y-4 self-start">
          {subs.map((s, i) => <div key={i} className="space-y-2 rounded-xl border border-slate-200 p-3">
            <div className="flex gap-2"><input className="input" placeholder="Subject" value={s.name} onChange={e => upd(i, 'name', e.target.value)} />
              {subs.length > 1 && <button onClick={() => setSubs(subs.filter((_, j) => j !== i))} className="text-slate-400 hover:text-red-500"><Trash2 className="h-4 w-4" /></button>}</div>
            <input className="input" placeholder="Topics / chapters (comma separated)" value={s.topics} onChange={e => upd(i, 'topics', e.target.value)} />
            <div className="flex items-center gap-3"><input type="date" className="input" value={s.exam_date} onChange={e => upd(i, 'exam_date', e.target.value)} />
              <label className="flex shrink-0 items-center gap-1 text-xs"><input type="checkbox" checked={s.weak} onChange={e => upd(i, 'weak', e.target.checked)} />Weak</label></div></div>)}
          <Btn variant="ghost" className="w-full" onClick={() => setSubs([...subs, blank()])}><Plus className="h-4 w-4" />Add subject</Btn>
          <Field label="Daily study hours"><input type="number" min="0.5" max="16" step="0.5" className="input" value={hours} onChange={e => setHours(e.target.value)} /></Field>
          <Field label="Study goals"><input className="input" value={goals} onChange={e => setGoals(e.target.value)} placeholder="e.g. Score 85%+ in finals" /></Field>
          <Field label="Plan type"><select className="input" value={horizon} onChange={e => setHorizon(e.target.value)}><option value="daily">Daily</option><option value="weekly">Weekly</option></select></Field>
          <Err msg={err} /><Btn onClick={generate} loading={busy} className="w-full"><Sparkles className="h-4 w-4" />Generate plan</Btn>
        </Card>
        <div className="space-y-4 lg:col-span-2">
          {loading ? <Spin /> : !plan ? <Card><p className="text-sm text-brand-muted">Your plan will appear here.</p></Card> : <>
            <Card className="space-y-3">
              <div className="flex flex-wrap items-center gap-2"><select className="input max-w-xs" value={plan.id} onChange={e => setPlan(plans.find(p => p.id === Number(e.target.value)))}>{plans.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select>
                <Btn variant="ghost" onClick={renamePlan}>Rename</Btn><Btn variant="danger" onClick={deletePlan}><Trash2 className="h-4 w-4" /></Btn></div>
              <form onSubmit={addTask} className="grid grid-cols-2 gap-2 sm:grid-cols-6"><input type="date" className="input" value={nt.date} onChange={e => setNt({ ...nt, date: e.target.value })} />
                <input type="time" className="input" value={nt.start} onChange={e => setNt({ ...nt, start: e.target.value })} /><input type="number" min="5" max="480" className="input" value={nt.minutes} onChange={e => setNt({ ...nt, minutes: e.target.value })} />
                <input className="input" placeholder="Subject" value={nt.subject} onChange={e => setNt({ ...nt, subject: e.target.value })} /><input className="input" placeholder="Topic" value={nt.topic} onChange={e => setNt({ ...nt, topic: e.target.value })} />
                <Btn type="submit"><Plus className="h-4 w-4" />Add task</Btn></form></Card>
            <Card><div className="mb-2 flex justify-between text-sm font-semibold"><span>Overall progress</span><span>{Math.round(pct)}%</span></div><Bar pct={pct} />
              <div className="mt-4 space-y-2">{Object.entries(bySubject).map(([k, v]) => <div key={k} className="text-xs"><div className="flex justify-between"><span>{k}</span><span>{v.d}/{v.t}</span></div><Bar pct={v.d / v.t * 100} /></div>)}</div>
              {plan.content.allocation?.length > 0 && <p className="mt-3 text-xs text-brand-muted">Time allocation: {plan.content.allocation.map(a => `${a.subject} ${a.hours}h`).join(' · ')}</p>}
              <div className="mt-4 flex flex-wrap gap-2"><Btn variant="soft" onClick={reschedule} disabled={!overdue.length}><RefreshCw className="h-4 w-4" />Reschedule pending ({overdue.length})</Btn><Btn variant="ghost" onClick={remind}><Bell className="h-4 w-4" />Remind me</Btn></div>
              {msg && <p className="mt-2 text-sm text-teal-700">{msg}</p>}</Card>
            {days.map(([d, ts]) => <Card key={d}><h3 className="mb-2 font-semibold">{new Date(d + 'T00:00').toLocaleDateString('en', { weekday: 'long', month: 'short', day: 'numeric' })}{d === today && <span className="ml-2 rounded-full bg-brand-mint px-2 py-0.5 text-xs text-brand">Today</span>}</h3>
              <ul className="space-y-1">{ts.sort((a, b) => a.start.localeCompare(b.start)).map(t => t.type === 'break'
                ? <li key={t.id} className="flex items-center gap-2 px-2 py-1 text-xs text-brand-muted"><Coffee className="h-3 w-3" />{t.start} · {t.minutes} min break</li>
                : <li key={t.id}><label className="flex cursor-pointer items-center gap-3 rounded-lg p-2 text-sm hover:bg-slate-50"><input type="checkbox" checked={t.done} onChange={() => toggle(t.id)} />
                  <span className={t.done ? 'text-slate-400 line-through' : ''}>{t.start} · {t.subject}: {t.topic}{t.type === 'revision' && ' (revision)'}</span><span className="ml-auto text-xs text-brand-muted">{t.minutes}m</span></label></li>)}</ul></Card>)}
          </>}
        </div></div></div>)
}