import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const admin = createAdminClient();

  try {
    const [
      { count: totalLeads },
      { count: openLeads },
      { count: totalUsers },
      { count: activeSubscriptions },
      { data: recentUnlocks },
      { data: scraperRuns },
    ] = await Promise.all([
      admin.from('surplus_leads').select('*', { count: 'exact', head: true }),
      admin.from('surplus_leads').select('*', { count: 'exact', head: true }).eq('status', 'open'),
      admin.from('user_subscriptions').select('*', { count: 'exact', head: true }),
      admin.from('user_subscriptions').select('*', { count: 'exact', head: true }).eq('subscription_status', 'active'),
      admin.from('lead_unlocks')
        .select('*, surplus_leads(county_name, state_code, surplus_amount)')
        .order('created_at', { ascending: false })
        .limit(5),
      admin.from('scraper_runs')
        .select('*, county_sources(county_name, state_code)')
        .order('started_at', { ascending: false })
        .limit(10),
    ]);

    const { data: subs } = await admin
      .from('user_subscriptions')
      .select('current_plan_id')
      .eq('subscription_status', 'active');

    const planPrices: Record<string, number> = {
      monthly_starter: 99,
      monthly_pro: 199,
      monthly_scale: 599,
      yearly_pro: 169,
      yearly_scale: 509,
    };

    const mrr = subs?.reduce((sum, s) => sum + (planPrices[s.current_plan_id] ?? 0), 0) ?? 0;

    return NextResponse.json({
      totalLeads: totalLeads ?? 0,
      openLeads: openLeads ?? 0,
      totalUsers: totalUsers ?? 0,
      activeSubscriptions: activeSubscriptions ?? 0,
      mrr,
      recentUnlocks: recentUnlocks ?? [],
      scraperRuns: scraperRuns ?? [],
    });
  } catch (error) {
    console.error('Admin stats error:', error);
    return NextResponse.json({ error: 'Failed to fetch stats' }, { status: 500 });
  }
}