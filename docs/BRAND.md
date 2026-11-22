# Karya brand guidelines

This file is the summary to share with anyone. The full build specs are in `.claude/skills/karya-web-design` (website) and `.claude/skills/karya-product-ui` (app). The CSS tokens live at the top of `apps/site/assets/site.css` and `apps/web/src/styles.css`, and they must stay identical.

## Idea
**"The approval desk."** Karya drafts the work; the owner taps Approve. Every visual is a real piece of drafted work: a reminder, a reply, a CRM record, an invoice. We don't use illustrations of the idea.

## Logo
- **Mark:** a green rounded square (`#1D6B43`, radius 6/20) with a white tick, meaning "approved".
- **Wordmark:** "Karya" in Geist 700, tracking -0.01em.
- **Backgrounds:** paper, white or night. On night, the wordmark turns paper-coloured.
- **Clear space:** the height of the "K". **Minimum size:** 72px for mark plus wordmark, 20px for the mark alone.
- **Never** recolour the logo with a gradient, add a glow, place it on a photo, or set it in Devanagari.

## Colour
| Token | Hex | Use |
|---|---|---|
| paper | `#F6F3EC` | Page background |
| card | `#FFFFFF` | Cards and demo sheets |
| sunk | `#EFEAE0` | Insets and tab tracks |
| line / line-strong | `#E4DDCF` / `#8A7F6A` | Dividers / input borders |
| ink / ink-2 / ink-3 | `#1D2420` / `#4A524D` / `#5C635E` | Text |
| brand / brand-deep / brand-soft | `#1D6B43` / `#14522F` / `#E1EEE5` | Primary actions, approved, Live |
| marigold / soft / ink | `#E8A317` / `#FDF3DC` / `#7A4F00` | "Waiting for you" (fill only), Preview |
| night / night-2 / night-accent | `#12201A` / `#A9B8AE` / `#7DD3A0` | Voice band, footer |
| ok · warn · bad | `#166534` · `#92400E` · `#B91C1C` (soft fills `#DCFCE7` · `#FEF3C7` · `#FEE2E2`) | States |

- Green means safe, approved or live.
- Marigold means it needs you. Use at most one marigold element per screen.
- Every text pair is AA (4.5:1 or better).
- No gradients, glass or glow.

## Type
Geist and Geist Mono, self-hosted.

| Style | Desktop | Phone | Weight / line height / tracking |
|---|---|---|---|
| H1 | 64px | 36px | 650 / 1.05 / -0.035em |
| H2 | 44px | 28px | 650 / 1.1 / -0.03em |
| H3 | 22px | 19px | — |
| Lead | 20px | 17px | — |
| Body | 17px | 16px | — / 1.6 |
| UI | 15px | 15px | — |
| Caption | 13px | 13px | — |

- Use tabular numerals for ₹, credits and phone numbers.
- Emphasise one word per heading, in brand colour only (no other styling).

## Space, shape, depth
- **Spacing:** a 4px base: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128.
- **Sections:** 128px of space on desktop, 64px on phones.
- **Radius:** 6 for badges, 9 for buttons and inputs, 14–16 for cards, 22 for hero and pricing frames, and pill shapes for chips.
- **Shadows:** warm, never black.
  - `e1`: `0 1px 2px rgb(30 25 15/.06), 0 4px 16px rgb(30 25 15/.05)`
  - `e2`: `0 2px 4px rgb(30 25 15/.06), 0 16px 40px -8px rgb(30 25 15/.14)`

## Icons
Outline icons with a 1.75 stroke. Each job has exactly one icon:

| Job | Icon |
|---|---|
| Get paid on time | ₹ |
| Never miss a lead | user-plus |
| Reply to customers faster | message |
| Orders | package |
| Reviews | star |
| Paperwork | file |
| Staff | users |
| Numbers | bar chart |

Third-party logos appear only in the integrations list, in monochrome, with a Live or Preview badge.

## Voice
Write like a sharp, polite munim (accountant) who has already done the work.

| Do | Don't |
|---|---|
| "Karya drafts the payment reminder. You tap Approve." | "AI-powered agentic workflows." |
| "Nothing is sent until you approve it." | "Fully autonomous." |
| "Pre-launch: we're onboarding our first businesses." | "Trusted by thousands." |

No exclamation marks. No "revolutionary", "seamless" or "supercharge".

## India
- **Money:** ₹1,24,500, and "₹1.2 lakh" in prose.
- **Phone:** +91 98765 43210.
- **Dates and times:** 12 Mar 2026 and 10:42 am.
- **Languages:** Indic text sits inside `lang`-tagged spans. Never machine-translate headings, prices or legal text.

## Honesty
- No invented customers, logos, ratings or counts.
- Every sample is labelled "Sample".
- Every integration is labelled Live or Preview.

## The approval key (3D brand object)
The key is the brand's physical form:
- green clearcoat lacquer keycap;
- marigold metal tick;
- warm satin aluminium (#CFC7BA) with polished edges;
- a glass cap.

It always sits on paper in a bright studio, with a peach stone sphere as the only decoration.

Rules:
- Its verb is "hold to approve".
- Never show it sending anything real.
- In the app it appears only as a still (sign-in, empty states, first-approval card), never in work screens.
- Blueprint mode (mint edges on the night colour) is the one dark treatment.
