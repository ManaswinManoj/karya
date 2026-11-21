# BRIEF: karya.in homepage

**Self-authored under explicit creative delegation.** The owner asked me to act as the designer and SEO lead and "generate the best from your end". Evidence is marked as evidence; everything else is an authored decision.

## The eight topics

1. **Vibe in three to five words:** a calm back office, Indian, trustworthy, quick. References: a railway station departures board (state changing in front of you, readable at a glance); the ledger in a kirana shop (every line accounted for); a court interpreter (one language in, the same meaning out).
2. **Journey, in the owner's words:** "I see a customer's voice note come in. I watch it get understood in my language and in English. I see exactly which words became which CRM field. I see it waits for me. Then I can start."
3. **Energy curve:** quiet arrival (a voice note sits in the inbox), rising while it is understood, the loudest moment when Tamil becomes English and the fields light up, quiet again at the approval, steady at the first-run input.
4. **Feeling, stage by stage, and the one moment:** recognition ("that's my WhatsApp"), curiosity ("can it really read Tamil?"), relief ("it got the budget and the phone number right, and shows where it heard them"), control ("nothing is saved until I approve"), readiness. **The moment:** a Tamil sentence turns into English under your scroll, and a line draws from the words to the CRM field they filled.
5. **One thing no other site does:** the page translates a real customer's sentence under your thumb and shows its working, field by field.
6. **Distance from premium-minimal:** dense and functional. An operations surface, not a brochure.
7. **One world or distinct scenes:** one working surface (the product), whose state advances with scroll. No cinematic world.
8. **Assets:** none supplied; no photography; no image-generation key. Every visual is real product markup computed from labelled sample data.

## Feeling curve (written before the acts)

| Act | Feeling | What causes it |
|---|---|---|
| 1 Inbox | recognition | Three real-looking customer messages waiting in an inbox, one a 24-second Tamil voice note |
| 2 Heard | curiosity | The voice note is transcribed in Tamil script, sentence by sentence |
| 3 **Understood (peak)** | relief | Each Tamil sentence flips to English as the scroll passes it, and draws a line to the CRM field it filled |
| 4 Checked | trust | The grounding checks (phone and amount actually heard), the stage rule, the policy line |
| 5 Waiting for you | control | "Approve and save to Zoho CRM": nothing happened yet |
| Close | readiness | A first-run input: your work email |

**Peak sentence a visitor would say:** "It's the site where a Tamil voice note turns into a Zoho lead while you scroll, and it shows you exactly where each detail came from."

**Tell-someone sentence:** "It's the site where you watch a customer's voice note become a CRM record, line by line, before you've signed up."

**Authored silence:** none. The pinned act holds while state advances; no empty scroll.

## Grammar: Live surface

Chosen because the honest pitch is "watch what it does", and Karya has a real engine to run. Why the other seven lost:
- **Filmic one-shot, Continuous world:** they need photographic or cinematic assets. We have none, and footage would describe a product rather than run it.
- **Chaptered editorial:** right for the content pages (automations, industries, pricing), wrong for the first impression of a tool.
- **Typographic poster:** it would make claims instead of proving them.
- **Gallery / catalog:** 52 automations as tiles is the identical-card trap; the catalogue lives on its own page.
- **Split stage, Rhythmic cutlist:** these suit products with two sides or many moods; this one has one job.

**Honesty rule:** every panel is computed from real engine output on labelled sample data, generated at build time by `runVoiceDemo`. The surface says "Sample" on its face.

**Signature move:** the bilingual sentence flip with evidence lines. Each original-language sentence flips to its English translation as `--sc-p` passes it, and a connector draws from that sentence to the CRM field(s) it filled. The field-to-sentence mapping is the engine's grounding evidence, not decoration.

**Score:**

| Beat | Device | Why |
|---|---|---|
| Inbox | `pin` start state | The surface is already in a state; no title page |
| Heard → Understood → Checked → Waiting | `pin` + `--sc-p` driven page JS | The surface holds while state advances |
| Help panel, catalogue links | `flow` | Ordinary reading, in the surface's own idiom |
| Close | real input | A first-run step, not a magnetic button |

Navigation is app chrome: a tab strip (Inbox, Automations, Industries, Pricing, Questions) that links to the real pages.

**Reduced motion:** every state is shown at once, the translation is shown side by side, and the evidence is shown as plain labels.


## Revision after the CXO review (2026-11)

The pinned scroll act was replaced. First-time visitors, often on phones and arriving from WhatsApp, saw an empty app-like panel and had no idea what Karya was. The homepage now leads with the answer and a finished sample card. The bilingual flip with evidence threads survives as a demo that plays when it comes into view and can be paused. The scroll-craft engine is no longer loaded; its taste floor still applies, enforced by `audit.ts`. See `docs/CX.md`.
