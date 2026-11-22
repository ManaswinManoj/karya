// Voice Note to CRM: the record approval card, the voice-note sender (upload / record / demo), and the field-map editor.
import { useEffect, useRef, useState } from 'react';
import { api, ApiError, useRoute, useToast, Icon, ago } from './lib.tsx';

const LANG_ATTR: Record<string, string> = { 'ta-IN': 'ta', 'hi-IN': 'hi', 'te-IN': 'te', 'kn-IN': 'kn', 'ml-IN': 'ml', 'mr-IN': 'mr', 'bn-IN': 'bn', 'gu-IN': 'gu', 'pa-IN': 'pa', 'od-IN': 'or', 'ur-IN': 'ur', 'en-IN': 'en' };
const Label = ({ children }: { children: React.ReactNode }) => <div className="muted" style={{ fontSize: '.8rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 6 }}>{children}</div>;
const REASONS = ['Wrong details', 'Not a real lead', 'Duplicate', 'Other'];
const inr = (n: unknown) => (typeof n === 'number' ? '₹' + n.toLocaleString('en-IN') : String(n ?? ''));

// ---------- approval card for a CRM record ----------
export function RecordApproval({ a, onDone }: { a: any; onDone: () => void }) {
  const toast = useToast();
  const c = a.context;
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(c.fields.map((f: any) => [f.key, f.type === 'money' && typeof f.value === 'number' ? (f.value >= 1e5 ? `${f.value / 1e5} lakh` : String(f.value)) : String(f.value ?? '')])));
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const [rejecting, setRejecting] = useState(false); const [reason, setReason] = useState('');
  const sp = c.speech ?? {};
  const approve = async () => {
    setBusy(true); setErr('');
    try { await api(`/api/approvals/${a.id}/approve`, { body: { fields: vals } }); toast({ text: `Saved to ${c.destination}.` }); onDone(); }
    catch (e: any) { setErr(e.message); setBusy(false); }
  };
  const reject = async () => {
    setBusy(true);
    try { await api(`/api/approvals/${a.id}/reject`, { body: { reason } }); toast({ text: 'Rejected. Nothing was saved.' }); onDone(); }
    catch (e: any) { toast({ text: e.message, kind: 'bad' }); setBusy(false); }
  };
  return <article className="card ap" aria-labelledby={`h-${a.id}`}>
    <header className="ap-head">
      <div className="row" style={{ gap: 8 }}><h3 id={`h-${a.id}`} style={{ margin: 0 }}>{c.automation}</h3>
        <span className={`chip ${a.risk === 'high' ? 'bad' : a.risk === 'check' ? 'warn' : 'ok'}`}>{a.risk === 'check' ? 'Check' : c.stage}</span>
        {sp.languageName && <span className="chip brand">{sp.languageName}</span>}</div>
      <small>{ago(a.created_at)} · {c.why}</small>
    </header>
    <div className="ap-body">
      <div className="stack">
        <div>
          <Label>Voice note{c.from ? <> from <span className="ink2" style={{ textTransform: 'none' }}>{String(c.from)}</span></> : <span style={{ textTransform: 'none', fontWeight: 500 }}> · sent from the app</span>}</Label>
          {sp.sample ? null : c.audio ? <audio controls preload="none" src={c.audio} style={{ width: '100%' }} aria-label="Play the voice note" /> : <p className="muted" style={{ margin: 0 }}>Transcript received without audio.</p>}
          {sp.note && <p className="muted" style={{ fontSize: '.84rem', marginTop: 6 }}>{sp.note}</p>}
        </div>
        <div><Label>What they said ({sp.languageName})</Label><div className="sunk ap-in" lang={LANG_ATTR[sp.language] ?? undefined}>{sp.native}</div></div>
        <div><Label>In English</Label><div className="sunk ap-in" lang="en">{sp.english}</div></div>
      </div>
      <div>
        <Label>New {c.object} for your CRM</Label>
        {err && <div className="err" role="alert">{err}</div>}
        <div className="stack">{c.fields.map((f: any) => {
          const idf = `f-${a.id}-${f.key}`, hint = f.issue ? `${idf}-i` : undefined;
          return <div key={f.key}>
            <label htmlFor={idf} style={{ marginBottom: 4 }}>{f.label}{f.required && <span aria-hidden> *</span>}</label>
            {f.type === 'enum'
              ? <select id={idf} value={vals[f.key]} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} aria-describedby={hint}><option value="">—</option>{f.options.map((o: string) => <option key={o}>{o}</option>)}</select>
              : f.key === 'summary' || f.key === 'items' ? <textarea id={idf} value={vals[f.key]} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} style={{ minHeight: 70 }} aria-describedby={hint} />
              : <input id={idf} value={vals[f.key]} inputMode={f.type === 'phone' ? 'tel' : f.type === 'email' ? 'email' : undefined} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} aria-describedby={hint} aria-invalid={!!f.issue} />}
            {f.type === 'money' && vals[f.key] && <div className="hint">Saved as rupees, e.g. "85 lakh" → ₹85,00,000</div>}
            {f.issue && <div id={hint} className="hint" style={{ color: 'var(--warn)', fontWeight: 600 }}>⚠ {f.issue}</div>}
          </div>;
        })}</div>
      </div>
    </div>
    <footer className="ap-foot">
      <div className="consequence"><Icon n="send" size={16} /><span><b>Approve will:</b> {c.consequence}</span></div>
      {rejecting ? <div>
        <div className="reasons" role="group" aria-label="Why reject?">{REASONS.map((r) => <button key={r} className="sm" aria-pressed={reason === r} onClick={() => setReason(r)}>{r}</button>)}</div>
        <div className="row" style={{ marginTop: 10 }}><button className="danger" onClick={reject} disabled={busy || !reason}>Reject, don't save</button><button className="ghost" onClick={() => setRejecting(false)}>Cancel</button></div>
      </div> : <div className="row">
        <button className="primary" onClick={approve} disabled={busy}>{busy && <span className="spinner" aria-hidden />}Approve and save</button>
        <button className="ghost danger" onClick={() => setRejecting(true)}>Reject</button>
      </div>}
    </footer>
  </article>;
}

// ---------- send a voice note: upload, record, or a demo sample ----------
async function upload(automationId: string, blob: Blob, demo?: string) {
  const q = new URLSearchParams(); if (demo) q.set('demo', demo);
  const res = await fetch(`/api/automations/${automationId}/audio?${q}`, { method: 'POST', headers: { 'content-type': blob.type || 'application/octet-stream' }, body: blob, credentials: 'same-origin' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const m = String(data.error ?? 'Upload failed'); throw new ApiError(res.status, m.charAt(0).toUpperCase() + m.slice(1)); }
  return data as { runId: string; test: boolean };
}

export function VoiceSender({ automationId, provider }: { automationId: string; provider: string }) {
  const toast = useToast(); const { go } = useRoute();
  const [busy, setBusy] = useState(false); const [rec, setRec] = useState<MediaRecorder | null>(null); const [secs, setSecs] = useState(0);
  const chunks = useRef<Blob[]>([]);
  useEffect(() => { if (!rec) return; const t = setInterval(() => setSecs((s) => { if (s >= 299) rec.stop(); return s + 1; }), 1000); return () => clearInterval(t); }, [rec]);
  const send = async (blob: Blob, demo?: string) => {
    setBusy(true);
    try { const r = await upload(automationId, blob, demo); toast({ text: r.test ? 'Sent as a test (voice notes are on Growth and above). Opening the run…' : 'Voice note received. Opening the run…' }); setTimeout(() => go(`/app/activity/${r.runId}`), 600); }
    catch (e: any) { toast({ text: e.message, kind: 'bad' }); } finally { setBusy(false); }
  };
  const record = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported?.(t)) ?? '';
      const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      chunks.current = [];
      r.ondataavailable = (e) => chunks.current.push(e.data);
      r.onstop = () => { stream.getTracks().forEach((t) => t.stop()); setRec(null); const blob = new Blob(chunks.current, { type: (r.mimeType || 'audio/webm').split(';')[0] }); if (blob.size) send(blob); };
      r.start(); setSecs(0); setRec(r);
    } catch { toast({ text: 'Microphone not available. Allow mic access, or upload a file instead.', kind: 'bad' }); }
  };
  return <section className="card" aria-labelledby="vs">
    <h2 id="vs">Send a voice note</h2>
    <p className="ink2">Customers' voice notes arrive here automatically from WhatsApp or your call system. You can also send one yourself.</p>
    <p className="muted" style={{ fontSize: '.88rem' }}>Speech engine: <b>{provider === 'demo' ? 'Demo (sample transcripts)' : provider}</b>{provider === 'demo' && <> · connect <b>Sarvam AI</b> in Connections to transcribe real audio in 22 Indian languages</>}</p>
    <div className="row" style={{ marginTop: 8 }}>
      <label className="btn primary" style={{ margin: 0, opacity: busy ? .55 : 1 }}>
        <input type="file" accept="audio/*,.ogg,.opus,.m4a,.amr" className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) send(f); e.target.value = ''; }} />
        Upload audio
      </label>
      {rec ? <button className="danger" onClick={() => rec.stop()} aria-live="polite"><span className="dot" aria-hidden /> Stop and send ({Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')})</button>
        : <button onClick={record} disabled={busy}>Record from mic</button>}
    </div>
    {provider === 'demo' && <div style={{ marginTop: 14 }}>
      <div className="muted" style={{ fontSize: '.88rem', marginBottom: 6 }}>Or try a sample voice note:</div>
      <div className="row" role="group" aria-label="Sample voice notes">
        {[['ta', 'Tamil · property enquiry'], ['hi', 'Hindi · clinic appointment'], ['te', 'Telugu · cement order']].map(([k, l]) => <button key={k} className="sm" disabled={busy} onClick={() => send(new Blob([`demo-${k}`], { type: 'audio/ogg' }), k)}>{l}</button>)}
      </div>
    </div>}
  </section>;
}

// ---------- field map editor ----------
const TYPES = [['text', 'Text'], ['phone', 'Phone'], ['email', 'Email'], ['money', 'Amount (₹)'], ['number', 'Number'], ['enum', 'Choice'], ['date', 'Date']];
const OBJECTS = ['lead', 'contact', 'deal', 'ticket', 'order', 'appointment'];
const OPS: [string, string][] = [['eq', 'is'], ['contains', 'contains'], ['gte', 'is at least'], ['lte', 'is at most'], ['filled', 'is filled in']];
const keyOf = (label: string) => label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);

// CRM layouts already read this session, so saving (which re-renders the editor) keeps the dropdowns.
const crmCache = new Map<string, any>();

export function FieldMapEditor({ automationId, initial, presets, onSaved }: { automationId: string; initial: any; presets: any[]; onSaved: () => void }) {
  const toast = useToast();
  const [m, setM] = useState<any>(() => structuredClone(initial));
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [crm, setCrmState] = useState<{ source: string; fields: any[]; provider: string } | null>(() => crmCache.get(automationId) ?? null); const [reading, setReading] = useState(false);
  const setCrm = (v: any) => { crmCache.set(automationId, v); setCrmState(v); };
  const dirty = JSON.stringify(m) !== JSON.stringify(initial);
  const crmName = m.destination.type === 'crm' ? ({ zoho_crm: 'Zoho CRM', zoho_bigin: 'Zoho Bigin', hubspot: 'HubSpot', gsheets: 'Google Sheets' } as Record<string, string>)[m.destination.provider] : '';
  const readFields = async () => {
    setReading(true); setErr('');
    try {
      // Read the layout of the CRM picked on screen, even before the change is saved.
      const r = await api(`/api/automations/${automationId}/crm-fields?${new URLSearchParams({ provider: m.destination.provider ?? '', object: m.object ?? '' })}`);
      setCrm(r);
      // Fill in suggested CRM names only where the business hasn't chosen one.
      setM((cur: any) => ({ ...cur, fields: cur.fields.map((f: any) => (f.crmField || !r.suggested[f.key] ? f : { ...f, crmField: r.suggested[f.key] })) }));
      toast({ text: r.source === 'live' ? `Read ${r.fields.length} fields from your ${crmName}.` : `Showing a sample ${crmName} layout. Connect ${crmName} to read your real fields.` });
    } catch (e: any) { setErr(e.message); } finally { setReading(false); }
  };
  const mapped = new Set([...m.fields.map((f: any) => f.crmField).filter(Boolean), ...Object.keys(m.constants ?? {}), ...(m.stageField ? [m.stageField] : [])]);
  const missingRequired = (crm?.fields ?? []).filter((f) => f.required && !mapped.has(f.name));
  const stageOptions: string[] | undefined = crm?.fields.find((f) => f.name === m.stageField)?.options;
  const badStages = stageOptions ? [m.defaultStage, ...m.stages.map((x: any) => x.stage)].filter((x: string) => !stageOptions.includes(x)) : [];
  const setConst = (k: string, v: string) => { const c = { ...(m.constants ?? {}) }; if (v === '') delete c[k]; else c[k] = v; setM({ ...m, constants: c }); };
  const setField = (i: number, patch: any) => setM({ ...m, fields: m.fields.map((f: any, j: number) => (j === i ? { ...f, ...patch } : f)) });
  const save = async () => {
    setBusy(true); setErr('');
    try { await api(`/api/automations/${automationId}`, { method: 'PATCH', body: { fieldMap: m } }); toast({ text: 'CRM fields saved. New voice notes use them right away.' }); onSaved(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return <section className="card" aria-labelledby="fm">
    <div className="row between"><h2 id="fm" style={{ margin: 0 }}>What goes into your CRM</h2>{dirty && <span className="chip warn">Unsaved changes</span>}</div>
    <p className="ink2" style={{ marginTop: 6 }}>Karya fills these fields from what the customer said, in English. Choice fields only ever use your options, and phone numbers or amounts that weren't actually said are flagged for you.</p>
    {err && <div className="err" role="alert">{err}</div>}
    <div className="grid2">
      <div className="field"><label htmlFor="fm-preset">Start from</label>
        <select id="fm-preset" value={m.preset} onChange={(e) => { const p = presets.find((x) => x.id === e.target.value); if (p) setM({ ...structuredClone(p.map), destination: m.destination }); }}>
          {presets.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}{!presets.some((p) => p.id === m.preset) && <option value={m.preset}>Custom</option>}
        </select></div>
      <div className="field"><label htmlFor="fm-obj">Create a</label>
        <select id="fm-obj" value={m.object} onChange={(e) => setM({ ...m, object: e.target.value })}>{OBJECTS.map((o) => <option key={o} value={o}>{o}</option>)}</select></div>
    </div>
    <fieldset style={{ border: 0, padding: 0, margin: '0 0 16px' }}>
      <legend style={{ fontWeight: 600, fontSize: '.93rem', marginBottom: 6 }}>Send it to</legend>
      <div className="row">
        {[['zoho_crm', 'Zoho CRM'], ['zoho_bigin', 'Zoho Bigin'], ['hubspot', 'HubSpot'], ['gsheets', 'Google Sheets'], ['webhook', 'Any app (webhook)']].map(([v, l]) => {
          const on = v === 'webhook' ? m.destination.type === 'webhook' : m.destination.type === 'crm' && m.destination.provider === v;
          return <label key={v} className="check" style={{ marginRight: 12 }}><input type="radio" name="dest" checked={on} onChange={() => setM({ ...m, destination: v === 'webhook' ? { type: 'webhook', url: m.destination.url ?? '' } : { type: 'crm', provider: v } })} />{l}</label>;
        })}
      </div>
      {m.destination.type === 'webhook' && <div className="field" style={{ marginTop: 10 }}><label htmlFor="fm-url">Webhook address</label><input id="fm-url" type="url" placeholder="https://hooks.zapier.com/…" value={m.destination.url} onChange={(e) => setM({ ...m, destination: { type: 'webhook', url: e.target.value } })} /><div className="hint">Karya POSTs JSON with the fields, the stage and both transcripts. Works with Zapier, Make, n8n or your CRM's API.</div></div>}
    </fieldset>
    {m.destination.type === 'crm' && m.destination.provider !== 'gsheets' && <div className="sunk" style={{ marginBottom: 16 }}>
      <div className="row between"><span><b>Match your {crmName} fields</b><br /><span className="muted" style={{ fontSize: '.88rem' }}>Karya reads your {crmName} layout and suggests where each detail goes.</span></span>
        <button className="sm" onClick={readFields} disabled={reading}>{reading && <span className="spinner" aria-hidden />}{crm ? 'Read again' : `Read fields from ${crmName}`}</button></div>
      {crm && <p className="muted" style={{ fontSize: '.86rem', margin: '8px 0 0' }}>{crm.source === 'live' ? `Live from your ${crmName}: ${crm.fields.length} fields.` : `Sample layout. Connect ${crmName} in Connections to use your real fields.`}</p>}
      {missingRequired.length > 0 && <div style={{ marginTop: 10 }} role="status"><b style={{ color: 'var(--warn)' }}>⚠ {crmName} requires {missingRequired.map((f) => f.label).join(', ')}.</b> Map a field to {missingRequired.length > 1 ? 'them' : 'it'} below, or set a fixed value:
        <div className="stack" style={{ marginTop: 8 }}>{missingRequired.map((f) => <div key={f.name} className="row" style={{ gap: 8 }}><label htmlFor={`k-${f.name}`} style={{ margin: 0, minWidth: 120 }}>{f.label}</label><input id={`k-${f.name}`} placeholder="e.g. Individual" style={{ maxWidth: 260 }} onBlur={(e) => e.target.value && setConst(f.name, e.target.value)} /></div>)}</div></div>}
    </div>}
    <h3>Fields</h3>
    <div className="stack">{m.fields.map((f: any, i: number) => <div key={i} className="sunk">
      <div className="grid2" style={{ gap: 10 }}>
        <div><label htmlFor={`fl-${i}`}>Field</label><input id={`fl-${i}`} value={f.label} onChange={(e) => setField(i, { label: e.target.value, ...(f._new ? { key: keyOf(e.target.value) } : {}) })} /></div>
        <div><label htmlFor={`ft-${i}`}>Type</label><select id={`ft-${i}`} value={f.type} onChange={(e) => setField(i, { type: e.target.value, options: e.target.value === 'enum' ? f.options ?? [] : undefined })}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
        {f.type === 'enum' && <div><label htmlFor={`fo-${i}`}>Options (comma separated)</label><input id={`fo-${i}`} value={(f.options ?? []).join(', ')} onChange={(e) => setField(i, { options: e.target.value.split(',').map((s: string) => s.trim()) })} /></div>}
        <div><label htmlFor={`fc-${i}`}>Saved in {crmName || 'your CRM'} as</label>{crm
          ? <select id={`fc-${i}`} value={f.crmField ?? ''} onChange={(e) => setField(i, { crmField: e.target.value || undefined })}><option value="">— not saved —</option>{crm.fields.map((c) => <option key={c.name} value={c.name}>{c.label}{c.required ? ' *' : ''}</option>)}</select>
          : <input id={`fc-${i}`} value={f.crmField ?? ''} placeholder={f.key} onChange={(e) => setField(i, { crmField: e.target.value || undefined })} />}</div>
      </div>
      <div className="row between" style={{ marginTop: 8 }}>
        <label className="check"><input type="checkbox" checked={!!f.required} onChange={(e) => setField(i, { required: e.target.checked })} />Required</label>
        <button className="sm ghost danger" onClick={() => setM({ ...m, fields: m.fields.filter((_: any, j: number) => j !== i) })} aria-label={`Remove ${f.label}`}>Remove</button>
      </div>
    </div>)}</div>
    <button className="sm" style={{ marginTop: 10 }} onClick={() => setM({ ...m, fields: [...m.fields, { key: '', label: '', type: 'text', _new: true }] })}>+ Add a field</button>
    <h3 style={{ marginTop: 20 }}>Always set</h3>
    <p className="muted" style={{ fontSize: '.88rem', marginTop: 0 }}>Fixed values on every record, e.g. Lead Source = Voice Note.</p>
    <div className="stack">{Object.entries(m.constants ?? {}).map(([k, v]) => <div key={k} className="row" style={{ gap: 8 }}>
      <code>{crm?.fields.find((f) => f.name === k)?.label ?? k}</code><span>=</span>
      <label className="sr-only" htmlFor={`cv-${k}`}>Value for {k}</label><input id={`cv-${k}`} value={String(v)} onChange={(e) => setConst(k, e.target.value)} style={{ maxWidth: 220 }} />
      <button className="sm ghost danger" onClick={() => setConst(k, '')} aria-label={`Remove ${k}`}>×</button></div>)}</div>
    <AddConstant crm={crm?.fields} onAdd={setConst} />
    <h3 style={{ marginTop: 20 }}>Pipeline stage</h3>
    {crm && <div className="field" style={{ maxWidth: 360 }}><label htmlFor="fm-sf">Stage goes into</label><select id="fm-sf" value={m.stageField ?? ''} onChange={(e) => setM({ ...m, stageField: e.target.value || undefined })}><option value="">— only in the description —</option>{crm.fields.filter((f) => f.type === 'enum').map((f) => <option key={f.name} value={f.name}>{f.label}</option>)}</select>{stageOptions && <div className="hint">Stages below must be one of: {stageOptions.join(', ')}</div>}</div>}
    <div className="stack">{m.stages.map((s: any, i: number) => <div key={i} className="row" style={{ gap: 8 }}>
      <span>If</span>
      <label className="sr-only" htmlFor={`sf-${i}`}>Field</label><select id={`sf-${i}`} value={s.field} onChange={(e) => setM({ ...m, stages: m.stages.map((x: any, j: number) => (j === i ? { ...x, field: e.target.value } : x)) })} style={{ width: 'auto' }}>{m.fields.map((f: any) => <option key={f.key || f.label} value={f.key}>{f.label}</option>)}</select>
      <label className="sr-only" htmlFor={`so-${i}`}>Condition</label><select id={`so-${i}`} value={s.op} onChange={(e) => setM({ ...m, stages: m.stages.map((x: any, j: number) => (j === i ? { ...x, op: e.target.value } : x)) })} style={{ width: 'auto' }}>{OPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      {s.op !== 'filled' && <><label className="sr-only" htmlFor={`sv-${i}`}>Value</label><input id={`sv-${i}`} value={s.value ?? ''} onChange={(e) => setM({ ...m, stages: m.stages.map((x: any, j: number) => (j === i ? { ...x, value: e.target.value } : x)) })} style={{ width: 140 }} /></>}
      <span>then stage</span>
      <label className="sr-only" htmlFor={`ss-${i}`}>Stage</label>{stageOptions
        ? <select id={`ss-${i}`} value={s.stage} onChange={(e) => setM({ ...m, stages: m.stages.map((x: any, j: number) => (j === i ? { ...x, stage: e.target.value } : x)) })} style={{ width: 'auto' }}>{!stageOptions.includes(s.stage) && <option value={s.stage}>{s.stage} (not in CRM)</option>}{stageOptions.map((o) => <option key={o}>{o}</option>)}</select>
        : <input id={`ss-${i}`} value={s.stage} onChange={(e) => setM({ ...m, stages: m.stages.map((x: any, j: number) => (j === i ? { ...x, stage: e.target.value } : x)) })} style={{ width: 140 }} />}
      <button className="sm ghost danger" onClick={() => setM({ ...m, stages: m.stages.filter((_: any, j: number) => j !== i) })} aria-label="Remove rule">×</button>
    </div>)}</div>
    <div className="row" style={{ marginTop: 10 }}>
      <button className="sm" onClick={() => setM({ ...m, stages: [...m.stages, { field: m.fields[0]?.key, op: 'eq', value: '', stage: 'Hot' }] })}>+ Add a rule</button>
      <label htmlFor="fm-def" style={{ margin: 0 }}>Otherwise</label>{stageOptions
        ? <select id="fm-def" value={m.defaultStage} onChange={(e) => setM({ ...m, defaultStage: e.target.value })} style={{ width: 'auto' }}>{!stageOptions.includes(m.defaultStage) && <option value={m.defaultStage}>{m.defaultStage} (not in CRM)</option>}{stageOptions.map((o) => <option key={o}>{o}</option>)}</select>
        : <input id="fm-def" value={m.defaultStage} onChange={(e) => setM({ ...m, defaultStage: e.target.value })} style={{ width: 160 }} />}
    </div>
    <div className="field" style={{ marginTop: 16, maxWidth: 360 }}><label htmlFor="fm-dd">Match existing customers by</label><select id="fm-dd" value={m.dedupeBy} onChange={(e) => setM({ ...m, dedupeBy: e.target.value })}><option value="phone">Phone number</option><option value="email">Email</option><option value="none">Always create new</option></select></div>
    {badStages.length > 0 && <div className="err" role="alert">{[...new Set(badStages)].join(', ')} {badStages.length > 1 ? "aren't" : "isn't"} a {crm?.fields.find((f) => f.name === m.stageField)?.label} in your {crmName}. Pick from its options above.</div>}
    <div className="row"><button className="primary" onClick={save} disabled={busy || !dirty || badStages.length > 0}>{busy && <span className="spinner" aria-hidden />}Save CRM fields</button>{dirty && <button className="ghost" onClick={() => setM(structuredClone(initial))}>Discard changes</button>}</div>
  </section>;
}

function AddConstant({ crm, onAdd }: { crm?: any[]; onAdd: (k: string, v: string) => void }) {
  const [k, setK] = useState(''); const [v, setV] = useState('');
  const opts = crm?.find((f) => f.name === k)?.options as string[] | undefined;
  return <div className="row" style={{ gap: 8, marginTop: 8 }}>
    <label className="sr-only" htmlFor="ac-k">CRM field</label>{crm
      ? <select id="ac-k" value={k} onChange={(e) => { setK(e.target.value); setV(''); }} style={{ width: 'auto' }}><option value="">Pick a field…</option>{crm.map((f) => <option key={f.name} value={f.name}>{f.label}</option>)}</select>
      : <input id="ac-k" placeholder="CRM field, e.g. Lead_Source" value={k} onChange={(e) => setK(e.target.value)} style={{ maxWidth: 220 }} />}
    <label className="sr-only" htmlFor="ac-v">Value</label>{opts
      ? <select id="ac-v" value={v} onChange={(e) => setV(e.target.value)} style={{ width: 'auto' }}><option value="">Value…</option>{opts.map((o) => <option key={o}>{o}</option>)}</select>
      : <input id="ac-v" placeholder="Value" value={v} onChange={(e) => setV(e.target.value)} style={{ maxWidth: 200 }} />}
    <button className="sm" disabled={!k || !v} onClick={() => { onAdd(k, v); setK(''); setV(''); }}>+ Add</button>
  </div>;
}

export { inr };
