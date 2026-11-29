import { Link } from 'react-router-dom'
import { GraduationCap, FileText, ListChecks, Lightbulb, CalendarDays, MessageSquare, BarChart3, ArrowRight, Check } from 'lucide-react'
import { HeroArt, DiamondPattern } from '../art'
import { useAuth } from '../auth'

const FEATURES = [
  [FileText, 'Notes summarizer', 'Upload a PDF, DOCX or paste notes and get short, detailed or revision-ready summaries.', 'bg-sky-50 text-sky-700'],
  [ListChecks, 'Quiz generator', 'Turn any topic or notes into timed quizzes with instant marking and explanations.', 'bg-violet-50 text-violet-700'],
  [Lightbulb, 'Concept explainer', 'Understand difficult topics at your level, with examples and follow-up questions.', 'bg-amber-50 text-amber-700'],
  [CalendarDays, 'Study planner', 'Build a schedule around your exams and daily hours, then tick tasks off as you go.', 'bg-emerald-50 text-emerald-700'],
  [MessageSquare, 'AI tutor chat', 'Ask anything, from maths to programming, and get step-by-step answers.', 'bg-rose-50 text-rose-700'],
  [BarChart3, 'Progress analytics', 'Track study time, streaks, quiz scores and subject strengths over time.', 'bg-teal-50 text-teal-700'],
]
const STEPS = [['Create your account', 'Sign up with email or Google in under a minute.'], ['Add your material', 'Paste notes, upload a file, or just name a topic.'], ['Study smarter', 'Summaries, quizzes and plans appear instantly, saved to your library.']]

export default function Landing() {
  const { user } = useAuth()
  return (
    <div className="min-h-screen bg-brand-bg text-brand-ink">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <div className="flex items-center gap-2 text-xl font-bold text-brand"><GraduationCap className="h-7 w-7" />Learnova</div>
        {user ? <Link to="/" className="btn btn-primary">Open dashboard</Link> : <div className="flex items-center gap-3">
          <Link to="/login" className="text-sm font-semibold text-slate-600 hover:text-brand">Log in</Link>
          <Link to="/login?mode=register" className="btn btn-primary">Get started</Link>
        </div>}
      </header>

      <section className="mx-auto max-w-6xl px-5">
        <div className="relative overflow-hidden rounded-3xl bg-brand px-8 py-14 text-white md:px-14 md:py-20">
          <DiamondPattern />
          <div className="relative z-10 grid items-center gap-10 md:grid-cols-2">
            <div>
              <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-medium">AI-powered study assistant</span>
              <h1 className="mt-5 text-4xl font-bold leading-tight md:text-5xl">Welcome to Learnova.<br />Study smarter, not harder.</h1>
              <p className="mt-4 max-w-md text-teal-50">Summaries, quizzes, explanations, study plans and an AI tutor, all in one place and built around your own notes.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/login?mode=register" className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-semibold text-brand hover:bg-brand-mint">Create free account<ArrowRight className="h-4 w-4" /></Link>
                <Link to="/login" className="inline-flex items-center rounded-xl border border-white/40 px-6 py-3 text-sm font-semibold hover:bg-white/10">I already have an account</Link>
              </div>
            </div>
            <HeroArt className="mx-auto hidden w-full max-w-sm md:block" />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20">
        <h2 className="text-center text-3xl font-bold">Everything you need to study</h2>
        <p className="mx-auto mt-2 max-w-xl text-center text-brand-muted">Six tools that work together, so your notes, quizzes and plans always stay connected.</p>
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(([I, t, d, c]) => (
            <div key={t} className="card p-7 transition hover:-translate-y-0.5 hover:shadow-md">
              <div className={`mb-5 flex h-12 w-12 items-center justify-center rounded-xl ${c}`}><I className="h-6 w-6" /></div>
              <h3 className="text-lg font-semibold">{t}</h3><p className="mt-2 text-sm text-brand-muted">{d}</p>
            </div>))}
        </div>
      </section>

      <section className="bg-white py-20 dark:bg-slate-800">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="text-center text-3xl font-bold">How it works</h2>
          <div className="mt-12 grid gap-8 md:grid-cols-3">
            {STEPS.map(([t, d], i) => (
              <div key={t} className="text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand text-lg font-bold text-white">{i + 1}</div>
                <h3 className="mt-4 font-semibold">{t}</h3><p className="mt-1 text-sm text-brand-muted">{d}</p>
              </div>))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20">
        <div className="rounded-3xl bg-brand-mint/50 px-8 py-12 text-center">
          <h2 className="text-3xl font-bold">Ready to learn faster?</h2>
          <ul className="mx-auto mt-5 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-slate-600">
            {['Free to start', 'Your data stays private', 'Works on phone and desktop'].map(x => <li key={x} className="flex items-center gap-1"><Check className="h-4 w-4 text-brand" />{x}</li>)}
          </ul>
          <Link to="/login?mode=register" className="btn btn-primary mt-7 px-8 py-3">Start learning with Learnova</Link>
        </div>
      </section>

      <footer className="border-t border-slate-200 py-8 text-center text-sm text-brand-muted">© {new Date().getFullYear()} Learnova. All rights reserved. · <Link to="/privacy" className="underline">Privacy</Link> · <Link to="/terms" className="underline">Terms</Link></footer>
    </div>)
}