import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { api, Router, useRoute, LangProvider, Toasts, Loading } from './lib.tsx';
import { Login, Signup, NotFound } from './public.tsx';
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
    const titles: Record<string, string> = { '/login': 'Sign in · Karya', '/signup': 'Start free · Karya' };
    document.title = titles[p] ?? `${(p.split('/')[2] ?? 'home').replace(/^\w/, (c) => c.toUpperCase())} · Karya`;
    document.getElementById('main')?.focus?.({ preventScroll: true });
  }, [p]);

  if (me === undefined) return <Loading />;
  const authed = () => loadMe().then(() => go('/app'));
  // The public website at / is static HTML served by the API server, not part of this app.
  if (p === '/') { location.href = '/'; return null; }
  if (p === '/login') return me ? (go('/app'), null) : <Login onAuthed={authed} />;
  if (p === '/signup') return me ? (go('/app'), null) : <Signup onAuthed={authed} />;
  if (!p.startsWith('/app')) return <NotFound />;
  if (!me) { go('/login'); return null; }
  if (!me.onboarded) return <Onboarding me={me} done={loadMe} />;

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
  const signOut = async () => { await api('/api/auth/logout', { body: {} }).catch(() => {}); setMe(null); location.href = '/'; };
  return <Shell me={me} pending={pending.n} onSignOut={signOut}><div key={p}>{page}</div></Shell>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><LangProvider><Toasts><Router><App /></Router></Toasts></LangProvider></StrictMode>);
