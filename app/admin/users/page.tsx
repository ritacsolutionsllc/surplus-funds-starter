'use client';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { useState } from 'react';

interface User {
  id: string;
  email: string;
  created_at: string;
  credits_balance: number;
  subscription_status: 'none' | 'active' | 'past_due' | 'canceled' | 'trialing';
  current_plan_id: string | null;
  stripe_customer_id: string | null;
}

interface UserDetail extends User {
  credit_ledger: Array<{
    id: string;
    change: number;
    balance_after: number;
    reason: string;
    created_at: string;
  }>;
  lead_unlocks: Array<{
    id: string;
    lead_id: string;
    credits_spent: number;
    created_at: string;
  }>;
}

export default function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    search?: string;
  }>;
}) {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState<UserDetail | null>(null);
  const [search, setSearch] = useState('');

  // Mock data for now
  const mockUsers: User[] = [
    {
      id: '1',
      email: 'john@example.com',
      created_at: '2024-01-15T10:00:00Z',
      credits_balance: 45,
      subscription_status: 'active',
      current_plan_id: 'monthly_pro',
      stripe_customer_id: 'cus_abc123',
    },
    {
      id: '2',
      email: 'jane@example.com',
      created_at: '2024-02-20T14:30:00Z',
      credits_balance: 12,
      subscription_status: 'active',
      current_plan_id: 'monthly_starter',
      stripe_customer_id: 'cus_def456',
    },
    {
      id: '3',
      email: 'bob@example.com',
      created_at: '2024-03-10T09:15:00Z',
      credits_balance: 0,
      subscription_status: 'none',
      current_plan_id: null,
      stripe_customer_id: null,
    },
  ];

  const mockUserDetail: Record<string, UserDetail> = {
    '1': {
      ...mockUsers[0],
      credit_ledger: [
        { id: '1', change: 50, balance_after: 50, reason: 'Subscription: monthly_pro', created_at: '2024-01-15T10:00:00Z' },
        { id: '2', change: -1, balance_after: 49, reason: 'Lead unlock', created_at: '2024-01-16T14:00:00Z' },
        { id: '3', change: -1, balance_after: 48, reason: 'Lead unlock', created_at: '2024-01-20T10:00:00Z' },
        { id: '4', change: -1, balance_after: 47, reason: 'Lead unlock', created_at: '2024-01-25T16:00:00Z' },
        { id: '5', change: -1, balance_after: 46, reason: 'Lead unlock', created_at: '2024-02-01T11:00:00Z' },
        { id: '6', change: -1, balance_after: 45, reason: 'Lead unlock', created_at: '2024-02-10T09:00:00Z' },
      ],
      lead_unlocks: [
        { id: '1', lead_id: 'lead-1', credits_spent: 1, created_at: '2024-01-16T14:00:00Z' },
        { id: '2', lead_id: 'lead-2', credits_spent: 1, created_at: '2024-01-20T10:00:00Z' },
      ],
    },
  };

  const filteredUsers = users.filter(u => 
    u.email.toLowerCase().includes(search.toLowerCase())
  );

  const getStatusBadge = (status: User['subscription_status']) => {
    const styles: Record<string, string> = {
      active: 'bg-green-100 text-green-800',
      past_due: 'bg-yellow-100 text-yellow-800',
      canceled: 'bg-red-100 text-red-800',
      trialing: 'bg-blue-100 text-blue-800',
      none: 'bg-gray-100 text-gray-800',
    };
    return <span className={`px-2 py-1 text-xs font-medium rounded-full ${styles[status]}`}>{status}</span>;
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Users</h1>
            <p className="text-gray-500 mt-1">Manage users, credits, and subscriptions</p>
          </div>
        </div>

        {/* Search */}
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="max-w-md">
            <label htmlFor="search" className="block text-sm font-medium text-gray-700 mb-1">
              Search Users
            </label>
            <input
              type="text"
              id="search"
              placeholder="Search by email..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Users Table */}
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">User</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Credits</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Subscription</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Plan</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Stripe Customer</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Joined</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-gray-500">No users found</td>
                  </tr>
                ) : (
                  filteredUsers.map((user) => (
                    <tr key={user.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => setSelectedUser(mockUserDetail[user.id] ?? null)}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-gray-900">{user.email}</p>
                        <p className="text-sm text-gray-500">{user.id.slice(0, 8)}...</p>
                      </td>
                      <td className="px-4 py-3 font-medium text-gray-900">{user.credits_balance}</td>
                      <td className="px-4 py-3">{getStatusBadge(user.subscription_status)}</td>
                      <td className="px-4 py-3 text-gray-900">{user.current_plan_id ?? '—'}</td>
                      <td className="px-4 py-3 text-sm text-gray-500">{user.stripe_customer_id ?? '—'}</td>
                      <td className="px-4 py-3 text-gray-900">{new Date(user.created_at).toLocaleDateString()}</td>
                      <td className="px-4 py-3 text-right">
                        <button className="text-sm text-blue-600 hover:text-blue-900">View Details</button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* User Detail Modal */}
        {selectedUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setSelectedUser(null)}>
            <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full max-h-[80vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
              <div className="p-6 border-b border-gray-200 flex items-center justify-between">
                <h2 className="text-xl font-semibold text-gray-900">User Details</h2>
                <button onClick={() => setSelectedUser(null)} className="text-gray-400 hover:text-gray-600 text-2xl">×</button>
              </div>
              <div className="p-6 space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm text-gray-500">Email</p>
                    <p className="font-medium">{selectedUser.email}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">User ID</p>
                    <p className="font-mono text-sm">{selectedUser.id}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">Credits Balance</p>
                    <p className="text-2xl font-bold text-gray-900">{selectedUser.credits_balance}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">Subscription</p>
                    <p className="font-medium">{getStatusBadge(selectedUser.subscription_status)}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-sm text-gray-500">Current Plan</p>
                    <p className="font-medium">{selectedUser.current_plan_id ?? 'None'}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-sm text-gray-500">Stripe Customer</p>
                    <p className="font-mono text-sm">{selectedUser.stripe_customer_id ?? 'Not linked'}</p>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-medium text-gray-900 mb-3">Credit Ledger</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-gray-500 border-b border-gray-200">
                          <th className="pb-2">Date</th>
                          <th className="pb-2">Change</th>
                          <th className="pb-2">Balance After</th>
                          <th className="pb-2">Reason</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {selectedUser.credit_ledger.map((entry) => (
                          <tr key={entry.id}>
                            <td className="py-2 text-gray-900">{new Date(entry.created_at).toLocaleString()}</td>
                            <td className="py-2 font-medium">{entry.change > 0 ? '+' : ''}{entry.change}</td>
                            <td className="py-2 text-gray-900">{entry.balance_after}</td>
                            <td className="py-2 text-gray-600">{entry.reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-medium text-gray-900 mb-3">Lead Unlocks</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-gray-500 border-b border-gray-200">
                          <th className="pb-2">Date</th>
                          <th className="pb-2">Lead ID</th>
                          <th className="pb-2">Credits Spent</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {selectedUser.lead_unlocks.map((unlock) => (
                          <tr key={unlock.id}>
                            <td className="py-2 text-gray-900">{new Date(unlock.created_at).toLocaleString()}</td>
                            <td className="py-2 font-mono text-sm">{unlock.lead_id}</td>
                            <td className="py-2 text-gray-900">{unlock.credits_spent}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}