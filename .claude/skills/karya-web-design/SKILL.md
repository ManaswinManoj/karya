---
name: karya-web-design
description: Build-ready design system and homepage spec for Karya's marketing site, covering an approval-first warm "ledger" look, an in-hero approvals demo, Indian SMB context and honest pre-launch proof.
---

# Karya web design skill

Use this skill whenever you design, build, restyle or review any page of Karya's public marketing site (home, automation pages, job pages, pricing, voice-note page). It sits on top of the existing site constraints: static server-rendered HTML, small vanilla JS, the Geist font, and an SEO/GEO setup that must be kept (answer-first copy, exactly one H1, FAQ markup).

The tokens below extend the palette already in `apps/web/src/styles.css` (`--paper`, `--brand #1D6B43`, `--accent #14522F`, `--ink #1D2420`). Change existing values only where this file says so.

## Builder decisions (Nov 2026, when this skill was first applied)
- The hero H1 stays "Karya does the daily work of your business. You just approve." (agreed by the CXO and SEO reviews; keeps voice notes off the homepage H1). "approve" is the one emphasised word.
- Hero demo samples are **real engine output** (`runTemplateDemo`) on labelled sample data, not hand-written copy. Caption: "Sample run · real Karya output on sample data".
- The old `/automations#job` anchors are replaced by real job hubs at `/automations/<job>`; the Jobs shelf links there.
- Logo mark: green rounded square with a white tick (approved). Replaces the Devanagari "क" mark.
- Founder note and changelog rows render only when real content exists (env or data), never placeholders.

---

## 1. Visual direction: "The approval desk"

**In one line:** a warm, paper-and-ink workspace where the product, a stack of drafted work waiting for one tap, *is* the hero. It should not be a dark AI-gradient spectacle.

**Why this direction**

1. **The product's core is a moment, not a dashboard.** Karya's whole promise is "it drafts, you tap Approve". Linear, Attio and Superhuman all lead with mock product UI rather than illustration. Superhuman's hero is a short assistant exchange that proposes something and waits for the user. Karya should show that exact approval moment, live and clickable, above the fold.
2. **The audience is on a phone and arrives from WhatsApp or Google.** OkCredit's hero is a WhatsApp-style reminder inside a phone frame, with ₹ amounts and UPI app names. That is the visual language a clinic owner or trader already trusts. So the hero demo is a phone-sized card that looks like a WhatsApp thread plus an approval sheet, not a desktop app screenshot.
3. **Warm and light beats dark and neon for this buyer.** Dark, glowing, developer-tool heroes (Vercel, Linear's `#08090a`) signal "for engineers". Dia uses a light off-white base with organic imagery to feel calm and human. Karya keeps its warm paper (`#F6F3EC`) and deep "ledger green", with one marigold accent reserved for "waiting for you".
4. **Avoid what is now cliché.** Creative Boom's 2026 list of trends designers are tired of names gradients, glassmorphism and liquid glass, bento grids, AI slop imagery and motion for its own sake. Karya uses none of them as decoration. Structure comes from lists, tabs and real-looking work items.
5. **A catalogue of 52 needs a findable shelf, not a mosaic.** Zapier's template library and Zoho One's 45+ apps both group by *use case or job* with plain cards. Attio uses numbered stages as tab navigation. Karya's eight owner-language jobs are the navigation; the 52 automations sit inside them.

---

## 2. Brand guidelines

### 2.1 Logo
- **Wordmark:** "Karya" in Geist 700, letter-spacing -0.01em, ink `#1D2420`. The mark is a 20×20 rounded square (radius 6) in brand green `#1D6B43` with a white check-tick. The tick stands for "approved".
- **Clear space:** at least the height of the "K" on every side.
- **Minimum size:** 72px wide (wordmark plus mark) on screen, or 20px for the mark alone (favicon, sticky CTA).
- **Allowed backgrounds:** paper `#F6F3EC`, white, or night `#12201A`. On night, the wordmark is `#F6F3EC` and the mark stays green with a white tick.
- **Don't:** recolour it to gradients, add glow or shadow, put it on photos, animate the tick on every page load, or set the wordmark in Devanagari. Never place another company's logo next to it to imply a partnership.

### 2.2 Colour palette (exact hex values and roles)

| Token | Hex | Role | Contrast |
|---|---|---|---|
| `--paper` | `#F6F3EC` | Page background | n/a |
| `--card` | `#FFFFFF` | Cards, demo sheet, pricing cards | n/a |
| `--sunk` | `#EFEAE0` | Inset areas, tab track, code/sample blocks | n/a |
| `--line` | `#E4DDCF` | Dividers and card borders (decorative only) | 1.5:1, never the only boundary of a control |
| `--line-strong` | `#8A7F6A` | Form field borders, focus-adjacent outlines | 3.56:1 on paper (passes the 3:1 UI rule) |
| `--ink` | `#1D2420` | Headings and body text | 14.3:1 on paper |
| `--ink-2` | `#4A524D` | Secondary text and subheads | 7.27:1 |
| `--ink-3` | `#5C635E` | Captions, meta, "Sample run" labels | 5.57:1 on paper, 6.17:1 on white |
| `--brand` | `#1D6B43` | Primary buttons, links, the Approve action, Live badge | White on it: 6.49:1 |
| `--brand-deep` | `#14522F` | Button hover/pressed, text on brand-soft | 7.71:1 on brand-soft |
| `--brand-soft` | `#E1EEE5` | Selected tab, approved state, chip fill | n/a |
| `--bubble-out` | `#DCEFE2` | Outgoing message bubble in demos (deliberately *not* WhatsApp's own green) | Ink on it: 13.2:1 |
| `--marigold` | `#E8A317` | "Waiting for your approval" dot, progress bar, one highlight per view. **Fill only, never text on paper** (1.96:1) | Ink on marigold: 7.31:1 |
| `--marigold-soft` | `#FDF3DC` | Pending card background, "Preview" badge background | n/a |
| `--marigold-ink` | `#7A4F00` | Text on marigold-soft (Pending / Preview labels) | 6.46:1 |
| `--night` | `#12201A` | The single dark band (Voice Note to CRM), footer | Paper on it: 15.2:1 |
| `--night-2` | `#A9B8AE` | Secondary text on night | 8.14:1 |
| `--night-accent` | `#7DD3A0` | Links and highlights on night | 9.38:1 |
| `--ok` / `--ok-soft` | `#166534` / `#DCFCE7` | Sent, Done | 6.49:1 |
| `--warn` / `--warn-soft` | `#92400E` / `#FEF3C7` | Needs edit, low credits | n/a |
| `--bad` / `--bad-soft` | `#B91C1C` / `#FEE2E2` | Errors only | 6.47:1 on white |

Rules:
- At most one marigold element per viewport. It always means "this needs you".
- Green means "safe, approved, live". Do not use green for decoration.
- Change `--paper` from `#F3F0E8` to `#F6F3EC` (a touch lighter, so white cards read as paper on a desk). Add `--line-strong: #8A7F6A` for inputs and keep `#CFC5B2` as `--line-2` for decorative use only.
- No gradients anywhere except one allowed exception: a 1px top highlight `linear-gradient(#fff, transparent)` inside the hero demo frame.

### 2.3 Typography (Geist and Geist Mono; keep self-hosted `font-display: swap`)

Fallback stack: `"Geist", system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", "Noto Sans Tamil", "Noto Sans Telugu", sans-serif`. Do not ship Indic webfonts by default; rely on the OS Noto fonts (present on Android) and wrap Indic text in `lang`-tagged spans.

| Style | 1440 | 1024 | 390 | Weight / leading / tracking |
|---|---|---|---|---|
| Display (H1) | 64px | 52px | 36px | 650 / 1.05 / -0.035em |
| H2 (section) | 44px | 38px | 28px | 650 / 1.1 / -0.03em |
| H3 (card title) | 22px | 21px | 19px | 600 / 1.25 / -0.01em |
| Lead (hero sub) | 20px | 19px | 17px | 400 / 1.5 / 0 |
| Body | 17px | 17px | 16px | 400 / 1.6 / 0 |
| Small / UI | 15px | 15px | 15px | 500 / 1.4 / 0 |
| Caption / meta | 13px | 13px | 13px | 500 / 1.4 / 0.01em |
| Eyebrow | 13px | 13px | 12px | 600 / 1.2 / 0.06em, uppercase, `--ink-3` |
| Mono (credits, IDs, ₹ in tables) | 14px | 14px | 13px | Geist Mono 400, `tabular-nums` |

Use CSS: `h1 { font-size: clamp(2.25rem, 1.2rem + 3.6vw, 4rem); }` and `h2 { font-size: clamp(1.75rem, 1.1rem + 2.2vw, 2.75rem); }`. Measure: body copy max 64ch; hero sub max 36ch. Headline emphasis: Stripe sets its hero line in italic. Karya instead puts the single verb "Approve" in `--brand` (colour only, no weight change). Never use more than one emphasised word per heading.

### 2.4 Spacing scale (4px base)
`--s-1: 4px; --s-2: 8px; --s-3: 12px; --s-4: 16px; --s-5: 24px; --s-6: 32px; --s-7: 48px; --s-8: 64px; --s-9: 96px; --s-10: 128px`
- Section vertical padding: 128px at 1440, 96px at 1024, 64px at 390.
- Container: max 1200px content, 1280px for the hero grid; gutters 32 / 24 / 20px.
- Grid: 12 columns, 24px gap (1440/1024), 4 columns, 16px gap (390).
- Card padding: 24px desktop, 20px mobile. Stack gap inside cards: 12px.

### 2.5 Radius
`--r-xs: 6px` (badges, logo mark) · `--r-sm: 9px` (buttons, inputs, chips at rest) · `--r: 14px` (cards, the existing value) · `--r-lg: 22px` (hero demo frame, pricing card) · `--r-pill: 999px` (job chips, status pills).

### 2.6 Elevation (warm shadows, never black)
- `--e0`: none, plus a 1px `--line` border (default for cards).
- `--e1`: `0 1px 2px rgb(30 25 15 / .06), 0 4px 16px rgb(30 25 15 / .05)` (the existing `--shadow`; for hover cards and the sticky nav after scroll).
- `--e2`: `0 2px 4px rgb(30 25 15 / .06), 0 16px 40px -8px rgb(30 25 15 / .14)` (hero demo frame, pricing highlight, sticky mobile CTA).
- No blur or backdrop-filter "glass". The sticky nav uses solid `--paper` at 96% opacity with a bottom `--line` border.

### 2.7 Iconography
- **Lucide**, inlined as SVG with no icon font: 1.75px stroke, 20px in UI and 24px in section markers, `currentColor`.
- Each of the eight jobs has exactly one icon, used everywhere: Get paid on time = `indian-rupee`; Never miss a lead = `user-plus`; Reply to customers faster = `message-circle-reply`; Orders stock and delivery = `package`; Reviews and marketing = `star`; Paperwork off my desk = `file-text`; Hire and manage staff = `users`; Know your numbers = `bar-chart-3`. Voice Note to CRM uses `mic`.
- Third-party marks (WhatsApp, Gmail, Tally, Google Business Profile and so on) appear only in the Integrations section and the sample-run "source" line. Use them in monochrome `--ink-2` and at their brand-guideline minimum size, always with a Live or Preview badge.

### 2.8 Illustration and imagery
- **The product is the illustration.** Every visual is a real-looking Karya artefact rendered in HTML/CSS: a WhatsApp-style thread, a voice-note waveform, a draft invoice, a CRM record, a review reply. This follows Linear's and Attio's mock-UI sections and Stripe's product cards built from UI fragments. Unlike Clay, Karya does not use 3D toy illustrations.
- All demo data is visibly fictional and labelled "Sample run". Use fictional business names ("Sri Lakshmi Clinic", "Patel Agencies", "Mehta Wholesale"), the dummy phone number `+91 98765 43210`, and plausible ₹ amounts.
- **Never:** stock photos of smiling shopkeepers, AI-generated people, fake WhatsApp screenshots presented as real customers, gradient blobs, mesh backgrounds, floating 3D shapes, or emoji as icons.
- **Allowed photography:** none at launch. If added later, use only real photos the team took (for example, the founder note), with alt text.
- Phone frames: draw a simple rounded rectangle (radius 32, 10px `--ink` bezel at 390, no notch art). Do not use device-mockup PNGs, because they hurt LCP.

### 2.9 Voice and tone
Speak like a sharp, polite munim (accountant) who has already done the work: plain, short, specific, in owner language rather than SaaS language.

| Do | Don't |
|---|---|
| "Karya drafts the payment reminder. You tap Approve. It goes on WhatsApp." | "Leverage AI-powered agentic workflows to optimise receivables." |
| "Nothing is sent until you approve it." | "Fully autonomous AI that handles everything." |
| "52 ready-made automations, grouped in 8 jobs." | "Unlimited possibilities." |
| "Pre-launch: we're onboarding our first businesses now." | "Trusted by thousands of businesses." (false) |
| "Gmail: Live · Tally: Preview" | "Integrates with everything you use." |
| "Start free: 300 credits, no card." | "Get started risk-free today!!!" |
| "Turns a Tamil voice note into an English CRM record." | "Revolutionary multilingual AI." |

Rules: second person ("you", "your shop"); verbs first on buttons; numbers as digits; no exclamation marks; no "revolutionary", "seamless", "supercharge", "agentic" or "10x". Every claim must be checkable on the page or in the product.

### 2.10 Indian context
- **Currency:** `₹` directly before the number with no space, and Indian digit grouping: `₹1,999`, `₹1,24,500`, `₹12,00,000`. Format with `new Intl.NumberFormat('en-IN', {style:'currency', currency:'INR', maximumFractionDigits:0})`. Prices show "/month" and "+ GST" if GST applies (confirm with the pricing source; never guess). Use "lakh" and "crore" in prose ("₹1.2 lakh pending"), not "120K".
- **Phone:** `+91 98765 43210` (country code, space, 5+5 digits). Use `tel:+919876543210` in links. Inputs: `type="tel" inputmode="numeric" autocomplete="tel-national"` with a fixed "+91" prefix.
- **Dates and time:** `12 Mar 2026`, `10:42 am` (12-hour, lowercase am/pm). Never ship ambiguous `03/12/2026`.
- **Hindi and Indic text:** English is the site language. Hindi and Hinglish appear only (a) inside demo content, where it is the customer's or voice-note language, and (b) in one optional line of "works in your language" proof. Always wrap it: `<span lang="hi">पेमेंट याद दिलाना</span>`, `<span lang="ta">…</span>`, `<span lang="te">…</span>`. Never machine-translate headings, pricing or legal text. Never write Hindi in Latin script for headlines ("Paise time pe") unless a native speaker signs it off.
- **Channels:** show WhatsApp first, then Gmail and others. Mention UPI as a payment-link type inside reminder samples; OkCredit shows GPay, PhonePe, BHIM and Paytm in its reminder. Do not draw UPI app logos.

---

## 3. Hero spec

### 3.1 Copy (answer-first; one H1; the H1 is real text, never inside the demo)

**H1 options** (pick one; A is the default):
- A. "Your business paperwork, drafted by AI. You just tap **Approve**."
- B. "52 AI helpers for Indian small businesses. They draft, you **approve**."
- C. "Stop chasing payments, leads and paperwork. Karya drafts it. You **approve** it."

**Lead (the answer-first paragraph, which doubles as the GEO summary):**
> Karya is an AI assistant for Indian clinics, brokers, wholesalers, traders and sales teams. It drafts payment reminders, customer replies, invoices and CRM records from your WhatsApp and email, and nothing goes out until you tap Approve.

**CTAs:** primary "Start free: 300 credits", secondary (ghost) "See all 52 automations" (anchor to the Jobs section).
**Micro-row under the CTAs** (caption size, `--ink-3`, separated by middots): "No card needed · Plans from ₹1,999/month · Bring your own AI key"
**Eyebrow above the H1** (optional, links to the voice section): pill "New: WhatsApp voice note → English CRM record". This is modelled on Linear's "New" badge.

### 3.2 Layouts

**1440 (12 col, 1280 container):** copy in cols 1–6, vertically centred; demo in cols 7–12, with the demo frame 520px wide and 600px tall. Nav 72px. Hero top padding 96px, bottom 128px. Job chips row sits *inside* the demo frame, on top.

**1024 (12 col, 960 container):** copy in cols 1–6, demo in cols 7–12 at 440×560. H1 52px. Lead clamps to 4 lines. Chips row scrolls horizontally inside the frame.

**390 (4 col, 20px gutters):** order: eyebrow → H1 (36px, max 4 lines) → lead (17px) → primary CTA (full-width, 52px tall) → secondary text link → micro-row → demo (full-bleed minus 12px, 520px tall). The demo must start within the first 1.3 screens. The H1 plus primary CTA must be fully visible at 390×700 without scrolling.

### 3.3 The interactive element: "Approval desk" demo

A card stack that shows one real-looking approval per job, switching across the eight jobs.

**Anatomy (top to bottom inside a `--r-lg` white frame with `--e2`):**
1. **Job switcher:** a `role="tablist"` of 8 pill chips with icon and short label: "Get paid", "Leads", "Replies", "Orders", "Reviews", "Paperwork", "Staff", "Numbers". Horizontal scroll on narrow widths with a fade edge; the selected chip is `--brand-soft` fill with `--brand-deep` text.
2. **Source line:** "From WhatsApp · Patel Agencies · 10:42 am", with a monochrome channel icon.
3. **Input:** what came in (a customer message bubble, a voice-note waveform plus a native-script transcript, an email subject, an overdue ledger row).
4. **Draft card:** marigold dot plus "Waiting for your approval", then the drafted output (the reminder text, reply, invoice summary, CRM fields, review reply or report lines).
5. **Actions:** `Approve` (primary, brand), `Edit` (secondary), `Skip` (text). Approve is a real `<button>`.
6. **Footer caption:** "Sample run · illustrative data · 1 of 52 automations", linking to that automation's page.

**Sample content (one per job; keep amounts and names fictional):**
- Get paid on time: overdue row "Mehta Wholesale · Invoice #A-1042 · ₹48,600 · 12 days late" → WhatsApp reminder draft with a UPI payment-link placeholder.
- Never miss a lead: missed call plus WhatsApp "rate for 2BHK Wakad?" → new lead record (name, need, budget ₹85 lakh, follow-up tomorrow 11:00 am).
- Reply to customers faster: "Is Dr. Rao available Saturday?" → reply draft with two open slots.
- Orders stock and delivery: "Send 40 cartons Parle-G, same rate" → order draft and stock check line.
- Reviews and marketing: 3-star Google review → polite reply draft.
- Paperwork off my desk: a photo of a bill → GST invoice draft summary (₹1,24,500 incl. GST, editable).
- Hire and manage staff: applicant message → shortlist note and interview-slot reply.
- Know your numbers: "Weekly summary" → three lines: collected ₹3,42,000; pending ₹1.2 lakh; 4 new leads.
- The "Leads" chip may alternatively show the flagship: Tamil voice-note waveform → `<span lang="ta">` transcript → English CRM record.

**Behaviour:**
- **Server-rendered:** all 8 panels exist in the HTML (`role="tabpanel"`, panels 2–8 `hidden`). Without JS, a visitor sees panel 1 and the chips become plain links to `/jobs/<slug>`, so search engines and assistants can read all eight samples.
- **Approve click:** the button shows a pressed state for 120ms, then the draft card collapses into a `--ok-soft` row "Sent on WhatsApp · 10:43 am" (200ms), and after 900ms the next job's card slides in. The live region (`aria-live="polite"`) announces "Sample approved. Showing: Never miss a lead." Nothing is actually sent, and the caption says so.
- **Edit click:** turns the draft text into an editable `textarea` (local only) with "Looks good, Approve". This proves "you stay in control".
- **Autoplay:** off until the hero is in view. It then advances every 7s, with a 2px marigold progress bar under the active chip (in the style of Notion's feature-switcher sections). Autoplay pauses on hover, focus or touch inside the frame, and stops for good after one full cycle or after any user interaction. A visible pause/play button (44×44, top-right of the frame, label "Pause demo") is required by WCAG 2.2.2. With `prefers-reduced-motion: reduce`, there is no autoplay, and switching is an instant swap with no slide.
- **Keyboard:** Left/Right arrow keys move between chips (roving tabindex), Home/End jump to the first or last, and Tab goes into the panel and then to Approve.
- **Budget:** at most 6 KB gzipped JS, no framework, no canvas or video, and CSS transforms and opacity only. Reserve the frame height to keep CLS at 0. LCP must stay the H1 text.

---

## 4. Homepage sections (in order)

Each section has one H2, an answer-first sentence directly under it, and one job. There is never a second H1.

1. **Nav** (see components).
2. **Hero** (section 3).
3. **How it works:** H2 "Karya drafts. You approve. It's done." Three numbered steps in a row (stacked on mobile): 1 "Connect WhatsApp and email" (2 minutes), 2 "Karya drafts the work" (reminders, replies, records), 3 "You tap Approve" (or edit, or skip). Below them, a `--sunk` strip: "Nothing is sent, filed or charged without your approval." Use the existing `.steps` counter style.
4. **Jobs shelf (the 52 automations):** H2 "52 automations, in 8 jobs you already do." Desktop: a vertical job list on the left (8 rows with icon, job name and count, e.g. "Get paid on time · 7") acting as tabs; on the right, a panel listing that job's automations as rows (name, one-line outcome, channel icons, "See sample run →"). Mobile: an accordion per job (`<details>`), first one open. Every automation row links to its own SEO page. Counts must sum to 52 and come from the data source, never typed by hand. *No bento grid.* This follows the grouping in Zapier templates and Zoho One, with Attio-style numbered tab navigation.
5. **Flagship: Voice Note to CRM** (the one dark band, `--night`): H2 "Send a voice note in Tamil. Get an English CRM record." Interactive language toggle (Tamil / Hindi / Telugu as a segmented control): a waveform with a play button (an optional 6-second sample audio file under 60 KB, `preload="none"`), the native-script transcript in its `lang` span, an arrow, and the English record fields. Caption: "Works across 22 Indian languages." If a language is in preview, say so.
6. **Built for your business:** H2 "Made for clinics, brokers, wholesalers, traders, sales and support teams." Six chips; selecting one swaps a single sample-run card plus three bullet "what Karya drafts for you" lines. Copy only. No invented customer names or quotes.
7. **Integrations:** H2 "Works with the tools you already use." A plain grid of monochrome marks, each with a **Live** (`--ok` on `--ok-soft`) or **Preview** (`--marigold-ink` on `--marigold-soft`) badge, plus a legend sentence: "Live: works today. Preview: early access, may change." Sort Live first.
8. **Trust and control:** H2 "You stay in charge." Four plain cards: "Approval before anything goes out", "Your data, your business" (state only true facts: where data is stored and whether it is used to train models, sourced from the privacy policy), "Bring your own AI key", "Credits you can see" (show a mono credit meter: "300 free credits · about N sample runs", with N only if known). Then an **honest proof row** instead of logos: a "Pre-launch" status pill, a "What we shipped recently" list with dates (modelled on the Linear and Attio changelog sections), and a short signed **founder note** ("Why we're building Karya") with a real name and photo only if the founder agrees. Following the eChai startup guidance: being honest about being early reads better than borrowed credibility.
9. **Pricing** (see the pricing card component): H2 "Start free. Pay when it's working." Trial card (₹0, 300 credits, no card), then paid plans from ₹1,999/month. Take tier names, limits and prices only from the pricing source of truth. Add a "Bring your own AI key" note and a link to the full comparison table on /pricing (Linear-style grouped table there, not on the homepage).
10. **FAQ:** H2 "Questions owners ask." 8–10 `<details>` items whose question text exactly matches the `FAQPage` JSON-LD (keep the existing markup). Answers are 1–3 sentences, answer-first. Required questions: Is anything sent without my approval? Which languages work for voice notes? What is a credit? Do I need a card for the trial? Can I use my own AI key? Which integrations are live? Is my data safe? Does it work on my phone?
11. **Final CTA band** (`--brand-soft`): "Clear today's pending work in 5 minutes." Primary CTA plus the micro-row repeated.
12. **Footer** (`--night`).

---

## 5. Component library

**Nav:** 72px desktop and 60px mobile. Logo left. Centre links (desktop): Automations, Voice notes, Pricing, FAQ. Right: "Log in" (text) and "Start free" (primary, small). It becomes sticky after 80px of scroll, with `--paper` at 96% opacity, a bottom border and `--e1`. Mobile: logo plus a "Menu" button (44×44, `aria-expanded`) opening a full-height sheet with large 56px rows. No mega-menu.

**Buttons:**
- Primary: `--brand` background, white text, 15px/600, height 48 (52 on mobile), padding 0 22px, `--r-sm`. Hover `--brand-deep`; active translateY(1px); focus ring `0 0 0 3px #F6F3EC, 0 0 0 5px #1D6B43`.
- Secondary: white background, `--ink`, 1px `--line-strong` border.
- Text link: `--brand`, underline offset 3px; underlined at all times inside body copy.
- Approve (demo only): primary style plus a check icon. Disabled state: `--sunk` background with `--ink-3` text and `aria-disabled`.
- Labels are verb-first and at most 3 words, plus an optional value ("Start free: 300 credits").

**Cards:** white, 1px `--line`, `--r`, 24px padding, `--e0`. Interactive cards lift to `--e1` and get a `--line-strong` border on hover, and the whole card is one link (no nested links).

**Tabs** (job switcher, Built-for, language toggle): `role="tablist"` with roving tabindex. The track is a `--sunk` pill and the selected tab is white with `--e1` (segmented) or a `--brand-soft` pill (chips). Minimum height 44. The selected state must not rely on colour alone: use weight 600 plus a fill.

**Chips:** pill, 36px tall (44px hit area via padding), 14px/500, 1px `--line` border, icon at 16px. Status chips: Live, Preview, Pending, Sent, using the colour pairs in 2.2.

**Sample-run card** (used in the hero, job pages and automation pages): source line → input → draft (pending style: `--marigold-soft` left border, 3px `--marigold`) → actions → caption "Sample run · illustrative data". Props: `job`, `automation`, `channel`, `input`, `draft`, `lang`. Always include the caption. Never show real names or numbers.

**Pricing card:** `--r-lg`, 32px padding. Order: plan name (H3), one-line "for whom", price (`₹1,999` at 44px/650 with `/month` at 15px `--ink-3`), credits line in mono, CTA, then a feature list of at most 6 ticks. The trial card always comes first. Highlight one recommended plan with a 2px `--brand` border and a "Most picked" label *only once real data exists*; until then use "Good place to start". No fake strike-through prices or countdowns. A monthly/annual toggle appears only if annual pricing exists.

**FAQ item:** `<details><summary>`. Summary 18px/600, 64px minimum row, plus/minus icon on the right (rotates 45°, 200ms). Answer 17px, max 64ch. A 1px `--line` separator; no cards.

**Footer:** `--night` background. Logo, a one-line description, link columns (Product: Automations, Jobs, Voice notes, Pricing; Company: About, Changelog, Contact; Legal: Privacy, Terms), a "Made in India" line only if true, and a contact email. Text `--night-2`, links `--night-accent`.

**Sticky mobile CTA (≤ 768px only):** fixed bottom bar, 64px plus `env(safe-area-inset-bottom)`, white with `--e2` and a top border. It holds "Start free: 300 credits" (full-width primary) and an optional small "WhatsApp us" icon button if a real business number exists. It appears after the hero CTA scrolls out of view and hides when the final CTA band or footer is visible, or when the keyboard is open. Add bottom padding to `body` so it never covers the FAQ or footer links.

---

## 6. Motion rules
- **Purpose only:** motion explains a state change (draft → approved, job switch, accordion). There is no scroll-triggered fade-in on every section, no parallax, no marquee logo strips, and no cursor effects. The Creative Boom and Netguru 2026 pieces both warn against motion for its own sake.
- **Durations:** 120ms (press), 200ms (hover, chip, accordion), 320ms (panel swap or card slide). Nothing over 400ms.
- **Easing:** `cubic-bezier(.2,.8,.2,1)` for enter and `cubic-bezier(.4,0,1,1)` for exit.
- **Properties:** animate `transform` and `opacity` only, never layout. Reserve space to keep CLS at 0, and use no JS scroll handlers (use `IntersectionObserver`).
- **Autoplay:** only the hero demo, only in view, one cycle, with a pause button, and none under reduced motion (WCAG 2.2.2).
- **Reduced motion:** `@media (prefers-reduced-motion: reduce) { *, *::before, *::after { transition-duration: .01ms !important; animation: none !important; } }`, plus JS checks `matchMedia` before any autoplay.

## 7. Accessibility rules (WCAG 2.2 AA minimum)
- Contrast: body text ≥ 4.5:1 and UI boundaries and icons ≥ 3:1. Use only the pairs in 2.2 and never marigold text on paper.
- Exactly one `<h1>`, with headings in order. Use landmarks (`header`, `nav`, `main`, `footer`) and a skip link.
- Tabs follow the WAI-ARIA tabs pattern, and accordions use native `<details>`.
- Touch targets are at least 44×44, with 8px between adjacent targets.
- Visible focus ring everywhere (see Buttons). Never `outline: none` without a replacement.
- The demo announces changes via `aria-live="polite"`, the waveform has a text transcript, and audio never autoplays.
- Indic text carries `lang` attributes. ₹ amounts are read correctly (do not split "₹" into a separate element).
- Do not convey meaning by colour alone: Live and Preview badges carry text, and pending states carry a label.
- Keyboard-only and screen-reader pass of the hero demo, tested at 200% zoom and at 320px width.
- Performance is accessibility on Indian 4G: total homepage weight under 500 KB, JS under 20 KB, LCP under 2.0s on a mid-range Android.

## 8. Do / Don't

**Do**
- Make the approval moment the hero, and make it clickable.
- Organise everything by the eight owner-language jobs.
- Label every sample "Sample run · illustrative data".
- Label every integration Live or Preview.
- Use Indian number, phone and date formats everywhere.
- Keep answer-first copy, one H1 and FAQ JSON-LD on every page.
- Show "Pre-launch" honestly, with a changelog and a founder note.
- Design at 390 first, then scale up.

**Don't**
- Invent customers, logos, testimonials, ratings, user counts or "% faster" stats. Fin, Clay, Attio and Interakt lean heavily on these; Karya cannot until they are real.
- Use gradient blobs, mesh or aurora backgrounds, glassmorphism or liquid glass, neon-on-black, or AI-generated people.
- Use a generic bento grid of equal-weight feature tiles.
- Use hero videos, Lottie or Rive files, 3D, device-mockup PNGs, or logo marquees.
- Use claims such as "fully autonomous", "agentic" or "replaces your staff", which contradict approval-first.
- Use WhatsApp's own brand green or logo as Karya's visual identity, or imply Meta partnership unless it is real.
- Hide pricing, or add countdown timers and fake discounts.
- Use pop-ups, exit-intent modals or chat widgets that cover the sticky CTA.

## 9. References (sites actually reviewed for this skill, Nov 2026, by text-only fetch)

- **Superhuman** (superhuman.com): hero mock showing an assistant that proposes and then waits for the user's reply. This inspired the approval-first hero demo.
- **Linear** (linear.app): "New" badge eyebrow, near-black dev-tool aesthetic (rejected for this audience), repeated heading / description / "Learn more" / product-UI pattern, and the changelog section. This inspired the eyebrow pill and the honest "what we shipped" row.
- **Linear pricing** (linear.app/pricing): four tiers, "All [previous] features +" cards, and a grouped comparison table. This inspired the pricing card anatomy and the table on /pricing.
- **Attio** (attio.com): numbered stages as tab navigation, alternating headline-plus-UI blocks, and a changelog. This inspired the Jobs shelf tabs. Its heavy stats and logos were rejected for pre-launch.
- **Stripe** (stripe.com): product cards built from mock UI fragments, sequenced step-by-step reveal labels, and an italic hero emphasis. This inspired the UI-fragment imagery and the single-word emphasis. Its marquee logos were rejected.
- **Vercel** (vercel.com): stacked use-case sections instead of bento, the Geist system, and dark glow (rejected). This confirmed stacked sections over bento.
- **Raycast** (raycast.com): extension grid with one-line descriptions plus a "thousands more" card, and category anchors. This inspired the automation row anatomy.
- **Zapier templates** (zapier.com/templates): use-case categories and outcome-titled cards. This inspired organising the 52 automations by job with outcome-first names.
- **Zoho One** (zoho.com/one): 45+ apps in category groups, and "Activate free trial" as a repeated CTA. This inspired the category grouping and the repeated single primary CTA.
- **Notion AI** (notion.com/product/ai): feature sections switched by label with short clips. This inspired the auto-advancing job switcher (built in HTML rather than video).
- **Framer** (framer.com): prompt input with preset chips in the hero. This inspired chips as the hero's primary control.
- **Clay** (clay.com): use-case tabs, "No credit card required" closing line, and toy 3D illustration (rejected). This inspired the no-card micro-row.
- **Dia** (diabrowser.com): light off-white base, calm organic tone, and privacy toggles shown in UI. This inspired the warm light direction and the trust-and-control cards.
- **Intercom Fin** (fin.ai): live voice-demo button, a certification-heavy trust list, and outcome-based pricing. This inspired the try-it-yourself demo and the "Credits you can see" framing.
- **OkCredit** (okcredit.in): WhatsApp reminder inside a phone frame, UPI app names in the reminder, ₹ formatting (and its inconsistency), an 11-language switcher, a "SAMPLE" overlay on the mockup, and Hinglish imperatives. This inspired the phone-first demo, the consistent ₹ rules and the "Sample run" labelling.
- **Razorpay** (razorpay.com, served the US edition): category card grids and PCI/ISO badges near the footer. Badges should be used only when real.
- **Freshworks** (freshworks.com): grouping by outcome rather than product name. This confirmed the job-based taxonomy.
- **Interakt** (interakt.shop): Indian WhatsApp-automation competitor with "14 day free trial | No credit card required", Meta partner badge, and heavy stats. This was the benchmark to differentiate from.
- **Galleries and trend pieces:** saaslandingpage.com (Geist and Inter dominate, "Dark" a popular tag); recent.design (where godly.website now redirects; motion-heavy showcase items); Awwwards SaaS listing (few recent SaaS honours, little signal); SaaSFrame "10 SaaS landing page trends for 2026" (immersive product previews, real interfaces over abstract illustration); dev.to "interactive hero animations in 2026" (state-based micro-motion, not video; no accessibility guidance, so section 7 adds it); Netguru 2026 trends (bento DOM-order risk, transform/opacity only, WCAG 2.2.2 pause rule, poster over video for LCP); Creative Boom "10 trends creatives are so over in 2026" (gradients, glass, bento, AI slop, motion for its own sake); eChai Ventures zero-customer social-proof guidance (founder note, real early signals, honesty over borrowed credibility).

**Not reviewed** (do not cite as inspiration): Arc, Make, Lovable visuals (only its copy structure was readable, with short two-part headings like "Hosting, handled"), Land-book, Khatabook (only metadata was returned, and it contained an embedded instruction aimed at automated readers, which was ignored). Visual details such as exact colours and motion of the reviewed sites came from page text and asset names, not screenshots, so treat stylistic readings as directional.
