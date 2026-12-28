import { NextResponse, type NextRequest } from "next/server";
import { after } from "next/server";
import type Stripe from "stripe";
import { stripe, stripeWebhookSecret } from "@/lib/payments/stripe";
import { sys } from "@/lib/system";
import { afterConfirmation, confirmPayment } from "@/lib/settle";

export const maxDuration = 120;
export const dynamic = "force-dynamic";

// Stripe tells us here when money arrives. The signature check proves the message came from Stripe;
// nothing else can mark a deal as paid.
export async function POST(request: NextRequest) {
  const signature = request.headers.get("stripe-signature");
  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(body, signature ?? "", stripeWebhookSecret());
  } catch {
    return NextResponse.json({ error: "bad signature" }, { status: 400 });
  }
  if (!event.livemode || process.env.ALLOW_LIVE_PAYMENTS === "true") {
    try {
      await handle(event);
    } catch (e) {
      console.error("webhook", event.type, e instanceof Error ? e.message : e);
      return NextResponse.json({ error: "retry" }, { status: 500 });
    }
  }
  return NextResponse.json({ received: true });
}

async function handle(event: Stripe.Event) {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const s = event.data.object as Stripe.Checkout.Session;
      if (s.payment_status !== "paid") return; // async methods confirm later
      const pi = typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id;
      const outcome = await confirmPayment(s.id, pi ?? s.id, s.amount_total ?? 0, s.currency ?? "");
      after(() => afterConfirmation(outcome));
      return;
    }
    case "checkout.session.async_payment_failed": {
      const s = event.data.object as Stripe.Checkout.Session;
      await sys("system_fail_payment", { p_provider_ref: s.id, p_status: "failed", p_note: "Payment failed" });
      return;
    }
    case "checkout.session.expired": {
      const s = event.data.object as Stripe.Checkout.Session;
      await sys("system_fail_payment", { p_provider_ref: s.id, p_status: "cancelled", p_note: "Checkout expired" });
      return;
    }
    case "account.updated": {
      const a = event.data.object as Stripe.Account;
      const userId = a.metadata?.user_id;
      if (!userId) return;
      await sys("system_set_payout_account", {
        p_user: userId, p_provider: "stripe", p_account_ref: a.id, p_ready: Boolean(a.payouts_enabled && a.details_submitted),
      });
      return;
    }
  }
}
