// Production (served by the backend): same address, API under /api. Local dev: set VITE_API_URL in frontend/.env
const BASE = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:8000')
export const getToken = () => localStorage.getItem('token') || sessionStorage.getItem('token')
export async function api(path, { method = 'GET', body, form } = {}) {
  const headers = {}; const t = getToken()
  if (t) headers.Authorization = 'Bearer ' + t
  if (body) headers['Content-Type'] = 'application/json'
  let r
  try { r = await fetch(BASE + path, { method, headers, body: form || (body ? JSON.stringify(body) : undefined) }) }
  catch { throw new Error('Cannot reach the server. Is the backend running?') }
  if (r.status === 401 && t) { localStorage.removeItem('token'); sessionStorage.removeItem('token'); location.href = '/login' }
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(typeof d.detail === 'string' ? d.detail : d.detail?.[0]?.msg || 'Request failed')
  return d
}

// Streams a chat answer from /chat/stream (server-sent events)
export async function streamChat(body, onCid, onText) {
  let r
  try { r = await fetch(BASE + '/chat/stream', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + getToken() }, body: JSON.stringify(body) }) }
  catch { throw new Error('Cannot reach the server. Is the backend running?') }
  if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(typeof d.detail === 'string' ? d.detail : 'Request failed') }
  const reader = r.body.getReader(), dec = new TextDecoder(); let buf = ''
  while (true) {
    const { done, value } = await reader.read(); if (done) break
    buf += dec.decode(value, { stream: true })
    const parts = buf.split('\n\n'); buf = parts.pop()
    for (const p of parts) {
      if (!p.startsWith('data: ')) continue
      const j = JSON.parse(p.slice(6))
      if (j.error) throw new Error(j.error)
      if (j.cid) onCid(j.cid)
      if (j.t) onText(j.t)
    }
  }
}
