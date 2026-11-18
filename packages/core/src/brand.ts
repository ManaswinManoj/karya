// Brand Brain learning: turn a person's edit into candidate rules. A rule is promoted after
// 3 consistent signals, or at once when the person taps "Remember this".
import type { BrandProfile } from './harness.ts';

export interface Candidate { kind: 'signoff' | 'avoid' | 'prefer' | 'greeting'; value: string; rule: string }

const lines = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean);

export function learnFromEdit(draft: string, sent: string): Candidate[] {
  if (draft.trim() === sent.trim()) return [];
  const out: Candidate[] = [];
  const d = lines(draft), s = lines(sent);
  const lastD = d.at(-1) ?? '', lastS = s.at(-1) ?? '';
  // A new sign-off only when the old one was replaced (not kept with a note added after it),
  // and the new last line reads like a sign-off rather than a sentence or a P.S.
  const replaced = !s.includes(lastD);
  const looksLikeSignoff = lastS.length < 40 && !/[.?!:]$/.test(lastS) && !/^(p\.?\s?s\b|note\b)/i.test(lastS);
  if (lastS && lastD !== lastS && replaced && looksLikeSignoff) out.push({ kind: 'signoff', value: lastS, rule: `Sign off as "${lastS}"` });
  const firstD = d[0] ?? '', firstS = s[0] ?? '';
  if (firstS && firstD !== firstS && firstS.length < 40 && /^(hi|hello|dear|namaste|hey)/i.test(firstS))
    out.push({ kind: 'greeting', value: firstS.split(/[ ,]/)[0], rule: `Open with "${firstS.split(/[ ,]/)[0]}"` });
  // Phrases the person deleted (3+ words) become "avoid" candidates.
  const sentLower = sent.toLowerCase();
  for (const sentence of draft.split(/(?<=[.!?])\s+/)) {
    const t = sentence.trim();
    if (t.split(' ').length >= 3 && t.length < 120 && !sentLower.includes(t.toLowerCase()) && t !== lastD && t !== firstD)
      out.push({ kind: 'avoid', value: t, rule: `Avoid saying: "${t}"` });
  }
  return out.slice(0, 5);
}

export function applyRule(brand: BrandProfile, c: Candidate): BrandProfile {
  if (c.kind === 'signoff') return { ...brand, signoff: c.value };
  if (c.kind === 'avoid') return { ...brand, banned: [...new Set([...brand.banned, c.value])] };
  return { ...brand, rules: [...new Set([...brand.rules, c.rule])] };
}

export const PROMOTE_AFTER = 3;

// Brand Scan: build a first Brand Card from website text (no model needed for the basics).
export function brandFromText(businessName: string, text: string): BrandProfile {
  const t = text.replace(/\s+/g, ' ');
  const sentences = t.split(/(?<=[.!?])\s+/).filter((s) => s.length > 12 && s.length < 220);
  const facts = sentences.filter((s) => /(₹|rs\.?\s?\d|\d+\s?(am|pm)|open|price|starting|located|deliver|days|hours|call|whatsapp)/i.test(s)).slice(0, 12);
  const casual = (t.match(/!|\byou\b|\bwe\b/gi) ?? []).length > t.length / 400;
  const hindi = /[ऀ-ॿ]/.test(t) || /\b(ji|namaste|aap)\b/i.test(t);
  return {
    businessName: businessName || 'Your business',
    voice: casual ? 'Warm, friendly and concise' : 'Professional, clear and concise',
    language: hindi ? 'hinglish' : 'english',
    signoff: `Team ${(businessName || 'Support').split(' ')[0]}`,
    banned: [],
    rules: ['Never promise prices, dates or offers that are not in the facts'],
    facts: facts.length ? facts : sentences.slice(0, 6),
    examples: [],
  };
}
