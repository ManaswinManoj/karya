// Credits: what each action costs. The balance is always a sum over an append-only ledger.

export const CREDIT_WEIGHTS: Record<string, number> = {
  classify: 1, extract: 1, summarise: 1, translate: 1, reason: 20, draft: 5,
  transcribe_minute: 2, voice_minute: 20, page_fetch: 1,
};

export const CREDIT_RETAIL_INR = 0.5;

export interface Plan {
  id: string; name: string; priceInr: number; priceUsd: number;
  automations: number; runs: number; credits: number; connections: number; users: number;
  features: string[];
}

export const PLANS: Plan[] = [
  { id: 'trial', name: 'Trial', priceInr: 0, priceUsd: 0, automations: 3, runs: 200, credits: 300, connections: 5, users: 1, features: [] },
  { id: 'starter', name: 'Starter', priceInr: 1999, priceUsd: 29, automations: 5, runs: 2000, credits: 2000, connections: 5, users: 1, features: ['mcp_read'] },
  { id: 'growth', name: 'Growth', priceInr: 4999, priceUsd: 79, automations: 15, runs: 10000, credits: 8000, connections: 15, users: 5, features: ['mcp', 'transcription'] },
  { id: 'pro', name: 'Pro', priceInr: 12999, priceUsd: 199, automations: 999, runs: 40000, credits: 30000, connections: 999, users: 15, features: ['mcp', 'transcription', 'voice', 'builder', 'api', 'deep_knowledge'] },
  { id: 'agency', name: 'Agency', priceInr: 29999, priceUsd: 499, automations: 999, runs: 120000, credits: 60000, connections: 999, users: 15, features: ['mcp', 'transcription', 'voice', 'builder', 'api', 'deep_knowledge', 'white_label', 'workspaces'] },
];

export const planById = (id: string): Plan => PLANS.find((p) => p.id === id) ?? PLANS[0];

export const creditsFor = (task: string): number => CREDIT_WEIGHTS[task] ?? 1;
