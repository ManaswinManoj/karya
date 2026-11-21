# Karya website: SEO, AEO and GEO

How the public website is built to be found by Google, and to be quoted by ChatGPT, Perplexity, Claude, Gemini and Google AI Overviews. Methods come from two MIT-licensed repos:

- **open-seo** (github.com/every-app/open-seo): its site-audit checks and thresholds, its AI-visibility (robots.txt crawler access) audit, and its "deslop" writing rules.
- **scroll-craft** (github.com/nateherkai/scroll-craft): the homepage design process (brief, feeling curve, grammar choice, signature move, fingerprint gate, verify step) and its unedited scroll engine.

## The next SEO move

Own the query cluster **"voice note to CRM" in Indian languages**. Tools that push WhatsApp leads into Zoho or HubSpot already exist (Wati, Interakt, Go4whatsup, TimelinesAI), and Meta launched Business AI on WhatsApp in India in May 2026. None of them is built around a Tamil, Hindi or Telugu *voice note* becoming checked CRM fields that a person approves. That is the wedge. The `/voice-notes-to-crm` pillar and the five industry pages target it; the 51 automation pages give long-tail coverage under it.

**Brand risk:** "Kaarya AI" exists on Product Hunt. Check trademark and the domain before launch, and consider a distinguishing domain (for example karya.in vs a `getkarya`-style name).

## What is on the site (72 pages + 404)

Since the journey rework (docs/JOURNEY.md): the homepage targets the shared outcome ("AI automations for Indian small businesses"), with an 8-job gallery and ItemList; 8 job hubs at `/automations/<job>` (CollectionPage, ItemList, FAQPage) target category queries such as "payment reminder automation"; the voice-notes title moved to the pillar page.

AI prompts to check monthly: payment reminder automation for small business India · how to send WhatsApp payment reminders automatically · app to remind customers about udhaar on WhatsApp · AI automation tools for small business India · best WhatsApp CRM for Indian small business · automate lead follow-up on WhatsApp India · AI to reply to Google reviews for a small business · turn WhatsApp voice notes into CRM leads in Hindi or Tamil · GST invoice automation for small business · AI back office tools for Indian MSMEs with approval before sending.

Places to get listed: Techjockey (small-business WhatsApp software), OfficeChai "AI for MSME" list, G2.

### Original page families

| Page family | URLs | Target intent | Structured data |
| --- | --- | --- | --- |
| Home | `/` | Brand + "WhatsApp voice note to CRM" | Organization, WebSite, SoftwareApplication (INR offers), FAQPage |
| Pillar | `/voice-notes-to-crm` | "voice note to CRM", "Tamil/Hindi voice note to Zoho" | FAQPage, BreadcrumbList |
| Industries (5) | `/industries/real-estate`, `/clinics`, `/wholesale-orders`, `/sales-teams`, `/customer-support` | "real estate lead capture WhatsApp India", "clinic appointment WhatsApp" | FAQPage, BreadcrumbList |
| Automations hub + 51 pages | `/automations`, `/automations/{id}` | "{task} automation for small business" | ItemList, FAQPage, BreadcrumbList |
| Pricing | `/pricing` | "Karya pricing", "AI automation pricing India" | SoftwareApplication Offers |
| FAQ, Integrations, Security | `/faq`, `/integrations`, `/security` | Objection-handling, "works with Zoho CRM" | FAQPage |

Every page is server-rendered HTML: crawlers and AI fetchers that do not run JavaScript see all the text. The signed-in app (`/app`, `/login`, `/signup`) is `noindex` and disallowed in robots.txt.

## AEO / GEO (being quoted by AI answers)

- **The homepage hero answers the question in its first screen** (what, for whom, which CRMs, price), and the finished sample card is in the HTML, so crawlers and link previews see the result, not an empty demo.
- **Answer first.** Every page opens with a one-paragraph answer under the H1 that names Karya, says what it does and what the reader approves. AI answers lift these paragraphs.
- **Real, specific facts.** Prices, credit costs and the sample runs are generated from the product's own code (`PLANS`, `CREDIT_WEIGHTS`, `runVoiceDemo`, `runTemplateDemo`), so the site can never drift from the product. No invented stats, no review stars (a test fails if `aggregateRating` appears).
- **FAQs with real questions**, marked up as FAQPage, three per automation and up to fourteen site-wide.
- **llms.txt and llms-full.txt** list every page with a one-line summary for AI assistants.
- **Crawler access.** robots.txt allows the AI *search* crawlers (OAI-SearchBot, ChatGPT-User, PerplexityBot, Claude-SearchBot, ClaudeBot, Googlebot, Bingbot). AI *training* crawlers (GPTBot, Google-Extended, CCBot…) are allowed by default; set `SITE_BLOCK_AI_TRAINING=1` to block them without affecting search.
- **IndexNow** (`npm run seo:indexnow`) pings Bing after each deploy. ChatGPT search and Copilot draw on Bing's index, so this is the quickest route into AI answers.

## Technical SEO

- One canonical per page, absolute, from `KARYA_PUBLIC_URL` (the HTML holds `__ORIGIN__`, replaced when served).
- 301s for old and duplicate URLs (trailing slashes, `/index.html`, `/home`, `/automations/voice-to-crm`), real 404 status for unknown URLs.
- Content-hashed CSS/JS under `/s/` with a one-year immutable cache; one preloaded variable font; no third-party scripts.
- sitemap.xml with lastmod and priorities; Open Graph and Twitter cards with a 1200×630 image.

## How it is checked

`apps/site/audit.ts` re-implements open-seo's site audit against the built pages, and `npm test` runs it. A build fails on any warning:

- title 10–60 characters and unique; meta description 70–160 and unique
- exactly one H1; no skipped heading levels; at least 150 words in `<main>`; no JavaScript shell
- self-referencing canonical; no broken internal links; no orphan pages; every indexable page in the sitemap, no noindex page in it
- JSON-LD parses, has `@context`/`@type`, FAQPage and BreadcrumbList are complete
- AI search crawlers not blocked; `/app` disallowed; sitemap named in robots.txt; llms.txt present with working links
- scroll-craft's copy rules: no em dashes, no filler words ("seamless", "elevate"…), no scroll cues

A second test breaks a copy of the site on purpose and confirms the audit catches each problem.

**Current result:** 64 pages, 0 critical, 0 warnings. Titles 42–60 characters, descriptions 113–160, thinnest page 175 words. axe-core (WCAG 2.1 AA + best practice): 0 violations on all 64 pages at desktop and phone width.

## What was not measured

open-seo's keyword research and rank tracking run on DataForSEO, which was not connected here, so there are **no search volumes or rankings** in this report. Query clusters were chosen from a manual SERP check and the competitor landscape. After launch:

1. Verify the domain in Google Search Console and Bing Webmaster Tools; submit `/sitemap.xml`.
2. Run open-seo (or any DataForSEO-backed tool) on the pillar and industry queries to get volumes; add pages for clusters with demand, such as one page per language ("Tamil voice note to Zoho CRM").
3. Check monthly whether ChatGPT, Perplexity and Google AI Overviews cite Karya for "voice note to CRM India", and rewrite the pillar's lead paragraph if they do not.
4. Add real customer case studies once you have them. They are the strongest GEO signal, and the site deliberately has none it would have to invent.

## Running it

```
npm run build:site      # 0.2s, writes apps/site/dist
npm run audit:site      # build + audit report
npm run seo:indexnow    # after deploy (needs KARYA_PUBLIC_URL and INDEXNOW_KEY)
```

The Docker image rebuilds the site on every start, so `SITE_CONTACT_EMAIL` and `SITE_BLOCK_AI_TRAINING` from the runtime environment apply.
