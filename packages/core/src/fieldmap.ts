// Field maps: each business decides what a voice note becomes in its CRM.
// A map lists the fields to fill (with types and allowed values), the pipeline stage rules,
// and where the record goes (their CRM connection, or any webhook: Zapier, Make, n8n, their own API).
// applyFieldMap is pure: it cleans the AI's raw values, checks them against the transcript, and picks a stage.

export type FieldType = 'text' | 'phone' | 'email' | 'number' | 'money' | 'enum' | 'date';
export interface FieldDef { key: string; label: string; type: FieldType; required?: boolean; options?: string[]; hint?: string; crmField?: string }
export interface StageRule { field: string; op: 'gte' | 'lte' | 'eq' | 'contains' | 'filled'; value?: string | number; stage: string }
export type CrmObject = 'lead' | 'contact' | 'deal' | 'ticket' | 'order' | 'appointment';
export interface FieldMap {
  preset: string;
  object: CrmObject;
  destination: { type: 'crm'; provider: 'zoho_crm' | 'zoho_bigin' | 'hubspot' | 'gsheets' } | { type: 'webhook'; url: string };
  fields: FieldDef[];
  stages: StageRule[];
  defaultStage: string;
  dedupeBy: 'phone' | 'email' | 'none';
  stageField?: string;                 // CRM field that holds the stage (e.g. Zoho Lead_Status); stage values must be its options
  constants?: Record<string, string>;  // fixed values on every record, e.g. { Lead_Source: 'Voice Note', Company: 'Individual' }
}

const F = (key: string, label: string, type: FieldType, extra: Partial<FieldDef> = {}): FieldDef => ({ key, label, type, ...extra });

export const PRESETS: Record<string, { label: string; map: FieldMap }> = {
  real_estate_lead: { label: 'Real-estate lead', map: {
    preset: 'real_estate_lead', object: 'lead', destination: { type: 'crm', provider: 'zoho_crm' }, dedupeBy: 'phone', defaultStage: 'New',
    fields: [
      F('name', 'Name', 'text', { required: true, crmField: 'Last_Name' }), F('phone', 'Phone', 'phone', { required: true, crmField: 'Mobile' }),
      F('location', 'Preferred location', 'text', { hint: 'Area or locality they asked for' }),
      F('property_type', 'Property type', 'enum', { options: ['1BHK', '2BHK', '3BHK', '4BHK', 'Villa', 'Plot', 'Commercial'] }),
      F('budget', 'Budget (₹)', 'money', { hint: 'Convert lakh / crore to rupees' }),
      F('timeline', 'When they want to buy', 'enum', { options: ['Immediately', 'This month', '1-3 months', 'Later', 'Unknown'] }),
      F('site_visit', 'Site visit request', 'text', { hint: 'Day or time they asked for, if any' }),
      F('summary', 'Summary', 'text', { hint: 'One line in English' }),
    ],
    stages: [{ field: 'timeline', op: 'eq', value: 'Immediately', stage: 'Hot' }, { field: 'timeline', op: 'eq', value: 'This month', stage: 'Hot' }, { field: 'site_visit', op: 'filled', stage: 'Site visit' }],
  } },
  clinic_appointment: { label: 'Clinic appointment', map: {
    preset: 'clinic_appointment', object: 'appointment', destination: { type: 'crm', provider: 'zoho_crm' }, dedupeBy: 'phone', defaultStage: 'Requested',
    fields: [
      F('name', 'Patient name', 'text', { required: true }), F('phone', 'Phone', 'phone', { required: true }),
      F('problem', 'Problem', 'text', { hint: 'What they need help with' }),
      F('preferred_time', 'Preferred time', 'text', { hint: 'e.g. tomorrow morning' }),
      F('urgency', 'Urgency', 'enum', { options: ['Emergency', 'Soon', 'Routine'] }),
      F('summary', 'Summary', 'text'),
    ],
    stages: [{ field: 'urgency', op: 'eq', value: 'Emergency', stage: 'Call back now' }],
  } },
  order_intake: { label: 'Order from a customer', map: {
    preset: 'order_intake', object: 'order', destination: { type: 'crm', provider: 'zoho_crm' }, dedupeBy: 'phone', defaultStage: 'To confirm',
    fields: [
      F('name', 'Customer name', 'text', { required: true }), F('phone', 'Phone', 'phone', { required: true }),
      F('items', 'Items and quantities', 'text', { required: true, hint: 'One line per item, e.g. "20 bags cement"' }),
      F('deliver_by', 'Deliver by', 'text'), F('summary', 'Summary', 'text'),
    ],
    stages: [],
  } },
  sales_lead: { label: 'General sales lead', map: {
    preset: 'sales_lead', object: 'lead', destination: { type: 'crm', provider: 'zoho_crm' }, dedupeBy: 'phone', defaultStage: 'New',
    fields: [
      F('name', 'Name', 'text', { required: true }), F('phone', 'Phone', 'phone'), F('email', 'Email', 'email'),
      F('need', 'What they want', 'text', { required: true }), F('budget', 'Budget (₹)', 'money'), F('summary', 'Summary', 'text'),
    ],
    stages: [{ field: 'budget', op: 'gte', value: 100000, stage: 'Qualified' }],
  } },
  support_ticket: { label: 'Support ticket', map: {
    preset: 'support_ticket', object: 'ticket', destination: { type: 'crm', provider: 'zoho_crm' }, dedupeBy: 'phone', defaultStage: 'Open',
    fields: [
      F('name', 'Customer name', 'text', { required: true }), F('phone', 'Phone', 'phone'),
      F('issue', 'Issue', 'text', { required: true }), F('priority', 'Priority', 'enum', { options: ['Urgent', 'High', 'Normal'] }), F('summary', 'Summary', 'text'),
    ],
    stages: [{ field: 'priority', op: 'eq', value: 'Urgent', stage: 'Escalated' }],
  } },
};

export const defaultFieldMap = (preset = 'sales_lead'): FieldMap => structuredClone((PRESETS[preset] ?? PRESETS.sales_lead).map);

/** Validate a field map submitted by a user. Throws with a plain message. */
export function validateFieldMap(m: any): FieldMap {
  if (!m || typeof m !== 'object') throw new Error('field map is missing');
  const objects: CrmObject[] = ['lead', 'contact', 'deal', 'ticket', 'order', 'appointment'];
  if (!objects.includes(m.object)) throw new Error('pick what to create: lead, contact, deal, ticket, order or appointment');
  if (!Array.isArray(m.fields) || m.fields.length === 0 || m.fields.length > 40) throw new Error('add between 1 and 40 fields');
  const types: FieldType[] = ['text', 'phone', 'email', 'number', 'money', 'enum', 'date'];
  const seen = new Set<string>();
  const fields: FieldDef[] = m.fields.map((f: any) => {
    const key = String(f.key ?? '').trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
    if (!key) throw new Error('every field needs a name');
    if (seen.has(key)) throw new Error(`the field "${key}" appears twice`);
    seen.add(key);
    if (!types.includes(f.type)) throw new Error(`"${key}" has an unknown type`);
    const options = f.type === 'enum' ? (Array.isArray(f.options) ? f.options.map(String).map((s: string) => s.trim()).filter(Boolean).slice(0, 30) : []) : undefined;
    if (f.type === 'enum' && !options!.length) throw new Error(`"${key}" is a choice field, so it needs options`);
    return { key, label: String(f.label ?? key).slice(0, 60), type: f.type, required: !!f.required, options, hint: f.hint ? String(f.hint).slice(0, 200) : undefined, crmField: f.crmField ? String(f.crmField).slice(0, 60) : undefined };
  });
  let destination: FieldMap['destination'];
  if (m.destination?.type === 'webhook') {
    const url = String(m.destination.url ?? '');
    if (!/^https:\/\/[^\s]+$/.test(url)) throw new Error('the webhook address must start with https://');
    destination = { type: 'webhook', url };
  } else destination = { type: 'crm', provider: ['zoho_crm', 'zoho_bigin', 'hubspot', 'gsheets'].includes(m.destination?.provider) ? m.destination.provider : 'zoho_crm' };
  const stages: StageRule[] = (Array.isArray(m.stages) ? m.stages : []).slice(0, 20).filter((s: any) => seen.has(String(s.field)) && s.stage)
    .map((s: any) => ({ field: String(s.field), op: ['gte', 'lte', 'eq', 'contains', 'filled'].includes(s.op) ? s.op : 'filled', value: s.value, stage: String(s.stage).slice(0, 40) }));
  const constants: Record<string, string> = {};
  if (m.constants && typeof m.constants === 'object') for (const [k, v] of Object.entries(m.constants).slice(0, 20)) { const kk = String(k).trim().slice(0, 60); if (kk && v !== '' && v != null) constants[kk] = String(v).slice(0, 200); }
  const stageField = m.stageField ? String(m.stageField).trim().slice(0, 60) : undefined;
  return { preset: String(m.preset ?? 'custom'), object: m.object, destination, fields, stages, defaultStage: String(m.defaultStage ?? 'New').slice(0, 40), dedupeBy: ['phone', 'email', 'none'].includes(m.dedupeBy) ? m.dedupeBy : 'phone', ...(stageField ? { stageField } : {}), ...(Object.keys(constants).length ? { constants } : {}) };
}

/** Instruction for the extraction step, built from the map. */
export function schemaPrompt(m: FieldMap): string {
  const lines = m.fields.map((f) => `- ${f.key} (${f.type}${f.options ? ': one of ' + f.options.join(' | ') : ''}${f.required ? ', required' : ''}): ${f.label}${f.hint ? '. ' + f.hint : ''}`);
  return `Fill a ${m.object} record from what the customer said. Use only what was said; leave a field "" if it was not said. Never guess phone numbers or amounts. Fields:\n${lines.join('\n')}`;
}

// ---------- value cleaning ----------
const digits = (s: string) => s.replace(/\D/g, '');

export function normalisePhone(v: string): string {
  const d = digits(v);
  const ten = d.length >= 10 ? d.slice(-10) : '';
  return ten && /^[6-9]/.test(ten) ? `+91${ten}` : '';
}

/** "85 lakh" -> 8500000, "1.2 crore" -> 12000000, "Rs 50,000" -> 50000. */
export function parseMoney(v: string): number | null {
  const s = String(v).toLowerCase().replace(/,/g, '');
  const m = s.match(/(\d+(?:\.\d+)?)\s*(crore|cr|lakh|lac|lakhs|l\b|k\b|thousand)?/);
  if (!m) return null;
  const n = Number(m[1]);
  const mult = /^(crore|cr)$/.test(m[2] ?? '') ? 1e7 : /^(lakh|lac|lakhs|l)$/.test(m[2] ?? '') ? 1e5 : /^(k|thousand)$/.test(m[2] ?? '') ? 1e3 : 1;
  return Math.round(n * mult);
}

/** True if the amount, as a rupee value, was spoken: "85 lakh" in the source matches 8500000, but a stray "2" does not match 2 crore. */
export function amountHeard(n: number, _raw: string, source: string): boolean {
  const said = [...source.replace(/,/g, '').matchAll(/(\d+(?:\.\d+)?)\s*(crore|cr|lakhs?|lac|thousand|k)?(?![\w])/gi)]
    .map((m) => Math.round(Number(m[1]) * (/^(crore|cr)$/i.test(m[2] ?? '') ? 1e7 : /^(lakhs?|lac)$/i.test(m[2] ?? '') ? 1e5 : /^(thousand|k)$/i.test(m[2] ?? '') ? 1e3 : 1)));
  return said.includes(n);
}

export interface Applied {
  object: CrmObject; stage: string; dedupeBy: string;
  fields: Record<string, string | number>;
  issues: { field: string; problem: string }[];
  missing: string[];
  text: string;
  destination: FieldMap['destination'];
}

/**
 * Clean the AI's raw values and check them against the transcript.
 * `source` is all the text the values may come from (original + English). Phone numbers and
 * amounts must be traceable to it; values a person typed (`trusted`) skip that check.
 */
export function applyFieldMap(m: FieldMap, raw: Record<string, unknown>, source: string, trusted = false): Applied {
  const fields: Record<string, string | number> = {}; const issues: Applied['issues'] = []; const missing: string[] = [];
  const srcDigits = digits(source);
  for (const f of m.fields) {
    let v = raw[f.key]; let s = v == null ? '' : String(v).trim();
    if (!s) { if (f.required) missing.push(f.key); fields[f.key] = ''; continue; }
    switch (f.type) {
      case 'phone': {
        const p = normalisePhone(s);
        if (!p) { issues.push({ field: f.key, problem: 'not a valid Indian mobile number' }); fields[f.key] = s; break; }
        if (!trusted && !srcDigits.includes(p.slice(-10))) { issues.push({ field: f.key, problem: 'this number was not heard in the audio' }); }
        fields[f.key] = p; break;
      }
      case 'email': {
        const e = s.toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e)) issues.push({ field: f.key, problem: 'not a valid email' });
        fields[f.key] = e; break;
      }
      case 'money': case 'number': {
        const n = f.type === 'money' ? parseMoney(s) : Number(s.replace(/[^\d.-]/g, ''));
        if (n == null || Number.isNaN(n)) { issues.push({ field: f.key, problem: 'not a number' }); fields[f.key] = s; break; }
        if (!trusted && !amountHeard(n, s, source)) issues.push({ field: f.key, problem: 'this amount was not heard in the audio' });
        fields[f.key] = n; break;
      }
      case 'enum': {
        const hit = f.options?.find((o) => o.toLowerCase() === s.toLowerCase()) ?? f.options?.find((o) => s.toLowerCase().includes(o.toLowerCase()));
        // Not one of the CRM's options = not said. Left blank; flagged only if the field is required (via `missing`).
        fields[f.key] = hit ?? '';
        if (!hit && trusted) issues.push({ field: f.key, problem: `must be one of: ${f.options?.join(', ')}` });
        break;
      }
      default: fields[f.key] = s.slice(0, 2000);
    }
    if (f.required && fields[f.key] === '') missing.push(f.key);
  }
  const stage = m.stages.find((r) => {
    const v = fields[r.field];
    if (r.op === 'filled') return v !== '' && v != null;
    if (r.op === 'eq') return String(v).toLowerCase() === String(r.value ?? '').toLowerCase();
    if (r.op === 'contains') return String(v).toLowerCase().includes(String(r.value ?? '').toLowerCase());
    const n = Number(v), t = Number(r.value);
    return !Number.isNaN(n) && v !== '' && (r.op === 'gte' ? n >= t : n <= t);
  })?.stage ?? m.defaultStage;
  const label = (k: string) => m.fields.find((f) => f.key === k)?.label ?? k;
  const fmt = (k: string, v: string | number) => (typeof v === 'number' && m.fields.find((f) => f.key === k)?.type === 'money' ? '₹' + v.toLocaleString('en-IN') : String(v));
  const text = [`New ${m.object} · stage: ${stage}`, ...Object.entries(fields).filter(([, v]) => v !== '').map(([k, v]) => `${label(k)}: ${fmt(k, v)}`)].join('\n');
  return { object: m.object, stage, dedupeBy: m.dedupeBy, fields, issues, missing: [...new Set(missing)], text, destination: m.destination };
}

/** Payload for the CRM: uses each field's CRM name when the business mapped one. */
export function crmPayload(m: FieldMap, fields: Record<string, unknown>, stage?: string): Record<string, unknown> {
  const out: Record<string, unknown> = { ...(m.constants ?? {}) };
  if (m.stageField && stage) out[m.stageField] = stage;
  for (const f of m.fields) if (fields[f.key] !== '' && fields[f.key] != null) out[f.crmField || f.key] = fields[f.key];
  return out;
}
