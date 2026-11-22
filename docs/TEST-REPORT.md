# Karya end-to-end test report (before hosting)

Date: 22 November 2026, commit after v8. Every suite was run on one fresh database, against the real server and its worker, exactly as it will run on the Oracle VM.

## Result: everything that can be tested without your real accounts passes

| Suite | What it covers | Result |
|---|---|---|
| Unit + API tests (`npm test`) | Engine, policy, credits, encryption, voice, CRM, teams, scale, website build | **81 / 81 pass** |
| All 52 automations (`python3 e2e/all_automations.py`) | Switch on each one, run it with its own sample, wait for the worker, approve every draft (7 rejected on purpose, one per job), check how each run ends | **52 / 52 pass**: 39 finished, 6 scheduled their next step (e.g. "follow up in 3 days"), 7 stopped after the deliberate rejection. 30 approvals decided. No empty drafts, no "undefined" text, no step errors |
| Webhook trigger | `/hooks/:id` with a wrong secret and with the right one | Wrong secret refused (401), right one runs (200) |
| Customer journey in Chrome (`python3 e2e/journey.py`) | Website → signup → onboarding → first draft → edit and approve → Store, search, limits → connections → voice note in Tamil → CRM record → billing, settings, team invite on phone | **32 / 32 steps pass**, 0 serious accessibility issues. (The 8 console lines are the expected refusals the test triggers on purpose: wrong password, trial limit, and so on) |
| Screen sweep (`python3 e2e/sweep.py`) | 72 website pages and 207 internal links; every app screen on desktop and phone, with its main action (ask a question, approve, search "tally", run a test, save brand, add knowledge, top up, create an API key), sign out, deep link back in | **273 checks, 0 problems**: no broken links, no page errors, no server errors, no sideways scrolling |
| Accessibility (axe) | 72 pages × desktop and phone, plus the 3D homepage and blueprint mode | 0 serious or critical |
| Business rules | A real (not test) run charges credits (6 for Support Triage) and counts in Insights; the trial allows 3 active automations and then says Upgrade (402); another workspace cannot read your runs or automations (404); signed out = 401 | All correct |

## What these tests could not cover (needs your real keys or accounts)

| Area | Status in this build | What to do |
|---|---|---|
| **AI drafts** | With no `ANTHROPIC_API_KEY` / `OPENAI_API_KEY`, Karya uses its built-in demo writer. Every test above used it. The server now prints a LAUNCH CHECK error in production if no key is set | Test once locally with your key (see below) to judge real draft quality |
| **Zoho CRM, HubSpot sign-in** | Code and tests use a fake CRM. Real sign-in needs your Zoho/HubSpot app registration and a public https address | Do after hosting (DEPLOY.md step 3), then connect a free Zoho/HubSpot account |
| **Voice notes (Sarvam)** | Demo transcription without `SARVAM_API_KEY` | Add the key and send a real voice note |
| **Payments** | **Not built.** Choosing a plan or a top-up in Billing upgrades instantly for free | **Must add before you charge anyone**: Razorpay checkout, with the plan changed only by Razorpay's confirmed-payment webhook |
| **Emails** | No email sending. Password resets are links the platform admin creates in Admin | Add an email service (e.g. Resend or Amazon SES) for reset emails and approval alerts |
| **WhatsApp, Gmail, Tally and the other Preview apps** | Clearly marked Preview; they run on sample data only | Build the real connectors one by one, starting with the ones your first customers use |

## Test it yourself on your PC (Windows, in Cursor)

```powershell
cd karya
npm run build:web          # builds the app (once, and after app changes)
npm run build:site         # builds the website
$env:KARYA_DB="test.db"; $env:KARYA_FILES="test-files"; npm start
```
Open http://localhost:8787. The first account you create is the platform admin.

To try **real AI drafts**, stop the server (Ctrl+C) and start it with your key:
```powershell
$env:ANTHROPIC_API_KEY="sk-ant-..."; $env:KARYA_DB="test.db"; npm start
```

To re-run the automated checks (needs Python 3):
```powershell
pip install playwright; python -m playwright install chromium
python e2e/all_automations.py      # with the server running
python e2e/sweep.py
```
Delete `test.db` and the `test-files` folder to start from scratch.

### Manual checklist (15 minutes)
1. Website: hold the 3D key, scroll the story, try the blueprint button, try one job in "Try it".
2. Start free → onboarding: pick a job, tick automations, skip connections → see the sample draft.
3. Approvals: edit a draft, tick "Remember", approve. Reject one with a reason.
4. Automations → Store: search "khata", "tally", "reviews". Switch on three; the fourth asks you to upgrade.
5. Open an automation → Run a test → read "What happened".
6. Brand Brain and Knowledge: add your real price list; run a test again and check the draft uses it.
7. Settings → Team: create an invite link, open it in a private window, join as a teammate.
8. Switch the language to हिन्दी and back. Sign out, open /app/approvals, sign in, land back on Approvals.
9. Repeat 2–5 on your phone (same Wi-Fi: http://YOUR-PC-IP:8787).
