// Runs against a real Supabase project to prove the database rules hold.
// Needs: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, APP_SYSTEM_SECRET and four test accounts
// (TEST_PASSWORD, emails test-alice/bob/carol/staff@kazitest.dev). Skipped when they are missing.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const secret = process.env.APP_SYSTEM_SECRET;
const password = process.env.TEST_PASSWORD;
const enabled = Boolean(url && key && secret && password);

type Who = { db: SupabaseClient; id: string };

async function signIn(email: string): Promise<Who> {
  const db = createClient(url!, key!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.auth.signInWithPassword({ email, password: password! });
  if (error) throw error;
  return { db, id: data.user.id };
}

const anon = () => createClient(url!, key!, { auth: { persistSession: false } });

async function sys<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await anon().rpc(fn, { p_secret: secret, ...args });
  if (error) throw new Error(error.message);
  return data as T;
}

async function rpc<T = unknown>(who: Who, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await who.db.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

async function stage(who: Who, dealId: string) {
  const { data, error } = await who.db.from("deals").select("stage").eq("id", dealId).single();
  if (error) throw error;
  return data.stage as string;
}

async function postListing(who: Who, kind: "need" | "offer", title: string) {
  const { data, error } = await who.db
    .from("listings")
    .insert({
      kind,
      category: "ad_space",
      subcategory: "bus",
      title,
      description: "Integration test listing, please ignore.",
      city: "Nairobi",
      price_cents: 500000,
    })
    .select("id, currency, owner_id")
    .single();
  if (error) throw error;
  return data;
}

async function makePaidDeal(poster: Who, applicant: Who, kind: "need" | "offer") {
  const listing = await postListing(poster, kind, `Test ${kind} ${Date.now()}`);
  const appId = await rpc<string>(applicant, "apply_to_listing", {
    p_listing: listing.id, p_message: "I can do this", p_price_cents: 400000,
  });
  const dealId = await rpc<string>(poster, "accept_application", { p_application: appId });
  const { data: deal } = await poster.db.from("deals").select("*").eq("id", dealId).single();
  await rpc(poster, "agree_deal_terms", { p_deal: dealId, p_terms_version: deal.terms_version });
  await rpc(applicant, "agree_deal_terms", { p_deal: dealId, p_terms_version: deal.terms_version });
  const buyer = deal.buyer_id === poster.id ? poster : applicant;
  const ref = `test_${crypto.randomUUID()}`;
  await sys("system_create_payment", { p_deal: dealId, p_buyer: buyer.id, p_provider: "sandbox", p_provider_ref: ref });
  const confirmed = await sys<{ outcome: string }>("system_confirm_payment", {
    p_provider_ref: ref, p_provider_payment_ref: `pi_${ref}`, p_amount_cents: 400000, p_currency: listing.currency,
  });
  expect(confirmed.outcome).toBe("held");
  return { dealId, deal, buyer, seller: buyer === poster ? applicant : poster, ref, currency: listing.currency as string };
}

describe.skipIf(!enabled)("database rules", () => {
  let alice: Who, bob: Who, carol: Who, staff: Who;

  beforeAll(async () => {
    [alice, bob, carol, staff] = await Promise.all([
      signIn("test-alice@kazitest.dev"),
      signIn("test-bob@kazitest.dev"),
      signIn("test-carol@kazitest.dev"),
      signIn("test-staff@kazitest.dev"),
    ]);
  });

  it("lets people edit only their own profile, and never their verified or staff flag", async () => {
    const own = await alice.db.from("profiles").update({ bio: "Alice's bio" }).eq("id", alice.id).select();
    expect(own.error).toBeNull();
    expect(own.data).toHaveLength(1);

    const other = await alice.db.from("profiles").update({ bio: "hacked" }).eq("id", bob.id).select();
    expect(other.data ?? []).toHaveLength(0);
    const { data: bobNow } = await alice.db.from("profiles").select("bio").eq("id", bob.id).single();
    expect(bobNow?.bio).not.toBe("hacked");

    const flag = await alice.db.from("profiles").update({ is_verified: true }).eq("id", alice.id);
    expect(flag.error).not.toBeNull();
    const staffFlag = await alice.db.from("profiles").update({ is_staff: true }).eq("id", alice.id);
    expect(staffFlag.error).not.toBeNull();
  });

  it("keeps private tables closed to visitors who aren't signed in", async () => {
    for (const table of ["deals", "payments", "checks", "messages", "applications", "proof"]) {
      const { data } = await anon().from(table).select("*").limit(1);
      expect(data ?? []).toHaveLength(0);
    }
    const listings = await anon().from("listings").select("id").limit(1);
    expect(listings.data?.length).toBe(1);
  });

  it("refuses system functions without the secret", async () => {
    const { error } = await anon().rpc("system_due_work", { p_secret: "x".repeat(64) });
    expect(error?.message).toMatch(/Not allowed/);
    const { error: e2 } = await alice.db.rpc("system_confirm_payment", {
      p_secret: "wrong-secret-wrong-secret-wrong-secret", p_provider_ref: "x", p_provider_payment_ref: "x",
      p_amount_cents: 1, p_currency: "KES",
    });
    expect(e2?.message).toMatch(/Not allowed/);
  });

  it("can't post as someone else, apply to a sample, or apply to your own listing", async () => {
    const fake = await alice.db.from("listings").insert({
      owner_id: bob.id, kind: "need", category: "people", subcategory: "actor",
      title: "Fake", description: "Trying to post as Bob", city: "Nairobi", price_cents: 100,
    });
    expect(fake.error).not.toBeNull();

    const { data: sample } = await alice.db.from("listings").select("id").eq("is_sample", true).limit(1).single();
    await expect(rpc(alice, "apply_to_listing", { p_listing: sample!.id, p_message: "hi", p_price_cents: 100 }))
      .rejects.toThrow(/sample/);

    const mine = await postListing(alice, "offer", "Own listing test");
    await expect(rpc(alice, "apply_to_listing", { p_listing: mine.id, p_message: "hi", p_price_cents: 100 }))
      .rejects.toThrow(/own listing/);
  });

  it("works out buyer and seller for a need and for an offer", async () => {
    const need = await postListing(alice, "need", "Need test");
    const a1 = await rpc<string>(bob, "apply_to_listing", { p_listing: need.id, p_message: "Me", p_price_cents: 300000 });
    await expect(rpc(bob, "accept_application", { p_application: a1 })).rejects.toThrow(/Only the poster/);
    const d1 = await rpc<string>(alice, "accept_application", { p_application: a1 });
    const { data: deal1 } = await alice.db.from("deals").select("buyer_id, seller_id, price_cents").eq("id", d1).single();
    expect(deal1).toMatchObject({ buyer_id: alice.id, seller_id: bob.id, price_cents: 300000 });

    const offer = await postListing(alice, "offer", "Offer test");
    const a2 = await rpc<string>(bob, "apply_to_listing", { p_listing: offer.id, p_message: "Me", p_price_cents: 300000 });
    const d2 = await rpc<string>(alice, "accept_application", { p_application: a2 });
    const { data: deal2 } = await bob.db.from("deals").select("buyer_id, seller_id").eq("id", d2).single();
    expect(deal2).toMatchObject({ buyer_id: bob.id, seller_id: alice.id });

    // Carol isn't part of either deal and sees nothing.
    const { data: carolSees } = await carol.db.from("deals").select("id").in("id", [d1, d2]);
    expect(carolSees).toHaveLength(0);
  });

  it("needs both sides to agree the same terms, and resets agreement when terms change", async () => {
    const need = await postListing(alice, "need", "Terms test");
    const app = await rpc<string>(bob, "apply_to_listing", { p_listing: need.id, p_message: "Me", p_price_cents: 300000 });
    const dealId = await rpc<string>(alice, "accept_application", { p_application: app });
    expect(await rpc(alice, "agree_deal_terms", { p_deal: dealId, p_terms_version: 1 })).toBe("agreeing");
    await rpc(bob, "update_deal_terms", { p_deal: dealId, p_terms: "New terms", p_price_cents: 350000 });
    // Bob's agreement on the old version must fail.
    await expect(rpc(bob, "agree_deal_terms", { p_deal: dealId, p_terms_version: 1 })).rejects.toThrow(/changed/);
    expect(await rpc(bob, "agree_deal_terms", { p_deal: dealId, p_terms_version: 2 })).toBe("agreeing");
    expect(await rpc(alice, "agree_deal_terms", { p_deal: dealId, p_terms_version: 2 })).toBe("awaiting_payment");
    const { data } = await alice.db.from("deals").select("fee_cents, price_cents").eq("id", dealId).single();
    expect(data).toMatchObject({ price_cents: 350000, fee_cents: 35000 });
    await expect(rpc(alice, "update_deal_terms", { p_deal: dealId, p_terms: "x", p_price_cents: 1 }))
      .rejects.toThrow(/before both sides agree/);
  });

  it("never lets an unpaid deal start work, and handles failed, cancelled and repeated payments", async () => {
    const need = await postListing(alice, "need", "Unpaid test");
    const app = await rpc<string>(bob, "apply_to_listing", { p_listing: need.id, p_message: "Me", p_price_cents: 200000 });
    const dealId = await rpc<string>(alice, "accept_application", { p_application: app });
    await rpc(alice, "agree_deal_terms", { p_deal: dealId, p_terms_version: 1 });
    await rpc(bob, "agree_deal_terms", { p_deal: dealId, p_terms_version: 1 });

    // A pass from the AI does nothing while the deal is unpaid.
    const early = await sys<{ applied: boolean }>("system_record_check", {
      p_deal: dealId, p_kind: "deal", p_result: "pass", p_reason: "fine", p_model: "test",
    });
    expect(early.applied).toBe(false);
    await expect(rpc(bob, "submit_proof", { p_deal: dealId, p_items: [{ kind: "link", url: "https://x.y" }], p_note: "" }))
      .rejects.toThrow(/in progress/);
    // Only the buyer can open a payment.
    await expect(sys("system_create_payment", { p_deal: dealId, p_buyer: bob.id, p_provider: "sandbox", p_provider_ref: `t_${crypto.randomUUID()}` }))
      .rejects.toThrow(/Only the buyer/);

    const failRef = `t_${crypto.randomUUID()}`;
    await sys("system_create_payment", { p_deal: dealId, p_buyer: alice.id, p_provider: "sandbox", p_provider_ref: failRef });
    expect((await sys<{ outcome: string }>("system_fail_payment", { p_provider_ref: failRef, p_status: "failed", p_note: "card declined" })).outcome).toBe("failed");
    expect(await stage(alice, dealId)).toBe("awaiting_payment");

    const cancelRef = `t_${crypto.randomUUID()}`;
    await sys("system_create_payment", { p_deal: dealId, p_buyer: alice.id, p_provider: "sandbox", p_provider_ref: cancelRef });
    await sys("system_fail_payment", { p_provider_ref: cancelRef, p_status: "cancelled", p_note: "buyer cancelled" });
    expect(await stage(alice, dealId)).toBe("awaiting_payment");

    // Wrong amount is never accepted.
    const wrongRef = `t_${crypto.randomUUID()}`;
    await sys("system_create_payment", { p_deal: dealId, p_buyer: alice.id, p_provider: "sandbox", p_provider_ref: wrongRef });
    const wrong = await sys<{ outcome: string }>("system_confirm_payment", {
      p_provider_ref: wrongRef, p_provider_payment_ref: "pi_w", p_amount_cents: 100, p_currency: "KES",
    });
    expect(wrong.outcome).toBe("refund_needed");
    expect(await stage(alice, dealId)).toBe("awaiting_payment");

    // Two checkouts both paid: the first holds, the second is refunded.
    const r1 = `t_${crypto.randomUUID()}`, r2 = `t_${crypto.randomUUID()}`;
    await sys("system_create_payment", { p_deal: dealId, p_buyer: alice.id, p_provider: "sandbox", p_provider_ref: r1 });
    await sys("system_create_payment", { p_deal: dealId, p_buyer: alice.id, p_provider: "sandbox", p_provider_ref: r2 });
    const c1 = await sys<{ outcome: string }>("system_confirm_payment", { p_provider_ref: r1, p_provider_payment_ref: "pi1", p_amount_cents: 200000, p_currency: "KES" });
    const again = await sys<{ outcome: string }>("system_confirm_payment", { p_provider_ref: r1, p_provider_payment_ref: "pi1", p_amount_cents: 200000, p_currency: "KES" });
    const c2 = await sys<{ outcome: string }>("system_confirm_payment", { p_provider_ref: r2, p_provider_payment_ref: "pi2", p_amount_cents: 200000, p_currency: "KES" });
    expect([c1.outcome, again.outcome, c2.outcome]).toEqual(["held", "already", "refund_needed"]);
    expect(await stage(alice, dealId)).toBe("checking");
    // The seller sees the payment is secured.
    const { data: pays } = await bob.db.from("payments").select("status").eq("deal_id", dealId).eq("status", "held");
    expect(pays).toHaveLength(1);
    // Paid deals can't be cancelled.
    await expect(rpc(alice, "cancel_deal", { p_deal: dealId })).rejects.toThrow(/can't be cancelled/);
  });

  it("starts work only after the deal check, and pays the seller once after good proof", async () => {
    const { dealId, buyer, seller } = await makePaidDeal(alice, bob, "need");
    await sys("system_record_check", { p_deal: dealId, p_kind: "deal", p_result: "pass", p_reason: "Looks normal", p_model: "test" });
    expect(await stage(buyer, dealId)).toBe("in_progress");

    await expect(rpc(buyer, "submit_proof", { p_deal: dealId, p_items: [{ kind: "link", url: "https://example.com/p" }], p_note: "" }))
      .rejects.toThrow(/Only the seller/);
    await rpc(seller, "submit_proof", { p_deal: dealId, p_items: [{ kind: "link", url: "https://example.com/p", taken_on: "2026-12-20" }], p_note: "Done" });
    expect(await stage(buyer, dealId)).toBe("proof_checking");
    await sys("system_record_check", { p_deal: dealId, p_kind: "proof", p_result: "pass", p_reason: "Matches", p_model: "test" });
    expect(await stage(buyer, dealId)).toBe("proof_submitted");

    // Nobody else can approve early, and the window hasn't ended for the sweep.
    await expect(sys("system_begin_release", { p_deal: dealId, p_actor: seller.id })).rejects.toThrow(/Only the buyer/);
    await expect(sys("system_begin_release", { p_deal: dealId, p_actor: null })).rejects.toThrow(/hasn't ended/);

    const rel = await sys<{ payment_id: string }>("system_begin_release", { p_deal: dealId, p_actor: buyer.id });
    await expect(sys("system_begin_release", { p_deal: dealId, p_actor: buyer.id })).rejects.toThrow();
    await sys("system_finish_release", { p_payment: rel.payment_id, p_payout_ref: "tr_1" });
    await sys("system_finish_release", { p_payment: rel.payment_id, p_payout_ref: "tr_2" });
    const pay = await sys<{ status: string; payout_ref: string; payout_cents: number; fee_cents: number }>("system_payment", { p_payment: rel.payment_id });
    expect(pay).toMatchObject({ status: "paid_out", payout_ref: "tr_1", payout_cents: 360000, fee_cents: 40000 });
    expect(await stage(buyer, dealId)).toBe("completed");

    // Reviews: only the two people, once each.
    await rpc(buyer, "leave_review", { p_deal: dealId, p_rating: 5, p_comment: "Great" });
    await expect(rpc(buyer, "leave_review", { p_deal: dealId, p_rating: 4, p_comment: "Again" })).rejects.toThrow(/already/);
    await expect(rpc(carol, "leave_review", { p_deal: dealId, p_rating: 1, p_comment: "x" })).rejects.toThrow(/not found/);
    await rpc(seller, "leave_review", { p_deal: dealId, p_rating: 4, p_comment: "Paid fast" });
  });

  it("sends unsure checks to a person, who can approve or refund, and records who decided", async () => {
    // Deal check unsure -> staff approves -> work starts.
    const one = await makePaidDeal(bob, carol, "offer");
    await sys("system_record_check", { p_deal: one.dealId, p_kind: "deal", p_result: "needs_review", p_reason: "New account", p_model: "test" });
    expect(await stage(one.buyer, one.dealId)).toBe("in_review");
    const { data: case1 } = await staff.db.from("checks").select("id").eq("deal_id", one.dealId).eq("status", "open").single();
    await expect(sys("system_staff_decide", { p_staff: bob.id, p_check: case1!.id, p_action: "approve", p_note: "ok" }))
      .rejects.toThrow(/Only staff/);
    await sys("system_staff_decide", { p_staff: staff.id, p_check: case1!.id, p_action: "more_info", p_note: "Please confirm the bus route" });
    expect(await stage(one.buyer, one.dealId)).toBe("in_review");
    await sys("system_staff_decide", { p_staff: staff.id, p_check: case1!.id, p_action: "approve", p_note: "Route confirmed" });
    expect(await stage(one.buyer, one.dealId)).toBe("in_progress");
    const { data: actions } = await staff.db.from("review_actions").select("action, staff_id").eq("check_id", case1!.id);
    expect(actions).toHaveLength(2);
    expect(actions!.every((a) => a.staff_id === staff.id)).toBe(true);
    // Non-staff can't read the review log.
    const { data: hidden } = await bob.db.from("review_actions").select("id").eq("check_id", case1!.id);
    expect(hidden).toHaveLength(0);

    // Buyer disputes finished work -> staff refunds.
    await rpc(one.seller, "submit_proof", { p_deal: one.dealId, p_items: [{ kind: "link", url: "https://example.com/bus" }], p_note: "" });
    await sys("system_record_check", { p_deal: one.dealId, p_kind: "proof", p_result: "pass", p_reason: "Matches", p_model: "test" });
    await rpc(one.buyer, "raise_problem", { p_deal: one.dealId, p_reason: "The advert was never put up" });
    expect(await stage(one.buyer, one.dealId)).toBe("in_review");
    await expect(sys("system_begin_release", { p_deal: one.dealId, p_actor: one.buyer.id })).rejects.toThrow();
    const { data: case2 } = await staff.db.from("checks").select("id, kind").eq("deal_id", one.dealId).eq("status", "open").single();
    expect(case2!.kind).toBe("dispute");
    const decided = await sys<{ next: string; payment_id: string }>("system_staff_decide", {
      p_staff: staff.id, p_check: case2!.id, p_action: "refund", p_note: "No proof the advert went up",
    });
    expect(decided.next).toBe("refund");
    await sys("system_finish_refund", { p_payment: decided.payment_id, p_refund_ref: "re_1" });
    expect(await stage(one.buyer, one.dealId)).toBe("refunded");
    await expect(rpc(one.buyer, "leave_review", { p_deal: one.dealId, p_rating: 1, p_comment: "x" })).rejects.toThrow(/completed/);

    // Poor proof stays on hold until a person decides; a disputed deal can also be approved and paid.
    const two = await makePaidDeal(alice, carol, "need");
    await sys("system_record_check", { p_deal: two.dealId, p_kind: "deal", p_result: "pass", p_reason: "ok", p_model: "test" });
    await rpc(two.seller, "submit_proof", { p_deal: two.dealId, p_items: [{ kind: "link", url: "https://example.com/blurry" }], p_note: "" });
    await sys("system_record_check", { p_deal: two.dealId, p_kind: "proof", p_result: "needs_review", p_reason: "Photo is unclear", p_model: "test" });
    expect(await stage(two.buyer, two.dealId)).toBe("in_review");
    const { data: c3 } = await staff.db.from("checks").select("id").eq("deal_id", two.dealId).eq("status", "open").single();
    await sys("system_staff_decide", { p_staff: staff.id, p_check: c3!.id, p_action: "approve", p_note: "Clear enough" });
    expect(await stage(two.buyer, two.dealId)).toBe("proof_submitted");
    await rpc(two.buyer, "raise_problem", { p_deal: two.dealId, p_reason: "Wrong colours" });
    const { data: c4 } = await staff.db.from("checks").select("id").eq("deal_id", two.dealId).eq("status", "open").single();
    const ok = await sys<{ next: string; payment_id: string }>("system_staff_decide", {
      p_staff: staff.id, p_check: c4!.id, p_action: "approve", p_note: "Colours match the agreed design",
    });
    expect(ok.next).toBe("release");
    await sys("system_finish_release", { p_payment: ok.payment_id, p_payout_ref: "tr_x" });
    expect(await stage(two.buyer, two.dealId)).toBe("completed");
  });

  it("lets only the seller of an in-progress deal upload proof files, and only the parties read them", async () => {
    const { dealId, buyer, seller } = await makePaidDeal(alice, bob, "need");
    const blocked = await seller.db.storage.from("proof").upload(`${dealId}/early.png`, new Blob([new Uint8Array([1])], { type: "image/png" }));
    expect(blocked.error).not.toBeNull(); // still "checking"
    await sys("system_record_check", { p_deal: dealId, p_kind: "deal", p_result: "pass", p_reason: "ok", p_model: "test" });
    const up = await seller.db.storage.from("proof").upload(`${dealId}/proof.png`, new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" }));
    expect(up.error).toBeNull();
    const byBuyer = await buyer.db.storage.from("proof").upload(`${dealId}/buyer.png`, new Blob([new Uint8Array([1])], { type: "image/png" }));
    expect(byBuyer.error).not.toBeNull();
    expect((await buyer.db.storage.from("proof").createSignedUrl(`${dealId}/proof.png`, 60)).error).toBeNull();
    expect((await carol.db.storage.from("proof").createSignedUrl(`${dealId}/proof.png`, 60)).error).not.toBeNull();
    expect((await staff.db.storage.from("proof").createSignedUrl(`${dealId}/proof.png`, 60)).error).toBeNull();
  });
});
