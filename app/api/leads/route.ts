import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { searchParams } = new URL(request.url);

    const state = searchParams.get("state")?.trim().toUpperCase();
    const county = searchParams.get("county")?.trim();
    const status = searchParams.get("status")?.trim();
    const minAmountRaw = searchParams.get("minAmount");
    const page = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(searchParams.get("limit") ?? "25", 10) || 25));
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    // Query strictly public non-PII columns from surplus_leads only
    let query = supabase
      .from("surplus_leads")
      .select(
        "id, state_code, county_name, case_number, parcel_id, sale_date, surplus_amount, claim_deadline, status, created_at",
        { count: "exact" }
      )
      .order("surplus_amount", { ascending: false })
      .range(from, to);

    if (state) {
      query = query.eq("state_code", state);
    }
    if (county) {
      query = query.ilike("county_name", `%${county}%`);
    }
    if (status) {
      query = query.eq("status", status);
    }
    if (minAmountRaw) {
      const minAmount = Number(minAmountRaw);
      if (Number.isFinite(minAmount) && minAmount > 0) {
        query = query.gte("surplus_amount", minAmount);
      }
    }

    const { data, error, count } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      leads: data ?? [],
      pagination: {
        page,
        limit,
        total: count ?? 0,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch surplus leads";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
