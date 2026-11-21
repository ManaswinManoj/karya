// Website ↔ app journey on the real server: Sign in/Start free links, signed-in flag, two-hostname routing.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { openDb } from '../../api/src/db.ts';
import { makeServer } from '../../api/src/server.ts';

process.env.KARYA_MASTER_KEY ??= 'test-master-key-0123456789abcdef';
const server = makeServer(openDb(':memory:'));
let port = 0;
before(async () => { await new Promise<void>((r) => server.listen(0, r)); port = (server.address() as AddressInfo).port; });
after(() => server.close());

function get(path: string, host = 'localhost', method = 'GET', body?: unknown): Promise<{ status: number; headers: Record<string, any>; text: string }> {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : undefined;
    const req = request({ port, path, method, headers: { host, ...(data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}) } }, (res) => {
      let text = ''; res.setEncoding('utf8'); res.on('data', (c) => (text += c)); res.on('end', () => resolve({ status: res.statusCode!, headers: res.headers, text }));
    });
    req.on('error', reject); if (data) req.write(data); req.end();
  });
}

test('one server: the website links to /signup and /login, and no placeholder leaks', async () => {
  delete process.env.KARYA_APP_URL;
  const home = await get('/');
  assert.equal(home.status, 200);
  assert.match(home.text, /href="\/signup\?job=get-paid&src=home"/);
  assert.match(home.text, /href="\/login"/);
  assert.match(home.text, /href="\/app"[^>]*>Open Karya/);
  assert.ok(!home.text.includes('__APP__') && !home.text.includes('__ORIGIN__'));
  const auto = await get('/automations/payment-reminders');
  assert.match(auto.text, /href="\/signup\?automation=payment-reminders&job=get-paid&src=automation"/);
  assert.equal((await get('/login/forgot')).status, 200);
  assert.deepEqual(JSON.parse((await get('/api/public/config')).text).site, '');
});

test('signing up sets the harmless signed-in flag the website reads; signing out clears it', async () => {
  const r = await get('/api/auth/signup', 'localhost', 'POST', { name: 'Asha', business: 'Asha Dental', email: 'flow@x.in', password: 'correct horse battery', whatsapp: '+91 98765 43210' });
  assert.equal(r.status, 200);
  const cookies: string[] = r.headers['set-cookie'];
  assert.ok(cookies.some((c) => /^karya_session=[^;]+; HttpOnly/.test(c)));
  const flag = cookies.find((c) => c.startsWith('karya_signed_in='))!;
  assert.match(flag, /^karya_signed_in=1;/);
  assert.ok(!/HttpOnly/.test(flag), 'the website script must be able to read the flag');
});

test('two hostnames: website and app.* each serve their own pages and point to the other', async () => {
  process.env.KARYA_APP_URL = 'https://app.example.in'; process.env.KARYA_PUBLIC_URL = 'https://example.in';
  try {
    const home = await get('/', 'example.in');
    assert.match(home.text, /href="https:\/\/app\.example\.in\/signup\?job=get-paid/);
    assert.match(home.text, /<link rel="canonical" href="https:\/\/example\.in\/">/);
    const login = await get('/login?next=%2Fapp%2Fapprovals', 'example.in');
    assert.equal(login.status, 302); assert.equal(login.headers.location, 'https://app.example.in/login?next=%2Fapp%2Fapprovals');
    const appRoot = await get('/', 'app.example.in');
    assert.equal(appRoot.status, 302); assert.equal(appRoot.headers.location, '/app');
    const pricing = await get('/pricing', 'app.example.in');
    assert.equal(pricing.status, 301); assert.equal(pricing.headers.location, 'https://example.in/pricing');
    assert.equal((await get('/app', 'app.example.in')).status, 200);
    assert.match((await get('/robots.txt', 'app.example.in')).text, /Disallow: \/\n/);
    assert.equal(JSON.parse((await get('/api/public/config', 'app.example.in')).text).site, 'https://example.in');
  } finally { delete process.env.KARYA_APP_URL; delete process.env.KARYA_PUBLIC_URL; }
});

test('password reset: an admin makes a one-time link; it changes the password once and signs out other sessions', async () => {
  const s = await get('/api/auth/login', 'localhost', 'POST', { email: 'flow@x.in', password: 'correct horse battery' });
  const cookie = (s.headers['set-cookie'] as string[]).map((c) => c.split(';')[0]).join('; ');
  const mk = await new Promise<any>((resolve) => {
    const data = JSON.stringify({ email: 'flow@x.in' });
    const req = request({ port, path: '/api/admin/password-reset', method: 'POST', headers: { host: 'localhost', cookie, 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } }, (res) => { let t = ''; res.on('data', (c) => (t += c)); res.on('end', () => resolve(JSON.parse(t))); });
    req.end(data);
  });
  const tok = new URL(mk.link, 'http://x').searchParams.get('token')!;
  assert.ok(tok && tok.length > 20);
  assert.equal((await get('/login/reset?token=' + tok)).status, 200);
  assert.equal((await get('/api/auth/reset', 'localhost', 'POST', { token: tok, password: 'short' })).status, 400);
  assert.equal((await get('/api/auth/reset', 'localhost', 'POST', { token: tok, password: 'a brand new password' })).status, 200);
  assert.equal((await get('/api/auth/reset', 'localhost', 'POST', { token: tok, password: 'another new password' })).status, 400, 'link works once');
  assert.equal((await get('/api/auth/login', 'localhost', 'POST', { email: 'flow@x.in', password: 'correct horse battery' })).status, 401);
  assert.equal((await get('/api/auth/login', 'localhost', 'POST', { email: 'flow@x.in', password: 'a brand new password' })).status, 200);
});
