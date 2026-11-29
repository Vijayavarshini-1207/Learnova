import { useRef, useState } from 'react'
import { Upload, Download, BookmarkPlus, Sparkles } from 'lucide-react'
import { api } from '../api'
import { exportAs, toast, Btn, Card, Err, Field, Head, MD, save } from '../ui'

const MODES = [['short', 'Short summary'], ['detailed', 'Detailed summary'], ['bullets', 'Bullet points'], ['chapters', 'Chapter-wise'], ['definitions', 'Important definitions'], ['key_concepts', 'Key concepts'], ['revision', 'Revision notes']]
export default function Summarizer() {
  const [text, setText] = useState(''), [topic, setTopic] = useState(''), [mode, setMode] = useState('short')
  const [out, setOut] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [msg, setMsg] = useState(''), [up, setUp] = useState(false)
  const file = useRef()
  async function upload(e) {
    const f = e.target.files[0]; if (!f) return; setErr(''); setUp(true)
    try { const fd = new FormData(); fd.append('file', f); setText((await api('/extract', { method: 'POST', form: fd })).text) } catch (x) { setErr(x.message) }
    setUp(false); e.target.value = ''
  }
  async function run() {
    if (!text.trim() && !topic.trim()) return setErr('Paste some material, upload a file, or enter a topic.')
    setErr(''); toast(''); setBusy(true)
    try { setOut((await api('/ai/summarize', { method: 'POST', body: { text, topic, mode } })).summary) } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  async function saveLib() {
    try { await api('/library', { method: 'POST', body: { kind: 'summary', title: (topic || text.slice(0, 50) || 'Summary') + ` (${mode})`, content: { summary: out, mode, original: text.slice(0, 20000) } } }); toast('Saved to your library.') } catch (x) { setErr(x.message) }
  }
  return (
    <div>
      <Head title="Notes Summarizer" sub="Upload a file, paste notes, or enter a topic." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <div className="flex items-center justify-between"><h2 className="font-semibold">Your material</h2>
            <Btn variant="ghost" loading={up} onClick={() => file.current.click()}><Upload className="h-4 w-4" />PDF / DOCX / TXT</Btn>
            <input ref={file} type="file" hidden accept=".pdf,.docx,.txt" onChange={upload} /></div>
          <textarea className="input h-64 resize-y" placeholder="Paste study material here…" value={text} onChange={e => setText(e.target.value)} />
          <Field label="Or enter a topic / subject"><input className="input" value={topic} onChange={e => setTopic(e.target.value)} placeholder="e.g. Photosynthesis" /></Field>
          <Field label="Output type"><select className="input" value={mode} onChange={e => setMode(e.target.value)}>{MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Err msg={err} /><Btn onClick={run} loading={busy} className="w-full"><Sparkles className="h-4 w-4" />Generate</Btn>
        </Card>
        <Card>
          <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Generated result</h2>
            {out && <div className="flex gap-2"><Btn variant="ghost" onClick={() => exportAs('doc', topic || 'Summary', out)}><Download className="h-4 w-4" />Word</Btn><Btn variant="ghost" onClick={() => exportAs('pdf', topic || 'Summary', out)}>PDF</Btn><Btn variant="ghost" onClick={() => exportAs('md', topic || 'Summary', out)}>MD</Btn><Btn variant="soft" onClick={saveLib}><BookmarkPlus className="h-4 w-4" />Save</Btn></div>}</div>
          {msg && <p className="mb-2 text-sm text-teal-700">{msg}</p>}
          {busy ? <p className="text-sm text-brand-muted">Working on it…</p> : out ? <MD text={out} /> : <p className="text-sm text-brand-muted">Your summary will appear here.</p>}
        </Card>
      </div>
    </div>)
}