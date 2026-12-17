import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { createAdminClient } from '@/lib/supabase/server';
import { ALL_PLANS, SUBSCRIPTION_PLANS, isSubscriptionPlan, getPlan, type AnyPlanId, type SubscriptionPlanId } from '@/lib/billing/plans';

export const dynamic = 'force-dynamic';

function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('Missing STRIPE_SECRET_KEY');
  return new Stripe(key);
}

export async function POST(request: NextRequest) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return NextResponse.json({ error: 'Webhook secret not configured' }, { status: 500 });
  }

  const signature = request.headers.get('stripe-signature');
  if (!signature) {
    return NextResponse.json({ error: 'Missing stripe-signature header' }, { status: 400 });
  }

  const rawBody = await request.text();
  let event: Stripe.Event;

  try {
    const stripe = getStripe();
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid webhook signature';
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const admin = createAdminClient();

  // Deduplicate Stripe events fail-closed
  const { error: dedupError } = await admin.from('stripe_webhook_events').insert({
    event_id: event.id,
    event_type: event.type,
    status: 'processing',
    payload: event as unknown as Record<string, unknown>,
  });

  if (dedupError) {
    if (dedupError.code === '23505') {
      return NextResponse.json({ received: true, deduplicated: true });
    }
    return NextResponse.json({ error: dedupError.message }, { status: 500 });
  }

  try {
    const stripe = getStripe();

    // --- ONE-TIME CREDIT PACK ---
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session;
      const planId = (session.metadata?.pack_id ?? session.metadata?.plan_id) as AnyPlanId | undefined;
      const type = session.metadata?.type;

      // Consumer one-time credit pack
      if (type === 'one_time' && planId) {
        const credits = Number.parseInt(session.metadata?.credits ?? '0', 10);
        const userId = session.metadata?.user_id;
        const customerId = typeof session.customer === 'string' ? session.customer : session.customer?.id;

        if (credits > 0) {
          if (userId) {
            const { error } = await admin.rpc('add_user_credits', {
              p_user_id: userId,
              p_credits: credits,
              p_stripe_customer_id: customerId ?? null,
            });
            if (error) throw error;
          } else if (customerId) {
            const { error } = await admin.rpc('add_credits_by_customer', {
              p_stripe_customer_id: customerId,
              p_credits: credits,
            });
            if (error) throw error;
          }
        }
      }

      // Agency credit pack purchase
      if (session.metadata?.type === 'agency_credit_pack') {
        const agencyId = session.metadata?.agency_id;
        const packId = session.metadata?.pack_id;
        const credits = Number.parseInt(session.metadata?.credits ?? '0', 10);

        if (agencyId && credits > 0) {
          await admin.rpc('grant_agency_credits', {
            p_agency_id: agencyId,
            p_change: credits,
            p_reason: `Credit pack purchase: ${packId}`,
            p_reference_type: 'purchase',
            p_reference_id: session.id,
          });
        }
      }
    }

    // --- SUBSCRIPTION LIFECYCLE ---
    if (event.type === 'customer.subscription.created') {
      const sub = event.data.object as Stripe.Subscription;
      const userId = sub.metadata?.user_id;
      const planId = sub.metadata?.plan_id as SubscriptionPlanId | undefined;
      const plan = planId ? getPlan(planId) : null;
      const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer?.id;

      if (userId && plan && planId) {
        const planConfig = SUBSCRIPTION_PLANS[planId];
        await admin.from('user_subscriptions').upsert({
          user_id: userId,
          stripe_customer_id: customerId ?? null,
          stripe_subscription_id: sub.id,
          subscription_status: sub.status,
          current_plan_id: planId,
          current_period_start: new Date(sub.current_period_start * 1000).toISOString(),
          current_period_end: new Date(sub.current_period_end * 1000).toISOString(),
          cancel_at_period_end: sub.cancel_at_period_end,
          plan_credits_per_period: plan.credits,
          rollover_credits: planConfig?.rollover ?? false,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id' });

        // Grant first period credits
        if (plan.credits > 0) {
          await admin.rpc('grant_subscription_credits', {
            p_user_id: userId,
            p_plan_id: planId,
            p_stripe_subscription_id: sub.id,
            p_credits: plan.credits,
            p_rollover: planConfig?.rollover ?? false,
          });
        }
      }
    }

    if (event.type === 'customer.subscription.updated') {
      const sub = event.data.object as Stripe.Subscription;
      const userId = sub.metadata?.user_id;
      const planId = sub.metadata?.plan_id as SubscriptionPlanId | undefined;
      const plan = planId ? getPlan(planId) : null;

      if (userId) {
        const planConfig = planId ? SUBSCRIPTION_PLANS[planId] : null;
        await admin.from('user_subscriptions').update({
          subscription_status: sub.status,
          current_period_start: new Date(sub.current_period_start * 1000).toISOString(),
          current_period_end: new Date(sub.current_period_end * 1000).toISOString(),
          cancel_at_period_end: sub.cancel_at_period_end,
          current_plan_id: planId,
          plan_credits_per_period: plan?.credits ?? 0,
          rollover_credits: planConfig?.rollover ?? false,
          updated_at: new Date().toISOString(),
        }).eq('user_id', userId);

        // If status became active from trialing/past_due, grant credits for new period
        if (sub.status === 'active' && planId && plan && plan.credits > 0) {
          await admin.rpc('grant_subscription_credits', {
            p_user_id: userId,
            p_plan_id: planId,
            p_stripe_subscription_id: sub.id,
            p_credits: plan.credits,
            p_rollover: planConfig?.rollover ?? false,
          });
        }
      }
    }

    if (event.type === 'customer.subscription.deleted') {
      const sub = event.data.object as Stripe.Subscription;
      const userId = sub.metadata?.user_id;

      if (userId) {
        await admin.from('user_subscriptions').update({
          subscription_status: 'canceled',
          cancel_at_period_end: false,
          updated_at: new Date().toISOString(),
        }).eq('user_id', userId);

        await admin.rpc('cancel_subscription', {
          p_user_id: userId,
          p_stripe_subscription_id: sub.id,
          p_cancel_at_period_end: false,
        });
      }
    }

    // --- INVOICE PAID (recurring charges) ---
    if (event.type === 'invoice.paid') {
      const invoice = event.data.object as Stripe.Invoice;
      
      // Only handle subscription invoices (not one-time)
      if (invoice.subscription) {
        const sub = await stripe.subscriptions.retrieve(invoice.subscription as string);
        const userId = sub.metadata?.user_id;
        const planId = sub.metadata?.plan_id as SubscriptionPlanId | undefined;
        const plan = planId ? getPlan(planId) : null;
        const planConfig = planId ? SUBSCRIPTION_PLANS[planId] : null;

        if (userId && planId && plan && plan.credits > 0 && sub.status === 'active') {
          await admin.rpc('grant_subscription_credits', {
            p_user_id: userId,
            p_plan_id: planId,
            p_stripe_subscription_id: sub.id,
            p_credits: plan.credits,
            p_rollover: planConfig?.rollover ?? false,
          });
        }
      }
    }

    // --- PAYMENT FAILED ---
    if (event.type === 'invoice.payment_failed') {
      const invoice = event.data.object as Stripe.Invoice;
      if (invoice.subscription) {
        const sub = await stripe.subscriptions.retrieve(invoice.subscription as string);
        const userId = sub.metadata?.user_id;

        if (userId) {
          await admin.from('user_subscriptions').update({
            subscription_status: 'past_due',
            updated_at: new Date().toISOString(),
          }).eq('user_id', userId);
        }
      }
    }

    await admin
      .from('stripe_webhook_events')
      .update({ status: 'processed' })
      .eq('event_id', event.id);

    return NextResponse.json({ received: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Webhook processing failed';
    await admin
      .from('stripe_webhook_events')
      .update({ status: 'failed' })
      .eq('event_id', event.id);

    return NextResponse.json({ error: message }, { status: 500 });
  }
}