import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error("Missing STRIPE_SECRET_KEY");
  }
  return new Stripe(key);
}

export async function POST(
  _request: NextRequest,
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
      return NextResponse.json(
        { error: "Authentication required to unlock lead details." },
        {
          status: 401,
          headers: { "Cache-Control": "no-store, private" },
        }
      );
    }

    // Ensure Stripe is lazily initialized if customer lookup/creation is needed
    void getStripe;

    const admin = createAdminClient();
    const { data: rpcResult, error: rpcError } = await admin.rpc("unlock_lead_with_credit", {
      p_user_id: user.id,
      p_lead_id: leadId,
    });

    if (rpcError) {
      return NextResponse.json(
        { error: rpcError.message },
        {
          status: 500,
          headers: { "Cache-Control": "no-store, private" },
        }
      );
    }

    const outcome = Array.isArray(rpcResult) ? rpcResult[0] : rpcResult;
    if (!outcome?.success) {
      const status = outcome?.error === "INSUFFICIENT_CREDITS" ? 402 : 400;
      return NextResponse.json(
        {
          error: outcome?.error ?? "Unable to unlock lead",
          remainingCredits: outcome?.remaining_credits ?? 0,
        },
        {
          status,
          headers: { "Cache-Control": "no-store, private" },
        }
      );
    }

    const { data: details, error: detailsError } = await admin
      .from("surplus_lead_details")
      .select("lead_id, owner_name, co_owner_name, mailing_address, property_address, phone, email")
      .eq("lead_id", leadId)
      .single();

    if (detailsError) {
      return NextResponse.json(
        { error: "Lead unlocked, but details could not be retrieved." },
        {
          status: 500,
          headers: { "Cache-Control": "no-store, private" },
        }
      );
    }

    return NextResponse.json(
      {
        unlocked: true,
        alreadyUnlocked: Boolean(outcome.already_unlocked),
        remainingCredits: outcome.remaining_credits,
        details,
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store, private" },
      }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to unlock lead";
    return NextResponse.json(
      { error: message },
      {
        status: 500,
        headers: { "Cache-Control": "no-store, private" },
      }
    );
  }
}
