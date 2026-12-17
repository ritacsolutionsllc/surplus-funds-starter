import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { createAdminClient } from '@/lib/supabase/server';
import { authenticateApiKey, checkRateLimit, createRateLimitHeaders } from '@/lib/agency-auth';

export const dynamic = 'force-dynamic';

const AGENCY_CREDIT_PACKS = {
  partner_100: { id: 'partner_100', name: 'Partner Pack (100 Credits)', credits: 100, amountCents: 250000 },
  partner_500: { id: 'partner_500', name: 'Partner Pack (500 Credits)', credits: 500, amountCents: 1000000 },
  partner_1000: { id: 'partner_1000', name: 'Partner Pack (1,000 Credits)', credits: 1000, amountCents: 1800000 },
  partner_5000: { id: 'partner_5000', name: 'Partner Pack (5,000 Credits)', credits: 5000, amountCents: 7500000 },
} as const;

type AgencyPackId = keyof typeof AGENCY_CREDIT_PACKS;

function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('Missing STRIPE_SECRET_KEY');
  return new Stripe(key);
}

export async function POST(request: NextRequest) {
  const auth = await authenticateApiKey(request);
  if (!auth) {
    return NextResponse.json(
      { error: 'INVALID_API_KEY', message: 'Invalid or missing API key' },
      { status: 401 }
    );
  }

  // Rate limit check
  const rateLimit = await checkRateLimit(
    auth.apiKey.id,
    auth.apiKey.rate_limit_rpm,
    auth.apiKey.rate_limit_rpd
  );

  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: 'RATE_LIMITED', message: 'Rate limit exceeded' },
      { 
        status: 429,
        headers: createRateLimitHeaders(rateLimit.remainingRpm, rateLimit.remainingRpd, rateLimit.resetAt),
      }
    );
  }

  try {
    const body = await request.json();
    const { pack_id, success_url, cancel_url } = body;

    if (!pack_id || !AGENCY_CREDIT_PACKS[pack_id as AgencyPackId]) {
      return NextResponse.json(
        { error: 'INVALID_PACK', message: 'Invalid credit pack ID' },
        { status: 400 }
      );
    }

    const pack = AGENCY_CREDIT_PACKS[pack_id as AgencyPackId];
    const stripe = getStripe();

    // Get or create Stripe customer for agency
    const admin = createAdminClient();
    const { data: agency } = await admin
      .from('agencies')
      .select('stripe_customer_id')
      .eq('id', auth.agency.id)
      .single();

    let customerId = agency?.stripe_customer_id;

    if (!customerId) {
      const customer = await stripe.customers.create({
        email: `agency-${auth.agency.id}@surplusfunds.local`, // placeholder, will be updated via webhook
        metadata: { agency_id: auth.agency.id },
      });
      customerId = customer.id;

      await admin.from('agencies').update({ stripe_customer_id: customerId }).eq('id', auth.agency.id);
    }

    // Create Checkout Session
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'payment',
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: pack.name,
              description: `${pack.credits} lead unlock credits for ${auth.agency.name}`,
            },
            unit_amount: pack.amountCents,
          },
          quantity: 1,
        },
      ],
      success_url: success_url ?? `${process.env.NEXT_PUBLIC_APP_URL}/billing?success=true`,
      cancel_url: cancel_url ?? `${process.env.NEXT_PUBLIC_APP_URL}/billing?canceled=true`,
      metadata: {
        agency_id: auth.agency.id,
        pack_id: pack.id,
        credits: String(pack.credits),
        type: 'agency_credit_pack',
      },
    });

    return NextResponse.json(
      { checkout_url: session.url },
      { headers: createRateLimitHeaders(rateLimit.remainingRpm, rateLimit.remainingRpd, rateLimit.resetAt) }
    );
  } catch (error) {
    console.error('Agency credit purchase error:', error);
    return NextResponse.json(
      { error: 'PURCHASE_FAILED', message: 'Failed to create checkout session' },
      { status: 500 }
    );
  }
}