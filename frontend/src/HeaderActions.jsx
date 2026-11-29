import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Sun, Moon, Settings as Cog, LogOut } from 'lucide-react'
import { api } from './api'
import { useAuth } from './auth'

export default function HeaderActions() {
  const { user, setUser, signOut } = useAuth()
  const [open, setOpen] = useState(false), ref = useRef()
  const dark = user.settings?.theme === 'dark'
  useEffect(() => {
    const close = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', close); return () => document.removeEventListener('mousedown', close)
  }, [])
  async function toggleTheme() {
    const settings = { ...(user.settings || {}), theme: dark ? 'light' : 'dark' }
    setUser({ ...user, settings })                       // instant switch
    try { await api('/me', { method: 'PUT', body: { settings } }) } catch {}
  }
  const avatar = (size) => user.avatar_url
    ? <img src={user.avatar_url} className={`${size} rounded-full object-cover`} />
    : <div className={`${size} flex items-center justify-center rounded-full bg-brand font-bold text-white`}>{user.name[0]?.toUpperCase()}</div>
  return (
    <div className="ml-auto flex items-center gap-2">
      <button onClick={toggleTheme} title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
        className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 transition hover:bg-brand-mint/40 hover:text-brand">
        {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
      </button>
      <div ref={ref} className="relative">
        <button onClick={() => setOpen(!open)} aria-label="Profile" className="rounded-full ring-2 ring-transparent transition hover:ring-brand-mint">{avatar('h-10 w-10 text-sm')}</button>
        {open && (
          <div className="absolute right-0 z-50 mt-3 w-72 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-800">
            <div className="flex flex-col items-center bg-brand-mint/30 px-5 py-6 text-center dark:bg-slate-700">
              {avatar('h-16 w-16 text-2xl')}
              <div className="mt-3 font-semibold">{user.name}</div>
              <div className="text-xs text-brand-muted">{user.email}</div>
            </div>
            <div className="space-y-1 border-t border-slate-100 p-2 dark:border-slate-700">
              <Link to="/settings" onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm hover:bg-slate-50 dark:hover:bg-slate-700"><Cog className="h-4 w-4" />Profile & Settings</Link>
              <button onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-slate-700"><LogOut className="h-4 w-4" />Log out</button>
            </div>
          </div>)}
      </div>
    </div>)
}
