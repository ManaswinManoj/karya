import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES, CATEGORIES, executeGraph, newRunState, runAiStep, ACTIONS, PROVIDERS, type BrandProfile } from '../src/index.ts';

const brand: BrandProfile = { businessName: 'Acme', voice: 'Warm', language: 'english', signoff: 'Team Acme', banned: [], rules: [], facts: [], examples: [] };

test('there are 51 templates, numbered 1..51, in the 8 categories', () => {
  assert.equal(TEMPLATES.length, 51);
  assert.deepEqual(TEMPLATES.map((t) => t.num), Array.from({ length: 51 }, (_, i) => i + 1));
  for (const t of TEMPLATES) assert.ok(CATEGORIES.includes(t.category), t.id);
  assert.equal(new Set(TEMPLATES.map((t) => t.id)).size, 51);
});

test('every template uses known actions and providers', () => {
  const providers = new Set(PROVIDERS.map((p) => p.id));
  for (const t of TEMPLATES) {
    for (const p of t.providers) assert.ok(providers.has(p), `${t.id}: unknown provider ${p}`);
    for (const n of t.graph.nodes) if (n.kind === 'action') assert.ok(ACTIONS[n.action!], `${t.id}: unknown action ${n.action}`);
    const ids = new Set(t.graph.nodes.map((n) => n.id));
    for (const n of t.graph.nodes) for (const to of [n.next, ...Object.values(n.cases ?? {}), ...(n.branches ?? []), n.body].filter(Boolean))
      assert.ok(to === 'stop' || ids.has(to!), `${t.id}: ${n.id} points to missing node ${to}`);
  }
});

test('every template runs its sample end to end in demo mode', async () => {
  for (const t of TEMPLATES) {
    const sent: unknown[] = [];
    const state = newRunState(t.sample);
    let r = await executeGraph(t.graph, state, {
      runAi: (node, input) => runAiStep(node, { brand, knowledge: [], memory: '', input, keys: {} }),
      doAction: async (name, args) => { sent.push({ name, args }); return { ok: true }; },
      createApproval: () => 'ap',
      policy: { tenant: { maxDiscount: 10, allowedDomains: [] }, autonomy: 0 },
      save: () => {}, now: () => Date.now(),
    });
    // Approve everything that pauses, and fast-forward waits, until the run settles.
    for (let i = 0; i < 6 && (r.status === 'waiting_approval' || r.status === 'waiting'); i++) {
      if (r.status === 'waiting_approval') state.vars.__approval = { approved: true };
      if (r.status === 'waiting') state.resumeAt = 1;
      r = await executeGraph(t.graph, state, {
        runAi: (node, input) => runAiStep(node, { brand, knowledge: [], memory: '', input, keys: {} }),
        doAction: async (name, args) => { sent.push({ name, args }); return { ok: true }; },
        createApproval: () => 'ap',
        policy: { tenant: { maxDiscount: 10, allowedDomains: [] }, autonomy: 0 },
        save: () => {}, now: () => Date.now(),
      });
    }
    assert.ok(['done', 'stopped'].includes(r.status), `${t.id} ended as ${r.status}: ${state.steps.map((s) => s.note).join(' | ')}`);
    if (t.pattern !== 'monitor' || (t.sample as any).previous !== (t.sample as any).current) assert.ok(sent.length > 0, `${t.id} did nothing`);
  }
});
