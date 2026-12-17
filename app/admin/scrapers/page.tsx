'use client';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { useState } from 'react';

interface ScraperSource {
  id: string;
  county_name: string;
  state_code: string;
  portal_url: string;
  frequency_hours: number;
  is_active: boolean;
  last_run: string | null;
  last_status: 'success' | 'failed' | 'partial' | 'never' | null;
  records_found: number;
  records_new: number;
  records_updated: number;
  error_message: string | null;
}

interface ScraperRun {
  id: string;
  source_id: string;
  status: 'running' | 'success' | 'failed' | 'partial';
  records_found: number;
  records_new: number;
  records_updated: number;
  error_message: string | null;
  started_at: string;
  finished_at: string | null;
}

export default function AdminScrapersPage() {
  const [sources, setSources] = useState<ScraperSource[]>([
    {
      id: '1',
      county_name: 'Miami-Dade',
      state_code: 'FL',
      portal_url: 'https://www.miamidadeclerk.com',
      frequency_hours: 6,
      is_active: true,
      last_run: '2024-01-20T10:00:00Z',
      last_status: 'success',
      records_found: 142,
      records_new: 12,
      records_updated: 5,
      error_message: null,
    },
    {
      id: '2',
      county_name: 'Broward',
      state_code: 'FL',
      portal_url: 'https://www.browardclerk.org',
      frequency_hours: 6,
      is_active: true,
      last_run: '2024-01-20T10:05:00Z',
      last_status: 'success',
      records_found: 98,
      records_new: 8,
      records_updated: 3,
      error_message: null,
    },
    {
      id: '3',
      county_name: 'Los Angeles',
      state_code: 'CA',
      portal_url: 'https://ttc.lacounty.gov',
      frequency_hours: 12,
      is_active: false,
      last_run: '2024-01-19T22:00:00Z',
      last_status: 'failed',
      records_found: 0,
      records_new: 0,
      records_updated: 0,
      error_message: 'Timeout after 30s - site structure changed',
    },
  ]);

  const [runs, setRuns] = useState<ScraperRun[]>([
    { id: '1', source_id: '1', status: 'success', records_found: 142, records_new: 12, records_updated: 5, error_message: null, started_at: '2024-01-20T10:00:00Z', finished_at: '2024-01-20T10:02:30Z' },
    { id: '2', source_id: '2', status: 'success', records_found: 98, records_new: 8, records_updated: 3, error_message: null, started_at: '2024-01-20T10:05:00Z', finished_at: '2024-01-20T10:07:15Z' },
    { id: '3', source_id: '3', status: 'failed', records_found: 0, records_new: 0, records_updated: 0, error_message: 'Timeout after 30s', started_at: '2024-01-19T22:00:00Z', finished_at: '2024-01-19T22:00:30Z' },
  ]);

  const [selectedSource, setSelectedSource] = useState<ScraperSource | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [runningSource, setRunningSource] = useState<string | null>(null);

  const getStatusBadge = (status: ScraperSource['last_status']) => {
    const styles: Record<string, string> = {
      success: 'bg-green-100 text-green-800',
      failed: 'bg-red-100 text-red-800',
      partial: 'bg-yellow-100 text-yellow-800',
      running: 'bg-blue-100 text-blue-800',
      never: 'bg-gray-100 text-gray-800',
    };
    const key = status ?? 'never';
    return <span className={`px-2 py-1 text-xs font-medium rounded-full ${styles[key]}`}>{key}</span>;
  };

  const handleRunNow = async (sourceId: string) => {
    setRunningSource(sourceId);
    // Simulate API call
    await new Promise(resolve => setTimeout(resolve, 2000));
    setRunningSource(null);
    // In real app, this would trigger a background job
    alert(`Scraper for source ${sourceId} queued for execution`);
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Scrapers</h1>
            <p className="text-gray-500 mt-1">Monitor and manage county data sources</p>
          </div>
          <button className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
            Add Source
          </button>
        </div>

        {/* Sources Grid */}
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">County / State</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Portal</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Frequency</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Last Run</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Results</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {sources.map((source) => (
                  <tr key={source.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-900">{source.county_name}</p>
                      <p className="text-sm text-gray-500">{source.state_code}</p>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500 max-w-xs truncate">
                      {source.portal_url}
                    </td>
                    <td className="px-4 py-3 text-gray-900">
                      Every {source.frequency_hours}h
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {getStatusBadge(source.last_status)}
                        <span className={`w-2 h-2 rounded-full ${source.is_active ? 'bg-green-500' : 'bg-gray-400'}`} />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-gray-900">
                      {source.last_run ? new Date(source.last_run).toLocaleString() : 'Never'}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-900">
                      {source.records_found} found • {source.records_new} new • {source.records_updated} updated
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleRunNow(source.id)}
                          disabled={runningSource === source.id}
                          className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
                        >
                          {runningSource === source.id ? 'Running...' : 'Run Now'}
                        </button>
                        <button
                          onClick={() => { setSelectedSource(source); setShowModal(true); }}
                          className="px-3 py-1.5 text-sm border border-gray-300 rounded hover:bg-gray-50"
                        >
                          Configure
                        </button>
                        <button
                          className={`px-3 py-1.5 text-sm rounded ${source.is_active ? 'bg-red-100 text-red-700 hover:bg-red-200' : 'bg-green-100 text-green-700 hover:bg-green-200'}`}
                        >
                          {source.is_active ? 'Disable' : 'Enable'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Runs */}
        <div className="bg-white rounded-lg border border-gray-200">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900">Recent Scraper Runs</h2>
          </div>
          <div className="divide-y divide-gray-200">
            {runs.map((run) => {
              const source = sources.find(s => s.id === run.source_id);
              return (
                <div key={run.id} className="px-6 py-4 hover:bg-gray-50 flex items-center justify-between">
                  <div>
                    <p className="font-medium text-gray-900">
                      {source?.county_name}, {source?.state_code}
                    </p>
                    <p className="text-sm text-gray-500">
                      {run.records_found} found • {run.records_new} new • {run.records_updated} updated
                      {run.error_message && ` • Error: ${run.error_message}`}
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
                      {new Date(run.started_at).toLocaleString()} - {run.finished_at ? new Date(run.finished_at).toLocaleString() : 'Running...'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Configure Modal */}
        {showModal && selectedSource && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => { setShowModal(false); setSelectedSource(null); }}>
            <div className="bg-white rounded-lg shadow-xl w-full max-w-md" onClick={(e) => e.stopPropagation()}>
              <div className="p-6 border-b border-gray-200 flex items-center justify-between">
                <h2 className="text-xl font-semibold text-gray-900">Configure Source</h2>
                <button onClick={() => { setShowModal(false); setSelectedSource(null); }} className="text-gray-400 hover:text-gray-600 text-2xl">×</button>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">County</label>
                  <input type="text" defaultValue={selectedSource.county_name} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">State</label>
                  <input type="text" defaultValue={selectedSource.state_code} className="w-full px-3 py-2 border border-gray-300 rounded-lg" maxLength={2} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Portal URL</label>
                  <input type="url" defaultValue={selectedSource.portal_url} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Frequency (hours)</label>
                  <input type="number" defaultValue={selectedSource.frequency_hours} className="w-full px-3 py-2 border border-gray-300 rounded-lg" min={1} max={168} />
                </div>
                <div className="flex items-center gap-2">
                  <input type="checkbox" defaultChecked={selectedSource.is_active} id="active" className="h-4 w-4" />
                  <label htmlFor="active" className="text-sm text-gray-700">Active</label>
                </div>
                <div className="flex justify-end gap-3 pt-4">
                  <button onClick={() => { setShowModal(false); setSelectedSource(null); }} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">
                    Cancel
                  </button>
                  <button className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
                    Save
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}