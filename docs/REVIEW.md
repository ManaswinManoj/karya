# Review: UI, UX, CX, security and test evidence

The review was run with the ECC reviewer checklists (security-review, typescript, database, accessibility, verification-loop) and Ponytail's rules: minimal complete changes; never cut validation, security or error handling; add a test for risky logic.

## Test evidence (last run)

| Suite | Result |
|---|---|
| Core unit tests: policy, harness, grounding, engine approve/resume, spam stop, autonomy, knowledge, brand learning, brand scan, SSRF guard, **all 51 templates end to end** | 19 / 19 pass |
| API tests: auth, validation, onboarding, run → approve-with-edit → single send, reject, **cross-tenant isolation**, BYOK encryption at rest, connections, autonomy guard, plan limits, webhook secret, MCP scoping and plan gating, A2A card, brand learning and revert, security headers, body limits | 15 / 15 pass |
| Strict TypeScript (core + API + web) | 0 errors |
| Browser journey in Chrome (desktop 1366×900 + mobile 390×844) | 16 / 16 steps pass |
| axe-core (WCAG 2.1 AA + best practice), 22 screens | **0 serious / critical** |
| Mobile horizontal overflow | none |
| JavaScript exceptions | none (the 7 console entries are the intentional 4xx responses from negative tests) |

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
2. Register OAuth apps (Google, Meta/WhatsApp Cloud API, Zoho, Microsoft), ideally through self-hosted Nango, and implement each adapter in `executeAction`.
3. Razorpay subscriptions: checkout first, then the webhook calls the plan change; remove the demo top-up.
4. Add email verification, password reset and TOTP 2FA for owners.
5. Back up SQLite with Litestream, or move to Postgres (see `ARCHITECTURE.md`).
6. Before turning on real auto-send, run the eval set per template with real models and keep edit rate and grounding failures on a dashboard.
