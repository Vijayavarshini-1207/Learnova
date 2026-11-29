import { useEffect, useState } from 'react'
import { Routes, Route, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom'
import { LayoutDashboard, FileText, ListChecks, Lightbulb, CalendarDays, MessageSquare, Library as LibIcon, History, Settings as Cog, PanelLeftClose, PanelLeftOpen, GraduationCap, LogOut, Menu } from 'lucide-react'
import { useAuth } from './auth'
import { api } from './api'
import { Spin, Toaster } from './ui'
import FloatingChat from './FloatingChat'
import HeaderActions from './HeaderActions'
import Login from './pages/Login'
import Landing from './pages/Landing'
import Legal from './pages/Legal'
import NotFound from './pages/NotFound'
import Dashboard from './pages/Dashboard'
import Summarizer from './pages/Summarizer'
import Quiz from './pages/Quiz'
import Explainer from './pages/Explainer'
import Planner from './pages/Planner'
import Chat from './pages/Chat'
import LibraryPage from './pages/Library'
import Activity from './pages/Activity'
import Settings from './pages/Settings'

const NAV = [
  ['/', 'Dashboard', LayoutDashboard], ['/summarizer', 'Notes Summarizer', FileText], ['/quiz', 'Quiz Generator', ListChecks],
  ['/explainer', 'Concept Explainer', Lightbulb], ['/planner', 'Study Planner', CalendarDays], ['/chat', 'AI Chat Assistant', MessageSquare],
  ['/library', 'My Library', LibIcon], ['/activity', 'Activity History', History], ['/settings', 'Profile & Settings', Cog],
]
const MODULE = { '/summarizer': 'summarizer', '/quiz': 'quiz', '/explainer': 'explainer', '/planner': 'planner', '/chat': 'chat' }

function Shell() {
  const { user, signOut } = useAuth()
  const [collapsed, setCollapsed] = useState(false), [open, setOpen] = useState(false)
  const loc = useLocation()
  useEffect(() => setOpen(false), [loc.pathname])
  // track minutes spent per module (counts only while the tab is visible)
  useEffect(() => {
    const mod = MODULE[loc.pathname]; if (!mod) return
    const id = setInterval(() => { if (!document.hidden) api('/activity/time', { method: 'POST', body: { module: mod, minutes: 1 } }).catch(() => {}) }, 60000)
    return () => clearInterval(id)
  }, [loc.pathname])
  const side = (
    <aside className={`flex h-full flex-col border-r border-slate-200 bg-white ${collapsed ? 'w-[72px]' : 'w-64'} transition-all dark:bg-slate-800`}>
      <div className="flex h-16 items-center gap-2 px-4 text-brand"><GraduationCap className="h-7 w-7 shrink-0" />{!collapsed && <span className="text-xl font-bold">Learnova</span>}</div>
      <nav className="flex-1 space-y-1 px-3 py-2">
        {NAV.map(([to, label, Icon]) => (
          <NavLink key={to} to={to} end={to === '/'} title={label}
            className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActive ? 'bg-brand text-white' : 'text-slate-600 hover:bg-brand-mint/40'}`}>
            <Icon className="h-5 w-5 shrink-0" />{!collapsed && label}
          </NavLink>))}
      </nav>
      <div className="space-y-1 border-t border-slate-200 p-3">
        <button onClick={() => setCollapsed(!collapsed)} className="hidden w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-500 hover:bg-slate-50 md:flex">
          {collapsed ? <PanelLeftOpen className="h-5 w-5" /> : <><PanelLeftClose className="h-5 w-5" />Collapse</>}</button>
        <button onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-red-600 hover:bg-red-50"><LogOut className="h-5 w-5" />{!collapsed && 'Log out'}</button>
      </div>
    </aside>)
  return (
    <div className="flex h-screen overflow-hidden">
      <div className="hidden md:block">{side}</div>
      {open && <div className="fixed inset-0 z-40 flex md:hidden"><div className="h-full">{side}</div><div className="flex-1 bg-black/30" onClick={() => setOpen(false)} /></div>}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 dark:bg-slate-800">
          <button className="md:hidden" onClick={() => setOpen(true)}><Menu className="h-6 w-6" /></button>
          <HeaderActions />
        </header>
        <main className="flex-1 overflow-y-auto p-5 md:p-10"><div className="mx-auto max-w-7xl"><Outlet /></div></main>
      </div>
      <FloatingChat />
    </div>)
}

export default function App() {
  const { user, ready } = useAuth()
  if (!ready) return <Spin />
  return (
    <>
    <Toaster />
    <Routes>
      <Route path="/welcome" element={<Landing />} />
      <Route path="/privacy" element={<Legal kind="privacy" />} />
      <Route path="/terms" element={<Legal kind="terms" />} />
      <Route path="/login" element={user ? <Navigate to="/" /> : <Login />} />
      <Route path="/reset" element={<Login reset />} />
      <Route element={user ? <Shell /> : <Navigate to="/welcome" />}>
        <Route index element={<Dashboard />} />
        <Route path="summarizer" element={<Summarizer />} /><Route path="quiz" element={<Quiz />} />
        <Route path="explainer" element={<Explainer />} /><Route path="planner" element={<Planner />} />
        <Route path="chat" element={<Chat />} /><Route path="library" element={<LibraryPage />} />
        <Route path="activity" element={<Activity />} /><Route path="settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
    </>)
}