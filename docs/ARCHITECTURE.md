# Karya architecture

## Request → run → approval → send

```
inbound (webhook / MCP / test / schedule)
   │
   ▼
startRun ── entitlements: workspace paused? automation on? monthly runs? credits (unless BYOK)?
   │
   ▼
worker (1 s tick, one run at a time per process; queued + waits whose time has come)
   │
   ▼
executeGraph (packages/core/src/engine.ts)  ── deterministic graph, max 200 nodes per run
   ├─ trigger   marks the run TAINTED if the source is outside content (email, whatsapp, web, form, review…)
   ├─ ai_step   runAiStep: context compiler → model → JSON → checks → repair (≤ maxTurns) → stop rule
   ├─ branch / function / loop / wait / parallel
   ├─ approval  autonomy ≥ L2 and confident → auto; else create Approval and pause
   └─ action    Policy Engine decide() → allow | approve | deny → idempotent executeAction
```

## Voice Note to CRM (packages/core/src/speech.ts, fieldmap.ts)

Graph: `trigger(voice.note)` → `speech` → `ai_step extract (fieldMap)` → `function apply_field_map` → `approval` → `action crm.upsert_record` → `notify.owner`.

- **`speech` node.** The runner resolves the audio from an uploaded file, a public URL (behind the SSRF guard, 25 MB cap) or base64. It converts it with ffmpeg and splits it into 25 s chunks, because Sarvam REST takes up to 30 s per request. Each chunk gets two calls, `mode=transcribe` and `mode=translate`, with retries on 429 and 5xx. The step records the language, both texts, duration and cost. A transcript can be supplied instead (`provider: text`); it is translated by the LLM gateway when keys exist.
- **Field map.** Stored per automation. The engine turns it into the extraction schema (keys, types, choice lists). `applyFieldMap` then:
  - normalises phone numbers to +91 and converts rupee amounts ("85 lakh" → 8500000);
  - only accepts the CRM's own options for choice fields;
  - checks that every phone number and amount was actually spoken (in the original or the English);
  - applies stage rules.

  Problems force human review, even at higher autonomy levels. Values a person types on the approval card are trusted, but are re-cleaned with the same rules.
- **Taint.** Voice notes count as outside content (`voice.*` sources). The record write is `internal_write`. The only place it can call out is the business's own webhook, which goes through `assertPublicUrl`.
- **Storage.** Audio is kept in `KARYA_FILES/<workspace>/`, mode 0600, and served only to that workspace. An hourly purge deletes files older than `audioRetentionDays` (default 90), which supports DPDP data minimisation. Transcripts stay in the run log.

## Harness (packages/core/src/harness.ts)

- **Context compiler.** Layers go in a fixed order: constitution → step spec → brand → examples → memory → knowledge → input. The stable layers come first so the prompt cache hits. Each layer has its own token budget. Untrusted input is wrapped in `<untrusted>` and treated as data.
- **Checks.** These are:
  - required keys;
  - banned phrases;
  - sign-off present on drafts;
  - **grounding**: every number in a reply must appear in the facts or knowledge;
  - "never promise/say X" rules.
- **Stop rules.** `done`, `turn_limit`, `budget` (default $0.05 per step), `no_progress`, `low_confidence` (below 0.7 forces human review even on auto-send), and `provider_error`.
- **Repair loop.** Failed checks are fed back to the model, with one escalation to a stronger model.

## Policy Engine (packages/core/src/policy.ts)

Rules are applied in order:

1. `money` / `delete` side effects without a human → **approve**, at every autonomy level.
2. `discountPercent` above the workspace max → **deny**.
3. `external_send` on a tainted run to anyone outside the thread participants → **deny**.
4. Recipient domain outside the allowlist (if set) → **deny**.
5. Autonomy below L2 without a human → **approve**.

## LLM gateway (packages/core/src/llm.ts)

The gateway routes by task class:

| Task class | Model |
| --- | --- |
| classify / extract / summarise | Haiku-class |
| draft | Sonnet-class |
| reason | Opus-class |

It falls back to the other provider when one fails and computes cost per call. BYOK keys are decrypted per run.

If keys exist and every provider fails, it **throws**. It never silently fakes an answer. With no keys at all, the demo model runs and reports the cost the routed model *would* have had.

## Brand Brain (packages/core/src/brand.ts)

- **Brand Scan** turns website or pasted text into a Brand Card (voice, language incl. Hinglish, sign-off, facts, default rule) and a knowledge document.
- **Learning from edits.** An edit produces candidates: a sign-off (only when the old one was *replaced*), a greeting, or "avoid" phrases (deleted sentences).
- **Promotion.** A candidate becomes a rule after 3 signals, or at once with "Remember this". Each promotion is a new version; every version is kept and can be restored.

## Data and tenancy (apps/api/src/db.ts)

- SQLite (WAL) for a single node. Every table carries `workspace_id`, and every query filters on it. This is tested: workspace B gets 404s for everything belonging to A.
- Secrets (BYOK keys, API-key connections) use **AES-256-GCM** with a per-workspace key derived by **HKDF** from `KARYA_MASTER_KEY`.
- Passwords use **scrypt**. Session tokens and API keys are stored only as SHA-256 hashes.
- Credits are an append-only **ledger**; the balance is always a sum.
- **Idempotency** table `(workspace, run:key)` gives exactly-once sends: a retried or replayed run never sends twice.

## Interfaces

| Surface | Auth | Notes |
|---|---|---|
| `/api/*` | HttpOnly SameSite=Lax session cookie | JSON only (415 otherwise), 1 MB body cap, per-IP auth rate limit, per-workspace rate limit |
| `/hooks/:automationId` | `x-karya-secret` (timing-safe compare) | 300/min per workspace |
| `/mcp/:workspaceId` | `Bearer kar_…` API key of that workspace | JSON-RPC 2.0. Tools: list_automations, search_knowledge, get_brand_facts, list_pending_approvals (Starter+), run_automation (Growth+). Runs still go through policy and approvals |
| `/a2a/:workspaceId/agent-card.json` | public | Lists active skills |
| outbound fetch | — | `assertPublicUrl`: https only, DNS-resolved public IPs only, no redirects, 15 s timeout, size caps |

## Scaling path (when one node isn't enough)

1. **Postgres** with row-level security on `workspace_id`. The schema maps 1:1.
2. **Worker → durable queue.** Use Postgres `SKIP LOCKED`, or Temporal/Inngest for long waits. Run state is already a serialisable JSON cursor, so runs resume anywhere.
3. **OAuth via Nango** (self-hosted): token refresh, 250+ APIs. Adapters plug into `executeAction`.
4. **Model gateway.** Per-tenant budgets and caching are already in place. Add Batch API for reports and digests (50% cheaper).
5. **Observability.** Every step is already logged in the run state. Export OpenTelemetry spans per node.

With SQLite plus one worker, the realistic ceiling is about 50–100 runs/second, which is plenty for the first ~2,000 workspaces. The hot path is the model call, not the engine.
