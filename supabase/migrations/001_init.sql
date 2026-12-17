-- Surplus Funds Platform Initial Schema, RLS Policies & Atomic RPCs

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. County scraping sources
CREATE TABLE IF NOT EXISTS public.county_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  state_code CHAR(2) NOT NULL,
  county_name TEXT NOT NULL,
  portal_url TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('pdf', 'html', 'portal')),
  last_sha256 TEXT,
  last_scraped_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (state_code, county_name, portal_url)
);

-- 2. State statutory surplus rules & fee caps
CREATE TABLE IF NOT EXISTS public.state_surplus_rules (
  state_code CHAR(2) PRIMARY KEY,
  state_name TEXT NOT NULL,
  max_finder_fee_percent NUMERIC(5, 2),
  waiting_period_days INTEGER,
  statutory_citation TEXT,
  notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed common state statutory fee caps
INSERT INTO public.state_surplus_rules (state_code, state_name, max_finder_fee_percent, waiting_period_days, statutory_citation)
VALUES
  ('FL', 'Florida', 12.00, 60, 'Fla. Stat. § 45.033 / § 197.582'),
  ('CA', 'California', 10.00, 90, 'Cal. Civ. Code § 2924j / Rev. & Tax. Code § 4675'),
  ('TX', 'Texas', 25.00, 0, 'Tex. Prop. Code § 74.507'),
  ('GA', 'Georgia', 5.00, 0, 'O.C.G.A. § 44-12-240'),
  ('NY', 'New York', 15.00, 0, 'N.Y. Aband. Prop. Law § 1416')
ON CONFLICT (state_code) DO NOTHING;

-- 3. Public non-PII surplus leads
CREATE TABLE IF NOT EXISTS public.surplus_leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  county_source_id UUID REFERENCES public.county_sources(id) ON DELETE SET NULL,
  record_hash TEXT NOT NULL UNIQUE,
  state_code CHAR(2) NOT NULL,
  county_name TEXT NOT NULL,
  case_number TEXT NOT NULL,
  parcel_id TEXT,
  sale_date DATE,
  surplus_amount NUMERIC(12, 2) NOT NULL CHECK (surplus_amount >= 0),
  claim_deadline DATE,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'claimed', 'expired')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_surplus_leads_state_amount
  ON public.surplus_leads (state_code, surplus_amount DESC);

-- 4. Isolated PII details (protected by RLS; accessible only after unlock)
CREATE TABLE IF NOT EXISTS public.surplus_lead_details (
  lead_id UUID PRIMARY KEY REFERENCES public.surplus_leads(id) ON DELETE CASCADE,
  owner_name TEXT NOT NULL,
  co_owner_name TEXT,
  mailing_address TEXT,
  property_address TEXT,
  phone TEXT,
  email TEXT,
  raw_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. User credit balances & Stripe customer mapping
CREATE TABLE IF NOT EXISTS public.user_subscriptions (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  stripe_customer_id TEXT UNIQUE,
  credits_balance INTEGER NOT NULL DEFAULT 0 CHECK (credits_balance >= 0),
  plan_tier TEXT NOT NULL DEFAULT 'payg',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Lead unlock ledger
CREATE TABLE IF NOT EXISTS public.lead_unlocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES public.surplus_leads(id) ON DELETE CASCADE,
  credits_spent INTEGER NOT NULL DEFAULT 1,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, lead_id)
);

-- 7. Stripe webhook event deduplication table
CREATE TABLE IF NOT EXISTS public.stripe_webhook_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'processing',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable Row-Level Security on all tables
ALTER TABLE public.county_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.state_surplus_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.surplus_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.surplus_lead_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_unlocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stripe_webhook_events ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Public can read surplus_leads"
  ON public.surplus_leads
  FOR SELECT
  USING (TRUE);

CREATE POLICY "Public can read state_surplus_rules"
  ON public.state_surplus_rules
  FOR SELECT
  USING (TRUE);

CREATE POLICY "Users can read own unlocked lead details"
  ON public.surplus_lead_details
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.lead_unlocks lu
      WHERE lu.lead_id = surplus_lead_details.lead_id
        AND lu.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can read own lead_unlocks"
  ON public.lead_unlocks
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Users can read own user_subscriptions"
  ON public.user_subscriptions
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- Atomic RPC: Unlock a lead with 1 credit (idempotent if already unlocked)
CREATE OR REPLACE FUNCTION public.unlock_lead_with_credit(
  p_user_id UUID,
  p_lead_id UUID
)
RETURNS TABLE (
  success BOOLEAN,
  already_unlocked BOOLEAN,
  remaining_credits INTEGER,
  error TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance INTEGER;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.surplus_leads WHERE id = p_lead_id) THEN
    RETURN QUERY SELECT FALSE, FALSE, 0, 'LEAD_NOT_FOUND'::TEXT;
    RETURN;
  END IF;

  -- Check if already unlocked
  IF EXISTS (
    SELECT 1 FROM public.lead_unlocks
    WHERE user_id = p_user_id AND lead_id = p_lead_id
  ) THEN
    SELECT COALESCE(credits_balance, 0) INTO v_balance
    FROM public.user_subscriptions
    WHERE user_id = p_user_id;

    RETURN QUERY SELECT TRUE, TRUE, COALESCE(v_balance, 0), NULL::TEXT;
    RETURN;
  END IF;

  -- Lock user subscription row
  SELECT credits_balance INTO v_balance
  FROM public.user_subscriptions
  WHERE user_id = p_user_id
  FOR UPDATE;

  IF v_balance IS NULL OR v_balance < 1 THEN
    RETURN QUERY SELECT FALSE, FALSE, COALESCE(v_balance, 0), 'INSUFFICIENT_CREDITS'::TEXT;
    RETURN;
  END IF;

  UPDATE public.user_subscriptions
  SET credits_balance = credits_balance - 1,
      updated_at = NOW()
  WHERE user_id = p_user_id
  RETURNING credits_balance INTO v_balance;

  INSERT INTO public.lead_unlocks (user_id, lead_id, credits_spent)
  VALUES (p_user_id, p_lead_id, 1)
  ON CONFLICT (user_id, lead_id) DO NOTHING;

  RETURN QUERY SELECT TRUE, FALSE, v_balance, NULL::TEXT;
END;
$$;

-- Atomic RPC: Add credits by user_id
CREATE OR REPLACE FUNCTION public.add_user_credits(
  p_user_id UUID,
  p_credits INTEGER,
  p_stripe_customer_id TEXT DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_balance INTEGER;
BEGIN
  IF p_credits <= 0 THEN
    RAISE EXCEPTION 'Credits to add must be positive';
  END IF;

  INSERT INTO public.user_subscriptions (user_id, stripe_customer_id, credits_balance)
  VALUES (p_user_id, p_stripe_customer_id, p_credits)
  ON CONFLICT (user_id) DO UPDATE
    SET credits_balance = public.user_subscriptions.credits_balance + p_credits,
        stripe_customer_id = COALESCE(EXCLUDED.stripe_customer_id, public.user_subscriptions.stripe_customer_id),
        updated_at = NOW()
  RETURNING credits_balance INTO v_new_balance;

  RETURN v_new_balance;
END;
$$;

-- Atomic RPC: Add credits by Stripe customer_id
CREATE OR REPLACE FUNCTION public.add_credits_by_customer(
  p_stripe_customer_id TEXT,
  p_credits INTEGER
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_balance INTEGER;
BEGIN
  IF p_credits <= 0 THEN
    RAISE EXCEPTION 'Credits to add must be positive';
  END IF;

  UPDATE public.user_subscriptions
  SET credits_balance = credits_balance + p_credits,
      updated_at = NOW()
  WHERE stripe_customer_id = p_stripe_customer_id
  RETURNING credits_balance INTO v_new_balance;

  IF v_new_balance IS NULL THEN
    RAISE EXCEPTION 'No user_subscriptions record found for stripe_customer_id %', p_stripe_customer_id;
  END IF;

  RETURN v_new_balance;
END;
$$;
