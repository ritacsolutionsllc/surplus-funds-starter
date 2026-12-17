-- Agency API Migration
-- Run after 002_subscriptions.sql

-- 1. Agencies table
CREATE TABLE IF NOT EXISTS public.agencies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  plan TEXT NOT NULL DEFAULT 'referral' CHECK (plan IN ('referral', 'partner', 'enterprise')),
  allowed_states TEXT[] DEFAULT '{}',
  credits_balance INTEGER NOT NULL DEFAULT 0,
  monthly_credit_grant INTEGER DEFAULT 0,
  webhook_url TEXT,
  webhook_secret TEXT,
  revenue_share_bps INTEGER DEFAULT 1000, -- 10% in basis points
  stripe_connect_account_id TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'pending')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agencies_owner ON public.agencies (owner_user_id);
CREATE INDEX IF NOT EXISTS idx_agencies_status ON public.agencies (status);

ALTER TABLE public.agencies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage agencies"
  ON public.agencies FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_subscriptions WHERE user_id = auth.uid() AND role = 'admin'));

CREATE POLICY "Agency owners can read own agency"
  ON public.agencies FOR SELECT TO authenticated
  USING (owner_user_id = auth.uid());

-- 2. API Keys table
CREATE TABLE IF NOT EXISTS public.api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id UUID NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  key_hash TEXT NOT NULL, -- bcrypt hash
  key_prefix TEXT NOT NULL, -- e.g., "sk_live_abc"
  name TEXT NOT NULL,
  rate_limit_rpm INTEGER DEFAULT 60,
  rate_limit_rpd INTEGER DEFAULT 1000,
  last_used_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_api_keys_agency ON public.api_keys (agency_id);
CREATE INDEX IF NOT EXISTS idx_api_keys_prefix ON public.api_keys (key_prefix);

ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage API keys"
  ON public.api_keys FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_subscriptions WHERE user_id = auth.uid() AND role = 'admin'));

CREATE POLICY "Agency owners can manage own keys"
  ON public.api_keys FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.agencies WHERE id = agency_id AND owner_user_id = auth.uid()));

-- 3. Rate limit buckets (sliding window)
CREATE TABLE IF NOT EXISTS public.rate_limit_buckets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  api_key_id UUID NOT NULL REFERENCES public.api_keys(id) ON DELETE CASCADE,
  window_start TIMESTAMPTZ NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0,
  UNIQUE (api_key_id, window_start)
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_key_window ON public.rate_limit_buckets (api_key_id, window_start);

-- 4. Agency credit ledger
CREATE TABLE IF NOT EXISTS public.agency_credit_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id UUID NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  change INTEGER NOT NULL, -- positive = grant, negative = spend
  balance_after INTEGER NOT NULL,
  reason TEXT NOT NULL,
  reference_type TEXT CHECK (reference_type IN ('purchase', 'unlock', 'grant', 'refund', 'subscription_grant')),
  reference_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agency_credit_ledger_agency_created ON public.agency_credit_ledger (agency_id, created_at DESC);

ALTER TABLE public.agency_credit_ledger ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can read agency credit ledger"
  ON public.agency_credit_ledger FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_subscriptions WHERE user_id = auth.uid() AND role = 'admin'));

CREATE POLICY "Agency owners can read own credit ledger"
  ON public.agency_credit_ledger FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.agencies WHERE id = agency_id AND owner_user_id = auth.uid()));

-- 5. Agency webhook events (outbound delivery log)
CREATE TABLE IF NOT EXISTS public.agency_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id UUID NOT NULL REFERENCES public.agencies(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'delivered', 'failed')),
  attempts INTEGER DEFAULT 0,
  last_error TEXT,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agency_webhook_events_agency_status ON public.agency_webhook_events (agency_id, status, created_at);

ALTER TABLE public.agency_webhook_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage webhook events"
  ON public.agency_webhook_events FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_subscriptions WHERE user_id = auth.uid() AND role = 'admin'));

-- 6. RPC: Check rate limit
CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_api_key_id UUID,
  p_rpm INTEGER,
  p_rpd INTEGER
)
RETURNS TABLE (allowed BOOLEAN, remaining_rpm INTEGER, remaining_rpd INTEGER, reset_at TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := NOW();
  v_minute_start TIMESTAMPTZ := date_trunc('minute', v_now);
  v_day_start TIMESTAMPTZ := date_trunc('day', v_now);
  v_minute_count INTEGER;
  v_day_count INTEGER;
BEGIN
  -- Clean old buckets (older than 2 days)
  DELETE FROM public.rate_limit_buckets
  WHERE window_start < v_day_start - INTERVAL '2 days';

  -- Get or create minute bucket
  INSERT INTO public.rate_limit_buckets (api_key_id, window_start, request_count)
  VALUES (p_api_key_id, v_minute_start, 1)
  ON CONFLICT (api_key_id, window_start) DO UPDATE
  SET request_count = public.rate_limit_buckets.request_count + 1
  RETURNING request_count INTO v_minute_count;

  -- Get or create day bucket
  INSERT INTO public.rate_limit_buckets (api_key_id, window_start, request_count)
  VALUES (p_api_key_id, v_day_start, 1)
  ON CONFLICT (api_key_id, window_start) DO UPDATE
  SET request_count = public.rate_limit_buckets.request_count + 1
  RETURNING request_count INTO v_day_count;

  IF v_minute_count > p_rpm THEN
    RETURN QUERY SELECT FALSE, 0, GREATEST(0, p_rpd - v_day_count), v_minute_start + INTERVAL '1 minute';
  ELSIF v_day_count > p_rpd THEN
    RETURN QUERY SELECT FALSE, GREATEST(0, p_rpm - v_minute_count), 0, v_day_start + INTERVAL '1 day';
  ELSE
    RETURN QUERY SELECT TRUE, p_rpm - v_minute_count, p_rpd - v_day_count, v_minute_start + INTERVAL '1 minute';
  END IF;
END;
$$;

-- 7. RPC: Grant agency credits
CREATE OR REPLACE FUNCTION public.grant_agency_credits(
  p_agency_id UUID,
  p_change INTEGER,
  p_reason TEXT,
  p_reference_type TEXT,
  p_reference_id TEXT
)
RETURNS TABLE (success BOOLEAN, new_balance INTEGER, error TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance INTEGER;
BEGIN
  -- Lock agency row
  SELECT credits_balance INTO v_balance
  FROM public.agencies
  WHERE id = p_agency_id
  FOR UPDATE;

  IF v_balance IS NULL THEN
    RETURN QUERY SELECT FALSE, 0, 'AGENCY_NOT_FOUND';
  END IF;

  IF v_balance + p_change < 0 THEN
    RETURN QUERY SELECT FALSE, v_balance, 'INSUFFICIENT_CREDITS';
  END IF;

  v_balance := v_balance + p_change;

  UPDATE public.agencies
  SET credits_balance = v_balance, updated_at = NOW()
  WHERE id = p_agency_id;

  INSERT INTO public.agency_credit_ledger (agency_id, change, balance_after, reason, reference_type, reference_id)
  VALUES (p_agency_id, p_change, v_balance, p_reason, p_reference_type, p_reference_id);

  RETURN QUERY SELECT TRUE, v_balance, NULL;
END;
$$;