# Review: UI, UX, CX, security and test evidence

The review was run with the ECC reviewer checklists (security-review, typescript, database, accessibility, verification-loop) and Ponytail's rules: minimal complete changes; never cut validation, security or error handling; add a test for risky logic.

## Test evidence (last run)

| Suite | Result |
|---|---|
| All unit + API + site tests (core, voice, CRM, orchestration, team, scale, tenancy, security, SEO audit, website↔app journey, password reset) | **81 / 81 pass** |
| Site audit (OpenSEO checks + AI-crawler access + scroll-craft copy rules), 72 pages | **0 critical, 0 warnings** |
| axe-core on every public page at 1280px and 390px (144 page loads) | **0 violations** |
| Strict TypeScript (core + API + site + web) | 0 errors |
| Browser journey in Chrome (desktop 1366×900 + mobile 390×844) | **32 / 32 steps pass** |
| axe-core (WCAG 2.1 AA + best practice), 31 screens | **0 serious / critical** |
| `docker compose config` for the Oracle deploy | valid (the image build itself wasn't run here: no Docker daemon in this sandbox) |
| Mobile horizontal overflow | none |
| JavaScript exceptions | none (the 8 console entries are the intentional 4xx responses from negative tests, incl. the 404 page check) |

## Round 5: website → sign in → app, reviewed with a CXO

The founder's review: the homepage looked like the inside of the app, and sign-in had no way back to the website. A CXO review agent wrote the brief, then signed off the rebuild over two rounds. Decisions and disagreements are in `docs/CX.md`.

- A real marketing homepage: hero copy, a finished sample card on first paint, How it works, a playable demo (autoplay in view; Pause, Play and Replay; language tabs), control, industries, automations, pricing, FAQ, a closing CTA.
- A website header with underlined current page, Sign in and Start free, "Open Karya" when signed in, a mobile menu sheet, and a sticky Start free on phones.
- Auth pages in the website's look: back to website, a reassurance column, show/hide password, optional WhatsApp number, a forgot-password route, and admin-issued one-time reset links.
- Onboarding with a header, labelled steps and Skip (lands on a sample voice note to approve). The app sidebar and More page link to Help and the website. Sign-out returns to the website with a notice.
- Optional split hostnames (`KARYA_APP_URL`, `KARYA_COOKIE_DOMAIN`) with cross-redirects, app-host OAuth and invite links, and robots blocked on the app host.
- Bugs found in review and fixed:
  - the mobile menu sheet collapsed (the header's `backdrop-filter` became the fixed sheet's containing block);
  - the demo looked empty before it played;
  - the "Karya is new" section showed with no contact configured.

## Round 4: the public website (scroll-craft + open-seo)

The React landing page was replaced by a generated static site served by the same server. Design followed scroll-craft's process end to end (`apps/site/BRIEF.md`, `apps/site/FINGERPRINTS.md`); SEO, AEO and GEO followed open-seo's audit and AI-visibility methods (`docs/SEO.md`).

- **Homepage = the product working.** Grammar "Live surface": a pinned act where a real Tamil voice note (output of the real engine on labelled sample data) flips sentence by sentence into English while a thread draws to each CRM field it filled, then the checks run and it waits for approval. Hindi and Telugu samples switch in place. No fake dashboards, no invented numbers.
- **Phone and reduced motion** get the same content without the pin: sentences flip as they cross the screen, or are shown complete.
- **Bugs found in the verify step and fixed:** a `.stage` class collision that pushed the approve button off screen; the stage-rule check naming the wrong rule (it now names the rule that actually matched); right-edge clipping on phones; not-yet-revealed text sitting at 16% opacity (failed contrast; now hidden until revealed, labels stay readable); an invalid `<dl>` child; meta descriptions cut off mid-sentence; a sample reply that didn't answer the customer's question.
- **Signed-in app** is `noindex`; `/` always serves the static homepage; sign-out lands there; the homepage email carries into signup.

## Round 3: the AI agent patterns, real CRMs, free hosting, onboarding

**The 8 agent patterns (from the infographic), as they stand now:**

| Pattern | Status |
|---|---|
| 1. Prompt chaining | ✅ Every automation is a chain of steps, with quality checks between them. |
| 2. Routing | ✅ Each message is sorted by intent (pricing, refund, spam…) and sent down the right path; each task is routed to the cheapest model that can do it. |
| 3. Parallelization | ✅ **Now truly concurrent.** The test proves 3 branches were running at the same moment. |
| 4. Orchestrator | ✅ **New.** It plans from your installed automations, hands off to each one, and loops are impossible. |
| 5. Evaluator-optimizer | ✅ Draft → checks → repair → retry, then escalate to a stronger model. (The judge is code rules, not a second AI.) |
| 6. ReAct loop | ❌ Not added, on purpose. The AI doesn't call tools freely; every action is a fixed, policy-checked step. |
| 7. Reflection | ⚠️ Partly: rule checks and repair, but the AI doesn't critique its own answer. |
| 8. Human in the loop | ✅ Approvals, payments and deletes always wait for a person, and autonomy is earned. |

**Bugs and gaps found by testing this round, all fixed:**
1. The web process was also processing runs. With `KARYA_ROLE=web` it now only queues. The 2-worker test caught this.
2. `/healthz` was answered by the web app's page instead of the health check.
3. A stage could be sent to Zoho's Lead Status with a value Zoho doesn't have, like "Hot". The editor now blocks saving until every stage is one of the CRM's own values.
4. After saving, the field editor forgot the CRM fields it had read.
5. The sign-in rate limit trusted `X-Forwarded-For` from anyone. Proxy headers are now trusted only when configured.
6. The multi-worker test could pass or fail depending on timing. It now waits for both workers to start, and demo AI calls can have a realistic delay (`KARYA_MOCK_LATENCY_MS`).

**Still not done:**
- Email verification and password reset. They need an email sender: Oracle's free tier includes Email Delivery, or use Resend or Amazon SES.
- Real Gmail, WhatsApp and Sheets sending.
- Payments (Razorpay).
- Live calls to Zoho, HubSpot, Sarvam and R2. They're built to each provider's documented API and tested against faithful fakes. Run one real record per CRM after adding your app keys.

## Voice Note to CRM: added and tested

- **Core tests (7):**
  - phone and lakh/crore normalisation;
  - grounding: invented numbers and amounts are flagged, and a stray "2" from "2BHK" doesn't count as hearing "2 crore";
  - choice limits, field-map validation and CRM field names;
  - script detection for 10 scripts;
  - ffmpeg conversion of 8 kHz phone audio to 16 kHz;
  - 25 s chunking with valid WAV headers;
  - Tamil, Hindi and Telugu notes running end to end, each with the right preset.
- **API tests (7):**
  - upload, then approval with audio, original and English text;
  - a correction is validated, then saved;
  - the audio plays only inside the owner's workspace;
  - webhook with a transcript, and webhook with base64 audio (raw audio is not left in the run);
  - a webhook destination on a private address is refused by the SSRF guard, and nothing is sent;
  - plan gate;
  - cross-tenant upload refused;
  - retention purge.
- **Browser journey (4 new steps):**
  - upgrade, switch on, and add a custom choice field;
  - upload a real WAV;
  - review a Tamil note on desktop and mobile, correct the budget, save;
  - verify the saved record.
  - axe found 0 serious issues on the two new screens.
- **Bug the journey caught:** an optional choice field the customer never mentioned was flagged as a problem, which pushed every note into "Check". Now an unheard optional choice is left blank, and only required fields are flagged.
- **Not verified here:** live calls to Sarvam. The sandbox can't reach external APIs, so the adapter follows Sarvam's documented `/speech-to-text` API (saaras:v3, `mode`). Run one real note after adding a key, and benchmark accuracy on the client's own WhatsApp and phone audio before promising it.

## Bugs the testing found, now fixed

1. **Learning picked up a "P.S." as the new sign-off.** An owner added a P.S. line, ticked "Remember", and every later reply signed off with the P.S. Now a sign-off is learned only when the old one is *replaced* and the new line reads like a sign-off. Regression test added.
2. **The first draft answered the wrong business.** Onboarding ran the template's generic sample (a flat enquiry) for a dental clinic. Now the first run is a customer asking *this* business for prices and timings, so the first draft is the "aha".
3. **The demo draft pasted the whole knowledge block.** It now picks the one or two sentences that answer the question.
4. **Brand Scan dropped short price facts** ("Root canal Rs 6000.") because of a 30-character minimum. Fixed, with a test.
5. **"What are your prices?" classified as "general"**, so it was flagged low-confidence. The pricing intent now handles plurals and Hindi "kitna".
6. **New automations showed "Suggest only"** but behaved as "Ask first". They now start at L1 "Ask first", matching the copy.
7. **Muted text contrast was 4.3:1** on beige panels, under AA. Darkened to pass 4.5:1.
8. **Onboarding progress had an aria-label on a plain div.** It is now a proper `progressbar`.
9. **The mobile top bar wrapped.** The business name is hidden on small screens (it's in the More tab).
10. **Card grids misaligned** because a sibling margin leaked into grid layouts.
11. **Lower-case server errors in toasts.** They are now capitalised.

## UX / CX review against the personas

**Owner-operator (Asha, dental clinic: phone-first, limited time, not technical)**
- Time to value: signup → Brand Card → three automations on → Gmail connected → first draft in Approvals in about 2 minutes, with no settings screens.
- Every approval card answers the four questions an owner has:
  - What came in?
  - What will be sent?
  - What happens if I tap Approve? (the consequence line)
  - Why was this flagged? (the risk chip and reason)
- Rejecting takes one tap on a reason chip. Nothing is ever sent on reject.
- Trust ladder: L1 "Ask first" by default. Auto-send unlocks after 20 approvals with under 10% edits, and requires a confirm. A rejection demotes one level. Low-confidence drafts still ask, even on auto-send.
- Hindi toggle on every screen; Hinglish replies when the brand language is Hinglish.

**Office manager / agency operator (batch work, many automations)**
- Batch "Approve all low-risk".
- Urgent items sort first.
- The Activity run story shows each step, the model used and what went out.
- A failed run can be replayed from the failed step, and the idempotency key prevents double sends.

**Developer / power user**
- Per-automation webhook with a secret, an MCP server URL plus API key, and an A2A agent card.
- Test runs with an editable JSON input that don't count against the plan.

**Platform admin**
- Tenants with plan, runs, AI cost, revenue and margin.
- Change plan, pause a tenant (kill switch).
- Routing table and plan limits.

### Recommended next UX steps (not built)
- An undo window (about 10 s) before a send leaves the outbox. The engine supports it via the wait node; the UI just needs it.
- WhatsApp-first approvals: approve from a WhatsApp message to the owner.
- A database-backed editor for plans and routing in Admin. Today they are code constants (shown read-only).
- Hindi coverage beyond navigation and key actions.

## Security review (ECC security-review checklist)

| Area | Status |
|---|---|
| AuthN | scrypt hashes; 256-bit session tokens stored hashed; HttpOnly + SameSite=Lax (+ Secure in production); 14-day expiry; logout deletes the session |
| Brute force | 20 auth attempts per minute per IP; 600 req/min per workspace; 300/min per webhook |
| AuthZ / tenancy | every query filters `workspace_id`; admin routes check `is_admin`; cross-tenant tests for runs, automations, approvals, knowledge, delete, MCP keys |
| CSRF | SameSite=Lax cookies, plus JSON-only bodies (a cross-site form can't send `application/json`) |
| Secrets | AES-256-GCM, per-workspace HKDF keys; never returned by any endpoint (tested); the server refuses to start in production without `KARYA_MASTER_KEY` |
| Injection | parameterised SQL everywhere; customer text is fenced as `<untrusted>`; tainted runs can't message outsiders |
| SSRF | `assertPublicUrl` on Brand Scan and `http.post`: https only, resolved IPs must be public, no redirects, size and time caps (tested) |
| Output / XSS | React escaping; no `dangerouslySetInnerHTML`; strict CSP (`script-src 'self'`), `frame-ancestors 'none'`, nosniff, referrer policy |
| Abuse of AI | budget per step, turn limits, grounding check, policy deny for discounts, money/delete always human |
| Webhooks | secret compared with `timingSafeEqual` |
| Known gaps | DNS-rebinding between lookup and fetch (pin the resolved IP in production via an undici dispatcher); no email verification or 2FA yet; rate limits are in-memory (move to Redis when there's more than one node) |

## Go-live checklist

1. Set `KARYA_MASTER_KEY` (32+ random bytes) and `NODE_ENV=production`, and put the server behind TLS.
2. Register the Zoho and HubSpot OAuth apps and put their client IDs and secrets in `.env` (steps in `deploy/DEPLOY.md`). For Google, Meta/WhatsApp and Microsoft, add adapters the same way.
3. Razorpay subscriptions: checkout first, then the webhook calls the plan change; remove the demo top-up.
4. Add email verification, password reset and TOTP 2FA for owners.
5. Deploy with `deploy/docker-compose.yml`: Litestream backups to R2 are already included.
6. Before turning on real auto-send, run the eval set per template with real models and keep edit rate and grounding failures on a dashboard.

## v7: design system and product UI

**Direction.** A research agent compared interactive SaaS sites and Indian SMB products. It chose "the approval desk": the product's own approve-first loop is the hero. The skill is in `.claude/skills/karya-web-design`. Brand rules are in `docs/BRAND.md`, and the product rules are in `.claude/skills/karya-product-ui` (built on github.com/dickwu/apple-design-skill; only referenced here, not copied).

**Website**
- New hero with an interactive approval desk: 8 jobs, each a real `runTemplateDemo` sample. Approve, Edit and Skip work. It plays through once while in view, and has a pause button and a reduced-motion fallback.
- Pages reordered: how it works, jobs shelf with icons, one dark voice-note band, industries, integrations (Live/Preview), trust, pricing cards, FAQ, and a night footer.
- New brand tokens, type scale and tick logo (favicon, logo.png and og.png regenerated).

**App**
- Shared tokens with the site.
- Sidebar: the current page shows as a raised card, plus a workspace card.
- Home: tiles that link somewhere (Needs you in marigold, Switched on, Credits, and This month once there are numbers), a Next step card, and drafts shown in marigold.
- Store and Yours are now cards with a job icon tile, app chips, and one action per card. Search has an icon, job chips have icons, and a segmented control switches Yours/Store.
- Approvals: the draft has the marigold "waiting for you" label used everywhere.
- Onboarding: job choices have icon tiles.

**Search.** "tally" now finds Payment Reminders, Invoice Automation and Expense Categorizer.

**Verified**
- 81 tests pass; audit 72 pages with 0 issues; typecheck and Vite build pass.
- e2e: 32 of 32 steps pass, with 0 serious or critical axe issues.
- axe on 72 pages at 2 widths: 0 serious or critical issues.
- Screenshot walk on desktop and phone: no sideways scroll and no page errors.

## v8: live 3D approval key (3d-web skill)

**References**
- Neo-Apple glass pin: materials and the high-key studio.
- Isometric flow: the story of work coming in, being drafted and approved.
- Wireframe hand: only the wireframe look, used for the blueprint toggle. The "control" theme was dropped as wrong for a trust product.
- Mindly: the layout, with a centred headline, the object below and glass cards joined by leader lines.

**Object and verb.** The Karya approval key; **hold to approve**. It's the product's own action.

**Geometry.** Everything is procedural, in millimetres (`apps/site/three/sdf.ts`): 2D signed-distance shapes, smooth union, marching squares, then extrude.
- 7 parts: base 64×64×6, housing 56/44, a heat-tinted spring, a lathe core Ø14, a lacquered keycap 42×42, a marigold tick (two melted capsules) and a glass cap 46×46.
- No model or video files.

**Look and lighting**
- Every part has two materials, one for the face and one for the edge: anisotropic brushed metal (textures made in code), clearcoat lacquer, iridescent steel and transmission glass.
- Lighting is a PMREM studio (softbox plus two strip lights) scaled to the page brightness and rotated by the cursor, or by phone tilt after the first hold.
- The canvas background is pre-compensated for ACES, so it lands exactly on the page paper colour.

**Scroll story**
- Cues are pinned to the story beats and framed by size, so they work on phones too: hero → close-up (1/12 slow motion) → apart (staggered explode, two-column glass labels) → around → back together.
- The hero cue is glued to the stage, so the key scrolls with the page.
- A blueprint toggle swaps every surface for its edges on the night colour.

**Hold interaction**
- One controller handles mouse, touch, the key itself (raycast), keyboard (hold Space or Enter) and screen readers (a plain activation approves at once).
- The click sound is made in code with Web Audio; there's a sound toggle and the setting is remembered.
- The sample says "nothing was sent".

**Finish and performance**
- Post: MSAA HDR → bloom (threshold above the paper, so only glints and the core glow) → ACES → grain.
- Adaptive quality: pixel ratio capped at 1.75 on phones; if it drops below 40 fps it lowers resolution, then turns bloom off.
- Shaders compile behind a poster, which is a still rendered from the same scene. Rendering pauses when the story is off screen.

**Fallbacks.** With reduced motion, Save-Data or no WebGL2, the 3D never loads. The poster shows and the story becomes a normal section. All text is in the HTML for search engines and AI crawlers.

**Size.** `key3d.js` is 157 kB gzipped and loads only on the homepage, after the page is idle. The poster is 9 kB. Rebuild with `cd apps/web && npm run build:3d`.

**App**
- The key still is used on the sign-in and sign-up pages and on the "Nothing waiting" screen.
- There's a one-time "Your first approval" card that points to Connections and the Store.
- Frosted top bar and toasts.
- Sample approvals now say "nothing was sent" instead of "sent".

**Verified**
- 81 tests pass; audit 72 pages with 0 issues.
- e2e: 32 of 32 steps pass, with 0 serious or critical axe issues.
- axe on 72 pages at 2 widths, and on the homepage with 3D on (desktop, phone and blueprint): 0 issues.
- WebGL screenshots of every beat on desktop and phone, plus the reduced-motion poster.
