"use client";

import { useState } from "react";

export interface PublicSurplusLead {
  id: string;
  state_code: string;
  county_name: string;
  case_number: string;
  parcel_id: string | null;
  sale_date: string | null;
  surplus_amount: number;
  claim_deadline: string | null;
  status: string;
}

interface UnlockedDetails {
  lead_id: string;
  owner_name: string;
  co_owner_name: string | null;
  mailing_address: string | null;
  property_address: string | null;
  phone: string | null;
  email: string | null;
}

interface SurplusLeadsTableProps {
  initialLeads: PublicSurplusLead[];
  initialUnlockedIds: string[];
  initialCredits: number | null;
}

export default function SurplusLeadsTable({
  initialLeads,
  initialUnlockedIds,
  initialCredits,
}: SurplusLeadsTableProps) {
  const [leads, setLeads] = useState<PublicSurplusLead[]>(initialLeads);
  const [unlockedIds, setUnlockedIds] = useState<Set<string>>(new Set(initialUnlockedIds));
  const [detailsByLead, setDetailsByLead] = useState<Record<string, UnlockedDetails>>({});
  const [credits, setCredits] = useState<number | null>(initialCredits);
  const [stateFilter, setStateFilter] = useState("");
  const [minAmount, setMinAmount] = useState("");
  const [loadingFilter, setLoadingFilter] = useState(false);
  const [unlockingId, setUnlockingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function applyFilters(e: React.FormEvent) {
    e.preventDefault();
    setLoadingFilter(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      if (stateFilter.trim()) params.set("state", stateFilter.trim().toUpperCase());
      if (minAmount.trim()) params.set("minAmount", minAmount.trim());
      const res = await fetch(`/api/leads?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to filter leads");
      setLeads(data.leads ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load leads");
    } finally {
      setLoadingFilter(false);
    }
  }

  async function handleUnlock(leadId: string) {
    setUnlockingId(leadId);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/leads/${leadId}/unlock`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Unable to unlock lead");
      }
      setUnlockedIds((prev) => new Set(prev).add(leadId));
      if (data.details) {
        setDetailsByLead((prev) => ({ ...prev, [leadId]: data.details }));
      }
      if (typeof data.remainingCredits === "number") {
        setCredits(data.remainingCredits);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Unlock failed");
    } finally {
      setUnlockingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <form onSubmit={applyFilters} className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            maxLength={2}
            placeholder="State (e.g. FL)"
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="w-36 rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-slate-900 focus:outline-none"
          />
          <input
            type="number"
            min={0}
            placeholder="Min Surplus ($)"
            value={minAmount}
            onChange={(e) => setMinAmount(e.target.value)}
            className="w-40 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loadingFilter}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {loadingFilter ? "Filtering..." : "Filter"}
          </button>
        </form>

        <div className="text-sm font-medium text-slate-700">
          {credits !== null ? (
            <span>
              Available Credits:{" "}
              <span className="rounded-md bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700">
                {credits}
              </span>
            </span>
          ) : (
            <span className="text-slate-500">Sign in to unlock owner details</span>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMsg}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
            <tr>
              <th className="px-4 py-3">Jurisdiction</th>
              <th className="px-4 py-3">Case / Parcel</th>
              <th className="px-4 py-3">Sale Date</th>
              <th className="px-4 py-3 text-right">Surplus</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {leads.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  No surplus leads matched your filters.
                </td>
              </tr>
            ) : (
              leads.map((lead) => {
                const isUnlocked = unlockedIds.has(lead.id);
                const details = detailsByLead[lead.id];
                return (
                  <tr key={lead.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {lead.county_name}, {lead.state_code}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      <div>{lead.case_number}</div>
                      {lead.parcel_id && (
                        <div className="text-xs text-slate-400">Parcel: {lead.parcel_id}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{lead.sale_date ?? "—"}</td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                      ${Number(lead.surplus_amount).toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium capitalize text-slate-700">
                        {lead.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleUnlock(lead.id)}
                          disabled={unlockingId === lead.id}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-50"
                        >
                          {unlockingId === lead.id
                            ? "Unlocking..."
                            : isUnlocked
                              ? "View Details"
                              : "Unlock (1 Credit)"}
                        </button>
                        {isUnlocked && (
                          <a
                            href={`/api/claim-packet/${lead.id}`}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                          >
                            Claim PDF
                          </a>
                        )}
                      </div>
                      {details && (
                        <div className="mt-2 rounded-md border border-slate-200 bg-slate-50 p-2 text-left text-xs text-slate-700">
                          <div>
                            <strong>Owner:</strong> {details.owner_name}
                          </div>
                          {details.mailing_address && (
                            <div>
                              <strong>Mailing:</strong> {details.mailing_address}
                            </div>
                          )}
                          {details.property_address && (
                            <div>
                              <strong>Property:</strong> {details.property_address}
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
