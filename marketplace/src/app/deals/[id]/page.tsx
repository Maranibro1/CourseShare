import Link from "next/link";
import { after } from "next/server";
import { notFound, redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Avatar, Notice, StagePill, VerifiedBadge } from "@/components/ui";
import {
  agreeTerms, approveWork, cancelDeal, leaveReview, raiseProblem, sendMessage, startPayment, updateTerms,
} from "@/app/actions/deals";
import { PAID_STAGES } from "@/lib/constants";
import { formatDate, formatDateTime, money, timeLeft } from "@/lib/format";
import { providerName } from "@/lib/payments/provider";
import { releaseIfWindowEnded, retryStuckCheck, runRefund, runRelease, syncPendingPayment } from "@/lib/settle";
import { sessionReader } from "@/lib/session-reader";
import { createClient, getMe } from "@/lib/supabase/server";
import { PROFILE_LITE, type Check, type Deal, type Message, type Payment, type ProfileLite, type Proof } from "@/lib/types";
import { Progress } from "./Progress";
import { ProofUploader } from "./ProofUploader";

export const maxDuration = 120;
export const metadata = { title: "Deal" };

const CHECK_LABEL = { deal: "Deal check", proof: "Proof check", dispute: "Problem raised" } as const;

export default async function DealPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ paid?: string; cancelled?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const me = await getMe();
  if (!me) redirect(`/login?next=/deals/${id}`);
  const supabase = await createClient();

  const { data: dealRow } = await supabase.from("deals").select("*").eq("id", id).maybeSingle();
  if (!dealRow) notFound();
  let deal = dealRow as Deal;

  // Returning from the provider's checkout: ask the provider directly instead of waiting for its webhook.
  if (deal.stage === "awaiting_payment") {
    const { data: pending } = await supabase.from("payments").select("provider, provider_ref, status").eq("deal_id", id).eq("status", "pending");
    let changed = false;
    for (const p of pending ?? []) {
      const r = await syncPendingPayment(p as { provider: string; provider_ref: string; status: string }).catch(() => null);
      if (r) changed = true;
    }
    if (changed) {
      const { data: again } = await supabase.from("deals").select("*").eq("id", id).single();
      deal = again as Deal;
    }
  }

  const [people, listingRes, paymentsRes, checksRes, proofRes, messagesRes, reviewsRes, payoutRes] = await Promise.all([
    supabase.from("profiles").select(PROFILE_LITE).in("id", [deal.buyer_id, deal.seller_id]),
    supabase.from("listings").select("id, kind, category, title").eq("id", deal.listing_id).single(),
    supabase.from("payments").select("*").eq("deal_id", id).order("created_at"),
    supabase.from("checks").select("*").eq("deal_id", id).order("created_at"),
    supabase.from("proof").select("*").eq("deal_id", id).order("created_at"),
    supabase.from("messages").select("*").eq("deal_id", id).order("created_at"),
    supabase.from("reviews").select("reviewer_id, rating, comment, created_at").eq("deal_id", id),
    supabase.from("payout_accounts").select("payouts_ready").eq("user_id", me.id).maybeSingle(),
  ]);
  const byId = new Map(((people.data ?? []) as ProfileLite[]).map((p) => [p.id, p]));
  const buyer = byId.get(deal.buyer_id)!;
  const seller = byId.get(deal.seller_id)!;
  const listing = listingRes.data!;
  const payments = (paymentsRes.data ?? []) as Payment[];
  const checks = (checksRes.data ?? []) as Check[];
  const proof = (proofRes.data ?? []) as Proof[];
  const messages = (messagesRes.data ?? []) as Message[];
  const reviews = reviewsRes.data ?? [];

  const isBuyer = me.id === deal.buyer_id;
  const isSeller = me.id === deal.seller_id;
  const isParty = isBuyer || isSeller;
  const other = isBuyer ? seller : buyer;
  const live = payments.find((p) => ["held", "releasing", "paid_out", "refunding", "refunded"].includes(p.status));
  const openCase = checks.find((c) => c.status === "open");
  const stuckFor = Date.now() - new Date(deal.stage_changed_at).getTime();

  // Catch up on anything left half-done, after this page is sent.
  if ((deal.stage === "checking" || deal.stage === "proof_checking") && stuckFor > 120_000) {
    const reader = deal.stage === "proof_checking" ? await sessionReader() : null;
    after(() => retryStuckCheck(id, deal.stage === "checking" ? "deal" : "proof", reader));
  }
  if (deal.stage === "proof_submitted" && deal.objection_deadline && new Date(deal.objection_deadline) <= new Date()) {
    after(() => releaseIfWindowEnded(id));
  }
  for (const p of payments) {
    if (p.status === "releasing") after(() => runRelease(p.id));
    if (p.status === "refunding" || p.status === "duplicate") after(() => runRefund(p.id));
  }

  // Proof files are private: show them through short-lived links.
  const paths = proof.map((p) => p.storage_path).filter(Boolean) as string[];
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data } = await supabase.storage.from("proof").createSignedUrls(paths, 3600);
    for (const s of data ?? []) if (s.path && s.signedUrl) signed.set(s.path, s.signedUrl);
  }

  const payout = deal.price_cents - (deal.fee_cents || Math.round((deal.price_cents * deal.fee_bps) / 10000));
  const iAgreed = isBuyer ? deal.buyer_agreed_at : deal.seller_agreed_at;
  const theyAgreed = isBuyer ? deal.seller_agreed_at : deal.buyer_agreed_at;
  const myReview = reviews.find((r) => r.reviewer_id === me.id);
  const pendingPayment = payments.find((p) => p.status === "pending");

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <Link href={`/listings/${listing.id}`} className="text-sm font-bold text-orange-2">← Listing</Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <h1 className="font-display text-3xl font-extrabold leading-tight text-plum">{deal.title}</h1>
          <StagePill stage={deal.stage} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          {[{ p: buyer, role: "Buyer (pays)" }, { p: seller, role: "Seller (does the work)" }].map(({ p, role }) => (
            <Link key={p.id} href={`/u/${p.username}`} className="card flex items-center gap-2 p-3">
              <Avatar path={p.avatar_path} name={p.display_name} size={36} />
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold text-plum">{p.id === me.id ? "You" : p.display_name} <VerifiedBadge verified={p.is_verified} /></p>
                <p className="text-xs text-plum/60">{role}</p>
              </div>
            </Link>
          ))}
        </div>
        <div className="mt-4"><Progress stage={deal.stage} /></div>
      </div>

      {!isParty && me.is_staff && (
        <Notice tone="plum">You&apos;re viewing as staff. {openCase && <Link className="font-bold underline" href={`/review/${openCase.id}`}>Open the case</Link>}</Notice>
      )}
      {sp.cancelled && deal.stage === "awaiting_payment" && <Notice>The checkout was cancelled. Nothing was charged; you can try again.</Notice>}

      <NextStep deal={deal} isBuyer={isBuyer} isSeller={isSeller} other={other} openCase={openCase} pendingPayment={Boolean(pendingPayment)} paidFlag={Boolean(sp.paid)} />

      {/* Terms */}
      <section className="card p-5" aria-labelledby="terms-h">
        <h2 id="terms-h" className="font-display text-xl font-extrabold text-plum">Terms</h2>
        <p className="mt-2 whitespace-pre-line text-plum/85">{deal.terms}</p>
        <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
          <div className="rounded-2xl bg-cream p-3"><dt className="font-bold text-plum/60">Price</dt><dd className="font-display text-lg font-extrabold text-plum">{money(deal.price_cents, deal.currency)}</dd></div>
          <div className="rounded-2xl bg-cream p-3"><dt className="font-bold text-plum/60">Fee ({deal.fee_bps / 100}%)</dt><dd className="font-semibold text-plum">{money(deal.price_cents - payout, deal.currency)}</dd></div>
          <div className="rounded-2xl bg-cream p-3"><dt className="font-bold text-plum/60">Seller gets</dt><dd className="font-semibold text-plum">{money(payout, deal.currency)}</dd></div>
        </dl>
        <p className="mt-2 text-xs text-plum/55">The fee is only taken when the deal completes. If the buyer is refunded, no fee is charged.</p>
        {deal.stage === "agreeing" && isParty && (
          <div className="mt-5 space-y-4 border-t border-plum/10 pt-4">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span className={`chip ${deal.buyer_agreed_at ? "bg-emerald-600 text-white" : "bg-plum/10 text-plum/70"}`}>Buyer {deal.buyer_agreed_at ? "agreed ✓" : "hasn't agreed"}</span>
              <span className={`chip ${deal.seller_agreed_at ? "bg-emerald-600 text-white" : "bg-plum/10 text-plum/70"}`}>Seller {deal.seller_agreed_at ? "agreed ✓" : "hasn't agreed"}</span>
            </div>
            {!iAgreed ? (
              <ActionForm action={agreeTerms.bind(null, id, deal.terms_version)}>
                <SubmitButton className="btn-primary w-full sm:w-auto" pendingText="Saving…">Agree to these terms</SubmitButton>
                {isBuyer && <p className="hint">After you both agree, you pay {money(deal.price_cents, deal.currency)} in full. It&apos;s held until the work is proven.</p>}
              </ActionForm>
            ) : (
              <p className="text-sm font-semibold text-plum/70">You agreed. {theyAgreed ? "" : "Waiting for the other side."}</p>
            )}
            <details className="rounded-2xl bg-cream p-3">
              <summary className="cursor-pointer text-sm font-bold text-plum">Change the terms or price</summary>
              <ActionForm action={updateTerms.bind(null, id)} className="mt-3 space-y-3">
                <textarea name="terms" defaultValue={deal.terms} maxLength={5000} required className="field min-h-36" aria-label="Terms" />
                <input name="price" defaultValue={String(deal.price_cents / 100)} inputMode="decimal" required className="field" aria-label={`Price in ${deal.currency}`} />
                <SubmitButton className="btn-dark btn-sm">Save changes</SubmitButton>
                <p className="hint">Changing anything means both of you agree again.</p>
              </ActionForm>
            </details>
          </div>
        )}
        {(deal.stage === "agreeing" || deal.stage === "awaiting_payment") && isParty && (
          <ActionForm action={cancelDeal.bind(null, id)} className="mt-4">
            <SubmitButton className="btn-danger btn-sm" confirm="Cancel this deal? Nobody has paid yet, so nobody is charged.">Cancel deal</SubmitButton>
          </ActionForm>
        )}
      </section>

      {/* Payment */}
      {deal.stage !== "agreeing" && deal.stage !== "cancelled" && (
        <section className="card p-5" aria-labelledby="pay-h">
          <h2 id="pay-h" className="font-display text-xl font-extrabold text-plum">Payment</h2>
          {live ? (
            <PaymentStatus payment={live} isSeller={isSeller} />
          ) : deal.stage === "awaiting_payment" && isBuyer ? (
            <ActionForm action={startPayment.bind(null, id)} className="mt-3">
              <SubmitButton className="btn-primary w-full sm:w-auto" pendingText="Opening checkout…">Pay {money(deal.price_cents, deal.currency)}</SubmitButton>
              <p className="hint">
                {providerName() === "sandbox" ? "Test mode: you'll choose what happens on a test checkout page. No real money moves." : "You'll pay on Stripe's secure page (test mode). Card details never touch this app."}
              </p>
            </ActionForm>
          ) : (
            <p className="mt-2 text-plum/75">Waiting for the buyer to pay {money(deal.price_cents, deal.currency)}. Work doesn&apos;t start until the payment is confirmed.</p>
          )}
          {payments.filter((p) => p !== live).length > 0 && (
            <ul className="mt-3 space-y-1 text-sm text-plum/65">
              {payments.filter((p) => p !== live).map((p) => (
                <li key={p.id}>
                  {formatDateTime(p.created_at)}: {{
                    pending: "checkout opened, not paid yet", failed: "payment failed", cancelled: "checkout cancelled",
                    duplicate: "extra payment, being refunded", duplicate_refunded: "extra payment refunded",
                  }[p.status] ?? p.status}
                  {p.note && p.status !== "pending" ? ` (${p.note})` : ""}
                </li>
              ))}
            </ul>
          )}
          {isSeller && providerName() === "stripe" && PAID_STAGES.has(deal.stage) && !payoutRes.data?.payouts_ready && (
            <div className="mt-4"><Notice>To receive your payout, <a className="font-bold underline" href="/api/payouts/connect">set up payouts with Stripe</a>.</Notice></div>
          )}
        </section>
      )}

      {/* Checks */}
      {checks.length > 0 && (
        <section className="card p-5" aria-labelledby="checks-h">
          <h2 id="checks-h" className="font-display text-xl font-extrabold text-plum">Checks</h2>
          <ul className="mt-3 space-y-3">
            {checks.map((c) => (
              <li key={c.id} className="rounded-2xl bg-cream p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-plum">{CHECK_LABEL[c.kind]}</span>
                  <span className={`chip ${c.result === "pass" ? "bg-emerald-600 text-white" : "bg-orange text-white"}`}>
                    {c.result === "pass" ? "Passed" : c.status === "open" ? "A person is reviewing" : "Reviewed by a person"}
                  </span>
                  <span className="text-xs text-plum/50">{formatDateTime(c.created_at)}{c.source === "ai" ? " · AI" : ""}</span>
                </div>
                <p className="mt-1 text-plum/80">{c.reason}</p>
                {c.human_decision && (
                  <p className="mt-1 text-plum/80"><b>Decision:</b> {{ approved: "approved", more_info: "asked for more", refunded: "refunded" }[c.human_decision]}{c.decision_note ? `: ${c.decision_note}` : ""}</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Proof */}
      {(proof.length > 0 || (isSeller && (deal.stage === "in_progress" || deal.stage === "in_review"))) && (
        <section className="card p-5" aria-labelledby="proof-h">
          <h2 id="proof-h" className="font-display text-xl font-extrabold text-plum">Proof of work</h2>
          {proof.length > 0 && (
            <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {proof.map((p) => {
                const src = p.storage_path ? signed.get(p.storage_path) : null;
                return (
                  <li key={p.id} className="overflow-hidden rounded-2xl bg-cream text-sm">
                    {p.kind === "photo" && src && (
                      <a href={src} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={src} alt={p.note || "Proof photo"} className="aspect-square w-full object-cover" />
                      </a>
                    )}
                    {p.kind === "video" && src && <video src={src} controls preload="metadata" className="aspect-square w-full bg-black object-contain" />}
                    {p.kind === "link" && p.url && (
                      <a href={p.url} target="_blank" rel="noreferrer nofollow" className="flex aspect-square items-center justify-center break-all p-3 text-center font-bold text-orange-2 underline">{p.url}</a>
                    )}
                    <div className="p-2">
                      {p.note && <p className="text-plum/80">{p.note}</p>}
                      <p className="text-xs text-plum/55">{p.taken_on ? `Taken ${formatDate(p.taken_on)}` : `Added ${formatDate(p.created_at)}`}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {isSeller && deal.stage === "in_progress" && (
            <div className="mt-4"><ProofUploader dealId={id} mode="submit" adSpace={listing.category === "ad_space"} /></div>
          )}
          {isSeller && deal.stage === "in_review" && (
            <div className="mt-4"><ProofUploader dealId={id} mode="add" adSpace={listing.category === "ad_space"} /></div>
          )}
        </section>
      )}

      {/* Buyer decision after proof */}
      {deal.stage === "proof_submitted" && isBuyer && (
        <section className="card border-2 border-sun p-5">
          <h2 className="font-display text-xl font-extrabold text-plum">Is the work done?</h2>
          <p className="mt-1 text-plum/80">
            The proof matched the terms. You have <b>{timeLeft(deal.objection_deadline)}</b> to raise a problem. If you do nothing, the seller is paid automatically.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <ActionForm action={approveWork.bind(null, id)}>
              <SubmitButton className="btn-primary w-full" confirm="Pay the seller now? This can't be undone." pendingText="Paying…">Approve and pay seller</SubmitButton>
            </ActionForm>
            <ProblemForm dealId={id} />
          </div>
        </section>
      )}
      {isParty && ["in_progress", "proof_checking"].includes(deal.stage) && (
        <details className="card p-5">
          <summary className="cursor-pointer font-bold text-plum">Something wrong? Raise a problem</summary>
          <div className="mt-3"><ProblemForm dealId={id} /></div>
        </details>
      )}
      {isSeller && deal.stage === "proof_submitted" && (
        <details className="card p-5">
          <summary className="cursor-pointer font-bold text-plum">Something wrong? Raise a problem</summary>
          <div className="mt-3"><ProblemForm dealId={id} /></div>
        </details>
      )}

      {/* Reviews */}
      {deal.stage === "completed" && isParty && (
        <section className="card p-5" aria-labelledby="rev-h">
          <h2 id="rev-h" className="font-display text-xl font-extrabold text-plum">Reviews</h2>
          {myReview ? (
            <p className="mt-2 text-plum/80">You gave {other.display_name} {myReview.rating}★{myReview.comment ? `: “${myReview.comment}”` : "."}</p>
          ) : (
            <ActionForm action={leaveReview.bind(null, id)} className="mt-3 space-y-3">
              <fieldset>
                <legend className="label">How was working with {other.display_name}?</legend>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <label key={n} className="cursor-pointer">
                      <input type="radio" name="rating" value={n} required className="peer sr-only" />
                      <span className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-plum/15 font-bold text-plum peer-checked:border-orange peer-checked:bg-sun">{n}★</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <textarea name="comment" maxLength={2000} className="field min-h-20" placeholder="A few words for others (optional)" aria-label="Comment" />
              <SubmitButton className="btn-primary btn-sm">Save review</SubmitButton>
            </ActionForm>
          )}
          {reviews.filter((r) => r.reviewer_id !== me.id).map((r) => (
            <p key={r.reviewer_id} className="mt-3 rounded-2xl bg-cream p-3 text-sm text-plum/80">{other.display_name} gave you {r.rating}★{r.comment ? `: “${r.comment}”` : "."}</p>
          ))}
        </section>
      )}

      {/* Messages */}
      <section className="card p-5" aria-labelledby="msg-h">
        <h2 id="msg-h" className="font-display text-xl font-extrabold text-plum">Messages</h2>
        <ul className="mt-3 space-y-2">
          {messages.map((m) => {
            const mine = m.sender_id === me.id && m.kind === "user";
            const who = m.kind === "system" ? "Update" : m.kind === "staff" ? "Reviewer" : m.sender_id === deal.buyer_id ? buyer.display_name : seller.display_name;
            return (
              <li key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] rounded-3xl px-4 py-2.5 text-sm ${
                  m.kind === "system" ? "w-full max-w-full bg-plum/5 text-plum/80" : m.kind === "staff" ? "bg-sun/40 text-plum" : mine ? "bg-plum text-cream" : "bg-cream text-plum"}`}>
                  <p className={`text-xs font-bold ${mine ? "text-sun" : "text-plum/55"}`}>{mine ? "You" : who} · {formatDateTime(m.created_at)}</p>
                  <p className="whitespace-pre-line">{m.body}</p>
                </div>
              </li>
            );
          })}
        </ul>
        {isParty && (
          <ActionForm action={sendMessage.bind(null, id)} resetOnSuccess className="mt-4 flex gap-2">
            <textarea name="body" required maxLength={4000} rows={2} className="field flex-1" placeholder="Write a message…" aria-label="Message" />
            <SubmitButton className="btn-dark self-end">Send</SubmitButton>
          </ActionForm>
        )}
        <p className="mt-2 text-xs text-plum/50">Keep payments and contact inside the app: money paid outside can&apos;t be protected.</p>
      </section>
    </div>
  );
}

function ProblemForm({ dealId }: { dealId: string }) {
  return (
    <ActionForm action={raiseProblem.bind(null, dealId)} className="space-y-2">
      <textarea name="reason" required minLength={5} maxLength={2000} className="field min-h-20" placeholder="What's wrong? Be specific." aria-label="Describe the problem" />
      <SubmitButton className="btn-danger w-full" pendingText="Sending…">Raise a problem</SubmitButton>
    </ActionForm>
  );
}

function PaymentStatus({ payment, isSeller }: { payment: Payment; isSeller: boolean }) {
  const amount = money(payment.amount_cents, payment.currency);
  switch (payment.status) {
    case "held":
      return (
        <div className="mt-3 rounded-2xl bg-emerald-50 p-4 text-emerald-900">
          <p className="font-display text-lg font-extrabold">Payment secured ✓</p>
          <p className="text-sm">{amount} is held by the payment provider. {isSeller ? "You'll be paid once the work is proven." : "It's only released when the work is proven."}</p>
        </div>
      );
    case "releasing":
      return <p className="mt-2 text-plum/80">Paying the seller {money(payment.payout_cents, payment.currency)}…{payment.note ? ` ${payment.note}` : ""}</p>;
    case "paid_out":
      return <p className="mt-2 font-semibold text-emerald-800">The seller was paid {money(payment.payout_cents, payment.currency)} ({money(payment.fee_cents, payment.currency)} fee).</p>;
    case "refunding":
      return <p className="mt-2 text-plum/80">Refunding the buyer {amount}…{payment.note ? ` ${payment.note}` : ""}</p>;
    case "refunded":
      return <p className="mt-2 font-semibold text-plum">The buyer was refunded {amount} in full.</p>;
    default:
      return null;
  }
}

function NextStep({ deal, isBuyer, isSeller, other, openCase, pendingPayment, paidFlag }: {
  deal: Deal; isBuyer: boolean; isSeller: boolean; other: ProfileLite; openCase?: Check; pendingPayment: boolean; paidFlag: boolean;
}) {
  const s = deal.stage;
  let text: React.ReactNode = null;
  let tone: "sun" | "plum" | "orange" | "green" = "plum";
  if (s === "agreeing") {
    const mine = isBuyer ? deal.buyer_agreed_at : deal.seller_agreed_at;
    text = mine ? `Waiting for ${other.display_name} to agree.` : "Read the terms below. Change them if needed, then agree.";
    tone = mine ? "plum" : "sun";
  } else if (s === "awaiting_payment") {
    if (isBuyer) {
      text = paidFlag || pendingPayment ? "If you just paid, we're waiting for the payment provider to confirm. Refresh in a moment." : "Your turn: pay in full. The money is held until the work is proven.";
      tone = "sun";
    } else text = `Waiting for ${other.display_name} to pay. Don't start work yet.`;
  } else if (s === "checking") {
    text = "Payment secured. The AI is checking the accounts and the deal; work can start once it passes.";
  } else if (s === "in_review") {
    text = openCase?.kind === "dispute" ? "A problem was raised. The money stays held and a person will decide." : "A person is reviewing this deal. The money stays held until they decide.";
    tone = "orange";
  } else if (s === "in_progress") {
    text = isSeller ? "Your turn: do the work, then send proof below." : `${other.display_name} is doing the work. You'll be asked to confirm once proof is in.`;
    tone = isSeller ? "sun" : "plum";
  } else if (s === "proof_checking") {
    text = "The AI is comparing the proof with the terms.";
  } else if (s === "proof_submitted") {
    text = isBuyer ? "Your turn: check the proof. Approve it, or raise a problem in time." : `Proof accepted. ${other.display_name} has ${timeLeft(deal.objection_deadline)} to raise a problem; then you're paid.`;
    tone = isBuyer ? "sun" : "plum";
  } else if (s === "releasing") text = "Paying the seller.";
  else if (s === "completed") { text = "Done! The seller was paid. Leave a review below."; tone = "green"; }
  else if (s === "refunding") text = "Refunding the buyer.";
  else if (s === "refunded") text = "The buyer was refunded in full. This deal is closed.";
  else if (s === "cancelled") text = "This deal was cancelled before payment.";
  if (!text) return null;
  return <Notice tone={tone}><b>What&apos;s next:</b> {text}</Notice>;
}
