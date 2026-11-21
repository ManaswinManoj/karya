# Deploy Karya on Oracle Cloud (free) + Cloudflare (free)

```
customers ──HTTPS──▶ Cloudflare (DNS, TLS, WAF, rate limits, caching)
                         │  Cloudflare Tunnel (outbound from the VM; no open ports)
                         ▼
        Oracle Always Free Arm VM (Ampere A1)
        ┌───────────────────────────────────────────────┐
        │ cloudflared → web (API + app)                 │
        │               worker × 2 (8 runs at a time)   │
        │               SQLite (WAL) on the boot volume │
        │               litestream ──▶ R2 backup        │
        └───────────────────────────────────────────────┘
        voice notes ──▶ Cloudflare R2 bucket (S3 API)
```

## What's free, and what it's sized for

- **Oracle Always Free, Arm:** in June 2026 Oracle halved the Arm allowance to **2 OCPU / 12 GB RAM** (it was 4 / 24). The compose file is sized for that: web 1 GB, 2 workers × 1.5 GB, plus Litestream and cloudflared.
  - If you have more than that provisioned when the trial ends, Oracle **disables and then deletes** all A1 instances. Create the VM at 2 OCPU / 12 GB.
  - A1 capacity is often "out of stock". Retry in another availability domain, or later.
- **Cloudflare free:**
  - DNS, TLS, WAF basics, rate-limiting rules, and Tunnel;
  - R2: 10 GB storage free, no egress fees. That covers about 15,000 one-minute voice notes, and audio is deleted after 90 days by default.

**Realistic capacity on one VM:**
- Runs mostly wait on AI APIs, so 2 workers × 8 concurrent runs ≈ 16 in flight. At 3–10 s per run, that's roughly **150k–400k runs/day**, which is comfortably a few thousand active businesses.
- The first limits you'll hit are:
  - AI provider rate limits (raise them with providers, or use BYOK);
  - the single SQLite file (one machine only).
- **Next step up:** move the database to Postgres (Neon or Supabase both have free tiers) and run more VMs.
  - Every query already filters on `workspace_id`.
  - Runs are claimed atomically.
  - Rate limits and files are already outside process memory.

## 1. Oracle VM (about 15 min)
1. cloud.oracle.com → Compute → Instances → Create.
   - **Image:** Ubuntu 24.04 (aarch64).
   - **Shape:** VM.Standard.A1.Flex, **2 OCPU, 12 GB**.
   - **Boot volume:** 100 GB.
   - Add your SSH key.
2. Leave every ingress port closed except SSH (22). Better still, restrict SSH to your own IP. Cloudflare Tunnel needs **no inbound ports**.
3. SSH in, then install Docker:
   ```bash
   sudo apt-get update && sudo apt-get install -y docker.io docker-compose-v2 git
   sudo usermod -aG docker $USER && newgrp docker
   ```

## 2. Cloudflare (about 15 min)
1. Add your domain to Cloudflare.
2. **Zero Trust → Networks → Tunnels → Create tunnel (cloudflared).**
   - Copy the token into `CLOUDFLARE_TUNNEL_TOKEN`.
   - Add two public hostnames, both → `http://web:8787`: `yourdomain.in` (the website) and `app.yourdomain.in` (the app). Add `www.yourdomain.in` too and redirect it to `yourdomain.in` with a Cloudflare redirect rule.
   - In `.env`: `KARYA_PUBLIC_URL=https://yourdomain.in`, `KARYA_APP_URL=https://app.yourdomain.in`, `KARYA_COOKIE_DOMAIN=.yourdomain.in`. The same container serves both: the website sends Sign in / Start free to the app, and the app's logo, help and sign-out lead back to the website.
3. **R2:**
   - Create buckets `karya-audio` and `karya-backup`.
   - Create an API token with Object Read & Write on both.
   - The endpoint is `https://<account-id>.r2.cloudflarestorage.com`.
4. **Security → WAF → Rate limiting rule:** `/api/auth/*`, 20 requests per minute per IP, then block. Karya also enforces this itself.
5. **SSL/TLS:** Full. Turn on Always Use HTTPS.

## 3. Register the CRM apps (once, for all your customers)
- **Zoho:** api-console.zoho.com → *Server-based Applications*.
  - Redirect URI: `https://app.yourdomain.in/api/oauth/zoho_crm/callback`.
  - Under *Settings*, enable **Multi-DC**, so customers on zoho.in, .com and .eu can all connect.
  - Copy the client ID and secret.
- **HubSpot:** developers.hubspot.com → create an app.
  - Auth redirect: `https://app.yourdomain.in/api/oauth/hubspot/callback`.
  - Scopes: contacts and deals read/write, schemas read.
  - Copy the client ID and secret.
- **Sarvam:** dashboard.sarvam.ai → API key, for Indian-language voice notes.

**What customers do:** Connections → **Sign in with Zoho CRM** → Allow. That's all. Their tokens are encrypted per workspace and refreshed automatically.

## 4. Start Karya
```bash
git clone <your repo> karya && cd karya
cp .env.example .env && nano .env        # fill in everything; KARYA_MASTER_KEY = openssl rand -hex 32
cd deploy && docker compose --env-file ../.env up -d --build
docker compose ps                         # web, 2 × worker, litestream, cloudflared: all "healthy"/running
curl -s localhost:8787/healthz            # from inside: docker compose exec web node -e "fetch('http://127.0.0.1:8787/healthz').then(r=>r.text()).then(console.log)"
```
Open `https://yourdomain.in` (the website) and click **Start free**, which takes you to `https://app.yourdomain.in/signup`. The first account to sign up becomes the platform admin.

## Operations
- **Updates:** `git pull && docker compose up -d --build`. Workers finish their in-flight runs (up to 30 s) before stopping. A run left stuck by a crash is picked up again after 30 minutes without progress.
- **Backups:** Litestream streams every change to R2 and keeps 7 days. A new VM restores automatically on first start (the `restore` service).
- **Logs:** `docker compose logs -f web worker`.
- **More throughput:** raise `KARYA_WORKER_CONCURRENCY`, or the worker `replicas`.
- **Keep `KARYA_MASTER_KEY` safe and backed up.** Saved CRM tokens and API keys can't be decrypted without it.
