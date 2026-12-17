import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { authenticateApiKey, checkRateLimit, createRateLimitHeaders, queueWebhookEvent } from '@/lib/agency-auth';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

  const admin = createAdminClient();
  const { id: leadId } = await params;

  // Check idempotency key
  const idempotencyKey = request.headers.get('idempotency-key');
  if (!idempotencyKey) {
    return NextResponse.json(
      { error: 'MISSING_IDEMPOTENCY_KEY', message: 'Idempotency-Key header required' },
      { status: 400 }
    );
  }

  // Check for duplicate request
  const { data: existingUnlock } = await admin
    .from('lead_unlocks')
    .select('id, agency_id, created_at')
    .eq('lead_id', leadId)
    .eq('agency_id', auth.agency.id)
    .single();

  if (existingUnlock) {
    // Return existing unlock details (no credit charged)
    const { data: details } = await admin
      .from('surplus_lead_details')
      .select('*')
      .eq('lead_id', leadId)
      .single();

    return NextResponse.json(
      {
        unlocked: true,
        already_unlocked: true,
        credits_spent: 0,
        remaining_credits: auth.agency.credits_balance,
        details,
        claim_packet_url: `${process.env.NEXT_PUBLIC_APP_URL}/api/v1/leads/${leadId}/claim-packet`,
      },
      { headers: createRateLimitHeaders(rateLimit.remainingRpm, rateLimit.remainingRpd, rateLimit.resetAt) }
    );
  }

  // Check agency has credits
  if (auth.agency.credits_balance < 1) {
    return NextResponse.json(
      { error: 'INSUFFICIENT_CREDITS', message: 'Agency has insufficient credits', details: { remaining_credits: auth.agency.credits_balance, credits_required: 1 } },
      { 
        status: 402,
        headers: createRateLimitHeaders(rateLimit.remainingRpm, rateLimit.remainingRpd, rateLimit.resetAt),
      }
    );
  }

  // Check lead exists and is in allowed state
  const { data: lead, error: leadError } = await admin
    .from('surplus_leads')
    .select('id, state_code, county_name, status, case_number')
    .eq('id', leadId)
    .single();

  if (leadError || !lead) {
    return NextResponse.json(
      { error: 'LEAD_NOT_FOUND', message: 'Lead not found' },
      { status: 404 }
    );
  }

  if (auth.agency.allowed_states.length > 0 && !auth.agency.allowed_states.includes(lead.state_code)) {
    return NextResponse.json(
      { error: 'FORBIDDEN', message: `Lead state ${lead.state_code} not in your allowed states` },
      { status: 403 }
    );
  }

  if (lead.status !== 'open') {
    return NextResponse.json(
      { error: 'LEAD_NOT_AVAILABLE', message: `Lead status is ${lead.status}` },
      { status: 409 }
    );
  }

  // Get lead details (PII)
  const { data: details, error: detailsError } = await admin
    .from('surplus_lead_details')
    .select('*')
    .eq('lead_id', leadId)
    .single();

  if (detailsError || !details) {
    return NextResponse.json(
      { error: 'DETAILS_NOT_FOUND', message: 'Lead details not available' },
      { status: 404 }
    );
  }

  // Deduct credit from agency
  const { data: grantResult, error: grantError } = await admin.rpc('grant_agency_credits', {
    p_agency_id: auth.agency.id,
    p_change: -1,
    p_reason: `Lead unlock: ${lead.case_number} (${lead.county_name}, ${lead.state_code})`,
    p_reference_type: 'unlock',
    p_reference_id: leadId,
  });

  if (grantError || !grantResult?.[0]?.success) {
    return NextResponse.json(
      { error: 'CREDIT_DEDUCTION_FAILED', message: grantResult?.[0]?.error ?? 'Failed to deduct credit' },
      { status: 500 }
    );
  }

  const newBalance = grantResult[0].new_balance;

  // Record unlock
  await admin.from('lead_unlocks').insert({
    lead_id: leadId,
    agency_id: auth.agency.id,
    api_key_id: auth.apiKey.id,
    credits_spent: 1,
    idempotency_key: idempotencyKey,
  });

  // Queue webhook event
  await queueWebhookEvent(auth.agency.id, 'lead.unlocked', {
    lead_id: leadId,
    credits_spent: 1,
    remaining_credits: newBalance,
    details: {
      owner_name: details.owner_name,
      property_address: details.property_address,
    },
  });

  return NextResponse.json(
    {
      unlocked: true,
      already_unlocked: false,
      credits_spent: 1,
      remaining_credits: newBalance,
      details,
      claim_packet_url: `${process.env.NEXT_PUBLIC_APP_URL}/api/v1/leads/${leadId}/claim-packet`,
    },
    { headers: createRateLimitHeaders(rateLimit.remainingRpm, rateLimit.remainingRpd, rateLimit.resetAt) }
  );
}