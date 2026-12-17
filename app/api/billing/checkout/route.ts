import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import { ALL_PLANS, isSubscriptionPlan, getPlan, STRIPE_PRICE_IDS, type AnyPlanId } from '@/lib/billing/plans';

export const dynamic = 'force-dynamic';

function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('Missing STRIPE_SECRET_KEY');
  return new Stripe(key);
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as { packId?: string };
    const planId = body.packId as AnyPlanId | undefined;
    
    if (!planId || !(planId in ALL_PLANS)) {
      return NextResponse.json({ error: 'Invalid plan selected.' }, { status: 400 });
    }

    const plan = getPlan(planId);
    const isSubscription = isSubscriptionPlan(planId);
    const stripe = getStripe();
    const admin = createAdminClient();

    // Get or create Stripe customer
    const { data: sub } = await admin
      .from('user_subscriptions')
      .select('stripe_customer_id')
      .eq('user_id', user.id)
      .maybeSingle();

    let customerId = sub?.stripe_customer_id ?? null;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        metadata: { user_id: user.id },
      });
      customerId = customer.id;
      await admin.from('user_subscriptions').upsert(
        { user_id: user.id, stripe_customer_id: customerId, credits_balance: 0 },
        { onConflict: 'user_id' }
      );
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

    if (isSubscription) {
      // Recurring subscription checkout
      const priceId = STRIPE_PRICE_IDS[planId];
      if (!priceId) {
        return NextResponse.json({ error: 'Stripe price not configured for this plan.' }, { status: 500 });
      }

      const session = await stripe.checkout.sessions.create({
        mode: 'subscription',
        customer: customerId,
        line_items: [{ price: priceId, quantity: 1 }],
        metadata: {
          user_id: user.id,
          plan_id: planId,
          type: 'subscription',
        },
        subscription_data: {
          metadata: { user_id: user.id, plan_id: planId },
        },
        success_url: `${appUrl}/billing?status=success`,
        cancel_url: `${appUrl}/billing?status=canceled`,
      });

      return NextResponse.json({ url: session.url });
    } else {
      // One-time credit pack checkout
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        customer: customerId,
        line_items: [{
          price_data: {
            currency: 'usd',
            unit_amount: plan.amountCents,
            product_data: { name: plan.name },
          },
          quantity: 1,
        }],
        metadata: {
          user_id: user.id,
          pack_id: planId,
          credits: String(plan.credits),
          type: 'one_time',
        },
        success_url: `${appUrl}/billing?status=success`,
        cancel_url: `${appUrl}/billing?status=canceled`,
      });

      return NextResponse.json({ url: session.url });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create checkout session';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}