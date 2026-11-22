---
name: karya-product-ui
description: Design, build and review screens in Karya's signed-in app (web, phone and desktop widths) to a product-grade standard, using Apple's HIG principles via apple-design-skill and the Karya brand.
---

# Karya product UI

Use this for anything inside the signed-in app: the shell and navigation, Home, Approvals, Automations and the Store, automation detail, Connections, Brand Brain, Knowledge, Activity, Insights, Billing, Settings, Admin, onboarding and the auth pages.

**Review grounding:** load the open-source **apple-design-skill** (github.com/dickwu/apple-design-skill) and follow its process: always-load pages, then 3–6 pages for what is on screen, five lenses, and cite `file.md › Heading`. The guideline text belongs to Apple and stays in that repo; this skill holds only Karya's decisions. For a web app, the HIG principles and foundations apply (accessibility, colour, type, layout, writing); Apple platform conventions apply only where the web has the same idea, such as sidebars, tab bars, sheets and search.

Brand tokens come from `docs/BRAND.md` and are shared with the website (`apps/site/assets/site.css`) through `apps/web/src/styles.css`.

## The design's thesis
**"Your work, drafted and waiting."** Every screen answers three questions in order: what needs me, what is running, what to do next. The signature element is the **approval card**: what came in on the left, Karya's draft on the right, and one primary action (Approve) with Edit and Reject beside it. Everything else is quiet.

## Apple's eight principles, applied to Karya
| Principle | What it means in Karya |
|---|---|
| Purpose | Home leads with the drafts waiting for the owner, not stats |
| Agency | Edit before approving, undo autonomy, skip onboarding, turn any automation off |
| Responsibility | Nothing is sent without approval; Live and Preview labels are honest; data and credits are visible |
| Familiarity | Sidebar on desktop, bottom tab bar on phones, search fields where people expect them, standard form controls |
| Flexibility | Works at 360px to 1440px, at 200% zoom and with Hindi labels; one hand on a phone |
| Simplicity | One primary per view. Cards only for real units. Progressive disclosure for advanced settings |
| Craft | ₹ and +91 formats, "1 run" vs "2 runs", aligned baselines, no orphan tiles |
| Delight | The moment a draft flips to "Sent ✓" is the only flourish |

## Layout system
- **Shell:**
  - **Desktop (≥ 900px):** a 248px sidebar with three groups: Work (Home, Approvals, Automations, Activity), Set up (Connections, Brand Brain, Knowledge) and Account (Insights, Billing, Settings, Admin). The workspace card and Help/Website links sit at the bottom.
  - **Content:** max 1120px, padding 32px.
  - **Phones:** a top bar with the logo and the page title. A bottom tab bar with 5 items (Home, Approvals, Automations, Activity, More) reserves a 72px safe area.
- **Page header:** H1 (28/34px, weight 650, tracking -0.02em) plus a one-line description, and on the right the page's single primary action. Use the same component on every page.
- **Surfaces:** canvas `--paper`, cards `--card` (white) with a 1px `--line` border, radius 16 and elevation `--e0`. Interactive cards lift to `--e1` on hover, and the whole card is one target. Grouped list rows inside a card are separated by hairlines.
- **Grids:**
  - Collections use `repeat(auto-fill, minmax(280px, 1fr))` with a 16px gap.
  - Summary tiles use 3 columns, or 1 on phones.
  - Never leave a single orphan tile in the last row of a two-tile row.

## Components
- **Summary tile:** a label, a big number (tabular) and a link to act. Show it only when the number is meaningful, for example "2 drafts waiting" (actionable even when it is 0) or credits left. Never show three zeros.
- **Approval card:**
  - Header: name, Sample/risk chips and time.
  - Body: two panes, Came in and Draft.
  - Footer: "Approve will: …", then Approve (primary), Edit and Reject (danger text).
  - Samples carry a "Sample" chip and a one-line note.
- **Automation card (Store and Yours):**
  - Job icon tile, name and outcome (2 lines max).
  - App chips with Live/Preview labels.
  - Footer: a status line ("On · 1 run · Ask first") or a "Switch on" button.
- **Search field:** full width, placed above the chips, with a placeholder in owner words ("invoice, khata, reviews"). Results count goes in a live region.
- **Segmented filter / chips:** "All" plus the 8 jobs, in the same order as the website. They scroll horizontally on phones.
- **Empty state:** one sentence on what will appear here and one action.
- **Toasts:** bottom-left on desktop, above the tab bar on phones. Use them for confirmations only; errors go inline.

## Writing
Verb-first buttons ("Switch on", "Approve and send", "Connect Zoho CRM"). Names come from what owners recognise (Approvals, not Queue). Errors say what happened and what to do. Don't use exclamation marks or jargon ("orchestrator", "graph").

## Verify every change
1. **Screenshots** at 1440×900 and 390×844 of:
   - Home (with and without drafts);
   - Approvals;
   - Automations (Yours and Store);
   - automation detail;
   - Connections;
   - onboarding steps 1–3.
2. **axe** reports 0 serious or critical issues, and `scrollWidth` equals `innerWidth` on every screen.
3. **Keyboard:** Tab through Approvals and confirm Approve/Edit/Reject order and visible focus.
4. **Apple-design-skill review:** report Summary, Critical, Improvements and Craft notes, and fix every Critical and High finding before shipping.
