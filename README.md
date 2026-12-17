# Surplus Funds Platform Starter

Full-stack tax-deed & foreclosure surplus funds discovery, credit-based lead unlocking, and compliant claim-packet PDF generation starter repository.

## Stack

- **Frontend & APIs**: Next.js 15 (App Router), TypeScript, Tailwind CSS
- **Database & Auth**: Supabase (Postgres + Row-Level Security + atomic RPCs)
- **Billing**: Stripe Checkout + fail-closed Webhook deduplication
- **PDF Generation**: `pdf-lib` with state statutory finder-fee cap checks
- **Scraper Worker**: Python 3.11, Playwright, `pdfplumber`, SHA-256 change detection, HMAC-salted `record_hash` (Railway-ready Docker image)

## Architecture Highlights

1. **PII Isolation**: Public queries (`GET /api/leads`) read only `surplus_leads` (zero PII). Sensitive owner/mailing data lives in `surplus_lead_details`, protected by RLS and unlocked atomically via `unlock_lead_with_credit`.
2. **Fail-Closed Billing & Webhooks**: `POST /api/billing/checkout` validates pack IDs against server-side `CREDIT_PACKS`. `POST /api/webhooks/stripe` verifies raw-body signatures and deduplicates via `stripe_webhook_events`.
3. **State Fee-Cap Compliance**: `lib/claim-packet.ts` validates proposed contingency fees against `state_surplus_rules` before generating a claim packet PDF.

---

## Local Development

```bash
cp .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000/leads` for the public leads directory and `http://localhost:3000/billing` for credit packs.

---

## GitHub Setup (`git init` & Push)

```bash
git init
git add .
git commit -m "Initial surplus funds platform starter"
git branch -M main
git remote add origin https://github.com/<your-org>/<your-repo>.git
git push -u origin main
```

---

## Deployment Guide

### 1. Supabase (Database, RLS & RPCs)

1. Create a new project in [Supabase](https://supabase.com).
2. Run `supabase/migrations/001_init.sql` in the **SQL Editor** (or via `supabase db push` using the Supabase CLI).
3. Copy **Project URL**, **anon public key**, and **service_role key** from **Project Settings → API**.
4. Enable Email/Password or Magic Link auth in **Authentication → Providers**.

### 2. Vercel (Next.js 15 App & Stripe Webhooks)

1. Import the GitHub repository into [Vercel](https://vercel.com).
2. Set environment variables in Vercel:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `STRIPE_SECRET_KEY`
   - `STRIPE_WEBHOOK_SECRET`
   - `NEXT_PUBLIC_APP_URL` (your production `https://...` domain)
3. Deploy.
4. In the **Stripe Dashboard → Developers → Webhooks**, add an endpoint pointing to:
   `https://<your-vercel-domain>/api/webhooks/stripe`
   Subscribe to `checkout.session.completed` and copy the signing secret into `STRIPE_WEBHOOK_SECRET`.

### 3. Railway (Python Playwright & PDF Scraper Worker)

1. Create a new project in [Railway](https://railway.app) and connect the same GitHub repository.
2. Set the **Root Directory** (or Dockerfile path) to `scraper/Dockerfile` (or configure Railway to build `scraper/`).
3. Add environment variables:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_KEY`
   - `RECORD_HASH_SECRET` (a strong 32+ byte random hex string)
4. Configure a Railway **Cron Schedule** (e.g., `0 */6 * * *`) to run `python worker.py` periodically.
