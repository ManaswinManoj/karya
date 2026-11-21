import { test } from 'node:test';
import assert from 'node:assert/strict';
import { executeGraph, newRunState, runAiStep, templateById, type Graph, type BrandProfile, type EngineDeps } from '../src/index.ts';

const brand: BrandProfile = { businessName: 'Acme', voice: 'Warm', language: 'english', signoff: 'Team Acme', banned: [], rules: [], facts: [], examples: [] };
const deps = (over: Partial<EngineDeps> = {}): EngineDeps => ({
  runAi: (node, input) => runAiStep(node, { brand, knowledge: [], memory: '', input, keys: {} }),
  doAction: async () => ({ ok: true }), createApproval: () => 'ap',
  policy: { tenant: { maxDiscount: 10, allowedDomains: [] }, autonomy: 0 }, save: () => {}, now: () => Date.now(), ...over,
});

test('parallel branches really run at the same time', async () => {
  const g: Graph = { start: 'p', nodes: [
    { id: 'p', kind: 'parallel', branches: ['a', 'b', 'c'] },
    { id: 'a', kind: 'action', action: 'notify.owner', inputs: { text: 'a' }, writes: 'a' },
    { id: 'b', kind: 'action', action: 'notify.owner', inputs: { text: 'b' }, writes: 'b' },
    { id: 'c', kind: 'action', action: 'notify.owner', inputs: { text: 'c' }, writes: 'c' },
  ] };
  let live = 0, peak = 0;
  const state = newRunState({});
  const t0 = Date.now();
  const r = await executeGraph(g, state, deps({ doAction: async () => { live++; peak = Math.max(peak, live); await new Promise((res) => setTimeout(res, 80)); live--; return { ok: true }; } }));
  assert.equal(r.status, 'done');
  assert.equal(peak, 3, 'all three branches were in flight together');
  assert.ok(Date.now() - t0 < 200, `took ${Date.now() - t0} ms; sequential would be 240+`);
  assert.match(state.steps.at(-1)!.note, /at the same time/);
});

test('parallel: a failing branch fails the step with its name; pausing branches are refused', async () => {
  const g: Graph = { start: 'p', nodes: [
    { id: 'p', kind: 'parallel', branches: ['a', 'b'] },
    { id: 'a', kind: 'action', action: 'notify.owner', inputs: {} }, { id: 'b', kind: 'action', action: 'notify.owner', inputs: {} },
  ] };
  const r = await executeGraph(g, newRunState({}), deps({ doAction: async (_n, _a, k) => { if (k.includes('b')) throw new Error('boom'); return {}; } }));
  assert.equal(r.status, 'failed');
  const g2: Graph = { start: 'p', nodes: [{ id: 'p', kind: 'parallel', branches: ['w'] }, { id: 'w', kind: 'wait', seconds: 5 }] };
  const s2 = newRunState({});
  assert.equal((await executeGraph(g2, s2, deps())).status, 'failed');
  assert.match(s2.steps.at(-1)!.note, /cannot pause/);
});

test('orchestrator plans from the installed automations only, and hands off to each', async () => {
  const t = templateById('orchestrator')!;
  const state = newRunState(t.sample);
  state.vars.__catalogue = [
    { id: 'proposal-generator', name: 'Proposal Generator', outcome: 'Turn a call or brief into a ready proposal' },
    { id: 'appointment-scheduler', name: 'Appointment Scheduler', outcome: 'Book appointments from messages' },
    { id: 'invoice-automation', name: 'Invoice Automation', outcome: 'Create and send invoices' },
    { id: 'review-manager', name: 'Review Manager', outcome: 'Reply to reviews' },
  ];
  const calls: any[] = [];
  const r = await executeGraph(t.graph, state, deps({ handoff: async (ids, input) => { calls.push({ ids, input }); return ids.map((templateId) => ({ templateId, runId: 'run_' + templateId })); } }));
  assert.equal(r.status, 'done');
  assert.deepEqual([...calls[0].ids].sort(), ['appointment-scheduler', 'invoice-automation', 'proposal-generator']);
  assert.equal(calls[0].input.__depth, 1);
  assert.ok(!calls[0].ids.includes('review-manager'));
});

test('orchestrator: invented targets are dropped, and a hand-off never hands off again', async () => {
  const t = templateById('orchestrator')!;
  const s = newRunState({ text: 'quote please' });
  s.vars.__catalogue = [{ id: 'proposal-generator', name: 'Proposal Generator', outcome: 'quotes' }];
  let asked: string[] = [];
  await executeGraph(t.graph, s, deps({
    runAi: async (node) => ({ ok: true, output: node.id === 'plan' ? { targets: ['proposal-generator', 'delete-everything'], why: 'x', confidence: 0.9 } : {}, costUsd: 0, tokens: 0, model: 'test', turns: 1, stop: 'done', needsReview: false, notes: [] }),
    handoff: async (ids) => { asked = ids; return ids.map((templateId) => ({ templateId, runId: 'r' })); },
  }));
  assert.deepEqual(asked, ['proposal-generator']);
  const deep = newRunState({ text: 'quote please', __depth: 2 });
  deep.vars.__catalogue = s.vars.__catalogue;
  let called = false;
  await executeGraph(t.graph, deep, deps({ handoff: async () => { called = true; return []; } }));
  assert.equal(called, false);
  assert.ok(deep.steps.some((x) => /Not handing off again/.test(x.note)));
});
