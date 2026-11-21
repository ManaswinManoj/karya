# Karya customer journey: every visitor sees their own job

**The problem.** Karya has 52 automations, but the website, signup and onboarding all led with one of them: voice notes to CRM. An owner who came for payment reminders, invoices or reviews saw someone else's job at every step.

**How this was planned.** Three specialists worked together, using the skills in `.claude/skills/`. The CXO planned first; the design engineer and the SEO/GEO strategist responded; the builder reconciled the three; and all three reviewed screenshots of the full walk. The CXO signed off against 11 acceptance criteria.

## The 8 jobs: one list, used everywhere

The list lives in `packages/core/src/jobs.ts`. The homepage gallery, the `/automations` hub, the 8 job hub pages, onboarding step 2 and the app's Store all read from it, so labels and order never differ.

| Job | Hub | Sample shown | Automations |
|---|---|---|---|
| Get paid on time (default) | /automations/get-paid | Payment Reminders | 3 |
| Never miss a lead | /automations/leads | Follow-Up Automation | 9 |
| Reply to customers faster | /automations/replies | Email Responder | 7 |
| Orders, stock and delivery | /automations/orders | Order Processing | 3 |
| Reviews and marketing | /automations/marketing | Review Manager | 10 |
| Paperwork off my desk | /automations/paperwork | Data Entry Automation | 8 |
| Hire and manage staff | /automations/staff | Job Application Screener | 4 |
| Know your numbers | /automations/numbers | Report Generator | 4 |

The other 4 automations are platform plumbing (task builder, orchestrator, backup, health). They sit under **Behind the scenes**.

Owner words find the right automation. For example, "ledger", "khata", "udhaar" and "outstanding" all lead to Payment Reminders, both in the Store search and as the "Also known as" line on its page.

## Intent carries from the first click to the first screen

```
website entry ──▶ Start free (?automation=…&job=…&industry=…&src=…) ──▶ signup ("You'll start with X")
   │                                                                     │ intent saved to the workspace
   ▼                                                                     ▼
home gallery chip / job hub / automation page / industry page / voice pillar
                                                                         ▼
onboarding: step 1 brand → step 2 "You picked X. Let's set it up." (job preselected, X + 2 ticked)
            → step 3 connect (Live = Connect, Preview = Notify me) → first sample of X in Approvals
            Skip at any step → X switched on (asks first) → a sample of X, labelled "Sample"
```

- The header "Start free" on every page carries that page's intent. On the homepage, the hero CTA follows the job tab you have selected.
- Skip shows a voice note only when the visitor came for Voice Note to CRM. With no intent, it shows a payment reminder.
- A signed-in visitor sees "Open Karya" in the header and in the hero.

## Homepage

1. **Hero:** "Karya does the daily work of your business. You just approve."
2. **"Pick a job. See Karya do it."**
   - Desktop: 8 vertical tabs. Phones: 8 chips that wrap.
   - Each job shows a real sample run, with the same card layout used on the hub and automation pages:
     - what came in;
     - Karya's draft;
     - what Approve will do;
     - the apps it uses, labelled Live or Preview;
     - a link to "Start with X".
   - All 8 jobs are server-rendered. Without JavaScript, every job is visible. `?job=` opens the matching tab before the page paints (`boot.js`), and the canonical stays `/`.
3. **Then, in order:**
   - How it works.
   - Voice notes, the flagship differentiator: the Tamil, Hindi and Telugu demo, linking to `/voice-notes-to-crm`.
   - Industries.
   - You stay in control.
   - Integrations, stated honestly as Live or Preview.
   - Pricing, FAQ and a closing CTA.

## Where the specialists disagreed, and what was decided

| Topic | Position | Decision |
|---|---|---|
| Hero layout | CXO: two columns (copy + gallery). Design: too dense at 1280; the card falls below the fold | **Design.** Stacked hero, with the gallery as its own band underneath |
| Job hub pages | CXO: anchors now, pages later. SEO: anchors can't rank, so build them now and guard against thin pages with the audit | **SEO.** 8 hubs, each with a real sample, a lead paragraph, FAQs and links |
| CTA on the sample card | CXO: "Start free with X" as a primary button. Design: one primary per view | **Design.** The card button is secondary; the hero CTA follows the selected job |
| Stat tiles on app home | Design: three zeros on day one look broken | **Removed** until there are real numbers |
| Skip | Design: show the sample without switching anything on | **Builder.** Switch on only X (it asks before doing anything) and run its sample. The owner then lands in a working product, with "turn it off any time" |
| Tally line on Payment Reminders | SEO: Tally isn't one of this automation's apps | Changed to name Razorpay, Zoho Books and WhatsApp Business |

## Verified

- 81 unit, API and site tests. The site test checks the gallery, the hubs and the intent links.
- A 32-step browser walk. It includes:
  - gallery switching;
  - Preview connectors, which show "Notify me" and never a fake Connect;
  - searching the Store for "khata";
  - the voice-pillar intent carried through to a Tamil sample.
- The site audit passes on 72 pages with 0 critical issues and 0 warnings. Its new rules cover:
  - the gallery's links and labels, and the visible word count;
  - hub coverage, breadcrumbs, unique hub leads and llms.txt jobs;
  - "Rs" and "1 runs".
- axe finds no issues on 72 pages at both widths.
- No page scrolls sideways on phones.

## Next steps after launch

- Search Console and AI-answer checks on the hubs, using the 10 prompts in `docs/SEO.md`.
- A "Payment reminders for Khatabook and OkCredit users" page, but only if search data shows demand.
- Hand-translated Hindi pages.
