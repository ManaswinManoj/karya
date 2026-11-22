import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  setCrmFetch, resetCrmFetch, authorizeUrl, exchangeCode, CrmClient, listFields, saveRecord, suggestMapping, oauthApp, isZohoApi, isZohoAccounts,
  defaultFieldMap, crmPayload, validateFieldMap, type CrmTokens,
} from '../src/index.ts';

type Call = { method: string; url: string; headers: Record<string, string>; body: string };
function fake(routes: [RegExp, (c: Call) => [number, unknown?]][]) {
  const calls: Call[] = [];
  setCrmFetch(async (input: any, init: any = {}) => {
    const c: Call = { method: init.method ?? 'GET', url: String(input), headers: init.headers ?? {}, body: init.body ? String(init.body) : '' };
    calls.push(c);
    const hit = routes.find(([re]) => re.test(`${c.method} ${c.url}`));
    if (!hit) return new Response(JSON.stringify({ message: 'no route ' + c.url }), { status: 404 });
    const [status, json] = hit[1](c);
    return new Response(json === undefined ? null : JSON.stringify(json), { status, headers: { 'content-type': 'application/json' } });
  });
  return calls;
}
afterEach(resetCrmFetch);
const app = { clientId: 'cid', clientSecret: 'sec', redirectUri: 'https://karya.example.in/api/oauth/zoho_crm/callback' };

test('OAuth app comes from env; authorize URLs ask for offline access and the right scopes', () => {
  assert.equal(oauthApp('zoho_crm', {}), null);
  const a = oauthApp('zoho_crm', { ZOHO_CLIENT_ID: 'x', ZOHO_CLIENT_SECRET: 'y', KARYA_PUBLIC_URL: 'https://karya.example.in/' })!;
  assert.equal(a.redirectUri, 'https://karya.example.in/api/oauth/zoho_crm/callback');
  const z = new URL(authorizeUrl('zoho_crm', a, 'st8', {}));
  assert.equal(z.host, 'accounts.zoho.com'); assert.equal(z.searchParams.get('access_type'), 'offline'); assert.equal(z.searchParams.get('state'), 'st8');
  assert.match(z.searchParams.get('scope')!, /ZohoCRM\.modules\.ALL/);
  const h = new URL(authorizeUrl('hubspot', a, 's', {}));
  assert.equal(h.host, 'app.hubspot.com'); assert.match(h.searchParams.get('scope')!, /crm\.objects\.contacts\.write/);
});

test('Zoho: code exchange uses the user\'s data centre and refuses foreign hosts', async () => {
  assert.ok(isZohoAccounts('https://accounts.zoho.in') && isZohoAccounts('https://accounts.zohocloud.ca') && !isZohoAccounts('https://accounts.zoho.in.evil.com'));
  assert.ok(isZohoApi('https://www.zohoapis.in') && !isZohoApi('https://evil.com'));
  const calls = fake([[/POST https:\/\/accounts\.zoho\.in\/oauth\/v2\/token/, () => [200, { access_token: 'at1', refresh_token: 'rt1', api_domain: 'https://www.zohoapis.in', expires_in: 3600 }]]]);
  const t = await exchangeCode('zoho_crm', app, 'code1', 'https://accounts.zoho.in');
  assert.equal(t.api_domain, 'https://www.zohoapis.in'); assert.equal(t.account, 'Zoho CRM (in)');
  assert.match(calls[0].body, /grant_type=authorization_code/); assert.match(calls[0].body, /code=code1/);
  await assert.rejects(exchangeCode('zoho_crm', app, 'c', 'https://accounts.evil.com'), /unexpected Zoho/);
  fake([[/token/, () => [200, { access_token: 'a', refresh_token: 'r', api_domain: 'https://attacker.example', expires_in: 3600 }]]]);
  await assert.rejects(exchangeCode('zoho_crm', app, 'c', 'https://accounts.zoho.in'), /unexpected Zoho API domain/);
});

test('HubSpot: code exchange uses the 2026-03 token endpoint with a form body', async () => {
  const calls = fake([[/POST https:\/\/api\.hubapi\.com\/oauth\/2026-03\/token/, () => [200, { access_token: 'h1', refresh_token: 'hr', expires_in: 1800, hub_domain: 'acme.com' }]]]);
  const t = await exchangeCode('hubspot', app, 'code2');
  assert.equal(t.account, 'HubSpot (acme.com)');
  assert.equal(calls[0].headers['content-type'], 'application/x-www-form-urlencoded');
  assert.ok(!calls[0].url.includes('client_secret'), 'secrets are in the body, not the URL');
});

const zohoTokens = (over: Partial<CrmTokens> = {}): CrmTokens => ({ provider: 'zoho_crm', access_token: 'old', refresh_token: 'rt', expires_at: Date.now() + 3600_000, api_domain: 'https://www.zohoapis.in', accounts_server: 'https://accounts.zoho.in', ...over });

test('Zoho: expired token is refreshed first; a 401 triggers one refresh and retry; new tokens are reported', async () => {
  let saved: CrmTokens | null = null;
  const calls = fake([
    [/POST https:\/\/accounts\.zoho\.in\/oauth\/v2\/token/, () => [200, { access_token: 'fresh', expires_in: 3600 }]],
    [/GET .*\/settings\/fields/, (c) => (c.headers.authorization === 'Zoho-oauthtoken fresh' ? [200, { fields: [] }] : [401, { code: 'INVALID_TOKEN' }])],
  ]);
  const c = new CrmClient(zohoTokens({ expires_at: Date.now() - 1 }), app, (t) => (saved = t));
  await listFields(c, 'lead');
  assert.equal(calls[0].url, 'https://accounts.zoho.in/oauth/v2/token');
  assert.equal(saved!.access_token, 'fresh');
  const calls2 = fake([
    [/oauth\/v2\/token/, () => [200, { access_token: 'fresh2', expires_in: 3600 }]],
    [/GET .*\/settings\/fields/, (c) => (c.headers.authorization === 'Zoho-oauthtoken fresh2' ? [200, { fields: [] }] : [401, {}])],
  ]);
  await listFields(new CrmClient(zohoTokens(), app, () => {}), 'lead');
  assert.deepEqual(calls2.map((x) => x.method + ' ' + new URL(x.url).pathname), ['GET /crm/v8/settings/fields', 'POST /oauth/v2/token', 'GET /crm/v8/settings/fields']);
});

test('Zoho: reads the Leads layout into Karya field types', async () => {
  fake([[/GET https:\/\/www\.zohoapis\.in\/crm\/v8\/settings\/fields\?module=Leads/, () => [200, { fields: [
    { api_name: 'Last_Name', field_label: 'Last Name', data_type: 'text', system_mandatory: true },
    { api_name: 'Mobile', field_label: 'Mobile', data_type: 'phone' },
    { api_name: 'Lead_Status', field_label: 'Lead Status', data_type: 'picklist', pick_list_values: [{ actual_value: '-None-' }, { actual_value: 'Contacted' }, { actual_value: 'Pre-Qualified' }] },
    { api_name: 'Annual_Revenue', field_label: 'Annual Revenue', data_type: 'currency' },
    { api_name: 'Created_Time', field_label: 'Created Time', data_type: 'datetime', read_only: true },
    { api_name: 'Owner', field_label: 'Lead Owner', data_type: 'ownerlookup' },
  ] }]]]);
  const f = await listFields(new CrmClient(zohoTokens(), app, () => {}), 'lead');
  assert.deepEqual(f.map((x) => x.name), ['Last_Name', 'Mobile', 'Lead_Status', 'Annual_Revenue']);
  assert.equal(f[0].required, true); assert.equal(f[1].type, 'phone'); assert.equal(f[3].type, 'money');
  assert.deepEqual(f[2].options, ['Contacted', 'Pre-Qualified']);
  assert.deepEqual(suggestMapping(defaultFieldMap('real_estate_lead').fields, f), { name: 'Last_Name', phone: 'Mobile', budget: 'Annual_Revenue' });
});

test('Zoho: finds the existing lead by phone and updates it, or creates a new one; errors are explained', async () => {
  const calls = fake([
    [/GET .*\/Leads\/search\?phone=/, (c) => (c.url.includes('9840012345') ? [200, { data: [{ id: '555' }] }] : [204])],
    [/PUT .*\/crm\/v8\/Leads$/, () => [200, { data: [{ code: 'SUCCESS', status: 'success', details: { id: '555' } }] }]],
    [/POST .*\/crm\/v8\/Leads$/, (c) => (JSON.parse(c.body).data[0].Company ? [201, { data: [{ code: 'SUCCESS', status: 'success', details: { id: '777' } }] }] : [400, { data: [{ code: 'MANDATORY_NOT_FOUND', status: 'error', message: 'required field not found', details: { api_name: 'Company' } }] }])],
  ]);
  const c = new CrmClient(zohoTokens(), app, () => {});
  const up = await saveRecord(c, { object: 'lead', properties: { Last_Name: 'Karthik', Mobile: '+919840012345' }, dedupeBy: 'phone', phone: '+919840012345', description: 'Tamil voice note' });
  assert.deepEqual(up, { id: '555', action: 'updated', module: 'Leads' });
  const put = JSON.parse(calls.find((x) => x.method === 'PUT')!.body).data[0];
  assert.equal(put.id, '555'); assert.equal(put.Description, 'Tamil voice note');
  const created = await saveRecord(c, { object: 'lead', properties: { Last_Name: 'New', Company: 'Individual' }, dedupeBy: 'phone', phone: '+919999999999' });
  assert.deepEqual(created, { id: '777', action: 'created', module: 'Leads' });
  await assert.rejects(saveRecord(c, { object: 'lead', properties: { Last_Name: 'X' }, dedupeBy: 'none' }), /Zoho said: required field not found|Company/);
});

test('HubSpot: search by phone, then PATCH or POST the contact', async () => {
  const calls = fake([
    [/POST .*\/crm\/v3\/objects\/contacts\/search/, (c) => [200, { results: JSON.parse(c.body).filterGroups[0].filters[0].value === '+919840012345' ? [{ id: '42' }] : [] }]],
    [/PATCH .*\/crm\/v3\/objects\/contacts\/42/, () => [200, { id: '42' }]],
    [/POST .*\/crm\/v3\/objects\/contacts$/, () => [201, { id: '43' }]],
  ]);
  const c = new CrmClient({ provider: 'hubspot', access_token: 'h', refresh_token: 'r', expires_at: Date.now() + 1e6 }, app, () => {});
  assert.equal((await saveRecord(c, { object: 'lead', properties: { firstname: 'K' }, dedupeBy: 'phone', phone: '+919840012345' })).action, 'updated');
  assert.equal((await saveRecord(c, { object: 'lead', properties: { firstname: 'N' }, dedupeBy: 'phone', phone: '+911111111111' })).id, '43');
  assert.equal(calls[0].headers.authorization, 'Bearer h');
});

test('field map: stage field and fixed values go into the CRM payload', () => {
  const m = validateFieldMap({ ...defaultFieldMap('real_estate_lead'), stageField: 'Lead_Status', constants: { Lead_Source: 'Voice Note', Company: 'Individual', Empty: '' } });
  assert.deepEqual(m.constants, { Lead_Source: 'Voice Note', Company: 'Individual' });
  m.fields[0].crmField = 'Last_Name';
  const p = crmPayload(m, { name: 'Karthik', phone: '+919840012345' }, 'Contacted');
  assert.deepEqual(p, { Lead_Source: 'Voice Note', Company: 'Individual', Lead_Status: 'Contacted', Last_Name: 'Karthik', Mobile: '+919840012345' });
});

test('Bigin: same Zoho sign-in with Bigin scopes; calls go to /bigin/v2; leads land in Contacts', async () => {
  const a = oauthApp('zoho_bigin', { ZOHO_CLIENT_ID: 'x', ZOHO_CLIENT_SECRET: 'y', KARYA_APP_URL: 'http://localhost:8787' })!;
  assert.equal(a.redirectUri, 'http://localhost:8787/api/oauth/zoho_bigin/callback');
  const u = new URL(authorizeUrl('zoho_bigin', a, 's', { ZOHO_ACCOUNTS_URL: 'https://accounts.zoho.in' }));
  assert.equal(u.origin, 'https://accounts.zoho.in');
  assert.match(u.searchParams.get('scope')!, /ZohoBigin\.modules\.ALL/);
  assert.match(u.searchParams.get('scope')!, /ZohoSearch\.securesearch\.READ/);
  fake([[/POST https:\/\/accounts\.zoho\.in\/oauth\/v2\/token/, () => [200, { access_token: 'at', refresh_token: 'rt', expires_in: 3600, api_domain: 'https://www.zohoapis.in' }]]]);
  const t = await exchangeCode('zoho_bigin', a, 'code', 'https://accounts.zoho.in');
  assert.equal(t.account, 'Bigin (in)');
  const calls = fake([
    [/GET https:\/\/www\.zohoapis\.in\/bigin\/v2\/Contacts\/search\?phone=/, () => [204]],
    [/POST https:\/\/www\.zohoapis\.in\/bigin\/v2\/Contacts$/, () => [201, { data: [{ status: 'success', details: { id: '901' } }] }]],
  ]);
  const c = new CrmClient(t, a, () => {});
  const r = await saveRecord(c, { object: 'lead', properties: { First_Name: 'Karthik' }, dedupeBy: 'phone', phone: '+919840012345', description: 'Tamil voice note' });
  assert.deepEqual(r, { id: '901', action: 'created', module: 'Contacts' });
  const body = JSON.parse(calls[1].body).data[0];
  assert.equal(body.Last_Name, 'Unknown', 'Bigin requires Last_Name');
  assert.equal(calls[0].headers.authorization, 'Zoho-oauthtoken at');
});

test('Bigin: a deal goes to Pipelines with the account\'s own sub-pipeline and first stage', async () => {
  const calls = fake([
    [/GET .*\/bigin\/v2\/settings\/fields\?module=Pipelines/, () => [200, { fields: [
      { api_name: 'Sub_Pipeline', pick_list_values: [{ actual_value: '-None-' }, { actual_value: 'Sales Pipeline Standard' }] },
      { api_name: 'Stage', pick_list_values: [{ actual_value: 'Qualification' }, { actual_value: 'Closed Won' }] },
    ] }]],
    [/POST .*\/bigin\/v2\/Pipelines$/, () => [201, { data: [{ status: 'success', details: { id: '55' } }] }]],
  ]);
  const c = new CrmClient(zohoTokens({ provider: 'zoho_bigin' }), app, () => {});
  const r = await saveRecord(c, { object: 'order', properties: { Last_Name: 'Ravi Cements' }, dedupeBy: 'none' });
  assert.equal(r.module, 'Pipelines');
  const d = JSON.parse(calls.find((x) => x.method === 'POST')!.body).data[0];
  assert.deepEqual([d.Deal_Name, d.Sub_Pipeline, d.Stage, d.Last_Name], ['Ravi Cements', 'Sales Pipeline Standard', 'Qualification', undefined]);
});
