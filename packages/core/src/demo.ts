// Real engine output on labelled sample data, for the public website.
// Every example on the site comes from here, so marketing pages can never drift from what the product does.
import { executeGraph, newRunState } from './engine.ts';
import { runAiStep, type BrandProfile } from './harness.ts';
import { ACTIONS } from './connectors.ts';
import { DEMO_SAMPLES, transcribeAudio, type SpeechResult } from './speech.ts';
import { applyFieldMap, defaultFieldMap, schemaPrompt, type FieldMap, type Applied } from './fieldmap.ts';
import type { Template } from './templates.ts';

export const DEMO_BRAND: BrandProfile = {
  businessName: 'Meena Traders', voice: 'Warm, clear and concise', language: 'english', signoff: 'Team Meena Traders',
  banned: [], rules: ['Never promise prices, dates or offers that are not in the facts'],
  // Facts for the labelled sample business, written to match the questions in the template samples.
  facts: ['The 2BHK apartments in Baner are available, priced from ₹78 lakh.', 'Open Monday to Saturday, 10am to 7pm.', 'Site visits run daily from 10am to 6pm.', 'Standard delivery takes 3 working days.', 'A teeth cleaning costs ₹1,500.'], examples: [],
};
const DEMO_KNOWLEDGE = DEMO_BRAND.facts.map((text, i) => ({ id: `fact-${i + 1}`, text }));

export interface VoiceDemo {
  sample: string; preset: string; speech: SpeechResult; map: FieldMap; record: Applied;
  sentences: { native: string; english: string }[];
  /** For each filled field: which English sentence the value was heard in (-1 if not traceable). */
  evidence: Record<string, number>;
}

const splitSentences = (t: string) => t.split(/(?<=[.?!।])\s+/).map((s) => s.trim()).filter(Boolean);

export async function runVoiceDemo(sample: string, preset: string): Promise<VoiceDemo> {
  const speech = await transcribeAudio(null, { demoSample: sample });
  const map = defaultFieldMap(preset);
  const node = { id: 'extract', kind: 'ai_step' as const, task: 'extract' as const, output: [...map.fields.map((f) => f.key), 'confidence'], instruction: schemaPrompt(map) };
  const res = await runAiStep(node, { brand: DEMO_BRAND, knowledge: [], memory: '', input: speech.english, keys: {} });
  const record = applyFieldMap(map, res.output, `${speech.native} ${speech.english}`);
  const nat = splitSentences(speech.native), eng = splitSentences(speech.english);
  const n = Math.max(nat.length, eng.length);
  const sentences = Array.from({ length: n }, (_, i) => ({ native: nat[i] ?? '', english: eng[i] ?? '' }));
  const evidence: Record<string, number> = {};
  for (const f of map.fields) {
    const v = record.fields[f.key];
    if (v === '' || v == null || f.key === 'summary') continue;
    const raw = String(res.output[f.key] ?? v).toLowerCase();
    const digits = String(v).replace(/\D/g, '').slice(-10);
    const idx = sentences.findIndex((s) => {
      const e = s.english.toLowerCase();
      if (f.type === 'phone') return digits && s.english.replace(/\D/g, '').includes(digits);
      const first = raw.split(/\n/)[0].trim();
      return first && (e.includes(first) || first.split(/\s+/).filter((w) => w.length > 2).some((w) => e.includes(w)));
    });
    evidence[f.key] = idx;
  }
  return { sample, preset, speech, map, record, sentences, evidence };
}

export interface TemplateDemo {
  input: string;
  steps: string[];
  drafted?: string;                 // a reply / post / summary the owner would approve
  record?: Record<string, unknown>; // a CRM record
  actions: { action: string; label: string; to: string; body: string }[];
  credits: number;
}

/** Run a template's sample end to end with the demo model, approving every pause, and report what it produced. */
export async function runTemplateDemo(t: Template): Promise<TemplateDemo> {
  const sent: TemplateDemo['actions'] = [];
  const state = newRunState(t.sample);
  let credits = 0;
  const deps = {
    runAi: async (node: any, input: string) => {
      const weights: Record<string, number> = { classify: 1, extract: 1, summarise: 1, translate: 1, reason: 20, draft: 5 };
      credits += weights[node.task] ?? 1;
      return runAiStep(node, { brand: DEMO_BRAND, knowledge: DEMO_KNOWLEDGE, memory: '', input, keys: {} });
    },
    doAction: async (name: string, args: Record<string, any>) => {
      sent.push({ action: name, label: ACTIONS[name]?.label ?? name, to: String(args.to ?? args.channel ?? ''), body: String(args.body ?? args.text ?? args.note ?? '').slice(0, 600) });
      return { ok: true };
    },
    createApproval: () => 'demo', policy: { tenant: { maxDiscount: 10, allowedDomains: [] }, autonomy: 0 as const },
    save: () => {}, now: () => Date.now(),
  };
  let r = await executeGraph(t.graph, state, deps);
  for (let i = 0; i < 6 && (r.status === 'waiting_approval' || r.status === 'waiting'); i++) {
    if (r.status === 'waiting_approval') state.vars.__approval = { approved: true };
    if (r.status === 'waiting') state.resumeAt = 1;
    r = await executeGraph(t.graph, state, deps);
  }
  const v = state.vars as any;
  const input = String(t.sample.text ?? t.sample.transcript ?? (t.sample.demoSample ? DEMO_SAMPLES[String(t.sample.demoSample)]?.english : '') ?? '');
  return {
    input, steps: state.steps.map((s) => s.note), credits,
    drafted: v.draft?.reply ?? v.draft1?.reply ?? v.extract?.record ?? v.sum?.summary ?? v.report?.summary ?? (v.analyse ? `${v.analyse.summary}\n\nNext: ${v.analyse.recommendation}` : undefined),
    record: v.crm?.fields,
    actions: sent,
  };
}
