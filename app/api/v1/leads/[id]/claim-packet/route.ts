import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { authenticateApiKey, checkRateLimit, createRateLimitHeaders } from '@/lib/agency-auth';
import { generateClaimPacketPdf } from '@/lib/claim-packet';

export const dynamic = 'force-dynamic';

export async function GET(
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

  // Check if agency has unlocked this lead
  const { data: unlock } = await admin
    .from('lead_unlocks')
    .select('id')
    .eq('lead_id', leadId)
    .eq('agency_id', auth.agency.id)
    .single();

  if (!unlock) {
    return NextResponse.json(
      { error: 'FORBIDDEN', message: 'Lead not unlocked by this agency' },
      { status: 403 }
    );
  }

  // Get lead and details
  const { data: lead } = await admin
    .from('surplus_leads')
    .select('*')
    .eq('id', leadId)
    .single();

  const { data: details } = await admin
    .from('surplus_lead_details')
    .select('*')
    .eq('lead_id', leadId)
    .single();

  if (!lead || !details) {
    return NextResponse.json(
      { error: 'NOT_FOUND', message: 'Lead or details not found' },
      { status: 404 }
    );
  }

  // Get fee percent from query (default to state max or 10%)
  const feePercentParam = request.nextUrl.searchParams.get('feePercent');
  const feePercent = feePercentParam ? Number(feePercentParam) : null;

  // Validate fee cap
  const { data: rule } = await admin
    .from('state_surplus_rules')
    .select('max_fee_percent')
    .eq('state_code', lead.state_code)
    .single();

  const maxFeePercent = rule?.max_fee_percent ?? 10;
  const effectiveFeePercent = feePercent ?? maxFeePercent;

  if (effectiveFeePercent > maxFeePercent) {
    return NextResponse.json(
      { 
        error: 'FEE_CAP_EXCEEDED', 
        message: `Proposed fee ${effectiveFeePercent}% exceeds state statutory cap of ${maxFeePercent}%`,
        details: { max_allowed: maxFeePercent, requested: effectiveFeePercent }
      },
      { status: 400 }
    );
  }

  try {
    // Generate claim packet PDF
    const pdfBytes = await generateClaimPacketPdf({
      leadId: lead.id,
      stateCode: lead.state_code,
      countyName: lead.county_name,
      caseNumber: lead.case_number,
      parcelId: lead.parcel_id,
      saleDate: lead.sale_date,
      surplusAmount: lead.surplus_amount,
      claimDeadline: lead.claim_deadline,
      ownerName: details.owner_name,
      coOwnerName: details.co_owner_name,
      mailingAddress: details.mailing_address,
      propertyAddress: details.property_address,
      proposedFeePercent: effectiveFeePercent,
      rule: rule ? { state_code: lead.state_code, state_name: '', max_finder_fee_percent: rule.max_fee_percent, waiting_period_days: null, statutory_citation: null } : null,
    });

    const fileName = `claim-packet-${lead.case_number.replace(/[^a-zA-Z0-9]/g, '-')}.pdf`;

    return new NextResponse(Buffer.from(pdfBytes), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'X-RateLimit-Remaining-Minute': String(rateLimit.remainingRpm),
        'X-RateLimit-Remaining-Day': String(rateLimit.remainingRpd),
      },
    });
  } catch (error) {
    console.error('Claim packet generation error:', error);
    return NextResponse.json(
      { error: 'GENERATION_FAILED', message: 'Failed to generate claim packet' },
      { status: 500 }
    );
  }
}