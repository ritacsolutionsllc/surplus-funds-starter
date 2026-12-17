# Agency API Contract — Surplus Funds Platform

## Overview
White-label API for law firms, asset recovery agencies, and partner platforms to programmatically access leads, unlock details, and generate claim packets.

**Base URL**: `https://api.yourdomain.com/v1`  
**Auth**: API Key (Bearer token) — separate from user auth  
**Rate Limits**: 60 req/min per key, 1000 req/day (configurable per partner)

---

## Authentication

```http
Authorization: Bearer sk_live_abc123...
X-Agency-ID: agency_abc123
```

- API keys issued via admin dashboard → Agencies page
- Each key scoped to agency with configurable: rate limits, allowed states, webhook URLs
- Keys can be rotated/revoked instantly

---

## Error Format

```json
{
  "error": "INSUFFICIENT_CREDITS",
  "message": "Agency has 0 credits remaining. Purchase more to continue.",
  "details": { "remaining_credits": 0, "credits_required": 1 }
}
```

**HTTP Status Codes**:
- `200` — Success
- `400` — Invalid request (validation error)
- `401` — Invalid/missing API key
- `402` — Insufficient credits
- `403` — Forbidden (state not allowed, feature not enabled)
- `404` — Resource not found
- `429` — Rate limited
- `500` — Server error

---

## Endpoints

### 1. List Leads (Public Data Only)

```http
GET /v1/leads?state=FL&county=Miami-Dade&minAmount=10000&status=open&page=1&limit=50
```

**Query Parameters**:
| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `state` | string | — | 2-letter state code (FL, CA, TX, etc.) |
| `county` | string | — | County name (partial match) |
| `minAmount` | number | 0 | Minimum surplus amount |
| `maxAmount` | number | — | Maximum surplus amount |
| `status` | string | open | `open`, `claimed`, `expired` |
| `saleDateFrom` | date | — | ISO date (YYYY-MM-DD) |
| `saleDateTo` | date | — | ISO date |
| `page` | number | 1 | Page number |
| `limit` | number | 25 | Results per page (max 100) |
| `sort` | string | -surplus_amount | `surplus_amount`, `-surplus_amount`, `sale_date`, `-sale_date`, `claim_deadline` |

**Response**:
```json
{
  "data": [
    {
      "id": "uuid",
      "state_code": "FL",
      "county_name": "Miami-Dade",
      "case_number": "2024-CA-012345",
      "parcel_id": "30-4023-001-0010",
      "sale_date": "2024-01-15",
      "surplus_amount": 45230.00,
      "claim_deadline": "2024-07-15",
      "status": "open",
      "created_at": "2024-01-20T10:30:00Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 50,
    "total": 1247,
    "total_pages": 25
  }
}
```

---

### 2. Unlock Lead (Reveal PII + Claim Packet)

```http
POST /v1/leads/{lead_id}/unlock
```

**Headers**: `Idempotency-Key: <uuid>` (required — prevents double-charge)

**Response**:
```json
{
  "unlocked": true,
  "already_unlocked": false,
  "credits_spent": 1,
  "remaining_credits": 49,
  "details": {
    "lead_id": "uuid",
    "owner_name": "John A. Smith",
    "co_owner_name": "Jane Smith",
    "mailing_address": "123 Main St, Miami, FL 33101",
    "property_address": "456 Oak Ave, Miami, FL 33102",
    "phone": "+1-305-555-0123",
    "email": "john.smith@email.com"
  },
  "claim_packet_url": "https://api.yourdomain.com/v1/leads/{lead_id}/claim-packet?feePercent=10"
}
```

**Errors**:
- `402 INSUFFICIENT_CREDITS` — Agency balance < 1
- `404 LEAD_NOT_FOUND` — Lead doesn't exist or not in allowed states
- `409 ALREADY_UNLOCKED` — Already unlocked (returns details anyway, no credit charged)

---

### 3. Generate Claim Packet PDF

```http
GET /v1/leads/{lead_id}/claim-packet?feePercent=10
```

**Query Parameters**:
| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `feePercent` | number | State max or 10% | Proposed contingency fee % |

**Response**: `application/pdf` binary with `Content-Disposition: attachment; filename="claim-packet-{case_number}.pdf"`

**Validation**: Server-side fee cap check against `state_surplus_rules`. Rejects if over statutory max.

**Errors**:
- `403 FORBIDDEN` — Lead not unlocked by this agency
- `400 FEE_CAP_EXCEEDED` — Proposed fee exceeds state statutory cap
- `404 NOT_FOUND` — Lead or details not found

---

### 4. Agency Account Info

```http
GET /v1/agency/account
```

**Response**:
```json
{
  "agency_id": "agency_abc123",
  "name": "Smith & Associates Law Firm",
  "credits_balance": 147,
  "plan": "partner_pro",
  "allowed_states": ["FL", "CA", "TX", "GA"],
  "rate_limit": { "requests_per_minute": 60, "requests_per_day": 1000 },
  "webhook_url": "https://partner.example.com/webhooks/surplus",
  "created_at": "2024-01-15T00:00:00Z"
}
```

---

### 5. Purchase Credits (Agency Billing)

```http
POST /v1/agency/credits/purchase
Content-Type: application/json

{ "pack_id": "partner_500", "success_url": "https://partner.example.com/billing?success", "cancel_url": "https://partner.example.com/billing?canceled" }
```

**Credit Packs for Agencies**:
| Pack ID | Credits | Price | Per-Credit |
|---------|---------|-------|------------|
| `partner_100` | 100 | $2,500 | $25.00 |
| `partner_500` | 500 | $10,000 | $20.00 |
| `partner_1000` | 1,000 | $18,000 | $18.00 |
| `partner_5000` | 5,000 | $75,000 | $15.00 |

**Response**:
```json
{ "checkout_url": "https://checkout.stripe.com/pay/session_xyz" }
```

---

### 6. Webhook Events (Agency Receives)

Configure webhook URL in agency settings. Events sent with `X-Webhook-Signature` (HMAC-SHA256).

**Event Types**:
| Event | Description | Payload |
|-------|-------------|---------|
| `lead.unlocked` | Agency unlocked a lead | `{ lead_id, credits_spent, remaining_credits, details }` |
| `lead.claimed` | Lead status changed to claimed | `{ lead_id, claimed_at, claimant_info }` |
| `lead.expired` | Lead deadline passed | `{ lead_id, expired_at }` |
| `credits.low` | Balance < 10 credits | `{ remaining_credits }` |
| `credits.exhausted` | Balance = 0 | `{}` |
| `subscription.renewal` | Monthly subscription renewed | `{ plan_id, credits_granted }` |

**Example Payload**:
```json
{
  "event": "lead.unlocked",
  "timestamp": "2024-01-20T10:30:00Z",
  "data": {
    "lead_id": "uuid",
    "credits_spent": 1,
    "remaining_credits": 49,
    "details": { "owner_name": "...", "property_address": "..." }
  }
}
```

---

## Partner Onboarding Flow

1. **Admin creates agency** in dashboard → generates API key
2. **Agency receives**: API key, webhook secret, documentation
3. **Agency configures** webhook URL in their system
4. **Test mode**: Use `sk_test_...` keys against staging environment
5. **Go live**: Switch to `sk_live_...` keys, purchase credit pack

---

## Revenue Share Model

| Tier | Monthly Fee | Credit Discount | Revenue Share |
|------|-------------|-----------------|---------------|
| Referral | $0 | 0% | 10% of credit spend |
| Partner | $299/mo | 20% off packs | 15% of credit spend |
| Enterprise | $999/mo | 35% off packs | 20% of credit spend |

**Payouts**: Monthly via Stripe Connect (automatic)

---

## Implementation Checklist

| Component | Status |
|-----------|--------|
| API key management (create, rotate, revoke) | ⏳ |
| Rate limiting middleware | ⏳ |
| Agency-scoped RLS policies | ⏳ |
| `/v1/leads` endpoint | ⏳ |
| `/v1/leads/{id}/unlock` with idempotency | ⏳ |
| `/v1/leads/{id}/claim-packet` | ⏳ |
| Webhook delivery with retry/backoff | ⏳ |
| Agency dashboard (usage, billing, webhook config) | ⏳ |
| Stripe Connect for revenue share payouts | ⏳ |
| Partner onboarding flow (invite → signup → key gen) | ⏳ |

---

## Security Considerations

- **PII Access**: Only via `/unlock` — audit logged with agency_id, timestamp, IP
- **Idempotency**: Required on unlock — prevents double-spend on retry
- **State Scoping**: Agencies only see leads in `allowed_states`
- **Webhook Verification**: HMAC-SHA256 with per-agency secret
- **Audit Log**: Every API call logged (agency, endpoint, params, response code)
- **Data Retention**: Unlock logs retained 7 years (compliance)