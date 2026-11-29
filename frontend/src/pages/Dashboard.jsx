import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Clock, FileText, ListChecks, Target, Flame, Lightbulb, CalendarDays, MessageSquare, ArrowRight, Sparkles, BookOpen } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'
import { api } from '../api'
import { useAuth } from '../auth'
import { Card, Err, Spin } from '../ui'
import { HeroArt, EmptyArt, DiamondPattern } from '../art'

const TOOLS = [
  ['/summarizer', 'Summarize notes', 'Turn notes into clear summaries', FileText, 'bg-sky-50 text-sky-700 hover:bg-sky-100'],
  ['/quiz', 'Generate a quiz', 'Test what you know', ListChecks, 'bg-violet-50 text-violet-700 hover:bg-violet-100'],
  ['/explainer', 'Explain a concept', 'Understand tough topics', Lightbulb, 'bg-amber-50 text-amber-700 hover:bg-amber-100'],
  ['/planner', 'Plan your study', 'Schedules built for exams', CalendarDays, 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'],
  ['/chat', 'Ask the AI tutor', 'Instant academic help', MessageSquare, 'bg-rose-50 text-rose-700 hover:bg-rose-100'],
]
const DOTS = ['bg-teal-500', 'bg-sky-500', 'bg-violet-500', 'bg-amber-500', 'bg-rose-500', 'bg-emerald-500']
const BARS = ['#0D9488', '#38BDF8', '#A78BFA', '#F59E0B', '#FB7185', '#34D399', '#14B8A6']

export default function Dashboard() {
  const { user } = useAuth()
  const [d, setD] = useState(null), [recent, setRecent] = useState([]), [lib, setLib] = useState([]), [plan, setPlan] = useState(null), [err, setErr] = useState('')
  useEffect(() => {
    Promise.all([api('/analytics'), api('/activity?limit=6'), api('/library'), api('/library?kind=plan')])
      .then(([a, r, l, p]) => { setD(a); setRecent(r); setLib(l.filter(i => i.kind !== 'result').slice(0, 4)); setPlan(p[0] || null) }).catch(e => setErr(e.message))
  }, [])
  if (err) return <Err msg={err} />
  if (!d) return <Spin />
  const today = new Date().toISOString().slice(0, 10)
  const tasks = (plan?.content?.tasks || []).filter(t => t.type !== 'break')
  const todays = tasks.filter(t => t.date === today), doneToday = todays.filter(t => t.done).length
  const pct = todays.length ? Math.round(doneToday / todays.length * 100) : 0
  const upcoming = tasks.filter(t => !t.done && t.date >= today).slice(0, 5)
  const subjects = [...new Set(tasks.map(t => t.subject))]
  const stats = [
    ['Study hours', d.total_study_hours, Clock, 'bg-teal-50 text-teal-700', 'bg-teal-100'],
    ['Notes summarized', d.summaries, FileText, 'bg-sky-50 text-sky-700', 'bg-sky-100'],
    ['Quizzes completed', d.quizzes_completed, ListChecks, 'bg-violet-50 text-violet-700', 'bg-violet-100'],
    ['Avg quiz score', d.avg_quiz_score + '%', Target, 'bg-amber-50 text-amber-700', 'bg-amber-100'],
    ['Day streak', d.streak_days, Flame, 'bg-rose-50 text-rose-700', 'bg-rose-100'],
  ]
  return (
    <div className="space-y-10">
      {/* hero */}
      <section className="relative overflow-hidden rounded-3xl bg-brand p-8 text-white md:p-10">
        <DiamondPattern />
        <div className="relative z-10 grid items-center gap-8 lg:grid-cols-[1.3fr_0.9fr_1fr]">
          <div>
            <p className="text-sm text-teal-100">{new Date().toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
            <h1 className="mt-1 text-3xl font-bold md:text-4xl">Welcome back, {user.name.split(' ')[0]}! 👋</h1>
            <p className="mt-2 max-w-lg text-teal-50">{d.streak_days > 0 ? `You're on a ${d.streak_days}-day streak. Keep it going!` : 'Start a study session today to begin your streak.'}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/quiz" className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-brand hover:bg-brand-mint"><Sparkles className="h-4 w-4" />Take a quiz</Link>
              <Link to="/planner" className="inline-flex items-center gap-2 rounded-xl border border-white/40 px-5 py-2.5 text-sm font-semibold hover:bg-white/10"><CalendarDays className="h-4 w-4" />Open planner</Link>
            </div>
          </div>
          <HeroArt className="hidden w-full max-w-[16rem] justify-self-center lg:block" />
          <div className="rounded-2xl bg-white/15 p-5 backdrop-blur-sm">
            <div className="flex items-end justify-between"><span className="text-sm text-teal-50">Today's progress</span><span className="text-3xl font-bold">{pct}%</span></div>
            <div className="mt-3 h-2.5 rounded-full bg-white/25"><div className="h-2.5 rounded-full bg-amber-300 transition-all" style={{ width: pct + '%' }} /></div>
            <p className="mt-2 text-xs text-teal-100">{todays.length ? `${doneToday} of ${todays.length} tasks done` : 'No tasks scheduled today'}</p>
          </div>
        </div>
      </section>

      {/* stats */}
      <section className="grid grid-cols-2 gap-5 md:grid-cols-3 xl:grid-cols-5">
        {stats.map(([l, v, I, tint, ring]) => (
          <div key={l} className={`rounded-2xl p-6 transition hover:-translate-y-0.5 hover:shadow-md ${tint}`}>
            <div className={`mb-4 flex h-11 w-11 items-center justify-center rounded-xl ${ring}`}><I className="h-5 w-5" /></div>
            <div className="text-3xl font-bold">{v}</div><div className="mt-1 text-sm opacity-80">{l}</div>
          </div>))}
      </section>

      {/* chart + upcoming */}
      <section className="grid gap-8 lg:grid-cols-3">
        <Card className="p-7 lg:col-span-2">
          <div className="mb-6 flex items-center justify-between"><h2 className="text-lg font-semibold">Weekly learning activity</h2><span className="rounded-full bg-brand-mint/50 px-3 py-1 text-xs font-medium text-brand">minutes / day</span></div>
          <div className="h-64"><ResponsiveContainer><BarChart data={d.weekly_activity.map(w => ({ ...w, day: new Date(w.date).toLocaleDateString('en', { weekday: 'short' }) }))} barSize={34}>
            <XAxis dataKey="day" tickLine={false} axisLine={false} /><YAxis tickLine={false} axisLine={false} width={32} />
            <Tooltip cursor={{ fill: '#f1f5f9' }} /><Bar dataKey="minutes" radius={[8, 8, 0, 0]}>{d.weekly_activity.map((_, i) => <Cell key={i} fill={BARS[i % BARS.length]} />)}</Bar></BarChart></ResponsiveContainer></div>
        </Card>
        <Card className="p-7">
          <h2 className="mb-5 text-lg font-semibold">Upcoming study tasks</h2>
          {upcoming.length ? <ul className="space-y-4">{upcoming.map((t, i) => (
            <li key={i} className="flex items-start gap-3"><span className={`mt-1.5 h-3 w-3 shrink-0 rounded-full ${DOTS[subjects.indexOf(t.subject) % DOTS.length]}`} />
              <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{t.subject}</div><div className="truncate text-xs text-brand-muted">{t.topic}</div></div>
              <span className="shrink-0 rounded-lg bg-slate-100 px-2 py-1 text-xs text-slate-600">{t.date.slice(5)} · {t.start}</span></li>))}</ul>
            : <div className="py-6 text-center text-sm text-brand-muted"><EmptyArt className="mx-auto mb-2 w-28" />Nothing upcoming.<br /><Link to="/planner" className="font-medium text-brand underline">Create a study plan</Link></div>}
        </Card>
      </section>

      {/* AI tools */}
      <section>
        <h2 className="mb-5 text-lg font-semibold">Quick access to AI tools</h2>
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-5">
          {TOOLS.map(([to, title, sub, I, c]) => (
            <Link key={to} to={to} className={`group rounded-2xl p-6 transition hover:-translate-y-0.5 hover:shadow-md ${c}`}>
              <I className="mb-4 h-7 w-7" /><div className="font-semibold">{title}</div><div className="mt-1 text-xs opacity-75">{sub}</div>
              <ArrowRight className="mt-4 h-4 w-4 transition group-hover:translate-x-1" /></Link>))}
        </div>
      </section>

      {/* continue + recent */}
      <section className="grid gap-8 lg:grid-cols-2">
        <Card className="p-7">
          <h2 className="mb-5 text-lg font-semibold">Continue learning</h2>
          {lib.length ? <ul className="space-y-3">{lib.map(i => (
            <li key={i.id}><Link to="/library" className="flex items-center gap-4 rounded-xl border border-slate-100 p-3 transition hover:border-brand-light hover:bg-brand-mint/20">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-mint/50 text-brand"><BookOpen className="h-5 w-5" /></div>
              <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{i.title}</div><div className="text-xs capitalize text-brand-muted">{i.kind}</div></div><ArrowRight className="h-4 w-4 text-brand" /></Link></li>))}</ul>
            : <p className="py-6 text-center text-sm text-brand-muted">Saved summaries, quizzes and plans will appear here.</p>}
        </Card>
        <Card className="p-7">
          <h2 className="mb-5 text-lg font-semibold">Recent activity</h2>
          {recent.length ? <ul className="space-y-4">{recent.map((a, i) => (
            <li key={i} className="flex items-center gap-3 text-sm"><span className={`h-2.5 w-2.5 rounded-full ${DOTS[i % DOTS.length]}`} />
              <span className="flex-1 capitalize">{a.type.replace('_', ' ')}{a.module && <span className="text-brand-muted"> · {a.module}</span>}</span>
              <span className="text-xs text-brand-muted">{new Date(a.at + 'Z').toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span></li>))}</ul>
            : <p className="py-6 text-center text-sm text-brand-muted">No activity yet — try a tool above.</p>}
        </Card>
      </section>
    </div>)
}