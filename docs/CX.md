# Karya: customer journey and the decisions behind it

This was worked out by two reviewers. The design lead (CX and design background) built it. A separate CXO review agent (40+ years in CX) wrote the brief and signed off the result in two rounds. Where they disagreed, the reason is recorded.

## The journey

```
Google / WhatsApp link ─▶ Website (karya.in)
                           │  Start free ───────────▶ app.karya.in/signup ─▶ Setup (3 labelled steps, or Skip)
                           │  Sign in ──────────────▶ app.karya.in/login?next=… ─▶ the page they were going to
                           │  (signed in) Open Karya ▶ app.karya.in/app
                           ▼
                         64 server-rendered pages (SEO / AEO / GEO)

App ─▶ logo: app home · sidebar and More: Help and FAQ, Karya website ↗ · Sign out ─▶ karya.in/?signed_out=1
```

- **One server or two hostnames.** By default, one server serves the website at `/` and the app at `/login`, `/signup` and `/app`.
  - To split them, set `KARYA_APP_URL=https://app.karya.in` and `KARYA_COOKIE_DOMAIN=.karya.in`. Each hostname then serves only its own pages and redirects the rest to the other.
  - Zoho and HubSpot redirect URIs and invite links use the app host.
  - The app host's robots.txt blocks all crawling.
- **"Open Karya" for signed-in visitors.** The website shows it instead of "Sign in" when the `karya_signed_in` cookie is present.
  - That cookie is a flag with no secret in it. It is not the session cookie, which stays `HttpOnly`.
  - Pages stay static and cacheable.
- **Deep links survive sign-in.** For example, `/app/approvals/…` → `/login?next=…` → back to the same page. Only `/app…` destinations are allowed, so there is no open redirect.
- **Password reset without an email provider.** The owner emails support. A platform admin makes a one-time link from Admin; it lasts 24 hours, works once, and signs out other sessions. The page explains this honestly.

## Homepage, top to bottom

1. **Hero.** Headline, subhead, "Start free, no card needed", and "See a 30-second example".
   - A finished sample approval card is complete on first paint, with or without JavaScript.
   - On a 360 px phone, the top of the card is visible above the fold.
2. **How it works,** in 3 steps.
3. **Demo.** Real engine output on Tamil, Hindi and Telugu samples, in language tabs, with English next to every line.
   - It plays once when it scrolls into view. One control handles Pause, Play and Replay.
   - The finished state shows until it plays. With reduced motion it is never animated.
4. **You stay in control.** Approval first, hard limits, an audit log, and bring your own AI key.
5. **Industries:** 5 tiles.
6. **More than voice notes:** 6 automations, plus a link to all 52.
7. **Pricing preview,** in rupees.
8. **"Karya is new".** Shown only when a real contact is configured.
9. **FAQ:** 5 questions, with FAQPage structured data.
10. **Final call to action,** with an email field that carries into signup.

## Where we disagreed, and what won

| Topic | Design lead | CXO | Decision |
|---|---|---|---|
| Scroll-driven demo (the first version) | A strong signature move | It punishes fast scrolling on phones and looks broken before you scroll | **CXO.** Autoplay in view, never driven by scroll position. scroll-craft's taste rules and the signature move stay; its scroll engine was removed |
| Separate app hostname | Optional, so local setup stays simple | Recommended for production | **Both.** Config switch, documented in deploy/DEPLOY.md |
| Founder name and photo | Not without consent | Wanted it | Contact details only, and only when set. Never invented |
| Hindi `/hi` pages | Needs a human translator | Agreed | Deferred, never machine-translated |
| Onboarding "Skip" | Planned for later | Blocking: the first screen was a dead end | **CXO.** Built: Skip switches on Voice Note to CRM with a sample waiting in Approvals |
| Password reset | Help text only | Must be a working route | **CXO.** Admin-issued one-time links |

## Not done yet (deliberately)

- **Google sign-in.** Needs an OAuth client.
- **Email-based password reset.** Needs a mail provider.
- **Hand-translated Hindi pages.**
- **Customer logos and testimonials.** Added only once they are real.
