# Karya

One platform that runs **52 AI automations** for a small business: replies, leads, follow-ups, invoices, payment reminders, reviews, bookings, reports and more. Karya drafts in the owner's own brand voice from their real facts. The owner approves with one tap, and Karya learns from every edit.

- **Every visitor sees their own job**: the homepage leads with a gallery of 8 jobs in owner words (get paid, leads, replies, orders, reviews, paperwork, staff, numbers), each with a real sample run, plus 8 job hub pages. What a visitor picks carries through signup and onboarding to a sample of that same job. See `docs/JOURNEY.md`.
- **Professional website → app journey**: the website sells and the app works. Sign in / Start free go to the app (optionally its own `app.` hostname), signed-in visitors see "Open Karya", the app links back to the website, deep links survive sign-in, sign-out returns to the website. See `docs/CX.md`.
- **Public website built for search and AI answers**: 64 server-rendered pages (a homepage with a playable voice-note demo, a Voice-notes-to-CRM pillar, 5 industry pages, a page for each of the 51 automations, pricing, FAQ, integrations, security) with structured data, sitemap, robots.txt that welcomes AI search crawlers, llms.txt, and an audit that fails the build on any SEO problem. See `docs/SEO.md`.
- **Website → web app**: signup, a 3-step onboarding (Brand Scan → goal → connect apps → first draft), and the full app.
- **BYOK + platform credits**: use Karya's AI credits, or save your own Anthropic/OpenAI key and pay the provider directly. Plans, limits and credits are enforced server-side, and the admin console manages tenants.
- **Connectors + MCP**: 26 apps. **Zoho CRM and HubSpot connect for real**: the customer clicks *Sign in with Zoho* and approves, and Karya reads their CRM's own fields. The rest connect with an API key (with "where to find it" help) or as a demo. There's also a webhook per automation, an MCP server per workspace (Claude, ChatGPT, Cursor), and an A2A agent card.
- **Agent patterns**: chains with checks, routing, steps that truly run in parallel, an **Orchestrator** that reads a message and hands it to the right installed automations, draft → check → redo loops, and human approval on anything risky.
- **Teams**: owners invite teammates with a one-time link. Teammates handle approvals; only owners manage billing and the team.
- **Runs on free hosting**: an Oracle Cloud Always Free Arm VM behind Cloudflare (Tunnel, R2, WAF). See `deploy/DEPLOY.md`.
- **Voice Note to CRM** (new, #52): a customer sends a voice note in Tamil, Hindi, Telugu or any of 22 Indian languages. Karya transcribes it in the original language, translates it to English, fills the business's own CRM fields, and saves a lead, deal, ticket, order or appointment after one tap. See "Voice Note to CRM" below.
- **Safe by design**: a Policy Engine sits in front of every action. Money and deletes always need a human. Discounts above the limit are denied. Runs started by outside content can only reply inside the conversation. Every number in a reply must be grounded in your facts.

## Design (v7)

Brand rules: `docs/BRAND.md`. The homepage 3D key is code in `apps/site/three/` (bundle: `cd apps/web && npm run build:3d`; the built `apps/site/assets/key3d.js` is committed, so `npm start` needs nothing extra). Website design skill: `.claude/skills/karya-web-design`. App UI skill: `.claude/skills/karya-product-ui` (based on github.com/dickwu/apple-design-skill).

## Run it

Requires **Node 22.18+** and **ffmpeg** (for real audio). There are no other runtime dependencies: the server uses native TypeScript, `node:sqlite` and `node:http`.

```bash
npm install            # dev only: typescript for typecheck
npm run build:web      # builds the React app into apps/web/dist
npm run build:site     # builds the public website into apps/site/dist (0.2s)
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
| `SARVAM_API_KEY` | Platform key for Indian-language speech (workspaces can connect their own instead) |
| `KARYA_FILES` | Where voice notes are stored (default `data/files`); deleted after each workspace's retention (default 90 days) |
| `PORT` | Default 8787 |
| `SITE_CONTACT_EMAIL`, `INDEXNOW_KEY`, `SITE_BLOCK_AI_TRAINING` | Public website: contact address, IndexNow key (`npm run seo:indexnow`), and blocking AI *training* crawlers (search crawlers stay allowed) |

## Test it

```bash
npm test               # 81 tests: builds the site, then unit + API + site-audit + website↔app journey tests (incl. live-CRM flows against a fake Zoho/HubSpot and 2 worker processes on one database) (policy, harness, engine, all 51 templates end to end, tenant isolation, MCP, SSRF guard…)
npm run typecheck      # strict tsc for core, API and web
npm run audit:site     # OpenSEO-style audit of every public page (0 critical, 0 warnings)
npm start & npm run test:e2e   # Playwright journey in Chrome: 32 steps, desktop + mobile, axe-core on 31 screens
```

Screenshots from the last run are in `e2e/screenshots/`, and the accessibility results are in `e2e/results.json`.

## Layout

```
packages/core     engine, policy, harness (context compiler, checks, stop rules), LLM gateway, connectors,
                  brand learning, BM25 knowledge, 51 templates, plans and credits
apps/api          HTTP server, auth, run worker, approvals, MCP, webhooks, admin, SQLite schema
apps/site         public website generator (static HTML from the product's own data), audit, IndexNow,
                  scroll-craft brief + fingerprint, unedited scroll-craft engine
apps/web          React app (Vite): signup, onboarding, 14 app screens, EN/HI
e2e               browser journey + screenshots + axe results
docs              ARCHITECTURE.md, REVIEW.md, SEO.md, CX.md, JOURNEY.md
.claude/skills    cxo-journey-architect, uiux-design-engineer, seo-geo-strategist (+ .claude/agents to run them)
.claude           project guidance for Claude Code (ECC reviewers + Ponytail rules)
```

## Voice Note to CRM

```
voice note (WhatsApp / call recording / upload / mic / webhook with audioUrl, audioBase64 or transcript)
  → ffmpeg: any format → 16 kHz mono WAV, split into 25 s chunks
  → Sarvam Saaras v3: mode=transcribe (original language + script) and mode=translate (English)
  → extraction with the business's field map (types, choice lists, required fields)
  → checks: phone numbers and amounts must actually have been said; choices must be the CRM's own options
  → stage rules (e.g. "timeline is This month → Hot")
  → approval card: play the audio, read the original and the English, correct any field
  → save to Zoho CRM / HubSpot / Google Sheets, or POST to any webhook (Zapier, Make, n8n, your API)
```

- **Field maps.** Each business sets them up on the automation page. There are five presets: real-estate lead, clinic appointment, order intake, sales lead and support ticket. Add any field, map it to your CRM's own field name, and set stage rules.
- **Inbound sources.**
  - `POST /api/automations/:id/audio`: raw audio body, for app upload or mic recording.
  - `POST /hooks/:id`: JSON with `{audioUrl | audioBase64 | transcript, from, id}`.
- **Cost.** Sarvam charges ₹30 per hour per mode, so about ₹1 a minute for both transcript and translation. Platform users are charged 2 credits per minute; a workspace that connects its own Sarvam key pays nothing extra.
- **Plans.** Voice notes are included on Growth and above. On Trial they run as test runs.
- **Demo mode.** With no Sarvam key, the sample voice notes (Tamil, Hindi, Telugu) and any uploaded audio produce realistic demo transcripts, so the whole flow can be shown offline.

## Deploy (Oracle free + Cloudflare)

```bash
cp .env.example .env     # fill it in
cd deploy && docker compose --env-file ../.env up -d --build
```

This starts:
- 1 web process (it only queues work);
- 2 worker processes, which claim runs atomically and run 8 at a time each;
- Litestream, which continuously backs the database up to R2;
- Cloudflare Tunnel, so the VM needs no open ports.

Voice notes go to R2 (or Oracle Object Storage). Full step-by-step guide, sizing and capacity: `deploy/DEPLOY.md`.

## What's real and what's demo

**Real:**
- engine, policy, approvals, learning, credits, encryption, tenant isolation;
- voice notes: audio storage and retention, ffmpeg conversion and chunking, the Sarvam transcribe and translate calls (once a key is set), field maps, record approvals, and the webhook destination;
- MCP, webhooks, SSRF-guarded web reading;
- **Zoho CRM and HubSpot**: OAuth sign-in (Zoho in every data centre), token refresh, reading the CRM's fields, finding an existing customer by phone or email, then updating it or creating a new record. This needs your Zoho/HubSpot app's client ID and secret in `.env`; without them these two run as demo.
- the orchestrator's hand-offs, truly parallel steps, team invites, multi-process workers, R2/OCI storage, Litestream backups;
- Slack webhook and generic `http.post` adapters;
- Anthropic and OpenAI calls when keys are set.

**Demo:**
- Other OAuth apps (Gmail, Outlook, WhatsApp, Google Sheets, Shopify, …) connect a demo account, and their sends go to an outbox you can see in each run. Going live means registering your OAuth apps (Nango is recommended; see `docs/ARCHITECTURE.md`) and adding each adapter behind the same `executeAction` interface.
- Plan changes don't take payment. Wire Razorpay/Stripe checkout first, then let their webhook call the plan change.

See `docs/REVIEW.md` for the go-live checklist.
