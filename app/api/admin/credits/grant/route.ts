import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const admin = createAdminClient();

  // Verify admin role
  const { data: { user } } = await admin.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: subscription } = await admin
    .from('user_subscriptions')
    .select('role')
    .eq('user_id', user.id)
    .single();

  if (subscription?.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { target_user_id, credits, reason, idempotency_key } = body;

    if (!target_user_id || !credits || credits <= 0 || !reason) {
      return NextResponse.json({ error: 'Missing required fields: target_user_id, credits, reason' }, { status: 400 });
    }

    // Check idempotency
    if (idempotency_key) {
      const { data: existing } = await admin
        .from('admin_credit_grants')
        .select('id')
        .eq('admin_user_id', user.id)
        .eq('idempotency_key', idempotency_key)
        .single();

      if (existing) {
        return NextResponse.json({ error: 'Duplicate request', deduplicated: true }, { status: 409 });
      }
    }

    // Grant credits
    const { error: grantError } = await admin.rpc('add_user_credits', {
      p_user_id: target_user_id,
      p_credits: credits,
      p_stripe_customer_id: null,
    });

    if (grantError) {
      throw grantError;
    }

    // Log the grant
    const { error: logError } = await admin.from('admin_credit_grants').insert({
      admin_user_id: user.id,
      target_user_id,
      credits,
      reason,
      idempotency_key: idempotency_key ?? null,
    });

    if (logError) {
      console.error('Failed to log credit grant:', logError);
    }

    // Get new balance
    const { data: balanceData } = await admin
      .from('user_subscriptions')
      .select('credits_balance')
      .eq('user_id', target_user_id)
      .single();

    return NextResponse.json({
      success: true,
      credits_granted: credits,
      new_balance: balanceData?.credits_balance ?? 0,
    });
  } catch (error) {
    console.error('Credit grant error:', error);
    return NextResponse.json({ error: 'Failed to grant credits' }, { status: 500 });
  }
}