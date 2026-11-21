// Signed-in app: shell, onboarding, home, approvals.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { RecordApproval } from './voice.tsx';
import { useSite } from './public.tsx';
import { api, Link, useApi, useRoute, useT, useLang, useToast, Icon, Empty, Loading, ErrorBox, ago } from './lib.tsx';

export type Me = { user: any; workspace: any; credits: number; runsThisMonth: number; limits: any; onboarded: boolean; byok: boolean };

// ---------- shell ----------
export function Shell({ me, children, pending, onSignOut }: { me: Me; children: ReactNode; pending: number; onSignOut: () => void }) {
  const t = useT(); const { lang, setLang } = useLang(); const site = useSite();
  const nav = [
    ['/app', 'home', 'Home'], ['/app/approvals', 'check', 'Approvals'], ['/app/automations', 'bolt', 'Automations'], ['/app/activity', 'list', 'Activity'],
  ];
  const setup = [['/app/connections', 'plug', 'Connections'], ['/app/brand', 'brain', 'Brand Brain'], ['/app/knowledge', 'book', 'Knowledge']];
  const account = [['/app/insights', 'chart', 'Insights'], ['/app/billing', 'card', 'Billing'], ['/app/settings', 'gear', 'Settings'], ...(me.user.is_admin ? [['/app/admin', 'shield', 'Admin']] : [])];
  const item = ([to, ic, label]: string[]) => <Link key={to} to={to} className="nav"><Icon n={ic} />{t(label)}{label === 'Approvals' && pending > 0 && <span className="badge" aria-label={`${pending} waiting`}>{pending}</span>}</Link>;
  return <div className="shell">
    <a href="#main" className="skip">Skip to content</a>
    <aside className="side" aria-label="Primary">
      <Link to="/app" className="logo"><span className="logo-mark" aria-hidden>क</span>Karya</Link>
      <nav aria-label="Main">{nav.map(item)}<div className="group">Set up</div>{setup.map(item)}<div className="group">Account</div>{account.map(item)}</nav>
      <div style={{ marginTop: 'auto', padding: '16px 12px 0' }} className="stack">
        <div className="sunk" style={{ fontSize: '.88rem' }}><b>{me.workspace.name}</b><br /><span className="muted">{me.workspace.planName} · {me.byok ? 'your own AI key' : `${me.credits.toLocaleString('en-IN')} credits`}</span></div>
        <div className="side-links"><a href={`${site}/faq`} target="_blank" rel="noopener">{t('Help and FAQ')}</a><a href={`${site}/`} target="_blank" rel="noopener">{t('Karya website')} ↗</a></div>
      </div>
    </aside>
    <div>
      <header className="topbar">
        <Link to="/app" className="logo mobile-only"><span className="logo-mark" aria-hidden>क</span>Karya</Link>
        <span className="muted ws-name" style={{ fontSize: '.9rem' }}>{me.workspace.name}</span>
        <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
          <button className="sm ghost" onClick={() => setLang(lang === 'en' ? 'hi' : 'en')} aria-label={lang === 'en' ? 'हिन्दी में देखें' : 'View in English'}>{lang === 'en' ? 'हिं' : 'EN'}</button>
          <button className="sm ghost" onClick={onSignOut}>{t('Sign out')}</button>
        </div>
      </header>
      <main className="content" id="main" tabIndex={-1}>
        {me.workspace.paused && <div className="err" role="alert">This workspace is paused by the Karya team. Contact support to resume.</div>}
        {children}
      </main>
    </div>
    <nav className="tabbar" aria-label="Main">
      {[...nav, ['/app/more', 'more', 'More']].map(([to, ic, label]) => <Link key={to} to={to}><Icon n={ic} />{t(label)}{label === 'Approvals' && pending > 0 && <span className="badge">{pending}</span>}</Link>)}
    </nav>
  </div>;
}

export function More({ me }: { me: Me }) {
  const t = useT(); const site = useSite();
  const items = [['/app/connections', 'plug', 'Connections', 'Gmail, WhatsApp, CRM, payments'], ['/app/brand', 'brain', 'Brand Brain', 'Voice, rules and facts'], ['/app/knowledge', 'book', 'Knowledge', 'Documents Karya can use'], ['/app/insights', 'chart', 'Insights', 'Time and money saved'], ['/app/billing', 'card', 'Billing', 'Plan and credits'], ['/app/settings', 'gear', 'Settings', 'Limits, API keys, MCP'], ...(me.user.is_admin ? [['/app/admin', 'shield', 'Admin', 'Platform console']] : [])];
  return <><h1>{t('More')}</h1><div className="stack">{items.map(([to, ic, label, sub]) => <Link key={to} to={to} className="card row" style={{ textDecoration: 'none', color: 'inherit', flexWrap: 'nowrap' }}><Icon n={ic} /><div style={{ flex: 1 }}><b>{t(label)}</b><div className="muted" style={{ fontSize: '.9rem' }}>{sub}</div></div><Icon n="arrow" size={18} /></Link>)}
    <div className="card row" style={{ gap: 20 }}><a href={`${site}/faq`}>{t('Help and FAQ')}</a><a href={`${site}/pricing`}>{t('Pricing')}</a><a href={`${site}/`}>{t('Karya website')} ↗</a></div></div></>;
}

// ---------- onboarding ----------
const GOALS: { id: string; label: string; sub: string; templates: string[] }[] = [
  { id: 'reply', label: 'Reply to customers faster', sub: 'Email, reviews, website questions', templates: ['email-responder', 'review-manager', 'knowledge-assistant'] },
  { id: 'leads', label: 'Win more leads', sub: 'Score, follow up, answer buyers', templates: ['lead-qualification', 'follow-up', 'sales-assistant'] },
  { id: 'paid', label: 'Get paid on time', sub: 'Invoices, reminders, reports', templates: ['payment-reminders', 'invoice-automation', 'report-generator'] },
  { id: 'book', label: 'Fill my calendar', sub: 'Bookings, reminders, reviews', templates: ['appointment-scheduler', 'survey-automation', 'review-manager'] },
  { id: 'voice', label: 'Turn voice notes into CRM leads', sub: 'Tamil, Hindi or any Indian language', templates: ['voice-to-crm', 'lead-qualification', 'follow-up'] },
];
// For voice notes: what kind of business, so the CRM fields and the sample note fit.
const INDUSTRIES = [
  { preset: 'real_estate_lead', label: 'Real estate', sample: 'ta', note: 'Tamil property enquiry' },
  { preset: 'clinic_appointment', label: 'Clinic / healthcare', sample: 'hi', note: 'Hindi appointment request' },
  { preset: 'order_intake', label: 'Wholesale / orders', sample: 'te', note: 'Telugu order' },
  { preset: 'sales_lead', label: 'Other sales', sample: 'ta', note: 'Tamil enquiry' },
  { preset: 'support_ticket', label: 'Customer support', sample: 'hi', note: 'Hindi voice note' },
];

export function Onboarding({ me, done, onSignOut }: { me: Me; done: () => void; onSignOut: () => void }) {
  const toast = useToast(); const { go } = useRoute(); const site = useSite();
  const [step, setStep] = useState(0);
  const [text, setText] = useState(''); const [url, setUrl] = useState('');
  const [scan, setScan] = useState<any>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const [goal, setGoal] = useState(GOALS[0]); const [industry, setIndustry] = useState(INDUSTRIES[0]);
  const [installed, setInstalled] = useState<any[]>([]);
  const { data: conns, reload: reloadConns } = useApi<any[]>(step === 2 ? '/api/connections' : null, [step]);

  const doScan = async () => {
    setBusy(true); setErr('');
    try {
      const r = await api('/api/brand/scan', { body: text.trim() ? { text } : { url } });
      if (!r.ok) setErr(r.note); else setScan(r);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const install = async () => {
    setBusy(true); setErr('');
    try {
      const out: any[] = [];
      for (const id of goal.templates) out.push(await api('/api/automations', { body: { templateId: id } }));
      const voice = out.find((a) => a.templateId === 'voice-to-crm');
      if (voice) {
        const d = await api(`/api/automations/${voice.id}`);
        const map = d.presets.find((p: any) => p.id === industry.preset)?.map;
        if (map) await api(`/api/automations/${voice.id}`, { method: 'PATCH', body: { fieldMap: map } });
      }
      setInstalled(out); setStep(2);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const needed = useMemo(() => [...new Set(installed.flatMap((a) => a.providers))], [installed]);
  const connect = async (p: string) => { try { await api(`/api/connections/${p}`, { body: {} }); reloadConns(); } catch (e: any) { toast({ text: e.message, kind: 'bad' }); } };
  const finish = async () => {
    setBusy(true);
    try {
      const first = installed[0];
      if (first.templateId === 'voice-to-crm') {
        // A sample voice note that matches their industry, through the same upload path a real note takes.
        const res = await fetch(`/api/automations/${first.id}/audio?demo=${industry.sample}&from=${encodeURIComponent('Sample customer')}`, { method: 'POST', headers: { 'content-type': 'audio/ogg' }, body: new Blob(['sample']), credentials: 'same-origin' });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'Could not send the sample voice note');
        done(); toast({ text: `Karya turned a ${industry.note} into a CRM record. Have a look.` }); go('/app/approvals');
        return;
      }
      const t = await api(`/api/templates/${first.templateId}`);
      // A first message that fits *their* business, so the first draft is the "aha", not a stranger's sample.
      const own = { id: 'welcome-1', from: 'priya.customer@gmail.com', subject: 'Prices and timings', text: 'Hi, this is Priya Nair. What are your prices, and are you open this Saturday?', reviewer: 'Priya Nair', rating: 5, ticketId: 'T-1001' };
      await api(`/api/automations/${first.id}/run`, { body: { input: t.pattern === 'respond' || t.pattern === 'schedule' ? { ...t.sample, ...own } : t.sample } });
      done();
      toast({ text: `${first.name} drafted its first reply. Have a look.` });
      go('/app/approvals');
    } catch (e: any) { setErr(e.message); setBusy(false); }
  };

  // Skip: switch on Voice Note to CRM with a ready field map and drop a sample voice note in Approvals,
  // so the first screen in the product is never a dead end. Everything can be changed later.
  const skip = async () => {
    setBusy(true); setErr('');
    try {
      const a = await api('/api/automations', { body: { templateId: 'voice-to-crm' } });
      const d = await api(`/api/automations/${a.id}`);
      const map = d.presets.find((p: any) => p.id === INDUSTRIES[0].preset)?.map;
      if (map) await api(`/api/automations/${a.id}`, { method: 'PATCH', body: { fieldMap: map } });
      const res = await fetch(`/api/automations/${a.id}/audio?demo=${INDUSTRIES[0].sample}&from=${encodeURIComponent('Sample customer')}`, { method: 'POST', headers: { 'content-type': 'audio/ogg' }, body: new Blob(['sample']), credentials: 'same-origin' });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'Could not load the sample');
      done(); toast({ text: 'A sample voice note is waiting for you. Finish setup any time from Brand Brain and Connections.' }); go('/app/approvals');
    } catch (e: any) { setErr(e.message); setBusy(false); }
  };
  const LABELS = ['About your business', 'First automations', 'Connect apps'];
  return <div className="wizard-page">
    <header className="auth-head">
      <span className="logo"><span className="logo-mark" aria-hidden>क</span>Karya</span>
      <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
        <a className="btn sm ghost" href={`${site}/faq`} target="_blank" rel="noopener">Help</a>
        <button className="sm ghost" onClick={onSignOut}>Sign out</button>
      </div>
    </header>
  <main className="wizard" id="main" tabIndex={-1}>
    <ol className="wsteps" aria-label={`Setup, step ${step + 1} of 3`}>{LABELS.map((l, i) => <li key={l} className={i < step ? 'done' : i === step ? 'on' : ''} aria-current={i === step ? 'step' : undefined}><span>{i + 1}</span>{l}</li>)}</ol>
    {err && <div className="err" role="alert">{err}</div>}

    {step === 0 && <section className="stack" aria-labelledby="s1">
      <h1 id="s1">Namaste {me.user.name.split(' ')[0]}! Teach Karya about {me.workspace.name}.</h1>
      <p className="ink2">Paste a few lines about your business: what you sell, prices, timings, how you like to talk to customers. Or give us your website.</p>
      {!scan && <div className="card">
        <div className="field"><label htmlFor="about">About your business</label><textarea id="about" value={text} onChange={(e) => setText(e.target.value)} placeholder="Sharma Dental Clinic, Andheri West. Open Mon–Sat, 10am–8pm. Cleaning ₹1,500, root canal ₹6,000. We speak English and Hindi. Call 98200 12345." /></div>
        <div className="field"><label htmlFor="url">…or your website</label><input id="url" type="url" inputMode="url" placeholder="https://yourbusiness.in" value={url} onChange={(e) => setUrl(e.target.value)} /><div className="hint">We read public pages only. You can edit everything after.</div></div>
        <button className="primary" onClick={doScan} disabled={busy || (!text.trim() && !url.trim())}>{busy && <span className="spinner" aria-hidden />}Scan my brand</button>
      </div>}
      {scan && <>
        <div className="card brandcard">
          <div className="row between"><h2 style={{ margin: 0 }}>Your Brand Card</h2><span className="chip ok">Ready</span></div>
          <dl style={{ marginTop: 12 }}>
            <dt>Voice</dt><dd>{scan.brand.voice}</dd><dt>Language</dt><dd style={{ textTransform: 'capitalize' }}>{scan.brand.language}</dd><dt>Sign-off</dt><dd>{scan.brand.signoff}</dd>
            <dt>Facts</dt><dd>{scan.brand.facts.length ? <ul style={{ margin: 0, paddingLeft: 18 }}>{scan.brand.facts.slice(0, 6).map((f: string) => <li key={f}>{f}</li>)}</ul> : <span className="muted">Add prices and timings later in Brand Brain.</span>}</dd>
            <dt>Rule</dt><dd>{scan.brand.rules[0]}</dd>
          </dl>
        </div>
        <div className="card"><h3>Here's how Karya would reply to "What are your prices and timings?"</h3><div className="ap-draft">{scan.sampleReply}</div></div>
        <div className="row"><button className="primary" onClick={() => setStep(1)}>Looks right, continue <Icon n="arrow" size={18} /></button><button onClick={() => setScan(null)}>Change the details</button></div>
      </>}
    </section>}

    {step === 1 && <section className="stack" aria-labelledby="s2">
      <h1 id="s2">What should Karya take off your plate first?</h1>
      <p className="ink2">We'll switch on three automations for this. You can add any of the 52 later.</p>
      <div className="choice" role="group" aria-label="Goal">{GOALS.map((g) => <button key={g.id} aria-pressed={goal.id === g.id} onClick={() => setGoal(g)}><span><b>{g.label}</b><br /><span className="muted" style={{ fontSize: '.88rem', fontWeight: 450 }}>{g.sub}</span></span></button>)}</div>
      {goal.id === 'voice' && <div className="stack">
        <h2 style={{ fontSize: '1.1rem', margin: '8px 0 0' }}>What kind of business?</h2>
        <p className="ink2" style={{ margin: 0 }}>We'll set up the right CRM fields for you. You can change them later.</p>
        <div className="choice" role="group" aria-label="Industry">{INDUSTRIES.map((x) => <button key={x.preset} aria-pressed={industry.preset === x.preset} onClick={() => setIndustry(x)}>{x.label}</button>)}</div>
      </div>}
      <button className="primary" onClick={install} disabled={busy}>{busy && <span className="spinner" aria-hidden />}Switch these on</button>
    </section>}

    {step === 2 && <section className="stack" aria-labelledby="s3">
      <h1 id="s3">Connect the apps they use</h1>
      <p className="ink2">One click each. You'll see exactly what Karya can do before you allow it. You can also skip and try with sample data.</p>
      {!conns ? <Loading /> : <div className="stack">{(conns ?? []).filter((p) => needed.includes(p.id)).map((p) => <div key={p.id} className="card row between">
        <div><b>{p.name}</b><div className="muted" style={{ fontSize: '.88rem' }}>{p.scopes?.join(' · ') ?? p.keyHelp}</div></div>
        {p.connection ? <span className="chip ok"><span className="dot" aria-hidden />Connected</span>
          : p.oauthReady ? <a className="btn sm" href={`/api/oauth/${p.id}/start`}>Sign in with {p.name}</a>
          : p.id === 'sarvam' ? <span className="chip">Optional · works in demo</span>
          : <button className="sm" onClick={() => connect(p.id)}>Connect {p.name.split(' ')[0]}</button>}
      </div>)}</div>}
      <div className="row"><button className="primary" onClick={finish} disabled={busy}>{busy && <span className="spinner" aria-hidden />}{installed[0]?.templateId === 'voice-to-crm' ? `Try a sample ${industry.note}` : 'Try it with a sample message'}</button></div>
    </section>}
    {step < 2 && <p className="skip-line"><button className="link" onClick={skip} disabled={busy}>Skip for now and see a sample voice note</button></p>}
  </main></div>;
}

// ---------- home ----------
export function Home({ me }: { me: Me }) {
  const t = useT();
  const { data: ins } = useApi('/api/insights');
  const { data: aps } = useApi<any[]>('/api/approvals');
  const { data: autos } = useApi<any[]>('/api/automations');
  const { go } = useRoute();
  // An automation picked on the website ("Start free with …") opens once setup is done.
  useEffect(() => { try { const a = sessionStorage.getItem('karya_next_automation'); if (a) { sessionStorage.removeItem('karya_next_automation'); go(`/app/automations/${a}`); } } catch {} }, []);
  const h = new Date().getHours();
  const greet = t(h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');
  return <>
    <div className="page-head"><div><h1>{greet}, {me.user.name.split(' ')[0]}</h1><p>{aps?.length ? `${aps.length} ${aps.length === 1 ? 'draft is' : 'drafts are'} ready for you.` : 'All caught up. Karya is watching your channels.'}</p></div></div>
    <div className="stats" aria-label="This month">
      <div className="stat"><div className="n">{ins?.hoursSaved ?? '–'}</div><div className="l">{t('Hours saved')}</div></div>
      <div className="stat"><div className="n">{aps?.length ?? '–'}</div><div className="l">{t('Waiting for you')}</div></div>
      <div className="stat"><div className="n">{ins?.messagesSent ?? '–'}</div><div className="l">{t('Messages sent')}</div></div>
      <div className="stat"><div className="n">{me.byok ? '∞' : me.credits.toLocaleString('en-IN')}</div><div className="l">{me.byok ? 'Using your AI key' : t('AI credits left')}</div></div>
    </div>
    <div className="grid2">
      <section className="card" aria-labelledby="needs"><div className="row between"><h2 id="needs" style={{ margin: 0 }}>Needs you</h2><Link to="/app/approvals">See all</Link></div>
        {!aps ? <Loading /> : aps.length === 0 ? <p className="muted" style={{ marginTop: 12 }}>Nothing waiting. New drafts appear here as messages arrive.</p> :
          <ul className="stack" style={{ listStyle: 'none', padding: 0, margin: '12px 0 0' }}>{aps.slice(0, 4).map((a) => <li key={a.id} className="sunk"><div className="row between"><b>{a.context.automation}</b><Risk r={a.risk} /></div><div className="ink2" style={{ fontSize: '.92rem', marginTop: 4 }}>{a.context.kind === 'record' && <span className="chip brand" style={{ marginRight: 6 }}>{a.context.speech?.languageName} voice note</span>}{a.context.inbound?.slice(0, 120) || a.draft.slice(0, 120)}</div></li>)}</ul>}
      </section>
      <section className="card" aria-labelledby="autos"><div className="row between"><h2 id="autos" style={{ margin: 0 }}>Your automations</h2><Link to="/app/automations">Store</Link></div>
        {!autos ? <Loading /> : <ul className="stack" style={{ listStyle: 'none', padding: 0, margin: '12px 0 0' }}>{autos.slice(0, 5).map((a) => <li key={a.id}><Link to={`/app/automations/${a.id}`} className="row between" style={{ textDecoration: 'none', color: 'inherit' }}><span><b>{a.name}</b><br /><span className="muted" style={{ fontSize: '.88rem' }}>{a.runs} runs · {LEVELS[a.autonomy].name}</span></span><span className={`chip ${a.status === 'active' ? 'ok' : ''}`}>{a.status === 'active' ? 'On' : 'Paused'}</span></Link></li>)}</ul>}
      </section>
    </div>
    <Ask />
  </>;
}

function Ask() {
  const [q, setQ] = useState(''); const [a, setA] = useState<any>(null); const [busy, setBusy] = useState(false);
  const ask = async (e: React.FormEvent) => { e.preventDefault(); if (!q.trim()) return; setBusy(true); try { setA(await api('/api/ask', { body: { question: q } })); } catch (err: any) { setA({ answer: err.message }); } finally { setBusy(false); } };
  return <section className="card" style={{ marginTop: 16 }} aria-labelledby="ask"><h2 id="ask">Ask your business</h2>
    <form onSubmit={ask} className="row" style={{ flexWrap: 'nowrap' }}><label htmlFor="q" className="sr-only">Question</label><input id="q" placeholder="e.g. What do we charge for a cleaning?" value={q} onChange={(e) => setQ(e.target.value)} /><button className="primary" disabled={busy}>{busy ? <span className="spinner" aria-hidden /> : 'Ask'}</button></form>
    {a && <div className="sunk" style={{ marginTop: 12 }} aria-live="polite">{a.answer}</div>}
  </section>;
}

// ---------- approvals ----------
export const LEVELS = [
  { name: 'Suggest only', sub: 'Drafts for you to copy' }, { name: 'Ask first', sub: 'You approve each one' },
  { name: 'Auto-send routine', sub: 'Unclear ones still ask' }, { name: 'Fully automatic', sub: 'Money and deletes still ask' },
];
const Risk = ({ r }: { r: string }) => <span className={`chip ${r === 'high' ? 'bad' : r === 'check' ? 'warn' : 'ok'}`}>{r === 'high' ? 'Urgent' : r === 'check' ? 'Check' : 'Routine'}</span>;
const REASONS = ['Wrong facts', 'Wrong tone', "Shouldn't reply", 'Too long', 'Other'];

export function Approvals({ onChange }: { onChange: () => void }) {
  const t = useT(); const toast = useToast();
  const { data, error, loading, reload } = useApi<any[]>('/api/approvals');
  const refresh = () => { reload(); onChange(); };
  const low = (data ?? []).filter((a) => a.risk === 'low' && a.context.editable);
  const batch = async () => { const r = await api('/api/approvals/batch-approve', { body: { ids: low.map((a) => a.id) } }); toast({ text: `${r.approved} approved and sent.` }); refresh(); };
  return <>
    <div className="page-head"><div><h1>{t('Approvals')}</h1><p>Read, tweak if needed, and approve. Urgent ones are on top.</p></div>{low.length > 1 && <button onClick={batch}>{t('Approve all low-risk')} ({low.length})</button>}</div>
    {error && <ErrorBox msg={error} retry={reload} />}
    {loading && !data ? <Loading /> : data!.length === 0 ? <Empty title={t('Nothing waiting')} action={<Link to="/app/automations" className="btn">Run an automation</Link>}>When a message needs a reply, the draft will be here with everything you need to decide.</Empty> :
      <div className="stack">{data!.map((a) => a.context.kind === 'record' ? <RecordApproval key={a.id} a={a} onDone={refresh} /> : <ApprovalCard key={a.id} a={a} onDone={refresh} />)}</div>}
  </>;
}

function ApprovalCard({ a, onDone }: { a: any; onDone: () => void }) {
  const t = useT(); const toast = useToast();
  const [editing, setEditing] = useState(false); const [text, setText] = useState(a.draft);
  const [rejecting, setRejecting] = useState(false); const [reason, setReason] = useState(''); const [note, setNote] = useState('');
  const [remember, setRemember] = useState(false); const [busy, setBusy] = useState(false);
  const edited = text.trim() !== a.draft.trim();
  const approve = async () => {
    setBusy(true);
    try {
      const r = await api(`/api/approvals/${a.id}/approve`, { body: { text: edited ? text : undefined, remember } });
      toast({ text: r.learned?.length ? `Sent. Karya learned: ${r.learned[0]}` : edited ? 'Sent with your changes. Karya noted them.' : 'Approved and sent.' });
      onDone();
    } catch (e: any) { toast({ text: e.message, kind: 'bad' }); setBusy(false); }
  };
  const reject = async () => {
    setBusy(true);
    try { await api(`/api/approvals/${a.id}/reject`, { body: { reason: [reason, note].filter(Boolean).join(': ') } }); toast({ text: 'Rejected. Nothing was sent.' }); onDone(); }
    catch (e: any) { toast({ text: e.message, kind: 'bad' }); setBusy(false); }
  };
  const c = a.context;
  return <article className="card ap" aria-labelledby={`h-${a.id}`}>
    <header className="ap-head"><div className="row" style={{ gap: 8 }}><h3 id={`h-${a.id}`} style={{ margin: 0 }}>{c.automation}</h3><Risk r={a.risk} />{c.channel && <span className="chip">{c.channel}</span>}</div><small>{ago(a.created_at)} · {c.why}</small></header>
    <div className="ap-body">
      <div>
        <div className="muted" style={{ fontSize: '.8rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 6 }}>What came in {c.from && <>from <span className="ink2" style={{ textTransform: 'none' }}>{String(c.from)}</span></>}</div>
        <div className="sunk ap-in">{c.inbound || <span className="muted">Scheduled run, no inbound message</span>}</div>
        {c.rules?.length > 0 && <p className="muted" style={{ fontSize: '.85rem', marginTop: 10 }}>Rules applied: {c.rules.join(' · ')}</p>}
      </div>
      <div>
        <div className="muted" style={{ fontSize: '.8rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 6 }}>Karya's draft</div>
        {editing ? <><label htmlFor={`e-${a.id}`} className="sr-only">Edit draft</label><textarea id={`e-${a.id}`} value={text} onChange={(e) => setText(e.target.value)} style={{ minHeight: 180 }} autoFocus /></> : <div className="ap-draft">{text}</div>}
        {c.sources?.length > 0 && <p className="muted" style={{ fontSize: '.82rem', marginTop: 8 }}>Based on {c.sources.length} of your facts</p>}
      </div>
    </div>
    <footer className="ap-foot">
      <div className="consequence"><Icon n="send" size={16} /><span><b>Approve will:</b> {c.consequence}</span></div>
      {rejecting ? <div>
        <div className="reasons" role="group" aria-label="Why reject?">{REASONS.map((r) => <button key={r} className="sm" aria-pressed={reason === r} onClick={() => setReason(r)}>{r}</button>)}</div>
        <label htmlFor={`n-${a.id}`} className="sr-only">Note</label><input id={`n-${a.id}`} placeholder="Anything Karya should know? (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="row" style={{ marginTop: 10 }}><button className="danger" onClick={reject} disabled={busy || !reason}>Reject, don't send</button><button className="ghost" onClick={() => setRejecting(false)}>{t('Cancel')}</button></div>
      </div> : <>
        {edited && <label className="check" style={{ marginBottom: 10 }}><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />Remember this change for next time</label>}
        <div className="row">
          <button className="primary" onClick={approve} disabled={busy}>{busy && <span className="spinner" aria-hidden />}{edited ? 'Approve with changes' : t('Approve')}</button>
          {c.editable && <button onClick={() => setEditing(!editing)} aria-pressed={editing}>{editing ? 'Done editing' : t('Edit')}</button>}
          <button className="ghost danger" onClick={() => setRejecting(true)}>{t('Reject')}</button>
        </div>
      </>}
    </footer>
  </article>;
}

export function usePending(enabled: boolean) {
  const [n, setN] = useState(0);
  const load = () => api<any[]>('/api/approvals').then((r) => setN(r.length)).catch(() => {});
  useEffect(() => { if (!enabled) return; load(); const i = setInterval(load, 10000); return () => clearInterval(i); }, [enabled]);
  return { n, refresh: load };
}

export function useGo() { return useRoute().go; }
