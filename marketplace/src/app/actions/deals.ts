"use server";
import { after } from "next/server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient, getMe } from "@/lib/supabase/server";
import { sys } from "@/lib/system";
import { friendlyError } from "@/lib/errors";
import { toCents } from "@/lib/format";
import { createCheckout, expireCheckout, providerName } from "@/lib/payments/provider";
import { afterConfirmation, confirmPayment, runProofCheck, runRefund, runRelease } from "@/lib/settle";
import { sessionReader } from "@/lib/session-reader";
import type { ActionState } from "@/components/forms";

const str = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim() : "");
const done = (dealId: string) => revalidatePath(`/deals/${dealId}`);

async function origin() {
  const h = await headers();
  const proto = h.get("x-forwarded-proto") ?? "https";
  const host = h.get("x-forwarded-host") ?? h.get("host");
  return host ? `${proto}://${host}` : "";
}

export async function updateTerms(dealId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const terms = str(fd.get("terms"));
  const price = toCents(fd.get("price"));
  if (!terms || terms.length > 5000) return { error: "Write the terms (up to 5000 characters)." };
  if (!price) return { error: "Enter a price (numbers only)." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_deal_terms", { p_deal: dealId, p_terms: terms, p_price_cents: price });
  if (error) return { error: friendlyError(error) };
  done(dealId);
  return { ok: "Terms updated. Both of you need to agree again." };
}

export async function agreeTerms(dealId: string, version: number, _prev: ActionState, _fd: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("agree_deal_terms", { p_deal: dealId, p_terms_version: version });
  if (error) return { error: friendlyError(error) };
  done(dealId);
  return { ok: data === "awaiting_payment" ? "You both agreed. The buyer can now pay." : "You agreed. Waiting for the other side." };
}

export async function cancelDeal(dealId: string, _prev: ActionState, _fd: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const { data: pending } = await supabase.from("payments").select("provider_ref").eq("deal_id", dealId).eq("status", "pending");
  const { error } = await supabase.rpc("cancel_deal", { p_deal: dealId });
  if (error) return { error: friendlyError(error) };
  for (const p of pending ?? []) await expireCheckout(p.provider_ref as string);
  done(dealId);
  return { ok: "Deal cancelled. Nobody was charged." };
}

// The buyer pays in full. The provider confirms the money; only then does the deal move on.
export async function startPayment(dealId: string, _prev: ActionState, _fd: FormData): Promise<ActionState> {
  const me = await getMe();
  if (!me) return { error: "Please sign in." };
  const supabase = await createClient();
  const { data: deal } = await supabase.from("deals").select("id, buyer_id, stage, title, price_cents, currency").eq("id", dealId).maybeSingle();
  if (!deal) return { error: "Deal not found." };
  if (deal.buyer_id !== me.id) return { error: "Only the buyer pays." };
  if (deal.stage !== "awaiting_payment") return { error: "This deal isn't waiting for payment." };

  let checkout: { ref: string; url: string };
  try {
    checkout = await createCheckout({
      dealId, title: deal.title as string, amountCents: Number(deal.price_cents), currency: deal.currency as string, origin: await origin(),
    });
  } catch (e) {
    console.error("checkout", e);
    return { error: "The payment provider couldn't start a checkout. Please try again in a minute." };
  }
  try {
    await sys("system_create_payment", { p_deal: dealId, p_buyer: me.id, p_provider: providerName(), p_provider_ref: checkout.ref });
  } catch (e) {
    await expireCheckout(checkout.ref);
    return { error: e instanceof Error ? e.message : "Couldn't start the payment." };
  }
  redirect(checkout.url);
}

// Test provider only: stands in for the provider's checkout page and its confirmation.
export async function sandboxCheckout(ref: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  if (providerName() !== "sandbox") return { error: "Test payments are switched off." };
  const me = await getMe();
  if (!me) return { error: "Please sign in." };
  const supabase = await createClient();
  const { data: pay } = await supabase.from("payments").select("id, deal_id, status, amount_cents, currency, provider").eq("provider_ref", ref).maybeSingle();
  if (!pay || pay.provider !== "sandbox") return { error: "Checkout not found." };
  const { data: deal } = await supabase.from("deals").select("buyer_id").eq("id", pay.deal_id).single();
  if (deal?.buyer_id !== me.id) return { error: "Only the buyer can pay." };
  if (pay.status !== "pending") redirect(`/deals/${pay.deal_id}`);

  const outcome = str(fd.get("outcome"));
  if (outcome === "succeed") {
    const result = await confirmPayment(ref, `sandbox_pi_${pay.id}`, Number(pay.amount_cents), pay.currency as string);
    after(() => afterConfirmation(result));
  } else if (outcome === "fail" || outcome === "cancel") {
    await sys("system_fail_payment", {
      p_provider_ref: ref,
      p_status: outcome === "fail" ? "failed" : "cancelled",
      p_note: outcome === "fail" ? "Test card declined" : "Buyer cancelled the checkout",
    });
  } else {
    return { error: "Choose an outcome." };
  }
  redirect(`/deals/${pay.deal_id}`);
}

type ProofItem = { kind: "photo" | "video" | "link"; path?: string; url?: string; note?: string; taken_on?: string };

function cleanItems(dealId: string, items: unknown): ProofItem[] | string {
  if (!Array.isArray(items) || items.length > 12) return "Send between 1 and 12 items.";
  const out: ProofItem[] = [];
  for (const raw of items) {
    const it = raw as ProofItem;
    const note = typeof it.note === "string" ? it.note.slice(0, 1000) : "";
    const taken_on = typeof it.taken_on === "string" && /^\d{4}-\d{2}-\d{2}$/.test(it.taken_on) ? it.taken_on : undefined;
    if ((it.kind === "photo" || it.kind === "video") && typeof it.path === "string" && it.path.startsWith(`${dealId}/`)) {
      out.push({ kind: it.kind, path: it.path, note, taken_on });
    } else if (it.kind === "link" && typeof it.url === "string" && /^https?:\/\/\S+$/.test(it.url) && it.url.length <= 1000) {
      out.push({ kind: "link", url: it.url, note, taken_on });
    } else {
      return "One of the proof items isn't valid. Links must start with http:// or https://.";
    }
  }
  return out;
}

export async function submitProof(dealId: string, items: unknown, note: string): Promise<ActionState> {
  const clean = cleanItems(dealId, items);
  if (typeof clean === "string") return { error: clean };
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_proof", { p_deal: dealId, p_items: clean, p_note: String(note ?? "").slice(0, 1000) });
  if (error) return { error: friendlyError(error) };
  const reader = await sessionReader();
  after(() => runProofCheck(dealId, reader));
  done(dealId);
  return { ok: "Proof sent. The AI is comparing it with the terms; this usually takes under a minute." };
}

export async function addProof(dealId: string, items: unknown): Promise<ActionState> {
  const clean = cleanItems(dealId, items);
  if (typeof clean === "string") return { error: clean };
  if (!clean.length) return { error: "Add at least one item." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_proof", { p_deal: dealId, p_items: clean });
  if (error) return { error: friendlyError(error) };
  done(dealId);
  return { ok: "Added for the reviewer." };
}

export async function raiseProblem(dealId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const reason = str(fd.get("reason"));
  if (reason.length < 5) return { error: "Please say what the problem is." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("raise_problem", { p_deal: dealId, p_reason: reason.slice(0, 2000) });
  if (error) return { error: friendlyError(error) };
  done(dealId);
  return { ok: "Thanks. The money stays held and a person will decide." };
}

export async function approveWork(dealId: string, _prev: ActionState, _fd: FormData): Promise<ActionState> {
  const me = await getMe();
  if (!me) return { error: "Please sign in." };
  let paymentId: string;
  try {
    ({ payment_id: paymentId } = await sys<{ payment_id: string }>("system_begin_release", { p_deal: dealId, p_actor: me.id }));
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't approve right now." };
  }
  await runRelease(paymentId);
  done(dealId);
  return { ok: "Thanks! The seller is being paid." };
}

export async function leaveReview(dealId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const rating = Number(fd.get("rating"));
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { error: "Choose 1 to 5 stars." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("leave_review", { p_deal: dealId, p_rating: rating, p_comment: str(fd.get("comment")).slice(0, 2000) });
  if (error) return { error: friendlyError(error) };
  done(dealId);
  return { ok: "Review saved. Thank you!" };
}

export async function sendMessage(dealId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const body = str(fd.get("body"));
  if (!body) return { error: "Write a message first." };
  if (body.length > 4000) return { error: "Messages can be up to 4000 characters." };
  const supabase = await createClient();
  const { error } = await supabase.from("messages").insert({ deal_id: dealId, body });
  if (error) return { error: friendlyError(error) };
  done(dealId);
  return { ok: "Sent." };
}

// Review desk. The database checks again that this person is staff.
export async function staffDecide(checkId: string, dealId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const me = await getMe();
  if (!me?.is_staff) return { error: "Only staff can decide cases." };
  const action = str(fd.get("action"));
  const note = str(fd.get("note"));
  if (!["approve", "more_info", "refund"].includes(action)) return { error: "Choose approve, ask for more, or refund." };
  if (note.length < 3) return { error: "Write why: it's saved with your decision and shown to both sides." };
  let next: { next: string; payment_id?: string };
  try {
    next = await sys("system_staff_decide", { p_staff: me.id, p_check: checkId, p_action: action, p_note: note.slice(0, 2000) });
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't save the decision." };
  }
  if (next.next === "release" && next.payment_id) await runRelease(next.payment_id);
  if (next.next === "refund" && next.payment_id) await runRefund(next.payment_id);
  revalidatePath("/review");
  done(dealId);
  redirect(`/review?decided=${action}`);
}

export async function setVerified(userId: string, verified: boolean, _prev: ActionState, _fd: FormData): Promise<ActionState> {
  const me = await getMe();
  if (!me?.is_staff) return { error: "Only staff can verify accounts." };
  try {
    await sys("system_set_verified", { p_staff: me.id, p_user: userId, p_verified: verified });
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't update." };
  }
  revalidatePath("/review", "layout");
  return { ok: verified ? "Marked as verified." : "Verification removed." };
}
