
import { useEffect, useState } from 'react'
import { api } from '../api'
import { useAuth } from '../auth'
import { Btn, Card, Err, Field, Head, Bar } from '../ui'

export default function Settings() {
  const { user, setUser, signOut } = useAuth()
  const [p, setP] = useState({ name: user.name, education_level: user.education_level || '', subjects: (user.preferred_subjects || []).join(', '), avatar_url: user.avatar_url || '' })
  const [s, setS] = useState({ theme: 'light', notify_email: true, notify_reminders: true, ...(user.settings || {}) })
  const [pw, setPw] = useState({ old_password: '', new_password: '' }), [msg, setMsg] = useState(''), [err, setErr] = useState('')
  const [usage, setUsage] = useState(null), [del, setDel] = useState('')

  useEffect(() => { api('/me/usage').then(setUsage).catch(() => {}) }, [])

  async function exportData() { try { const d = await api('/me/export'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' })); a.download = 'learnova-data.json'; a.click() } catch (e) { setErr(e.message) } }

  async function deleteAccount() {
    if (!confirm('This permanently deletes your account and all your data. Continue?')) return;

    try {
      await api('/me', {
        method: 'DELETE',
        body: { confirm: del }
      });

      setErr('');
      setMsg('Your Learnova account has been permanently deleted successfully!');

      localStorage.removeItem('token');
      sessionStorage.removeItem('token');

      setTimeout(() => {
        location.href = '/welcome';
      }, 3000);

    } catch (e) {
      setErr(e.message);
    }
  }

  const flash = m => { setMsg(m); setErr(''); setTimeout(() => setMsg(''), 3000) }

  async function saveProfile(extra = {}) {
    try { setUser(await api('/me', { method: 'PUT', body: { name: p.name, education_level: p.education_level, preferred_subjects: p.subjects.split(',').map(x => x.trim()).filter(Boolean), avatar_url: p.avatar_url, settings: s, ...extra } })); flash('Saved.') } catch (e) { setErr(e.message) }
  }

  function pickImage(e) {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > 300000) return setErr('Image must be under 300 KB.')
    const r = new FileReader();
    r.onload = () => setP({ ...p, avatar_url: r.result });
    r.readAsDataURL(f)
  }

  async function changePw() {
    try { await api('/me/password', { method: 'POST', body: pw }); setPw({ old_password: '', new_password: '' }); flash('Password changed.') } catch (e) { setErr(e.message) }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <Head title="Profile & Settings" />
      <Err msg={err} />
      {msg && <div className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-800">{msg}</div>}

      <Card className="space-y-4">
        <h2 className="font-semibold">Profile</h2>
        <div className="flex items-center gap-4">
          {p.avatar_url ? <img src={p.avatar_url} className="h-16 w-16 rounded-full object-cover" /> : <div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand text-xl font-bold text-white">{p.name[0]?.toUpperCase()}</div>}
          <label className="btn btn-ghost cursor-pointer">Change photo<input type="file" accept="image/*" hidden onChange={pickImage} /></label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Username"><input className="input" value={p.name} onChange={e => setP({ ...p, name: e.target.value })} /></Field>
          <Field label="Email"><input className="input bg-slate-50" value={user.email} disabled /></Field>
          <Field label="Educational level"><select className="input" value={p.education_level} onChange={e => setP({ ...p, education_level: e.target.value })}><option value="">Select…</option>{['High school', 'Undergraduate', 'Postgraduate', 'Professional'].map(x => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Preferred subjects"><input className="input" value={p.subjects} onChange={e => setP({ ...p, subjects: e.target.value })} placeholder="Math, Physics…" /></Field>
        </div>
        <Btn onClick={() => saveProfile()}>Save profile</Btn>
      </Card>

      <Card className="space-y-4">
        <h2 className="font-semibold">Preferences</h2>
        <Field label="Theme"><select className="input max-w-xs" value={s.theme} onChange={e => { const v = e.target.value; setS({ ...s, theme: v }); saveProfile({ settings: { ...s, theme: v } }) }}><option value="light">Light</option><option value="dark">Dark</option></select></Field>
        {[['notify_reminders', 'Study reminders'], ['notify_email', 'Email notifications']].map(([k, l]) => <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s[k]} onChange={e => setS({ ...s, [k]: e.target.checked })} />{l}</label>)}
        <Btn variant="soft" onClick={() => saveProfile()}>Save preferences</Btn>
      </Card>

      <Card className="space-y-4">
        <h2 className="font-semibold">Change password</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Current password"><input type="password" className="input" value={pw.old_password} onChange={e => setPw({ ...pw, old_password: e.target.value })} /></Field>
          <Field label="New password (8+ chars)"><input type="password" className="input" value={pw.new_password} onChange={e => setPw({ ...pw, new_password: e.target.value })} /></Field>
        </div>
        <Btn onClick={changePw} disabled={pw.new_password.length < 8 || !pw.old_password}>Update password</Btn>
      </Card>

      <Card className="space-y-4">
        <h2 className="font-semibold">Your data</h2>
        {usage && <div><div className="mb-1 flex justify-between text-sm"><span>AI requests today</span><span>{usage.used} / {usage.limit}</span></div><Bar pct={usage.used / usage.limit * 100} /></div>}
        <Btn variant="ghost" onClick={exportData}>Download my data</Btn>
        <div className="border-t border-slate-100 pt-4">
          <h3 className="text-sm font-medium text-red-600">Delete account</h3>
          <p className="text-xs text-brand-muted">Permanently removes your profile, library, chats and activity.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <input className="input max-w-xs" placeholder="Type DELETE to confirm" value={del} onChange={e => setDel(e.target.value)} />
            <Btn variant="danger" disabled={del !== 'DELETE'} onClick={deleteAccount}>Delete account</Btn>
          </div>
        </div>
      </Card>

      <Btn variant="danger" onClick={signOut}>Log out</Btn>
    </div>
  )
}
