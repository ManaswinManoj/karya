import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
process.env.KARYA_MASTER_KEY ??= 'test-master-key-0123456789abcdef';
process.env.KARYA_PUBLIC_URL = 'https://karya.example.in';
const { openDb } = await import('../src/db.ts');
const { makeServer } = await import('../src/server.ts');
const db = openDb(':memory:');
const server = makeServer(db);
let base = '';
before(async () => { await new Promise<void>((r) => server.listen(0, r)); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
after(() => server.close());
function client() {
  let jar = '';
  return async (method: string, path: string, body?: unknown) => {
    const r = await fetch(base + path, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(jar ? { cookie: jar } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) jar = sc.split(';')[0];
    return { status: r.status, data: await r.json() };
  };
}

test('owner invites a teammate by link; teammate joins the same workspace as a member', async () => {
  const O = client(), T = client(), X = client();
  await O('POST', '/api/auth/signup', { email: 'owner@clinic.in', name: 'Asha', password: 'long password', business: 'Sharma Clinic' });
  const inv = await O('POST', '/api/team/invites', { email: 'front@clinic.in' });
  assert.equal(inv.status, 402, 'trial has 1 seat');
  await O('POST', '/api/billing/plan', { plan: 'growth' });
  const ok = (await O('POST', '/api/team/invites', { email: 'front@clinic.in' })).data;
  assert.match(ok.link, /^https:\/\/karya\.example\.in\/signup\?invite=/);
  const tok = new URL(ok.link).searchParams.get('invite')!;
  assert.equal((await X('GET', `/api/public/invite/${tok}`)).data.workspace, 'Sharma Clinic');
  assert.equal((await X('POST', '/api/auth/signup', { email: 'someone@else.in', name: 'X', password: 'long password', invite: tok })).status, 400, 'invite is for a specific email');
  const j = await T('POST', '/api/auth/signup', { email: 'front@clinic.in', name: 'Ravi', password: 'long password', invite: tok });
  assert.equal(j.data.joined, 'Sharma Clinic');
  const me = (await T('GET', '/api/me')).data;
  assert.equal(me.workspace.name, 'Sharma Clinic'); assert.equal(me.user.role, 'member'); assert.equal(me.onboarded, true);
  assert.equal((await X('POST', '/api/auth/signup', { email: 'z@z.in', name: 'Z', password: 'long password', invite: tok })).status, 400, 'an invite works once');
  // Members can work but not manage billing or the team.
  assert.equal((await T('POST', '/api/billing/plan', { plan: 'pro' })).status, 403);
  assert.equal((await T('POST', '/api/team/invites', {})).status, 403);
  assert.equal((await T('GET', '/api/automations')).status, 200);
  const team = (await O('GET', '/api/team')).data;
  assert.equal(team.members.length, 2);
  const ravi = team.members.find((m: any) => m.email === 'front@clinic.in');
  assert.equal((await O('DELETE', `/api/team/members/${ravi.id}`)).status, 200);
  assert.equal((await T('GET', '/api/me')).status, 401, 'removed member is signed out');
  assert.equal((await client()('POST', '/api/auth/login', { email: 'front@clinic.in', password: 'long password' })).status, 403);
});
