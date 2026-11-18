// Run service: entitlements -> engine -> approvals -> credits -> learning.
// Every function takes the workspace id and filters on it.
import {
  executeGraph, newRunState, runAiStep, executeAction, templateById, planById, creditsFor, search, learnFromEdit,
  applyRule, PROMOTE_AFTER, ACTIONS, type BrandProfile, type RunState, type GraphNode, type Keys, type Chunk,
} from '../../../packages/core/src/index.ts';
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
  const runId = id('run');
  db.prepare('INSERT INTO runs (id, workspace_id, automation_id, status, state, test, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(runId, ws, automationId, 'queued', JSON.stringify(newRunState(input)), opts.test ? 1 : 0, now(), now());
  kick(db);
  return runId;
}

function riskOf(state: RunState): { risk: 'low' | 'check' | 'high'; why: string } {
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
    createApproval: (node, draft, reason, s) => {
      const apId = id('ap');
      const { risk, why } = riskOf(s);
      const ctx = { inbound: String(s.input.text ?? s.input.transcript ?? '').slice(0, 2000), from: s.input.from ?? s.input.reviewer ?? s.input.to ?? '', sources: s.vars.__sources ?? [], rules: brand.rules.slice(0, 3), consequence: consequence(tpl.graph, node, s), why, automation: a.name, channel: tpl.graph.nodes[0].source?.split('.')[0], editable: node.kind === 'approval' };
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

export interface Decision { approve: boolean; text?: string; reason?: string; remember?: boolean }

export function decideApproval(db: DB, ws: string, approvalId: string, d: Decision, actor: string) {
  const ap = db.prepare("SELECT * FROM approvals WHERE id = ? AND workspace_id = ? AND status = 'pending'").get(approvalId, ws) as any;
  if (!ap) throw Object.assign(new Error('approval not found'), { status: 404 });
  const finalText = d.text ?? ap.draft;
  db.prepare('UPDATE approvals SET status = ?, final_text = ?, reject_reason = ?, decided_by = ?, decided_at = ? WHERE id = ?')
    .run(d.approve ? 'approved' : 'rejected', d.approve ? finalText : null, d.reason ?? null, actor, now(), approvalId);
  const run = db.prepare('SELECT state FROM runs WHERE id = ? AND workspace_id = ?').get(ap.run_id, ws) as any;
  const state: RunState = JSON.parse(run.state);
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
  const learned = edited ? learn(db, ws, ap.draft, finalText, !!d.remember) : [];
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
export function startWorker(db: DB) { timer ??= setInterval(() => tick(db), 1000); }
export function stopWorker() { if (timer) clearInterval(timer); timer = null; }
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
