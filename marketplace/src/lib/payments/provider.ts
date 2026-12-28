import "server-only";
import crypto from "node:crypto";
import { env } from "@/lib/env";
import { stripe } from "@/lib/payments/stripe";

export type CheckoutInput = {
  dealId: string;
  title: string;
  amountCents: number;
  currency: string;
  origin: string;
};

export type PaymentRow = {
  id: string;
  deal_id: string;
  provider: "sandbox" | "stripe";
  provider_ref: string;
  provider_payment_ref: string | null;
  amount_cents: number;
  currency: string;
  status: string;
  payout_cents: number | null;
  seller_account_ref: string | null;
  seller_payouts_ready: boolean;
};

export class PayoutNotReady extends Error {}

export const providerName = () => env.paymentProvider();

// Creates a checkout with the provider and returns its reference and the page to send the buyer to.
export async function createCheckout(input: CheckoutInput): Promise<{ ref: string; url: string }> {
  if (providerName() === "sandbox") {
    const ref = `sbx_${crypto.randomUUID()}`;
    return { ref, url: `/pay/sandbox/${ref}` };
  }
  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: input.currency.toLowerCase(),
          unit_amount: input.amountCents,
          product_data: { name: input.title.slice(0, 120) },
        },
      },
    ],
    success_url: `${input.origin}/deals/${input.dealId}?paid=1`,
    cancel_url: `${input.origin}/deals/${input.dealId}?cancelled=1`,
    metadata: { deal_id: input.dealId },
    payment_intent_data: { transfer_group: input.dealId, metadata: { deal_id: input.dealId } },
    expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
  });
  if (!session.url) throw new Error("The payment provider did not return a checkout page.");
  return { ref: session.id, url: session.url };
}

export async function expireCheckout(ref: string) {
  if (providerName() === "stripe" && ref.startsWith("cs_")) {
    await stripe().checkout.sessions.expire(ref).catch(() => undefined);
  }
}

// Asks the provider directly whether a checkout was paid. Used when someone returns from the
// checkout before the webhook arrives. The provider's answer is the only thing that counts.
export async function lookupCheckout(payment: { provider: string; provider_ref: string }): Promise<
  | { state: "paid"; paymentRef: string; amountCents: number; currency: string }
  | { state: "open" }
  | { state: "failed" | "cancelled"; note: string }
> {
  if (payment.provider !== "stripe") return { state: "open" };
  const s = await stripe().checkout.sessions.retrieve(payment.provider_ref);
  if (s.status === "complete" && s.payment_status === "paid") {
    const pi = typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id;
    return { state: "paid", paymentRef: pi ?? s.id, amountCents: s.amount_total ?? 0, currency: s.currency ?? "" };
  }
  if (s.status === "expired") return { state: "cancelled", note: "Checkout expired" };
  return { state: "open" };
}

// Sends the seller their share. The same idempotency key every time means a retry can never pay twice.
export async function payOut(p: PaymentRow): Promise<string> {
  if (p.provider === "sandbox") return `sandbox_payout_${p.id}`;
  if (!p.seller_account_ref || !p.seller_payouts_ready) {
    throw new PayoutNotReady("Waiting for the seller to set up payouts.");
  }
  const s = stripe();
  const pi = p.provider_payment_ref ? await s.paymentIntents.retrieve(p.provider_payment_ref) : null;
  const charge = typeof pi?.latest_charge === "string" ? pi.latest_charge : pi?.latest_charge?.id;
  const transfer = await s.transfers.create(
    {
      amount: Number(p.payout_cents),
      currency: p.currency.toLowerCase(),
      destination: p.seller_account_ref,
      transfer_group: p.deal_id,
      ...(charge ? { source_transaction: charge } : {}),
      metadata: { deal_id: p.deal_id, payment_id: p.id },
    },
    { idempotencyKey: `payout-${p.id}` },
  );
  return transfer.id;
}

export async function refund(p: PaymentRow): Promise<string> {
  if (p.provider === "sandbox") return `sandbox_refund_${p.id}`;
  if (!p.provider_payment_ref) throw new Error("No provider payment to refund yet.");
  const r = await stripe().refunds.create(
    { payment_intent: p.provider_payment_ref, metadata: { deal_id: p.deal_id, payment_id: p.id } },
    { idempotencyKey: `refund-${p.id}` },
  );
  return r.id;
}
