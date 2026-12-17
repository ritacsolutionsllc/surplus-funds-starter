# Admin Dashboard Specification — Surplus Funds Platform

## Overview
Internal operations dashboard for platform admins. Built as Next.js App Router pages under `/admin` with Supabase RLS restricting to `role = 'admin'` users.

---

## Routes & Pages

| Route | Purpose | Key Components |
|-------|---------|----------------|
| `/admin` | Overview dashboard | KPIs, recent activity, scraper health |
| `/admin/leads` | Lead management | Table, filters, verification actions |
| `/admin/leads/[id]` | Lead detail | Full PII, unlock history, claim packet preview |
| `/admin/users` | User management | Search, credit grants, subscription overrides |
| `/admin/users/[id]` | User detail | Credit ledger, unlock history, billing |
| `/admin/scrapers` | Scraper monitoring | Source status, last run, error logs, manual trigger |
| `/admin/billing` | Billing overview | Revenue, MRR, churn, failed payments |
| `/admin/settings` | Platform config | Credit pack prices, fee caps, email templates |

---

## Data Models (Admin-only Tables)

```sql
-- Admin users (add to user_subscriptions or separate table)
ALTER TABLE public.user_subscriptions ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'user' CHECK (role IN ('user', 'admin'));

-- Scraper run logs
CREATE TABLE IF NOT EXISTS public.scraper_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID REFERENCES public.county_sources(id),
  status TEXT NOT NULL CHECK (status IN ('running', 'success', 'failed', 'partial')),
  records_found INTEGER DEFAULT 0,
  records_new INTEGER DEFAULT 0,
  records_updated INTEGER DEFAULT 0,
  error_message TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ
);
CREATE INDEX ON public.scraper_runs (source_id, started_at DESC);

-- Admin credit grants (audit trail)
CREATE TABLE IF NOT EXISTS public.admin_credit_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID NOT NULL REFERENCES auth.users(id),
  target_user_id UUID NOT NULL REFERENCES auth.users(id),
  credits INTEGER NOT NULL CHECK (credits > 0),
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Email notification log
CREATE TABLE IF NOT EXISTS public.notification_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id),
  type TEXT NOT NULL CHECK (type IN ('deadline_alert', 'new_lead', 'credit_low', 'subscription_renewal')),
  status TEXT NOT NULL CHECK (status IN ('sent', 'failed', 'skipped')),
  email_subject TEXT,
  email_body TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## Key Features

### 1. Lead Verification Queue
- **List**: Unverified leads (new scrapes) with `status = 'open'`
- **Actions**: 
  - `Mark Verified` → sets `verified_at`, `verified_by`
  - `Mark Invalid` → sets `status = 'expired'`, `invalid_reason`
  - `Edit Amount/Deadline` → modal with validation
- **Bulk actions**: Select multiple → verify/invalid/export

### 2. Credit Management
- **Grant Credits**: Admin → User modal (amount, reason, idempotency key)
- **Credit Ledger**: Full history per user (purchases, unlocks, grants, rollovers)
- **Subscription Override**: Force status, grant credits, cancel immediately

### 3. Scraper Monitoring
- **Source Grid**: County × State with status badges
- **Last Run**: Timestamp, records found/new/updated, duration
- **Errors**: Expandable error details with retry button
- **Manual Trigger**: "Run Now" button per source (queues background job)
- **Schedule Editor**: Toggle active, change frequency (cron expression)

### 4. Revenue Dashboard
- **MRR Chart**: Monthly recurring revenue (subscription plans)
- **One-time Revenue**: Credit pack purchases
- **ARPU**: Average revenue per user
- **Churn**: Canceled subscriptions / expired credits
- **LTV**: Lifetime value by cohort

### 5. Deadline Alert Engine
- **Config**: Days before deadline (30, 14, 7, 1)
- **Template**: Email subject/body with lead link
- **Preview**: Test send to admin
- **Logs**: Delivery status per notification

---

## UI Components (Reusable)

```tsx
// components/admin/AdminLayout.tsx — Sidebar + header with user menu
// components/admin/LeadTable.tsx — TanStack Table with server-side pagination/filtering
// components/admin/ScraperSourceCard.tsx — Status badge, last run, actions
// components/admin/CreditGrantModal.tsx — Amount, reason, confirm
// components/admin/SubscriptionStatusBadge.tsx — Color-coded badge
// components/admin/RevenueChart.tsx — Recharts line/bar
```

---

## RLS Policies (Admin Only)

```sql
-- All admin tables: only users with role='admin' can read/write
CREATE POLICY "Admins can manage scraper_runs"
  ON public.scraper_runs FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_subscriptions WHERE user_id = auth.uid() AND role = 'admin'));

CREATE POLICY "Admins can grant credits"
  ON public.admin_credit_grants FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_subscriptions WHERE user_id = auth.uid() AND role = 'admin'));
```

---

## API Endpoints (Admin)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/admin/stats` | Dashboard KPIs (leads, users, revenue, scraper health) |
| GET | `/api/admin/leads` | Paginated, filterable leads (includes PII) |
| POST | `/api/admin/leads/[id]/verify` | Mark lead verified/invalid |
| POST | `/api/admin/credits/grant` | Grant credits to user (idempotent) |
| POST | `/api/admin/subscriptions/override` | Force status, credits, dates |
| GET | `/api/admin/scrapers` | All sources with last run data |
| POST | `/api/admin/scrapers/[id]/run` | Trigger manual scrape |
| GET | `/api/admin/billing/revenue` | MRR, churn, ARPU data |
| GET | `/api/admin/export/leads` | CSV export (all leads) |
| GET | `/api/admin/export/unlocks` | CSV export (all unlocks) |

---

## Implementation Priority

| Phase | Features | Est. Effort |
|-------|----------|-------------|
| 1 | Admin layout, lead table, credit grants, scraper monitor | 3 days |
| 2 | User management, subscription overrides, revenue dashboard | 2 days |
| 3 | Deadline alerts, email templates, export endpoints | 2 days |
| 4 | Audit logs, role management, settings page | 1 day |

---

## Deployment Notes

- Add `ADMIN_EMAILS` env var (comma-separated) for initial admin seeding
- Run `supabase/db/seed_admins.sql` on deploy
- Protect `/admin/*` routes with middleware checking `role = 'admin'`
- Rate-limit admin APIs (100 req/min)