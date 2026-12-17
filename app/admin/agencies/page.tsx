'use client';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { useState } from 'react';

interface Agency {
  id: string;
  name: string;
  slug: string;
  plan: 'referral' | 'partner' | 'enterprise';
  owner_email: string;
  allowed_states: string[];
  credits_balance: number;
  webhook_url: string | null;
  status: 'active' | 'suspended' | 'pending';
  created_at: string;
}

interface ApiKey {
  id: string;
  name: string;
  key_prefix: string;
  rate_limit_rpm: number;
  rate_limit_rpd: number;
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export default function AdminAgenciesPage() {
  const [agencies, setAgencies] = useState<Agency[]>([
    {
      id: '1',
      name: 'Smith & Associates Law Firm',
      slug: 'smith-associates',
      plan: 'partner',
      owner_email: 'john@smithlaw.com',
      allowed_states: ['FL', 'GA', 'AL'],
      credits_balance: 147,
      webhook_url: 'https://smithlaw.com/webhooks/surplus',
      status: 'active',
      created_at: '2024-01-15T10:00:00Z',
    },
    {
      id: '2',
      name: 'Asset Recovery Partners',
      slug: 'asset-recovery-partners',
      plan: 'enterprise',
      owner_email: 'ops@assetrecovery.com',
      allowed_states: ['FL', 'CA', 'TX', 'NY', 'IL'],
      credits_balance: 2341,
      webhook_url: 'https://assetrecovery.com/api/webhooks',
      status: 'active',
      created_at: '2023-11-20T14:30:00Z',
    },
    {
      id: '3',
      name: 'QuickClaim Solutions',
      slug: 'quickclaim',
      plan: 'referral',
      owner_email: 'admin@quickclaim.io',
      allowed_states: ['FL'],
      credits_balance: 12,
      webhook_url: null,
      status: 'pending',
      created_at: '2024-02-10T09:00:00Z',
    },
  ]);

  const [selectedAgency, setSelectedAgency] = useState<Agency | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);

  const mockApiKeys: Record<string, ApiKey[]> = {
    '1': [
      { id: '1', name: 'Production Key', key_prefix: 'sk_live_abc123', rate_limit_rpm: 60, rate_limit_rpd: 1000, last_used_at: '2024-01-20T10:30:00Z', revoked_at: null, created_at: '2024-01-15T10:05:00Z' },
      { id: '2', name: 'Development Key', key_prefix: 'sk_test_def456', rate_limit_rpm: 30, rate_limit_rpd: 100, last_used_at: '2024-01-19T15:00:00Z', revoked_at: null, created_at: '2024-01-15T10:06:00Z' },
    ],
    '2': [
      { id: '3', name: 'Main Key', key_prefix: 'sk_live_ghi789', rate_limit_rpm: 120, rate_limit_rpd: 5000, last_used_at: '2024-01-20T11:00:00Z', revoked_at: null, created_at: '2023-11-20T14:35:00Z' },
    ],
  };

  const getPlanBadge = (plan: Agency['plan']) => {
    const styles = {
      referral: 'bg-gray-100 text-gray-800',
      partner: 'bg-blue-100 text-blue-800',
      enterprise: 'bg-purple-100 text-purple-800',
    };
    return <span className={`px-2 py-1 text-xs font-medium rounded-full ${styles[plan]}`}>{plan}</span>;
  };

  const getStatusBadge = (status: Agency['status']) => {
    const styles = {
      active: 'bg-green-100 text-green-800',
      suspended: 'bg-red-100 text-red-800',
      pending: 'bg-yellow-100 text-yellow-800',
    };
    return <span className={`px-2 py-1 text-xs font-medium rounded-full ${styles[status]}`}>{status}</span>;
  };

  const handleViewAgency = (agency: Agency) => {
    setSelectedAgency(agency);
    setApiKeys(mockApiKeys[agency.id] ?? []);
    setShowModal(true);
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Agencies</h1>
            <p className="text-gray-500 mt-1">Manage white-label agency partners</p>
          </div>
          <button className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
            Add Agency
          </button>
        </div>

        {/* Agencies Table */}
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Agency</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Plan</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Owner</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Allowed States</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Credits</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Webhook</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {agencies.map((agency) => (
                  <tr key={agency.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => handleViewAgency(agency)}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-900">{agency.name}</p>
                      <p className="text-sm text-gray-500">{agency.slug}</p>
                    </td>
                    <td className="px-4 py-3">{getPlanBadge(agency.plan)}</td>
                    <td className="px-4 py-3 text-gray-900">{agency.owner_email}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {agency.allowed_states.map((state) => (
                          <span key={state} className="px-2 py-0.5 text-xs bg-gray-100 text-gray-700 rounded">{state}</span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-medium text-gray-900">{agency.credits_balance.toLocaleString()}</td>
                    <td className="px-4 py-3 text-sm text-gray-500 max-w-xs truncate">
                      {agency.webhook_url ?? 'Not configured'}
                    </td>
                    <td className="px-4 py-3">{getStatusBadge(agency.status)}</td>
                    <td className="px-4 py-3 text-right">
                      <button className="text-sm text-blue-600 hover:text-blue-900">View</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Agency Detail Modal */}
        {showModal && selectedAgency && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => { setShowModal(false); setSelectedAgency(null); }}>
            <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
              <div className="p-6 border-b border-gray-200 flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">{selectedAgency.name}</h2>
                  <p className="text-sm text-gray-500">{selectedAgency.slug} • {getPlanBadge(selectedAgency.plan)}</p>
                </div>
                <button onClick={() => { setShowModal(false); setSelectedAgency(null); }} className="text-gray-400 hover:text-gray-600 text-2xl">×</button>
              </div>
              <div className="p-6 space-y-6">
                {/* Overview */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-sm text-gray-500">Plan</p>
                    <p className="font-medium text-gray-900">{selectedAgency.plan}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-sm text-gray-500">Credits Balance</p>
                    <p className="text-2xl font-bold text-gray-900">{selectedAgency.credits_balance.toLocaleString()}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-sm text-gray-500">Allowed States</p>
                    <p className="font-medium text-gray-900">{selectedAgency.allowed_states.length}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <p className="text-sm text-gray-500">Webhook</p>
                    <p className="font-medium text-gray-900">{selectedAgency.webhook_url ? 'Configured' : 'Not set'}</p>
                  </div>
                </div>

                {/* API Keys */}
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-medium text-gray-900">API Keys</h3>
                    <button className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700">Create Key</button>
                  </div>
                  {apiKeys.length === 0 ? (
                    <p className="text-gray-500 text-center py-8">No API keys created yet</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead>
                          <tr className="text-left text-gray-500 border-b border-gray-200">
                            <th className="pb-2">Name</th>
                            <th className="pb-2">Prefix</th>
                            <th className="pb-2">Rate Limits</th>
                            <th className="pb-2">Last Used</th>
                            <th className="pb-2">Status</th>
                            <th className="pb-2">Created</th>
                            <th className="pb-2">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {apiKeys.map((key) => (
                            <tr key={key.id}>
                              <td className="py-3 font-medium text-gray-900">{key.name}</td>
                              <td className="py-3 font-mono text-sm text-gray-600">{key.key_prefix}••••</td>
                              <td className="py-3 text-sm text-gray-900">{key.rate_limit_rpm}/min • {key.rate_limit_rpd}/day</td>
                              <td className="py-3 text-sm text-gray-500">{key.last_used_at ? new Date(key.last_used_at).toLocaleString() : 'Never'}</td>
                              <td className="py-3">
                                <span className={`px-2 py-1 text-xs font-medium rounded-full ${key.revoked_at ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}`}>
                                  {key.revoked_at ? 'Revoked' : 'Active'}
                                </span>
                              </td>
                              <td className="py-3 text-sm text-gray-500">{new Date(key.created_at).toLocaleDateString()}</td>
                              <td className="py-3">
                                <div className="flex items-center justify-end gap-2">
                                  <button className="text-sm text-blue-600 hover:text-blue-900">Reveal</button>
                                  {key.revoked_at ? (
                                    <button className="text-sm text-green-600 hover:text-green-900">Restore</button>
                                  ) : (
                                    <button className="text-sm text-red-600 hover:text-red-900">Revoke</button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Credit Ledger */}
                <div>
                  <h3 className="text-lg font-medium text-gray-900 mb-3">Credit Ledger</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-gray-500 border-b border-gray-200">
                          <th className="pb-2">Date</th>
                          <th className="pb-2">Change</th>
                          <th className="pb-2">Balance</th>
                          <th className="pb-2">Reason</th>
                          <th className="pb-2">Type</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        <tr>
                          <td className="py-2 text-gray-900">2024-01-20 10:00</td>
                          <td className="py-2 font-medium text-green-600">+500</td>
                          <td className="py-2 text-gray-900">500</td>
                          <td className="py-2 text-gray-600">Initial grant (Enterprise plan)</td>
                          <td className="py-2"><span className="px-2 py-0.5 text-xs bg-blue-100 text-blue-800 rounded">grant</span></td>
                        </tr>
                        <tr>
                          <td className="py-2 text-gray-900">2024-01-20 10:30</td>
                          <td className="py-2 font-medium text-red-600">-1</td>
                          <td className="py-2 text-gray-900">499</td>
                          <td className="py-2 text-gray-600">Lead unlock: 2024-CA-012345</td>
                          <td className="py-2"><span className="px-2 py-0.5 text-xs bg-green-100 text-green-800 rounded">unlock</span></td>
                        </tr>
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