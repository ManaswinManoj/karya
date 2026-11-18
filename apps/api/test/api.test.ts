import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { openDb } from '../src/db.ts';
import { makeServer } from '../src/server.ts';
import { idle, tick } from '../src/runner.ts';

process.env.KARYA_MASTER_KEY ??= 'test-master-key-0123456789abcdef';
const db = openDb(':memory:');
const server = makeServer(db);
let base = '';
before(async () => { await new Promise<void>((r) => server.listen(0, r)); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
after(() => server.close());

function client() {
  let jar = '';
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await fetch(base + path, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(jar ? { cookie: jar } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
    const sc = res.headers.get('set-cookie');
    if (sc) jar = sc.split(';')[0];
    const data = await res.json().catch(() => null);
    return { status: res.status, data };
  };
  return call;
}
const settle = async () => { await tick(db); await idle(); };

const A = client(), B = client();
let wsA = '', autA = '';

test('signup validates input and creates a workspace with trial credits', async () => {
  assert.equal((await A('POST', '/api/auth/signup', { email: 'bad', name: 'x', password: 'longenough', business: 'X' })).status, 400);
  assert.equal((await A('POST', '/api/auth/signup', { email: 'a@a.in', name: 'Asha', password: 'short', business: 'X' })).status, 400);
  assert.equal((await A('POST', '/api/auth/signup', { email: 'asha@sharmadental.in', name: 'Asha', password: 'correct horse', business: 'Sharma Dental' })).status, 200);
  const me = await A('GET', '/api/me');
  assert.equal(me.data.workspace.name, 'Sharma Dental');
  assert.equal(me.data.credits, 300);
  assert.equal(me.data.user.is_admin, 1, 'first user is platform admin');
  wsA = me.data.workspace.id;
  assert.equal((await B('POST', '/api/auth/signup', { email: 'ravi@ravitours.in', name: 'Ravi', password: 'another pass', business: 'Ravi Tours' })).status, 200);
  assert.equal((await A('POST', '/api/auth/signup', { email: 'asha@sharmadental.in', name: 'A', password: 'correct horse', business: 'Y' })).status, 409);
});

test('login rejects a wrong password and unauthenticated calls get 401', async () => {
  const C = client();
  assert.equal((await C('POST', '/api/auth/login', { email: 'asha@sharmadental.in', password: 'wrong pass' })).status, 401);
  assert.equal((await C('GET', '/api/me')).status, 401);
  assert.equal((await C('POST', '/api/auth/login', { email: 'asha@sharmadental.in', password: 'correct horse' })).status, 200);
  assert.equal((await C('GET', '/api/me')).status, 200);
});

test('brand scan from pasted text builds a brand card and a sample reply', async () => {
  const r = await A('POST', '/api/brand/scan', { text: 'Sharma Dental Clinic, Andheri. Open Mon-Sat 10am-8pm. Cleaning Rs 1500, root canal Rs 6000. Call 98200 12345.' });
  assert.equal(r.data.ok, true);
  assert.ok(r.data.brand.facts.length > 0);
  assert.match(r.data.sampleReply, /Team Sharma/);
  assert.equal((await A('GET', '/api/knowledge')).data.length, 1);
});

test('install, run, approve with an edit, then the message is sent once', async () => {
  const tpls = (await A('GET', '/api/templates')).data.templates;
  assert.equal(tpls.length, 51);
  const t = tpls.find((x: any) => x.pattern === 'respond');
  const inst = await A('POST', '/api/automations', { templateId: t.id });
  autA = inst.data.id;
  const run = await A('POST', `/api/automations/${autA}/run`, { input: { id: 'm1', from: 'patient@gmail.com', subject: 'Price?', text: 'Hi, how much is a cleaning? Can I come Saturday?' } });
  assert.ok(run.data.runId);
  await settle();
  const aps = (await A('GET', '/api/approvals')).data;
  assert.equal(aps.length, 1);
  assert.ok(aps[0].context.consequence.length > 0);
  const edited = aps[0].draft + '\n\nSee you soon!';
  const dec = await A('POST', `/api/approvals/${aps[0].id}/approve`, { text: edited });
  assert.equal(dec.status, 200);
  await settle();
  const detail = (await A('GET', `/api/runs/${run.data.runId}`)).data;
  assert.equal(detail.status, 'done');
  assert.equal(detail.outbox.length, 1);
  assert.match(detail.outbox[0].body, /See you soon!/);
  const me = (await A('GET', '/api/me')).data;
  assert.ok(me.credits < 300, 'credits were debited');
  const ins = (await A('GET', '/api/insights')).data;
  assert.equal(ins.completed, 1);
  assert.equal(ins.editRate, 100);
});

test('rejecting an approval stops the run and nothing is sent', async () => {
  const run = await A('POST', `/api/automations/${autA}/run`, { input: { id: 'm2', from: 'x@y.com', text: 'Do you do braces?' } });
  await settle();
  const ap = (await A('GET', '/api/approvals')).data[0];
  await A('POST', `/api/approvals/${ap.id}/reject`, { reason: 'Wrong facts' });
  await settle();
  const d = (await A('GET', `/api/runs/${run.data.runId}`)).data;
  assert.notEqual(d.status, 'done');
  assert.equal(d.outbox.length, 0);
});

test('tenant isolation: workspace B cannot see or touch anything of A', async () => {
  const runs = (await A('GET', '/api/runs')).data;
  assert.ok(runs.length >= 2);
  assert.equal((await B('GET', `/api/automations/${autA}`)).status, 404);
  assert.equal((await B('POST', `/api/automations/${autA}/run`, { input: {} })).status, 404);
  assert.equal((await B('GET', `/api/runs/${runs[0].id}`)).status, 404);
  assert.equal((await B('PATCH', `/api/automations/${autA}`, { status: 'paused' })).status, 404);
  assert.equal((await B('GET', '/api/runs')).data.length, 0);
  assert.equal((await B('GET', '/api/approvals')).data.length, 0);
  assert.equal((await B('GET', '/api/knowledge')).data.length, 0);
  assert.equal((await B('GET', '/api/knowledge/search?q=cleaning')).data.length, 0);
  // B's attempt to delete A's knowledge does nothing
  const docA = (await A('GET', '/api/knowledge')).data[0].id;
  await B('DELETE', `/api/knowledge/${docA}`);
  assert.equal((await A('GET', '/api/knowledge')).data.length, 1);
  // B is not an admin
  assert.equal((await B('GET', '/api/admin/overview')).status, 403);
  assert.equal((await A('GET', '/api/admin/overview')).status, 200);
});

test('BYOK keys are validated, stored encrypted and never returned', async () => {
  assert.equal((await A('POST', '/api/byok', { provider: 'openai', key: 'nope' })).status, 400);
  const r = await A('POST', '/api/byok', { provider: 'anthropic', key: 'sk-ant-test-1234567890abcd' });
  assert.equal(r.data.last4, 'abcd');
  const row = db.prepare('SELECT key_enc FROM byok_keys WHERE workspace_id = ?').get(wsA) as any;
  assert.ok(!row.key_enc.includes('sk-ant'), 'key is encrypted at rest');
  const list = (await A('GET', '/api/byok')).data;
  assert.equal(JSON.stringify(list).includes('sk-ant'), false);
  await A('DELETE', '/api/byok/anthropic');
});

test('connections: API-key app is encrypted; demo OAuth connects', async () => {
  assert.equal((await A('POST', '/api/connections/firecrawl', { key: 'fc-short' })).status, 200);
  assert.equal((await A('POST', '/api/connections/gmail', { account: 'asha@sharmadental.in' })).data.label, 'asha@sharmadental.in');
  const list = (await A('GET', '/api/connections')).data;
  assert.ok(list.find((p: any) => p.id === 'gmail').connection);
  assert.equal(JSON.stringify(list).includes('fc-short'), false);
  assert.equal((await A('POST', '/api/connections/not-a-thing', {})).status, 404);
});

test('autonomy guard: auto-send needs a track record unless overridden', async () => {
  assert.equal((await A('PATCH', `/api/automations/${autA}`, { autonomy: 2 })).status, 409);
  assert.equal((await A('PATCH', `/api/automations/${autA}`, { autonomy: 2, override: true })).data.autonomy, 2);
  const run = await A('POST', `/api/automations/${autA}/run`, { input: { id: 'm3', from: 'p@q.com', text: 'What is the price of a cleaning?' } });
  await settle();
  const d = (await A('GET', `/api/runs/${run.data.runId}`)).data;
  assert.equal(d.status, 'done');
  assert.equal(d.outbox.length, 1);
  // A vague message is low-confidence, so it is still held for a human even on auto-send.
  const vague = await A('POST', `/api/automations/${autA}/run`, { input: { id: 'm4', from: 'p@q.com', text: 'hmm ok' } });
  await settle();
  assert.equal((await A('GET', `/api/runs/${vague.data.runId}`)).data.status, 'waiting_approval');
  await A('PATCH', `/api/automations/${autA}`, { autonomy: 0 });
});

test('plan limits: trial allows 3 active automations', async () => {
  const tpls = (await B('GET', '/api/templates')).data.templates;
  for (const t of tpls.slice(0, 3)) assert.equal((await B('POST', '/api/automations', { templateId: t.id })).status, 200);
  const r = await B('POST', '/api/automations', { templateId: tpls[3].id });
  assert.equal(r.status, 402);
  assert.match(r.data.error, /upgrade/);
});

test('webhooks need the right secret', async () => {
  const det = (await A('GET', `/api/automations/${autA}`)).data;
  const bad = await fetch(`${base}/hooks/${autA}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-karya-secret': 'wrong' }, body: '{}' });
  assert.equal(bad.status, 401);
  const good = await fetch(`${base}/hooks/${autA}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-karya-secret': det.webhookSecret }, body: JSON.stringify({ id: 'w1', from: 'h@k.com', text: 'Hello, are you open Sunday?' }) });
  assert.equal(good.status, 200);
  await settle();
});

test('MCP: key scoped to its workspace; trial plan blocked; starter can read', async () => {
  const k = (await A('POST', '/api/apikeys', { label: 'Claude' })).data.key;
  const rpc = (ws: string, method: string, params: unknown = {}, key = k) => fetch(`${base}/mcp/${ws}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }).then(async (r) => ({ status: r.status, data: await r.json() }));
  assert.equal((await rpc(wsA, 'tools/list')).status, 403, 'trial has no MCP');
  await A('POST', '/api/billing/plan', { plan: 'starter' });
  const tools = (await rpc(wsA, 'tools/list')).data.result.tools.map((t: any) => t.name);
  assert.ok(tools.includes('search_knowledge') && !tools.includes('run_automation'));
  const s = await rpc(wsA, 'tools/call', { name: 'search_knowledge', arguments: { query: 'cleaning price' } });
  assert.match(s.data.result.content[0].text, /1500/);
  const meB = (await B('GET', '/api/me')).data;
  assert.equal((await rpc(meB.workspace.id, 'tools/list')).status, 401, "A's key does not open B's workspace");
  await A('POST', '/api/billing/plan', { plan: 'growth' });
  const r = await rpc(wsA, 'tools/call', { name: 'run_automation', arguments: { automation_id: autA, input: { id: 'mcp1', from: 'z@z.com', text: 'Price of root canal?' } } });
  assert.match(r.data.result.content[0].text, /runId/);
  await settle();
});

test('A2A agent card lists active skills', async () => {
  const card = await fetch(`${base}/a2a/${wsA}/agent-card.json`).then((r) => r.json());
  assert.match(card.name, /Sharma Dental/);
  assert.ok(card.skills.length >= 1);
});

test('brand brain learns a sign-off after repeated edits and can revert', async () => {
  for (let i = 0; i < 3; i++) {
    await A('POST', `/api/automations/${autA}/run`, { input: { id: `s${i}`, from: `c${i}@x.com`, text: 'Can I book a cleaning?' } });
    await settle();
    const ap = (await A('GET', '/api/approvals')).data.find((a: any) => a.context.editable);
    const changed = ap.draft.replace(/Team Sharma\s*$/m, 'Warm regards,\nDr. Asha');
    await A('POST', `/api/approvals/${ap.id}/approve`, { text: changed });
    await settle();
  }
  const b = (await A('GET', '/api/brand')).data;
  assert.ok(b.candidates.some((c: any) => c.status === 'active'), 'a learned rule became active');
  assert.ok(b.history.length >= 3);
  const reverted = await A('POST', `/api/brand/revert/${b.history.at(-1).version}`);
  assert.equal(reverted.status, 200);
});

test('security headers and body checks', async () => {
  const r = await fetch(`${base}/api/me`);
  assert.equal(r.headers.get('x-frame-options'), 'DENY');
  assert.ok(r.headers.get('content-security-policy'));
  const big = await A('POST', '/api/knowledge', { title: 'x', text: 'a'.repeat(1_100_000) });
  assert.equal(big.status, 413);
  const nonJson = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: 'hi' });
  assert.equal(nonJson.status, 415);
});
