import { useState } from 'react'
import { Sparkles, BookmarkPlus, Send } from 'lucide-react'
import { api } from '../api'
import { toast, Btn, Card, Err, Field, Head, MD } from '../ui'

const STYLES = [['simple', 'Simple English'], ['step_by_step', 'Step by step'], ['examples', 'Real-world examples'], ['key_points', 'Key points'], ['terminology', 'Difficult terminology'], ['pros_cons', 'Advantages & disadvantages'], ['practice', 'Practice questions']]
export default function Explainer() {
  const [f, setF] = useState({ topic: '', subject: '', level: 'beginner', style: 'simple' })
  const [out, setOut] = useState(''), [follow, setFollow] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [msg, setMsg] = useState('')
  const set = k => e => setF({ ...f, [k]: e.target.value })
  async function run(followup = '') {
    if (!f.topic.trim()) return setErr('Enter a topic to explain.')
    setErr(''); toast(''); setBusy(true)
    try { const r = await api('/ai/explain', { method: 'POST', body: { ...f, followup } }); setOut(o => followup ? o + `\n\n---\n**Follow-up:** ${followup}\n\n` + r.explanation : r.explanation); setFollow('') }
    catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  async function saveLib() { try { await api('/library', { method: 'POST', body: { kind: 'concept', title: f.topic, subject: f.subject, content: { explanation: out, ...f } } }); toast('Saved to your library.') } catch (x) { setErr(x.message) } }
  return (
    <div><Head title="Concept Explainer" sub="Get clear, student-friendly explanations at your level." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="space-y-4 self-start">
          <Field label="Topic"><input className="input" value={f.topic} onChange={set('topic')} placeholder="e.g. Binary search" /></Field>
          <Field label="Subject"><input className="input" value={f.subject} onChange={set('subject')} placeholder="e.g. Computer Science" /></Field>
          <Field label="Level"><select className="input" value={f.level} onChange={set('level')}><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select></Field>
          <Field label="Explain as"><select className="input" value={f.style} onChange={set('style')}>{STYLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Err msg={err} /><Btn onClick={() => run()} loading={busy && !follow} className="w-full"><Sparkles className="h-4 w-4" />Explain</Btn>
        </Card>
        <Card className="lg:col-span-2">
          {out ? <>
            <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">{f.topic}</h2><Btn variant="soft" onClick={saveLib}><BookmarkPlus className="h-4 w-4" />Save</Btn></div>
            {msg && <p className="mb-2 text-sm text-teal-700">{msg}</p>}<MD text={out} />
            <div className="mt-5 flex gap-2 border-t border-slate-100 pt-4"><input className="input" placeholder="Ask a follow-up question…" value={follow} onChange={e => setFollow(e.target.value)} onKeyDown={e => e.key === 'Enter' && follow.trim() && run(follow)} />
              <Btn loading={busy && !!follow} onClick={() => follow.trim() && run(follow)}><Send className="h-4 w-4" /></Btn></div>
          </> : <p className="text-sm text-brand-muted">{busy ? 'Working on it…' : 'Your explanation will appear here.'}</p>}
        </Card>
      </div></div>)
}