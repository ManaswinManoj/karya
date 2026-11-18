# Karya

One platform that runs **all 51 AI automations** for a small business: replies, leads, follow-ups, invoices, payment reminders, reviews, bookings, reports and more. Karya drafts in the owner's own brand voice from their real facts. The owner approves with one tap, and Karya learns from every edit.

- **Website → web app**: marketing site, signup, a 3-step onboarding (Brand Scan → goal → connect apps → first draft), and the full app.
- **BYOK + platform credits**: use Karya's AI credits, or save your own Anthropic/OpenAI key and pay the provider directly. Plans, limits and credits are enforced server-side, and the admin console manages tenants.
- **Connectors + MCP**: 25 apps (OAuth or API key with "where to find it" help), a webhook per automation, an MCP server per workspace (Claude, ChatGPT, Cursor), and an A2A agent card.
- **Safe by design**: a Policy Engine sits in front of every action. Money and deletes always need a human. Discounts above the limit are denied. Runs started by outside content can only reply inside the conversation. Every number in a reply must be grounded in your facts.

## Run it

Requires **Node 22.18+**. There are no other runtime dependencies: the server uses native TypeScript, `node:sqlite` and `node:http`.

```bash
npm install            # dev only: typescript for typecheck
npm run build:web      # builds the React app into apps/web/dist
KARYA_MASTER_KEY=$(openssl rand -hex 32) npm start
# open http://localhost:8787
```

The first account to sign up becomes the platform admin (or set `KARYA_ADMIN_EMAIL`).

With no AI keys set, Karya runs in **demo mode**. A deterministic local model exercises every path, so it works fully offline. Set `ANTHROPIC_API_KEY` and/or `OPENAI_API_KEY` for real models. See `.env.example`.

| Variable | Purpose |
|---|---|
| `KARYA_MASTER_KEY` | **Required in production.** Root key for per-workspace envelope encryption of keys and secrets |
| `KARYA_DB` | SQLite file path (default `karya.db`) |
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` | Platform AI keys (used when a workspace has no BYOK key) |
| `KARYA_ADMIN_EMAIL` | Email that becomes admin on signup |
| `PORT` | Default 8787 |

## Test it

```bash
npm test               # 34 unit + API tests (policy, harness, engine, all 51 templates end to end, tenant isolation, MCP, SSRF guard…)
npm run typecheck      # strict tsc for core, API and web
npm start & npm run test:e2e   # Playwright journey in Chrome: 16 steps, desktop + mobile, axe-core on 22 screens
```

Screenshots from the last run are in `e2e/screenshots/`, and the accessibility results are in `e2e/results.json`.

## Layout

```
packages/core     engine, policy, harness (context compiler, checks, stop rules), LLM gateway, connectors,
                  brand learning, BM25 knowledge, 51 templates, plans and credits
apps/api          HTTP server, auth, run worker, approvals, MCP, webhooks, admin, SQLite schema
apps/web          React app (Vite): marketing, onboarding, 14 app screens, EN/HI
e2e               browser journey + screenshots + axe results
docs              ARCHITECTURE.md, REVIEW.md (UX/CX + security review, test evidence)
.claude           project guidance for Claude Code (ECC reviewers + Ponytail rules)
```

## What's real and what's demo

**Real:**
- engine, policy, approvals, learning, credits, encryption, tenant isolation;
- MCP, webhooks, SSRF-guarded web reading;
- Slack webhook and generic `http.post` adapters;
- Anthropic and OpenAI calls when keys are set.

**Demo:**
- OAuth apps (Gmail, WhatsApp, Zoho, …) connect a demo account, and their sends go to an outbox you can see in each run. Going live means registering your OAuth apps (Nango is recommended; see `docs/ARCHITECTURE.md`) and adding each adapter behind the same `executeAction` interface.
- Plan changes don't take payment. Wire Razorpay/Stripe checkout first, then let their webhook call the plan change.

See `docs/REVIEW.md` for the go-live checklist.
