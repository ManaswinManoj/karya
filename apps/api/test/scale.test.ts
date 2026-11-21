import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import type { IncomingMessage } from 'node:http';

process.env.KARYA_MASTER_KEY = 'scale-test-master-key-0123456789';
process.env.KARYA_ROLE = 'web';   // this test process is the web tier; spawned processes are the workers
const dir = mkdtempSync(join(tmpdir(), 'karya-scale-'));
process.env.KARYA_DB = join(dir, 'karya.db');
process.env.KARYA_FILES = join(dir, 'files');
const { openDb } = await import('../src/db.ts');
const { makeServer, clientIp } = await import('../src/server.ts');
const { claimRun, requeueStale } = await import('../src/runner.ts');
const { signS3, LocalStorage } = await import('../src/storage.ts');

const workers: ChildProcess[] = [];
after(() => { for (const w of workers) w.kill('SIGTERM'); rmSync(dir, { recursive: true, force: true }); });

test('S3 signatures match AWS botocore exactly (R2 and Oracle Object Storage)', () => {
  const when = new Date('2026-11-21T08:57:26Z');
  const c = { accessKeyId: 'AKIDEXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY', bucket: 'karya-audio' };
  const put = signS3({ ...c, endpoint: 'https://abc123.r2.cloudflarestorage.com', region: 'auto' }, 'PUT', 'ws_1/aud_x.ogg', Buffer.from('OggS voice bytes'), { 'content-type': 'audio/ogg' }, when);
  assert.match(put.headers.authorization, /Signature=ec04d580fa154a3dcf10dd5647043020578a421c506a3444e850009052092836$/);
  const get = signS3({ ...c, endpoint: 'https://ns.compat.objectstorage.ap-mumbai-1.oraclecloud.com', region: 'ap-mumbai-1' }, 'GET', 'ws_1/a b+c.wav', null, {}, when);
  assert.equal(get.url, 'https://ns.compat.objectstorage.ap-mumbai-1.oraclecloud.com/karya-audio/ws_1/a%20b%2Bc.wav');
  assert.match(get.headers.authorization, /Signature=b88a9345e65a31da6b93b652fbc92f9d87585252def71ecb40f6b6b1d6ccfbc0$/);
});

test('local storage refuses keys that escape its folder', async () => {
  const s = new LocalStorage(join(dir, 'store'));
  await s.put('ws_1/a.ogg', Buffer.from('x'), 'audio/ogg');
  assert.deepEqual(await s.get('ws_1/a.ogg'), Buffer.from('x'));
  await assert.rejects(s.put('../../etc/x', Buffer.from('x'), 'a'), /bad storage key/);
});

test('client IP: proxy headers are ignored unless this server is behind that proxy', () => {
  const req = { headers: { 'cf-connecting-ip': '1.2.3.4', 'x-forwarded-for': '9.9.9.9, 10.0.0.1' }, socket: { remoteAddress: '172.18.0.5' } } as unknown as IncomingMessage;
  assert.equal(clientIp(req, undefined), '172.18.0.5', 'a spoofed header cannot dodge the sign-in rate limit');
  assert.equal(clientIp(req, 'cloudflare'), '1.2.3.4');
  assert.equal(clientIp(req, 'proxy'), '9.9.9.9');
});

test('two worker processes share one database: every run is processed exactly once', async () => {
  const db = openDb();
  const web = makeServer(db);
  await new Promise<void>((r) => web.listen(0, r));
  try {
  const base = `http://127.0.0.1:${(web.address() as AddressInfo).port}`;
  let jar = '';
  const call = async (method: string, path: string, body?: unknown) => {
    const r = await fetch(base + path, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(jar ? { cookie: jar } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) jar = sc.split(';')[0];
    return { status: r.status, data: await r.json() };
  };
  await call('POST', '/api/auth/signup', { email: 's@scale.in', name: 'S', password: 'long password', business: 'Scale Co' });
  await call('POST', '/api/billing/plan', { plan: 'growth' });
  const aut = (await call('POST', '/api/automations', { templateId: 'email-responder' })).data.id;
  await call('PATCH', `/api/automations/${aut}`, { autonomy: 2, override: true });
  // Start both workers and wait until each is polling. AI calls take 150 ms each, like a real (fast) model.
  await Promise.all([0, 1].map(() => new Promise<void>((ready, fail) => {
    const w = spawn(process.execPath, ['--no-warnings', 'apps/api/src/server.ts'], { env: { ...process.env, KARYA_ROLE: 'worker', PORT: '0', KARYA_WORKER_CONCURRENCY: '3', KARYA_MOCK_LATENCY_MS: '150' }, stdio: ['ignore', 'pipe', 'inherit'] });
    workers.push(w);
    w.stdout!.on('data', (d) => { if (String(d).includes('worker started')) ready(); });
    w.on('exit', (code) => fail(new Error(`worker exited ${code}`)));
  })));
  // The web process only queues; the worker processes do the work.
  const N = 24;
  for (let i = 0; i < N; i++) await call('POST', `/api/automations/${aut}/run`, { input: { id: `m${i}`, from: `c${i}@x.in`, text: 'What is the price of a cleaning?' } });
  const until = Date.now() + 30_000;
  for (;;) {
    const left = (db.prepare("SELECT COUNT(*) AS n FROM runs WHERE status IN ('queued', 'running')").get() as any).n;
    if (left === 0 || Date.now() > until) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  const runs = db.prepare('SELECT r.id, r.status, r.claimed_by, (SELECT COUNT(*) FROM outbox o WHERE o.run_id = r.id) AS sent FROM runs r').all() as any[];
  assert.equal(runs.length, N);
  assert.ok(runs.every((r) => r.status === 'done'), JSON.stringify(runs.filter((r) => r.status !== 'done')));
  assert.ok(runs.every((r) => r.sent === 1), 'each message sent exactly once');
  assert.equal(new Set(runs.map((r) => r.claimed_by)).size, 2, 'both workers took a share');
  const h = await fetch(base + '/healthz').then((r) => r.json());
  assert.equal(h.ok, true); assert.equal(h.queued, 0);
  } finally { web.close(); }
});

test('a claimed run cannot be claimed again; a stuck run from a dead worker is picked up again', () => {
  const db = openDb();
  const ws = (db.prepare('SELECT id FROM workspaces LIMIT 1').get() as any).id;
  const aut = (db.prepare('SELECT id FROM automations LIMIT 1').get() as any).id;
  db.prepare("INSERT INTO runs (id, workspace_id, automation_id, status, state, test, created_at, updated_at) VALUES ('run_q', ?, ?, 'queued', '{}', 0, ?, ?)").run(ws, aut, new Date().toISOString(), new Date().toISOString());
  assert.equal(claimRun(db), 'run_q');
  assert.equal(claimRun(db), null);
  db.prepare("UPDATE runs SET updated_at = '2020-01-01T00:00:00.000Z' WHERE id = 'run_q'").run();
  assert.equal(requeueStale(db), 1);
  assert.equal((db.prepare("SELECT status FROM runs WHERE id = 'run_q'").get() as any).status, 'queued');
  db.prepare("DELETE FROM runs WHERE id = 'run_q'").run();
});
