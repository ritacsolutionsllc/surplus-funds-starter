'use client';

import { useState, useMemo } from 'react';
import { AdminLayout } from '@/components/admin/AdminLayout';

interface Lead {
  id: string;
  state_code: string;
  county_name: string;
  case_number: string;
  parcel_id: string;
  sale_date: string;
  surplus_amount: number;
  claim_deadline: string;
  status: 'open' | 'claimed' | 'expired';
  verified_at: string | null;
  created_at: string;
}

interface LeadsData {
  leads: Lead[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export default function AdminLeadsPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    limit?: string;
    state?: string;
    status?: string;
    search?: string;
  }>;
}) {
  const [data, setData] = useState<LeadsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    page: 1,
    limit: 25,
    state: '',
    status: '',
    search: '',
  });

  // Initialize filters from searchParams
  // In a real app, you'd fetch server-side. For now, client-side with mock data.

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Leads</h1>
            <p className="text-gray-500 mt-1">Manage and verify surplus fund leads</p>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="lg:col-span-2">
              <label htmlFor="search" className="block text-sm font-medium text-gray-700 mb-1">
                Search
              </label>
              <input
                type="text"
                id="search"
                placeholder="Case number, parcel ID, county..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                value={filters.search}
                onChange={(e) => setFilters({ ...filters, search: e.target.value, page: 1 })}
              />
            </div>
            <div>
              <label htmlFor="state" className="block text-sm font-medium text-gray-700 mb-1">
                State
              </label>
              <select
                id="state"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                value={filters.state}
                onChange={(e) => setFilters({ ...filters, state: e.target.value, page: 1 })}
              >
                <option value="">All States</option>
                <option value="FL">Florida</option>
                <option value="CA">California</option>
                <option value="TX">Texas</option>
                <option value="GA">Georgia</option>
                <option value="NC">North Carolina</option>
              </select>
            </div>
            <div>
              <label htmlFor="status" className="block text-sm font-medium text-gray-700 mb-1">
                Status
              </label>
              <select
                id="status"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                value={filters.status}
                onChange={(e) => setFilters({ ...filters, status: e.target.value, page: 1 })}
              >
                <option value="">All Status</option>
                <option value="open">Open</option>
                <option value="claimed">Claimed</option>
                <option value="expired">Expired</option>
              </select>
            </div>
            <div>
              <label htmlFor="limit" className="block text-sm font-medium text-gray-700 mb-1">
                Per Page
              </label>
              <select
                id="limit"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                value={filters.limit}
                onChange={(e) => setFilters({ ...filters, limit: Number(e.target.value), page: 1 })}
              >
                <option value="25">25</option>
                <option value="50">50</option>
                <option value="100">100</option>
              </select>
            </div>
          </div>
        </div>

        {/* Leads Table */}
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-gray-500">Loading leads...</div>
          ) : data ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">County / State</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Case / Parcel</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Sale Date</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Surplus</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Deadline</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Verified</th>
                      <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {data.leads.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-gray-500">
                          No leads found matching your criteria
                        </td>
                      </tr>
                    ) : (
                      data.leads.map((lead) => (
                        <tr key={lead.id} className="hover:bg-gray-50">
                          <td className="px-4 py-3">
                            <p className="font-medium text-gray-900">{lead.county_name}</p>
                            <p className="text-sm text-gray-500">{lead.state_code}</p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-gray-900">{lead.case_number}</p>
                            <p className="text-sm text-gray-500">{lead.parcel_id}</p>
                          </td>
                          <td className="px-4 py-3 text-gray-900">
                            {new Date(lead.sale_date).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-3 font-medium text-gray-900">
                            ${lead.surplus_amount.toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-gray-900">
                            {new Date(lead.claim_deadline).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex px-2 py-1 text-xs font-medium rounded-full ${
                              lead.status === 'open' ? 'bg-green-100 text-green-800' :
                              lead.status === 'claimed' ? 'bg-blue-100 text-blue-800' :
                              'bg-red-100 text-red-800'
                            }`}>
                              {lead.status}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            {lead.verified_at ? (
                              <span className="text-sm text-green-700">✓ {new Date(lead.verified_at).toLocaleDateString()}</span>
                            ) : (
                              <span className="text-sm text-gray-400">Not verified</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button className="text-sm text-blue-600 hover:text-blue-900">View</button>
                              {lead.status === 'open' && !lead.verified_at && (
                                <button className="text-sm text-green-600 hover:text-green-900">Verify</button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {data.totalPages > 1 && (
                <div className="px-4 py-3 border-t border-gray-200 flex items-center justify-between">
                  <p className="text-sm text-gray-500">
                    Showing {((data.page - 1) * data.limit) + 1} to {Math.min(data.page * data.limit, data.total)} of {data.total} results
                  </p>
                  <div className="flex gap-2">
                    <button
                      disabled={data.page === 1}
                      className="px-3 py-1 text-sm border border-gray-300 rounded disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
                    >
                      Previous
                    </button>
                    <button
                      disabled={data.page === data.totalPages}
                      className="px-3 py-1 text-sm border border-gray-300 rounded disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="p-8 text-center text-gray-500">No data</div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}