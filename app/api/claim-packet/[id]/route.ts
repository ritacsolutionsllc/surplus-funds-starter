import { NextRequest, NextResponse } from "next/server";
import { generateClaimPacketPdf } from "@/lib/claim-packet";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: leadId } = await context.params;
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const admin = createAdminClient();

    // Verify user has unlocked this lead
    const { data: unlock } = await admin
      .from("lead_unlocks")
      .select("id")
      .eq("user_id", user.id)
      .eq("lead_id", leadId)
      .maybeSingle();

    if (!unlock) {
      return NextResponse.json(
        { error: "Lead must be unlocked before generating a claim packet." },
        { status: 403 }
      );
    }

    const [{ data: lead }, { data: details }] = await Promise.all([
      admin.from("surplus_leads").select("*").eq("id", leadId).single(),
      admin.from("surplus_lead_details").select("*").eq("lead_id", leadId).single(),
    ]);

    if (!lead || !details) {
      return NextResponse.json({ error: "Lead or details not found." }, { status: 404 });
    }

    const { data: rule } = await admin
      .from("state_surplus_rules")
      .select("state_code, state_name, max_finder_fee_percent, waiting_period_days, statutory_citation")
      .eq("state_code", lead.state_code)
      .maybeSingle();

    const { searchParams } = new URL(request.url);
    const feeParam = searchParams.get("feePercent");
    const defaultFee =
      rule?.max_finder_fee_percent !== null && rule?.max_finder_fee_percent !== undefined
        ? Math.min(10, Number(rule.max_finder_fee_percent))
        : 10;
    const proposedFeePercent = feeParam !== null ? Number(feeParam) : defaultFee;

    const pdfBytes = await generateClaimPacketPdf({
      leadId: lead.id,
      stateCode: lead.state_code,
      countyName: lead.county_name,
      caseNumber: lead.case_number,
      parcelId: lead.parcel_id,
      saleDate: lead.sale_date,
      surplusAmount: Number(lead.surplus_amount),
      claimDeadline: lead.claim_deadline,
      ownerName: details.owner_name,
      coOwnerName: details.co_owner_name,
      mailingAddress: details.mailing_address,
      propertyAddress: details.property_address,
      proposedFeePercent,
      rule: rule ?? null,
    });

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="claim-packet-${lead.case_number}.pdf"`,
        "Cache-Control": "no-store, private",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to generate claim packet";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
