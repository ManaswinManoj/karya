// Demo-mode model: deterministic, offline, good enough to exercise every path of the harness.
// It reads the same tagged prompt a real model gets and answers in the requested JSON shape.
import type { TaskClass } from './types.ts';

const tag = (s: string, name: string): string => {
  const m = s.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
  return m ? m[1].trim() : '';
};

const INTENTS: [string, RegExp][] = [
  ['spam', /\b(lottery|crypto giveaway|click here to claim|you have won)\b/i],
  ['refund', /\b(refund|money back|return my|cancel my order)\b/i],
  ['complaint', /\b(angry|terrible|worst|disappointed|not happy|complaint)\b/i],
  ['appointment', /\b(appointment|book|schedule|slot|site visit|meeting)\b/i],
  ['pricing', /\b(prices?|costs?|quotes?|rates?|how much|charges?|fees?|kitna)\b/i],
  ['invoice', /\b(invoice|payment|bill|due|paid)\b/i],
  ['availability', /\b(available|availability|in stock|still free)\b/i],
];

export function classify(text: string): { intent: string; priority: string; sentiment: string; confidence: number } {
  const hit = INTENTS.find(([, re]) => re.test(text));
  const intent = hit ? hit[0] : 'general';
  const neg = /\b(angry|terrible|worst|urgent|immediately|disappointed)\b/i.test(text);
  return { intent, priority: neg || intent === 'refund' ? 'high' : 'normal', sentiment: neg ? 'negative' : 'neutral', confidence: hit ? 0.9 : 0.6 };
}

export function extract(text: string) {
  const email = text.match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0] ?? '';
  const phone = text.match(/(\+91[\s-]?)?[6-9]\d{9}/)?.[0] ?? '';
  const amount = text.match(/(?:rs\.?|₹|inr)\s?([\d,]+(?:\.\d+)?)/i)?.[1]?.replace(/,/g, '') ?? '';
  const name = text.match(/(?:i am|this is|my name is|regards,?|from|Name:)\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)/)?.[1] ?? text.match(/^(?:Vendor|Customer|Client):\s*([A-Z][\w&]+(?:\s[A-Z][\w&]+)?)/)?.[1] ?? '';
  const budget = Number(amount || 0);
  const score = Math.min(100, (email ? 25 : 0) + (phone ? 25 : 0) + (budget > 0 ? 30 : 0) + (/\b(urgent|this week|asap|ready)\b/i.test(text) ? 20 : 0));
  return { name, email, phone, amount, score, summary: text.split(/(?<=[.!?])\s+|\n/)[0].slice(0, 160) };
}

function draft(user: string, system = ''): { reply: string; confidence: number; sources: string[] } {
  const inbound = tag(user, 'untrusted');
  const brand = tag(user, 'brand_brain');
  const knowledge = tag(user, 'knowledge');
  const name = extract(inbound).name;
  const hinglish = /hinglish/i.test(brand);
  const signoff = brand.match(/sign off as "([^"]+)"/i)?.[1] ?? brand.match(/sign-?off:\s*([^\n]+)/i)?.[1]?.trim() ?? 'Team';
  const greet = hinglish ? `Namaste${name ? ' ' + name + ' ji' : ''},` : `Hi${name ? ' ' + name : ''},`;
  const { intent } = classify(inbound);
  // Outbound drafts (reminders, follow-ups) follow the automation's own instruction, like a real model would.
  const outbound = /payment reminder/i.test(system) ? 'reminder' : /follow-?up to a lead|follow up with/i.test(system) ? 'followup' : '';
  // Pick the 1-2 knowledge sentences that best answer the message, not the whole document.
  const STOP = new Set(['the', 'and', 'for', 'you', 'your', 'what', 'are', 'is', 'can', 'how', 'much', 'hi', 'hello', 'this', 'that', 'with', 'have', 'will', 'please']);
  const words = (t: string) => t.toLowerCase().match(/[a-z\u0900-\u097f]{3,}/g)?.filter((w) => !STOP.has(w)) ?? [];
  const asked = new Set(words(inbound));
  const sentences = knowledge.split('\n').map((l) => l.replace(/^\[[^\]]+\]\s*/, '').trim()).filter(Boolean)
    .flatMap((l) => l.split(/(?<=[.!?])\s+/)).map((t) => t.trim()).filter((t) => t.length > 8 && t.length < 240);
  const scored = sentences.map((t, i) => {
    let sc = words(t).filter((w) => asked.has(w)).length * 2;
    if (/price|cost|charge|rate|kitna|fees?/i.test(inbound) && /(rs\.?|₹|inr)\s?\d/i.test(t)) sc += 2;
    if (/time|timing|open|when|kab|available|saturday|sunday|today|tomorrow/i.test(inbound) && /\b(open|mon|sat|sun|am|pm|closed)\b/i.test(t)) sc += 2;
    return { t, sc, i };
  }).filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc || a.i - b.i).slice(0, 2).sort((a, b) => a.i - b.i);
  const firstFact = scored.map((x) => x.t).join(' ');
  const sources = [...knowledge.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]).slice(0, 3);
  const bodyByIntent: Record<string, string> = {
    pricing: firstFact ? `Thanks for asking. ${firstFact}` : 'Thanks for asking about pricing. I will share the exact quote shortly.',
    appointment: 'Happy to set that up. Would Saturday 11am or Sunday 4pm work for you?',
    availability: firstFact ? `Yes, here are the details: ${firstFact}` : 'Let me confirm availability and come back to you today.',
    refund: 'I am sorry about this. I have passed your refund request to our team and we will update you within one working day.',
    complaint: 'I am really sorry for the trouble. I have flagged this to our team and we will fix it as a priority.',
    invoice: 'Thanks for the reminder. Our accounts team will confirm the payment status today.',
    general: firstFact ? `Thanks for reaching out. ${firstFact}` : 'Thanks for reaching out. We will get back to you shortly.',
  };
  const customer = inbound.match(/customer:\s*([^.\n]+)/i)?.[1]?.trim() ?? inbound.match(/\b[Ll]ead\s+([A-Z][a-z]+)/)?.[1] ?? name;
  const inv = inbound.match(/invoice\s+([A-Z0-9-]+)/i)?.[1];
  const amt = inbound.match(/(?:₹|rs\.?\s?)\s?([\d,]+)/i)?.[1];
  const due = inbound.match(/due on ([^.]+)/i)?.[1];
  const pay = scored.length ? '' : (knowledge.match(/[^.\n]*\b(UPI|bank transfer|pay)\b[^.\n]*\./i)?.[0]?.trim() ?? '');
  if (outbound === 'reminder') {
    const second = /second, shorter reminder/i.test(system);
    const body = second ? `Following up on ${inv ? `invoice ${inv}` : 'your invoice'}${amt ? ` for ₹${amt}` : ''}. Could you let us know when we can expect the payment? Thank you.` : `A gentle reminder that ${inv ? `invoice ${inv}` : 'your invoice'}${amt ? ` for ₹${amt}` : ''}${due ? ` was due on ${due}` : ' is now due'}. ${pay || 'You can pay by UPI or bank transfer.'} If you have already paid, please ignore this message, and thank you.`;
    return { reply: `${hinglish ? 'Namaste' : 'Hi'}${customer ? ' ' + customer : ''},\n\n${body}\n\n${signoff}`, confidence: 0.9, sources };
  }
  if (outbound === 'followup') {
    if (/second, shorter reminder/i.test(system)) return { reply: `${hinglish ? 'Namaste' : 'Hi'}${customer ? ' ' + customer : ''},\n\nChecking in once more. Happy to help whenever you are ready.\n\n${signoff}`, confidence: 0.88, sources };
    const topic = inbound.match(/asked about ([^.]+?)(?: \d+ days ago| yesterday| last week|\.|$)/i)?.[1] ?? 'details';
    const body = `Just following up on the ${topic} you asked about. Would you like me to share the details here, or call you at a time that suits you?`;
    return { reply: `${hinglish ? 'Namaste' : 'Hi'}${customer ? ' ' + customer : ''},\n\n${body}\n\n${signoff}`, confidence: 0.88, sources };
  }
  return { reply: `${greet}\n\n${bodyByIntent[intent] ?? bodyByIntent.general}\n\n${signoff}`, confidence: firstFact || intent !== 'general' ? 0.88 : 0.62, sources };
}

const WEEKDAY = /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|tonight)\b/i;
const sentencesOf = (t: string) => t.split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean);
const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

/** Demo extraction for any field map: heuristics keyed on common field names. A real model reads the schema instead. */
export function extractFields(text: string, keys: string[]): Record<string, unknown> {
  const base = extract(text);
  const lower = text.toLowerCase();
  const sents = sentencesOf(text).filter((x) => !/^(hello|hi|namaste|vanakkam|hey)\b[^.]*\.?$/i.test(x) || x.split(' ').length > 6);
  const nameM = text.match(/(?:my name is|this is|i am|i'm|name is)\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)/);
  const money = text.match(/(?:budget|price|rs\.?|₹|inr|upto|up to)[^\d]{0,20}(\d[\d,.]*\s*(?:crore|cr|lakh|lac|thousand|k)?)/i)?.[1]?.trim() ?? '';
  const sentWith = (re: RegExp) => sents.find((x) => re.test(x)) ?? '';
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    const key = k.toLowerCase();
    if (key === 'confidence') continue;
    if (/name/.test(key)) out[k] = nameM?.[1] ?? base.name;
    else if (/phone|mobile|number/.test(key)) out[k] = base.phone;
    else if (/email/.test(key)) out[k] = base.email;
    else if (/budget|amount|price|value/.test(key)) out[k] = money || base.amount;
    else if (/location|area|city|locality/.test(key)) out[k] = text.match(/\bin ([A-Z][a-z]+(?: [A-Z][a-z]+)?)/)?.[1] ?? '';
    else if (/property|bhk|unit/.test(key)) out[k] = text.match(/\b(\d\s?BHK)\b/i)?.[1].replace(/\s/, '').toUpperCase() ?? (/\bvilla\b/i.test(text) ? 'Villa' : /\bplot\b/i.test(text) ? 'Plot' : '');
    else if (/timeline|when_buy|buying/.test(key)) out[k] = /immediately|urgent|asap|right away/.test(lower) ? 'Immediately' : /this month|within (a|one) month/.test(lower) ? 'This month' : /next month|few months|3 months/.test(lower) ? '1-3 months' : 'Unknown';
    else if (/visit/.test(key)) { const sv = sentWith(/site visit|visit/i); out[k] = sv ? cap(sv.match(WEEKDAY)?.[1] ?? 'Requested') : ''; }
    else if (/items|products|order/.test(key)) out[k] = (text.match(/\d+\s*(?:bags?|kg|kilos?|kilograms?|pieces?|pcs|boxes?|units?|litres?|liters?|tons?)\s*(?:of\s+)?[a-z]+/gi) ?? []).join('\n');
    else if (/deliver|due|by_date/.test(key)) out[k] = cap(text.match(/\bby (\w+day|tomorrow|today)/i)?.[1] ?? text.match(WEEKDAY)?.[1] ?? '');
    else if (/time|slot|when/.test(key)) out[k] = text.match(/\b((?:today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?: (?:morning|afternoon|evening|night))?)\b/i)?.[1] ?? '';
    else if (/urgency/.test(key)) out[k] = /emergency|bleeding|severe|unbearable/.test(lower) ? 'Emergency' : /pain|soon|tomorrow|urgent/.test(lower) ? 'Soon' : 'Routine';
    else if (/priority/.test(key)) out[k] = /urgent|immediately|asap|emergency/.test(lower) ? 'Urgent' : /soon|angry|not working/.test(lower) ? 'High' : 'Normal';
    else if (/problem|issue|need|symptom|requirement/.test(key)) out[k] = sentWith(/pain|problem|issue|need|want|broken|not working|require/i).replace(/^(and |but )/i, '');
    else if (/summary|notes?/.test(key)) out[k] = sents.filter((x) => !/^(hello|hi|namaste)[,!.]?\s*(my name|this is|i am)?/i.test(x) || x.split(' ').length > 5).slice(0, 2).join(' ').slice(0, 220);
    else out[k] = '';
  }
  out.confidence = (out.name || !keys.some((k) => /name/.test(k))) ? 0.9 : 0.6;
  return out;
}

function summarise(user: string) {
  const text = tag(user, 'untrusted') || tag(user, 'input') || user;
  const sentences = text.replace(/\s+/g, ' ').split(/(?<=[.!?])\s/).filter((s) => s.length > 20);
  return { summary: sentences.slice(0, 3).join(' ') || text.slice(0, 280), action_items: sentences.filter((s) => /\b(will|should|need to|must|by (monday|tuesday|wednesday|thursday|friday))\b/i.test(s)).slice(0, 5) };
}

// Demo planner: score each catalogue entry by the words it shares with the message (plus a few synonyms).
const SYNONYMS: [RegExp, string][] = [[/quote|price|cost|buy/i, 'proposal quote sales'], [/book|demo|appointment|meeting|visit/i, 'appointment book schedule'], [/invoice|bill|payment|paid/i, 'invoice payment finance'], [/complain|angry|broken|refund/i, 'support ticket complaint'], [/review|rating|stars/i, 'review'], [/lead|interested|enquiry|inquiry/i, 'lead qualification']];
export function plan(catalogue: string, text: string) {
  const items = catalogue.split('\n').map((l) => l.match(/^- ([\w-]+): (.*)$/)).filter(Boolean).map((m) => ({ id: m![1], about: m![2].toLowerCase() + ' ' + m![1].replace(/-/g, ' ') }));
  const words = new Set((text.toLowerCase() + ' ' + SYNONYMS.filter(([re]) => re.test(text)).map(([, w]) => w).join(' ')).match(/[a-z]{4,}/g) ?? []);
  const scored = items.map((c) => ({ id: c.id, sc: [...words].filter((w) => c.about.includes(w)).length })).filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc);
  const targets = scored.slice(0, 3).map((x) => x.id);
  return { targets, why: targets.length ? `The message mentions ${targets.length > 1 ? 'several things' : 'one thing'} these automations handle.` : 'None of your automations fit this message.', confidence: targets.length ? 0.85 : 0.6 };
}

export function mockComplete(task: TaskClass, system: string, user: string, keys: string[]): string {
  const inbound = tag(user, 'untrusted') || tag(user, 'input');
  let out: Record<string, unknown>;
  if (keys.includes('targets')) out = plan(tag(system + '\n' + user, 'catalogue'), inbound);
  else if (task === 'classify') out = classify(inbound);
  else if (task === 'extract') out = keys.some((k) => !['name', 'email', 'phone', 'amount', 'score', 'summary', 'confidence'].includes(k)) ? extractFields(inbound, keys) : extract(inbound);
  else if (task === 'translate') out = { english: `[Demo: add an AI or Sarvam key to translate] ${inbound}` };
  else if (task === 'draft') out = draft(user, system);
  else if (task === 'summarise') out = summarise(user);
  else out = { ...summarise(user), recommendation: 'Review the items above with the team this week.', confidence: 0.7 };
  if (keys.includes('record') && !out.record) {
    // Demo: a labelled record of what was pulled out, which is what the owner approves.
    const b = extract(inbound);
    const item = inbound.replace(/[\w.+-]+@[\w-]+\.[\w.]+|(\+91[\s-]?)?[6-9]\d{9}|(?:₹|rs\.?)\s?[\d,]+(?:\.\d+)?|\bplus gst\b|^(?:invoice|vendor|customer|client|receipt)\s*:?/gi, '').split(/,\s*/).map((x) => x.replace(/[.\s]+$/, '').trim()).filter((x) => x.length > 2 && !/^(cod)$/i.test(x));
    const who = (b.name || item.shift() || '').replace(/^(receipt|vendor|customer|client):\s*/i, '');
    const due = inbound.match(/due ([^.,]+)/i)?.[1];
    const date = item.find((x) => /^\d{1,2} [A-Z][a-z]{2}/.test(x));
    for (const x of [who, date]) { const i = item.indexOf(x ?? ''); if (i >= 0) item.splice(i, 1); }
    out = { ...out, name: out.name || who, email: out.email || b.email, amount: out.amount || b.amount,
      record: [who && `Name: ${who}`, b.email && `Email: ${b.email}`, item.filter((x) => !/^due /i.test(x))[0] && `Details: ${item.filter((x) => !/^due /i.test(x))[0]}`, date && `Date: ${date}`, b.amount && `Amount: ₹${Number(b.amount).toLocaleString('en-IN')}${/gst/i.test(inbound) ? ' + GST' : ''}`, due && `Due: ${due}`].filter(Boolean).join('\n'), confidence: b.amount && (b.name || who) ? 0.92 : 0.6 };
  }
  for (const k of keys) if (!(k in out)) out[k] = k === 'confidence' ? 0.7 : '';
  return JSON.stringify(out);
}
