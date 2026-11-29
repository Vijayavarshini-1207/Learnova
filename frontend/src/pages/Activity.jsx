import { useEffect, useState } from 'react'
import { LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { Flame, LogIn, LogOut } from 'lucide-react'
import { api } from '../api'
import { Card, Err, Head, Spin, Btn, save, Bar as Progress } from '../ui'

const COLORS = ['#0D9488', '#F59E0B', '#38BDF8', '#A78BFA', '#FB7185']

function MonthlyReport() {
  const n = new Date()
  const [ym, setYm] = useState(`${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`)
  const [r, setR] = useState(null), [err, setErr] = useState('')
  useEffect(() => { setR(null); setErr(''); const [y, m] = ym.split('-'); api(`/analytics/monthly?year=${y}&month=${+m}`).then(setR).catch(e => setErr(e.message)) }, [ym])
  const delta = (c, p) => p ? `${c >= p ? '+' : ''}${Math.round((c - p) / p * 100)}% vs last month` : c ? 'New this month' : 'No change'
  const label = new Date(ym + '-01T00:00').toLocaleDateString('en', { month: 'long', year: 'numeric' })
  function download() {
    const c = r.current
    save(`learnova-report-${ym}`, `# Learnova study report: ${label}\n\n- Study time: ${(c.minutes / 60).toFixed(1)} h\n- Active days: ${c.active_days}\n- Notes summarized: ${c.summaries}\n- Concepts explored: ${c.concepts}\n- Quizzes completed: ${c.quizzes}\n- Average quiz score: ${c.avg_score}%\n\n## Time by module\n${Object.entries(r.by_module).map(([k, v]) => `- ${k}: ${v} min`).join('\n') || '- none'}\n\n## Subject performance\n${Object.entries(r.by_subject).map(([k, v]) => `- ${k}: ${v}%`).join('\n') || '- none'}\n`)
  }
  const cards = r && [['Study time', (r.current.minutes / 60).toFixed(1) + ' h', r.current.minutes, r.previous.minutes], ['Active days', r.current.active_days, r.current.active_days, r.previous.active_days], ['Summaries', r.current.summaries, r.current.summaries, r.previous.summaries], ['Quizzes', r.current.quizzes, r.current.quizzes, r.previous.quizzes], ['Avg score', r.current.avg_score + '%', r.current.avg_score, r.previous.avg_score]]
  return (
    <Card className="p-7">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Monthly study report</h2>
        <div className="flex items-center gap-2"><input type="month" className="input w-44" value={ym} max={new Date().toISOString().slice(0, 7)} onChange={e => e.target.value && setYm(e.target.value)} />
          <Btn variant="ghost" onClick={download} disabled={!r}>Download</Btn></div></div>
      <Err msg={err} />{!r && !err ? <Spin /> : r && <>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-5">{cards.map(([l, v, c, p]) => (
          <div key={l} className="rounded-xl bg-brand-mint/40 p-4"><div className="text-xs text-brand-muted">{l}</div><div className="mt-1 text-2xl font-bold">{v}</div><div className="mt-1 text-xs text-brand-muted">{delta(c, p)}</div></div>))}</div>
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2"><h3 className="mb-2 text-sm font-medium text-brand-muted">Daily study minutes in {label}</h3>
            <div className="h-52"><ResponsiveContainer><BarChart data={r.daily}><XAxis dataKey="day" tickLine={false} axisLine={false} interval={4} /><YAxis width={30} tickLine={false} axisLine={false} /><Tooltip /><Bar dataKey="minutes" fill="#0D9488" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div></div>
          <div className="space-y-5">
            <div><h3 className="mb-2 text-sm font-medium text-brand-muted">Time by module</h3>
              {Object.entries(r.by_module).length ? Object.entries(r.by_module).map(([k, v]) => <div key={k} className="mb-2 text-sm"><div className="flex justify-between capitalize"><span>{k}</span><span>{v} min</span></div><Progress pct={v / Math.max(...Object.values(r.by_module)) * 100} /></div>) : <p className="text-sm text-brand-muted">No study time logged.</p>}</div>
            <div><h3 className="mb-2 text-sm font-medium text-brand-muted">Subject scores</h3>
              {Object.entries(r.by_subject).length ? Object.entries(r.by_subject).map(([k, v]) => <div key={k} className="mb-2 text-sm"><div className="flex justify-between"><span>{k}</span><span>{v}%</span></div><Progress pct={v} /></div>) : <p className="text-sm text-brand-muted">No quizzes this month.</p>}</div>
          </div></div></>}
    </Card>)
}

export default function Activity() {
  const [d, setD] = useState(null), [acts, setActs] = useState([]), [err, setErr] = useState('')
  useEffect(() => { Promise.all([api('/analytics'), api('/activity?limit=100')]).then(([a, b]) => { setD(a); setActs(b) }).catch(e => setErr(e.message)) }, [])
  if (err) return <Err msg={err} />
  if (!d) return <Spin />
  const mod = Object.entries(d.time_by_module).map(([name, value]) => ({ name, value })), subj = Object.entries(d.subject_performance).map(([name, score]) => ({ name, score }))
  const month = d.weekly_activity.reduce((s, w) => s + w.minutes, 0)
  const Empty = () => <p className="py-10 text-center text-sm text-brand-muted">No data yet.</p>
  return (
    <div className="space-y-6"><Head title="Activity History & Analytics" sub="Your learning, tracked." />
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="flex items-center gap-4"><Flame className="h-10 w-10 text-orange-400" /><div><div className="text-3xl font-bold">{d.streak_days}</div><div className="text-xs text-brand-muted">day study streak</div></div></Card>
        <Card><div className="text-3xl font-bold">{d.total_study_hours}h</div><div className="text-xs text-brand-muted">total study time · {Math.round(month)} min this week</div></Card>
        <Card><div className="text-3xl font-bold">{d.concepts_explored}</div><div className="text-xs text-brand-muted">concepts explored</div></Card></div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card><h2 className="mb-3 font-semibold">Weekly activity (minutes)</h2><div className="h-60"><ResponsiveContainer><BarChart data={d.weekly_activity.map(w => ({ ...w, day: new Date(w.date).toLocaleDateString('en', { weekday: 'short' }) }))}><CartesianGrid vertical={false} stroke="#e2e8f0" /><XAxis dataKey="day" tickLine={false} axisLine={false} /><YAxis width={30} tickLine={false} axisLine={false} /><Tooltip /><Bar dataKey="minutes" fill="#14B8A6" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></Card>
        <Card><h2 className="mb-3 font-semibold">Quiz performance</h2>{d.quiz_scores.length ? <div className="h-60"><ResponsiveContainer><LineChart data={d.quiz_scores.map((s, i) => ({ ...s, n: i + 1 }))}><CartesianGrid vertical={false} stroke="#e2e8f0" /><XAxis dataKey="n" tickLine={false} axisLine={false} /><YAxis domain={[0, 100]} width={30} tickLine={false} axisLine={false} /><Tooltip /><Line dataKey="score" stroke="#0D9488" strokeWidth={2} dot /></LineChart></ResponsiveContainer></div> : <Empty />}</Card>
        <Card><h2 className="mb-3 font-semibold">Subject-wise performance</h2>{subj.length ? <div className="space-y-3">{subj.map(s => <div key={s.name}><div className="mb-1 flex justify-between text-sm"><span>{s.name}</span><span>{s.score}%</span></div><Progress pct={s.score} /></div>)}</div> : <Empty />}</Card>
        <Card><h2 className="mb-3 font-semibold">Time per module</h2>{mod.length ? <div className="h-60"><ResponsiveContainer><PieChart><Pie data={mod} dataKey="value" nameKey="name" innerRadius={50} outerRadius={85} label>{mod.map((_, i) => <Cell key={i} fill={COLORS[i % 5]} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer></div> : <Empty />}</Card></div>
      <MonthlyReport />
      <Card><h2 className="mb-3 font-semibold">Activity history</h2>
        <ul className="divide-y divide-slate-100 text-sm">{acts.map((a, i) => <li key={i} className="flex items-center gap-3 py-2">{a.type === 'login' ? <LogIn className="h-4 w-4 text-teal-600" /> : a.type === 'logout' ? <LogOut className="h-4 w-4 text-slate-400" /> : <span className="h-2 w-2 rounded-full bg-brand-light" />}
          <span className="flex-1 capitalize">{a.type.replace('_', ' ')}{a.module && ` · ${a.module}`}{a.minutes ? ` (${a.minutes} min)` : ''}</span><span className="text-xs text-brand-muted">{new Date(a.at + 'Z').toLocaleString()}</span></li>)}
          {!acts.length && <li className="py-6 text-center text-brand-muted">No activity yet.</li>}</ul></Card></div>)
}