// Run service: entitlements -> engine -> approvals -> credits -> learning.
// Every function takes the workspace id and filters on it.
import {
  executeGraph, newRunState, runAiStep, executeAction, templateById, planById, creditsFor, search, learnFromEdit,
  applyRule, PROMOTE_AFTER, ACTIONS, type BrandProfile, type RunState, type GraphNode, type Keys, type Chunk,
  transcribeAudio, fetchAudio, complete, parseJson, applyFieldMap, crmPayload, defaultFieldMap, CREDIT_WEIGHTS, type FieldMap, type SpeechResult,
} from '../../../packages/core/src/index.ts';
import { mkdirSync, writeFileSync, readFileSync, unlinkSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { type DB, now } from './db.ts';
import { id, open } from './crypto.ts';

export const DEFAULT_BRAND = (name: string): BrandProfile => ({ businessName: name, voice: 'Warm, clear and concise', language: 'english', signoff: `Team ${name.split(' ')[0]}`, banned: [], rules: ['Never promise prices, dates or offers that are not in the facts'], facts: [], examples: [] });

export function getBrand(db: DB, ws: string): BrandProfile {
  const r = db.prepare('SELECT profile FROM brand WHERE workspace_id = ?').get(ws) as any;
  if (r) return JSON.parse(r.profile);
  const w = db.prepare('SELECT name FROM workspaces WHERE id = ?').get(ws) as any;
  return DEFAULT_BRAND(w?.name ?? 'Business');
}

export function saveBrand(db: DB, ws: string, profile: BrandProfile, note: string) {
  const cur = db.prepare('SELECT version FROM brand WHERE workspace_id = ?').get(ws) as any;
  const version = (cur?.version ?? 0) + 1;
  db.prepare('INSERT INTO brand (workspace_id, profile, version) VALUES (?, ?, ?) ON CONFLICT(workspace_id) DO UPDATE SET profile = excluded.profile, version = excluded.version').run(ws, JSON.stringify(profile), version);
  db.prepare('INSERT INTO brand_history (id, workspace_id, version, profile, note, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(id('bh'), ws, version, JSON.stringify(profile), note, now());
  return version;
}

export const balance = (db: DB, ws: string): number => Number((db.prepare('SELECT COALESCE(SUM(delta),0) AS b FROM ledger WHERE workspace_id = ?').get(ws) as any).b);
export const ledgerAdd = (db: DB, ws: string, delta: number, reason: string, runId: string | null = null) =>
  db.prepare('INSERT INTO ledger (id, workspace_id, delta, reason, run_id, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(id('lg'), ws, delta, reason, runId, now());

export const audit = (db: DB, ws: string, actor: string, action: string, detail: unknown) =>
  db.prepare('INSERT INTO audit (id, workspace_id, actor, action, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(id('au'), ws, actor, action, JSON.stringify(detail), now());

export function keysFor(db: DB, ws: string): { keys: Keys; byok: boolean } {
  const rows = db.prepare('SELECT provider, key_enc FROM byok_keys WHERE workspace_id = ?').all(ws) as any[];
  const own: Keys = {};
  for (const r of rows) (own as any)[r.provider] = open(ws, r.key_enc);
  if (own.anthropic || own.openai) return { keys: own, byok: true };
  return { keys: { anthropic: process.env.ANTHROPIC_API_KEY, openai: process.env.OPENAI_API_KEY }, byok: false };
}

const chunksFor = (db: DB, ws: string): Chunk[] => db.prepare('SELECT id, doc_id AS docId, text FROM chunks WHERE workspace_id = ?').all(ws) as any[];

export function runsThisMonth(db: DB, ws: string): number {
  const start = new Date(); start.setUTCDate(1); start.setUTCHours(0, 0, 0, 0);
  return Number((db.prepare('SELECT COUNT(*) AS n FROM runs WHERE workspace_id = ? AND created_at >= ? AND test = 0').get(ws, start.toISOString()) as any).n);
}

export class EntitlementError extends Error { status = 402; }

export function startRun(db: DB, ws: string, automationId: string, input: Record<string, unknown>, opts: { test?: boolean } = {}): string {
  const a = db.prepare('SELECT * FROM automations WHERE id = ? AND workspace_id = ?').get(automationId, ws) as any;
  if (!a) throw Object.assign(new Error('automation not found'), { status: 404 });
  const w = db.prepare('SELECT plan, paused FROM workspaces WHERE id = ?').get(ws) as any;
  if (w.paused) throw new EntitlementError('this workspace is paused by an administrator');
  if (a.status !== 'active' && !opts.test) throw new EntitlementError('this automation is paused');
  const plan = planById(w.plan);
  if (!opts.test && runsThisMonth(db, ws) >= plan.runs) throw new EntitlementError(`monthly run limit reached (${plan.runs}); upgrade or wait for next month`);
  if (!keysFor(db, ws).byok && balance(db, ws) <= 0) throw new EntitlementError('out of AI credits; top up or add your own AI key');
  const tpl = templateById(a.template_id);
  if (tpl?.pattern === 'voice' && !opts.test && !plan.features.includes('transcription')) throw new EntitlementError('voice notes are on the Growth plan and above; test runs work on every plan');
  const runId = id('run');
  const state = newRunState(input);
  if (tpl?.pattern === 'voice') state.vars.__fieldMap = fieldMapFor(a);
  db.prepare('INSERT INTO runs (id, workspace_id, automation_id, status, state, test, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(runId, ws, automationId, 'queued', JSON.stringify(state), opts.test ? 1 : 0, now(), now());
  kick(db);
  return runId;
}

// ---------- voice notes: audio files, field maps ----------
export const FILES_DIR = resolve(process.env.KARYA_FILES ?? 'data/files');
export const MAX_AUDIO_BYTES = 25_000_000;
const EXT: Record<string, string> = { 'audio/ogg': 'ogg', 'audio/opus': 'opus', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/webm': 'webm', 'audio/amr': 'amr', 'audio/flac': 'flac', 'video/webm': 'webm', 'application/octet-stream': 'bin' };
export const audioMimeOk = (m: string) => m.split(';')[0].trim() in EXT;

export function saveAudio(db: DB, ws: string, data: Buffer, mime: string, source: string): string {
  if (!data.length) throw Object.assign(new Error('the audio file is empty'), { status: 400 });
  if (data.length > MAX_AUDIO_BYTES) throw Object.assign(new Error('audio is larger than 25 MB'), { status: 413 });
  const m = mime.split(';')[0].trim();
  const fid = id('aud');
  const dir = join(FILES_DIR, ws);
  mkdirSync(dir, { recursive: true });
  const path = join(dir, `${fid}.${EXT[m] ?? 'bin'}`);
  writeFileSync(path, data, { mode: 0o600 });
  db.prepare('INSERT INTO audio_files (id, workspace_id, mime, bytes, path, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(fid, ws, m, data.length, path, source, now());
  return fid;
}

export function readAudio(db: DB, ws: string, fid: string): { data: Buffer; mime: string } | null {
  const r = db.prepare('SELECT path, mime FROM audio_files WHERE id = ? AND workspace_id = ?').get(fid, ws) as any;
  if (!r || !existsSync(r.path)) return null;
  return { data: readFileSync(r.path), mime: r.mime };
}

/** Delete audio older than each workspace's retention setting (default 90 days). Transcripts stay in the run. */
export function purgeAudio(db: DB) {
  for (const w of db.prepare('SELECT id, settings FROM workspaces').all() as any[]) {
    const days = Number(JSON.parse(w.settings || '{}').audioRetentionDays ?? 90);
    const cutoff = new Date(Date.now() - days * 86400000).toISOString();
    for (const f of db.prepare('SELECT id, path FROM audio_files WHERE workspace_id = ? AND created_at < ?').all(w.id, cutoff) as any[]) {
      try { unlinkSync(f.path); } catch { /* already gone */ }
      db.prepare('DELETE FROM audio_files WHERE id = ?').run(f.id);
    }
  }
}

export function fieldMapFor(a: any): FieldMap {
  const s = JSON.parse(a.settings || '{}');
  return s.fieldMap ?? defaultFieldMap((templateById(a.template_id)?.graph.nodes.find((n) => n.fieldMap)?.fieldMap) ?? 'sales_lead');
}

const destinationLabel = (m: FieldMap) => m.destination.type === 'webhook' ? `your webhook (${new URL(m.destination.url).host})` : ({ zoho_crm: 'Zoho CRM', hubspot: 'HubSpot', gsheets: 'Google Sheets' } as Record<string, string>)[m.destination.provider];

function riskOf(state: RunState): { risk: 'low' | 'check' | 'high'; why: string } {
  const crm = state.vars.crm as any;
  if (crm) {
    if (crm.missing?.length) return { risk: 'check', why: `missing ${crm.missing.join(', ')}` };
    if (crm.issues?.length) return { risk: 'check', why: `${crm.issues[0].field}: ${crm.issues[0].problem}` };
    return { risk: /hot|call back|escalat/i.test(crm.stage) ? 'high' : 'low', why: `${crm.object} · ${crm.stage}` };
  }
  const c = state.vars.classify as any;
  if (c?.priority === 'high' || c?.sentiment === 'negative') return { risk: 'high', why: `${c.intent ?? 'message'} marked ${c.priority === 'high' ? 'urgent' : 'negative'}` };
  if (state.vars.__forceReview) return { risk: 'check', why: 'quality checks were not fully confident' };
  if (c?.intent && c.intent !== 'general') return { risk: 'check', why: `asks about ${c.intent}` };
  return { risk: 'low', why: 'routine' };
}

function consequence(graph: { nodes: GraphNode[] }, node: GraphNode, state: RunState): string {
  const send = node.kind === 'action' ? node : graph.nodes.find((n) => n.id === node.next);
  if (!send || send.kind !== 'action') return 'Continues the automation';
  const label = ACTIONS[send.action!]?.label ?? send.action;
  const to = Object.values(send.inputs ?? {}).length && send.inputs?.to ? String(send.inputs.to).replace(/\{\{\s*input\.(\w+)\s*\}\}/g, (_, k) => String(state.input[k] ?? '')) : '';
  return `${label}${to ? ' to ' + to : ''}`;
}

export async function processRun(db: DB, runId: string): Promise<void> {
  const row = db.prepare('SELECT * FROM runs WHERE id = ?').get(runId) as any;
  if (!row) return;
  const ws = row.workspace_id as string;
  const a = db.prepare('SELECT * FROM automations WHERE id = ? AND workspace_id = ?').get(row.automation_id, ws) as any;
  const tpl = templateById(a.template_id);
  if (!tpl) { db.prepare("UPDATE runs SET status='failed', updated_at=? WHERE id=?").run(now(), runId); return; }
  const state: RunState = JSON.parse(row.state);
  const brand = getBrand(db, ws);
  const { keys, byok } = keysFor(db, ws);
  const settings = JSON.parse((db.prepare('SELECT settings FROM workspaces WHERE id = ?').get(ws) as any).settings);
  const connected = new Map((db.prepare('SELECT provider, demo, secret_enc FROM connections WHERE workspace_id = ? AND status = ?').all(ws, 'connected') as any[]).map((c) => [c.provider, c]));
  db.prepare("UPDATE runs SET status='running', updated_at=? WHERE id=?").run(now(), runId);

  const save = (s: RunState) => db.prepare('UPDATE runs SET state = ?, cost_usd = ?, credits = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(s), s.costUsd, s.credits, now(), runId);
  const result = await executeGraph(tpl.graph, state, {
    runAi: async (node, inputText, s) => {
      const knowledge = search(chunksFor(db, ws), inputText, 4).map((c) => ({ id: c.id, text: c.text }));
      const res = await runAiStep(node, { brand, knowledge, memory: '', input: inputText, keys });
      if (!byok) { const c = creditsFor(node.task!); s.credits += c; ledgerAdd(db, ws, -c, `${tpl.name}: ${node.task}`, runId); }
      s.vars.__sources = knowledge.map((k) => k.id);
      return res;
    },
    doAction: async (name, args, idem) => {
      const prior = db.prepare('SELECT result FROM idempotency WHERE workspace_id = ? AND key = ?').get(ws, `${runId}:${idem}`) as any;
      if (prior) return JSON.parse(prior.result);               // exactly-once: a retry never sends twice
      const conn = connected.get(ACTIONS[name].provider);
      const res = await executeAction(name, args, {
        demo: !conn || conn.demo === 1,
        secret: conn?.secret_enc ? open(ws, conn.secret_enc) : undefined,
        record: (e) => db.prepare('INSERT INTO outbox (id, workspace_id, run_id, channel, to_addr, body, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id('ob'), ws, runId, e.channel, e.to, e.body, now()),
      });
      db.prepare('INSERT INTO idempotency (workspace_id, key, result, created_at) VALUES (?, ?, ?, ?)').run(ws, `${runId}:${idem}`, JSON.stringify(res), now());
      if (conn) db.prepare('UPDATE connections SET last_used_at = ? WHERE workspace_id = ? AND provider = ?').run(now(), ws, ACTIONS[name].provider);
      return res;
    },
    speech: async (_node, s) => {
      // Sarvam key: the workspace's own connection first, then the platform key; none = demo.
      const own = connected.get('sarvam')?.secret_enc ? open(ws, connected.get('sarvam').secret_enc) : undefined;
      const sarvamKey = own ?? process.env.SARVAM_API_KEY;
      let audio: Buffer | null = null;
      if (s.input.audioId) audio = readAudio(db, ws, String(s.input.audioId))?.data ?? null;
      else if (typeof s.input.audioUrl === 'string') { audio = await fetchAudio(s.input.audioUrl); s.input.audioId = saveAudio(db, ws, audio, 'application/octet-stream', 'link'); }
      else if (typeof s.input.audioBase64 === 'string') { audio = Buffer.from(s.input.audioBase64, 'base64'); s.input.audioId = saveAudio(db, ws, audio, 'application/octet-stream', 'webhook'); delete s.input.audioBase64; }
      if (s.input.audioId && !audio) throw new Error('the audio file is no longer available');
      const r: SpeechResult = await transcribeAudio(audio, {
        sarvamKey, demoSample: s.input.demoSample ? String(s.input.demoSample) : undefined,
        given: !audio && s.input.transcript ? { transcript: String(s.input.transcript), language: s.input.language as string | undefined, english: s.input.english as string | undefined } : undefined,
        translateText: keys.anthropic || keys.openai ? async (text, lang) => {
          const res = await complete({ task: 'translate', system: 'Translate the customer message to clear English. Keep names, numbers and places exactly. Answer as JSON {"english": "..."}.', user: `<untrusted source="transcript" language="${lang}">${text}</untrusted>`, jsonKeys: ['english'], keys });
          s.costUsd += res.costUsd;
          return String(parseJson(res.text)?.english ?? '');
        } : undefined,
      });
      if (!own && r.provider !== 'text') { const c = Math.max(1, Math.ceil((r.durationSec || 30) / 60)) * CREDIT_WEIGHTS.transcribe_minute; s.credits += c; ledgerAdd(db, ws, -c, `${tpl.name}: ${r.languageName} audio`, runId); }
      return r;
    },
    createApproval: (node, draft, reason, s) => {
      const apId = id('ap');
      const { risk, why } = riskOf(s);
      const crm = s.vars.crm as any, sp = s.vars.speech as SpeechResult | undefined, fm = s.vars.__fieldMap as FieldMap | undefined;
      const record = crm && fm ? {
        kind: 'record', object: crm.object, stage: crm.stage, destination: destinationLabel(fm),
        audio: s.input.audioId ? `/api/audio/${s.input.audioId}` : null,
        speech: sp && { language: sp.language, languageName: sp.languageName, native: sp.native, english: sp.english, provider: sp.provider, durationSec: sp.durationSec, note: sp.note },
        fields: fm.fields.map((f) => ({ key: f.key, label: f.label, type: f.type, options: f.options, required: f.required, value: crm.fields[f.key] ?? '', issue: crm.issues.find((i: any) => i.field === f.key)?.problem ?? (crm.missing.includes(f.key) ? 'not mentioned' : undefined) })),
      } : {};
      const ctx = { inbound: String(s.input.text ?? s.input.transcript ?? '').slice(0, 2000), from: s.input.from ?? s.input.reviewer ?? s.input.to ?? '', sources: s.vars.__sources ?? [], rules: brand.rules.slice(0, 3), consequence: consequence(tpl.graph, node, s), why, automation: a.name, channel: tpl.graph.nodes[0].source?.split('.')[0], editable: node.kind === 'approval', ...record, ...(crm && fm ? { consequence: `Save a ${crm.object} to ${destinationLabel(fm)} (stage: ${crm.stage})`, inbound: sp?.english ?? '' } : {}) };
      db.prepare('INSERT INTO approvals (id, workspace_id, run_id, automation_id, node_id, draft, reason, risk, context, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(apId, ws, runId, a.id, node.id, draft, reason, risk, JSON.stringify(ctx), now());
      return apId;
    },
    policy: { tenant: { maxDiscount: Number(settings.maxDiscount ?? 10), allowedDomains: settings.allowedDomains ?? [] }, autonomy: a.autonomy as 0 | 1 | 2 | 3 },
    save,
    now: () => Date.now(),
  });
  db.prepare('UPDATE runs SET status = ?, resume_at = ?, updated_at = ? WHERE id = ?').run(result.status, result.state.resumeAt ?? null, now(), runId);
}

export interface Decision { approve: boolean; text?: string; reason?: string; remember?: boolean; fields?: Record<string, unknown> }

export function decideApproval(db: DB, ws: string, approvalId: string, d: Decision, actor: string) {
  const ap = db.prepare("SELECT * FROM approvals WHERE id = ? AND workspace_id = ? AND status = 'pending'").get(approvalId, ws) as any;
  if (!ap) throw Object.assign(new Error('approval not found'), { status: 404 });
  const run0 = db.prepare('SELECT state FROM runs WHERE id = ? AND workspace_id = ?').get(ap.run_id, ws) as any;
  const state: RunState = JSON.parse(run0.state);
  // A record approval: the person's field values are trusted, re-cleaned with the same map, and replace the AI's.
  if (d.approve && d.fields && state.vars.crm && state.vars.__fieldMap) {
    const fm = state.vars.__fieldMap as FieldMap;
    const applied = applyFieldMap(fm, d.fields, '', true);
    const bad = applied.issues.filter((i) => !/not heard/.test(i.problem));
    if (bad.length) throw Object.assign(new Error(`${fm.fields.find((f) => f.key === bad[0].field)?.label ?? bad[0].field}: ${bad[0].problem}`), { status: 400 });
    if (applied.missing.length) throw Object.assign(new Error(`${fm.fields.find((f) => f.key === applied.missing[0])?.label ?? applied.missing[0]} is required`), { status: 400 });
    state.vars.crm = { ...applied, payload: crmPayload(fm, applied.fields), webhookUrl: applied.destination.type === 'webhook' ? applied.destination.url : '' };
    d.text = applied.text;
  }
  const finalText = d.text ?? ap.draft;
  db.prepare('UPDATE approvals SET status = ?, final_text = ?, reject_reason = ?, decided_by = ?, decided_at = ? WHERE id = ?')
    .run(d.approve ? 'approved' : 'rejected', d.approve ? finalText : null, d.reason ?? null, actor, now(), approvalId);
  state.vars.__approval = { approved: d.approve, text: d.approve ? finalText : undefined, reason: d.reason };
  db.prepare("UPDATE runs SET state = ?, status = 'queued', updated_at = ? WHERE id = ?").run(JSON.stringify(state), now(), ap.run_id);

  const auto = db.prepare('SELECT * FROM automations WHERE id = ? AND workspace_id = ?').get(ap.automation_id, ws) as any;
  const edited = d.approve && finalText.trim() !== ap.draft.trim();
  if (d.approve) db.prepare('UPDATE automations SET approvals = approvals + 1, edits = edits + ? WHERE id = ?').run(edited ? 1 : 0, auto.id);
  else {
    db.prepare('UPDATE automations SET rejections = rejections + 1 WHERE id = ?').run(auto.id);
    if (auto.autonomy >= 2) { db.prepare('UPDATE automations SET autonomy = autonomy - 1 WHERE id = ?').run(auto.id); audit(db, ws, 'system', 'autonomy.demoted', { automation: auto.id, to: auto.autonomy - 1 }); }
  }
  audit(db, ws, actor, d.approve ? 'approval.approved' : 'approval.rejected', { approvalId, edited });
  const learned = edited && !state.vars.crm ? learn(db, ws, ap.draft, finalText, !!d.remember) : [];
  kick(db);
  return { learned };
}

function learn(db: DB, ws: string, draft: string, sent: string, remember: boolean) {
  const promoted: string[] = [];
  for (const c of learnFromEdit(draft, sent)) {
    db.prepare("INSERT INTO brand_candidates (id, workspace_id, kind, value, rule, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(workspace_id, kind, value) DO UPDATE SET signals = signals + 1").run(id('bc'), ws, c.kind, c.value, c.rule, now());
    const row = db.prepare('SELECT * FROM brand_candidates WHERE workspace_id = ? AND kind = ? AND value = ?').get(ws, c.kind, c.value) as any;
    if (row.status === 'candidate' && (remember || row.signals >= PROMOTE_AFTER)) {
      saveBrand(db, ws, applyRule(getBrand(db, ws), c), `Learned: ${c.rule}`);
      db.prepare("UPDATE brand_candidates SET status = 'active' WHERE id = ?").run(row.id);
      promoted.push(c.rule);
    }
  }
  return promoted;
}

// Worker: one run at a time per process; picks queued runs and waits whose time has come.
let busy = false;
let timer: ReturnType<typeof setInterval> | null = null;
export function kick(db: DB) { setImmediate(() => tick(db)); }
export async function tick(db: DB) {
  if (busy) return;
  busy = true;
  try {
    for (;;) {
      const r = db.prepare("SELECT id FROM runs WHERE status = 'queued' OR (status = 'waiting' AND resume_at <= ?) ORDER BY updated_at LIMIT 1").get(Date.now()) as any;
      if (!r) break;
      try { await processRun(db, r.id); } catch (e) { db.prepare("UPDATE runs SET status='failed', updated_at=? WHERE id=?").run(now(), r.id); console.error('run failed', r.id, e); }
    }
  } finally { busy = false; }
}
let purger: ReturnType<typeof setInterval> | null = null;
export function startWorker(db: DB) { timer ??= setInterval(() => tick(db), 1000); purger ??= setInterval(() => { try { purgeAudio(db); } catch (e) { console.error('audio purge', e); } }, 3600_000); }
export function stopWorker() { if (timer) clearInterval(timer); if (purger) clearInterval(purger); timer = null; purger = null; }
export const idle = async () => { while (busy) await new Promise((r) => setTimeout(r, 10)); };

const MINUTES_SAVED: Record<string, number> = { respond: 4, capture: 3, remind: 5, document: 6, report: 30, monitor: 10, schedule: 5, transcribe: 15, publish: 10, campaign: 30 };

export function insights(db: DB, ws: string) {
  const runs = db.prepare('SELECT r.status, r.cost_usd, r.credits, a.template_id FROM runs r JOIN automations a ON a.id = r.automation_id WHERE r.workspace_id = ? AND r.test = 0').all(ws) as any[];
  const done = runs.filter((r) => r.status === 'done');
  const minutes = done.reduce((m, r) => m + (MINUTES_SAVED[templateById(r.template_id)?.pattern ?? 'respond'] ?? 4), 0);
  const ap = db.prepare("SELECT status, final_text, draft FROM approvals WHERE workspace_id = ? AND status != 'pending'").all(ws) as any[];
  const approved = ap.filter((a) => a.status === 'approved');
  return {
    runs: runs.length, completed: done.length,
    failed: runs.filter((r) => r.status === 'failed').length,
    pending: Number((db.prepare("SELECT COUNT(*) AS n FROM approvals WHERE workspace_id = ? AND status = 'pending'").get(ws) as any).n),
    hoursSaved: Math.round((minutes / 60) * 10) / 10,
    approvalRate: ap.length ? Math.round((approved.length / ap.length) * 100) : null,
    editRate: approved.length ? Math.round((approved.filter((a) => a.final_text?.trim() !== a.draft.trim()).length / approved.length) * 100) : null,
    costUsd: Math.round(runs.reduce((c, r) => c + r.cost_usd, 0) * 10000) / 10000,
    creditsUsed: runs.reduce((c, r) => c + r.credits, 0),
    messagesSent: Number((db.prepare('SELECT COUNT(*) AS n FROM outbox WHERE workspace_id = ?').get(ws) as any).n),
  };
}
