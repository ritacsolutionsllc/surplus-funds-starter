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

  const admin = createAdminClient();
  const { searchParams } = new URL(request.url);

  // Parse query parameters
  const state = searchParams.get('state');
  const county = searchParams.get('county');
  const minAmount = searchParams.get('minAmount') ? Number(searchParams.get('minAmount')) : null;
  const maxAmount = searchParams.get('maxAmount') ? Number(searchParams.get('maxAmount')) : null;
  const status = searchParams.get('status') ?? 'open';
  const saleDateFrom = searchParams.get('saleDateFrom');
  const saleDateTo = searchParams.get('saleDateTo');
  const page = Math.max(1, Number(searchParams.get('page') ?? 1));
  const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') ?? 25)));
  const sort = searchParams.get('sort') ?? '-surplus_amount';

  // Build query
  let query = admin
    .from('surplus_leads')
    .select(`
      id,
      state_code,
      county_name,
      case_number,
      parcel_id,
      sale_date,
      surplus_amount,
      claim_deadline,
      status,
      created_at
    `, { count: 'exact' })
    .eq('status', status);

  // State filter (must be in allowed_states)
  if (state) {
    if (!auth.agency.allowed_states.includes(state.toUpperCase())) {
      return NextResponse.json(
        { error: 'FORBIDDEN', message: `State ${state} not in your allowed states` },
        { status: 403 }
      );
    }
    query = query.eq('state_code', state.toUpperCase());
  } else if (auth.agency.allowed_states.length > 0) {
    // Filter to allowed states if specified
    query = query.in('state_code', auth.agency.allowed_states);
  }

  if (county) {
    query = query.ilike('county_name', `%${county}%`);
  }
  if (minAmount !== null) {
    query = query.gte('surplus_amount', minAmount);
  }
  if (maxAmount !== null) {
    query = query.lte('surplus_amount', maxAmount);
  }
  if (saleDateFrom) {
    query = query.gte('sale_date', saleDateFrom);
  }
  if (saleDateTo) {
    query = query.lte('sale_date', saleDateTo);
  }

  // Sorting
  const sortField = sort.startsWith('-') ? sort.slice(1) : sort;
  const sortOrder = sort.startsWith('-') ? false : true;
  const validSortFields = ['surplus_amount', 'sale_date', 'claim_deadline', 'created_at'];
  if (validSortFields.includes(sortField)) {
    query = query.order(sortField, { ascending: sortOrder });
  }

  // Pagination
  const from = (page - 1) * limit;
  const to = from + limit - 1;
  query = query.range(from, to);

  const { data: leads, error, count } = await query;

  if (error) {
    console.error('Leads query error:', error);
    return NextResponse.json(
      { error: 'QUERY_FAILED', message: 'Failed to fetch leads' },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      data: leads ?? [],
      pagination: {
        page,
        limit,
        total: count ?? 0,
        total_pages: Math.ceil((count ?? 0) / limit),
      },
    },
    {
      headers: createRateLimitHeaders(rateLimit.remainingRpm, rateLimit.remainingRpd, rateLimit.resetAt),
    }
  );
}