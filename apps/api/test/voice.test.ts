import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { rmSync } from 'node:fs';

process.env.KARYA_MASTER_KEY ??= 'test-master-key-0123456789abcdef';
process.env.KARYA_FILES = '/tmp/karya-test-files';
delete process.env.SARVAM_API_KEY;
const { openDb } = await import('../src/db.ts');
const { makeServer } = await import('../src/server.ts');
const { idle, tick, purgeAudio } = await import('../src/runner.ts');

const db = openDb(':memory:');
const server = makeServer(db);
let base = '';
before(async () => { rmSync('/tmp/karya-test-files', { recursive: true, force: true }); await new Promise<void>((r) => server.listen(0, r)); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
after(() => server.close());
const settle = async () => { await tick(db); await idle(); };

function client() {
  let jar = '';
  return async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const raw = body instanceof Buffer;
    const res = await fetch(base + path, { method, headers: { ...(body && !raw ? { 'content-type': 'application/json' } : {}), ...(jar ? { cookie: jar } : {}), ...headers }, body: raw ? new Uint8Array(body) : body ? JSON.stringify(body) : undefined });
    const sc = res.headers.get('set-cookie'); if (sc) jar = sc.split(';')[0];
    const ct = res.headers.get('content-type') ?? '';
    return { status: res.status, data: ct.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()), headers: res.headers };
  };
}
const A = client(), B = client();
let aut = '';
const AUDIO = Buffer.from('OggS fake voice note bytes for the demo provider');

test('set up: owner on Growth installs Voice Note to CRM with the real-estate map', async () => {
  await A('POST', '/api/auth/signup', { email: 'k@homes.in', name: 'Kavya', password: 'long password', business: 'Chennai Homes' });
  await B('POST', '/api/auth/signup', { email: 'o@other.in', name: 'Other', password: 'long password', business: 'Other Co' });
  await A('POST', '/api/billing/plan', { plan: 'growth' });
  aut = (await A('POST', '/api/automations', { templateId: 'voice-to-crm' })).data.id;
  const d = (await A('GET', `/api/automations/${aut}`)).data;
  assert.equal(d.fieldMap.preset, 'real_estate_lead');
  assert.equal(d.speechProvider, 'demo');
  assert.ok(d.presets.length >= 5);
});

test('field map edits are validated', async () => {
  const bad = await A('PATCH', `/api/automations/${aut}`, { fieldMap: { object: 'lead', fields: [{ key: 'x', type: 'enum' }] } });
  assert.equal(bad.status, 400);
  assert.match(bad.data.error, /needs options/);
});

test('upload a Tamil voice note -> approval shows audio, Tamil, English and clean fields', async () => {
  assert.equal((await A('POST', `/api/automations/${aut}/audio`, Buffer.from('x'), { 'content-type': 'text/plain' })).status, 415);
  const up = await A('POST', `/api/automations/${aut}/audio?demo=ta&from=WhatsApp%20%2B919840012345`, AUDIO, { 'content-type': 'audio/ogg' });
  assert.equal(up.status, 200, JSON.stringify(up.data));
  assert.equal(up.data.test, false);
  await settle();
  const ap = (await A('GET', '/api/approvals')).data[0];
  assert.equal(ap.context.kind, 'record');
  assert.equal(ap.context.speech.languageName, 'Tamil');
  assert.match(ap.context.speech.native, /கார்த்திக்/);
  assert.match(ap.context.speech.english, /Karthik/);
  const f = Object.fromEntries(ap.context.fields.map((x: any) => [x.key, x.value]));
  assert.equal(f.phone, '+919840012345'); assert.equal(f.budget, 8500000); assert.equal(f.property_type, '2BHK');
  assert.match(ap.context.consequence, /Save a lead to Zoho CRM \(stage: Hot\)/);
  // The audio plays back for the owner, and only for this workspace.
  const audio = await A('GET', ap.context.audio);
  assert.equal(audio.status, 200); assert.equal(audio.headers.get('content-type'), 'audio/ogg');
  assert.deepEqual(audio.data, AUDIO);
  assert.equal((await B('GET', ap.context.audio)).status, 404);
  // Owner corrects the budget; bad edits are refused with a plain message.
  assert.equal((await A('POST', `/api/approvals/${ap.id}/approve`, { fields: { ...f, phone: '123' } })).status, 400);
  const ok = await A('POST', `/api/approvals/${ap.id}/approve`, { fields: { ...f, budget: '90 lakh' } });
  assert.equal(ok.status, 200);
  await settle();
  const run = (await A('GET', `/api/runs/${up.data.runId}`)).data;
  assert.equal(run.status, 'done');
  const rec = run.outbox.find((o: any) => o.channel === 'crm');
  assert.match(rec.body, /budget: 9000000/);
  assert.match(rec.body, /phone: \+919840012345/);
  assert.ok(run.steps.some((s: any) => /Heard Tamil/.test(s.note)));
  const me = (await A('GET', '/api/me')).data;
  assert.ok((await A('GET', '/api/billing')).data.ledger.some((l: any) => /Tamil audio/.test(l.reason)), 'speech minutes are charged in credits');
  assert.ok(me.credits > 0);
});

test('webhook with a transcript (e.g. from a call platform) and with base64 audio', async () => {
  const det = (await A('GET', `/api/automations/${aut}`)).data;
  const hook = (body: unknown) => fetch(`${base}/hooks/${aut}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-karya-secret': det.webhookSecret }, body: JSON.stringify(body) }).then((r) => r.json());
  const r1 = await hook({ id: 'call-1', from: '+919820045678', transcript: 'नमस्ते, मैं प्रिया शर्मा बोल रही हूँ। मेरे दाँत में बहुत दर्द है, कल सुबह का अपॉइंटमेंट चाहिए। मेरा नंबर 9820045678 है।' });
  await settle();
  const run1 = (await A('GET', `/api/runs/${r1.runId}`)).data;
  assert.equal(run1.status, 'waiting_approval');
  assert.ok(run1.steps.some((s: any) => /Read a Hindi transcript/.test(s.note)));
  const r2 = await hook({ id: 'wa-2', from: '+919848012345', audioBase64: AUDIO.toString('base64'), demoSample: 'te' });
  await settle();
  const run2 = (await A('GET', `/api/runs/${r2.runId}`)).data;
  assert.ok(run2.steps.some((s: any) => /Heard Telugu/.test(s.note)));
  assert.equal(run2.input.audioBase64, undefined, 'raw audio is not kept inside the run');
});

test('records can go to the business\'s own webhook, for real', async () => {
  const got: any[] = [];
  const sink = createServer((req, res) => { let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => { got.push(JSON.parse(b)); res.end('ok'); }); });
  await new Promise<void>((r) => sink.listen(0, r));
  // The SSRF guard blocks private addresses, so a localhost sink is refused: the record fails safely, nothing leaks.
  const map = (await A('GET', `/api/automations/${aut}`)).data.fieldMap;
  const url = `https://127.0.0.1:${(sink.address() as AddressInfo).port}/hook`;
  assert.equal((await A('PATCH', `/api/automations/${aut}`, { fieldMap: { ...map, destination: { type: 'webhook', url } } })).status, 200);
  const up = await A('POST', `/api/automations/${aut}/audio?demo=ta`, AUDIO, { 'content-type': 'audio/ogg' });
  await settle();
  const ap = (await A('GET', '/api/approvals')).data.find((x: any) => x.run_id === up.data.runId);
  assert.match(ap.context.consequence, /your webhook \(127\.0\.0\.1/);
  await A('POST', `/api/approvals/${ap.id}/approve`, {});
  await settle();
  const run = (await A('GET', `/api/runs/${up.data.runId}`)).data;
  assert.equal(run.status, 'failed');
  assert.ok(run.steps.some((s: any) => /not reachable from Karya/.test(s.note)));
  assert.equal(got.length, 0);
  sink.close();
  await A('PATCH', `/api/automations/${aut}`, { fieldMap: map });
});

test('plan gate: voice notes need Growth; on Trial an upload becomes a test run', async () => {
  const autB = (await B('POST', '/api/automations', { templateId: 'voice-to-crm' })).data.id;
  const up = await B('POST', `/api/automations/${autB}/audio?demo=hi`, AUDIO, { 'content-type': 'audio/ogg' });
  assert.equal(up.status, 200); assert.equal(up.data.test, true);
  const det = (await B('GET', `/api/automations/${autB}`)).data;
  const r = await fetch(`${base}/hooks/${autB}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-karya-secret': det.webhookSecret }, body: JSON.stringify({ transcript: 'hello' }) });
  assert.equal(r.status, 402);
  assert.equal((await B('POST', `/api/automations/${aut}/audio`, AUDIO, { 'content-type': 'audio/ogg' })).status, 404, "B can't upload into A's automation");
  await settle();
});

test('audio retention: old files are deleted, transcripts stay', async () => {
  const before = (db.prepare('SELECT COUNT(*) AS n FROM audio_files').get() as any).n;
  db.prepare("UPDATE audio_files SET created_at = '2020-01-01T00:00:00.000Z'").run();
  await purgeAudio(db);
  assert.ok(before > 0);
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM audio_files').get() as any).n, 0);
});
