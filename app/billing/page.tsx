"use client";

import { useState } from "react";

const PACKS = [
  {
    id: "starter",
    name: "Starter",
    credits: 10,
    price: "$49",
    description: "Ideal for testing county leads and generating initial claim packets.",
  },
  {
    id: "pro",
    name: "Pro",
    credits: 50,
    price: "$199",
    description: "Best value for active surplus recovery agents working multiple counties.",
  },
  {
    id: "scale",
    name: "Scale",
    credits: 200,
    price: "$599",
    description: "High-volume lead unlocking and claim packet automation for teams.",
  },
];

export default function BillingPage() {
  const [loadingPack, setLoadingPack] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleCheckout(packId: string) {
    setLoadingPack(packId);
    setError(null);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packId }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Unable to start checkout");
      }
      if (data.url) {
        window.location.href = data.url;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
      setLoadingPack(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Lead Credits &amp; Billing</h1>
        <p className="mt-1 text-sm text-slate-600">
          Purchase credit packs to unlock verified owner PII and generate state-compliant claim packet PDFs.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-3">
        {PACKS.map((pack) => (
          <div
            key={pack.id}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <div>
              <h2 className="text-lg font-semibold text-slate-900">{pack.name}</h2>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-bold text-slate-900">{pack.price}</span>
                <span className="text-sm text-slate-500">/ {pack.credits} credits</span>
              </div>
              <p className="mt-3 text-sm text-slate-600">{pack.description}</p>
            </div>

            <button
              type="button"
              onClick={() => handleCheckout(pack.id)}
              disabled={loadingPack === pack.id}
              className="mt-6 w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {loadingPack === pack.id ? "Redirecting to Stripe..." : `Buy ${pack.credits} Credits`}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
