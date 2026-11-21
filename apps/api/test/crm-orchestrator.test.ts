import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';

process.env.KARYA_MASTER_KEY ??= 'test-master-key-0123456789abcdef';
process.env.KARYA_FILES = '/tmp/karya-test-files-crm';
process.env.ZOHO_CLIENT_ID = 'zid'; process.env.ZOHO_CLIENT_SECRET = 'zsecret'; process.env.KARYA_PUBLIC_URL = 'https://karya.example.in';
delete process.env.SARVAM_API_KEY;
const { openDb } = await import('../src/db.ts');
const { makeServer } = await import('../src/server.ts');
const { idle, tick } = await import('../src/runner.ts');
const { setCrmFetch } = await import('../../../packages/core/src/index.ts');

const db = openDb(':memory:');
const server = makeServer(db);
let base = '';
before(async () => { await new Promise<void>((r) => server.listen(0, r)); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
after(() => server.close());
const settle = async () => { for (let i = 0; i < 3; i++) { await tick(db); await idle(); } };

function client() {
  let jar = '';
  return async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const raw = body instanceof Buffer;
    const res = await fetch(base + path, { method, redirect: 'manual', headers: { ...(body && !raw ? { 'content-type': 'application/json' } : {}), ...(jar ? { cookie: jar } : {}), ...headers }, body: raw ? new Uint8Array(body) : body ? JSON.stringify(body) : undefined });
    const sc = res.headers.get('set-cookie'); if (sc) jar = sc.split(';')[0];
    const ct = res.headers.get('content-type') ?? '';
    return { status: res.status, data: ct.includes('json') ? await res.json() : null, location: res.headers.get('location') ?? '' };
  };
}
const A = client();
const zohoCalls: { method: string; url: string; body: string }[] = [];
setCrmFetch(async (input: any, init: any = {}) => {
  const url = String(input), method = init.method ?? 'GET', body = init.body ? String(init.body) : '';
  zohoCalls.push({ method, url, body });
  const json = (status: number, j?: unknown) => new Response(j === undefined ? null : JSON.stringify(j), { status, headers: { 'content-type': 'application/json' } });
  if (url === 'https://accounts.zoho.in/oauth/v2/token') return json(200, { access_token: 'at-plaintext-access', refresh_token: 'rt-plaintext-refresh', api_domain: 'https://www.zohoapis.in', expires_in: 3600 });
  if (url.includes('/settings/fields')) return json(200, { fields: [
    { api_name: 'Last_Name', field_label: 'Last Name', data_type: 'text', system_mandatory: true }, { api_name: 'Company', field_label: 'Company', data_type: 'text', system_mandatory: true },
    { api_name: 'Mobile', field_label: 'Mobile', data_type: 'phone' }, { api_name: 'City', field_label: 'City', data_type: 'text' },
    { api_name: 'Lead_Status', field_label: 'Lead Status', data_type: 'picklist', pick_list_values: [{ actual_value: 'Contacted' }, { actual_value: 'Pre-Qualified' }] },
  ] });
  if (url.includes('/Leads/search')) return json(204);
  if (method === 'POST' && url.endsWith('/crm/v8/Leads')) return json(201, { data: [{ code: 'SUCCESS', status: 'success', details: { id: '9001' } }] });
  return json(404, { message: 'unexpected ' + url });
});

test('Zoho sign-in: start redirects to Zoho with a one-time state; callback stores encrypted tokens', async () => {
  await A('POST', '/api/auth/signup', { email: 'r@realty.in', name: 'Ravi', password: 'long password', business: 'Ravi Realty' });
  const conns = (await A('GET', '/api/connections')).data;
  assert.equal(conns.find((p: any) => p.id === 'zoho_crm').oauthReady, true);
  assert.equal((await A('POST', '/api/connections/zoho_crm', {})).status, 400, 'no demo connection once real sign-in is set up');
  const start = await A('GET', '/api/oauth/zoho_crm/start');
  assert.equal(start.status, 302);
  const u = new URL(start.location);
  assert.equal(u.host, 'accounts.zoho.com');
  assert.equal(u.searchParams.get('redirect_uri'), 'https://karya.example.in/api/oauth/zoho_crm/callback');
  const state = u.searchParams.get('state')!;
  const cb = await A('GET', `/api/oauth/zoho_crm/callback?code=abc&state=${state}&accounts-server=${encodeURIComponent('https://accounts.zoho.in')}&location=in`);
  assert.equal(cb.location, '/app/connections?connected=zoho_crm');
  const again = await A('GET', `/api/oauth/zoho_crm/callback?code=abc&state=${state}`);
  assert.match(decodeURIComponent(again.location), /expired/, 'a sign-in link works only once');
  const row = db.prepare("SELECT secret_enc, demo, label FROM connections WHERE provider = 'zoho_crm'").get() as any;
  assert.equal(row.demo, 0); assert.equal(row.label, 'Zoho CRM (in)');
  assert.ok(!row.secret_enc.includes('plaintext'), 'tokens are encrypted at rest');
  const bad = await A('GET', `/api/oauth/zoho_crm/callback?code=x&state=forged`);
  assert.match(decodeURIComponent(bad.location), /expired/);
});

test('voice note → live Zoho: field import from Zoho, then the approved lead is created in Zoho', async () => {
  await A('POST', '/api/billing/plan', { plan: 'growth' });
  const aut = (await A('POST', '/api/automations', { templateId: 'voice-to-crm' })).data.id;
  const cf = (await A('GET', `/api/automations/${aut}/crm-fields`)).data;
  assert.equal(cf.source, 'live');
  assert.deepEqual(cf.suggested, { name: 'Last_Name', phone: 'Mobile', location: 'City' });
  const map = (await A('GET', `/api/automations/${aut}`)).data.fieldMap;
  for (const f of map.fields) f.crmField = cf.suggested[f.key] ?? f.crmField;
  map.constants = { Company: 'Individual', Lead_Source: 'Voice Note' };
  map.stageField = 'Lead_Status'; map.defaultStage = 'Contacted'; map.stages = [{ field: 'timeline', op: 'eq', value: 'This month', stage: 'Pre-Qualified' }];
  assert.equal((await A('PATCH', `/api/automations/${aut}`, { fieldMap: map })).status, 200);
  const up = await A('POST', `/api/automations/${aut}/audio?demo=ta`, Buffer.from('OggS voice'), { 'content-type': 'audio/ogg' });
  await settle();
  const ap = (await A('GET', '/api/approvals')).data[0];
  assert.match(ap.context.consequence, /Save a lead to Zoho CRM \(stage: Pre-Qualified\)/);
  await A('POST', `/api/approvals/${ap.id}/approve`, {});
  await settle();
  const run = (await A('GET', `/api/runs/${up.data.runId}`)).data;
  assert.equal(run.status, 'done', JSON.stringify(run.steps.at(-1)));
  const post = zohoCalls.find((c) => c.method === 'POST' && c.url === 'https://www.zohoapis.in/crm/v8/Leads')!;
  const rec = JSON.parse(post.body).data[0];
  assert.equal(rec.Last_Name, 'Karthik'); assert.equal(rec.Mobile, '+919840012345'); assert.equal(rec.City, 'Anna Nagar');
  assert.equal(rec.Company, 'Individual'); assert.equal(rec.Lead_Source, 'Voice Note'); assert.equal(rec.Lead_Status, 'Pre-Qualified');
  assert.match(rec.Description, /Voice note \(Tamil\): வணக்கம்/);
  assert.ok(zohoCalls.some((c) => c.url.includes('/Leads/search?phone=%2B919840012345')), 'checked for an existing lead first');
  assert.match(run.outbox[0].to_addr, /Zoho CRM \(in\) · Leads #9001/);
});

test('orchestrator hands one message to the right installed automations, each as its own run', async () => {
  const B = client();
  await B('POST', '/api/auth/signup', { email: 'm@shop.in', name: 'Meera', password: 'long password', business: 'Meera Electronics' });
  await B('POST', '/api/billing/plan', { plan: 'growth' });
  const orch = (await B('POST', '/api/automations', { templateId: 'orchestrator' })).data.id;
  for (const t of ['proposal-generator', 'appointment-scheduler', 'review-manager']) await B('POST', '/api/automations', { templateId: t });
  const det = (await B('GET', `/api/automations/${orch}`)).data;
  const r = await fetch(`${base}/hooks/${orch}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-karya-secret': det.webhookSecret }, body: JSON.stringify({ id: 'm1', from: 'meera@customer.in', text: 'Please send a quote for 3 laptops and book a demo next week.' }) }).then((x) => x.json());
  await settle();
  const parent = (await B('GET', `/api/runs/${r.runId}`)).data;
  assert.equal(parent.status, 'done');
  assert.match(parent.steps.find((s: any) => s.node === 'work').note, /Handed off to 2 of 2/);
  const runs = (await B('GET', '/api/runs')).data.map((x: any) => x.automation);
  assert.ok(runs.includes('Proposal Generator') && runs.includes('Appointment Scheduler'));
  assert.ok(!runs.includes('Review Manager'));
  const child = db.prepare("SELECT state FROM runs WHERE automation_id != ? AND state LIKE '%parentRun%' LIMIT 1").get(orch) as any;
  assert.equal(JSON.parse(child.state).input.__depth, 1);
});
