import { AdminLayout } from '@/components/admin/AdminLayout';
import { createAdminClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

async function getStats() {
  const admin = createAdminClient();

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

  // Calculate MRR from active subscriptions
  const { data: subs } = await admin
    .from('user_subscriptions')
    .select('current_plan_id')
    .eq('subscription_status', 'active');

  const planPrices: Record<string, number> = {
    monthly_starter: 99,
    monthly_pro: 199,
    monthly_scale: 599,
    yearly_pro: 169, // monthly equivalent
    yearly_scale: 509, // monthly equivalent
  };

  const mrr = subs?.reduce((sum, s) => sum + (planPrices[s.current_plan_id] ?? 0), 0) ?? 0;

  return {
    totalLeads: totalLeads ?? 0,
    openLeads: openLeads ?? 0,
    totalUsers: totalUsers ?? 0,
    activeSubscriptions: activeSubscriptions ?? 0,
    mrr,
    recentUnlocks: recentUnlocks ?? [],
    scraperRuns: scraperRuns ?? [],
  };
}

export default async function AdminOverviewPage() {
  const stats = await getStats();

  const statCards = [
    { label: 'Total Leads', value: stats.totalLeads.toLocaleString(), icon: '📋', color: 'blue' },
    { label: 'Open Leads', value: stats.openLeads.toLocaleString(), icon: '🔓', color: 'green' },
    { label: 'Total Users', value: stats.totalUsers.toLocaleString(), icon: '👥', color: 'purple' },
    { label: 'Active Subscriptions', value: stats.activeSubscriptions.toLocaleString(), icon: '🔄', color: 'orange' },
    { label: 'MRR', value: `$${stats.mrr.toLocaleString()}`, icon: '💰', color: 'emerald' },
  ];

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Stats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {statCards.map((stat) => (
            <div key={stat.label} className="bg-white rounded-lg border border-gray-200 p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-500">{stat.label}</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">{stat.value}</p>
                </div>
                <div className="text-3xl">{stat.icon}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Recent Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Recent Unlocks */}
          <div className="bg-white rounded-lg border border-gray-200">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">Recent Lead Unlocks</h2>
            </div>
            <div className="divide-y divide-gray-200">
              {stats.recentUnlocks.length === 0 ? (
                <div className="px-6 py-8 text-center text-gray-500">No recent unlocks</div>
              ) : (
                stats.recentUnlocks.map((unlock) => (
                  <div key={unlock.id} className="px-6 py-4 hover:bg-gray-50">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium text-gray-900">
                          {unlock.surplus_leads?.county_name}, {unlock.surplus_leads?.state_code}
                        </p>
                        <p className="text-sm text-gray-500">
                          ${Number(unlock.surplus_leads?.surplus_amount ?? 0).toLocaleString()} • {new Date(unlock.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      <span className="px-2 py-1 text-xs font-medium bg-green-100 text-green-800 rounded-full">
                        Unlocked
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Scraper Status */}
          <div className="bg-white rounded-lg border border-gray-200">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">Recent Scraper Runs</h2>
            </div>
            <div className="divide-y divide-gray-200">
              {stats.scraperRuns.length === 0 ? (
                <div className="px-6 py-8 text-center text-gray-500">No scraper runs yet</div>
              ) : (
                stats.scraperRuns.map((run) => (
                  <div key={run.id} className="px-6 py-4 hover:bg-gray-50">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium text-gray-900">
                          {run.county_sources?.county_name}, {run.county_sources?.state_code}
                        </p>
                        <p className="text-sm text-gray-500">
                          {run.records_found} found • {run.records_new} new • {run.records_updated} updated
                        </p>
                      </div>
                      <div className="text-right">
                        <span className={`px-2 py-1 text-xs font-medium rounded-full ${
                          run.status === 'success' ? 'bg-green-100 text-green-800' :
                          run.status === 'failed' ? 'bg-red-100 text-red-800' :
                          run.status === 'running' ? 'bg-blue-100 text-blue-800' :
                          'bg-yellow-100 text-yellow-800'
                        }`}>
                          {run.status}
                        </span>
                        <p className="text-xs text-gray-500 mt-1">
                          {new Date(run.started_at).toLocaleString()}
                        </p>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Quick Actions</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <a href="/admin/leads" className="p-4 border border-gray-200 rounded-lg hover:border-blue-500 hover:bg-blue-50 transition-colors">
              <p className="font-medium text-gray-900">Browse All Leads</p>
              <p className="text-sm text-gray-500 mt-1">Filter, search, and verify leads</p>
            </a>
            <a href="/admin/users" className="p-4 border border-gray-200 rounded-lg hover:border-blue-500 hover:bg-blue-50 transition-colors">
              <p className="font-medium text-gray-900">Manage Users</p>
              <p className="text-sm text-gray-500 mt-1">View credits, subscriptions, grant credits</p>
            </a>
            <a href="/admin/scrapers" className="p-4 border border-gray-200 rounded-lg hover:border-blue-500 hover:bg-blue-50 transition-colors">
              <p className="font-medium text-gray-900">Configure Scrapers</p>
              <p className="text-sm text-gray-500 mt-1">Add sources, adjust schedules, view logs</p>
            </a>
            <a href="/admin/billing" className="p-4 border border-gray-200 rounded-lg hover:border-blue-500 hover:bg-blue-50 transition-colors">
              <p className="font-medium text-gray-900">Billing Overview</p>
              <p className="text-sm text-gray-500 mt-1">Revenue, churn, failed payments</p>
            </a>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}