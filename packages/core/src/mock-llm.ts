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
  const name = text.match(/(?:i am|this is|my name is|regards,?)\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)/)?.[1] ?? '';
  const budget = Number(amount || 0);
  const score = Math.min(100, (email ? 25 : 0) + (phone ? 25 : 0) + (budget > 0 ? 30 : 0) + (/\b(urgent|this week|asap|ready)\b/i.test(text) ? 20 : 0));
  return { name, email, phone, amount, score, summary: text.split(/[.!?\n]/)[0].slice(0, 140) };
}

function draft(user: string): { reply: string; confidence: number; sources: string[] } {
  const inbound = tag(user, 'untrusted');
  const brand = tag(user, 'brand_brain');
  const knowledge = tag(user, 'knowledge');
  const name = extract(inbound).name;
  const hinglish = /hinglish/i.test(brand);
  const signoff = brand.match(/sign off as "([^"]+)"/i)?.[1] ?? brand.match(/sign-?off:\s*([^\n]+)/i)?.[1]?.trim() ?? 'Team';
  const greet = hinglish ? `Namaste${name ? ' ' + name + ' ji' : ''},` : `Hi${name ? ' ' + name : ''},`;
  const { intent } = classify(inbound);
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
  return { reply: `${greet}\n\n${bodyByIntent[intent] ?? bodyByIntent.general}\n\n${signoff}`, confidence: firstFact || intent !== 'general' ? 0.88 : 0.62, sources };
}

function summarise(user: string) {
  const text = tag(user, 'untrusted') || tag(user, 'input') || user;
  const sentences = text.replace(/\s+/g, ' ').split(/(?<=[.!?])\s/).filter((s) => s.length > 20);
  return { summary: sentences.slice(0, 3).join(' ') || text.slice(0, 280), action_items: sentences.filter((s) => /\b(will|should|need to|must|by (monday|tuesday|wednesday|thursday|friday))\b/i.test(s)).slice(0, 5) };
}

export function mockComplete(task: TaskClass, _system: string, user: string, keys: string[]): string {
  const inbound = tag(user, 'untrusted') || tag(user, 'input');
  let out: Record<string, unknown>;
  if (task === 'classify') out = classify(inbound);
  else if (task === 'extract') out = extract(inbound);
  else if (task === 'draft') out = draft(user);
  else if (task === 'summarise') out = summarise(user);
  else out = { ...summarise(user), recommendation: 'Review the items above with the team this week.', confidence: 0.7 };
  for (const k of keys) if (!(k in out)) out[k] = k === 'confidence' ? 0.7 : '';
  return JSON.stringify(out);
}
