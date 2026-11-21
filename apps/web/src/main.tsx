import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { api, Router, useRoute, LangProvider, Toasts, Loading } from './lib.tsx';
import { Login, Signup, Forgot, Reset, NotFound, nextPath } from './public.tsx';
import { Shell, Onboarding, Home, Approvals, More, usePending, type Me } from './app.tsx';
import { Automations, AutomationDetail, Connections, Brand, Knowledge, Activity, RunDetail, Insights, Billing, Settings, Admin } from './pages.tsx';

function App() {
  const { path, go } = useRoute();
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const loadMe = useCallback(() => api<Me>('/api/me').then(setMe).catch(() => setMe(null)), []);
  useEffect(() => { loadMe(); }, [loadMe]);
  const pending = usePending(!!me && me.onboarded);
  const p = path.split('?')[0];

  useEffect(() => {
    const titles: Record<string, string> = { '/login': 'Sign in · Karya', '/signup': 'Start free · Karya', '/login/forgot': 'Forgot password · Karya', '/login/reset': 'New password · Karya' };
    document.title = titles[p] ?? `${(p.split('/')[2] ?? 'home').replace(/^\w/, (c) => c.toUpperCase())} · Karya`;
    document.getElementById('main')?.focus?.({ preventScroll: true });
  }, [p]);

  const signOut = async () => {
    await api('/api/auth/logout', { body: {} }).catch(() => {});
    const site = await api<{ site: string }>('/api/public/config').then((c) => c.site).catch(() => '');
    setMe(null); location.href = `${site}/?signed_out=1`;
  };
  if (me === undefined) return <Loading />;
  const authed = () => loadMe().then(() => go(nextPath()));
  // The public website at / is static HTML served by the API server, not part of this app.
  if (p === '/') { location.href = '/'; return null; }
  if (p === '/login/forgot') return <Forgot />;
  if (p === '/login/reset') return <Reset />;
  if (p === '/login') return me ? (go(nextPath()), null) : <Login onAuthed={authed} />;
  if (p === '/signup') return me ? (go('/app'), null) : <Signup onAuthed={authed} />;
  if (!p.startsWith('/app')) return <NotFound />;
  // Deep links survive sign-in: /app/approvals/123 → /login?next=… → back to the same page.
  if (!me) { go(p === '/app' ? '/login' : `/login?next=${encodeURIComponent(path)}`); return null; }
  if (!me.onboarded) return <Onboarding me={me} done={loadMe} onSignOut={signOut} />;

  const seg = p.split('/').slice(2);
  const page = (() => {
    switch (seg[0]) {
      case undefined: case '': return <Home me={me} />;
      case 'approvals': return <Approvals onChange={() => { pending.refresh(); loadMe(); }} />;
      case 'automations': return seg[1] ? <AutomationDetail id={seg[1]} onMe={loadMe} /> : <Automations onMe={loadMe} />;
      case 'activity': return seg[1] ? <RunDetail id={seg[1]} /> : <Activity />;
      case 'connections': return <Connections />;
      case 'brand': return <Brand />;
      case 'knowledge': return <Knowledge />;
      case 'insights': return <Insights />;
      case 'billing': return <Billing onMe={loadMe} />;
      case 'settings': return <Settings me={me} onMe={loadMe} />;
      case 'admin': return me.user.is_admin ? <Admin /> : <NotFound />;
      case 'more': return <More me={me} />;
      default: return <NotFound />;
    }
  })();

  return <Shell me={me} pending={pending.n} onSignOut={signOut}><div key={p}>{page}</div></Shell>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><LangProvider><Toasts><Router><App /></Router></Toasts></LangProvider></StrictMode>);
