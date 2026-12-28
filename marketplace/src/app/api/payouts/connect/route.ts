import { NextResponse, type NextRequest } from "next/server";
import { createClient, getMe } from "@/lib/supabase/server";
import { stripe } from "@/lib/payments/stripe";
import { providerName } from "@/lib/payments/provider";
import { sys } from "@/lib/system";

export const dynamic = "force-dynamic";

// Sends a seller to Stripe to set up where their payouts go (Stripe collects and stores the bank details).
export async function GET(request: NextRequest) {
  const origin = new URL(request.url).origin;
  const me = await getMe();
  if (!me) return NextResponse.redirect(`${origin}/login?next=/activity`);
  if (providerName() !== "stripe") return NextResponse.redirect(`${origin}/activity`);
  const supabase = await createClient();
  const { data: existing } = await supabase.from("payout_accounts").select("account_ref, payouts_ready").eq("user_id", me.id).maybeSingle();
  const s = stripe();
  let accountId = existing?.account_ref as string | undefined;
  if (accountId) {
    const acct = await s.accounts.retrieve(accountId);
    const ready = Boolean(acct.payouts_enabled && acct.details_submitted);
    if (ready !== existing?.payouts_ready) {
      await sys("system_set_payout_account", { p_user: me.id, p_provider: "stripe", p_account_ref: accountId, p_ready: ready });
    }
    if (ready) return NextResponse.redirect(`${origin}/activity?payouts=ready`);
  } else {
    const acct = await s.accounts.create(
      { type: "express", metadata: { user_id: me.id }, capabilities: { transfers: { requested: true } } },
      { idempotencyKey: `connect-${me.id}` },
    );
    accountId = acct.id;
    await sys("system_set_payout_account", { p_user: me.id, p_provider: "stripe", p_account_ref: accountId, p_ready: false });
  }
  const link = await s.accountLinks.create({
    account: accountId,
    type: "account_onboarding",
    refresh_url: `${origin}/api/payouts/connect`,
    return_url: `${origin}/api/payouts/connect`,
  });
  return NextResponse.redirect(link.url);
}
