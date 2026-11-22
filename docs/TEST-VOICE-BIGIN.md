# Test "Voice Note to CRM" with your real Zoho Bigin, on your PC

What happens: a voice note (Tamil, Hindi, Telugu, … or English) → Sarvam transcribes it and translates it to English → Karya's AI fills your fields (name, phone, budget, …) → the record waits in **Approvals** → you approve → it is created (or updated, matched by phone) in **Bigin**: people go to **Contacts**, orders and deals go to **Pipelines**.

You need three things, about 15 minutes in total.

## 1. A Zoho API client (5 min)
1. Open **https://api-console.zoho.in** (use the `.in` console if your Bigin account is on zoho.in) and sign in with the same Zoho account as your Bigin.
2. **Add Client → Server-based Applications**.
   - Client Name: `Karya local`
   - Homepage URL: `http://localhost:8787`
   - Authorized Redirect URIs: `http://localhost:8787/api/oauth/zoho_bigin/callback`
3. **Create**, then copy the **Client ID** and **Client Secret**.

## 2. Keys for speech and AI (5 min)
- **Sarvam** (speech): sign up at **dashboard.sarvam.ai** → API keys → create a key. New accounts get free credits.
- **OpenAI or Anthropic** (AI that fills the fields): a key from platform.openai.com or console.anthropic.com. Without it Karya uses its demo writer, which only understands the built-in sample notes, so a real voice note needs this key.
- **ffmpeg** (converts the audio for Sarvam). In PowerShell: `winget install Gyan.FFmpeg`, then close and reopen Cursor.

## 3. Start Karya with your keys
```powershell
cd karya
Copy-Item .env.local.example .env.local
notepad .env.local        # paste ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, SARVAM_API_KEY, OPENAI_API_KEY (or ANTHROPIC_API_KEY); save
npm run check:local       # checks every key and prints the exact redirect URI to register
npm run build:web
npm run build:site
npm run start:local
```
`.env.local` is ignored by git, so your keys never reach GitHub.

## 4. Run the test
1. Open **http://localhost:8787** → **Start free** → create an account → skip onboarding (or pick "Never miss a lead").
2. **Connections → Sign in with Zoho Bigin** → Zoho asks you to allow access → **Accept**. You come back with "Zoho Bigin is connected".
3. **Automations → Store** → search **voice** → **Switch on** *Voice Note to CRM* → open it.
4. Under **What goes into your CRM**:
   - **Send it to: Zoho Bigin**.
   - Click **Read fields from Zoho Bigin**: you should see "Live from your Zoho Bigin: N fields".
   - Check each "Saved in Zoho Bigin as" (Name → Last Name, Phone → Mobile, Summary → Description). **Save CRM fields**.
5. **Send a voice note**: **Record from mic** and speak like a customer, e.g. *"Hi, my name is Karthik, I want a 2BHK in Anna Nagar, budget 85 lakhs, my number is 98400 12345"* (in Tamil or Hindi too), or **Upload audio** (a WhatsApp .ogg/.opus, .mp3, .m4a or .wav file).
6. The run opens: transcript in the spoken language, English translation, the filled fields. Go to **Approvals** → check the fields → **Approve**.
7. Open **Bigin → Contacts**: Karthik is there, with the transcript in Description. Send another note from the same phone number: the same contact is **updated**, not duplicated.
8. To test **Pipelines**: in step 4 set **Start from: Order intake** (record type *order*), save, send a note like *"Send 200 bags of cement to Ravi Traders"*. Approve → a deal appears in Bigin's first pipeline, first stage.

## If something goes wrong
| You see | Fix |
|---|---|
| "Zoho sign-in isn't set up" | `.env.local` is missing the client ID/secret, or you started with `npm start` instead of `npm run start:local` |
| Zoho says "Invalid Redirect Uri" | The redirect URI in the API console must be exactly `http://localhost:8787/api/oauth/zoho_bigin/callback` |
| Zoho says "Invalid Client" | Client made on api-console.zoho.**com** but your account is on zoho.**in** (or the reverse): set `ZOHO_ACCOUNTS_URL` to match, or make the client on the right console |
| "Sample transcript" in the run | `SARVAM_API_KEY` is empty |
| "ffmpeg: …" error | ffmpeg isn't installed or Cursor wasn't reopened after installing |
| "Bigin said: …" | Bigin's own message, e.g. a required field in your layout: map a field to it or set it under **Always set** |
| Zoho rejects `http://localhost` | Run `cloudflared tunnel --url http://localhost:8787`, use the https address it prints for `KARYA_APP_URL` and in the API console redirect URI |

## Not covered yet
Voice notes arriving **directly from customers on WhatsApp** need the WhatsApp Business connector, which is still in Preview. For now the owner records or uploads the note (steps 5–6).
