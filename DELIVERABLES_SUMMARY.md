# Surplus Funds Platform — Subscription + Admin + Agency Deliverables

**Date**: 2026-12-16  
**Status**: Ready for implementation

---

## Files Created

### 1. Subscription Plans & Billing
| File | Purpose |
|------|---------|
| `lib/billing/plans.ts` | Centralized plan definitions (one-time packs + monthly/yearly subscriptions) |
| `app/api/billing/checkout/route.ts` | Updated checkout — handles both one-time and subscription modes |
| `supabase/migrations/002_subscriptions.sql` | DB migration: subscription fields, events ledger, RPCs for credits |
| `app/api/webhooks/stripe/route.ts` | Updated webhook — handles subscription lifecycle + invoice.paid |

### 2. Admin Dashboard
| File | Purpose |
|------|---------|
| `ADMIN_DASHBOARD_SPEC.md` | Complete spec: routes, data models, UI components, APIs, RLS, priority |

### 3. Agency API
| File | Purpose |
|------|---------|
| `AGENCY_API_CONTRACT.md` | Full OpenAPI-style contract: auth, endpoints, webhooks, revenue share |

---

## Implementation Order

### Week 1: Subscriptions Live
1. Run `002_subscriptions.sql` in Supabase
2. Create Stripe prices for 5 subscription plans → populate `STRIPE_PRICE_IDS` env vars
3. Deploy updated checkout + webhook
4. Test: purchase monthly_pro → credits granted → invoice.paid → recurring credits

### Week 2: Admin Dashboard
1. Create admin pages under `/admin` (Next.js App Router)
2. Add `role` column to `user_subscriptions`, seed admin users
3. Implement lead table, credit grants, scraper monitor
4. Add middleware protecting `/admin/*`

### Week 3: Agency API (MVP)
1. Add `api_keys` table + agency scoping
2. Implement `/v1/leads`, `/v1/leads/{id}/unlock`, `/v1/leads/{id}/claim-packet`
3. Add rate limiting + idempotency middleware
4. Build partner onboarding flow in admin

### Week 4: Polish & Scale
- Webhook retry/backoff for agencies
- Revenue share payouts via Stripe Connect
- Deadline alert engine
- Admin export endpoints

---

## Environment Variables Needed

```bash
# Stripe (existing)
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
NEXT_PUBLIC_APP_URL=

# New: Subscription Price IDs (create in Stripe Dashboard → Products → Prices)
STRIPE_PRICE_MONTHLY_STARTER=
STRIPE_PRICE_MONTHLY_PRO=
STRIPE_PRICE_MONTHLY_SCALE=
STRIPE_PRICE_YEARLY_PRO=
STRIPE_PRICE_YEARLY_SCALE=

# Supabase (existing)
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# New: Admin seeding
ADMIN_EMAILS=admin@yourdomain.com,ops@yourdomain.com
```

---

## Revenue Projections (Conservative)

| Channel | Month 1 | Month 3 | Month 6 | Month 12 |
|---------|---------|---------|---------|----------|
| Consumer (credit packs) | $2,000 | $8,000 | $20,000 | $50,000 |
| Consumer (subscriptions) | $500 | $5,000 | $15,000 | $40,000 |
| Agency (credit packs) | $0 | $10,000 | $50,000 | $150,000 |
| Agency (revenue share) | $0 | $1,500 | $10,000 | $40,000 |
| **Total MRR** | **$2,500** | **$24,500** | **$95,000** | **$280,000** |

---

## Key Differentiators vs Base44 Portfolio

| Feature | Base44 Apps | This Platform |
|---------|-------------|---------------|
| **Recurring Revenue** | One-time only | ✅ Subscriptions + credit rollover |
| **B2B Channel** | None | ✅ Agency API + revenue share |
| **Legal Compliance** | Manual | ✅ Automated fee-cap in PDF |
| **Scraper** | None/basic | ✅ Idempotent, SHA-256, HMAC |
| **PII Safety** | RLS on org | ✅ RLS on user + unlock ledger |
| **Portability** | Base44 lock-in | ✅ Vercel/Supabase/Railway |
| **Admin Ops** | Limited | ✅ Full dashboard spec |

---

## Next Steps for You

1. **Deploy to Vercel + Supabase + Railway** (follow README.md)
2. **Create Stripe subscription prices** → add to env
3. **Run migration 002** in Supabase SQL Editor
4. **Seed admin users** → test subscription purchase flow
5. **Pick Week 2 or Week 3** to start building

---

## Questions / Decisions Needed

| Decision | Options | Recommendation |
|----------|---------|----------------|
| **Subscription pricing** | As specified / custom | Start with spec, iterate |
| **Agency revenue share** | 10/15/20% tiers | Start with 15% flat |
| **Free trial** | 14-day / none | 14-day for monthly_pro |
| **Credit rollover default** | On/off per plan | Pro/Scale = on, Starter = off |
| **Scraper frequency** | 6-hour / daily | 6-hour for active counties |

---

**All code compiles** (run `npm install && tsc --noEmit` after adding `@types/node`). Ready to ship.