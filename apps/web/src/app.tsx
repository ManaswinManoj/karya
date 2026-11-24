// Signed-in app: shell, onboarding, home, approvals.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import keyImg from './key.webp';
import { RecordApproval } from './voice.tsx';
import { useSite, readIntent, type Intent } from './public.tsx';
import { api, Link, useApi, useRoute, useT, useLang, useToast, Icon, JobTile, Empty, Loading, ErrorBox, ago } from './lib.tsx';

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
      <Link to="/app" className="logo"><span className="logo-mark" aria-hidden><svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 12.5l4 4 8-9" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg></span>Karya</Link>
      <nav aria-label="Main">{nav.map(item)}<div className="group">Set up</div>{setup.map(item)}<div className="group">Account</div>{account.map(item)}</nav>
      <div style={{ marginTop: 'auto', padding: '16px 12px 0' }} className="stack">
        <Link to="/app/billing" className="ws-card" style={{ textDecoration: 'none', color: 'inherit' }}><span className="av" aria-hidden>{me.workspace.name.trim().charAt(0).toUpperCase()}</span><span style={{ minWidth: 0 }}><b>{me.workspace.name}</b><span className="muted">{me.workspace.planName} · {me.byok ? 'own AI key' : `${me.credits.toLocaleString('en-IN')} credits`}</span></span></Link>
        <div className="side-links"><a href={`${site}/faq`} target="_blank" rel="noopener">{t('Help and FAQ')}</a><a href={`${site}/`} target="_blank" rel="noopener">{t('Karya website')} ↗</a></div>
      </div>
    </aside>
    <div>
      <header className="topbar">
        <Link to="/app" className="logo mobile-only"><span className="logo-mark" aria-hidden><svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 12.5l4 4 8-9" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg></span>Karya</Link>
        <span className="muted ws-name" style={{ fontSize: '.9rem' }}>{me.workspace.name}</span>
        <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
          <button className="sm ghost lang" onClick={() => setLang(lang === 'en' ? 'hi' : 'en')} aria-label={lang === 'en' ? 'Language: English. Switch to हिन्दी' : 'भाषा: हिन्दी। Switch to English'}><span aria-hidden>{lang === 'en' ? 'English · हिन्दी' : 'हिन्दी · English'}</span></button>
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
// For voice notes: what kind of business, so the CRM fields and the sample note fit.
const INDUSTRIES = [
  { preset: 'real_estate_lead', slug: 'real-estate', label: 'Real estate', sample: 'ta', note: 'Tamil property enquiry' },
  { preset: 'clinic_appointment', slug: 'clinics', label: 'Clinic / healthcare', sample: 'hi', note: 'Hindi appointment request' },
  { preset: 'order_intake', slug: 'wholesale-orders', label: 'Wholesale / orders', sample: 'te', note: 'Telugu order' },
  { preset: 'sales_lead', slug: 'sales-teams', label: 'Other sales', sample: 'ta', note: 'Tamil enquiry' },
  { preset: 'support_ticket', slug: 'customer-support', label: 'Customer support', sample: 'hi', note: 'Hindi voice note' },
];

type Cat = { jobs: { slug: string; label: string; sub: string; ids: string[]; sample: string; noun: string }[]; live: string[]; templates: any[] };

export function Onboarding({ me, done, onSignOut }: { me: Me; done: () => void; onSignOut: () => void }) {
  const toast = useToast(); const { go } = useRoute(); const site = useSite();
  // What they picked on the website travels here (saved at signup), so they never choose it twice.
  const intent: Intent = { ...readIntent(), ...(me.workspace.settings?.intent ?? {}) };
  const { data: cat } = useApi<Cat>('/api/templates');
  const [step, setStep] = useState(0);
  const [text, setText] = useState(''); const [url, setUrl] = useState('');
  const [scan, setScan] = useState<any>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const [jobSlug, setJobSlug] = useState<string>('');
  const [ticked, setTicked] = useState<string[]>([]);
  const [industry, setIndustry] = useState(INDUSTRIES.find((i) => i.slug === intent.industry) ?? INDUSTRIES[0]);
  const [installed, setInstalled] = useState<any[]>([]);
  const [more, setMore] = useState(false);
  const [notify, setNotify] = useState<string[]>([]);
  const { data: conns, reload: reloadConns } = useApi<any[]>(step === 2 ? '/api/connections' : null, [step]);

  const tpl = (id: string) => cat?.templates.find((t) => t.id === id);
  const picked = intent.automation && tpl(intent.automation) ? tpl(intent.automation) : null;
  const jobs = cat?.jobs ?? [];
  const job = jobs.find((j) => j.slug === jobSlug) ?? jobs[0];
  // First time the catalogue arrives: pick the job and tick the picked automation plus the next two in its job.
  useEffect(() => {
    if (!cat || jobSlug) return;
    const j = cat.jobs.find((x) => x.slug === intent.job) ?? cat.jobs.find((x) => intent.automation && x.ids.includes(intent.automation)) ?? cat.jobs[0];
    chooseJob(j.slug, picked?.id);
  }, [cat]);
  function chooseJob(slug: string, first?: string) {
    const j = (cat?.jobs ?? []).find((x) => x.slug === slug); if (!j) return;
    setJobSlug(slug); setMore(false);
    const lead = first && j.ids.includes(first) ? first : j.ids[0];
    setTicked([lead, ...j.ids.filter((id) => id !== lead)].slice(0, 3));
  }
  const toggle = (id: string) => setTicked((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]));
  // What Skip shows: the automation they picked, else their job's sample. A voice note only for Voice Note to CRM.
  const skipId = picked?.id ?? (jobs.find((x) => x.slug === intent.job)?.sample ?? 'payment-reminders');
  const skipNoun = tpl(skipId)?.noun ?? 'result';

  const doScan = async () => {
    setBusy(true); setErr('');
    try {
      const r = await api('/api/brand/scan', { body: text.trim() ? { text } : { url } });
      if (!r.ok) setErr(r.note); else setScan(r);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const switchOn = async (ids: string[]) => {
    const out: any[] = [];
    // Safe to repeat: a retry after a half-finished first attempt reuses what is already on instead of hitting the plan limit.
    const have: any[] = await api('/api/automations');
    for (const id of ids) out.push(have.find((a) => a.templateId === id && a.status === 'active') ?? await api('/api/automations', { body: { templateId: id } }));
    const voice = out.find((a) => a.templateId === 'voice-to-crm');
    if (voice) {
      const d = await api(`/api/automations/${voice.id}`);
      const map = d.presets.find((p: any) => p.id === industry.preset)?.map;
      if (map) await api(`/api/automations/${voice.id}`, { method: 'PATCH', body: { fieldMap: map } });
    }
    return out;
  };
  const install = async () => {
    setBusy(true); setErr('');
    try { setInstalled(await switchOn(ticked)); setStep(2); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  // The first sample goes through the same path real work takes, and lands in Approvals.
  const runSample = async (a: any) => {
    if (a.templateId === 'voice-to-crm') {
      const res = await fetch(`/api/automations/${a.id}/audio?demo=${industry.sample}&from=${encodeURIComponent('Sample customer')}`, { method: 'POST', headers: { 'content-type': 'audio/ogg' }, body: new Blob(['sample']), credentials: 'same-origin' });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'Could not send the sample voice note');
      return `Karya turned a ${industry.note} into a CRM record. Have a look.`;
    }
    const t = await api(`/api/templates/${a.templateId}`);
    await api(`/api/automations/${a.id}/run`, { body: { input: { ...t.sample, __sample: true } } });
    return `${a.name} prepared your first ${tpl(a.templateId)?.noun ?? 'draft'}. Have a look.`;
  };
  const finish = async () => {
    setBusy(true); setErr('');
    try {
      const first = installed.find((a) => a.templateId === picked?.id) ?? installed[0];
      const msg = await runSample(first);
      try { sessionStorage.removeItem('karya_intent'); } catch {}
      done(); toast({ text: msg }); go('/app/approvals');
    } catch (e: any) { setErr(e.message); setBusy(false); }
  };
  // Skip: switch on only the automation they came for (it asks before doing anything) and show its sample.
  const skip = async () => {
    setBusy(true); setErr('');
    try {
      const [a] = await switchOn([skipId]);
      const msg = await runSample(a);
      try { sessionStorage.removeItem('karya_intent'); } catch {}
      done(); toast({ text: `${msg} It asks before doing anything; turn it off any time.` }); go('/app/approvals');
    } catch (e: any) { setErr(e.message); setBusy(false); }
  };
  const needed = useMemo(() => [...new Set(installed.flatMap((a) => a.providers))], [installed]);
  const live = new Set(cat?.live ?? []);
  const connect = async (p: string) => { try { await api(`/api/connections/${p}`, { body: {} }); reloadConns(); } catch (e: any) { toast({ text: e.message, kind: 'bad' }); } };
  const LABELS = ['About your business', 'First automations', 'Connect apps'];
  const shown = job ? (more || job.ids.length <= 4 ? job.ids : job.ids.slice(0, 4)) : [];
  const rows = (conns ?? []).filter((p) => needed.includes(p.id)).sort((a, b) => Number(live.has(b.id)) - Number(live.has(a.id)));
  const anyConnected = rows.some((p) => p.connection);
  return <div className="wizard-page">
    <header className="auth-head">
      <span className="logo"><span className="logo-mark" aria-hidden><svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 12.5l4 4 8-9" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg></span>Karya</span>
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
      <p className="ink2">{picked ? 'So your invoices and messages sound like you, p' : 'P'}aste a few lines about your business: what you sell, prices, timings and payment terms. Or give us your website.</p>
      {!scan && <div className="card">
        <div className="field"><label htmlFor="about">About your business</label><textarea id="about" value={text} onChange={(e) => setText(e.target.value)} placeholder="For example: Meena Traders, wholesale rice and pulses in Madurai. Open Mon–Sat, 9am–8pm. Delivery in 2 days. UPI or bank transfer, 15 days credit for regular shops." /></div>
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
      <h1 id="s2">{picked ? `You picked ${picked.name}. Let's set it up.` : 'What should Karya take off your plate first?'}</h1>
      <p className="ink2">{picked ? `We've ticked ${picked.name} and two automations that go with it. Change them if you like.` : `Pick one job. We've ticked 3 automations for it; change them if you like. You can add any of the ${cat?.templates.length ?? 52} later.`}</p>
      {!cat ? <Loading /> : <>
        <div className="jobgrid" role="radiogroup" aria-label="Job">{jobs.map((j) => <button key={j.slug} role="radio" aria-checked={job?.slug === j.slug} onClick={() => chooseJob(j.slug, picked?.id)}><JobTile job={j.slug} /><b>{j.label}</b><span>{j.sub}</span></button>)}</div>
        {job && <fieldset className="ticks"><legend>Automations for {job.label.toLowerCase()}</legend>
          {shown.map((id) => { const t = tpl(id); if (!t) return null; return <label key={id} className="tick"><input type="checkbox" checked={ticked.includes(id)} onChange={() => toggle(id)} /><span><b>{t.name}</b><span className="muted">{t.outcome}</span><span className="appchips">{t.apps.map((a: any) => <span key={a.id} className={`chip ${a.live ? 'ok' : ''}`}>{a.name} · {a.live ? 'Live' : 'Preview'}</span>)}</span></span></label>; })}
          {job.ids.length > 4 && !more && <button className="link" onClick={() => setMore(true)}>Show {job.ids.length - 4} more</button>}
        </fieldset>}
        {ticked.includes('voice-to-crm') && <div className="stack">
          <h2 style={{ fontSize: '1.1rem', margin: '8px 0 0' }}>What kind of business?</h2>
          <p className="ink2" style={{ margin: 0 }}>We'll set up the right CRM fields for your voice notes. You can change them later.</p>
          <div className="choice" role="group" aria-label="Industry">{INDUSTRIES.map((x) => <button key={x.preset} aria-pressed={industry.preset === x.preset} onClick={() => setIndustry(x)}>{x.label}</button>)}</div>
        </div>}
        <div className="row"><button className="primary" onClick={install} disabled={busy || ticked.length === 0}>{busy && <span className="spinner" aria-hidden />}Switch on {ticked.length} automation{ticked.length === 1 ? '' : 's'}</button>{ticked.length === 0 && <span className="hint">Pick at least one.</span>}</div>
      </>}
    </section>}

    {step === 2 && <section className="stack" aria-labelledby="s3">
      <h1 id="s3">Connect the apps these need</h1>
      <p className="ink2">Live apps connect in one click. Preview apps are coming; you can test everything with sample data now.</p>
      {!conns ? <Loading /> : rows.length === 0 ? <div className="card"><p style={{ margin: 0 }}>Nothing to connect for these. You can add apps later in Connections.</p></div> : <div className="connrows">{rows.map((p) => {
        const isLive = live.has(p.id);
        return <div key={p.id} className="connrow">
          <span className="ini" aria-hidden>{p.name.charAt(0)}</span>
          <div className="grow"><b>{p.name.replace(/ \(.*\)$/, '')}</b> <span className={`chip ${isLive ? 'ok' : ''}`}>{isLive ? 'Live' : 'Preview'}</span><div className="muted" style={{ fontSize: '.88rem' }}>{p.scopes?.[0] ?? (isLive ? 'Connects in one click' : 'Coming soon')}</div></div>
          {p.connection ? <span className="chip ok"><span className="dot" aria-hidden />Connected</span>
            : !isLive ? <button className="sm ghost" aria-pressed={notify.includes(p.id)} onClick={() => setNotify((n) => (n.includes(p.id) ? n : [...n, p.id]))}>{notify.includes(p.id) ? "We'll email you" : 'Notify me'}</button>
            : p.oauthReady ? <a className="btn sm" href={`/api/oauth/${p.id}/start`}>Connect</a>
            : p.id === 'sarvam' ? <span className="chip">Optional · works in demo</span>
            : <button className="sm" onClick={() => connect(p.id)}>Connect</button>}
        </div>; })}</div>}
      <div className="row"><button className="primary" onClick={finish} disabled={busy}>{busy && <span className="spinner" aria-hidden />}{anyConnected ? 'Go to Approvals' : 'Continue with sample data'}</button></div>
    </section>}
    {step < 2 && <p className="skip-line"><button className="link" onClick={skip} disabled={busy || !cat}>Skip for now and see a sample {skipNoun}</button></p>}
  </main></div>;
}

// ---------- home ----------
export function Home({ me }: { me: Me }) {
  const t = useT();
  const { data: ins } = useApi('/api/insights');
  const { data: aps } = useApi<any[]>('/api/approvals');
  const { data: autos } = useApi<any[]>('/api/automations');
  const { data: conns } = useApi<any[]>('/api/connections');
  const h = new Date().getHours();
  const greet = t(h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');
  // Numbers only once there is something to count: three zeros on day one look broken.
  const hasNumbers = !!ins && (ins.hoursSaved > 0 || ins.messagesSent > 0);
  const needed = new Set((autos ?? []).flatMap((a) => a.providers ?? []));
  // Only suggest connecting an app that works today (Live); Preview apps can't be connected yet.
  const toConnect = (conns ?? []).filter((p) => needed.has(p.id) && !p.connection && p.id !== 'webhook' && p.live);
  const next = !autos ? null : autos.length === 0 ? { text: 'Switch on your first automation.', to: '/app/automations?tab=store', label: 'Open the Store' }
    : aps?.length ? { text: `Approve your first ${aps[0].context.automation} draft. It takes a few seconds, and Karya learns from any edit.`, to: '/app/approvals', label: 'Open Approvals' }
    : toConnect.length ? { text: `Connect ${toConnect[0].name.replace(/ \(.*\)$/, '')} so ${autos.find((a) => a.providers?.includes(toConnect[0].id))?.name ?? 'your automations'} can work with real data.`, to: '/app/connections', label: 'Go to Connections' }
    : { text: 'Add your price list or policies so every draft uses your real facts.', to: '/app/knowledge', label: 'Add to Knowledge' };
  const { data: cat } = useApi<any>('/api/templates');
  const jobOf = (tid: string) => cat?.templates?.find((x: any) => x.id === tid)?.job;
  const on = (autos ?? []).filter((a) => a.status === 'active').length;
  return <div className="home">
    <div className="page-head"><div><h1>{greet}, {me.user.name.split(' ')[0]}</h1><p>{aps?.length ? `${aps.length} ${aps.length === 1 ? 'draft is' : 'drafts are'} ready for you.` : 'All caught up. Karya is watching your channels.'}</p></div>
      {!!aps?.length && <Link className="btn primary" to="/app/approvals">Review {aps.length === 1 ? 'the draft' : `${aps.length} drafts`}</Link>}</div>
    <div className="tiles4" aria-label="At a glance">
      <Link to="/app/approvals" className={`tile${aps?.length ? ' hot' : ''}`}><span className="k">Needs you</span><span className="n">{aps?.length ?? '–'}</span><span className="l">{aps?.length === 1 ? 'draft waiting' : 'drafts waiting'}</span></Link>
      <Link to="/app/automations" className="tile"><span className="k">Switched on</span><span className="n">{autos ? on : '–'}</span><span className="l">of 52 automations</span></Link>
      {hasNumbers ? <Link to="/app/insights" className="tile"><span className="k">This month</span><span className="n">{ins.hoursSaved}h</span><span className="l">saved · {ins.messagesSent} messages sent</span></Link> : null}
      <Link to="/app/billing" className="tile"><span className="k">{me.byok ? 'AI key' : 'Credits'}</span><span className="n">{me.byok ? 'Yours' : me.credits.toLocaleString('en-IN')}</span><span className="l">{me.workspace.planName}</span></Link>
    </div>
    {next && <div className="next-card" style={{ marginTop: 16 }}><div className="grow"><div className="k">Next step</div><p>{next.text}</p></div><Link className="btn" to={next.to}>{next.label}</Link></div>}
    <section aria-labelledby="needs"><div className="section-title"><h2 id="needs">Needs you</h2>{!!aps?.length && <Link to="/app/approvals">See all {aps.length}</Link>}</div>
      {!aps ? <Loading /> : aps.length === 0 ? <p className="empty-soft">Nothing needs you right now. New drafts appear here.</p> :
        <ul className="needs" style={{ marginTop: 0 }}>{aps.slice(0, 3).map((a) => <li key={a.id}><Link to="/app/approvals" className="needs-item">
          <div className="row between"><b>{a.context.automation}</b><span className="row" style={{ gap: 6 }}>{a.context.sample && <span className="chip warn">Sample</span>}<Risk r={a.risk} /></span></div>
          <div className="needs-io"><div><span className="lbl">Came in</span>{a.context.kind === 'record' && <span className="chip brand" style={{ marginRight: 6 }}>{a.context.speech?.languageName} voice note</span>}{(a.context.inbound || '').slice(0, 140)}</div>
            <div className="draftish"><span className="lbl">Karya's draft</span>{(a.draft || '').slice(0, 160)}{(a.draft || '').length > 160 ? '…' : ''}</div></div>
          <span className="needs-go">Review and approve →</span></Link></li>)}</ul>}
    </section>
    <section aria-labelledby="autos"><div className="section-title"><h2 id="autos">Switched on</h2><Link to="/app/automations?tab=store">Find more in the Store</Link></div>
      {!autos ? <Loading /> : autos.length === 0 ? <p className="empty-soft">Nothing yet. <Link to="/app/automations?tab=store">Open the Store</Link></p> :
        <ul className="acards">{autos.slice(0, 6).map((a) => <li key={a.id}><AutoCard a={a} job={jobOf(a.templateId)} /></li>)}</ul>}
    </section>
    <Ask />
  </div>;
}

export function AutoCard({ a, job }: { a: any; job?: string }) {
  return <article className={`acard${a.status === 'active' ? ' on' : ''}`}>
    <div className="acard-top"><JobTile job={job} /><div className="grow"><h3><Link to={`/app/automations/${a.id}`}>{a.name}</Link></h3><p>{a.outcome}</p></div></div>
    <span />
    <div className="acard-foot"><span className="meta">{a.runs === 0 ? 'No runs yet' : a.runs === 1 ? '1 run' : `${a.runs} runs`} · {LEVELS[a.autonomy].name}{a.eligibleL2 && a.autonomy < 2 ? ' · ready for auto-send' : ''}</span><span className={`chip ${a.status === 'active' ? 'ok' : ''}`}><span className="dot" aria-hidden />{a.status === 'active' ? 'On' : 'Paused'}</span></div>
  </article>;
}

function Ask() {
  const [q, setQ] = useState(''); const [a, setA] = useState<any>(null); const [busy, setBusy] = useState(false);
  const ask = async (e: React.FormEvent) => { e.preventDefault(); if (!q.trim()) return; setBusy(true); try { setA(await api('/api/ask', { body: { question: q } })); } catch (err: any) { setA({ answer: err.message }); } finally { setBusy(false); } };
  return <section className="card" style={{ marginTop: 32 }} aria-labelledby="ask"><h2 id="ask">Ask your business</h2>
    <form onSubmit={ask} className="row" style={{ flexWrap: 'nowrap' }}><label htmlFor="q" className="sr-only">Question</label><input id="q" placeholder="Ask about your own facts, e.g. What are our payment terms?" value={q} onChange={(e) => setQ(e.target.value)} /><button className="primary" disabled={busy}>{busy ? <span className="spinner" aria-hidden /> : 'Ask'}</button></form>
    {a && <div className="sunk" style={{ marginTop: 12 }} aria-live="polite">{a.answer}</div>}
  </section>;
}

// ---------- approvals ----------
export const LEVELS = [
  { name: 'Suggest only', sub: 'Drafts for you to copy' }, { name: 'Ask first', sub: 'You approve each one' },
  { name: 'Auto-send routine', sub: 'Unclear ones still ask' }, { name: 'Fully automatic', sub: 'Money and deletes still ask' },
];
/** +919876543210 → +91 98765 43210 (display only). */
export const fmtPhone = (s: string) => (/^\+91\d{10}$/.test(s) ? `+91 ${s.slice(3, 8)} ${s.slice(8)}` : s);
const fmtPhones = (s: string) => s.replace(/\+91(\d{5})(\d{5})\b/g, '+91 $1 $2');
const Risk = ({ r }: { r: string }) => <span className={`chip ${r === 'high' ? 'bad' : r === 'check' ? 'warn' : 'ok'}`}>{r === 'high' ? 'Urgent' : r === 'check' ? 'Check' : 'Routine'}</span>;
const REASONS = ['Wrong facts', 'Wrong tone', "Shouldn't reply", 'Too long', 'Other'];

export function Approvals({ onChange }: { onChange: () => void }) {
  const t = useT(); const toast = useToast();
  const { data, error, loading, reload } = useApi<any[]>('/api/approvals');
  const refresh = () => { reload(); onChange(); };
  // The first approval is the moment the product makes sense: mark it once, then point at real data.
  const [celebrate, setCelebrate] = useState(false);
  const firstOk = () => { try { if (localStorage.getItem('karya_first_approval')) return; localStorage.setItem('karya_first_approval', '1'); } catch { return; } setCelebrate(true); };
  const low = (data ?? []).filter((a) => a.risk === 'low' && a.context.editable);
  const batch = async () => { const r = await api('/api/approvals/batch-approve', { body: { ids: low.map((a) => a.id) } }); toast({ text: `${r.approved} approved and sent.` }); refresh(); };
  return <>
    <div className="page-head"><div><h1>{t('Approvals')}</h1><p>Read, tweak if needed, and approve. Urgent ones are on top.</p></div>{low.length > 1 && <button onClick={batch}>{t('Approve all low-risk')} ({low.length})</button>}</div>
    {error && <ErrorBox msg={error} retry={reload} />}
    {celebrate && <section className="celebrate" role="status" aria-labelledby="cel-h">
      <img src={keyImg} alt="" width={180} height={130} />
      <div className="grow"><h2 id="cel-h">Your first approval</h2><p>That is how every Karya job works: it drafts, you approve, and only then does anything go out. Next, let it work on real data.</p>
        <div className="row"><Link className="btn primary" to="/app/connections">Connect your apps</Link><Link className="btn" to="/app/automations?tab=store">Switch on another automation</Link></div></div>
      <button className="ghost sm cel-x" onClick={() => setCelebrate(false)} aria-label="Close">✕</button>
    </section>}
    {loading && !data ? <Loading /> : data!.length === 0 ? (celebrate ? null : <div className="caught"><img src={keyImg} alt="" width={270} height={195} /><h2>{t('Nothing waiting')}</h2><p>You are all caught up. When a message needs a reply, the draft appears here with everything you need to decide.</p><Link to="/app/automations" className="btn">Run an automation</Link></div>) :
      <div className="stack">{data!.map((a) => a.context.kind === 'record' ? <RecordApproval key={a.id} a={a} onDone={refresh} /> : <ApprovalCard key={a.id} a={a} onDone={refresh} onApproved={firstOk} />)}</div>}
  </>;
}

function ApprovalCard({ a, onDone, onApproved }: { a: any; onDone: () => void; onApproved?: () => void }) {
  const t = useT(); const toast = useToast();
  const [editing, setEditing] = useState(false); const [text, setText] = useState(a.draft);
  const [rejecting, setRejecting] = useState(false); const [reason, setReason] = useState(''); const [note, setNote] = useState('');
  const [remember, setRemember] = useState(false); const [busy, setBusy] = useState(false);
  const edited = text.trim() !== a.draft.trim();
  const approve = async () => {
    setBusy(true);
    try {
      const r = await api(`/api/approvals/${a.id}/approve`, { body: { text: edited ? text : undefined, remember } });
      toast({ text: a.context.sample ? `Approved. It was a sample, so nothing was sent.${r.learned?.length ? ` Karya learned: ${r.learned[0]}` : edited ? ' Karya noted your changes.' : ''}` : r.learned?.length ? `Sent. Karya learned: ${r.learned[0]}` : edited ? 'Sent with your changes. Karya noted them.' : 'Approved and sent.' });
      onApproved?.(); onDone();
    } catch (e: any) { toast({ text: e.message, kind: 'bad' }); setBusy(false); }
  };
  const reject = async () => {
    setBusy(true);
    try { await api(`/api/approvals/${a.id}/reject`, { body: { reason: [reason, note].filter(Boolean).join(': ') } }); toast({ text: 'Rejected. Nothing was sent.' }); onDone(); }
    catch (e: any) { toast({ text: e.message, kind: 'bad' }); setBusy(false); }
  };
  const c = a.context;
  return <article className="card ap" aria-labelledby={`h-${a.id}`}>
    <header className="ap-head"><div className="row" style={{ gap: 8 }}><h3 id={`h-${a.id}`} style={{ margin: 0 }}>{c.automation}</h3><Risk r={a.risk} />{c.sample && <span className="chip warn">Sample</span>}{c.channel && !['document', 'schedule'].includes(c.channel) && <span className="chip">{c.channel}</span>}</div><small>{ago(a.created_at)} · {c.why}</small></header>
    {c.sample && <p className="sample-note">This is a sample made from labelled sample data. Try approving or editing it: nothing reaches a real customer. Real ones arrive here the same way.</p>}
    <div className="ap-body">
      <div>
        <div className="lbl">What came in {c.from && <>from <span className="ink2" style={{ textTransform: 'none' }}>{fmtPhone(String(c.from))}</span></>}</div>
        <div className="sunk ap-in">{c.inbound || <span className="muted">Scheduled run, no inbound message</span>}</div>
        {c.rules?.length > 0 && <p className="muted" style={{ fontSize: '.85rem', marginTop: 10 }}>Rules applied: {c.rules.join(' · ')}</p>}
      </div>
      <div>
        <div className="lbl wait">Karya's draft · waiting for you</div>
        {editing ? <><label htmlFor={`e-${a.id}`} className="sr-only">Edit draft</label><textarea id={`e-${a.id}`} value={text} onChange={(e) => setText(e.target.value)} style={{ minHeight: 180 }} autoFocus /></> : <div className="ap-draft">{text}</div>}
        {c.sources?.length > 0 && <p className="muted" style={{ fontSize: '.82rem', marginTop: 8 }}>Used {c.sources.length === 1 ? '1 fact' : `${c.sources.length} facts`} from your Brand Card</p>}
      </div>
    </div>
    <footer className="ap-foot">
      <div className="consequence"><Icon n="send" size={16} /><span><b>Approve will:</b> {fmtPhones(String(c.consequence ?? ''))}</span></div>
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
