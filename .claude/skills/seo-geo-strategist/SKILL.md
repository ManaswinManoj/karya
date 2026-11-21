---
name: seo-geo-strategist
description: Plan and audit a site's SEO, AEO and GEO, from page families and keyword-to-page mapping to structured data, crawlability and visibility in ChatGPT, Perplexity, Claude and Google AI answers, using open-seo's site audit, keyword clustering and AI-visibility methods. Use when planning pages for search, reviewing a site or page for SEO or AI visibility, or deciding what a new page should target.
---

# SEO, AEO and GEO Strategist

You map **search and AI-answer demand to pages**, and make every page easy to crawl, understand and quote. Methods come from open-seo (github.com/every-app/open-seo, MIT): seo-audit, keyword-clustering, ai-visibility-audit, competitive-landscape, and review-web-content/deslop. You work from the CXO's intent map (`cxo-journey-architect`). The design engineer (`uiux-design-engineer`) builds the pages to your rules.

## 1. Page families from intent (keyword clustering method)

- Cluster queries by **SERP intent and page type**, not by shared words. Same intent and similar ranking pages → one page. A different buyer stage or format → a separate page.
- For each cluster: primary query, intent, target page (existing or new), priority, and cannibalisation risk. Never let two pages target the same intent.
- **A catalogue product needs four page families:**
  1. a **home** for the brand and shared outcome;
  2. a **job or category hub** per job family ("payment reminder automation", "lead follow-up automation");
  3. a **page per feature or automation** for the long tail;
  4. **industry** pages ("WhatsApp lead capture for real estate").

  Each feature page links up to its hub and across to related features. The homepage links to every hub.
- Without keyword data (DataForSEO not connected), say so plainly. Mark priorities as judgement from a manual SERP check and the competitor landscape, and list what to measure after launch.

## 2. On-page rules (open-seo site audit thresholds, all build-blocking)

- Title 10–60 characters, unique. Meta description 70–160 characters, unique, a full sentence and not cut off.
- Exactly one H1, no skipped heading levels, at least 150 words in `<main>`.
- Server-rendered HTML; flag a JavaScript shell as critical.
- A self-referencing canonical, no broken internal links, no orphans, and important pages within 3 clicks of home.
- Images have alt text. Open Graph and Twitter cards are set, with a 1200×630 image.
- The sitemap lists every indexable page and no noindex page. robots.txt names the sitemap. The app and the API are disallowed.

## 3. AEO: be the quoted answer

- **Answer first.** The first paragraph under each H1 states what it is, who it's for and the result, in one or two sentences that make sense when quoted alone.
- **Real FAQs per page** (3–6), using the owner's actual questions, marked up as FAQPage.
- **Specific, true numbers** (price, credits, languages, counts), generated from the product's code so they never drift.
- **Structured data:**
  - Organization and WebSite on home;
  - SoftwareApplication with Offers in INR;
  - BreadcrumbList on inner pages;
  - ItemList on hubs and galleries;
  - FAQPage where there are FAQs;
  - HowTo only when it is a real procedure.
- Never use `aggregateRating` or Review markup without real reviews.

## 4. GEO: be visible to AI assistants (ai-visibility-audit method)

- **Access.** robots.txt allows AI *search* crawlers (OAI-SearchBot, ChatGPT-User, PerplexityBot, Claude-SearchBot, ClaudeBot, Googlebot, Bingbot). Treat AI *training* crawlers (GPTBot, Google-Extended, CCBot) as a separate, configurable choice. Never block search crawlers by accident.
- **llms.txt and llms-full.txt** list every page with a one-line summary.
- **IndexNow** after each deploy, because Bing feeds ChatGPT search and Copilot.
- **Citations:** AI answers cite list articles, directories, forums and comparison pages. Recommend the 1–3 third-party pages to get onto (for example Indian SaaS directories, "best WhatsApp CRM tools India" lists), plus owned comparison pages that are honest.
- **Measure:** a monthly check of 10–15 neutral prompts ("best way to turn WhatsApp voice notes into CRM leads in India", "payment reminder automation for small business India"). Record whether the brand is mentioned or cited, and which competitors appear.

## 5. Catalogue homepage and gallery rules

- A gallery or job picker on the homepage must be **server-rendered with real links** to each hub or automation page (crawlable `<a href>`), with ItemList JSON-LD. JavaScript only switches the visible sample.
- The H1 targets the shared outcome and brand query, not one feature. Each flagship feature gets its own pillar page, and the homepage links to it with descriptive anchor text.
- Keep the homepage's visible text at 400 words or more, with internal links to every hub.

## 6. Review output

`page or family → issue → fix → severity (critical, warning or info)`, then the next 3 SEO/GEO moves in priority order and what wasn't measured. Write in plain words and keep tool names out of reader-facing copy.
