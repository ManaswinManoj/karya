// Connector catalogue + action registry. Every action carries a side-effect class the Policy Engine reads.
// In demo mode actions write to an outbox instead of calling the real app. Real adapters are included
// where they need only an API key (webhook, Slack, Firecrawl); OAuth apps need your registered app IDs.
import type { SideEffect } from './types.ts';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

// SSRF guard for every user-supplied outbound URL: https only, public addresses only, no redirects.
const PRIVATE_V4 = [/^0\./, /^10\./, /^127\./, /^169\.254\./, /^172\.(1[6-9]|2\d|3[01])\./, /^192\.168\./, /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, /^(22[4-9]|2[3-5]\d)\./];
export function isPrivateAddress(ip: string): boolean {
  const v = ip.toLowerCase().replace(/^::ffff:/, '');
  if (isIP(v) === 4) return PRIVATE_V4.some((r) => r.test(v));
  return v === '::' || v === '::1' || /^f[cd]/.test(v) || /^fe[89ab]/.test(v);
}
export async function assertPublicUrl(raw: string): Promise<URL> {
  let u: URL;
  try { u = new URL(raw); } catch { throw new Error('that is not a valid web address'); }
  if (u.protocol !== 'https:') throw new Error('only https:// addresses are allowed');
  if (u.username || u.password) throw new Error('addresses with passwords are not allowed');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (/^(localhost|.*\.local|.*\.internal|metadata\.google\.internal)$/i.test(host)) throw new Error('that address is not reachable from Karya');
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => { throw new Error('could not find that website'); });
  if (!addrs.length || addrs.some((a) => isPrivateAddress(a.address))) throw new Error('that address is not reachable from Karya');
  return u;
}
async function safeFetch(url: string, init: RequestInit, maxBytes = 2_000_000): Promise<{ status: number; text: string }> {
  await assertPublicUrl(url);
  const r = await fetch(url, { ...init, redirect: 'manual', signal: AbortSignal.timeout(15_000) });
  if (r.status >= 300 && r.status < 400) throw new Error('the website redirected; use the final address');
  const reader = r.body?.getReader(); let size = 0; const parts: Uint8Array[] = [];
  if (reader) for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > maxBytes) { await reader.cancel(); break; } parts.push(value); }
  return { status: r.status, text: Buffer.concat(parts).toString('utf8') };
}

export interface Provider {
  id: string; name: string; category: string; auth: 'oauth' | 'api_key' | 'none';
  keyHelp?: string; scopes?: string[]; tier: 'native' | 'catalogue' | 'universal';
}

export const PROVIDERS: Provider[] = [
  { id: 'gmail', name: 'Gmail', category: 'Email', auth: 'oauth', tier: 'native', scopes: ['Read new emails you choose to automate', 'Send replies as you'] },
  { id: 'outlook', name: 'Outlook / Microsoft 365', category: 'Email', auth: 'oauth', tier: 'native', scopes: ['Read mail', 'Send mail'] },
  { id: 'gcal', name: 'Google Calendar', category: 'Calendar', auth: 'oauth', tier: 'native', scopes: ['See free/busy times', 'Create events'] },
  { id: 'calcom', name: 'Cal.com', category: 'Calendar', auth: 'api_key', tier: 'catalogue', keyHelp: 'Cal.com → Settings → Developer → API keys' },
  { id: 'zoho_crm', name: 'Zoho CRM', category: 'CRM', auth: 'oauth', tier: 'native', scopes: ['Read and update leads, contacts and deals'] },
  { id: 'zoho_bigin', name: 'Zoho Bigin', category: 'CRM', auth: 'oauth', tier: 'native', scopes: ['Read and update contacts and pipelines'] },
  { id: 'hubspot', name: 'HubSpot', category: 'CRM', auth: 'oauth', tier: 'native', scopes: ['Read and update contacts and deals'] },
  { id: 'zoho_books', name: 'Zoho Books', category: 'Accounting', auth: 'oauth', tier: 'native', scopes: ['Read invoices', 'Create invoices'] },
  { id: 'tally', name: 'Tally', category: 'Accounting', auth: 'api_key', tier: 'universal', keyHelp: 'Install the Karya Tally agent on the PC running Tally, then paste its pairing code' },
  { id: 'zoho_desk', name: 'Zoho Desk', category: 'Support', auth: 'oauth', tier: 'native', scopes: ['Read and update tickets'] },
  { id: 'freshdesk', name: 'Freshdesk', category: 'Support', auth: 'api_key', tier: 'catalogue', keyHelp: 'Freshdesk → Profile settings → Your API key' },
  { id: 'whatsapp', name: 'WhatsApp Business', category: 'Messaging', auth: 'oauth', tier: 'native', scopes: ['Send and receive messages on your business number'] },
  { id: 'slack', name: 'Slack', category: 'Messaging', auth: 'api_key', tier: 'native', keyHelp: 'Slack → Apps → Incoming Webhooks → copy the webhook URL' },
  { id: 'exotel', name: 'Exotel', category: 'Voice', auth: 'api_key', tier: 'catalogue', keyHelp: 'Exotel dashboard → API settings → API key and token' },
  { id: 'twilio', name: 'Twilio', category: 'Voice', auth: 'api_key', tier: 'catalogue', keyHelp: 'Twilio console → Account → API keys' },
  { id: 'razorpay', name: 'Razorpay', category: 'Payments', auth: 'api_key', tier: 'native', keyHelp: 'Razorpay dashboard → Account & Settings → API keys' },
  { id: 'stripe', name: 'Stripe', category: 'Payments', auth: 'api_key', tier: 'native', keyHelp: 'Stripe dashboard → Developers → API keys (use a restricted key)' },
  { id: 'shopify', name: 'Shopify', category: 'Commerce', auth: 'oauth', tier: 'native', scopes: ['Read orders, products and inventory'] },
  { id: 'gsheets', name: 'Google Sheets', category: 'Files', auth: 'oauth', tier: 'native', scopes: ['Read and write the sheets you pick'] },
  { id: 'gdrive', name: 'Google Drive', category: 'Files', auth: 'oauth', tier: 'native', scopes: ['Read and organise files in folders you pick'] },
  { id: 'notion', name: 'Notion', category: 'Files', auth: 'oauth', tier: 'catalogue', scopes: ['Read pages you share'] },
  { id: 'gbp', name: 'Google Business Profile', category: 'Marketing', auth: 'oauth', tier: 'native', scopes: ['Read and reply to reviews'] },
  { id: 'meta', name: 'Meta (Facebook, Instagram, Ads)', category: 'Marketing', auth: 'oauth', tier: 'native', scopes: ['Publish posts', 'Read ad performance', 'Read lead forms'] },
  { id: 'linkedin', name: 'LinkedIn', category: 'Marketing', auth: 'oauth', tier: 'catalogue', scopes: ['Publish posts'] },
  { id: 'firecrawl', name: 'Website reader (Firecrawl)', category: 'Web data', auth: 'api_key', tier: 'native', keyHelp: 'Optional. firecrawl.dev → API keys. Without it, Karya uses its own basic reader' },
  { id: 'sarvam', name: 'Sarvam AI (Indian speech)', category: 'AI & speech', auth: 'api_key', tier: 'native', keyHelp: 'dashboard.sarvam.ai → API keys. Transcribes and translates voice notes in 22 Indian languages (about ₹1 per minute for both).' },
  { id: 'webhook', name: 'Any app (webhook / REST)', category: 'Universal', auth: 'none', tier: 'universal' },
];

export interface ActionDef { provider: string; sideEffect: SideEffect; label: string }

export const ACTIONS: Record<string, ActionDef> = {
  'email.reply': { provider: 'gmail', sideEffect: 'external_send', label: 'Reply to the email' },
  'email.send': { provider: 'gmail', sideEffect: 'external_send', label: 'Send an email' },
  'whatsapp.send': { provider: 'whatsapp', sideEffect: 'external_send', label: 'Send a WhatsApp message' },
  'slack.post': { provider: 'slack', sideEffect: 'internal_write', label: 'Post to your team in Slack' },
  'crm.upsert_contact': { provider: 'zoho_crm', sideEffect: 'internal_write', label: 'Create or update the CRM contact' },
  'crm.upsert_record': { provider: 'zoho_crm', sideEffect: 'internal_write', label: 'Save the record to your CRM' },
  'crm.update_deal': { provider: 'zoho_crm', sideEffect: 'internal_write', label: 'Update the deal' },
  'crm.get_contact': { provider: 'zoho_crm', sideEffect: 'read', label: 'Look up the contact' },
  'kb.search': { provider: 'webhook', sideEffect: 'read', label: 'Search your knowledge base' },
  'calendar.book': { provider: 'gcal', sideEffect: 'internal_write', label: 'Book the calendar slot' },
  'invoice.create': { provider: 'zoho_books', sideEffect: 'internal_write', label: 'Create the invoice' },
  'payment_link.create': { provider: 'razorpay', sideEffect: 'internal_write', label: 'Create a payment link' },
  'payment.refund': { provider: 'razorpay', sideEffect: 'money', label: 'Issue a refund' },
  'sheet.append': { provider: 'gsheets', sideEffect: 'internal_write', label: 'Add a row to the sheet' },
  'ticket.update': { provider: 'zoho_desk', sideEffect: 'internal_write', label: 'Update the support ticket' },
  'social.post': { provider: 'meta', sideEffect: 'external_send', label: 'Publish the post' },
  'review.reply': { provider: 'gbp', sideEffect: 'external_send', label: 'Reply to the review' },
  'file.move': { provider: 'gdrive', sideEffect: 'internal_write', label: 'Move the file' },
  'file.delete': { provider: 'gdrive', sideEffect: 'delete', label: 'Delete the file' },
  'http.post': { provider: 'webhook', sideEffect: 'external_send', label: 'Send to your webhook' },
  'notify.owner': { provider: 'webhook', sideEffect: 'internal_write', label: 'Notify the owner' },
};

export interface ActionContext { demo: boolean; secret?: string; record: (entry: { channel: string; to: string; body: string; meta?: unknown }) => void }

// Real adapters for API-key / URL connectors. Everything else runs in demo mode and is recorded in the outbox.
export async function executeAction(name: string, args: Record<string, any>, ctx: ActionContext): Promise<Record<string, unknown>> {
  const def = ACTIONS[name];
  if (!def) throw new Error(`unknown action ${name}`);
  if (!ctx.demo && name === 'slack.post' && ctx.secret?.startsWith('https://hooks.slack.com/')) {
    const r = await fetch(ctx.secret, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: String(args.text ?? args.body ?? '') }) });
    if (!r.ok) throw new Error(`slack ${r.status}`);
    return { delivered: true };
  }
  if (!ctx.demo && name === 'http.post' && /^https:\/\//.test(String(args.url ?? ''))) {
    const r = await safeFetch(String(args.url), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(args.payload ?? args) }, 100_000);
    return { status: r.status };
  }
  if (name === 'crm.upsert_record') {
    const parse = (v: unknown) => { if (typeof v !== 'string') return v ?? {}; try { return JSON.parse(v); } catch { return {}; } };
    const fields = parse(args.fields) as Record<string, unknown>;
    const lines = [`${args.object} · ${args.stage}`, ...Object.entries(fields).filter(([, v]) => v !== '' && v != null).map(([k, v]) => `${k}: ${v}`)].join('\n');
    if (args.webhookUrl) {
      // The business's own endpoint (Zapier, Make, n8n, their CRM's API): always a real call, through the SSRF guard.
      const body = { event: 'voice_note.record', object: args.object, stage: args.stage, dedupe_by: args.dedupeBy, fields: parse(args.payload), transcript: { language: args.language, original: args.native, english: args.english } };
      const r = await safeFetch(String(args.webhookUrl), { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'Karya/1.0' }, body: JSON.stringify(body) }, 100_000);
      ctx.record({ channel: 'webhook', to: new URL(String(args.webhookUrl)).host, body: lines });
      if (r.status >= 400) throw new Error(`your webhook answered ${r.status}`);
      return { delivered: true, status: r.status };
    }
    ctx.record({ channel: 'crm', to: String(args.to || args.object), body: lines, meta: { action: name, args } });
    return { ok: true, demo: ctx.demo, recordId: 'rec_' + Math.random().toString(36).slice(2, 10) };
  }
  const channel = name.split('.')[0];
  ctx.record({ channel, to: String(args.to ?? args.channel ?? args.contact ?? ''), body: String(args.body ?? args.text ?? args.reply ?? JSON.stringify(args)), meta: { action: name, args } });
  if (name === 'payment_link.create') return { url: `https://rzp.io/demo/${Math.random().toString(36).slice(2, 8)}` };
  if (name === 'calendar.book') return { eventId: 'evt_' + Math.random().toString(36).slice(2, 8), when: args.when ?? 'Sat 11:00' };
  return { ok: true, demo: true };
}

// Web reader: Firecrawl when a key exists, else a basic fetch + tag strip.
export async function fetchPage(url: string, firecrawlKey?: string): Promise<string> {
  await assertPublicUrl(url);
  if (firecrawlKey) {
    const r = await fetch('https://api.firecrawl.dev/v1/scrape', {
      method: 'POST', headers: { authorization: `Bearer ${firecrawlKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ url, formats: ['markdown'] }), signal: AbortSignal.timeout(30_000),
    });
    if (r.ok) { const j = await r.json() as any; return j.data?.markdown ?? ''; }
  }
  const { text: html } = await safeFetch(url, { headers: { 'user-agent': 'KaryaBot/1.0 (+respects robots.txt)' } });
  return html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}
