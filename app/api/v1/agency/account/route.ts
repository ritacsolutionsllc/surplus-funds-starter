import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { authenticateApiKey, checkRateLimit, createRateLimitHeaders } from '@/lib/agency-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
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

  return NextResponse.json(
    {
      agency_id: auth.agency.id,
      name: auth.agency.name,
      plan: auth.agency.plan,
      credits_balance: auth.agency.credits_balance,
      allowed_states: auth.agency.allowed_states,
      rate_limit: {
        requests_per_minute: auth.apiKey.rate_limit_rpm,
        requests_per_day: auth.apiKey.rate_limit_rpd,
      },
      webhook_url: auth.agency.webhook_url,
      api_key_name: auth.apiKey.name,
    },
    { headers: createRateLimitHeaders(rateLimit.remainingRpm, rateLimit.remainingRpd, rateLimit.resetAt) }
  );
}