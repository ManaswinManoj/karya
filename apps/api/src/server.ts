// Karya API: one process serving the JSON API, inbound webhooks, the MCP endpoint and the built web app.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { openDb, now, type DB } from './db.ts';
import { id, token, sha256, hashPassword, checkPassword, seal } from './crypto.ts';
import {
  crmClientFor, stopWorker, workerStats, storage, startRun, decideApproval, saveAudio, readAudio, audioMimeOk, fieldMapFor, MAX_AUDIO_BYTES, getBrand, saveBrand, balance, ledgerAdd, audit, insights, keysFor, startWorker, kick, runsThisMonth, DEFAULT_BRAND,
} from './runner.ts';
import { handleMcp } from './mcp.ts';
import {
  PRESETS, validateFieldMap, LANGUAGES, oauthApp, authorizeUrl, exchangeCode, listFields, suggestMapping, DEMO_ZOHO_LEAD_FIELDS, DEMO_BIGIN_CONTACT_FIELDS, type CrmProvider,
  TEMPLATES, templateById, JOBS, BEHIND_THE_SCENES, LIVE_PROVIDERS, jobOf, sampleNoun, searchTemplates, CATEGORIES, PROVIDERS, PLANS, planById, brandFromText, chunk, search, fetchPage, runAiStep, DEFAULT_ROUTING, MODELS,
} from '../../../packages/core/src/index.ts';

type Ctx = { req: IncomingMessage; res: ServerResponse; db: DB; body: any; params: Record<string, string>; user?: any; ws?: string; query: URLSearchParams };
type Handler = (c: Ctx) => Promise<unknown> | unknown;
class HttpError extends Error { status: number; constructor(status: number, msg: string) { super(msg); this.status = status; } }

const WEB_DIST = join(import.meta.dirname, '../../web/dist');
const MAX_BODY = 1_000_000;
const SESSION_DAYS = 14;

// ---------- tiny router ----------
const routes: { method: string; parts: string[]; auth: 'none' | 'user' | 'admin'; h: Handler }[] = [];
const route = (method: string, path: string, auth: 'none' | 'user' | 'admin', h: Handler) => routes.push({ method, parts: path.split('/').filter(Boolean), auth, h });

function match(method: string, path: string) {
  const segs = path.split('/').filter(Boolean);
  for (const r of routes) {
    if (r.method !== method || r.parts.length !== segs.length) continue;
    const params: Record<string, string> = {};
    if (r.parts.every((p, i) => (p.startsWith(':') ? ((params[p.slice(1)] = decodeURIComponent(segs[i])), true) : p === segs[i]))) return { r, params };
  }
  return null;
}

// ---------- rate limiting (token bucket in the database, so every web process shares it) ----------
function allow(db: DB, key: string, perMinute: number): boolean {
  const t = Date.now();
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = db.prepare('SELECT tokens, at FROM rate_limits WHERE key = ?').get(key) as any;
    let tokens = r ? Math.min(perMinute, r.tokens + ((t - r.at) / 60000) * perMinute) : perMinute;
    const ok = tokens >= 1;
    if (ok) tokens -= 1;
    db.prepare('INSERT INTO rate_limits (key, tokens, at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET tokens = excluded.tokens, at = excluded.at').run(key, tokens, t);
    db.exec('COMMIT');
    return ok;
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}

/** The real client IP. Proxy headers are trusted only when this server sits behind that proxy (KARYA_TRUST_PROXY). */
export function clientIp(req: IncomingMessage, mode = process.env.KARYA_TRUST_PROXY): string {
  if (mode === 'cloudflare' && req.headers['cf-connecting-ip']) return String(req.headers['cf-connecting-ip']);
  if (mode === 'proxy' && req.headers['x-forwarded-for']) return String(req.headers['x-forwarded-for']).split(',')[0].trim();
  return req.socket.remoteAddress ?? '';
}

// ---------- auth helpers ----------
const cookie = (req: IncomingMessage, name: string) => req.headers.cookie?.split(';').map((s) => s.trim().split('=')).find(([k]) => k === name)?.[1];

function sessionUser(db: DB, req: IncomingMessage) {
  const t = cookie(req, 'karya_session');
  if (!t) return null;
  const s = db.prepare('SELECT * FROM sessions WHERE token_hash = ? AND expires_at > ?').get(sha256(t), Date.now()) as any;
  if (!s) return null;
  const user = db.prepare('SELECT u.id, u.email, u.name, u.is_admin, m.role FROM users u JOIN members m ON m.user_id = u.id AND m.workspace_id = ? WHERE u.id = ?').get(s.workspace_id, s.user_id) as any;
  return user ? { user, ws: s.workspace_id as string } : null;
}

function newSession(c: Ctx, userId: string, ws: string) {
  const t = token();
  c.db.prepare('INSERT INTO sessions (token_hash, user_id, workspace_id, expires_at) VALUES (?, ?, ?, ?)').run(sha256(t), userId, ws, Date.now() + SESSION_DAYS * 86400000);
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  // karya_signed_in is a harmless flag (no secret) so the static website can show "Open app" instead of "Sign in".
  // KARYA_COOKIE_DOMAIN (e.g. .karya.in) shares it between the website and an app.* subdomain.
  c.res.setHeader('set-cookie', [`karya_session=${t}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}${secure}`, `karya_signed_in=1; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}${secure}${cookieDomain()}`]);
}
const cookieDomain = () => { const d = process.env.KARYA_COOKIE_DOMAIN ?? ''; return /^\.?[a-z0-9.-]+$/i.test(d) ? `; Domain=${d}` : ''; };

export function apiKeyWorkspace(db: DB, req: IncomingMessage): string | null {
  const h = req.headers.authorization ?? '';
  if (!h.startsWith('Bearer kar_')) return null;
  const r = db.prepare('SELECT workspace_id FROM api_keys WHERE key_hash = ?').get(sha256(h.slice(7))) as any;
  return r?.workspace_id ?? null;
}

const str = (v: unknown, name: string, max = 5000): string => {
  if (typeof v !== 'string' || !v.trim()) throw new HttpError(400, `${name} is required`);
  if (v.length > max) throw new HttpError(400, `${name} is too long`);
  return v.trim();
};

// ---------- public catalogue (marketing site) ----------
route('GET', '/api/public/catalog', 'none', () => ({
  plans: PLANS.filter((p) => p.id !== 'trial'),
  categories: CATEGORIES.map((cat) => ({ name: cat, automations: TEMPLATES.filter((t) => t.category === cat).map((t) => ({ num: t.num, name: t.name, outcome: t.outcome })) })),
  apps: PROVIDERS.map((p) => p.name),
}));

// ---------- auth & onboarding ----------
const INVITE_DAYS = 7;
const openInvite = (db: DB, tok: string) => db.prepare('SELECT i.*, w.name AS workspace_name FROM invites i JOIN workspaces w ON w.id = i.workspace_id WHERE i.token_hash = ? AND i.accepted_at IS NULL AND i.created_at > ?').get(sha256(tok), Date.now() - INVITE_DAYS * 86400000) as any;

// Lets the app link back to the website (and its help/contact details) when they run on different hostnames.
route('GET', '/api/public/config', 'none', () => ({
  site: appBase() ? (process.env.KARYA_PUBLIC_URL ?? '').replace(/\/$/, '') : '',
  contactEmail: process.env.SITE_CONTACT_EMAIL ?? '',
}));

// What the visitor picked on the website (signup + onboarding copy). Public, no account data.
route('GET', '/api/public/intent', 'none', (c) => {
  const job = JOBS.find((j) => j.slug === c.query.get('job')) ?? jobOf(String(c.query.get('automation') ?? ''));
  const t = templateById(String(c.query.get('automation') ?? '')) ?? (job ? templateById(job.sample) : undefined);
  const name = (id: string) => (PROVIDERS.find((p) => p.id === id)?.name ?? id).replace(/ \(.*\)$/, '');
  return {
    automation: t ? { id: t.id, name: t.name, noun: sampleNoun(t.id), liveApps: t.providers.filter((p) => LIVE_PROVIDERS.has(p)).map(name), apps: t.providers.map(name) } : null,
    job: job ? { slug: job.slug, label: job.label } : null,
    picked: !!templateById(String(c.query.get('automation') ?? '')),
  };
});

route('GET', '/api/public/invite/:token', 'none', (c) => {
  const inv = openInvite(c.db, c.params.token);
  if (!inv) throw new HttpError(404, 'this invite link has expired or was already used; ask for a new one');
  return { workspace: inv.workspace_name, email: inv.email ?? '' };
});

route('POST', '/api/auth/signup', 'none', (c) => {
  const email = str(c.body.email, 'email', 200).toLowerCase(), name = str(c.body.name, 'name', 100), pw = str(c.body.password, 'password', 200);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, 'enter a valid email');
  if (pw.length < 8) throw new HttpError(400, 'password must be at least 8 characters');
  if (c.db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) throw new HttpError(409, 'an account with this email already exists');
  // Joining a teammate's workspace from an invite link: no new workspace.
  if (typeof c.body.invite === 'string' && c.body.invite) {
    const inv = openInvite(c.db, c.body.invite);
    if (!inv) throw new HttpError(400, 'this invite link has expired or was already used; ask for a new one');
    if (inv.email && inv.email !== email) throw new HttpError(400, `this invite is for ${inv.email}`);
    const uid = id('usr');
    c.db.prepare('INSERT INTO users (id, email, name, pw_hash, is_admin, created_at) VALUES (?, ?, ?, ?, 0, ?)').run(uid, email, name, hashPassword(pw), now());
    c.db.prepare('INSERT INTO members (user_id, workspace_id, role) VALUES (?, ?, ?)').run(uid, inv.workspace_id, inv.role);
    c.db.prepare('UPDATE invites SET accepted_at = ? WHERE id = ?').run(Date.now(), inv.id);
    audit(c.db, inv.workspace_id, uid, 'team.joined', { email, role: inv.role });
    newSession(c, uid, inv.workspace_id);
    return { ok: true, joined: inv.workspace_name };
  }
  const business = str(c.body.business, 'business name', 120);
  const uid = id('usr'), ws = id('ws');
  const isFirst = !c.db.prepare('SELECT 1 FROM users LIMIT 1').get();
  c.db.prepare('INSERT INTO users (id, email, name, pw_hash, is_admin, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(uid, email, name, hashPassword(pw), isFirst || email === process.env.KARYA_ADMIN_EMAIL ? 1 : 0, now());
  c.db.prepare('INSERT INTO workspaces (id, name, industry, settings, created_at) VALUES (?, ?, ?, ?, ?)').run(ws, business, String(c.body.industry ?? 'other'), JSON.stringify({ maxDiscount: 10, goal: c.body.goal ?? '', whatsapp: String(c.body.whatsapp ?? '').replace(/\D/g, '').slice(0, 15),
      intent: { automation: String(c.body.intent?.automation ?? '').replace(/[^\w-]/g, '').slice(0, 60), job: String(c.body.intent?.job ?? '').replace(/[^\w-]/g, '').slice(0, 30), industry: String(c.body.intent?.industry ?? '').replace(/[^\w-]/g, '').slice(0, 30), src: String(c.body.intent?.src ?? '').replace(/[^\w-]/g, '').slice(0, 20) } }), now());
  c.db.prepare('INSERT INTO members (user_id, workspace_id, role) VALUES (?, ?, ?)').run(uid, ws, 'owner');
  ledgerAdd(c.db, ws, planById('trial').credits, 'Trial credits');
  saveBrand(c.db, ws, DEFAULT_BRAND(business), 'Created');
  audit(c.db, ws, uid, 'workspace.created', { business });
  newSession(c, uid, ws);
  return { ok: true };
});

route('POST', '/api/auth/login', 'none', (c) => {
  const email = str(c.body.email, 'email', 200).toLowerCase(), pw = str(c.body.password, 'password', 200);
  const u = c.db.prepare('SELECT * FROM users WHERE email = ?').get(email) as any;
  if (!u || !checkPassword(pw, u.pw_hash)) throw new HttpError(401, 'email or password is wrong');
  const m = c.db.prepare('SELECT workspace_id FROM members WHERE user_id = ? LIMIT 1').get(u.id) as any;
  if (!m) throw new HttpError(403, 'your account is no longer part of a workspace; ask the owner to invite you again');
  newSession(c, u.id, m.workspace_id);
  return { ok: true };
});

route('POST', '/api/auth/logout', 'user', (c) => {
  const t = cookie(c.req, 'karya_session');
  if (t) c.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(t));
  c.res.setHeader('set-cookie', ['karya_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0', `karya_signed_in=; SameSite=Lax; Path=/; Max-Age=0${cookieDomain()}`]);
  return { ok: true };
});

route('GET', '/api/me', 'user', (c) => {
  const w = c.db.prepare('SELECT * FROM workspaces WHERE id = ?').get(c.ws!) as any;
  const plan = planById(w.plan);
  return {
    user: c.user, workspace: { id: w.id, name: w.name, industry: w.industry, plan: plan.id, planName: plan.name, settings: JSON.parse(w.settings), paused: !!w.paused },
    credits: balance(c.db, c.ws!), runsThisMonth: runsThisMonth(c.db, c.ws!), limits: plan,
    onboarded: c.user.role !== 'owner' || !!c.db.prepare('SELECT 1 FROM automations WHERE workspace_id = ? LIMIT 1').get(c.ws!),
    byok: keysFor(c.db, c.ws!).byok,
  };
});

route('PATCH', '/api/workspace', 'user', (c) => {
  const w = c.db.prepare('SELECT settings FROM workspaces WHERE id = ?').get(c.ws!) as any;
  const s = { ...JSON.parse(w.settings) };
  if (c.body.maxDiscount !== undefined) s.maxDiscount = Math.max(0, Math.min(100, Number(c.body.maxDiscount)));
  if (Array.isArray(c.body.allowedDomains)) s.allowedDomains = c.body.allowedDomains.map(String).slice(0, 50);
  if (typeof c.body.language === 'string') s.language = c.body.language;
  c.db.prepare('UPDATE workspaces SET settings = ? WHERE id = ?').run(JSON.stringify(s), c.ws!);
  audit(c.db, c.ws!, c.user.id, 'workspace.settings', s);
  return { settings: s };
});

// Brand Scan: website (Firecrawl if a key is saved) or pasted text -> Brand Card + knowledge.
route('POST', '/api/brand/scan', 'user', async (c) => {
  const w = c.db.prepare('SELECT name FROM workspaces WHERE id = ?').get(c.ws!) as any;
  let text = typeof c.body.text === 'string' ? c.body.text.slice(0, 50000) : '';
  let fetched = false, note = '';
  if (!text && c.body.url) {
    const url = str(c.body.url, 'url', 500);
    if (!/^https:\/\//.test(url)) throw new HttpError(400, 'use a full https:// address');
    try {
      const fc = c.db.prepare("SELECT secret_enc FROM connections WHERE workspace_id = ? AND provider = 'firecrawl' AND secret_enc IS NOT NULL").get(c.ws!) as any;
      text = await fetchPage(url, fc ? (await import('./crypto.ts')).open(c.ws!, fc.secret_enc) : undefined);
      fetched = true;
    } catch (e: any) { note = `We couldn't read that website (${e.message}). Paste a few lines about your business instead.`; }
  }
  if (!text) return { ok: false, note: note || 'Add your website or a short description.' };
  const brand = brandFromText(w.name, text);
  saveBrand(c.db, c.ws!, brand, 'Brand Scan');
  const docId = id('doc');
  c.db.prepare('INSERT INTO knowledge_docs (id, workspace_id, title, source, chars, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(docId, c.ws!, fetched ? String(c.body.url) : 'About the business', fetched ? 'website' : 'pasted', text.length, now());
  for (const ch of chunk(docId, text)) c.db.prepare('INSERT INTO chunks (id, workspace_id, doc_id, text) VALUES (?, ?, ?, ?)').run(ch.id, c.ws!, docId, ch.text);
  // Show the "aha": a sample reply in their voice, from their own facts.
  const sample = await runAiStep({ id: 'demo', kind: 'ai_step', task: 'draft', output: ['reply', 'confidence'], checks: ['brand'] },
    { brand, knowledge: chunk(docId, text).slice(0, 3).map((k) => ({ id: k.id, text: k.text })), memory: '', input: String(c.body.sampleQuestion ?? 'Hi, what are your prices and timings?'), keys: keysFor(c.db, c.ws!).keys });
  return { ok: true, brand, sampleReply: sample.output.reply ?? '' };
});

// ---------- brand brain ----------
route('GET', '/api/brand', 'user', (c) => ({
  brand: getBrand(c.db, c.ws!),
  version: (c.db.prepare('SELECT version FROM brand WHERE workspace_id = ?').get(c.ws!) as any)?.version ?? 1,
  candidates: c.db.prepare("SELECT id, kind, value, rule, signals, status FROM brand_candidates WHERE workspace_id = ? ORDER BY status, signals DESC").all(c.ws!),
  history: c.db.prepare('SELECT version, note, created_at FROM brand_history WHERE workspace_id = ? ORDER BY version DESC LIMIT 30').all(c.ws!),
}));

route('PUT', '/api/brand', 'user', (c) => {
  const cur = getBrand(c.db, c.ws!);
  const b = c.body;
  const list = (v: unknown, prev: string[]) => (Array.isArray(v) ? v.map(String).map((s) => s.trim()).filter(Boolean).slice(0, 50) : prev);
  const next = {
    ...cur,
    voice: typeof b.voice === 'string' ? b.voice.slice(0, 300) : cur.voice,
    language: ['english', 'hindi', 'hinglish'].includes(b.language) ? b.language : cur.language,
    signoff: typeof b.signoff === 'string' ? b.signoff.slice(0, 80) : cur.signoff,
    banned: list(b.banned, cur.banned), rules: list(b.rules, cur.rules), facts: list(b.facts, cur.facts),
  };
  const version = saveBrand(c.db, c.ws!, next, 'Edited by you');
  audit(c.db, c.ws!, c.user.id, 'brand.edited', { version });
  return { brand: next, version };
});

route('POST', '/api/brand/revert/:version', 'user', (c) => {
  const h = c.db.prepare('SELECT profile FROM brand_history WHERE workspace_id = ? AND version = ?').get(c.ws!, Number(c.params.version)) as any;
  if (!h) throw new HttpError(404, 'version not found');
  const version = saveBrand(c.db, c.ws!, JSON.parse(h.profile), `Reverted to version ${c.params.version}`);
  return { version };
});

route('DELETE', '/api/brand/candidates/:id', 'user', (c) => {
  c.db.prepare("UPDATE brand_candidates SET status = 'dismissed' WHERE id = ? AND workspace_id = ?").run(c.params.id, c.ws!);
  return { ok: true };
});

// ---------- templates & automations ----------
// The catalogue, grouped by the same 8 jobs as the website. ?q= ranks by owner words (ledger, khata, udhaar…).
route('GET', '/api/templates', 'user', (c) => {
  const q = String(c.query.get('q') ?? '').slice(0, 80);
  const list = q ? searchTemplates(q) : TEMPLATES;
  return {
    categories: CATEGORIES,
    jobs: JOBS.map((j) => ({ slug: j.slug, label: j.label, sub: j.sub, ids: j.ids, sample: j.sample, noun: j.noun })),
    behindTheScenes: BEHIND_THE_SCENES,
    live: [...LIVE_PROVIDERS],
    templates: list.map(({ graph, ...t }) => ({ ...t, steps: graph.nodes.length, job: jobOf(t.id)?.slug ?? 'behind', noun: sampleNoun(t.id),
      apps: t.providers.map((id) => ({ id, name: (PROVIDERS.find((p) => p.id === id)?.name ?? id).replace(/ \(.*\)$/, ''), live: LIVE_PROVIDERS.has(id) })) })),
  };
});

route('GET', '/api/templates/:id', 'user', (c) => {
  const t = templateById(c.params.id);
  if (!t) throw new HttpError(404, 'template not found');
  return t;
});

const automationView = (db: DB, a: any) => {
  const t = templateById(a.template_id)!;
  const stats = db.prepare("SELECT COUNT(*) AS runs, SUM(status = 'done') AS done, SUM(status = 'failed') AS failed FROM runs WHERE automation_id = ? AND workspace_id = ? AND test = 0").get(a.id, a.workspace_id) as any;
  const eligibleL2 = a.approvals >= 20 && a.edits / Math.max(1, a.approvals) < 0.1;
  return { id: a.id, templateId: a.template_id, name: a.name, category: t.category, outcome: t.outcome, status: a.status, autonomy: a.autonomy, approvals: a.approvals, edits: a.edits, rejections: a.rejections, providers: t.providers, runs: stats.runs, done: stats.done ?? 0, failed: stats.failed ?? 0, eligibleL2, webhook: `/hooks/${a.id}`, createdAt: a.created_at };
};

route('GET', '/api/automations', 'user', (c) => (c.db.prepare('SELECT * FROM automations WHERE workspace_id = ? ORDER BY created_at DESC').all(c.ws!) as any[]).map((a) => automationView(c.db, a)));

route('POST', '/api/automations', 'user', (c) => {
  const t = templateById(str(c.body.templateId, 'templateId', 80));
  if (!t) throw new HttpError(404, 'template not found');
  const w = c.db.prepare('SELECT plan FROM workspaces WHERE id = ?').get(c.ws!) as any;
  const count = Number((c.db.prepare("SELECT COUNT(*) AS n FROM automations WHERE workspace_id = ? AND status = 'active'").get(c.ws!) as any).n);
  if (count >= planById(w.plan).automations) throw new HttpError(402, `your ${planById(w.plan).name} plan allows ${planById(w.plan).automations} active automations; upgrade to add more`);
  const aid = id('aut');
  c.db.prepare('INSERT INTO automations (id, workspace_id, template_id, name, autonomy, settings, webhook_secret, created_at) VALUES (?, ?, ?, ?, 1, ?, ?, ?)')
    .run(aid, c.ws!, t.id, t.name, JSON.stringify(c.body.settings ?? {}), token(), now());
  audit(c.db, c.ws!, c.user.id, 'automation.installed', { template: t.id });
  return automationView(c.db, c.db.prepare('SELECT * FROM automations WHERE id = ?').get(aid));
});

route('GET', '/api/automations/:id', 'user', (c) => {
  const a = c.db.prepare('SELECT * FROM automations WHERE id = ? AND workspace_id = ?').get(c.params.id, c.ws!) as any;
  if (!a) throw new HttpError(404, 'automation not found');
  const t = templateById(a.template_id)!;
  const voice = t.pattern === 'voice' ? { fieldMap: fieldMapFor(a), presets: Object.entries(PRESETS).map(([id, p]) => ({ id, label: p.label, map: p.map })), languages: LANGUAGES,
    speechProvider: c.db.prepare("SELECT 1 FROM connections WHERE workspace_id = ? AND provider = 'sarvam' AND secret_enc IS NOT NULL").get(c.ws!) ? 'sarvam (your key)' : process.env.SARVAM_API_KEY ? 'sarvam (platform)' : 'demo' } : {};
  return { ...automationView(c.db, a), ...voice, webhookSecret: a.webhook_secret, sample: t.sample, graph: t.graph, pattern: t.pattern,
    recentRuns: c.db.prepare('SELECT id, status, cost_usd, credits, test, created_at FROM runs WHERE automation_id = ? AND workspace_id = ? ORDER BY created_at DESC LIMIT 20').all(a.id, c.ws!) };
});

route('PATCH', '/api/automations/:id', 'user', (c) => {
  const a = c.db.prepare('SELECT * FROM automations WHERE id = ? AND workspace_id = ?').get(c.params.id, c.ws!) as any;
  if (!a) throw new HttpError(404, 'automation not found');
  if (c.body.status && ['active', 'paused'].includes(c.body.status)) c.db.prepare('UPDATE automations SET status = ? WHERE id = ?').run(c.body.status, a.id);
  if (c.body.autonomy !== undefined) {
    const lvl = Number(c.body.autonomy);
    if (![0, 1, 2, 3].includes(lvl)) throw new HttpError(400, 'autonomy must be 0-3');
    const view = automationView(c.db, a);
    if (lvl >= 2 && !view.eligibleL2 && !c.body.override) throw new HttpError(409, `auto-send unlocks after 20 approved runs with under 10% edits (now ${a.approvals} approved). Turn it on anyway with override.`);
    c.db.prepare('UPDATE automations SET autonomy = ? WHERE id = ?').run(lvl, a.id);
  }
  if (c.body.fieldMap !== undefined) {
    let fm;
    try { fm = validateFieldMap(c.body.fieldMap); } catch (e: any) { throw new HttpError(400, e.message); }
    const settings = { ...JSON.parse(a.settings || '{}'), fieldMap: fm };
    c.db.prepare('UPDATE automations SET settings = ? WHERE id = ?').run(JSON.stringify(settings), a.id);
  }
  audit(c.db, c.ws!, c.user.id, 'automation.updated', { ...c.body, fieldMap: c.body.fieldMap ? '(updated)' : undefined });
  return automationView(c.db, c.db.prepare('SELECT * FROM automations WHERE id = ?').get(a.id));
});

route('DELETE', '/api/automations/:id', 'user', (c) => {
  const r = c.db.prepare("UPDATE automations SET status = 'paused' WHERE id = ? AND workspace_id = ?").run(c.params.id, c.ws!);
  if (!r.changes) throw new HttpError(404, 'automation not found');
  return { ok: true };
});

route('POST', '/api/automations/:id/run', 'user', (c) => {
  const input = typeof c.body.input === 'object' && c.body.input ? c.body.input : {};
  const runId = startRun(c.db, c.ws!, c.params.id, input, { test: !!c.body.test });
  return { runId };
});

// ---------- runs / activity ----------
route('GET', '/api/runs', 'user', (c) => (c.db.prepare('SELECT r.id, r.status, r.cost_usd, r.credits, r.test, r.created_at, r.updated_at, a.name AS automation FROM runs r JOIN automations a ON a.id = r.automation_id WHERE r.workspace_id = ? ORDER BY r.created_at DESC LIMIT 100').all(c.ws!)));

route('GET', '/api/runs/:id', 'user', (c) => {
  const r = c.db.prepare('SELECT r.*, a.name AS automation FROM runs r JOIN automations a ON a.id = r.automation_id WHERE r.id = ? AND r.workspace_id = ?').get(c.params.id, c.ws!) as any;
  if (!r) throw new HttpError(404, 'run not found');
  const state = JSON.parse(r.state);
  return { id: r.id, automation: r.automation, status: r.status, costUsd: r.cost_usd, credits: r.credits, createdAt: r.created_at, steps: state.steps, input: state.input, tainted: state.tainted,
    outbox: c.db.prepare('SELECT channel, to_addr, body, created_at FROM outbox WHERE run_id = ? AND workspace_id = ?').all(r.id, c.ws!) };
});

route('POST', '/api/runs/:id/replay', 'user', (c) => {
  const r = c.db.prepare("SELECT * FROM runs WHERE id = ? AND workspace_id = ? AND status = 'failed'").get(c.params.id, c.ws!) as any;
  if (!r) throw new HttpError(404, 'only failed runs can be replayed');
  const state = JSON.parse(r.state);
  const failed = [...state.steps].reverse().find((s: any) => s.status === 'error');
  state.cursor = failed?.node ?? state.cursor;
  c.db.prepare("UPDATE runs SET status = 'queued', state = ?, updated_at = ? WHERE id = ?").run(JSON.stringify(state), now(), r.id);
  kick(c.db);
  return { ok: true };
});

route('GET', '/api/outbox', 'user', (c) => c.db.prepare('SELECT channel, to_addr, body, created_at FROM outbox WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 50').all(c.ws!));

// ---------- approvals ----------
route('GET', '/api/approvals', 'user', (c) => (c.db.prepare(`SELECT id, run_id, automation_id, node_id, draft, reason, risk, context, status, created_at FROM approvals WHERE workspace_id = ? AND status = ? ORDER BY CASE risk WHEN 'high' THEN 0 WHEN 'check' THEN 1 ELSE 2 END, created_at`).all(c.ws!, String(c.query.get('status') ?? 'pending')) as any[]).map((a) => ({ ...a, context: JSON.parse(a.context) })));

route('POST', '/api/approvals/:id/approve', 'user', (c) => decideApproval(c.db, c.ws!, c.params.id, { approve: true, text: typeof c.body.text === 'string' ? c.body.text.slice(0, 20000) : undefined, remember: !!c.body.remember, fields: c.body.fields && typeof c.body.fields === 'object' ? c.body.fields : undefined }, c.user.id));

// ---------- voice notes ----------
route('GET', '/api/audio/:id', 'user', async (c) => {
  const f = await readAudio(c.db, c.ws!, c.params.id);
  if (!f) throw new HttpError(404, 'audio not found');
  c.res.writeHead(200, { ...SECURITY_HEADERS, 'content-type': f.mime === 'application/octet-stream' ? 'audio/ogg' : f.mime, 'content-length': f.data.length, 'cache-control': 'private, max-age=3600' });
  c.res.end(f.data);
  return RAW;
});
route('POST', '/api/approvals/:id/reject', 'user', (c) => decideApproval(c.db, c.ws!, c.params.id, { approve: false, reason: typeof c.body.reason === 'string' ? c.body.reason.slice(0, 500) : undefined }, c.user.id));
route('POST', '/api/approvals/batch-approve', 'user', (c) => {
  const ids: string[] = Array.isArray(c.body.ids) ? c.body.ids.slice(0, 100) : [];
  for (const i of ids) decideApproval(c.db, c.ws!, i, { approve: true }, c.user.id);
  return { approved: ids.length };
});

// ---------- connections & BYOK ----------
route('GET', '/api/connections', 'user', (c) => {
  const rows = new Map((c.db.prepare('SELECT provider, status, demo, label, created_at, last_used_at FROM connections WHERE workspace_id = ?').all(c.ws!) as any[]).map((r) => [r.provider, r]));
  const used = new Map<string, string[]>();
  for (const a of c.db.prepare('SELECT template_id, name FROM automations WHERE workspace_id = ?').all(c.ws!) as any[]) for (const p of templateById(a.template_id)?.providers ?? []) used.set(p, [...(used.get(p) ?? []), a.name]);
  return PROVIDERS.map((p) => ({ ...p, connection: rows.get(p.id) ?? null, usedBy: used.get(p.id) ?? [], oauthReady: CRM_PROVIDERS.has(p.id) && !!oauthApp(p.id as CrmProvider), live: LIVE_PROVIDERS.has(p.id) }));
});

// ---------- real OAuth for Zoho CRM and HubSpot ----------
const CRM_PROVIDERS = new Set(['zoho_crm', 'zoho_bigin', 'hubspot']);
const redirect = (c: Ctx, to: string) => { c.res.writeHead(302, { ...SECURITY_HEADERS, location: to, 'cache-control': 'no-store' }); c.res.end(); return RAW; };

route('GET', '/api/oauth/:provider/start', 'user', (c) => {
  const p = c.params.provider as CrmProvider;
  if (!CRM_PROVIDERS.has(p)) throw new HttpError(404, 'unknown app');
  const app = oauthApp(p);
  if (!app) throw new HttpError(400, `${p === 'hubspot' ? 'HubSpot' : 'Zoho'} sign-in isn't set up on this Karya server yet (the admin adds the app's client ID and secret)`);
  const state = token();
  c.db.prepare('DELETE FROM oauth_states WHERE created_at < ?').run(Date.now() - 600_000);
  c.db.prepare('INSERT INTO oauth_states (state, workspace_id, user_id, provider, created_at) VALUES (?, ?, ?, ?, ?)').run(state, c.ws!, c.user.id, p, Date.now());
  return redirect(c, authorizeUrl(p, app, state));
});

route('GET', '/api/oauth/:provider/callback', 'none', async (c) => {
  const p = c.params.provider as CrmProvider;
  const state = String(c.query.get('state') ?? '');
  const row = c.db.prepare('SELECT * FROM oauth_states WHERE state = ? AND provider = ?').get(state, p) as any;
  if (row) c.db.prepare('DELETE FROM oauth_states WHERE state = ?').run(state);  // single use
  if (!row || row.created_at < Date.now() - 600_000) return redirect(c, '/app/connections?error=' + encodeURIComponent('That sign-in link expired. Please try Connect again.'));
  if (c.query.get('error')) return redirect(c, '/app/connections?error=' + encodeURIComponent('You cancelled the sign-in, so nothing was connected.'));
  const app = oauthApp(p);
  if (!app) throw new HttpError(400, 'sign-in is not set up');
  try {
    const t = await exchangeCode(p, app, String(c.query.get('code') ?? ''), c.query.get('accounts-server') ?? undefined);
    c.db.prepare('INSERT INTO connections (id, workspace_id, provider, status, label, secret_enc, demo, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?) ON CONFLICT(workspace_id, provider) DO UPDATE SET status = excluded.status, label = excluded.label, secret_enc = excluded.secret_enc, demo = 0')
      .run(id('con'), row.workspace_id, p, 'connected', t.account ?? p, seal(row.workspace_id, JSON.stringify(t)), now());
    audit(c.db, row.workspace_id, row.user_id, 'connection.oauth', { provider: p });
    return redirect(c, `/app/connections?connected=${p}`);
  } catch (e: any) {
    return redirect(c, '/app/connections?error=' + encodeURIComponent(`Couldn't finish connecting: ${e.message}`));
  }
});

// Read the CRM's own fields so the business can map Karya's fields to them (demo layout until really connected).
route('GET', '/api/automations/:id/crm-fields', 'user', async (c) => {
  const a = c.db.prepare('SELECT * FROM automations WHERE id = ? AND workspace_id = ?').get(c.params.id, c.ws!) as any;
  if (!a) throw new HttpError(404, 'automation not found');
  const fm = fieldMapFor(a);
  // The screen may show a CRM or record type that isn't saved yet; read that one.
  const asked = String(c.query.get('provider') ?? ''), askedObj = String(c.query.get('object') ?? '');
  const provider = (CRM_PROVIDERS.has(asked) ? asked : fm.destination.type === 'crm' ? fm.destination.provider : '') as CrmProvider;
  if (!CRM_PROVIDERS.has(provider)) throw new HttpError(400, 'pick Zoho CRM, Zoho Bigin or HubSpot as the destination first');
  if (['lead', 'contact', 'deal', 'ticket', 'order', 'appointment'].includes(askedObj)) fm.object = askedObj as typeof fm.object;
  const client = crmClientFor(c.db, c.ws!, provider);
  let fields, source: 'live' | 'demo';
  if (client) { try { fields = await listFields(client, fm.object); source = 'live'; } catch (e: any) { throw new HttpError(502, e.message); } }
  else { fields = provider === 'zoho_bigin' ? DEMO_BIGIN_CONTACT_FIELDS : DEMO_ZOHO_LEAD_FIELDS; source = 'demo'; }
  return { provider, source, fields, suggested: suggestMapping(fm.fields, fields) };
});

route('POST', '/api/connections/:provider', 'user', (c) => {
  const p = PROVIDERS.find((x) => x.id === c.params.provider);
  if (!p) throw new HttpError(404, 'unknown app');
  if (CRM_PROVIDERS.has(p.id) && oauthApp(p.id as CrmProvider)) throw new HttpError(400, `use "Sign in with ${p.name}" to connect a real account`);
  let secret: string | null = null, demo = 1, label = 'Demo connection';
  if (p.auth === 'api_key' && c.body.key) {
    secret = str(c.body.key, 'key', 2000);
    if (secret.length < 8) throw new HttpError(400, 'that key looks too short; check you copied all of it');
    demo = 0; label = `Key ending ${secret.slice(-4)}`;
  }
  // OAuth apps: in production this redirects to the provider's consent screen through Nango.
  if (p.auth === 'oauth') label = c.body.account ? String(c.body.account).slice(0, 120) : 'Demo account';
  c.db.prepare('INSERT INTO connections (id, workspace_id, provider, status, label, secret_enc, demo, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(workspace_id, provider) DO UPDATE SET status = excluded.status, label = excluded.label, secret_enc = excluded.secret_enc, demo = excluded.demo')
    .run(id('con'), c.ws!, p.id, 'connected', label, secret ? seal(c.ws!, secret) : null, demo, now());
  audit(c.db, c.ws!, c.user.id, 'connection.added', { provider: p.id, demo: !!demo });
  return { ok: true, demo: !!demo, label };
});

route('DELETE', '/api/connections/:provider', 'user', (c) => {
  c.db.prepare('DELETE FROM connections WHERE workspace_id = ? AND provider = ?').run(c.ws!, c.params.provider);
  audit(c.db, c.ws!, c.user.id, 'connection.removed', { provider: c.params.provider });
  return { ok: true };
});

route('GET', '/api/byok', 'user', (c) => c.db.prepare('SELECT provider, last4, created_at FROM byok_keys WHERE workspace_id = ?').all(c.ws!));
route('POST', '/api/byok', 'user', (c) => {
  const provider = str(c.body.provider, 'provider', 20);
  if (!['anthropic', 'openai'].includes(provider)) throw new HttpError(400, 'provider must be anthropic or openai');
  const key = str(c.body.key, 'key', 500);
  const looksRight = provider === 'anthropic' ? key.startsWith('sk-ant-') : key.startsWith('sk-');
  if (!looksRight) throw new HttpError(400, `that doesn't look like a${provider === 'openai' ? 'n OpenAI' : 'n Anthropic'} key`);
  c.db.prepare('INSERT INTO byok_keys (id, workspace_id, provider, key_enc, last4, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(workspace_id, provider) DO UPDATE SET key_enc = excluded.key_enc, last4 = excluded.last4')
    .run(id('bk'), c.ws!, provider, seal(c.ws!, key), key.slice(-4), now());
  audit(c.db, c.ws!, c.user.id, 'byok.saved', { provider });
  return { ok: true, last4: key.slice(-4) };
});
route('DELETE', '/api/byok/:provider', 'user', (c) => { c.db.prepare('DELETE FROM byok_keys WHERE workspace_id = ? AND provider = ?').run(c.ws!, c.params.provider); return { ok: true }; });

// ---------- knowledge & ask ----------
route('GET', '/api/knowledge', 'user', (c) => c.db.prepare('SELECT d.id, d.title, d.source, d.chars, d.created_at, COUNT(k.id) AS chunks FROM knowledge_docs d LEFT JOIN chunks k ON k.doc_id = d.id WHERE d.workspace_id = ? GROUP BY d.id ORDER BY d.created_at DESC').all(c.ws!));
route('POST', '/api/knowledge', 'user', (c) => {
  const title = str(c.body.title, 'title', 200), text = str(c.body.text, 'text', 200000);
  const docId = id('doc');
  c.db.prepare('INSERT INTO knowledge_docs (id, workspace_id, title, source, chars, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(docId, c.ws!, title, 'upload', text.length, now());
  const chunks = chunk(docId, text);
  for (const ch of chunks) c.db.prepare('INSERT INTO chunks (id, workspace_id, doc_id, text) VALUES (?, ?, ?, ?)').run(ch.id, c.ws!, docId, ch.text);
  return { id: docId, chunks: chunks.length };
});
route('DELETE', '/api/knowledge/:id', 'user', (c) => { c.db.prepare('DELETE FROM knowledge_docs WHERE id = ? AND workspace_id = ?').run(c.params.id, c.ws!); return { ok: true }; });
route('GET', '/api/knowledge/search', 'user', (c) => search(c.db.prepare('SELECT id, doc_id AS docId, text FROM chunks WHERE workspace_id = ?').all(c.ws!) as any[], String(c.query.get('q') ?? ''), 5));

route('POST', '/api/ask', 'user', async (c) => {
  const q = str(c.body.question, 'question', 1000);
  const hits = search(c.db.prepare('SELECT id, doc_id AS docId, text FROM chunks WHERE workspace_id = ?').all(c.ws!) as any[], q, 5);
  const ins = insights(c.db, c.ws!);
  const facts = `Runs: ${ins.runs}, completed ${ins.completed}, waiting approvals ${ins.pending}, messages sent ${ins.messagesSent}, hours saved ${ins.hoursSaved}.`;
  const r = await runAiStep({ id: 'ask', kind: 'ai_step', task: 'summarise', output: ['summary'], instruction: 'Answer the owner\'s question from the knowledge and the numbers only.' },
    { brand: getBrand(c.db, c.ws!), knowledge: [{ id: 'stats', text: facts }, ...hits.map((h) => ({ id: h.id, text: h.text }))], memory: '', input: q, keys: keysFor(c.db, c.ws!).keys });
  const fromKnowledge = hits[0]?.text;
  return { answer: r.model.startsWith('demo') || !r.output.summary ? (fromKnowledge ? `From your documents: ${fromKnowledge.slice(0, 400)}` : `Here is where things stand: ${facts}`) : r.output.summary, sources: ['stats', ...hits.map((h) => h.id)] };
});

// ---------- insights, billing, api keys, audit ----------
route('GET', '/api/insights', 'user', (c) => insights(c.db, c.ws!));
route('GET', '/api/billing', 'user', (c) => {
  const w = c.db.prepare('SELECT plan FROM workspaces WHERE id = ?').get(c.ws!) as any;
  return { plan: planById(w.plan), plans: PLANS.filter((p) => p.id !== 'trial'), credits: balance(c.db, c.ws!), runsThisMonth: runsThisMonth(c.db, c.ws!), byok: keysFor(c.db, c.ws!).byok,
    ledger: c.db.prepare('SELECT delta, reason, created_at FROM ledger WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 50').all(c.ws!) };
});
const ownerOnly = (c: Ctx) => { if (c.user.role !== 'owner') throw new HttpError(403, 'only the workspace owner can do this'); };

// ---------- team ----------
route('GET', '/api/team', 'user', (c) => ({
  members: c.db.prepare('SELECT u.id, u.name, u.email, m.role FROM members m JOIN users u ON u.id = m.user_id WHERE m.workspace_id = ? ORDER BY m.role DESC, u.name').all(c.ws!),
  invites: c.db.prepare('SELECT id, email, role, created_at FROM invites WHERE workspace_id = ? AND accepted_at IS NULL AND created_at > ? ORDER BY created_at DESC').all(c.ws!, Date.now() - INVITE_DAYS * 86400000),
  seats: planById((c.db.prepare('SELECT plan FROM workspaces WHERE id = ?').get(c.ws!) as any).plan).users,
}));
route('POST', '/api/team/invites', 'user', (c) => {
  ownerOnly(c);
  const email = typeof c.body.email === 'string' && c.body.email.trim() ? c.body.email.trim().toLowerCase() : null;
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, 'enter a valid email');
  const role = c.body.role === 'owner' ? 'owner' : 'member';
  const seats = planById((c.db.prepare('SELECT plan FROM workspaces WHERE id = ?').get(c.ws!) as any).plan).users;
  const used = Number((c.db.prepare('SELECT COUNT(*) AS n FROM members WHERE workspace_id = ?').get(c.ws!) as any).n) + Number((c.db.prepare('SELECT COUNT(*) AS n FROM invites WHERE workspace_id = ? AND accepted_at IS NULL AND created_at > ?').get(c.ws!, Date.now() - INVITE_DAYS * 86400000) as any).n);
  if (used >= seats) throw new HttpError(402, `your plan includes ${seats} ${seats === 1 ? 'user' : 'users'}; upgrade to add more`);
  const tok = token();
  c.db.prepare('INSERT INTO invites (id, token_hash, workspace_id, email, role, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id('inv'), sha256(tok), c.ws!, email, role, c.user.id, Date.now());
  audit(c.db, c.ws!, c.user.id, 'team.invited', { email, role });
  return { link: `${(process.env.KARYA_APP_URL || process.env.KARYA_PUBLIC_URL || '').replace(/\/$/, '')}/signup?invite=${tok}`, expiresInDays: INVITE_DAYS };
});
route('DELETE', '/api/team/invites/:id', 'user', (c) => { ownerOnly(c); c.db.prepare('DELETE FROM invites WHERE id = ? AND workspace_id = ?').run(c.params.id, c.ws!); return { ok: true }; });
route('DELETE', '/api/team/members/:userId', 'user', (c) => {
  ownerOnly(c);
  if (c.params.userId === c.user.id) throw new HttpError(400, "you can't remove yourself");
  const r = c.db.prepare('DELETE FROM members WHERE user_id = ? AND workspace_id = ?').run(c.params.userId, c.ws!);
  if (!r.changes) throw new HttpError(404, 'not a member of this workspace');
  c.db.prepare('DELETE FROM sessions WHERE user_id = ? AND workspace_id = ?').run(c.params.userId, c.ws!);
  audit(c.db, c.ws!, c.user.id, 'team.removed', { userId: c.params.userId });
  return { ok: true };
});

route('POST', '/api/billing/plan', 'user', (c) => {
  ownerOnly(c);
  // Production: Razorpay/Stripe checkout first, webhook confirms, then this runs.
  const plan = planById(str(c.body.plan, 'plan', 20));
  if (plan.id === 'trial') throw new HttpError(400, 'pick a paid plan');
  c.db.prepare('UPDATE workspaces SET plan = ? WHERE id = ?').run(plan.id, c.ws!);
  ledgerAdd(c.db, c.ws!, plan.credits, `${plan.name} plan credits`);
  audit(c.db, c.ws!, c.user.id, 'billing.plan_changed', { plan: plan.id });
  return { plan };
});
route('POST', '/api/billing/topup', 'user', (c) => {
  ownerOnly(c);
  const packs = Math.max(1, Math.min(20, Number(c.body.packs ?? 1)));
  ledgerAdd(c.db, c.ws!, packs * 1000, `Top-up: ${packs} × 1,000 credits (Rs ${packs * 500})`);
  return { credits: balance(c.db, c.ws!) };
});

route('GET', '/api/apikeys', 'user', (c) => c.db.prepare('SELECT id, prefix, label, created_at FROM api_keys WHERE workspace_id = ?').all(c.ws!));
route('POST', '/api/apikeys', 'user', (c) => {
  const key = `kar_${token()}`;
  c.db.prepare('INSERT INTO api_keys (id, workspace_id, key_hash, prefix, label, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(id('key'), c.ws!, sha256(key), key.slice(0, 12), String(c.body.label ?? 'API key').slice(0, 80), now());
  audit(c.db, c.ws!, c.user.id, 'apikey.created', {});
  return { key, mcpUrl: `/mcp/${c.ws}`, agentCard: `/a2a/${c.ws}/agent-card.json` };
});
route('DELETE', '/api/apikeys/:id', 'user', (c) => { c.db.prepare('DELETE FROM api_keys WHERE id = ? AND workspace_id = ?').run(c.params.id, c.ws!); return { ok: true }; });
route('GET', '/api/audit', 'user', (c) => c.db.prepare('SELECT actor, action, detail, created_at FROM audit WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 100').all(c.ws!));

// ---------- admin console ----------
route('GET', '/api/admin/overview', 'admin', (c) => {
  const tenants = (c.db.prepare('SELECT * FROM workspaces ORDER BY created_at DESC').all() as any[]).map((w) => {
    const s = c.db.prepare('SELECT COUNT(*) AS runs, COALESCE(SUM(cost_usd),0) AS cost, COALESCE(SUM(credits),0) AS credits FROM runs WHERE workspace_id = ?').get(w.id) as any;
    const plan = planById(w.plan);
    const revenueUsd = plan.priceUsd;
    return { id: w.id, name: w.name, industry: w.industry, plan: plan.name, paused: !!w.paused, runs: s.runs, aiCostUsd: Math.round(s.cost * 10000) / 10000, creditsUsed: s.credits, revenueUsd, marginPct: revenueUsd ? Math.round((1 - s.cost / revenueUsd) * 100) : null, createdAt: w.created_at };
  });
  const tpl = (c.db.prepare("SELECT a.template_id, COUNT(r.id) AS runs, SUM(r.status = 'failed') AS failed FROM automations a LEFT JOIN runs r ON r.automation_id = a.id GROUP BY a.template_id").all() as any[]);
  return { tenants, templates: tpl, plans: PLANS, routing: DEFAULT_ROUTING, models: MODELS };
});
// Password reset without email: the Karya team confirms who is asking, then sends this one-time link (24 hours).
const RESET_HOURS = 24;
route('POST', '/api/admin/password-reset', 'admin', (c) => {
  const email = str(c.body.email, 'email', 200).toLowerCase();
  const u = c.db.prepare('SELECT id FROM users WHERE email = ?').get(email) as any;
  if (!u) throw new HttpError(404, 'no account with this email');
  const tok = token();
  c.db.prepare('INSERT INTO password_resets (token_hash, user_id, created_by, created_at) VALUES (?, ?, ?, ?)').run(sha256(tok), u.id, c.user.id, Date.now());
  audit(c.db, c.ws!, c.user.id, 'admin.password_reset_link', { email });
  return { link: `${(process.env.KARYA_APP_URL || process.env.KARYA_PUBLIC_URL || '').replace(/\/$/, '')}/login/reset?token=${tok}`, expiresInHours: RESET_HOURS };
});

route('POST', '/api/auth/reset', 'none', (c) => {
  const tok = str(c.body.token, 'token', 200), pw = str(c.body.password, 'password', 200);
  if (pw.length < 8) throw new HttpError(400, 'password must be at least 8 characters');
  const r = c.db.prepare('SELECT * FROM password_resets WHERE token_hash = ? AND used_at IS NULL AND created_at > ?').get(sha256(tok), Date.now() - RESET_HOURS * 3600000) as any;
  if (!r) throw new HttpError(400, 'this reset link has expired or was already used; ask for a new one');
  c.db.prepare('UPDATE users SET pw_hash = ? WHERE id = ?').run(hashPassword(pw), r.user_id);
  c.db.prepare('UPDATE password_resets SET used_at = ? WHERE token_hash = ?').run(Date.now(), r.token_hash);
  c.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(r.user_id);   // sign out everywhere
  return { ok: true };
});

route('POST', '/api/admin/tenants/:id', 'admin', (c) => {
  if (c.body.plan) c.db.prepare('UPDATE workspaces SET plan = ? WHERE id = ?').run(planById(String(c.body.plan)).id, c.params.id);
  if (c.body.paused !== undefined) c.db.prepare('UPDATE workspaces SET paused = ? WHERE id = ?').run(c.body.paused ? 1 : 0, c.params.id);
  audit(c.db, c.params.id, c.user.id, 'admin.tenant_updated', c.body);
  return { ok: true };
});

// ---------- inbound webhooks (public, secret-checked) ----------
route('POST', '/hooks/:automationId', 'none', (c) => {
  const a = c.db.prepare('SELECT workspace_id, webhook_secret FROM automations WHERE id = ?').get(c.params.automationId) as any;
  const given = Buffer.from(String(c.req.headers['x-karya-secret'] ?? ''));
  const want = Buffer.from(a?.webhook_secret ?? 'x');
  if (!a || given.length !== want.length || !timingSafeEqual(given, want)) throw new HttpError(401, 'bad webhook secret');
  if (!allow(c.db, `hook:${a.workspace_id}`, 300)) throw new HttpError(429, 'slow down');
  return { runId: startRun(c.db, a.workspace_id, c.params.automationId, c.body ?? {}) };
});

// ---------- A2A agent card (public) ----------
route('GET', '/a2a/:ws/agent-card.json', 'none', (c) => {
  const w = c.db.prepare('SELECT id, name FROM workspaces WHERE id = ?').get(c.params.ws) as any;
  if (!w) throw new HttpError(404, 'not found');
  const skills = (c.db.prepare("SELECT template_id, name FROM automations WHERE workspace_id = ? AND status = 'active'").all(w.id) as any[]).map((a) => ({ id: a.template_id, name: a.name, description: templateById(a.template_id)?.outcome }));
  return { name: `${w.name} on Karya`, description: `Automations run by ${w.name}. Tasks are checked by the same policy engine as every other request.`, url: `/a2a/${w.id}`, version: '1.0', capabilities: { streaming: false }, authentication: { schemes: ['bearer'] }, skills };
});

// ---------- server ----------
const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'strict-origin-when-cross-origin',
  'content-security-policy': "default-src 'self'; img-src 'self' data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'",
};

const RAW = Symbol('raw response already sent');

// Raw audio upload (not JSON): signed-in owner sends a voice note from the app or a phone recording.
async function uploadAudio(db: DB, req: IncomingMessage, automationId: string, q: URLSearchParams) {
  const s = sessionUser(db, req);
  if (!s) throw new HttpError(401, 'please sign in');
  if (!allow(db, `ws:${s.ws}`, 600)) throw new HttpError(429, 'too many requests');
  const mime = String(req.headers['content-type'] ?? '');
  if (!audioMimeOk(mime)) throw new HttpError(415, 'send an audio file (OGG, MP3, M4A, WAV, WebM, AMR or FLAC)');
  const a = db.prepare('SELECT * FROM automations WHERE id = ? AND workspace_id = ?').get(automationId, s.ws) as any;
  if (!a) throw new HttpError(404, 'automation not found');
  if (templateById(a.template_id)?.pattern !== 'voice') throw new HttpError(400, 'this automation does not take voice notes');
  let size = 0; const parts: Buffer[] = [];
  for await (const ch of req) { size += ch.length; if (size > MAX_AUDIO_BYTES) throw new HttpError(413, 'audio is larger than 25 MB'); parts.push(ch as Buffer); }
  const audioId = await saveAudio(db, s.ws, Buffer.concat(parts), mime, 'upload');
  const w = db.prepare('SELECT plan FROM workspaces WHERE id = ?').get(s.ws) as any;
  const test = !planById(w.plan).features.includes('transcription');
  const input: Record<string, unknown> = { id: audioId, audioId, from: (q.get('from') ?? '').slice(0, 120), channel: 'upload' };
  if (q.get('demo')) input.demoSample = q.get('demo')!.slice(0, 4);
  audit(db, s.ws, s.user.id, 'voice.uploaded', { automation: a.id, bytes: size });
  return { runId: startRun(db, s.ws, a.id, input, { test }), audioId, test };
}

async function readBody(req: IncomingMessage): Promise<any> {
  let size = 0; const parts: Buffer[] = [];
  for await (const ch of req) { size += ch.length; if (size > MAX_BODY) throw new HttpError(413, 'request too large'); parts.push(ch as Buffer); }
  if (!size) return {};
  try { return JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { throw new HttpError(400, 'body must be JSON'); }
}

// ---------- public website + web app ----------
// The marketing site is static, server-rendered HTML (apps/site/dist) so search engines and AI crawlers read it
// without JavaScript. The signed-in app is the React build (apps/web/dist) and is never indexed.
const SITE_DIST = join(import.meta.dirname, '../../site/dist');
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8' };
const SPA = (p: string) => p === '/login' || p === '/login/forgot' || p === '/login/reset' || p === '/signup' || p === '/app' || p.startsWith('/app/');
const REDIRECTS: Record<string, string> = { '/automations/voice-to-crm': '/voice-notes-to-crm', '/index.html': '/', '/home': '/' };
const textCache = new Map<string, Buffer>();

/** Public origin for canonical URLs: KARYA_PUBLIC_URL in production; the request's host only in development. */
export function siteOrigin(req: IncomingMessage): string {
  if (process.env.KARYA_PUBLIC_URL) return process.env.KARYA_PUBLIC_URL.replace(/\/$/, '');
  const host = String(req.headers.host ?? 'localhost').replace(/[^\w.:-]/g, '');
  return `http://${host}`;
}

/** Where Sign in / Start free / Open Karya point. Empty = this same server (/login, /signup, /app).
 *  Set KARYA_APP_URL (e.g. https://app.karya.in) to run the app on its own hostname. */
export function appBase(): string {
  const a = (process.env.KARYA_APP_URL ?? '').replace(/\/$/, '');
  return /^https?:\/\/[\w.:-]+$/.test(a) ? a : '';
}
const appHost = () => { const a = appBase(); return a ? new URL(a).host : ''; };
const reqHost = (req: IncomingMessage) => String(req.headers.host ?? '').toLowerCase();

function inside(root: string, path: string): string | null {
  const file = join(root, normalize(path));
  return file.startsWith(root) ? file : null;
}

function sendFile(res: ServerResponse, req: IncomingMessage, file: string, status = 200, cache = 'public, max-age=300') {
  const type = TYPES[extname(file)] ?? 'application/octet-stream';
  let body: Buffer = readFileSync(file) as Buffer;
  if (/^(text|application\/(xml|json))/.test(type) && file.startsWith(SITE_DIST)) {
    const origin = siteOrigin(req);
    const key = `${origin}|${appBase()}|${file}|${statSync(file).mtimeMs}`;
    body = textCache.get(key) ?? (() => { const b = Buffer.from(body.toString('utf8').replaceAll('__ORIGIN__', origin).replaceAll('__APP__', appBase())); if (textCache.size > 500) textCache.clear(); textCache.set(key, b); return b; })();
  }
  res.writeHead(status, { ...SECURITY_HEADERS, 'content-type': type, 'cache-control': cache, 'content-length': body.length });
  res.end(req.method === 'HEAD' ? undefined : body);
}

function redirect301(res: ServerResponse, to: string) {
  res.writeHead(301, { ...SECURITY_HEADERS, location: to, 'cache-control': 'public, max-age=86400' });
  res.end();
}

function redirect302(res: ServerResponse, to: string) {
  res.writeHead(302, { ...SECURITY_HEADERS, location: to, 'cache-control': 'no-store' });
  res.end();
}

function serveStatic(path: string, req: IncomingMessage, res: ServerResponse, search = ''): boolean {
  // Two hostnames (website + app.*): each serves only its own pages and sends people to the other for the rest.
  const ah = appHost();
  if (ah) {
    const onApp = reqHost(req) === ah;
    const shared = path.startsWith('/s/') || path.startsWith('/assets/') || ['/favicon.svg', '/manifest.webmanifest', '/robots.txt'].includes(path);
    if (onApp && path === '/') { redirect302(res, '/app'); return true; }
    if (onApp && !SPA(path) && !shared) { redirect301(res, siteOrigin(req) + path + search); return true; }
    if (!onApp && SPA(path)) { redirect302(res, appBase() + path + search); return true; }
    if (onApp && path === '/robots.txt') { res.writeHead(200, { ...SECURITY_HEADERS, 'content-type': 'text/plain' }); res.end('User-agent: *\nDisallow: /\n'); return true; }
  }
  // IndexNow ownership file: /<key>.txt containing the key (only when INDEXNOW_KEY is set).
  const key = process.env.INDEXNOW_KEY;
  if (key && /^[a-zA-Z0-9-]{8,128}$/.test(key) && path === `/${key}.txt`) { res.writeHead(200, { 'content-type': 'text/plain' }); res.end(key); return true; }
  if (REDIRECTS[path]) { redirect301(res, REDIRECTS[path]); return true; }
  if (path.length > 1 && path.endsWith('/')) { redirect301(res, path.replace(/\/+$/, '') || '/'); return true; }
  // Web app (React): its own hashed assets, and the shell for app routes (marked noindex in its index.html).
  if (existsSync(WEB_DIST)) {
    if (path.startsWith('/assets/')) { const f = inside(WEB_DIST, path); if (f && existsSync(f) && statSync(f).isFile()) { sendFile(res, req, f, 200, 'public, max-age=31536000, immutable'); return true; } }
    if (SPA(path)) { sendFile(res, req, join(WEB_DIST, 'index.html'), 200, 'no-cache'); return true; }
    if (['/favicon.svg', '/manifest.webmanifest'].includes(path)) { sendFile(res, req, join(WEB_DIST, path)); return true; }
  }
  if (!existsSync(SITE_DIST)) return false;
  if (path.startsWith('/s/')) {
    const f = inside(SITE_DIST, path);
    if (f && existsSync(f) && statSync(f).isFile()) { sendFile(res, req, f, 200, /\.[0-9a-f]{10}\.|\/fonts\//.test(path) ? 'public, max-age=31536000, immutable' : 'public, max-age=86400'); return true; }
  }
  const page = inside(SITE_DIST, path === '/' ? '/index.html' : `${path}/index.html`);
  if (page && existsSync(page)) { sendFile(res, req, page); return true; }
  const file = inside(SITE_DIST, path);
  if (file && /\.(txt|xml)$/.test(path) && existsSync(file) && statSync(file).isFile() && !path.includes('/s/')) { sendFile(res, req, file, 200, 'public, max-age=3600'); return true; }
  // A real 404 (not a soft 404): search engines drop the URL instead of indexing an empty page.
  const nf = join(SITE_DIST, '404.html');
  if (existsSync(nf)) { sendFile(res, req, nf, 404, 'no-cache'); return true; }
  return false;
}

export function makeServer(db: DB) {
  return createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://local');
    const send = (status: number, data: unknown) => { res.writeHead(status, { ...SECURITY_HEADERS, 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
    try {
      const up = req.method === 'POST' && url.pathname.match(/^\/api\/automations\/([^/]+)\/audio$/);
      if (up) return send(200, await uploadAudio(db, req, decodeURIComponent(up[1]), url.searchParams));
      if (url.pathname === '/healthz') return send(200, health(db));
      if (url.pathname.startsWith('/mcp/')) return await handleMcp(db, req, res, url.pathname.split('/')[2], await readBody(req));
      const m = match(req.method ?? 'GET', url.pathname);
      if (!m) {
        if ((req.method === 'GET' || req.method === 'HEAD') && !url.pathname.startsWith('/api/') && serveStatic(url.pathname, req, res, url.search)) return;
        return send(404, { error: 'not found' });
      }
      const ip = clientIp(req);
      if (url.pathname.startsWith('/api/auth/') && req.method === 'POST' && !allow(db, `auth:${ip}`, 20)) throw new HttpError(429, 'too many attempts, wait a minute');
      if (req.method !== 'GET' && url.pathname.startsWith('/api/') && Number(req.headers['content-length'] ?? 0) > 0 && !String(req.headers['content-type']).startsWith('application/json')) throw new HttpError(415, 'send JSON');
      const c: Ctx = { req, res, db, body: req.method === 'GET' ? {} : await readBody(req), params: m.params, query: url.searchParams };
      if (m.r.auth !== 'none') {
        const s = sessionUser(db, req);
        if (!s) throw new HttpError(401, 'please sign in');
        if (m.r.auth === 'admin' && !s.user.is_admin) throw new HttpError(403, 'admins only');
        c.user = s.user; c.ws = s.ws;
        if (!allow(db, `ws:${s.ws}`, 600)) throw new HttpError(429, 'too many requests');
      }
      const out = await m.r.h(c);
      if (out !== RAW) send(200, out);
    } catch (e: any) {
      const status = e.status ?? 500;
      if (status === 500) console.error(e);
      send(status, { error: status === 500 ? 'something went wrong on our side' : e.message });
    }
  });
}

function health(db: DB) {
  db.prepare('SELECT 1').get();
  const q = db.prepare("SELECT SUM(status = 'queued') AS queued, SUM(status = 'running') AS running FROM runs").get() as any;
  return { ok: true, role: ROLE, queued: Number(q.queued ?? 0), running: Number(q.running ?? 0), worker: workerStats(), storage: storage().kind };
}

// KARYA_ROLE: "all" (default, one process), "web" (HTTP only) or "worker" (runs only). On the Oracle VM: 1 web + 2 workers.
const ROLE = (process.env.KARYA_ROLE ?? 'all') as 'all' | 'web' | 'worker';
if (import.meta.main) {
  if (process.env.NODE_ENV === 'production' && !process.env.KARYA_PUBLIC_URL) console.warn('KARYA_PUBLIC_URL is not set: CRM sign-in will stay in demo mode');
  // Launch checks for what customers see: a real support address (shown on Forgot password and the website).
  const contact = process.env.SITE_CONTACT_EMAIL ?? '';
  if (process.env.NODE_ENV === 'production' && (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact) || /@(example\.|karya\.example|test\.)|yourdomain/i.test(contact)))
    console.error('LAUNCH CHECK: SITE_CONTACT_EMAIL is missing or a placeholder. Customers who forget their password have no one to contact.');
  if (process.env.NODE_ENV === 'production' && !process.env.ANTHROPIC_API_KEY && !process.env.OPENAI_API_KEY)
    console.error('LAUNCH CHECK: no ANTHROPIC_API_KEY or OPENAI_API_KEY. Customers without their own key will get demo drafts, not real AI.');
  if (process.env.NODE_ENV === 'production' && !process.env.KARYA_ADMIN_EMAIL) console.warn('KARYA_ADMIN_EMAIL is not set: the first account to sign up becomes platform admin.');
  const db = openDb();
  const port = Number(process.env.PORT ?? 8787);
  const server = ROLE !== 'worker' ? makeServer(db).listen(port, () => console.log(`Karya ${ROLE} listening on :${port}`)) : null;
  if (ROLE !== 'web') { startWorker(db); console.log(`Karya worker started (${workerStats().concurrency} runs at a time)`); }
  // Worker-only processes still answer health checks on their own port.
  const probe = ROLE === 'worker' ? createServer((req, res) => { res.writeHead(req.url === '/healthz' ? 200 : 404, { 'content-type': 'application/json' }); res.end(JSON.stringify(health(db))); }).listen(port) : null;
  let closing = false;
  const shutdown = async (sig: string) => {
    if (closing) return; closing = true;
    console.log(`${sig}: finishing runs in progress, then stopping`);
    server?.close(); probe?.close();
    await stopWorker(30_000);
    db.close();
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}
