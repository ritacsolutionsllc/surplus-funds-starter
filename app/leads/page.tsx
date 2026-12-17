import SurplusLeadsTable, { PublicSurplusLead } from "@/components/SurplusLeadsTable";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function LeadsPage() {
  const supabase = await createClient();

  const { data: leadsData } = await supabase
    .from("surplus_leads")
    .select("id, state_code, county_name, case_number, parcel_id, sale_date, surplus_amount, claim_deadline, status")
    .order("surplus_amount", { ascending: false })
    .limit(50);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  let unlockedIds: string[] = [];
  let credits: number | null = null;

  if (user) {
    const [{ data: unlocks }, { data: sub }] = await Promise.all([
      supabase.from("lead_unlocks").select("lead_id").eq("user_id", user.id),
      supabase.from("user_subscriptions").select("credits_balance").eq("user_id", user.id).maybeSingle(),
    ]);
    unlockedIds = (unlocks ?? []).map((u) => u.lead_id);
    credits = sub?.credits_balance ?? 0;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Surplus Funds Leads</h1>
        <p className="mt-1 text-sm text-slate-600">
          Browse verified tax-deed and foreclosure surplus funds. Unlock owner details with 1 credit to download a state-compliant claim packet PDF.
        </p>
      </div>

      <SurplusLeadsTable
        initialLeads={(leadsData ?? []) as PublicSurplusLead[]}
        initialUnlockedIds={unlockedIds}
        initialCredits={credits}
      />
    </div>
  );
}
