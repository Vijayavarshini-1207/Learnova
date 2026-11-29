import { createContext, useContext, useEffect, useState } from 'react'
import { api, getToken } from './api'
const Ctx = createContext()
export const useAuth = () => useContext(Ctx)
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null), [ready, setReady] = useState(false)
  useEffect(() => { (getToken() ? api('/me').then(setUser).catch(() => {}) : Promise.resolve()).finally(() => setReady(true)) }, [])
  useEffect(() => { document.documentElement.classList.toggle('dark', user?.settings?.theme === 'dark') }, [user])
  const signIn = (d, remember = true) => { (remember ? localStorage : sessionStorage).setItem('token', d.token); setUser(d.user) }
  const signOut = async () => { try { await api('/auth/logout', { method: 'POST' }) } catch {}; localStorage.removeItem('token'); sessionStorage.removeItem('token'); setUser(null) }
  return <Ctx.Provider value={{ user, setUser, ready, signIn, signOut }}>{children}</Ctx.Provider>
}
