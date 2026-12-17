'use client';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { useState } from 'react';

export default function AdminSettingsPage() {
  const [activeTab, setActiveTab] = useState<'general' | 'billing' | 'email' | 'scraper'>('general');

  const tabs = [
    { id: 'general', label: 'General' },
    { id: 'billing', label: 'Billing & Plans' },
    { id: 'email', label: 'Email Templates' },
    { id: 'scraper', label: 'Scraper Config' },
  ];

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
          <p className="text-gray-500 mt-1">Configure platform settings</p>
        </div>

        {/* Tabs */}
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="border-b border-gray-200">
            <nav className="flex -mb-px" aria-label="Settings tabs">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as typeof activeTab)}
                  className={`px-6 py-4 text-sm font-medium border-b-2 transition-colors ${
                    activeTab === tab.id
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="p-6">
            {activeTab === 'general' && (
              <GeneralSettings />
            )}
            {activeTab === 'billing' && (
              <BillingSettings />
            )}
            {activeTab === 'email' && (
              <EmailSettings />
            )}
            {activeTab === 'scraper' && (
              <ScraperSettings />
            )}
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}

function GeneralSettings() {
  return (
    <div className="space-y-6 max-w-2xl">
      <h2 className="text-lg font-semibold text-gray-900">General Settings</h2>
      
      <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
        <h3 className="font-medium text-gray-900 mb-3">Platform Info</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Platform Name</label>
            <input type="text" defaultValue="Surplus Funds Platform" className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Support Email</label>
            <input type="email" defaultValue="support@surplusfunds.com" className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
          </div>
        </div>
      </div>

      <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
        <h3 className="font-medium text-gray-900 mb-3">Default Fee Cap</h3>
        <p className="text-sm text-gray-500 mb-3">Maximum contingency fee percentage for claim packets (statutory limits apply per state)</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Default Fee %</label>
            <input type="number" defaultValue={10} min={0} max={50} step={0.5} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Override State Caps</label>
            <select className="w-full px-3 py-2 border border-gray-300 rounded-lg">
              <option>Enforce state statutory caps</option>
              <option>Allow override (not recommended)</option>
            </select>
          </div>
        </div>
      </div>

      <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
        <h3 className="font-medium text-gray-900 mb-3">Admin Access</h3>
        <p className="text-sm text-gray-500 mb-3">Comma-separated email addresses with admin access</p>
        <textarea defaultValue="admin@yourdomain.com, ops@yourdomain.com" className="w-full px-3 py-2 border border-gray-300 rounded-lg h-24" />
      </div>

      <button className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">Save Changes</button>
    </div>
  );
}

function BillingSettings() {
  const creditPacks = [
    { id: 'starter', name: 'Starter Pack', credits: 10, price: 4900 },
    { id: 'pro', name: 'Pro Pack', credits: 50, price: 19900 },
    { id: 'scale', name: 'Scale Pack', credits: 200, price: 59900 },
  ];

  const subscriptionPlans = [
    { id: 'monthly_starter', name: 'Starter Monthly', credits: 20, price: 9900, interval: 'month', rollover: false },
    { id: 'monthly_pro', name: 'Pro Monthly', credits: 50, price: 19900, interval: 'month', rollover: true },
    { id: 'monthly_scale', name: 'Scale Monthly', credits: 200, price: 59900, interval: 'month', rollover: true },
    { id: 'yearly_pro', name: 'Pro Yearly', credits: 50, price: 2029800, interval: 'year', rollover: true },
    { id: 'yearly_scale', name: 'Scale Yearly', credits: 200, price: 6109800, interval: 'year', rollover: true },
  ];

  return (
    <div className="space-y-6 max-w-4xl">
      <h2 className="text-lg font-semibold text-gray-900">Billing Plans</h2>

      {/* Credit Packs */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-medium text-gray-900">One-Time Credit Packs</h3>
          <button className="text-sm text-blue-600 hover:text-blue-900">+ Add Pack</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-200">
                <th className="pb-2">Pack ID</th>
                <th className="pb-2">Name</th>
                <th className="pb-2">Credits</th>
                <th className="pb-2">Price</th>
                <th className="pb-2">Per Credit</th>
                <th className="pb-2">Stripe Price ID</th>
                <th className="pb-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {creditPacks.map((pack) => (
                <tr key={pack.id}>
                  <td className="py-3 font-mono text-sm">{pack.id}</td>
                  <td className="py-3"><input type="text" defaultValue={pack.name} className="w-full px-2 py-1 border border-gray-300 rounded text-sm" /></td>
                  <td className="py-3"><input type="number" defaultValue={pack.credits} className="w-20 px-2 py-1 border border-gray-300 rounded text-sm" /></td>
                  <td className="py-3"><input type="number" defaultValue={pack.price} className="w-24 px-2 py-1 border border-gray-300 rounded text-sm" /></td>
                  <td className="py-3 text-gray-900">${(pack.price / pack.credits / 100).toFixed(2)}</td>
                  <td className="py-3"><input type="text" placeholder="price_xxx" className="w-full px-2 py-1 border border-gray-300 rounded text-sm font-mono" /></td>
                  <td className="py-3"><button className="text-sm text-blue-600 hover:text-blue-900">Save</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Subscription Plans */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-medium text-gray-900">Subscription Plans</h3>
          <button className="text-sm text-blue-600 hover:text-blue-900">+ Add Plan</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-left text-gray-500 border-b border-gray-200">
                <th className="pb-2">Plan ID</th>
                <th className="pb-2">Name</th>
                <th className="pb-2">Credits/Mo</th>
                <th className="pb-2">Price</th>
                <th className="pb-2">Interval</th>
                <th className="pb-2">Rollover</th>
                <th className="pb-2">Stripe Price ID</th>
                <th className="pb-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {subscriptionPlans.map((plan) => (
                <tr key={plan.id}>
                  <td className="py-3 font-mono text-sm">{plan.id}</td>
                  <td className="py-3"><input type="text" defaultValue={plan.name} className="w-full px-2 py-1 border border-gray-300 rounded text-sm" /></td>
                  <td className="py-3"><input type="number" defaultValue={plan.credits} className="w-20 px-2 py-1 border border-gray-300 rounded text-sm" /></td>
                  <td className="py-3"><input type="number" defaultValue={plan.price} className="w-24 px-2 py-1 border border-gray-300 rounded text-sm" /></td>
                  <td className="py-3">
                    <select defaultValue={plan.interval} className="px-2 py-1 border border-gray-300 rounded text-sm">
                      <option value="month">Monthly</option>
                      <option value="year">Yearly</option>
                    </select>
                  </td>
                  <td className="py-3">
                    <input type="checkbox" defaultChecked={plan.rollover} className="h-4 w-4" />
                  </td>
                  <td className="py-3"><input type="text" placeholder="price_xxx" className="w-full px-2 py-1 border border-gray-300 rounded text-sm font-mono" /></td>
                  <td className="py-3"><button className="text-sm text-blue-600 hover:text-blue-900">Save</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
        <h4 className="font-medium text-yellow-900 mb-2">Stripe Price IDs Required</h4>
        <p className="text-sm text-yellow-800">
          Create prices in Stripe Dashboard → Products → Prices (recurring for subscriptions).
          Add the Price IDs above and set these environment variables:
        </p>
        <pre className="mt-2 text-xs bg-yellow-100 p-3 rounded overflow-x-auto">
{`STRIPE_PRICE_MONTHLY_STARTER=price_xxx
STRIPE_PRICE_MONTHLY_PRO=price_xxx
STRIPE_PRICE_MONTHLY_SCALE=price_xxx
STRIPE_PRICE_YEARLY_PRO=price_xxx
STRIPE_PRICE_YEARLY_SCALE=price_xxx`}
        </pre>
      </div>
    </div>
  );
}

function EmailSettings() {
  const templates = [
    { id: 'deadline_alert', name: 'Deadline Alert', subject: 'Your surplus fund claim deadline is approaching', trigger: '30, 14, 7, 1 days before deadline' },
    { id: 'new_lead', name: 'New Lead Notification', subject: 'New surplus fund lead available in your area', trigger: 'When new lead matches user preferences' },
    { id: 'credit_low', name: 'Low Credits Warning', subject: 'You\'re running low on lead credits', trigger: 'When credits < 5' },
    { id: 'subscription_renewal', name: 'Subscription Renewal', subject: 'Your subscription renewed successfully', trigger: 'On successful renewal charge' },
  ];

  return (
    <div className="space-y-6 max-w-3xl">
      <h2 className="text-lg font-semibold text-gray-900">Email Templates</h2>
      <p className="text-gray-500">Customize automated emails sent to users</p>

      {templates.map((template) => (
        <div key={template.id} className="bg-white border border-gray-200 rounded-lg p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <h3 className="font-medium text-gray-900">{template.name}</h3>
              <p className="text-sm text-gray-500 mt-1">Trigger: {template.trigger}</p>
            </div>
            <button className="px-3 py-1.5 text-sm border border-gray-300 rounded hover:bg-gray-50">Edit</button>
          </div>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Subject</label>
              <input type="text" defaultValue={template.subject} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Preview</label>
              <button className="w-full px-3 py-2 border border-gray-300 rounded-lg text-left text-sm text-gray-500 hover:bg-gray-50">
                Send Test Email
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function ScraperSettings() {
  return (
    <div className="space-y-6 max-w-2xl">
      <h2 className="text-lg font-semibold text-gray-900">Scraper Configuration</h2>

      <div className="bg-white border border-gray-200 rounded-lg p-6">
        <h3 className="font-medium text-gray-900 mb-4">Global Settings</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Default Frequency (hours)</label>
            <input type="number" defaultValue={6} min={1} max={168} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Timeout (seconds)</label>
            <input type="number" defaultValue={30} min={10} max={300} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Max Retries</label>
            <input type="number" defaultValue={3} min={0} max={10} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">User Agent</label>
            <input type="text" defaultValue="SurplusFundsBot/1.0 (+https://surplusfunds.com/bot)" className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
          </div>
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-lg p-6">
        <h3 className="font-medium text-gray-900 mb-4">PDF Extraction</h3>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">OCR for Scanned PDFs</label>
            <select className="w-full px-3 py-2 border border-gray-300 rounded-lg">
              <option>Disabled (faster)</option>
              <option>Enabled (slower, better for scanned docs)</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Max PDF Size (MB)</label>
            <input type="number" defaultValue={50} min={1} max={200} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
          </div>
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-lg p-6">
        <h3 className="font-medium text-gray-900 mb-4">Deduplication</h3>
        <div className="space-y-4">
          <div>
            <label className="flex items-center gap-2">
              <input type="checkbox" defaultChecked className="h-4 w-4" />
              <span className="text-sm text-gray-700">Skip already-processed PDFs (SHA-256 content hash)</span>
            </label>
          </div>
          <div>
            <label className="flex items-center gap-2">
              <input type="checkbox" defaultChecked className="h-4 w-4" />
              <span className="text-sm text-gray-700">HMAC record deduplication (prevents duplicate leads)</span>
            </label>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">HMAC Secret</label>
            <input type="password" placeholder="LEAD_UNLOCK_HASH_SECRET" className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono" />
            <p className="text-xs text-gray-500 mt-1">Set via LEAD_UNLOCK_HASH_SECRET environment variable</p>
          </div>
        </div>
      </div>

      <button className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">Save Scraper Settings</button>
    </div>
  );
}