import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { GraduationCap, Eye, EyeOff, Sparkles, ListChecks, CalendarDays } from 'lucide-react'
import { api } from '../api'
import { useAuth } from '../auth'
import { Btn, Err, Field } from '../ui'
import { HeroArt, DiamondPattern } from '../art'

export default function Login({ reset }) {
  const { signIn } = useAuth()
  const [params] = useSearchParams()
  const [mode, setMode] = useState(reset ? 'reset' : params.get('mode') === 'register' ? 'register' : 'login')
  const [f, setF] = useState({ name: '', email: '', password: '' })
  const [show, setShow] = useState(false), [remember, setRemember] = useState(true)
  const [err, setErr] = useState(''), [info, setInfo] = useState(''), [busy, setBusy] = useState(false)
  const gbtn = useRef()
  const set = k => e => setF({ ...f, [k]: e.target.value })

  useEffect(() => {
    const id = import.meta.env.VITE_GOOGLE_CLIENT_ID
    if (!id || !window.google || !gbtn.current) return
    window.google.accounts.id.initialize({ client_id: id, callback: async r => {
      try { signIn(await api('/auth/google', { method: 'POST', body: { id_token: r.credential } }), remember) } catch (e) { setErr(e.message) } } })
    window.google.accounts.id.renderButton(gbtn.current, { theme: 'outline', size: 'large', width: 320, text: 'continue_with' })
  }, [mode, remember])

  async function submit(e) {
    e.preventDefault(); setErr(''); setInfo(''); setBusy(true)
    try {
      if (mode === 'login') signIn(await api('/auth/login', { method: 'POST', body: { email: f.email, password: f.password } }), remember)
      else if (mode === 'register') {
        if (f.password.length < 8) throw new Error('Password must be at least 8 characters')
        signIn(await api('/auth/register', { method: 'POST', body: f }), remember)
      } else if (mode === 'forgot') { await api('/auth/forgot-password', { method: 'POST', body: { email: f.email } }); setInfo('If that email exists, a reset link has been sent.') }
      else { await api('/auth/reset-password', { method: 'POST', body: { token: params.get('token'), new_password: f.password } }); setInfo('Password updated. You can log in now.'); setMode('login') }
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const title = { login: 'Welcome back', register: 'Create your account', forgot: 'Reset your password', reset: 'Choose a new password' }[mode]
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-brand p-12 text-white lg:flex [&>*:not(svg)]:relative">
        <DiamondPattern />
        <div className="relative z-10 flex items-center gap-2 text-2xl font-bold"><GraduationCap className="h-8 w-8" />Learnova</div>
        <div className="relative z-10">
          <HeroArt className="mb-6 w-64" /><h2 className="text-3xl font-bold leading-tight">Welcome to Learnova.<br />Study smarter, not harder.</h2>
          <p className="mt-4 max-w-md text-teal-50">Summaries, quizzes, explanations, study plans and an AI tutor — all in one place.</p>
          <div className="mt-8 space-y-3 text-sm">
            {[[Sparkles, 'AI summaries from your own notes'], [ListChecks, 'Adaptive quizzes with instant feedback'], [CalendarDays, 'Study plans built around your exams']].map(([I, t]) =>
              <div key={t} className="flex items-center gap-3"><I className="h-5 w-5 text-brand-mint" />{t}</div>)}
          </div>
        </div>
        <p className="relative z-10 text-xs text-teal-100">© Learnova</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm space-y-4">
          <div className="flex items-center gap-2 text-brand lg:hidden"><GraduationCap className="h-7 w-7" /><span className="text-xl font-bold">Learnova</span></div>
          <h1 className="text-2xl font-bold">{title}</h1>
          <Err msg={err} />{info && <div className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-800">{info}</div>}
          {mode === 'register' && <Field label="Full name"><input className="input" required value={f.name} onChange={set('name')} /></Field>}
          {mode !== 'reset' && <Field label="Email"><input type="email" className="input" required value={f.email} onChange={set('email')} /></Field>}
          {mode !== 'forgot' && <Field label={mode === 'reset' ? 'New password' : 'Password'}>
            <div className="relative"><input type={show ? 'text' : 'password'} className="input pr-10" required minLength={mode === 'login' ? 1 : 8} value={f.password} onChange={set('password')} />
              <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-2.5 text-slate-400">{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div></Field>}
          {mode === 'login' && <div className="flex items-center justify-between text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} />Remember me</label>
            <button type="button" className="text-brand hover:underline" onClick={() => { setMode('forgot'); setErr('') }}>Forgot password?</button></div>}
          <Btn loading={busy} className="w-full">{{ login: 'Log in', register: 'Create account', forgot: 'Send reset link', reset: 'Update password' }[mode]}</Btn>
          {(mode === 'login' || mode === 'register') && <>
            <div className="flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-slate-200" />or<span className="h-px flex-1 bg-slate-200" /></div>
            <div ref={gbtn} className="flex justify-center" />
            {!import.meta.env.VITE_GOOGLE_CLIENT_ID && <p className="text-center text-xs text-slate-400">Set VITE_GOOGLE_CLIENT_ID to enable Google sign-in.</p>}</>}
          <p className="text-center text-sm text-brand-muted">
            {mode === 'login' ? <>New here? <button type="button" className="font-semibold text-brand" onClick={() => { setMode('register'); setErr('') }}>Create an account</button></> :
              <button type="button" className="font-semibold text-brand" onClick={() => { setMode('login'); setErr('') }}>Back to log in</button>}</p>
        </form>
      </div>
    </div>)
}