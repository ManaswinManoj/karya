// Marketing site, sign up and sign in.
import { useEffect, useState, type FormEvent } from 'react';
import { api, Link, useApi, useRoute } from './lib.tsx';

const Logo = () => <a href="/" className="logo"><span className="logo-mark" aria-hidden>क</span>Karya</a>;

function AuthFrame({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return <main className="auth" id="main"><div className="card"><div style={{ marginBottom: 16 }}><Logo /></div><h1 style={{ fontSize: '1.6rem' }}>{title}</h1><p className="ink2">{sub}</p>{children}</div></main>;
}

export function Signup({ onAuthed }: { onAuthed: () => void }) {
  const invite = new URLSearchParams(location.search).get('invite') ?? '';
  const { data: inv, error: invErr } = useApi(invite ? `/api/public/invite/${encodeURIComponent(invite)}` : null);
  const [f, setF] = useState({ name: '', business: '', email: new URLSearchParams(location.search).get('email')?.slice(0, 200) ?? '', password: '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { if (inv?.email) setF((x) => ({ ...x, email: inv.email })); }, [inv]);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api('/api/auth/signup', { body: invite ? { ...f, invite } : f }); onAuthed(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const set = (k: keyof typeof f) => (e: any) => setF({ ...f, [k]: e.target.value });
  return <AuthFrame title={invite ? (inv ? `Join ${inv.workspace} on Karya` : 'Join your team') : 'Start your free trial'} sub={invite ? 'Your teammate invited you. Create your login to start.' : 'Takes a minute. No card needed.'}>
    <form onSubmit={submit} noValidate>
      {(err || (invite && invErr)) && <div className="err" role="alert">{err || invErr}</div>}
      <div className="field"><label htmlFor="name">Your name</label><input id="name" autoComplete="name" value={f.name} onChange={set('name')} required /></div>
      {!invite && <div className="field"><label htmlFor="business">Business name</label><input id="business" autoComplete="organization" value={f.business} onChange={set('business')} required /></div>}
      <div className="field"><label htmlFor="email">Work email</label><input id="email" type="email" autoComplete="email" inputMode="email" value={f.email} onChange={set('email')} readOnly={!!inv?.email} required /></div>
      <div className="field"><label htmlFor="pw">Password</label><input id="pw" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} required minLength={8} aria-describedby="pwh" /><div className="hint" id="pwh">At least 8 characters.</div></div>
      <button className="primary block" disabled={busy}>{busy ? <span className="spinner" aria-hidden /> : null}{invite ? 'Join the team' : 'Create account'}</button>
    </form>
    <p className="muted" style={{ marginTop: 16 }}>Already have an account? <Link to="/login">Sign in</Link></p>
  </AuthFrame>;
}

export function Login({ onAuthed }: { onAuthed: () => void }) {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api('/api/auth/login', { body: { email, password } }); onAuthed(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return <AuthFrame title="Welcome back" sub="Sign in to see what's waiting for you.">
    <form onSubmit={submit} noValidate>
      {err && <div className="err" role="alert">{err}</div>}
      <div className="field"><label htmlFor="email">Email</label><input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
      <div className="field"><label htmlFor="pw">Password</label><input id="pw" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
      <button className="primary block" disabled={busy}>{busy ? <span className="spinner" aria-hidden /> : null}Sign in</button>
    </form>
    <p className="muted" style={{ marginTop: 16 }}>New here? <Link to="/signup">Start free</Link></p>
  </AuthFrame>;
}

export function NotFound() {
  const { go } = useRoute();
  return <main className="auth" id="main"><div className="card empty"><div className="big">This page doesn't exist</div><p>The link may be old.</p><button className="primary" onClick={() => go('/app')}>Go home</button></div></main>;
}
