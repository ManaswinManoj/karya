// Marketing site, sign up and sign in.
import { useEffect, useState, type FormEvent } from 'react';
import { api, Link, useApi, useRoute, inr, Icon } from './lib.tsx';

const Logo = () => <Link to="/" className="logo"><span className="logo-mark" aria-hidden>क</span>Karya</Link>;

export function Landing() {
  const { data } = useApi('/api/public/catalog');
  const [open, setOpen] = useState<string | null>('Customer comms');
  return <>
    <a href="#main" className="skip">Skip to content</a>
    <header className="mk-nav"><Logo /><nav aria-label="Main"><a href="#automations" className="btn ghost sm">Automations</a><a href="#pricing" className="btn ghost sm">Pricing</a><Link to="/login" className="btn sm">Sign in</Link><Link to="/signup" className="btn primary sm">Start free</Link></nav></header>
    <main id="main">
      <section className="hero">
        <div>
          <div className="kicker">52 AI automations · one place · your voice</div>
          <h1>Your business, answering itself. <em>You just approve.</em></h1>
          <p className="lede">Karya reads your email, WhatsApp, reviews and leads, drafts the reply in your brand's voice from your real facts, and waits for your one tap. As you approve, it learns, until it can handle the routine on its own.</p>
          <div className="row" style={{ marginTop: 20 }}>
            <Link to="/signup" className="btn primary">Start free, no card <Icon n="arrow" size={18} /></Link>
            <a href="#how" className="btn">See how it works</a>
          </div>
          <p className="muted" style={{ marginTop: 14, fontSize: '.92rem' }}>300 free AI credits · works in English, Hindi and Hinglish · bring your own AI key if you like</p>
        </div>
        <div className="mock" aria-label="Example of an approval card">
          <div className="mock-bar" aria-hidden><i /><i /><i /></div>
          <div style={{ padding: 18 }} className="stack">
            <div className="row between"><b>Email Responder</b><span className="chip warn">asks about pricing</span></div>
            <div className="sunk ink2" style={{ fontSize: '.93rem' }}><b>anil.mehta@example.in</b><br />Is the 2BHK in Baner still available? What is the price?</div>
            <div className="ap-draft" style={{ fontSize: '.94rem' }}>Hi Anil,<br /><br />Yes, the 2BHK in Baner is available. It is ₹78 lakh, and site visits run daily 10am–6pm.<br /><br />Team Sharma</div>
            <div className="muted" style={{ fontSize: '.85rem' }}><Icon n="send" size={14} /> Approve will reply by email to anil.mehta@example.in</div>
            <div className="row"><span className="btn primary sm" aria-hidden>Approve</span><span className="btn sm" aria-hidden>Edit</span><span className="btn sm" aria-hidden>Reject</span></div>
          </div>
        </div>
      </section>

      <section className="section band" id="how"><div>
        <h2>Live in ten minutes, not ten weeks</h2>
        <div className="steps" style={{ marginTop: 20 }}>
          <div className="card"><h3>Scan your brand</h3><p className="ink2">Paste your website or a few lines. Karya learns your prices, timings, tone and sign-off.</p></div>
          <div className="card"><h3>Connect your apps</h3><p className="ink2">One click for Gmail, WhatsApp, Zoho, Tally and 20 more. Paste an API key with step-by-step help.</p></div>
          <div className="card"><h3>Approve with one tap</h3><p className="ink2">Every draft shows what it read, why, and exactly what will happen. Nothing goes out without you.</p></div>
          <div className="card"><h3>Let it earn trust</h3><p className="ink2">After 20 clean approvals, turn on auto-send for routine work. One rejection and it steps back.</p></div>
        </div>
      </div></section>

      <section className="section" id="automations">
        <h2>All 52 automations, ready to switch on</h2>
        <p className="ink2">Grouped by the job they do. Each one comes with its connectors built in.</p>
        <div className="stack" style={{ marginTop: 16 }}>
          {(data?.categories ?? []).map((c: any) => (
            <div className="card" key={c.name} style={{ padding: 0 }}>
              <button className="ghost block" style={{ justifyContent: 'space-between', padding: '16px 20px', borderRadius: 'var(--r)' }} aria-expanded={open === c.name} onClick={() => setOpen(open === c.name ? null : c.name)}>
                <span><b>{c.name}</b> <span className="muted">· {c.automations.length}</span></span><span aria-hidden>{open === c.name ? '−' : '+'}</span>
              </button>
              {open === c.name && <ul style={{ margin: 0, padding: '0 20px 16px 40px', columns: '2 280px' }}>{c.automations.map((a: any) => <li key={a.num} style={{ breakInside: 'avoid', marginBottom: 6 }}><b>{a.name}</b> <span className="muted">— {a.outcome}</span></li>)}</ul>}
            </div>
          ))}
        </div>
      </section>

      <section className="section band"><div className="grid2">
        <div><h2>Safe by design</h2><p className="ink2">Built for owners who can't afford a wrong message.</p></div>
        <ul className="stack" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {['Money and deletes always wait for you, at every level of autonomy.', 'Discounts above your limit are blocked, not just flagged.', 'Every number in a reply must come from your own facts.', 'Text from customers is treated as data, never as instructions.', 'Keys are encrypted per workspace. Your data is never used to train models.'].map((s) => <li key={s} className="row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}><span style={{ color: 'var(--ok)', flexShrink: 0 }}><Icon n="shield" size={20} /></span>{s}</li>)}
        </ul>
      </div></section>

      <section className="section" id="pricing">
        <h2>Simple pricing in rupees</h2>
        <p className="ink2">Every plan includes AI credits. Bring your own OpenAI or Anthropic key and AI usage costs you nothing extra on our side.</p>
        <div className="grid" style={{ marginTop: 16 }}>
          {(data?.plans ?? []).map((p: any) => (
            <div key={p.id} className={`card price ${p.id === 'growth' ? 'pop' : ''}`}>
              <div className="row between"><h3 style={{ margin: 0 }}>{p.name}</h3>{p.id === 'growth' && <span className="chip brand">Most popular</span>}</div>
              <div><span className="amt">{inr(p.priceInr)}</span> <span className="muted">/ month + GST</span></div>
              <ul>
                <li>{p.automations >= 999 ? 'All 52' : p.automations} automations</li>
                <li>{p.runs.toLocaleString('en-IN')} runs a month</li>
                <li>{p.credits.toLocaleString('en-IN')} AI credits</li>
                <li>{p.users} {p.users === 1 ? 'user' : 'users'}</li>
                {p.features.includes('mcp') && <li>Use from Claude or ChatGPT (MCP)</li>}
                {p.features.includes('voice') && <li>Voice agents</li>}
                {p.features.includes('white_label') && <li>White-label for agencies</li>}
              </ul>
              <Link to="/signup" className={`btn ${p.id === 'growth' ? 'primary' : ''}`}>Start free trial</Link>
            </div>
          ))}
        </div>
      </section>
    </main>
    <footer className="mk">Karya · Made for Indian small businesses · <Link to="/login">Sign in</Link></footer>
  </>;
}

function AuthFrame({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return <main className="auth" id="main"><div className="card"><div style={{ marginBottom: 16 }}><Logo /></div><h1 style={{ fontSize: '1.6rem' }}>{title}</h1><p className="ink2">{sub}</p>{children}</div></main>;
}

export function Signup({ onAuthed }: { onAuthed: () => void }) {
  const invite = new URLSearchParams(location.search).get('invite') ?? '';
  const { data: inv, error: invErr } = useApi(invite ? `/api/public/invite/${encodeURIComponent(invite)}` : null);
  const [f, setF] = useState({ name: '', business: '', email: '', password: '' });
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
