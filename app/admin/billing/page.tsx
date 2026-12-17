'use client';

import { AdminLayout } from '@/components/admin/AdminLayout';

interface BillingStats {
  mrr: number;
  arr: number;
  totalRevenue: number;
  activeSubscriptions: number;
  churnRate: number;
  arpu: number;
  revenueByMonth: Array<{ month: string; revenue: number; subscriptions: number }>;
  revenueByPlan: Array<{ plan: string; revenue: number; count: number }>;
  recentTransactions: Array<{
    id: string;
    user_email: string;
    type: 'subscription' | 'credit_pack';
    plan: string;
    amount: number;
    status: 'succeeded' | 'failed' | 'refunded';
    date: string;
  }>;
}

export default function AdminBillingPage() {
  const mockStats: BillingStats = {
    mrr: 12450,
    arr: 149400,
    totalRevenue: 89200,
    activeSubscriptions: 87,
    churnRate: 3.2,
    arpu: 143,
    revenueByMonth: [
      { month: 'Aug 2024', revenue: 8200, subscriptions: 52 },
      { month: 'Sep 2024', revenue: 9100, subscriptions: 61 },
      { month: 'Oct 2024', revenue: 10500, subscriptions: 72 },
      { month: 'Nov 2024', revenue: 11200, subscriptions: 78 },
      { month: 'Dec 2024', revenue: 12450, subscriptions: 87 },
    ],
    revenueByPlan: [
      { plan: 'Monthly Pro', revenue: 5800, count: 29 },
      { plan: 'Monthly Scale', revenue: 3600, count: 6 },
      { plan: 'Yearly Pro', revenue: 2100, count: 12 },
      { plan: 'Monthly Starter', revenue: 950, count: 10 },
      { plan: 'Credit Packs', revenue: 4200, count: 45 },
    ],
    recentTransactions: [
      { id: 'txn_1', user_email: 'john@example.com', type: 'subscription', plan: 'monthly_pro', amount: 199, status: 'succeeded', date: '2024-01-20T10:00:00Z' },
      { id: 'txn_2', user_email: 'jane@example.com', type: 'credit_pack', plan: 'pro', amount: 199, status: 'succeeded', date: '2024-01-20T09:30:00Z' },
      { id: 'txn_3', user_email: 'bob@example.com', type: 'subscription', plan: 'monthly_scale', amount: 599, status: 'succeeded', date: '2024-01-19T16:45:00Z' },
      { id: 'txn_4', user_email: 'alice@example.com', type: 'subscription', plan: 'monthly_pro', amount: 199, status: 'failed', date: '2024-01-19T14:20:00Z' },
      { id: 'txn_5', user_email: 'charlie@example.com', type: 'credit_pack', plan: 'scale', amount: 599, status: 'succeeded', date: '2024-01-19T11:10:00Z' },
    ],
  };

  const formatCurrency = (cents: number) => `$${(cents / 100).toLocaleString()}`;

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Billing Overview</h1>
            <p className="text-gray-500 mt-1">Revenue, subscriptions, and payment analytics</p>
          </div>
        </div>

        {/* Key Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <p className="text-sm font-medium text-gray-500">MRR</p>
            <p className="text-3xl font-bold text-gray-900 mt-1">${mockStats.mrr.toLocaleString()}</p>
          </div>
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <p className="text-sm font-medium text-gray-500">ARR</p>
            <p className="text-3xl font-bold text-gray-900 mt-1">${mockStats.arr.toLocaleString()}</p>
          </div>
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <p className="text-sm font-medium text-gray-500">Total Revenue</p>
            <p className="text-3xl font-bold text-gray-900 mt-1">${mockStats.totalRevenue.toLocaleString()}</p>
          </div>
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <p className="text-sm font-medium text-gray-500">Active Subscriptions</p>
            <p className="text-3xl font-bold text-gray-900 mt-1">{mockStats.activeSubscriptions}</p>
          </div>
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <p className="text-sm font-medium text-gray-500">Churn Rate</p>
            <p className="text-3xl font-bold text-gray-900 mt-1">{mockStats.churnRate}%</p>
          </div>
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <p className="text-sm font-medium text-gray-500">ARPU</p>
            <p className="text-3xl font-bold text-gray-900 mt-1">${mockStats.arpu}</p>
          </div>
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Revenue Trend */}
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Revenue Trend (Last 5 Months)</h2>
            <div className="h-64 flex items-end justify-around gap-2">
              {mockStats.revenueByMonth.map((month, i) => (
                <div key={month.month} className="flex-1 flex flex-col items-center">
                  <div
                    className="w-full bg-blue-600 rounded-t transition-all hover:bg-blue-700"
                    style={{ height: `${(month.revenue / 12450) * 100}%`, minHeight: '20px' }}
                    title={`${month.month}: $${month.revenue.toLocaleString()}`}
                  />
                  <span className="text-xs text-gray-500 mt-2 text-center">{month.month}</span>
                  <span className="text-xs font-medium text-gray-900">${month.revenue.toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Revenue by Plan */}
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Revenue by Plan</h2>
            <div className="space-y-4">
              {mockStats.revenueByPlan.map((plan) => (
                <div key={plan.plan} className="flex items-center gap-4">
                  <div className="w-32 text-sm font-medium text-gray-700">{plan.plan}</div>
                  <div className="flex-1 h-6 bg-gray-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-600 rounded-full transition-all"
                      style={{ width: `${(plan.revenue / 5800) * 100}%` }}
                    />
                  </div>
                  <div className="w-24 text-right text-sm font-medium text-gray-900">${plan.revenue.toLocaleString()}</div>
                  <div className="w-16 text-right text-sm text-gray-500">×{plan.count}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Recent Transactions */}
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">Recent Transactions</h2>
            <a href="#" className="text-sm text-blue-600 hover:text-blue-900">View All</a>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">User</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Plan</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Amount</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {mockStats.recentTransactions.map((txn) => (
                  <tr key={txn.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-gray-900">{new Date(txn.date).toLocaleString()}</td>
                    <td className="px-4 py-3 text-gray-900">{txn.user_email}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 text-xs font-medium rounded-full ${
                        txn.type === 'subscription' ? 'bg-blue-100 text-blue-800' : 'bg-green-100 text-green-800'
                      }`}>
                        {txn.type === 'subscription' ? 'Subscription' : 'Credit Pack'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-900">{txn.plan}</td>
                    <td className="px-4 py-3 font-medium text-gray-900">{formatCurrency(txn.amount * 100)}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 text-xs font-medium rounded-full ${
                        txn.status === 'succeeded' ? 'bg-green-100 text-green-800' :
                        txn.status === 'failed' ? 'bg-red-100 text-red-800' :
                        'bg-yellow-100 text-yellow-800'
                      }`}>
                        {txn.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Failed Payments Alert */}
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <div className="flex items-start gap-3">
            <div className="text-red-600">⚠</div>
            <div>
              <h3 className="font-medium text-red-900">Failed Payments Need Attention</h3>
              <p className="text-sm text-red-700 mt-1">
                3 subscriptions are past due. Review the failed payments above and consider
                reaching out to customers or retrying charges.
              </p>
              <button className="mt-2 text-sm text-red-600 hover:text-red-900 underline">
                View All Failed Payments →
              </button>
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}