import "server-only";
import { checkDeal, checkProof, type ProofImage } from "@/lib/ai";
import { sys } from "@/lib/system";
import { lookupCheckout, payOut, PayoutNotReady, refund, type PaymentRow } from "@/lib/payments/provider";
import type { SupabaseClient } from "@supabase/supabase-js";

// The server-side steps that follow a payment, a proof upload or a decision. Every step is safe to
// repeat: the database only accepts each move once, and the provider calls use idempotency keys.

type DealContext = {
  deal: { stage: string; terms: string; price: string; starts_on: string | null; ends_on: string | null; title: string };
  listing: Record<string, unknown>;
  application: Record<string, unknown>;
  buyer: Record<string, unknown>;
  seller: Record<string, unknown>;
  messages: { from: string; text: string; at: string }[];
  proof: { id: string; kind: string; storage_path: string | null; url: string | null; note: string; taken_on: string | null; uploaded_at: string }[];
};

export async function runDealCheck(dealId: string) {
  const ctx = await sys<DealContext>("system_deal_context", { p_deal: dealId });
  if (ctx.deal.stage !== "checking") return;
  const { proof: _proof, ...withoutProof } = ctx;
  const result = await checkDeal(withoutProof);
  await sys("system_record_check", {
    p_deal: dealId, p_kind: "deal", p_result: result.result, p_reason: result.reason, p_model: result.model,
  });
}

const IMAGE_TYPES: Record<string, ProofImage["mediaType"]> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif",
};
const MAX_IMAGES = 6;
const MAX_IMAGE_BYTES = 4_500_000;

// `reader` is a client for someone allowed to read the deal's proof files (the seller, buyer or staff).
export async function runProofCheck(dealId: string, reader: SupabaseClient | null) {
  const ctx = await sys<DealContext>("system_deal_context", { p_deal: dealId });
  if (ctx.deal.stage !== "proof_checking") return;

  const images: ProofImage[] = [];
  const notSeen: string[] = [];
  for (const item of ctx.proof) {
    if (item.kind !== "photo" || !item.storage_path) continue;
    const ext = item.storage_path.split(".").pop()?.toLowerCase() ?? "";
    const mediaType = IMAGE_TYPES[ext];
    if (!reader || !mediaType || images.length >= MAX_IMAGES) {
      notSeen.push(item.id);
      continue;
    }
    const { data, error } = await reader.storage.from("proof").download(item.storage_path);
    if (error || !data || data.size > MAX_IMAGE_BYTES) {
      notSeen.push(item.id);
      continue;
    }
    images.push({
      mediaType,
      base64: Buffer.from(await data.arrayBuffer()).toString("base64"),
      label: `${item.note || "no caption"}${item.taken_on ? `, taken on ${item.taken_on}` : ""}`,
    });
  }
  const result = await checkProof(
    {
      ...ctx,
      proof: ctx.proof.map(({ storage_path: _p, ...rest }) => ({ ...rest, shown_above: !notSeen.includes(rest.id) && rest.kind === "photo" })),
    },
    images,
  );
  await sys("system_record_check", {
    p_deal: dealId, p_kind: "proof", p_result: result.result, p_reason: result.reason, p_model: result.model,
  });
}

async function payment(paymentId: string) {
  return sys<PaymentRow>("system_payment", { p_payment: paymentId });
}

export async function runRelease(paymentId: string) {
  const p = await payment(paymentId);
  if (!p || p.status !== "releasing") return;
  try {
    const ref = await payOut(p);
    await sys("system_finish_release", { p_payment: paymentId, p_payout_ref: ref });
  } catch (err) {
    const note = err instanceof PayoutNotReady ? err.message : "The payout didn't go through yet; it will be retried.";
    console.error("Payout failed", paymentId, err instanceof Error ? err.message : err);
    await sys("system_note_payment", { p_payment: paymentId, p_note: note });
  }
}

export async function runRefund(paymentId: string) {
  const p = await payment(paymentId);
  if (!p || (p.status !== "refunding" && p.status !== "duplicate")) return;
  try {
    const ref = await refund(p);
    await sys("system_finish_refund", { p_payment: paymentId, p_refund_ref: ref });
  } catch (err) {
    console.error("Refund failed", paymentId, err instanceof Error ? err.message : err);
    await sys("system_note_payment", { p_payment: paymentId, p_note: "The refund didn't go through yet; it will be retried." });
  }
}

export async function releaseIfWindowEnded(dealId: string) {
  try {
    const { payment_id } = await sys<{ payment_id: string }>("system_begin_release", { p_deal: dealId, p_actor: null });
    await runRelease(payment_id);
  } catch {
    // Not due yet, or already started by someone else.
  }
}

// After the provider confirms money, continue: check the deal, or refund an extra payment.
export async function afterConfirmation(outcome: { outcome: string; deal_id?: string; payment_id?: string }) {
  if (outcome.outcome === "held" && outcome.deal_id) await runDealCheck(outcome.deal_id);
  if (outcome.outcome === "refund_needed" && outcome.payment_id) await runRefund(outcome.payment_id);
}

export async function confirmPayment(ref: string, paymentRef: string, amountCents: number, currency: string) {
  return sys<{ outcome: string; deal_id?: string; payment_id?: string }>("system_confirm_payment", {
    p_provider_ref: ref, p_provider_payment_ref: paymentRef, p_amount_cents: amountCents, p_currency: currency,
  });
}

// For pending provider checkouts: ask the provider, and record what it says.
export async function syncPendingPayment(p: { provider: string; provider_ref: string; status: string }) {
  if (p.status !== "pending" || p.provider !== "stripe") return null;
  const found = await lookupCheckout(p);
  if (found.state === "paid") {
    const outcome = await confirmPayment(p.provider_ref, found.paymentRef, found.amountCents, found.currency);
    await afterConfirmation(outcome);
    return outcome;
  }
  if (found.state === "failed" || found.state === "cancelled") {
    await sys("system_fail_payment", { p_provider_ref: p.provider_ref, p_status: found.state, p_note: found.note });
  }
  return null;
}

// Re-runs a check that never finished (the first try runs right after the response and can be cut off).
export async function retryStuckCheck(dealId: string, kind: "deal" | "proof", reader: SupabaseClient | null) {
  try {
    const claimed = await sys<boolean>("system_claim_retry", { p_deal: dealId });
    if (!claimed) return;
    if (kind === "deal") await runDealCheck(dealId);
    else await runProofCheck(dealId, reader);
  } catch (e) {
    console.error("retry check", dealId, e instanceof Error ? e.message : e);
  }
}

// Daily sweep (and a catch-up on page views): finish anything left half-done.
export async function sweep() {
  const due = await sys<{
    release_due: string[]; releasing: string[]; refunding: string[]; deal_checks: string[]; proof_checks: string[];
  }>("system_due_work", {});
  for (const id of due.deal_checks) await retryStuckCheck(id, "deal", null);
  // No signed-in reader here, so photos can't be fetched: the AI sees text only, and anything
  // it can't confirm goes to a person.
  for (const id of due.proof_checks) await retryStuckCheck(id, "proof", null);
  for (const id of due.release_due) await releaseIfWindowEnded(id);
  for (const id of due.releasing) await runRelease(id);
  for (const id of due.refunding) await runRefund(id);
  return due;
}
