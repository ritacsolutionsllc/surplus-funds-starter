/**
 * Billing Plans — Centralized plan definitions
 * Used by checkout, webhook, and admin
 */

// One-time credit packs
export const CREDIT_PACKS = {
  starter: { id: 'starter', name: 'Starter Pack (10 Lead Credits)', credits: 10, amountCents: 4900 },
  pro: { id: 'pro', name: 'Pro Pack (50 Lead Credits)', credits: 50, amountCents: 19900 },
  scale: { id: 'scale', name: 'Scale Pack (200 Lead Credits)', credits: 200, amountCents: 59900 },
} as const;

export type CreditPackId = keyof typeof CREDIT_PACKS;

// Monthly/Yearly subscription plans
export const SUBSCRIPTION_PLANS = {
  monthly_starter: { id: 'monthly_starter', name: 'Starter Monthly (20 credits/mo)', credits: 20, amountCents: 9900, interval: 'month' as const, rollover: false },
  monthly_pro: { id: 'monthly_pro', name: 'Pro Monthly (50 credits/mo)', credits: 50, amountCents: 19900, interval: 'month' as const, rollover: true },
  monthly_scale: { id: 'monthly_scale', name: 'Scale Monthly (200 credits/mo)', credits: 200, amountCents: 59900, interval: 'month' as const, rollover: true },
  yearly_pro: { id: 'yearly_pro', name: 'Pro Yearly (50 credits/mo)', credits: 50, amountCents: 2029800, interval: 'year' as const, rollover: true },
  yearly_scale: { id: 'yearly_scale', name: 'Scale Yearly (200 credits/mo)', credits: 200, amountCents: 6109800, interval: 'year' as const, rollover: true },
} as const;

export type SubscriptionPlanId = keyof typeof SUBSCRIPTION_PLANS;

export const ALL_PLANS = { ...CREDIT_PACKS, ...SUBSCRIPTION_PLANS };
export type AnyPlanId = keyof typeof ALL_PLANS;

export function isSubscriptionPlan(planId: AnyPlanId): planId is SubscriptionPlanId {
  return planId in SUBSCRIPTION_PLANS;
}

export function getPlan(planId: AnyPlanId) {
  return ALL_PLANS[planId];
}

// Stripe Price IDs — set these after creating prices in Stripe Dashboard
export const STRIPE_PRICE_IDS = {
  monthly_starter: process.env.STRIPE_PRICE_MONTHLY_STARTER ?? '',
  monthly_pro: process.env.STRIPE_PRICE_MONTHLY_PRO ?? '',
  monthly_scale: process.env.STRIPE_PRICE_MONTHLY_SCALE ?? '',
  yearly_pro: process.env.STRIPE_PRICE_YEARLY_PRO ?? '',
  yearly_scale: process.env.STRIPE_PRICE_YEARLY_SCALE ?? '',
} as const;