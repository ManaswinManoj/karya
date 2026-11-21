// LLM Gateway: routes each task class to a model, uses the tenant's own key (BYOK) when present,
// falls back across providers, and reports tokens + cost for every call.
import type { TaskClass } from './types.ts';
import { mockComplete } from './mock-llm.ts';

export interface ModelInfo { id: string; provider: 'anthropic' | 'openai' | 'mock'; inUsd: number; outUsd: number; cacheReadUsd: number }

// USD per 1M tokens, list prices checked Nov 2026 (see docs/ARCHITECTURE.md).
export const MODELS: Record<string, ModelInfo> = {
  'claude-haiku-5-5': { id: 'claude-haiku-5-5', provider: 'anthropic', inUsd: 0.10, outUsd: 0.50, cacheReadUsd: 0.01 },
  'claude-sonnet-5-5': { id: 'claude-sonnet-5-5', provider: 'anthropic', inUsd: 2, outUsd: 10, cacheReadUsd: 0.10 },
  'claude-opus-5-5': { id: 'claude-opus-5-5', provider: 'anthropic', inUsd: 4, outUsd: 20, cacheReadUsd: 0.40 },
  'gpt-6-luna': { id: 'gpt-6-luna', provider: 'openai', inUsd: 0.10, outUsd: 0.50, cacheReadUsd: 0.01 },
  'gpt-6-sol': { id: 'gpt-6-sol', provider: 'openai', inUsd: 2, outUsd: 10, cacheReadUsd: 0.20 },
  'demo': { id: 'demo', provider: 'mock', inUsd: 0.10, outUsd: 0.50, cacheReadUsd: 0.01 },
};

// Task class -> ordered model choices (tier 0 = default, tier 1 = escalation).
export const DEFAULT_ROUTING: Record<TaskClass, string[]> = {
  classify: ['claude-haiku-5-5', 'gpt-6-luna'],
  extract: ['claude-haiku-5-5', 'gpt-6-luna'],
  summarise: ['claude-haiku-5-5', 'gpt-6-luna'],
  translate: ['claude-haiku-5-5', 'gpt-6-luna'],
  draft: ['claude-sonnet-5-5', 'gpt-6-sol'],
  reason: ['claude-opus-5-5', 'claude-sonnet-5-5'],
};
const ESCALATE: Record<string, string> = { 'claude-haiku-5-5': 'claude-sonnet-5-5', 'gpt-6-luna': 'gpt-6-sol', 'claude-sonnet-5-5': 'claude-opus-5-5' };

export interface Keys { anthropic?: string; openai?: string }

export interface CompleteRequest {
  task: TaskClass;
  system: string;          // stable, cacheable prefix
  user: string;            // per-run content
  jsonKeys?: string[];
  keys: Keys;              // tenant BYOK first, then platform keys
  escalate?: boolean;
  routing?: Record<TaskClass, string[]>;
}

export interface CompleteResult {
  text: string; model: string; provider: string;
  inTokens: number; outTokens: number; cachedTokens: number; costUsd: number; byok: boolean;
}

export const estTokens = (s: string): number => Math.ceil(s.length / 4);

export function costOf(model: ModelInfo, inTok: number, outTok: number, cached: number): number {
  return ((inTok - cached) * model.inUsd + cached * model.cacheReadUsd + outTok * model.outUsd) / 1e6;
}

async function callAnthropic(model: string, key: string, system: string, user: string) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model, max_tokens: 1024,
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: user }],
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!r.ok) throw new Error(`anthropic ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json() as any;
  return {
    text: j.content?.map((c: any) => c.text ?? '').join('') ?? '',
    inTokens: (j.usage?.input_tokens ?? 0) + (j.usage?.cache_read_input_tokens ?? 0),
    outTokens: j.usage?.output_tokens ?? 0,
    cachedTokens: j.usage?.cache_read_input_tokens ?? 0,
  };
}

async function callOpenAI(model: string, key: string, system: string, user: string) {
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!r.ok) throw new Error(`openai ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json() as any;
  return {
    text: j.choices?.[0]?.message?.content ?? '',
    inTokens: j.usage?.prompt_tokens ?? 0,
    outTokens: j.usage?.completion_tokens ?? 0,
    cachedTokens: j.usage?.prompt_tokens_details?.cached_tokens ?? 0,
  };
}

export async function complete(req: CompleteRequest): Promise<CompleteResult> {
  const routing = req.routing ?? DEFAULT_ROUTING;
  let chain = [...routing[req.task]];
  if (req.escalate) chain = chain.map((m) => ESCALATE[m] ?? m);
  const errors: string[] = [];
  for (const id of chain) {
    const m = MODELS[id];
    const key = m.provider === 'anthropic' ? req.keys.anthropic : m.provider === 'openai' ? req.keys.openai : undefined;
    if (!key) continue;
    try {
      const out = m.provider === 'anthropic'
        ? await callAnthropic(id, key, req.system, req.user)
        : await callOpenAI(id, key, req.system, req.user);
      return { ...out, model: id, provider: m.provider, costUsd: costOf(m, out.inTokens, out.outTokens, out.cachedTokens), byok: true };
    } catch (e) { errors.push(String(e)); }     // fall through to the next provider
  }
  // Keys exist but every provider failed: surface it, never silently swap in demo output.
  if (errors.length) throw new Error(`all providers failed: ${errors.join(' | ')}`);
  // Demo mode: no keys configured at all. Deterministic, offline.
  // Optional pretend latency, so demos and load tests behave like real model calls.
  const lag = Number(process.env.KARYA_MOCK_LATENCY_MS ?? 0);
  if (lag > 0) await new Promise((r) => setTimeout(r, lag));
  const text = mockComplete(req.task, req.system, req.user, req.jsonKeys ?? []);
  const inT = estTokens(req.system + req.user), outT = estTokens(text), cached = estTokens(req.system);
  const shadow = MODELS[chain[0]];            // cost as if the routed model had run
  return { text, model: `demo (${chain[0]})`, provider: 'mock', inTokens: inT, outTokens: outT, cachedTokens: cached, costUsd: costOf(shadow, inT, outT, cached), byok: false };
}
