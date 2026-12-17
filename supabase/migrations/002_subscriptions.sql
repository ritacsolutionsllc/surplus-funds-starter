-- Subscription support migration
-- Run in Supabase SQL Editor after 001_init.sql

-- 1. Add subscription fields to user_subscriptions
ALTER TABLE public.user_subscriptions
ADD COLUMN IF NOT EXISTS subscription_status TEXT DEFAULT 'none'
  CHECK (subscription_status IN ('none', 'active', 'past_due', 'canceled', 'trialing')),
ADD COLUMN IF NOT EXISTS current_plan_id TEXT,
ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT UNIQUE,
ADD COLUMN IF NOT EXISTS current_period_start TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS current_period_end TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS cancel_at_period_end BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS plan_credits_per_period INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS rollover_credits BOOLEAN DEFAULT FALSE;

-- 2. Add plan_credits_granted_this_period for rollover tracking
ALTER TABLE public.user_subscriptions
ADD COLUMN IF NOT EXISTS plan_credits_granted_this_period INTEGER DEFAULT 0;

-- 3. Subscription events ledger (audit trail)
CREATE TABLE IF NOT EXISTS public.subscription_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'subscription_created', 'subscription_updated', 'subscription_canceled',
    'subscription_resumed', 'credits_granted', 'credits_rolled_over'
  )),
  plan_id TEXT,
  stripe_subscription_id TEXT,
  credits_change INTEGER DEFAULT 0,
  credits_balance_after INTEGER NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscription_events_user_created
  ON public.subscription_events (user_id, created_at DESC);

ALTER TABLE public.subscription_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own subscription events"
  ON public.subscription_events
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- 4. RPC: Grant monthly subscription credits (called by webhook on invoice.paid)
CREATE OR REPLACE FUNCTION public.grant_subscription_credits(
  p_user_id UUID,
  p_plan_id TEXT,
  p_stripe_subscription_id TEXT,
  p_credits INTEGER,
  p_rollover BOOLEAN
)
RETURNS TABLE (
  success BOOLEAN,
  new_balance INTEGER,
  rolled_over INTEGER,
  error TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance INTEGER;
  v_granted_this_period INTEGER;
  v_rollover INTEGER := 0;
BEGIN
  -- Lock user row
  SELECT credits_balance, plan_credits_granted_this_period, plan_credits_per_period
  INTO v_balance, v_granted_this_period, v_rollover
  FROM public.user_subscriptions
  WHERE user_id = p_user_id
  FOR UPDATE;

  IF v_balance IS NULL THEN
    RETURN QUERY SELECT FALSE, 0, 0, 'USER_SUBSCRIPTION_NOT_FOUND';
    RETURN;
  END IF;

  -- Calculate rollover if applicable
  IF p_rollover AND v_granted_this_period > 0 THEN
    v_rollover := v_granted_this_period;
    v_balance := v_balance + v_granted_this_period;
  END IF;

  -- Grant new credits
  v_balance := v_balance + p_credits;
  v_granted_this_period := p_credits;

  UPDATE public.user_subscriptions
  SET credits_balance = v_balance,
      plan_credits_granted_this_period = v_granted_this_period,
      subscription_status = 'active',
      current_plan_id = p_plan_id,
      stripe_subscription_id = p_stripe_subscription_id,
      plan_credits_per_period = p_credits,
      rollover_credits = p_rollover,
      updated_at = NOW()
  WHERE user_id = p_user_id;

  -- Log event
  INSERT INTO public.subscription_events (user_id, event_type, plan_id, stripe_subscription_id, credits_change, credits_balance_after, metadata)
  VALUES (p_user_id, 'credits_granted', p_plan_id, p_stripe_subscription_id, p_credits, v_balance, jsonb_build_object('rollover', v_rollover));

  RETURN QUERY SELECT TRUE, v_balance, v_rollover, NULL;
END;
$$;

-- 5. RPC: Handle subscription cancellation
CREATE OR REPLACE FUNCTION public.cancel_subscription(
  p_user_id UUID,
  p_stripe_subscription_id TEXT,
  p_cancel_at_period_end BOOLEAN
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.user_subscriptions
  SET subscription_status = CASE WHEN p_cancel_at_period_end THEN 'active' ELSE 'canceled' END,
      cancel_at_period_end = p_cancel_at_period_end,
      updated_at = NOW()
  WHERE user_id = p_user_id AND stripe_subscription_id = p_stripe_subscription_id;

  INSERT INTO public.subscription_events (user_id, event_type, stripe_subscription_id, credits_change, credits_balance_after)
  SELECT user_id, 'subscription_canceled', p_stripe_subscription_id, 0, credits_balance
  FROM public.user_subscriptions WHERE user_id = p_user_id;

  RETURN TRUE;
END;
$$;

-- 6. Cron job: Reset granted_this_period monthly (run via pg_cron or external scheduler)
-- SELECT public.reset_monthly_credits_granted();

CREATE OR REPLACE FUNCTION public.reset_monthly_credits_granted()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER := 0;
BEGIN
  UPDATE public.user_subscriptions
  SET plan_credits_granted_this_period = 0,
      updated_at = NOW()
  WHERE subscription_status = 'active' AND plan_credits_per_period > 0;
  
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- 7. Add admin role to user_subscriptions
ALTER TABLE public.user_subscriptions
ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'user' CHECK (role IN ('user', 'admin'));

-- 8. Scraper run logs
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
CREATE INDEX IF NOT EXISTS idx_scraper_runs_source_started
  ON public.scraper_runs (source_id, started_at DESC);

ALTER TABLE public.scraper_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage scraper_runs"
  ON public.scraper_runs FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_subscriptions WHERE user_id = auth.uid() AND role = 'admin'));

-- 9. Admin credit grants (audit trail)
CREATE TABLE IF NOT EXISTS public.admin_credit_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID NOT NULL REFERENCES auth.users(id),
  target_user_id UUID NOT NULL REFERENCES auth.users(id),
  credits INTEGER NOT NULL CHECK (credits > 0),
  reason TEXT NOT NULL,
  idempotency_key TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_credit_grants_admin_created
  ON public.admin_credit_grants (admin_user_id, created_at DESC);

ALTER TABLE public.admin_credit_grants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can grant credits"
  ON public.admin_credit_grants FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_subscriptions WHERE user_id = auth.uid() AND role = 'admin'));

CREATE POLICY "Admins can read credit grants"
  ON public.admin_credit_grants FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_subscriptions WHERE user_id = auth.uid() AND role = 'admin'));

-- 10. Email notification log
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

CREATE INDEX IF NOT EXISTS idx_notification_log_user_created
  ON public.notification_log (user_id, created_at DESC);

ALTER TABLE public.notification_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can read notification log"
  ON public.notification_log FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_subscriptions WHERE user_id = auth.uid() AND role = 'admin'));