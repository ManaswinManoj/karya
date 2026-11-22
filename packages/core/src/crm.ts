// Real CRM connections: OAuth sign-in, token refresh, reading the CRM's own fields, and saving records.
// Zoho CRM and Zoho Bigin (all data centres: .com, .in, .eu, .com.au, .jp, .ca, .sa, .com.cn) and HubSpot.
// The customer clicks Connect, signs in on the CRM's own page and clicks Allow. Karya never sees their password.
// HTTP goes through `crmFetch` so tests can replace it.
import type { CrmObject, FieldType } from './fieldmap.ts';

export type CrmProvider = 'zoho_crm' | 'zoho_bigin' | 'hubspot';
/** Zoho CRM and Bigin share Zoho's sign-in, data centres and record format; only the API path, scopes and modules differ. */
export const isZoho = (p: CrmProvider) => p === 'zoho_crm' || p === 'zoho_bigin';
const crmName = (p: CrmProvider) => (p === 'zoho_crm' ? 'Zoho' : p === 'zoho_bigin' ? 'Bigin' : 'HubSpot');
export interface OAuthApp { clientId: string; clientSecret: string; redirectUri: string }
export interface CrmTokens { provider: CrmProvider; access_token: string; refresh_token: string; expires_at: number; api_domain?: string; accounts_server?: string; account?: string }
export interface CrmField { name: string; label: string; type: FieldType; required: boolean; options?: string[]; readOnly?: boolean }

let http: typeof fetch = (input, init) => fetch(input, init);
export const setCrmFetch = (f: typeof fetch) => { http = f; };
export const resetCrmFetch = () => { http = (input, init) => fetch(input, init); };

// ---------- allowlists: tokens are only ever sent to the CRM's own hosts ----------
const ZOHO_DC = '(com|eu|in|com\\.au|jp|com\\.cn|sa|ca)';
const ZOHO_ACCOUNTS = new RegExp(`^https://accounts\\.(zoho|zohocloud)\\.${ZOHO_DC}$`);
const ZOHO_API = new RegExp(`^https://(www\\.)?zohoapis\\.${ZOHO_DC}$`);
export const isZohoAccounts = (u: string) => ZOHO_ACCOUNTS.test(u);
export const isZohoApi = (u: string) => ZOHO_API.test(u);
const HUBSPOT_API = 'https://api.hubapi.com';

export const ZOHO_SCOPES = 'ZohoCRM.modules.ALL,ZohoCRM.settings.fields.READ,ZohoCRM.users.READ';
// Bigin search by phone or email also needs ZohoSearch.securesearch.READ.
export const BIGIN_SCOPES = 'ZohoBigin.modules.ALL,ZohoBigin.settings.fields.READ,ZohoBigin.users.READ,ZohoSearch.securesearch.READ';
export const HUBSPOT_SCOPES = 'oauth crm.objects.contacts.read crm.objects.contacts.write crm.objects.deals.read crm.objects.deals.write crm.schemas.contacts.read crm.schemas.deals.read';

/** OAuth app settings from the environment; null means "not set up on this server" (Karya falls back to demo). */
export function oauthApp(p: CrmProvider, env: Record<string, string | undefined> = process.env): OAuthApp | null {
  const pre = isZoho(p) ? 'ZOHO' : 'HUBSPOT';  // one Zoho API-console app serves both Zoho CRM and Bigin
  const id = env[`${pre}_CLIENT_ID`], secret = env[`${pre}_CLIENT_SECRET`], base = env.KARYA_APP_URL || env.KARYA_PUBLIC_URL; // the app's host, where the session cookie lives
  return id && secret && base ? { clientId: id, clientSecret: secret, redirectUri: `${base.replace(/\/$/, '')}/api/oauth/${p}/callback` } : null;
}

export function authorizeUrl(p: CrmProvider, app: OAuthApp, state: string, env: Record<string, string | undefined> = process.env): string {
  if (isZoho(p)) {
    // accounts.zoho.com sends each user to their own data centre and tells us which one in the callback.
    const base = env.ZOHO_ACCOUNTS_URL && isZohoAccounts(env.ZOHO_ACCOUNTS_URL) ? env.ZOHO_ACCOUNTS_URL : 'https://accounts.zoho.com';
    return `${base}/oauth/v2/auth?${new URLSearchParams({ scope: p === 'zoho_bigin' ? BIGIN_SCOPES : ZOHO_SCOPES, client_id: app.clientId, response_type: 'code', access_type: 'offline', prompt: 'consent', redirect_uri: app.redirectUri, state })}`;
  }
  return `https://app.hubspot.com/oauth/authorize?${new URLSearchParams({ client_id: app.clientId, redirect_uri: app.redirectUri, scope: HUBSPOT_SCOPES, state })}`;
}

async function form(url: string, body: Record<string, string>) {
  const r = await http(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body), signal: AbortSignal.timeout(20_000) });
  const j = await r.json().catch(() => ({})) as any;
  if (!r.ok || j.error) throw new Error(`sign-in failed: ${j.error_description ?? j.message ?? j.error ?? r.status}`);
  return j;
}

export async function exchangeCode(p: CrmProvider, app: OAuthApp, code: string, accountsServer?: string): Promise<CrmTokens> {
  if (isZoho(p)) {
    const acc = accountsServer ?? 'https://accounts.zoho.com';
    if (!isZohoAccounts(acc)) throw new Error('unexpected Zoho sign-in server');
    const j = await form(`${acc}/oauth/v2/token`, { grant_type: 'authorization_code', client_id: app.clientId, client_secret: app.clientSecret, redirect_uri: app.redirectUri, code });
    if (!j.refresh_token) throw new Error('Zoho did not grant offline access; try connecting again');
    if (!isZohoApi(j.api_domain)) throw new Error('unexpected Zoho API domain');
    return { provider: p, access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + Number(j.expires_in ?? 3600) * 1000, api_domain: j.api_domain, accounts_server: acc, account: `${p === 'zoho_bigin' ? 'Bigin' : 'Zoho CRM'} (${acc.split('.').slice(2).join('.')})` };
  }
  const j = await form(`${HUBSPOT_API}/oauth/2026-03/token`, { grant_type: 'authorization_code', client_id: app.clientId, client_secret: app.clientSecret, redirect_uri: app.redirectUri, code });
  return { provider: p, access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + Number(j.expires_in ?? 1800) * 1000, account: j.hub_domain ? `HubSpot (${j.hub_domain})` : 'HubSpot' };
}

export async function refreshTokens(t: CrmTokens, app: OAuthApp): Promise<CrmTokens> {
  if (isZoho(t.provider)) {
    if (!isZohoAccounts(t.accounts_server ?? '')) throw new Error('unexpected Zoho sign-in server');
    const j = await form(`${t.accounts_server}/oauth/v2/token`, { grant_type: 'refresh_token', client_id: app.clientId, client_secret: app.clientSecret, refresh_token: t.refresh_token });
    return { ...t, access_token: j.access_token, expires_at: Date.now() + Number(j.expires_in ?? 3600) * 1000, api_domain: isZohoApi(j.api_domain ?? '') ? j.api_domain : t.api_domain };
  }
  const j = await form(`${HUBSPOT_API}/oauth/2026-03/token`, { grant_type: 'refresh_token', client_id: app.clientId, client_secret: app.clientSecret, refresh_token: t.refresh_token });
  return { ...t, access_token: j.access_token, refresh_token: j.refresh_token ?? t.refresh_token, expires_at: Date.now() + Number(j.expires_in ?? 1800) * 1000 };
}

/** A CRM session: refreshes the token when it is about to expire or when the CRM says 401, and reports new tokens to save. */
export class CrmClient {
  t: CrmTokens; private app: OAuthApp; private onTokens: (t: CrmTokens) => void;
  constructor(t: CrmTokens, app: OAuthApp, onTokens: (t: CrmTokens) => void) { this.t = t; this.app = app; this.onTokens = onTokens; }
  private base() {
    if (this.t.provider === 'hubspot') return HUBSPOT_API;
    if (!isZohoApi(this.t.api_domain ?? '')) throw new Error('unexpected Zoho API domain');
    return `${this.t.api_domain}${this.t.provider === 'zoho_bigin' ? '/bigin/v2' : '/crm/v8'}`;
  }
  private async refresh() { this.t = await refreshTokens(this.t, this.app); this.onTokens(this.t); }
  async call(method: string, path: string, body?: unknown): Promise<{ status: number; json: any }> {
    if (this.t.expires_at - 60_000 < Date.now()) await this.refresh();
    for (let attempt = 0; attempt < 2; attempt++) {
      const auth = isZoho(this.t.provider) ? `Zoho-oauthtoken ${this.t.access_token}` : `Bearer ${this.t.access_token}`;
      const r = await http(this.base() + path, { method, headers: { authorization: auth, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20_000) });
      if (r.status === 401 && attempt === 0) { await this.refresh(); continue; }
      const json = r.status === 204 ? null : await r.json().catch(() => null);
      if (r.status === 429) throw new Error(`${crmName(this.t.provider)} is rate-limiting requests; Karya will retry`);
      if (r.status >= 400) throw new Error(`${crmName(this.t.provider)} said: ${json?.message ?? json?.data?.[0]?.message ?? r.status}`);
      return { status: r.status, json };
    }
    throw new Error('the CRM sign-in has expired; reconnect it in Connections');
  }
}

// ---------- where each kind of record goes ----------
export const ZOHO_MODULE: Record<CrmObject, string> = { lead: 'Leads', contact: 'Contacts', deal: 'Deals', ticket: 'Cases', order: 'Deals', appointment: 'Leads' };
// Bigin has no Leads or Cases: people go to Contacts, money goes to Pipelines (Bigin's deals).
export const BIGIN_MODULE: Record<CrmObject, string> = { lead: 'Contacts', contact: 'Contacts', deal: 'Pipelines', ticket: 'Contacts', order: 'Pipelines', appointment: 'Contacts' };
export const HUBSPOT_OBJECT: Record<CrmObject, string> = { lead: 'contacts', contact: 'contacts', deal: 'deals', ticket: 'contacts', order: 'deals', appointment: 'contacts' };
export const crmTarget = (p: CrmProvider, o: CrmObject) => (p === 'zoho_crm' ? ZOHO_MODULE[o] : p === 'zoho_bigin' ? BIGIN_MODULE[o] : HUBSPOT_OBJECT[o]);

const zohoType = (d: string): FieldType => (({ phone: 'phone', email: 'email', currency: 'money', double: 'number', integer: 'number', bigint: 'number', picklist: 'enum', date: 'date', datetime: 'date' } as Record<string, FieldType>)[d] ?? 'text');
const hubType = (p: any): FieldType => (p.fieldType === 'phonenumber' ? 'phone' : p.name === 'email' ? 'email' : p.type === 'number' ? 'number' : p.type === 'enumeration' ? 'enum' : p.type === 'date' || p.type === 'datetime' ? 'date' : 'text');

export async function listFields(c: CrmClient, object: CrmObject): Promise<CrmField[]> {
  if (isZoho(c.t.provider)) {
    const { json } = await c.call('GET', `/settings/fields?module=${crmTarget(c.t.provider, object)}`);
    return (json?.fields ?? []).filter((f: any) => !f.read_only && f.visible !== false && f.data_type !== 'ownerlookup' && f.data_type !== 'lookup').map((f: any): CrmField => ({
      name: f.api_name, label: f.field_label, type: zohoType(f.data_type), required: !!f.system_mandatory,
      options: f.data_type === 'picklist' ? (f.pick_list_values ?? []).map((v: any) => v.actual_value ?? v.display_value).filter((v: string) => v && v !== '-None-') : undefined,
    }));
  }
  const { json } = await c.call('GET', `/crm/v3/properties/${HUBSPOT_OBJECT[object]}`);
  return (json?.results ?? []).filter((p: any) => !p.hidden && !p.modificationMetadata?.readOnlyValue && !p.calculated).map((p: any): CrmField => ({
    name: p.name, label: p.label, type: hubType(p), required: false,
    options: p.type === 'enumeration' ? (p.options ?? []).filter((o: any) => !o.hidden).map((o: any) => o.value) : undefined,
  }));
}

export interface SaveRequest { object: CrmObject; properties: Record<string, unknown>; dedupeBy: 'phone' | 'email' | 'none'; phone?: string; email?: string; description?: string }
export interface SaveResult { id: string; action: 'created' | 'updated'; module: string }

/** Find the existing customer (by phone or email), then update it or create a new record. */
export async function saveRecord(c: CrmClient, r: SaveRequest): Promise<SaveResult> {
  const module = crmTarget(c.t.provider, r.object);
  const key = r.dedupeBy === 'phone' ? r.phone : r.dedupeBy === 'email' ? r.email : undefined;
  if (isZoho(c.t.provider)) {
    const data: Record<string, unknown> = { ...r.properties };
    if (r.description) data.Description = [data.Description, r.description].filter(Boolean).join('\n\n');
    if (module === 'Deals' && !data.Deal_Name) data.Deal_Name = String(data.Last_Name ?? data.Full_Name ?? 'Voice note enquiry');
    if ((module === 'Leads' || module === 'Contacts') && !data.Last_Name) data.Last_Name = 'Unknown';
    if (module === 'Cases' && !data.Subject) data.Subject = 'Voice note';
    if (module === 'Pipelines') {
      // Bigin needs a sub-pipeline and a stage on every deal; use the account's own first ones unless the map set them.
      if (!data.Deal_Name) data.Deal_Name = String(data.Last_Name ?? 'Voice note enquiry');
      if (!data.Sub_Pipeline || !data.Stage) {
        const { json } = await c.call('GET', '/settings/fields?module=Pipelines');
        const first = (api: string) => (json?.fields ?? []).find((f: any) => f.api_name === api)?.pick_list_values?.map((v: any) => v.actual_value ?? v.display_value).find((v: string) => v && v !== '-None-');
        data.Sub_Pipeline ??= first('Sub_Pipeline'); data.Stage ??= first('Stage');
      }
      delete data.Last_Name;
    }
    let id: string | undefined;
    if (key) {
      const q = r.dedupeBy === 'phone' ? `phone=${encodeURIComponent(key)}` : `email=${encodeURIComponent(key)}`;
      const found = await c.call('GET', `/${module}/search?${q}`);
      id = found.json?.data?.[0]?.id;
    }
    const res = id ? await c.call('PUT', `/${module}`, { data: [{ id, ...data }] }) : await c.call('POST', `/${module}`, { data: [data] });
    const d = res.json?.data?.[0];
    if (!d || d.status === 'error') throw new Error(`${crmName(c.t.provider)} said: ${d?.message ?? 'record not saved'}${d?.details?.api_name ? ` (${d.details.api_name})` : ''}`);
    return { id: String(d.details?.id ?? id), action: id ? 'updated' : 'created', module };
  }
  const props: Record<string, unknown> = { ...r.properties };
  let id: string | undefined;
  if (key) {
    const found = await c.call('POST', `/crm/v3/objects/${module}/search`, { filterGroups: [{ filters: [{ propertyName: r.dedupeBy === 'phone' ? 'phone' : 'email', operator: 'EQ', value: key }] }], limit: 1 });
    id = found.json?.results?.[0]?.id;
  }
  const res = id ? await c.call('PATCH', `/crm/v3/objects/${module}/${id}`, { properties: props }) : await c.call('POST', `/crm/v3/objects/${module}`, { properties: props });
  return { id: String(res.json?.id ?? id), action: id ? 'updated' : 'created', module };
}

// ---------- matching Karya fields to CRM fields ----------
const SYN: Record<string, string[]> = {
  name: ['last_name', 'full_name', 'lastname', 'firstname', 'name', 'contact_name', 'dealname', 'deal_name'], phone: ['mobile', 'phone', 'mobilephone'], email: ['email'],
  budget: ['annual_revenue', 'amount', 'budget'], location: ['city', 'street', 'address', 'locality'], summary: ['description', 'notes'], need: ['description'],
  problem: ['description', 'subject'], issue: ['subject', 'description'], items: ['description'],
};
/** Suggest a CRM field for each Karya field, by name, label and type. */
export function suggestMapping(karya: { key: string; label: string; type: FieldType }[], crm: CrmField[]): Record<string, string> {
  const out: Record<string, string> = {}; const used = new Set<string>();
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  for (const f of karya) {
    const cands = [norm(f.key), norm(f.label), ...(SYN[f.key] ?? [])];
    const hit = crm.find((c) => !used.has(c.name) && cands.includes(norm(c.name))) ?? crm.find((c) => !used.has(c.name) && cands.includes(norm(c.label)))
      ?? (f.type === 'phone' || f.type === 'email' ? crm.find((c) => !used.has(c.name) && c.type === f.type) : undefined);
    if (hit) { out[f.key] = hit.name; used.add(hit.name); }
  }
  return out;
}

/** A realistic Zoho Leads layout, used to demo field import before a real Zoho account is connected. */
export const DEMO_ZOHO_LEAD_FIELDS: CrmField[] = [
  { name: 'Last_Name', label: 'Last Name', type: 'text', required: true }, { name: 'First_Name', label: 'First Name', type: 'text', required: false },
  { name: 'Company', label: 'Company', type: 'text', required: true }, { name: 'Mobile', label: 'Mobile', type: 'phone', required: false },
  { name: 'Phone', label: 'Phone', type: 'phone', required: false }, { name: 'Email', label: 'Email', type: 'email', required: false },
  { name: 'City', label: 'City', type: 'text', required: false }, { name: 'Annual_Revenue', label: 'Annual Revenue', type: 'money', required: false },
  { name: 'Lead_Source', label: 'Lead Source', type: 'enum', required: false, options: ['Advertisement', 'Cold Call', 'Employee Referral', 'External Referral', 'Online Store', 'Partner', 'Web Download', 'Web Research', 'Chat', 'Voice Note'] },
  { name: 'Lead_Status', label: 'Lead Status', type: 'enum', required: false, options: ['Attempted to Contact', 'Contact in Future', 'Contacted', 'Junk Lead', 'Lost Lead', 'Not Contacted', 'Pre-Qualified', 'Not Qualified'] },
  { name: 'Rating', label: 'Rating', type: 'enum', required: false, options: ['Acquired', 'Active', 'Market Failed', 'Project Cancelled', 'Shut Down'] },
  { name: 'Description', label: 'Description', type: 'text', required: false },
];

/** A realistic Bigin Contacts layout, used before a real Bigin account is connected. */
export const DEMO_BIGIN_CONTACT_FIELDS: CrmField[] = [
  { name: 'Last_Name', label: 'Last Name', type: 'text', required: true }, { name: 'First_Name', label: 'First Name', type: 'text', required: false },
  { name: 'Mobile', label: 'Mobile', type: 'phone', required: false }, { name: 'Phone', label: 'Phone', type: 'phone', required: false },
  { name: 'Email', label: 'Email', type: 'email', required: false }, { name: 'Mailing_City', label: 'Mailing City', type: 'text', required: false },
  { name: 'Description', label: 'Description', type: 'text', required: false },
];
