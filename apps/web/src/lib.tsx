// Shared client plumbing: API calls, router, i18n, toasts, icons.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

// ---------- API ----------
export class ApiError extends Error { status: number; constructor(status: number, msg: string) { super(msg); this.status = status; } }
export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(path, { method: opts.method ?? (opts.body ? 'POST' : 'GET'), headers: opts.body ? { 'content-type': 'application/json' } : {}, body: opts.body ? JSON.stringify(opts.body) : undefined, credentials: 'same-origin' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const m = String(data.error ?? 'Something went wrong. Please try again.'); throw new ApiError(res.status, m.charAt(0).toUpperCase() + m.slice(1)); }
  return data as T;
}

export function useApi<T = any>(path: string | null, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    try { setData(await api<T>(path)); setError(null); } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  }, [path]);
  useEffect(() => { reload(); }, [reload, ...deps]);
  return { data, error, loading, reload, setData };
}

// ---------- router (History API) ----------
const RouteCtx = createContext<{ path: string; go: (to: string) => void }>({ path: '/', go: () => {} });
export function Router({ children }: { children: ReactNode }) {
  const [path, setPath] = useState(location.pathname + location.search);
  useEffect(() => { const on = () => setPath(location.pathname + location.search); addEventListener('popstate', on); return () => removeEventListener('popstate', on); }, []);
  const go = useCallback((to: string) => { history.pushState(null, '', to); setPath(to); scrollTo(0, 0); }, []);
  return <RouteCtx.Provider value={{ path, go }}>{children}</RouteCtx.Provider>;
}
export const useRoute = () => useContext(RouteCtx);
export function Link({ to, children, className, ...rest }: { to: string; children: ReactNode; className?: string; [k: string]: any }) {
  const { path, go } = useRoute();
  const current = path.split('?')[0] === to || (to !== '/app' && path.startsWith(to + '/'));
  return <a href={to} className={className} aria-current={current ? 'page' : undefined} onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); go(to); }} {...rest}>{children}</a>;
}

// ---------- i18n (English / Hindi) ----------
const HI: Record<string, string> = {
  Home: 'होम', Approvals: 'मंज़ूरी', Automations: 'ऑटोमेशन', Activity: 'गतिविधि', More: 'और',
  Connections: 'कनेक्शन', 'Brand Brain': 'ब्रांड ब्रेन', Knowledge: 'जानकारी', Insights: 'इनसाइट्स', Billing: 'बिलिंग', Settings: 'सेटिंग्स', Admin: 'एडमिन', Store: 'स्टोर',
  Approve: 'मंज़ूर करें', Reject: 'अस्वीकार करें', Edit: 'बदलें', Save: 'सेव करें', Cancel: 'रद्द करें',
  'Hours saved': 'घंटे बचे', 'Waiting for you': 'आपका इंतज़ार', 'Messages sent': 'मैसेज भेजे', 'AI credits left': 'AI क्रेडिट बाकी',
  'Good morning': 'सुप्रभात', 'Good afternoon': 'नमस्ते', 'Good evening': 'शुभ संध्या',
  'Nothing waiting': 'कुछ बाकी नहीं', 'Approve all low-risk': 'सभी कम-जोखिम मंज़ूर करें', 'Sign out': 'साइन आउट', 'Help and FAQ': 'मदद और सवाल', 'Karya website': 'Karya वेबसाइट', 'Pricing': 'कीमतें',
};
const LangCtx = createContext<{ lang: 'en' | 'hi'; setLang: (l: 'en' | 'hi') => void }>({ lang: 'en', setLang: () => {} });
export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<'en' | 'hi'>(() => { try { return (localStorage.getItem('karya_lang') as 'en' | 'hi') ?? 'en'; } catch { return 'en'; } });
  const setLang = (l: 'en' | 'hi') => { setLangState(l); try { localStorage.setItem('karya_lang', l); } catch { /* storage unavailable */ } };
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  return <LangCtx.Provider value={{ lang, setLang }}>{children}</LangCtx.Provider>;
}
export const useLang = () => useContext(LangCtx);
export function useT() { const { lang } = useLang(); return (s: string) => (lang === 'hi' ? HI[s] ?? s : s); }

// ---------- toasts ----------
type Toast = { id: number; text: string; kind?: 'bad'; action?: { label: string; run: () => void } };
const ToastCtx = createContext<(t: Omit<Toast, 'id'>) => void>(() => {});
export function Toasts({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const push = useCallback((t: Omit<Toast, 'id'>) => {
    const id = Date.now() + Math.random();
    setList((l) => [...l.slice(-2), { ...t, id }]);
    setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), t.action ? 7000 : 4000);
  }, []);
  return <ToastCtx.Provider value={push}>{children}
    <div className="toasts" role="status" aria-live="polite">{list.map((t) => <div key={t.id} className={`toast ${t.kind ?? ''}`}><span>{t.text}</span>{t.action && <button onClick={() => { t.action!.run(); setList((l) => l.filter((x) => x.id !== t.id)); }}>{t.action.label}</button>}</div>)}</div>
  </ToastCtx.Provider>;
}
export const useToast = () => useContext(ToastCtx);

// ---------- formatting ----------
export const inr = (n: number) => '₹' + n.toLocaleString('en-IN');
export const ago = (iso: string) => {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now'; if (s < 3600) return `${Math.round(s / 60)} min ago`; if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};
export const STATUS: Record<string, { label: string; cls: string }> = {
  done: { label: 'Done', cls: 'ok' }, waiting_approval: { label: 'Needs you', cls: 'warn' }, waiting: { label: 'Scheduled', cls: 'brand' },
  queued: { label: 'Starting', cls: '' }, running: { label: 'Running', cls: 'brand' }, failed: { label: 'Failed', cls: 'bad' }, stopped: { label: 'Stopped', cls: '' },
};
export const Status = ({ s }: { s: string }) => <span className={`chip ${STATUS[s]?.cls ?? ''}`}><span className="dot" aria-hidden />{STATUS[s]?.label ?? s}</span>;

// ---------- icons (inline, stroke) ----------
const P: Record<string, string> = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  check: 'M4 12l5 5L20 6',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  plug: 'M9 7V2M15 7V2M6 7h12v4a6 6 0 0 1-12 0zM12 17v5',
  brain: 'M12 4a3 3 0 0 0-6 1 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1zM12 4a3 3 0 0 1 6 1 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1z',
  book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  card: 'M2 6h20v12H2zM2 10h20',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  send: 'M22 2L11 13M22 2l-7 20-4-9-9-4z',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  x: 'M6 6l12 12M18 6L6 18',
  spark: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6',
  // one icon per job, same as the website (docs/BRAND.md)
  'get-paid': 'M7 5h10M7 9h10M13 19L7 13h3a4 4 0 0 0 0-8',
  leads: 'M10 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM3 21a7 7 0 0 1 14 0M19 8v6M16 11h6',
  replies: 'M21 12a8 8 0 0 1-11.8 7L4 20l1.1-4.4A8 8 0 1 1 21 12zM12 9l-3 3 3 3M9 12h6',
  orders: 'M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8',
  marketing: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6l-5.4 2.9 1.2-6-4.5-4.2 6.1-.7z',
  paperwork: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h6',
  staff: 'M9 4.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6',
  numbers: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  behind: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M2 12h3M19 12h3',
  search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM20 20l-4-4',
  plus: 'M12 5v14M5 12h14',
};
export const Icon = ({ n, size = 22 }: { n: string; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n]} /></svg>
);

/** The job's icon on a soft green tile: the one visual anchor of an automation card. */
export const JobTile = ({ job, sm }: { job?: string; sm?: boolean }) => <span className={`jt${sm ? ' sm' : ''}`} aria-hidden="true"><Icon n={job && P[job] ? job : 'behind'} /></span>;

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="card empty"><div className="big">{title}</div>{children && <p>{children}</p>}{action}</div>;
}
export const Loading = () => <div className="row muted" style={{ padding: 24 }} role="status"><span className="spinner" aria-hidden /> Loading…</div>;
export const ErrorBox = ({ msg, retry }: { msg: string; retry?: () => void }) => <div className="err" role="alert">{msg} {retry && <button className="sm" onClick={retry}>Try again</button>}</div>;
