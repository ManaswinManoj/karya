// Automations, connections, brand, knowledge, activity, insights, billing, settings, admin.
import { useEffect, useState, type FormEvent } from 'react';
import { api, Link, useApi, useRoute, useT, useToast, Icon, Empty, Loading, ErrorBox, Status, ago, inr } from './lib.tsx';
import { LEVELS, type Me } from './app.tsx';
import { VoiceSender, FieldMapEditor } from './voice.tsx';

const Head = ({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) =>
  <div className="page-head"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{children}</div>;

// ---------- automations ----------
export function Automations({ onMe }: { onMe: () => void }) {
  const t = useT(); const toast = useToast(); const { go } = useRoute();
  const qs = new URLSearchParams(location.search);
  const [q, setQ] = useState(''); const [dq, setDq] = useState('');
  useEffect(() => { const h = setTimeout(() => setDq(q.trim()), 200); return () => clearTimeout(h); }, [q]);
  const { data: cat } = useApi<any>(`/api/templates${dq ? `?q=${encodeURIComponent(dq)}` : ''}`, [dq]);
  const { data: mine, reload } = useApi<any[]>('/api/automations');
  const [job, setJob] = useState(qs.get('job') ?? 'all');
  const [tab, setTab] = useState<'mine' | 'store'>(qs.get('tab') === 'store' ? 'store' : 'mine');
  const installedIds = new Set((mine ?? []).map((a) => a.templateId));
  const install = async (id: string) => {
    try { const a = await api('/api/automations', { body: { templateId: id } }); toast({ text: `${a.name} is on. Try it with a sample.` }); reload(); onMe(); go(`/app/automations/${a.id}`); }
    catch (e: any) { toast({ text: e.message, kind: 'bad', action: e.status === 402 ? { label: 'Upgrade', run: () => go('/app/billing') } : undefined }); }
  };
  const showStore = tab === 'store' || (!!mine && mine.length === 0);
  const pick = (j: string) => { setJob(j); try { history.replaceState(null, '', `/app/automations?tab=store${j === 'all' ? '' : `&job=${j}`}`); } catch {} };
  const jobs: any[] = cat?.jobs ?? [];
  const label = (slug: string) => jobs.find((j) => j.slug === slug)?.label ?? 'Behind the scenes';
  const list: any[] = (cat?.templates ?? []).filter((x: any) => dq || job === 'all' || x.job === job);
  const groups = dq || job !== 'all' ? [{ key: 'r', title: '', items: list }] : [...jobs.map((j) => ({ key: j.slug, title: j.label, items: j.ids.map((id: string) => list.find((x) => x.id === id)).filter(Boolean) })), { key: 'behind', title: 'Behind the scenes', items: list.filter((x) => x.job === 'behind') }];
  const Row = ({ x }: { x: any }) => <li className="srow">
    <div className="grow"><b>{x.name}</b><div className="muted">{x.outcome}</div>
      <div className="appchips">{x.apps.map((a: any) => <span key={a.id} className={`chip ${a.live ? 'ok' : ''}`}>{a.name} · {a.live ? 'Live' : 'Preview'}</span>)}</div></div>
    {installedIds.has(x.id) ? <span className="chip ok">On</span> : <button className="sm" onClick={() => install(x.id)} aria-label={`Switch on ${x.name}`}>Switch on</button>}
  </li>;
  return <>
    <Head title={t('Automations')} sub="Switch on what you need. Each one shows the apps it uses, and asks before doing anything." />
    <div className="filters" role="group" aria-label="View">
      <button aria-pressed={!showStore} onClick={() => setTab('mine')}>Yours ({mine?.length ?? 0})</button>
      <button aria-pressed={showStore} onClick={() => setTab('store')}>{t('Store')} ({cat ? (dq ? 52 : cat.templates.length) : 52})</button>
    </div>
    {!showStore ? (!mine ? <Loading /> : <ul className="srows card">{mine.map((a) => <li key={a.id} className="srow"><Link to={`/app/automations/${a.id}`} className="grow" style={{ textDecoration: 'none', color: 'inherit' }}><b>{a.name}</b><div className="muted">{a.outcome}</div>
      <div className="muted" style={{ fontSize: '.86rem' }}>{a.runs === 0 ? 'No runs yet' : a.runs === 1 ? '1 run' : `${a.runs} runs`} · {LEVELS[a.autonomy].name}{a.eligibleL2 && a.autonomy < 2 ? ' · ready for auto-send' : ''}</div></Link>
      <span className={`chip ${a.status === 'active' ? 'ok' : ''}`}>{a.status === 'active' ? 'On' : 'Paused'}</span></li>)}</ul>) : <>
      <div className="field" style={{ maxWidth: 560 }}><label htmlFor="s" className="sr-only">Search automations</label><input id="s" type="search" placeholder="Search: invoice, khata, reviews, WhatsApp…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {!dq && <div className="filters jobchips" role="group" aria-label="Job"><button className="sm" aria-pressed={job === 'all'} onClick={() => pick('all')}>All {cat?.templates?.length ?? 52}</button>{jobs.map((j) => <button key={j.slug} className="sm" aria-pressed={job === j.slug} onClick={() => pick(j.slug)}>{j.label}</button>)}</div>}
      <p className="sr-only" aria-live="polite">{cat ? `${list.length} result${list.length === 1 ? '' : 's'}` : ''}</p>
      {!cat ? <Loading /> : list.length === 0 ? <Empty title={`No automation matches "${dq}"`}>Try "invoice", "reviews" or "follow up".</Empty> :
        groups.filter((g) => g.items.length).map((g) => <section key={g.key} className="sgroup" aria-label={g.title || 'Results'}>{g.title && <h2>{g.title}</h2>}{dq && <p className="muted">{list.length} result{list.length === 1 ? '' : 's'} for "{dq}"</p>}{job !== 'all' && !dq && <h2>{label(job)}</h2>}<ul className="srows card">{g.items.map((x: any) => <Row key={x.id} x={x} />)}</ul></section>)}
    </>}
  </>;
}

const NODE_LABEL: Record<string, string> = { speech: 'Listens', trigger: 'Starts when', ai_step: 'AI step', branch: 'Decides', action: 'Does', approval: 'Asks you', wait: 'Waits', loop: 'Repeats for each', function: 'Calculates', parallel: 'In parallel', subflow: 'Runs' };

export function AutomationDetail({ id, onMe }: { id: string; onMe: () => void }) {
  const toast = useToast(); const { go } = useRoute();
  const { data: a, error, reload } = useApi(`/api/automations/${id}`);
  const [input, setInput] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  if (error) return <ErrorBox msg={error} />;
  if (!a) return <Loading />;
  const sample = input ?? JSON.stringify(a.sample, null, 2);
  const run = async () => {
    let parsed; try { parsed = JSON.parse(sample); } catch { return toast({ text: 'The test input must be valid JSON.', kind: 'bad' }); }
    setBusy(true);
    try { const r = await api(`/api/automations/${id}/run`, { body: { input: parsed, test: true } }); toast({ text: 'Test started. Opening the run…' }); setTimeout(() => go(`/app/activity/${r.runId}`), 700); onMe(); }
    catch (e: any) { toast({ text: e.message, kind: 'bad' }); } finally { setBusy(false); }
  };
  const setLevel = async (lvl: number, override = false) => {
    try { await api(`/api/automations/${id}`, { method: 'PATCH', body: { autonomy: lvl, override } }); toast({ text: `Now: ${LEVELS[lvl].name}` }); reload(); }
    catch (e: any) { if (e.status === 409 && confirm(`${e.message}\n\nTurn it on anyway?`)) setLevel(lvl, true); else if (e.status !== 409) toast({ text: e.message, kind: 'bad' }); }
  };
  const toggle = async () => { await api(`/api/automations/${id}`, { method: 'PATCH', body: { status: a.status === 'active' ? 'paused' : 'active' } }); reload(); };
  const copy = (s: string) => navigator.clipboard?.writeText(s).then(() => toast({ text: 'Copied' }), () => {});
  return <>
    <p><Link to="/app/automations">← Automations</Link></p>
    <Head title={a.name} sub={a.outcome}><div className="row"><button onClick={toggle}>{a.status === 'active' ? 'Pause' : 'Resume'}</button></div></Head>
    <div className="stats">
      <div className="stat"><div className="n">{a.runs}</div><div className="l">Runs</div></div>
      <div className="stat"><div className="n">{a.approvals}</div><div className="l">Approved</div></div>
      <div className="stat"><div className="n">{a.approvals ? Math.round((a.edits / a.approvals) * 100) + '%' : '–'}</div><div className="l">Edited</div></div>
      <div className="stat"><div className="n">{a.rejections}</div><div className="l">Rejected</div></div>
    </div>
    <section className="card" aria-labelledby="lv"><h2 id="lv">How much should it do on its own?</h2>
      <p className="ink2">Start with "Ask first". Auto-send unlocks after 20 approvals with few edits{a.eligibleL2 ? <b> — this one is ready.</b> : ` (${a.approvals}/20 so far).`} A rejection moves it back one step.</p>
      <div className="ladder" role="group" aria-label="Autonomy">{LEVELS.map((l, i) => <button key={i} aria-pressed={a.autonomy === i} onClick={() => setLevel(i)}><b>{l.name}</b><span>{l.sub}</span></button>)}</div>
    </section>
    {a.pattern === 'voice' && <div className="stack" style={{ marginTop: 16 }}>
      <VoiceSender automationId={id} provider={a.speechProvider} />
      <FieldMapEditor key={JSON.stringify(a.fieldMap)} automationId={id} initial={a.fieldMap} presets={a.presets} onSaved={reload} />
    </div>}
    <div className="grid2" style={{ marginTop: 16 }}>
      <section className="card" aria-labelledby="st"><h2 id="st">What it does</h2>
        <ol className="timeline">{a.graph.nodes.map((n: any) => <li key={n.id}><span className="mark" aria-hidden /><b>{NODE_LABEL[n.kind] ?? n.kind}</b> <span className="ink2">{n.kind === 'trigger' ? n.source : n.kind === 'action' ? n.action : n.kind === 'speech' ? 'transcribes in the spoken language, then translates to English' : n.kind === 'ai_step' ? (n.fieldMap ? 'fills your CRM fields from the English transcript' : `${n.task}: ${n.instruction ?? ''}`) : n.kind === 'wait' ? `${Math.round(n.seconds / 3600)} h` : n.kind === 'branch' ? `on ${n.on}` : n.fn ?? ''}</span></li>)}</ol>
      </section>
      <section className="card" aria-labelledby="tr"><h2 id="tr">Try it safely</h2>
        <p className="ink2">Test runs use sample data and don't count towards your plan. Anything it would send waits in Approvals.</p>
        <label htmlFor="inp">Test input</label><textarea id="inp" className="mono" value={sample} onChange={(e) => setInput(e.target.value)} style={{ minHeight: 160 }} />
        <button className="primary" onClick={run} disabled={busy} style={{ marginTop: 10 }}>{busy && <span className="spinner" aria-hidden />}Run a test</button>
      </section>
    </div>
    <section className="card" aria-labelledby="cn"><h2 id="cn">Connect it to anything</h2>
      <p className="ink2">Send events from any app (Zapier, your website form, n8n) to this address. Keep the secret private.</p>
      <div className="field"><label htmlFor="wh">Webhook URL</label><div className="row" style={{ flexWrap: 'nowrap' }}><input id="wh" readOnly value={location.origin + a.webhook} className="mono" /><button className="sm" onClick={() => copy(location.origin + a.webhook)}>Copy</button></div></div>
      <div className="field"><label htmlFor="ws">Header <code>x-karya-secret</code></label><div className="row" style={{ flexWrap: 'nowrap' }}><input id="ws" readOnly type="password" value={a.webhookSecret} className="mono" /><button className="sm" onClick={() => copy(a.webhookSecret)}>Copy</button></div></div>
      <p className="muted" style={{ fontSize: '.88rem' }}>Apps it uses: {a.providers.join(', ')}. <Link to="/app/connections">Manage connections</Link></p>
    </section>
    <section className="card" aria-labelledby="rr"><h2 id="rr">Recent runs</h2>
      {a.recentRuns.length === 0 ? <p className="muted">No runs yet. Try a test above.</p> : <div className="table-wrap"><table><thead><tr><th>When</th><th>Status</th><th>Credits</th><th></th></tr></thead><tbody>{a.recentRuns.map((r: any) => <tr key={r.id}><td>{ago(r.created_at)}{r.test ? <span className="chip" style={{ marginLeft: 6 }}>test</span> : null}</td><td><Status s={r.status} /></td><td>{r.credits}</td><td><Link to={`/app/activity/${r.id}`}>Open</Link></td></tr>)}</tbody></table></div>}
    </section>
  </>;
}

// ---------- connections ----------
export function Connections() {
  const t = useT(); const toast = useToast();
  const { data, error, reload } = useApi<any[]>('/api/connections');
  const [open, setOpen] = useState<any>(null); const [key, setKey] = useState(''); const [account, setAccount] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  // Coming back from a CRM's sign-in page
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const ok = q.get('connected'), bad = q.get('error');
    if (ok) toast({ text: `${ok === 'zoho_crm' ? 'Zoho CRM' : ok === 'hubspot' ? 'HubSpot' : ok} is connected. Karya can now save records there.` });
    if (bad) toast({ text: bad, kind: 'bad' });
    if (ok || bad) history.replaceState(null, '', '/app/connections');
  }, []);
  const save = async () => {
    setBusy(true); setErr('');
    try { const r = await api(`/api/connections/${open.id}`, { body: open.auth === 'api_key' ? { key } : { account } }); toast({ text: `${open.name} connected${r.demo ? ' in demo mode' : ''}.` }); setOpen(null); setKey(''); setAccount(''); reload(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const remove = async (p: any) => { if (!confirm(`Disconnect ${p.name}? Automations using it will pause their sends.`)) return; await api(`/api/connections/${p.id}`, { method: 'DELETE' }); toast({ text: `${p.name} disconnected.` }); reload(); };
  const groups = [...new Set((data ?? []).map((p) => p.category))];
  return <>
    <Head title={t('Connections')} sub="Connect once. Every automation that needs the app can use it. Keys are encrypted for your workspace only." />
    {error && <ErrorBox msg={error} retry={reload} />}
    {!data ? <Loading /> : groups.map((g) => <section key={g} style={{ marginBottom: 20 }} aria-labelledby={`g-${g}`}>
      <h2 id={`g-${g}`} style={{ fontSize: '1.05rem' }}>{g}</h2>
      <div className="grid">{data.filter((p) => p.category === g).map((p) => <div key={p.id} className="card tpl">
        <div className="row between"><h3>{p.name}</h3>{p.connection ? <span className="chip ok"><span className="dot" aria-hidden />Connected</span> : p.usedBy.length ? <span className="chip warn">Needed</span> : null}</div>
        <p>{p.connection ? (p.connection.demo ? 'Demo · ' : '') + p.connection.label + (p.connection.last_used_at ? ` · used ${ago(p.connection.last_used_at)}` : '') : p.auth === 'oauth' ? 'Sign in with one click' : p.auth === 'api_key' ? 'Paste an API key' : 'Works with any app'}</p>
        {p.usedBy.length > 0 && <div className="muted" style={{ fontSize: '.84rem' }}>Used by {p.usedBy.slice(0, 2).join(', ')}{p.usedBy.length > 2 ? ` +${p.usedBy.length - 2}` : ''}</div>}
        {p.connection ? <button className="sm ghost danger" onClick={() => remove(p)}>Disconnect</button> : p.oauthReady ? <a className="btn sm primary" href={`/api/oauth/${p.id}/start`}>Sign in with {p.name}</a> : p.auth !== 'none' ? <button className="sm" onClick={() => { setOpen(p); setErr(''); }}>Connect</button> : <Link to="/app/automations" className="btn sm">Use a webhook</Link>}
      </div>)}</div>
    </section>)}
    {open && <div role="dialog" aria-modal="true" aria-labelledby="dlg-t" style={{ position: 'fixed', inset: 0, background: 'rgb(20 20 15 / .45)', display: 'grid', placeItems: 'center', zIndex: 50, padding: 16 }} onKeyDown={(e) => e.key === 'Escape' && setOpen(null)}>
      <div className="card dlg" style={{ width: 'min(100%, 500px)' }}>
        <h2 id="dlg-t">Connect {open.name}</h2>
        {err && <div className="err" role="alert">{err}</div>}
        {open.auth === 'oauth' ? <>
          <p className="ink2">You'll sign in on {open.name}'s own page. Karya will be able to:</p>
          <ul>{open.scopes?.map((s: string) => <li key={s}>{s}</li>)}</ul>
          <p className="muted" style={{ fontSize: '.88rem' }}>Karya never sees your password. You can disconnect any time. (This preview connects a demo account.)</p>
          <div className="field"><label htmlFor="acct">Account to show (optional)</label><input id="acct" value={account} onChange={(e) => setAccount(e.target.value)} placeholder="you@business.in" autoFocus /></div>
        </> : <>
          <p className="ink2"><b>Where to find it:</b> {open.keyHelp}</p>
          <div className="field"><label htmlFor="key">API key</label><input id="key" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} autoFocus /><div className="hint">Stored encrypted. Only the last 4 characters are ever shown.</div></div>
        </>}
        <div className="row"><button className="primary" onClick={save} disabled={busy || (open.auth === 'api_key' && !key.trim())}>{busy && <span className="spinner" aria-hidden />}{open.auth === 'oauth' ? `Continue to ${open.name}` : 'Save key'}</button><button className="ghost" onClick={() => setOpen(null)}>Cancel</button></div>
      </div>
    </div>}
  </>;
}

// ---------- brand brain ----------
export function Brand() {
  const t = useT(); const toast = useToast();
  const { data, reload } = useApi('/api/brand');
  const [edit, setEdit] = useState<any>(null);
  if (!data) return <Loading />;
  const b = edit ?? data.brand;
  const listField = (k: 'facts' | 'rules' | 'banned', label: string, hint: string) => <div className="field"><label htmlFor={k}>{label}</label><textarea id={k} value={b[k].join('\n')} onChange={(e) => setEdit({ ...b, [k]: e.target.value.split('\n') })} aria-describedby={`${k}-h`} /><div className="hint" id={`${k}-h`}>{hint}</div></div>;
  const save = async () => { await api('/api/brand', { method: 'PUT', body: b }); toast({ text: 'Brand Brain saved. New drafts use it right away.' }); setEdit(null); reload(); };
  const dismiss = async (id: string) => { await api(`/api/brand/candidates/${id}`, { method: 'DELETE' }); reload(); };
  const revert = async (v: number) => { if (!confirm(`Go back to version ${v}?`)) return; await api(`/api/brand/revert/${v}`, { body: {} }); toast({ text: `Back to version ${v}.` }); setEdit(null); reload(); };
  const candidates = data.candidates.filter((c: any) => c.status === 'candidate');
  return <>
    <Head title={t('Brand Brain')} sub={`How Karya sounds and what it knows. Version ${data.version}.`}>{edit && <div className="row"><button className="primary" onClick={save}>{t('Save')}</button><button className="ghost" onClick={() => setEdit(null)}>{t('Cancel')}</button></div>}</Head>
    {candidates.length > 0 && <section className="card" style={{ borderColor: 'var(--accent)' }} aria-labelledby="lrn"><h2 id="lrn">Karya noticed from your edits</h2>
      <ul className="stack" style={{ listStyle: 'none', padding: 0, margin: 0 }}>{candidates.map((c: any) => <li key={c.id} className="row between sunk"><span>{c.rule} <span className="muted">· seen {c.signals}×, becomes a rule at 3</span></span><button className="sm ghost" onClick={() => dismiss(c.id)}>Ignore</button></li>)}</ul>
    </section>}
    <div className="grid2" style={{ marginTop: 16 }}>
      <section className="card" aria-labelledby="voice"><h2 id="voice">Voice</h2>
        <div className="field"><label htmlFor="v">How you sound</label><input id="v" value={b.voice} onChange={(e) => setEdit({ ...b, voice: e.target.value })} /></div>
        <div className="field"><label htmlFor="lang">Language</label><select id="lang" value={b.language} onChange={(e) => setEdit({ ...b, language: e.target.value })}><option value="english">English</option><option value="hinglish">Hinglish (match the customer)</option><option value="hindi">Hindi</option></select></div>
        <div className="field"><label htmlFor="so">Sign-off</label><input id="so" value={b.signoff} onChange={(e) => setEdit({ ...b, signoff: e.target.value })} /></div>
        {listField('banned', 'Words never to use', 'One per line, e.g. "cheap", "guaranteed".')}
      </section>
      <section className="card" aria-labelledby="facts"><h2 id="facts">Facts and rules</h2>
        {listField('facts', 'Facts', 'Prices, timings, addresses. Replies can only quote numbers that are here or in Knowledge.')}
        {listField('rules', 'Rules', 'One per line, e.g. "Never promise delivery dates".')}
      </section>
    </div>
    <section className="card" aria-labelledby="hist"><h2 id="hist">History</h2>
      <div className="table-wrap"><table><thead><tr><th>Version</th><th>Change</th><th>When</th><th></th></tr></thead><tbody>{data.history.map((h: any) => <tr key={h.version}><td>v{h.version}</td><td>{h.note}</td><td>{ago(h.created_at)}</td><td>{h.version !== data.version && <button className="sm ghost" onClick={() => revert(h.version)}>Restore</button>}</td></tr>)}</tbody></table></div>
    </section>
  </>;
}

// ---------- knowledge ----------
export function Knowledge() {
  const t = useT(); const toast = useToast();
  const { data, reload } = useApi<any[]>('/api/knowledge');
  const [title, setTitle] = useState(''); const [text, setText] = useState(''); const [q, setQ] = useState(''); const [hits, setHits] = useState<any[] | null>(null);
  const add = async () => { try { const r = await api('/api/knowledge', { body: { title, text } }); toast({ text: `Added "${title}" (${r.chunks} sections).` }); setTitle(''); setText(''); reload(); } catch (e: any) { toast({ text: e.message, kind: 'bad' }); } };
  const del = async (d: any) => { if (!confirm(`Remove "${d.title}"? Karya will stop using it.`)) return; await api(`/api/knowledge/${d.id}`, { method: 'DELETE' }); reload(); };
  const find = async (e: React.FormEvent) => { e.preventDefault(); setHits(await api(`/api/knowledge/search?q=${encodeURIComponent(q)}`)); };
  return <>
    <Head title={t('Knowledge')} sub="Price lists, FAQs, policies. Karya answers only from what's here and in your Brand Brain." />
    <div className="grid2">
      <section className="card" aria-labelledby="add"><h2 id="add">Add a document</h2>
        <div className="field"><label htmlFor="kt">Title</label><input id="kt" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Price list 2026" /></div>
        <div className="field"><label htmlFor="kx">Text</label><textarea id="kx" value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the content here" style={{ minHeight: 160 }} /></div>
        <button className="primary" onClick={add} disabled={!title.trim() || !text.trim()}>Add</button>
      </section>
      <section className="card" aria-labelledby="test"><h2 id="test">Test what Karya finds</h2>
        <form onSubmit={find} className="row" style={{ flexWrap: 'nowrap' }}><label htmlFor="kq" className="sr-only">Search</label><input id="kq" value={q} onChange={(e) => setQ(e.target.value)} placeholder="root canal price" /><button>Search</button></form>
        {hits && (hits.length ? <ol className="stack" style={{ paddingLeft: 18, marginTop: 12 }}>{hits.map((h) => <li key={h.id} style={{ fontSize: '.92rem' }}>{h.text.slice(0, 240)}</li>)}</ol> : <p className="muted" style={{ marginTop: 12 }}>Nothing found. Add a document that covers it.</p>)}
      </section>
    </div>
    <section className="card" aria-labelledby="docs"><h2 id="docs">Your documents</h2>
      {!data ? <Loading /> : data.length === 0 ? <p className="muted">No documents yet.</p> : <div className="table-wrap"><table><thead><tr><th>Title</th><th>Source</th><th>Sections</th><th>Added</th><th></th></tr></thead><tbody>{data.map((d) => <tr key={d.id}><td>{d.title}</td><td>{d.source}</td><td>{d.chunks}</td><td>{ago(d.created_at)}</td><td><button className="sm ghost danger" onClick={() => del(d)} aria-label={`Remove ${d.title}`}>Remove</button></td></tr>)}</tbody></table></div>}
    </section>
  </>;
}

// ---------- activity ----------
export function Activity() {
  const t = useT();
  const { data, reload } = useApi<any[]>('/api/runs');
  return <>
    <Head title={t('Activity')} sub="Every run, step by step. Nothing happens off the record."><button onClick={reload}>Refresh</button></Head>
    {!data ? <Loading /> : data.length === 0 ? <Empty title="No runs yet" action={<Link to="/app/automations" className="btn primary">Try an automation</Link>}>Runs appear here the moment a message or event arrives.</Empty> :
      <div className="card" style={{ padding: 0 }}><div className="table-wrap"><table><thead><tr><th>Automation</th><th>Status</th><th>Credits</th><th>When</th></tr></thead><tbody>{data.map((r) => <tr key={r.id}><td><Link to={`/app/activity/${r.id}`}>{r.automation}</Link>{r.test ? <span className="chip" style={{ marginLeft: 6 }}>test</span> : null}</td><td><Status s={r.status} /></td><td>{r.credits}</td><td>{ago(r.created_at)}</td></tr>)}</tbody></table></div></div>}
  </>;
}

export function RunDetail({ id }: { id: string }) {
  const toast = useToast();
  const { data: r, error, reload } = useApi(`/api/runs/${id}`);
  const live = !!r && ['queued', 'running'].includes(r.status);
  useEffect(() => { if (!live) return; const tm = setTimeout(reload, 800); return () => clearTimeout(tm); }, [live, r]);
  if (error) return <ErrorBox msg={error} />;
  if (!r) return <Loading />;
  const replay = async () => { await api(`/api/runs/${id}/replay`, { body: {} }); toast({ text: 'Replaying from the failed step.' }); setTimeout(reload, 800); };
  return <>
    <p><Link to="/app/activity">← Activity</Link></p>
    <Head title={r.automation} sub={`Run ${r.id.slice(-8)} · ${ago(r.createdAt)} · ${r.credits} credits · $${r.costUsd.toFixed(4)} AI cost`}><div className="row"><Status s={r.status} />{r.status === 'waiting_approval' && <Link to="/app/approvals" className="btn primary sm">Review it</Link>}{r.status === 'failed' && <button className="sm" onClick={replay}>Replay</button>}</div></Head>
    {r.tainted && <p className="muted" style={{ fontSize: '.9rem' }}><Icon n="shield" size={16} /> Started by outside content, so it can only reply to the people in this conversation.</p>}
    <div className="grid2">
      <section className="card" aria-labelledby="story"><h2 id="story">What happened</h2>
        <ol className="timeline">{r.steps.map((s: any, i: number) => <li key={i}><span className={`mark ${s.status === 'error' || s.status === 'denied' ? 'error' : s.status === 'paused' ? 'waiting' : s.status}`} aria-hidden /><b>{s.node}</b> <span className="muted" style={{ fontSize: '.85rem' }}>{s.status}{s.model ? ` · ${s.model}` : ''}</span><div className="ink2" style={{ fontSize: '.92rem' }}>{s.note}</div></li>)}</ol>
        {live && <p className="muted row"><span className="spinner" aria-hidden /> Working…</p>}
      </section>
      <section className="card" aria-labelledby="out"><h2 id="out">What went out</h2>
        {r.outbox.length === 0 ? <p className="muted">Nothing was sent{r.status === 'waiting_approval' ? ' yet. It is waiting for you.' : '.'}</p> : r.outbox.map((o: any, i: number) => <div key={i} className="stack" style={{ marginBottom: 12 }}><div className="row"><span className="chip brand">{o.channel}</span><span className="ink2">to {o.to_addr}</span></div><div className="ap-draft">{o.body}</div></div>)}
        <details style={{ marginTop: 12 }}><summary>Input</summary><pre className="sunk mono" style={{ whiteSpace: 'pre-wrap', fontSize: '.82rem' }}>{JSON.stringify(r.input, null, 2)}</pre></details>
      </section>
    </div>
  </>;
}

function ResetLink() {
  const [email, setEmail] = useState(''); const [link, setLink] = useState(''); const [err, setErr] = useState('');
  const make = async (e: FormEvent) => {
    e.preventDefault(); setErr(''); setLink('');
    try { const r = await api('/api/admin/password-reset', { body: { email } }); setLink(r.link); } catch (e: any) { setErr(e.message); }
  };
  return <section className="card" style={{ marginTop: 16 }} aria-labelledby="pr"><h2 id="pr">Password reset link</h2>
    <p className="muted">Only after you have confirmed the request came from the account's own email. The link works once, for 24 hours.</p>
    <form onSubmit={make} className="row" noValidate><label className="sr-only" htmlFor="pr-email">Account email</label><input id="pr-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="owner@business.in" style={{ flex: 1, minWidth: 220 }} /><button className="primary">Make link</button></form>
    {err && <div className="err" role="alert" style={{ marginTop: 12 }}>{err}</div>}
    {link && <p style={{ marginTop: 12 }}><code style={{ wordBreak: 'break-all' }}>{link}</code></p>}
  </section>;
}

// ---------- insights ----------
export function Insights() {
  const t = useT();
  const { data: i } = useApi('/api/insights');
  if (!i) return <Loading />;
  const rows: [string, string | number, string][] = [
    ['Hours saved', i.hoursSaved, 'Based on typical minutes per task for each kind of automation'],
    ['Runs completed', `${i.completed} of ${i.runs}`, `${i.failed} failed`],
    ['Approval rate', i.approvalRate === null ? '–' : `${i.approvalRate}%`, 'Drafts you approved out of those you decided'],
    ['Edit rate', i.editRate === null ? '–' : `${i.editRate}%`, 'Lower means Karya sounds more like you. Under 10% unlocks auto-send'],
    ['Messages sent', i.messagesSent, 'Across all channels'],
    ['AI credits used', i.creditsUsed, `AI cost to us: $${i.costUsd}`],
  ];
  return <>
    <Head title={t('Insights')} sub="What Karya did for you, in plain numbers." />
    <div className="stats"><div className="stat"><div className="n">{i.hoursSaved}</div><div className="l">Hours saved</div></div><div className="stat"><div className="n">{i.completed}</div><div className="l">Jobs done</div></div><div className="stat"><div className="n">{i.approvalRate ?? '–'}{i.approvalRate !== null && '%'}</div><div className="l">Approved</div></div><div className="stat"><div className="n">{i.editRate ?? '–'}{i.editRate !== null && '%'}</div><div className="l">Edited</div></div></div>
    <section className="card"><div className="table-wrap"><table><tbody>{rows.map(([k, v, h]) => <tr key={k}><th scope="row" style={{ textTransform: 'none', letterSpacing: 0, fontSize: '.95rem', color: 'var(--ink)' }}>{k}</th><td style={{ fontVariantNumeric: 'tabular-nums' }}><b>{v}</b></td><td className="muted">{h}</td></tr>)}</tbody></table></div></section>
  </>;
}

// ---------- billing ----------
export function Billing({ onMe }: { onMe: () => void }) {
  const t = useT(); const toast = useToast();
  const { data: b, reload } = useApi('/api/billing');
  if (!b) return <Loading />;
  const change = async (plan: string) => { if (!confirm(`Switch to ${plan}? (Preview: no payment is taken.)`)) return; await api('/api/billing/plan', { body: { plan } }); toast({ text: 'Plan updated.' }); reload(); onMe(); };
  const topup = async () => { await api('/api/billing/topup', { body: { packs: 1 } }); toast({ text: 'Added 1,000 credits.' }); reload(); onMe(); };
  const usedPct = Math.min(100, Math.round((b.runsThisMonth / b.plan.runs) * 100));
  return <>
    <Head title={t('Billing')} sub={`You're on ${b.plan.name}.`} />
    <div className="grid2">
      <section className="card" aria-labelledby="cr"><h2 id="cr">AI credits</h2>
        <div className="stat" style={{ border: 0, padding: 0 }}><div className="n">{b.byok ? 'Your key' : b.credits.toLocaleString('en-IN')}</div><div className="l">{b.byok ? 'AI runs on your own OpenAI/Anthropic key, so credits are not used.' : 'A short reply uses about 5 credits; a classification uses 1.'}</div></div>
        {!b.byok && <div className="row" style={{ marginTop: 12 }}><button onClick={topup}>Buy 1,000 credits ({inr(500)})</button><Link to="/app/settings" className="btn ghost">Use your own AI key</Link></div>}
      </section>
      <section className="card" aria-labelledby="ru"><h2 id="ru">Runs this month</h2>
        <p><b>{b.runsThisMonth.toLocaleString('en-IN')}</b> of {b.plan.runs.toLocaleString('en-IN')}</p>
        <div className="meter" role="progressbar" aria-valuenow={usedPct} aria-valuemin={0} aria-valuemax={100} aria-label="Runs used"><span style={{ width: usedPct + '%' }} /></div>
        <p className="muted" style={{ marginTop: 8, fontSize: '.9rem' }}>{b.plan.automations >= 999 ? 'All' : b.plan.automations} automations · {b.plan.users} users</p>
      </section>
    </div>
    <h2 style={{ marginTop: 24 }}>Plans</h2>
    <div className="grid">{b.plans.map((p: any) => <div key={p.id} className={`card price ${p.id === b.plan.id ? 'pop' : ''}`}><div className="row between"><h3 style={{ margin: 0 }}>{p.name}</h3>{p.id === b.plan.id && <span className="chip brand">Current</span>}</div><div><span className="amt">{inr(p.priceInr)}</span><span className="muted"> / mo</span></div><ul><li>{p.automations >= 999 ? 'All 52' : p.automations} automations</li><li>{p.runs.toLocaleString('en-IN')} runs</li><li>{p.credits.toLocaleString('en-IN')} credits</li>{p.features.includes('mcp') && <li>MCP for Claude / ChatGPT</li>}{p.features.includes('white_label') && <li>White-label</li>}</ul>{p.id !== b.plan.id && <button onClick={() => change(p.id)}>Switch to {p.name}</button>}</div>)}</div>
    <section className="card" style={{ marginTop: 16 }} aria-labelledby="lg"><h2 id="lg">Credit history</h2><div className="table-wrap"><table><thead><tr><th>Change</th><th>Why</th><th>When</th></tr></thead><tbody>{b.ledger.map((l: any, i: number) => <tr key={i}><td style={{ color: l.delta > 0 ? 'var(--ok)' : 'inherit', fontVariantNumeric: 'tabular-nums' }}>{l.delta > 0 ? '+' : ''}{l.delta}</td><td>{l.reason}</td><td>{ago(l.created_at)}</td></tr>)}</tbody></table></div></section>
  </>;
}

// ---------- settings ----------
export function Settings({ me, onMe }: { me: Me; onMe: () => void }) {
  const t = useT(); const toast = useToast();
  const { data: byok, reload: rb } = useApi<any[]>('/api/byok');
  const { data: keys, reload: rk } = useApi<any[]>('/api/apikeys');
  const { data: auditLog } = useApi<any[]>('/api/audit');
  const [prov, setProv] = useState('anthropic'); const [k, setK] = useState(''); const [newKey, setNewKey] = useState<any>(null);
  const [maxD, setMaxD] = useState(String(me.workspace.settings.maxDiscount ?? 10));
  const saveByok = async () => { try { await api('/api/byok', { body: { provider: prov, key: k } }); setK(''); toast({ text: 'Your AI key is saved. Credits are no longer used.' }); rb(); onMe(); } catch (e: any) { toast({ text: e.message, kind: 'bad' }); } };
  const delByok = async (p: string) => { await api(`/api/byok/${p}`, { method: 'DELETE' }); rb(); onMe(); };
  const mkKey = async () => { setNewKey(await api('/api/apikeys', { body: { label: 'MCP / API' } })); rk(); };
  const saveLimits = async () => { await api('/api/workspace', { method: 'PATCH', body: { maxDiscount: Number(maxD) } }); toast({ text: 'Limits saved.' }); onMe(); };
  const hasMcp = me.limits.features.includes('mcp') || me.limits.features.includes('mcp_read');
  return <>
    <Head title={t('Settings')} />
    <div className="grid2">
      <section className="card" aria-labelledby="lim"><h2 id="lim">Safety limits</h2>
        <div className="field"><label htmlFor="md">Largest discount Karya may offer (%)</label><input id="md" type="number" min={0} max={100} value={maxD} onChange={(e) => setMaxD(e.target.value)} /><div className="hint">Anything above this is blocked, not just flagged.</div></div>
        <p className="muted" style={{ fontSize: '.9rem' }}>Always on: payments, refunds and deletes wait for you; replies started by outside messages only go to people in that conversation.</p>
        <button onClick={saveLimits}>{t('Save')}</button>
      </section>
      <section className="card" aria-labelledby="by"><h2 id="by">Bring your own AI key</h2>
        <p className="ink2">Use your OpenAI or Anthropic account. AI usage is then billed by them, and Karya credits aren't used.</p>
        {byok?.map((b) => <div key={b.provider} className="row between sunk" style={{ marginBottom: 8 }}><span><b style={{ textTransform: 'capitalize' }}>{b.provider}</b> · ending {b.last4}</span><button className="sm ghost danger" onClick={() => delByok(b.provider)}>Remove</button></div>)}
        <div className="field"><label htmlFor="bp">Provider</label><select id="bp" value={prov} onChange={(e) => setProv(e.target.value)}><option value="anthropic">Anthropic (Claude)</option><option value="openai">OpenAI</option></select></div>
        <div className="field"><label htmlFor="bk">API key</label><input id="bk" type="password" autoComplete="off" value={k} onChange={(e) => setK(e.target.value)} placeholder={prov === 'anthropic' ? 'sk-ant-…' : 'sk-…'} /></div>
        <button onClick={saveByok} disabled={!k.trim()}>Save key</button>
      </section>
    </div>
    <section className="card" aria-labelledby="mcp"><h2 id="mcp">Use Karya from Claude, ChatGPT or Cursor (MCP)</h2>
      {!hasMcp ? <p className="ink2">Available from the Starter plan. <Link to="/app/billing">See plans</Link></p> : <>
        <p className="ink2">Add this as a custom connector. Tools: list automations, search knowledge, brand facts, pending approvals{me.limits.features.includes('mcp') ? ', run automation' : ' (read-only on Starter)'}.</p>
        <div className="field"><label htmlFor="mu">Server URL</label><input id="mu" readOnly className="mono" value={`${location.origin}/mcp/${me.workspace.id}`} /></div>
        {newKey && <div className="sunk" role="alert" style={{ marginBottom: 12 }}><b>Copy this key now. It won't be shown again.</b><input readOnly className="mono" value={newKey.key} style={{ marginTop: 8 }} aria-label="New API key" /></div>}
        <div className="row"><button onClick={mkKey}>Create API key</button><span className="muted" style={{ fontSize: '.9rem' }}>{keys?.length ?? 0} active · Agent card: <code>/a2a/{me.workspace.id}/agent-card.json</code></span></div>
        {keys && keys.length > 0 && <ul style={{ marginTop: 12 }}>{keys.map((x) => <li key={x.id}><code>{x.prefix}…</code> {x.label} · {ago(x.created_at)} <button className="sm ghost danger" onClick={async () => { await api(`/api/apikeys/${x.id}`, { method: 'DELETE' }); rk(); }}>Revoke</button></li>)}</ul>}
      </>}
    </section>
    <Team me={me} />
    <section className="card" aria-labelledby="au"><h2 id="au">Audit log</h2>
      <div className="table-wrap"><table><thead><tr><th>What</th><th>Who</th><th>When</th></tr></thead><tbody>{(auditLog ?? []).slice(0, 25).map((a, i) => <tr key={i}><td>{a.action}</td><td>{a.actor === me.user.id ? 'You' : a.actor}</td><td>{ago(a.created_at)}</td></tr>)}</tbody></table></div>
    </section>
  </>;
}

function Team({ me }: { me: Me }) {
  const toast = useToast();
  const { data, reload } = useApi('/api/team');
  const [email, setEmail] = useState(''); const [link, setLink] = useState(''); const [busy, setBusy] = useState(false);
  const owner = me.user.role === 'owner';
  const invite = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { const r = await api('/api/team/invites', { body: { email } }); setLink(r.link.startsWith('http') ? r.link : location.origin + r.link); setEmail(''); reload(); }
    catch (err: any) { toast({ text: err.message, kind: 'bad' }); } finally { setBusy(false); }
  };
  const remove = async (m: any) => { if (!confirm(`Remove ${m.name}? They'll be signed out right away.`)) return; try { await api(`/api/team/members/${m.id}`, { method: 'DELETE' }); reload(); } catch (e: any) { toast({ text: e.message, kind: 'bad' }); } };
  const cancel = async (i: any) => { await api(`/api/team/invites/${i.id}`, { method: 'DELETE' }); reload(); };
  if (!data) return null;
  return <section className="card" aria-labelledby="tm"><h2 id="tm">Team</h2>
    <p className="ink2">{data.members.length + data.invites.length} of {data.seats} {data.seats === 1 ? 'seat' : 'seats'} used. Teammates can review approvals and run automations; only owners manage billing and the team.</p>
    <ul className="stack" style={{ listStyle: 'none', padding: 0 }}>
      {data.members.map((m: any) => <li key={m.id} className="row between sunk"><span><b>{m.name}</b> <span className="muted">{m.email}</span></span><span className="row" style={{ gap: 8 }}><span className={`chip ${m.role === 'owner' ? 'brand' : ''}`}>{m.role}</span>{owner && m.id !== me.user.id && <button className="sm ghost danger" onClick={() => remove(m)} aria-label={`Remove ${m.name}`}>Remove</button>}</span></li>)}
      {data.invites.map((i: any) => <li key={i.id} className="row between sunk"><span>{i.email || 'Anyone with the link'} <span className="muted">· invited {ago(new Date(i.created_at).toISOString())}</span></span>{owner && <button className="sm ghost" onClick={() => cancel(i)}>Cancel invite</button>}</li>)}
    </ul>
    {owner && <form onSubmit={invite} className="row" style={{ flexWrap: 'nowrap' }}><label htmlFor="inv-e" className="sr-only">Teammate's email</label><input id="inv-e" type="email" placeholder="Teammate's email" value={email} onChange={(e) => setEmail(e.target.value)} /><button className="primary" disabled={busy}>Create invite link</button></form>}
    {link && <div className="sunk" role="status" style={{ marginTop: 12 }}><b>Send this link to your teammate</b> (works once, for 7 days):<div className="row" style={{ flexWrap: 'nowrap', marginTop: 8 }}><input readOnly value={link} className="mono" aria-label="Invite link" /><button className="sm" type="button" onClick={() => navigator.clipboard?.writeText(link).then(() => toast({ text: 'Link copied' }))}>Copy</button></div></div>}
  </section>;
}

// ---------- admin ----------
export function Admin() {
  const toast = useToast();
  const { data, error, reload } = useApi('/api/admin/overview');
  if (error) return <ErrorBox msg={error} />;
  if (!data) return <Loading />;
  const update = async (id: string, body: any) => { await api(`/api/admin/tenants/${id}`, { body }); toast({ text: 'Tenant updated.' }); reload(); };
  const totalCost = data.tenants.reduce((s: number, x: any) => s + x.aiCostUsd, 0);
  const mrr = data.tenants.reduce((s: number, x: any) => s + x.revenueUsd, 0);
  return <>
    <Head title="Admin console" sub="Tenants, plans, AI cost and margin across the platform." />
    <div className="stats"><div className="stat"><div className="n">{data.tenants.length}</div><div className="l">Workspaces</div></div><div className="stat"><div className="n">${mrr}</div><div className="l">MRR</div></div><div className="stat"><div className="n">${totalCost.toFixed(3)}</div><div className="l">AI cost (all time)</div></div><div className="stat"><div className="n">{data.tenants.reduce((s: number, x: any) => s + x.runs, 0)}</div><div className="l">Runs</div></div></div>
    <section className="card" style={{ padding: 0 }} aria-labelledby="tn"><h2 id="tn" style={{ padding: '18px 18px 0' }}>Tenants</h2><div className="table-wrap"><table><thead><tr><th>Workspace</th><th>Plan</th><th>Runs</th><th>AI cost</th><th>Margin</th><th>Actions</th></tr></thead><tbody>{data.tenants.map((x: any) => <tr key={x.id}>
      <td><b>{x.name}</b><br /><small>{x.industry} · {ago(x.createdAt)}</small></td>
      <td><label className="sr-only" htmlFor={`p-${x.id}`}>Plan for {x.name}</label><select id={`p-${x.id}`} value={data.plans.find((p: any) => p.name === x.plan)?.id} onChange={(e) => update(x.id, { plan: e.target.value })} style={{ minWidth: 120 }}>{data.plans.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></td>
      <td>{x.runs}</td><td>${x.aiCostUsd}</td><td>{x.marginPct === null ? '–' : `${x.marginPct}%`}</td>
      <td><button className={`sm ${x.paused ? '' : 'danger'}`} onClick={() => update(x.id, { paused: !x.paused })}>{x.paused ? 'Resume' : 'Pause'}</button></td>
    </tr>)}</tbody></table></div></section>
    <div className="grid2" style={{ marginTop: 16 }}>
      <section className="card" aria-labelledby="pl"><h2 id="pl">Plans and limits</h2><div className="table-wrap"><table><thead><tr><th>Plan</th><th>₹/mo</th><th>Autos</th><th>Runs</th><th>Credits</th></tr></thead><tbody>{data.plans.map((p: any) => <tr key={p.id}><td>{p.name}</td><td>{p.priceInr.toLocaleString('en-IN')}</td><td>{p.automations}</td><td>{p.runs.toLocaleString('en-IN')}</td><td>{p.credits.toLocaleString('en-IN')}</td></tr>)}</tbody></table></div><p className="muted" style={{ fontSize: '.86rem', marginTop: 8 }}>Edit in <code>packages/core/src/ledger.ts</code>; a database-backed editor is the next step.</p></section>
      <section className="card" aria-labelledby="rt"><h2 id="rt">Model routing</h2><div className="table-wrap"><table><thead><tr><th>Task</th><th>Models (in order)</th></tr></thead><tbody>{Object.entries(data.routing).map(([k, v]: any) => <tr key={k}><td>{k}</td><td className="mono">{v.join(' → ')}</td></tr>)}</tbody></table></div></section>
    </div>
    <ResetLink />
  </>;
}
