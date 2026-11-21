// Run Engine: executes a workflow graph node by node. State is saved after every node,
// so a crash, a wait or an approval resumes exactly where it stopped.
import type { Graph, GraphNode, RunState, PolicyContext, StepLog } from './types.ts';
import { ACTIONS } from './connectors.ts';
import { decide } from './policy.ts';
import type { StepResult } from './harness.ts';
import { transcribeAudio, type SpeechResult } from './speech.ts';
import { applyFieldMap, crmPayload, defaultFieldMap, schemaPrompt, type FieldMap } from './fieldmap.ts';

export interface EngineDeps {
  runAi: (node: GraphNode, inputText: string, state: RunState) => Promise<StepResult>;
  doAction: (name: string, args: Record<string, any>, idemKey: string) => Promise<Record<string, unknown>>;
  createApproval: (node: GraphNode, draft: string, reason: string, state: RunState) => string;
  policy: Omit<PolicyContext, 'tainted' | 'approvedByHuman' | 'threadParticipants'>;
  save: (state: RunState) => void;
  now: () => number;
  /** Speech-to-text for 'speech' nodes. Defaults to the transcript in the input, or demo audio. */
  speech?: (node: GraphNode, state: RunState) => Promise<SpeechResult>;
  /** Start other automations in the same workspace (orchestrator workers). Returns one entry per target. */
  handoff?: (templateIds: string[], input: Record<string, unknown>, state: RunState) => Promise<{ templateId: string; runId?: string; skipped?: string }[]>;
}

export const MAX_HANDOFF_DEPTH = 2;
export interface CatalogueItem { id: string; name: string; outcome: string }
const catalogueText = (items: CatalogueItem[]) => `<catalogue>\n${items.map((c) => `- ${c.id}: ${c.name}. ${c.outcome}`).join('\n')}\n</catalogue>`;

const defaultSpeech = (_n: GraphNode, s: RunState) => transcribeAudio(null, {
  demoSample: String(s.input.demoSample ?? 'ta'),
  given: s.input.transcript ? { transcript: String(s.input.transcript), language: s.input.language as string | undefined, english: s.input.english as string | undefined } : undefined,
});

const fieldMapOf = (s: RunState, preset?: string): FieldMap => (s.vars.__fieldMap ??= defaultFieldMap(preset)) as FieldMap;

const UNTRUSTED_SOURCES = /^(email|whatsapp|web|document|form|review|webhook|call|chat|voice)/;
const MAX_NODES_PER_RUN = 200;

export const get = (state: RunState, path?: string): any =>
  !path ? undefined : path.split('.').reduce((o: any, k) => (o == null ? undefined : o[k]), { input: state.input, vars: state.vars });

export const render = (tpl: string, state: RunState): string =>
  tpl.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, p) => { const v = get(state, p); return v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); });

// Pure, registered transforms for "function" nodes. No eval, ever.
export const FUNCTIONS: Record<string, (s: RunState) => unknown> = {
  diff_snapshot: (s) => {
    const prev = String(s.input.previous ?? ''), cur = String(s.input.current ?? '');
    return { changed: prev !== cur, before: prev.slice(0, 200), after: cur.slice(0, 200) };
  },
  overdue_only: (s) => ((s.input.invoices as any[]) ?? []).filter((i) => Number(i.daysOverdue ?? 0) > 0),
  route_queue: (s) => ({ queue: ({ refund: 'billing', complaint: 'priority', invoice: 'billing' } as Record<string, string>)[String((s.vars.classify as any)?.intent)] ?? 'general' }),
  // Keep only targets that exist in this workspace's catalogue: the planner can never invent an automation.
  pick_targets: (s) => {
    const allowed = new Set(((s.vars.__catalogue as CatalogueItem[]) ?? []).map((c) => c.id));
    const raw = (s.vars.plan as any)?.targets;
    const list = (Array.isArray(raw) ? raw : String(raw ?? '').split(',')).map((x: unknown) => String(x).trim()).filter((x: string) => allowed.has(x));
    return [...new Set(list)].slice(0, 3);
  },
  score_band: (s) => { const n = Number((s.vars.extract as any)?.score ?? 0); return n >= 70 ? 'hot' : n >= 40 ? 'warm' : 'cold'; },
  // Clean the extracted values with the business's field map, check them against what was said, pick the stage.
  apply_field_map: (s) => {
    const map = fieldMapOf(s);
    const sp = s.vars.speech as SpeechResult | undefined;
    const applied = applyFieldMap(map, (s.vars.extract as Record<string, unknown>) ?? {}, `${sp?.native ?? ''} ${sp?.english ?? ''}`);
    if (applied.issues.length || applied.missing.length) s.vars.__forceReview = true;
    return { ...applied, payload: crmPayload(map, applied.fields, applied.stage), provider: applied.destination.type === 'crm' ? applied.destination.provider : 'webhook', webhookUrl: applied.destination.type === 'webhook' ? applied.destination.url : '' };
  },
};

const log = (state: RunState, node: GraphNode, status: StepLog['status'], note: string, extra: Partial<StepLog> = {}) =>
  state.steps.push({ node: node.id, kind: node.kind, status, note, at: new Date().toISOString(), ...extra });

const inputText = (state: RunState): string =>
  String(state.input.text ?? state.input.body ?? state.input.message ?? state.input.transcript ?? JSON.stringify(state.input));

export type ExecStatus = 'done' | 'waiting' | 'waiting_approval' | 'failed' | 'stopped';

export async function executeGraph(graph: Graph, state: RunState, deps: EngineDeps): Promise<{ status: ExecStatus; state: RunState }> {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  let count = 0;
  if (state.cursor === null && state.steps.length === 0) state.cursor = graph.start;
  while (state.cursor) {
    if (++count > MAX_NODES_PER_RUN) { log(state, byId.get(state.cursor)!, 'error', 'stopped: too many steps in one run'); deps.save(state); return { status: 'failed', state }; }
    const node = byId.get(state.cursor);
    if (!node) { state.cursor = null; break; }
    try {
      const next = await step(node, state, deps, byId);
      if (next === 'pause_wait') { deps.save(state); return { status: 'waiting', state }; }
      if (next === 'pause_approval') { deps.save(state); return { status: 'waiting_approval', state }; }
      if (next === 'stop') { state.cursor = null; deps.save(state); return { status: 'stopped', state }; }
      state.cursor = next;
    } catch (e) {
      log(state, node, 'error', `failed: ${(e as Error).message}`);
      deps.save(state);
      return { status: 'failed', state };
    }
    deps.save(state);
  }
  return { status: 'done', state };
}

type Next = string | null | 'pause_wait' | 'pause_approval' | 'stop';

async function step(node: GraphNode, state: RunState, deps: EngineDeps, byId: Map<string, GraphNode>): Promise<Next> {
  const next = node.next ?? null;
  switch (node.kind) {
    case 'trigger': {
      if (UNTRUSTED_SOURCES.test(node.source ?? '')) state.tainted = true;
      log(state, node, 'ok', `Started from ${node.source}`);
      return next;
    }
    case 'function': {
      const fn = FUNCTIONS[node.fn ?? ''];
      if (!fn) throw new Error(`unknown function ${node.fn}`);
      state.vars[node.writes ?? node.id] = fn(state);
      log(state, node, 'ok', `Worked out ${node.writes ?? node.id}`);
      return next;
    }
    case 'speech': {
      const r = await (deps.speech ?? defaultSpeech)(node, state);
      state.vars[node.writes ?? 'speech'] = r;
      state.costUsd += r.costInr / 85;
      const dur = r.durationSec ? ` (${Math.floor(r.durationSec / 60)}:${String(r.durationSec % 60).padStart(2, '0')})` : '';
      log(state, node, 'ok', `${r.provider === 'text' ? `Read a ${r.languageName} transcript` : `Heard ${r.languageName}${dur}`} and translated it to English${r.provider === 'demo' ? ' · demo audio' : r.provider === 'sarvam' ? ' · Sarvam' : ''}`, { model: r.provider === 'sarvam' ? 'saaras' : r.provider });
      return next;
    }
    case 'ai_step': {
      let run = node;
      if (node.fieldMap) { const m = fieldMapOf(state, node.fieldMap); run = { ...node, output: [...m.fields.map((f) => f.key), 'confidence'], instruction: schemaPrompt(m) }; }
      if (node.catalogue) run = { ...run, instruction: `${run.instruction ?? ''}\n${catalogueText((state.vars.__catalogue as CatalogueItem[]) ?? [])}` };
      const text = node.inputFrom ? String(get(state, node.inputFrom) ?? '') : inputText(state);
      const res = await deps.runAi(run, text, state);
      state.costUsd += res.costUsd;
      state.vars[node.writes ?? node.id] = res.output;
      if (res.needsReview) state.vars.__forceReview = true;
      const what = node.task === 'classify' ? `Understood it as "${res.output.intent ?? 'unknown'}"` : node.task === 'draft' ? 'Drafted a reply' : node.task === 'extract' ? 'Pulled out the key details' : 'Summarised it';
      log(state, node, res.ok ? 'ok' : 'error', `${what}${res.needsReview ? ' (flagged for review: ' + res.stop.replace('_', ' ') + ')' : ''}`, { costUsd: res.costUsd, tokens: res.tokens, model: res.model });
      if (!res.ok && res.stop === 'provider_error') throw new Error(res.notes.at(-1));
      return next;
    }
    case 'branch': {
      const v = String(get(state, node.on) ?? '');
      const to = node.cases?.[v] ?? node.cases?.default ?? next;
      log(state, node, 'ok', `Route: ${v || 'default'} → ${to === 'stop' ? 'stop here' : to}`);
      return to === 'stop' ? 'stop' : to;
    }
    case 'parallel': {
      // Branches really run at the same time. Each must write its own state key; none may pause.
      const branches = (node.branches ?? []).map((b) => byId.get(b)).filter((b): b is GraphNode => !!b);
      for (const b of branches) if (b.kind === 'approval' || b.kind === 'wait') throw new Error('parallel branches cannot pause');
      const t0 = Date.now();
      const results = await Promise.allSettled(branches.map((b) => step({ ...b, next: undefined }, state, deps, byId)));
      const failed = results.findIndex((r) => r.status === 'rejected');
      if (failed >= 0) throw new Error(`branch ${branches[failed].id} failed: ${((results[failed] as PromiseRejectedResult).reason as Error)?.message}`);
      log(state, node, 'ok', `Ran ${branches.length} steps at the same time (${Date.now() - t0} ms)`);
      return next;
    }
    case 'wait': {
      if (!state.resumeAt) { state.resumeAt = deps.now() + (node.seconds ?? 60) * 1000; log(state, node, 'paused', `Waiting ${humanDuration(node.seconds ?? 60)}`); return 'pause_wait'; }
      if (deps.now() < state.resumeAt) return 'pause_wait';
      state.resumeAt = undefined;
      log(state, node, 'ok', 'Wait finished');
      return next;
    }
    case 'approval': {
      const decision = state.vars.__approval as { approved: boolean; text?: string; reason?: string } | undefined;
      if (decision) {
        delete state.vars.__approval;
        if (!decision.approved) { log(state, node, 'denied', `Rejected by a person${decision.reason ? ': ' + decision.reason : ''}`); return 'stop'; }
        if (decision.text !== undefined && node.draftFrom) setPath(state, node.draftFrom, decision.text);
        state.vars.__human = true;
        log(state, node, 'ok', 'Approved by a person');
        return next;
      }
      const draft = String(get(state, node.draftFrom) ?? '');
      if (deps.policy.autonomy >= 2 && !state.vars.__forceReview) { state.vars.__human = false; log(state, node, 'ok', `Auto-approved (autonomy L${deps.policy.autonomy})`); return next; }
      state.approvalId = deps.createApproval(node, draft, state.vars.__forceReview ? 'Flagged by the quality checks' : 'Waiting for your approval', state);
      log(state, node, 'paused', 'Sent to your Approvals inbox');
      return 'pause_approval';
    }
    case 'action': {
      const def = ACTIONS[node.action ?? ''];
      if (!def) throw new Error(`unknown action ${node.action}`);
      const args: Record<string, any> = {};
      for (const [k, v] of Object.entries(node.inputs ?? {})) args[k] = render(v, state);
      // People already in this conversation: the only safe targets once untrusted content was read.
      const participants = ['from', 'cc', 'to', 'reviewer', 'ticketId', 'channel']
        .flatMap((k) => String(state.input[k] ?? '').split(',')).map((s) => s.trim().toLowerCase()).filter(Boolean);
      const d = decide({ action: node.action!, sideEffect: def.sideEffect, args }, { ...deps.policy, tainted: state.tainted, approvedByHuman: state.vars.__human === true, threadParticipants: participants });
      if (d.effect === 'deny') { log(state, node, 'denied', `Blocked by your rules: ${d.reason}`); return 'stop'; }
      if (d.effect === 'approve') {
        const decision = state.vars.__approval as { approved: boolean } | undefined;
        if (decision) { delete state.vars.__approval; if (!decision.approved) { log(state, node, 'denied', 'Rejected by a person'); return 'stop'; } state.vars.__human = true; return node.id; }
        state.approvalId = deps.createApproval(node, String(args.body ?? args.text ?? JSON.stringify(args)), d.reason, state);
        log(state, node, 'paused', `Needs approval: ${d.reason}`);
        return 'pause_approval';
      }
      const idem = node.idempotency ? render(node.idempotency, state) : `${node.id}:${JSON.stringify(args).length}`;
      const result = await deps.doAction(node.action!, args, idem);
      state.vars[node.writes ?? node.id] = result;
      log(state, node, 'ok', `${def.label}${args.to ? ' → ' + args.to : ''}`);
      return next;
    }
    case 'loop': {
      const items = ((get(state, node.over) as unknown[]) ?? []).slice(0, node.maxItems ?? 50);
      const body = byId.get(node.body ?? '');
      for (const item of items) { state.vars.item = item; if (body) await step({ ...body, next: undefined }, state, deps, byId); }
      log(state, node, 'ok', `Handled ${items.length} item${items.length === 1 ? '' : 's'}`);
      return next;
    }
    case 'subflow': {
      // Orchestrator workers: hand the same input to other automations. Each runs on its own, with its own approvals.
      const raw = node.automationId ? [node.automationId] : (get(state, node.targetsFrom) ?? []);
      const targets = (Array.isArray(raw) ? raw : String(raw).split(',')).map(String).map((s) => s.trim()).filter(Boolean).slice(0, 5);
      const depth = Number(state.input.__depth ?? 0);
      if (depth >= MAX_HANDOFF_DEPTH) { log(state, node, 'skipped', 'Not handing off again: this run was itself started by a hand-off'); state.vars[node.writes ?? node.id] = []; return next; }
      if (!targets.length) { log(state, node, 'skipped', 'Nothing to hand off to'); state.vars[node.writes ?? node.id] = []; return next; }
      const input = { ...state.input, __depth: depth + 1 };
      const out: { templateId: string; runId?: string; skipped?: string }[] = deps.handoff ? await deps.handoff(targets, input, state) : targets.map((templateId) => ({ templateId, skipped: 'no hand-off in this environment' }));
      state.vars[node.writes ?? node.id] = out;
      const started = out.filter((o) => o.runId).length;
      log(state, node, 'ok', `Handed off to ${started} of ${targets.length}: ${out.map((o) => o.templateId + (o.skipped ? ` (${o.skipped})` : '')).join(', ')}`);
      return next;
    }
  }
}

function setPath(state: RunState, path: string, value: unknown) {
  const parts = path.split('.');
  const root: any = parts[0] === 'input' ? state.input : state.vars;
  let o = root;
  for (const p of parts.slice(1, -1)) o = o[p] ??= {};
  o[parts.at(-1)!] = value;
}

const humanDuration = (s: number): string => s >= 86400 ? `${Math.round(s / 86400)} day(s)` : s >= 3600 ? `${Math.round(s / 3600)} hour(s)` : s >= 60 ? `${Math.round(s / 60)} minute(s)` : `${s} seconds`;

export const newRunState = (input: Record<string, unknown>): RunState =>
  ({ input, vars: {}, tainted: false, costUsd: 0, credits: 0, steps: [], cursor: null });
