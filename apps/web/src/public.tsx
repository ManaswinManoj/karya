// Sign up, sign in and forgot password. They share the website's look, link back to it, and send people on to
// exactly where they were going (?next=/app/...).
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import keyImg from './key.webp';
import { api, Link, useApi, useRoute } from './lib.tsx';

/** The website's address. Empty when the website and the app run on the same server. */
export function useSite() {
  const { data } = useApi<{ site: string }>('/api/public/config');
  return data?.site ?? '';
}

/** What the visitor picked on the website: an automation, a job, an industry. Kept for this browser session. */
export interface Intent { automation?: string; job?: string; industry?: string; src?: string }
const clean = (v: string | null, n: number) => (v ?? '').replace(/[^\w-]/g, '').slice(0, n) || undefined;
export function readIntent(): Intent {
  const q = new URLSearchParams(location.search);
  const fromUrl: Intent = { automation: clean(q.get('automation'), 60), job: clean(q.get('job'), 30), industry: clean(q.get('industry'), 30), src: clean(q.get('src'), 20) };
  let stored: Intent = {};
  try { stored = JSON.parse(sessionStorage.getItem('karya_intent') ?? '{}'); } catch {}
  const intent = fromUrl.automation || fromUrl.job || fromUrl.industry ? fromUrl : stored;
  try { sessionStorage.setItem('karya_intent', JSON.stringify(intent)); } catch {}
  return intent;
}
export const intentQuery = (i: Intent) => Object.entries(i).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join('&');

/** Only same-app paths are allowed as a destination (no open redirects). */
export function nextPath(): string {
  const n = new URLSearchParams(location.search).get('next') ?? '';
  return /^\/app(\/[\w\-/?=&.%]*)?$/.test(n) && !n.startsWith('//') ? n : '/app';
}

function AuthFrame({ title, sub, children, aside }: { title: string; sub: string; children: ReactNode; aside?: ReactNode }) {
  const site = useSite();
  return <div className="auth-page">
    <a href="#main" className="skip">Skip to content</a>
    <header className="auth-head">
      <a href={`${site}/`} className="logo"><span className="logo-mark" aria-hidden><svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 12.5l4 4 8-9" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg></span>Karya</a>
      <a href={`${site}/`} className="back">← Back to website</a>
    </header>
    <main className="auth" id="main" tabIndex={-1}>
      <div className="card"><h1>{title}</h1><p className="ink2">{sub}</p>{children}</div>
      {aside && <aside className="auth-aside"><img className="aside-key" src={keyImg} alt="" width={540} height={390} />{aside}</aside>}
    </main>
    <footer className="auth-foot">
      <a href={`${site}/security`}>Security and data</a><a href={`${site}/pricing`}>Pricing</a><a href={`${site}/faq`}>Help and FAQ</a>
    </footer>
  </div>;
}

function Password({ id, value, onChange, autoComplete, describedBy }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string; describedBy?: string }) {
  const [show, setShow] = useState(false);
  return <div className="pw-wrap">
    <input id={id} type={show ? 'text' : 'password'} autoComplete={autoComplete} value={value} onChange={(e) => onChange(e.target.value)} aria-describedby={describedBy} />
    <button type="button" className="pw-toggle" onClick={() => setShow(!show)} aria-pressed={show} aria-controls={id}>{show ? 'Hide' : 'Show'}</button>
  </div>;
}

const Promise = ({ a }: { a: { name: string; noun: string; liveApps: string[] } | null }) => <>
  <h2>What happens next</h2>
  <ul>
    <li>Tell Karya about your business in a few lines, or paste your website.</li>
    <li>{a ? <>Your first {a.noun} from {a.name} is ready to approve.</> : 'A sample payment reminder is ready to approve.'}</li>
    <li>{a?.liveApps.length ? `Connect ${a.liveApps.join(' or ')} when you're ready.` : 'Connect your apps when you are ready, or keep testing with sample data.'} No card needed.</li>
    <li>Nothing goes to a customer until you approve it.</li>
  </ul>
</>;

export function Signup({ onAuthed }: { onAuthed: () => void }) {
  const q = new URLSearchParams(location.search);
  const invite = q.get('invite') ?? '';
  const intent = readIntent();
  const { data: picked } = useApi<{ automation: { id: string; name: string; noun: string; liveApps: string[] } | null; job: { label: string } | null; picked: boolean }>(`/api/public/intent?${intentQuery(intent)}`);
  const { data: inv, error: invErr } = useApi(invite ? `/api/public/invite/${encodeURIComponent(invite)}` : null);
  const [f, setF] = useState({ name: '', business: '', email: q.get('email')?.slice(0, 200) ?? '', whatsapp: '', password: '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { if (inv?.email) setF((x) => ({ ...x, email: inv.email })); }, [inv]);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api('/api/auth/signup', { body: invite ? { ...f, invite } : { ...f, intent } }); onAuthed(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const set = (k: keyof typeof f) => (e: any) => setF({ ...f, [k]: e.target.value });
  return <AuthFrame title={invite ? (inv ? `Join ${inv.workspace} on Karya` : 'Join your team') : 'Start your free trial'} sub={invite ? 'Your teammate invited you. Create your login to start.' : 'Takes a minute. 300 free credits, no card.'} aside={invite ? undefined : <Promise a={picked?.automation ?? null} />}>
    {!invite && picked?.picked && picked.automation && <p className="intent-line">You'll start with <b>{picked.automation.name}</b>. <a href="/automations" onClick={() => { try { sessionStorage.removeItem('karya_intent'); } catch {} }}>Change</a></p>}
    <form onSubmit={submit} noValidate>
      {(err || (invite && invErr)) && <div className="err" role="alert">{err || invErr}</div>}
      <div className="field"><label htmlFor="name">Your name</label><input id="name" autoComplete="name" value={f.name} onChange={set('name')} required /></div>
      {!invite && <div className="field"><label htmlFor="business">Business name</label><input id="business" autoComplete="organization" value={f.business} onChange={set('business')} required /></div>}
      <div className="field"><label htmlFor="email">Email</label><input id="email" type="email" autoComplete="email" inputMode="email" value={f.email} onChange={set('email')} readOnly={!!inv?.email} required /></div>
      {!invite && <div className="field"><label htmlFor="wa">WhatsApp number <span className="opt">(optional)</span></label><input id="wa" type="tel" autoComplete="tel" inputMode="tel" placeholder="+91 98765 43210" value={f.whatsapp} onChange={set('whatsapp')} aria-describedby="wah" /><div className="hint" id="wah">So we can help you set up. We never message your customers from it.</div></div>}
      <div className="field"><label htmlFor="pw">Password</label><Password id="pw" value={f.password} onChange={(v) => setF({ ...f, password: v })} autoComplete="new-password" describedBy="pwh" /><div className="hint" id="pwh">At least 8 characters.</div></div>
      <button className="primary block" disabled={busy}>{busy ? <span className="spinner" aria-hidden /> : null}{invite ? 'Join the team' : 'Create account'}</button>
    </form>
    <p className="muted" style={{ marginTop: 16 }}>Already have an account? <Link to={`/login${location.search.includes('next=') ? `?next=${encodeURIComponent(nextPath())}` : ''}`}>Sign in</Link></p>
  </AuthFrame>;
}

export function Login({ onAuthed }: { onAuthed: () => void }) {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const going = nextPath() !== '/app';
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api('/api/auth/login', { body: { email, password } }); onAuthed(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return <AuthFrame title="Welcome back" sub={going ? 'Sign in to open the page you were going to.' : "Sign in to see what's waiting for you."} aside={<>
    <h2>Waiting for you inside</h2>
    <ul><li>Drafts ready for you to approve</li><li>The automations you switched on, and their runs</li><li>A log of everything Karya did</li></ul>
    <p className="muted" style={{ margin: 0 }}>New here? <Link to="/signup">Start free</Link>. 300 credits, no card.</p>
  </>}>
    <form onSubmit={submit} noValidate>
      {err && <div className="err" role="alert">{err}</div>}
      <div className="field"><label htmlFor="email">Email</label><input id="email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
      <div className="field"><div className="row-between"><label htmlFor="pw">Password</label><Link to="/login/forgot" className="hint">Forgot password?</Link></div><Password id="pw" value={password} onChange={setPassword} autoComplete="current-password" /></div>
      <button className="primary block" disabled={busy}>{busy ? <span className="spinner" aria-hidden /> : null}Sign in</button>
    </form>
    <p className="muted" style={{ marginTop: 16 }}>New to Karya? <Link to="/signup">Start free</Link></p>
  </AuthFrame>;
}

/** Password help without an email provider: a person confirms it is you, then sends a one-time link. */
export function Forgot() {
  const { data: cfg } = useApi<{ site: string; contactEmail: string }>('/api/public/config');
  const mail = cfg?.contactEmail;
  return <AuthFrame title="Forgot your password?" sub="A person on the Karya team resets it for you, usually within a few hours.">
    <ol className="stack" style={{ paddingLeft: 20 }}>
      <li>{mail ? <>Email <a href={`mailto:${mail}?subject=${encodeURIComponent('Password reset for Karya')}`}>{mail}</a></> : 'Email Karya support'} <b>from the address you signed up with</b>, and say which business it is for.</li>
      <li>We confirm it is you and send a one-time reset link. It works once, for 24 hours.</li>
      <li>Open the link, choose a new password, and sign in. Other devices are signed out for safety.</li>
    </ol>
    <p className="muted" style={{ marginTop: 16 }}>Invited by a teammate? Your workspace owner can also send you a new invite from Settings → Team.</p>
    <p><Link to="/login">Back to sign in</Link></p>
  </AuthFrame>;
}

export function Reset() {
  const { go } = useRoute();
  const tok = new URLSearchParams(location.search).get('token') ?? '';
  const [pw, setPw] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [ok, setOk] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api('/api/auth/reset', { body: { token: tok, password: pw } }); setOk(true); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  if (ok) return <AuthFrame title="Password changed" sub="Sign in with your new password."><button className="primary block" onClick={() => go('/login')}>Sign in</button></AuthFrame>;
  return <AuthFrame title="Choose a new password" sub="This link works once.">
    <form onSubmit={submit} noValidate>
      {err && <div className="err" role="alert">{err}</div>}
      <div className="field"><label htmlFor="pw">New password</label><Password id="pw" value={pw} onChange={setPw} autoComplete="new-password" describedBy="pwh" /><div className="hint" id="pwh">At least 8 characters.</div></div>
      <button className="primary block" disabled={busy || !tok}>{busy ? <span className="spinner" aria-hidden /> : null}Save new password</button>
    </form>
  </AuthFrame>;
}

export function NotFound() {
  const { go } = useRoute();
  return <main className="auth" id="main" style={{ gridTemplateColumns: 'minmax(0, 440px)' }}><div className="card empty"><div className="big">This page doesn't exist</div><p>The link may be old.</p><button className="primary" onClick={() => go('/app')}>Go to Karya home</button></div></main>;
}
