import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Avatar, Notice, StagePill, VerifiedBadge } from "@/components/ui";
import { setVerified, staffDecide } from "@/app/actions/deals";
import { formatDate, formatDateTime, money } from "@/lib/format";
import { createClient, getMe } from "@/lib/supabase/server";
import { PROFILE_LITE, type Check, type Deal, type Message, type Payment, type ProfileLite, type Proof } from "@/lib/types";

export const metadata = { title: "Review case" };
export const maxDuration = 60;

const KIND = { deal: "Deal check", proof: "Proof check", dispute: "Problem raised" } as Record<string, string>;

function approveMeaning(c: Check): string {
  if (c.kind === "deal") return "Approve: the deal looks safe, work can start.";
  if (c.kind === "proof") return "Approve: the proof matches, give the buyer their time to raise a problem, then pay the seller.";
  if (c.from_stage === "proof_submitted") return "Approve: reject the complaint and pay the seller now.";
  return "Approve: reject the complaint and let the work continue.";
}

export default async function ReviewCase({ params }: { params: Promise<{ id: string }> }) {
  const me = await getMe();
  if (!me?.is_staff) notFound();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: c } = await supabase.from("checks").select("*").eq("id", id).maybeSingle();
  if (!c) notFound();
  const check = c as Check;
  const { data: d } = await supabase.from("deals").select("*").eq("id", check.deal_id).single();
  const deal = d as Deal;
  const [people, allChecks, proofRes, msgs, pays, listingRes] = await Promise.all([
    supabase.from("profiles").select(`${PROFILE_LITE}, created_at, bio`).in("id", [deal.buyer_id, deal.seller_id]),
    supabase.from("checks").select("*").eq("deal_id", deal.id).order("created_at"),
    supabase.from("proof").select("*").eq("deal_id", deal.id).order("created_at"),
    supabase.from("messages").select("*").eq("deal_id", deal.id).order("created_at"),
    supabase.from("payments").select("*").eq("deal_id", deal.id).order("created_at"),
    supabase.from("listings").select("id, title, description, kind, category, subcategory, price_cents, currency").eq("id", deal.listing_id).single(),
  ]);
  const checkIds = ((allChecks.data ?? []) as Check[]).map((x) => x.id);
  const actions = await supabase.from("review_actions").select("id, action, note, created_at, staff:profiles(username)").in("check_id", checkIds).order("created_at");
  type P = ProfileLite & { created_at: string; bio: string };
  const byId = new Map(((people.data ?? []) as P[]).map((p) => [p.id, p]));
  const buyer = byId.get(deal.buyer_id)!;
  const seller = byId.get(deal.seller_id)!;
  const proof = (proofRes.data ?? []) as Proof[];
  const messages = (msgs.data ?? []) as Message[];
  const payments = (pays.data ?? []) as Payment[];
  const listing = listingRes.data!;
  const paths = proof.map((p) => p.storage_path).filter(Boolean) as string[];
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data } = await supabase.storage.from("proof").createSignedUrls(paths, 3600);
    for (const s of data ?? []) if (s.path && s.signedUrl) signed.set(s.path, s.signedUrl);
  }
  const held = payments.find((p) => p.status === "held");

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link href="/review" className="text-sm font-bold text-orange-2">← Review desk</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className={`chip ${check.kind === "dispute" ? "bg-red-600 text-white" : "bg-orange text-white"}`}>{KIND[check.kind]}</span>
          <h1 className="mt-2 font-display text-3xl font-extrabold text-plum">{deal.title}</h1>
          <p className="text-plum/65">{money(deal.price_cents, deal.currency)} · <Link className="underline" href={`/deals/${deal.id}`}>open deal page</Link></p>
        </div>
        <StagePill stage={deal.stage} />
      </div>

      <section className="card border-2 border-orange p-5">
        <h2 className="font-display text-xl font-extrabold text-plum">Why it&apos;s here</h2>
        <p className="mt-2 whitespace-pre-line text-plum/85">{check.reason}</p>
        <p className="mt-2 text-xs text-plum/55">
          {check.source === "ai" ? `AI${check.model ? ` (${check.model})` : ""}` : check.source === "user" ? "Raised by a party" : "System"} · {formatDateTime(check.created_at)}
          {check.from_stage ? ` · raised during: ${check.from_stage.replace("_", " ")}` : ""}
        </p>
      </section>

      {check.status === "open" ? (
        <section className="card p-5">
          <h2 className="font-display text-xl font-extrabold text-plum">Decide</h2>
          <p className="mt-1 text-sm text-plum/70">{held ? `${money(held.amount_cents, held.currency)} is held by the payment provider.` : "No payment is held."} Your name and reason are saved and shown to both sides.</p>
          <ActionForm action={staffDecide.bind(null, check.id, deal.id)} className="mt-4 space-y-3">
            <textarea name="note" required minLength={3} maxLength={2000} className="field min-h-24" placeholder="Your reason (required)" aria-label="Reason for decision" />
            <div className="grid gap-2 sm:grid-cols-3">
              <SubmitButton name="action" value="approve" className="btn-primary" confirm={approveMeaning(check)}>Approve</SubmitButton>
              <SubmitButton name="action" value="more_info" className="btn-dark">Ask for more</SubmitButton>
              <SubmitButton name="action" value="refund" className="btn-danger" confirm="Refund the buyer in full and close this deal? This can't be undone.">Refund buyer</SubmitButton>
            </div>
            <ul className="text-xs text-plum/60">
              <li><b>Approve</b>: {approveMeaning(check)}</li>
              <li><b>Ask for more</b>: {check.kind === "proof" ? "send it back to the seller to add better proof." : "post your question to both sides; the case stays open and the money stays held."}</li>
              <li><b>Refund</b>: return the full amount to the buyer. No fee is taken.</li>
            </ul>
          </ActionForm>
        </section>
      ) : (
        <Notice tone="plum">Decided {formatDateTime(check.decided_at)}: <b>{check.human_decision}</b>. “{check.decision_note}”</Notice>
      )}

      <section className="grid gap-3 sm:grid-cols-2">
        {[{ p: buyer, role: "Buyer" }, { p: seller, role: "Seller" }].map(({ p, role }) => (
          <div key={p.id} className="card p-4">
            <div className="flex items-center gap-3">
              <Avatar path={p.avatar_path} name={p.display_name} size={44} />
              <div className="min-w-0">
                <p className="font-extrabold text-plum">{p.display_name} <VerifiedBadge verified={p.is_verified} /></p>
                <p className="text-sm text-plum/60">{role} · <Link className="underline" href={`/u/${p.username}`}>@{p.username}</Link> · joined {formatDate(p.created_at)}</p>
              </div>
            </div>
            {p.bio && <p className="mt-2 line-clamp-3 text-sm text-plum/75">{p.bio}</p>}
            <ActionForm action={setVerified.bind(null, p.id, !p.is_verified)} className="mt-3">
              <SubmitButton className="btn-ghost btn-sm">{p.is_verified ? "Remove verified" : "Mark verified"}</SubmitButton>
            </ActionForm>
          </div>
        ))}
      </section>

      <section className="card p-5">
        <h2 className="font-display text-xl font-extrabold text-plum">Agreed terms</h2>
        <p className="mt-2 whitespace-pre-line text-plum/85">{deal.terms}</p>
        <p className="mt-2 text-sm text-plum/60">Dates: {formatDate(deal.starts_on)} – {formatDate(deal.ends_on)}</p>
        <details className="mt-3 rounded-2xl bg-cream p-3">
          <summary className="cursor-pointer text-sm font-bold text-plum">Original listing: {listing.title}</summary>
          <p className="mt-2 whitespace-pre-line text-sm text-plum/80">{listing.description}</p>
          <p className="mt-1 text-sm text-plum/60">Listed at {money(listing.price_cents, listing.currency)} · {listing.kind}</p>
        </details>
      </section>

      <section className="card p-5">
        <h2 className="font-display text-xl font-extrabold text-plum">Proof</h2>
        {proof.length === 0 ? <p className="mt-2 text-plum/60">No proof uploaded.</p> : (
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {proof.map((p) => {
              const src = p.storage_path ? signed.get(p.storage_path) : null;
              return (
                <li key={p.id} className="overflow-hidden rounded-2xl bg-cream text-sm">
                  {p.kind === "photo" && src && <a href={src} target="_blank" rel="noreferrer">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={src} alt="" className="aspect-square w-full object-cover" /></a>}
                  {p.kind === "video" && src && <video src={src} controls preload="metadata" className="aspect-square w-full bg-black" />}
                  {p.kind === "link" && p.url && <a href={p.url} target="_blank" rel="noreferrer nofollow" className="block break-all p-3 font-bold text-orange-2 underline">{p.url}</a>}
                  <div className="p-2">{p.note && <p>{p.note}</p>}<p className="text-xs text-plum/55">{p.taken_on ? `Taken ${formatDate(p.taken_on)}` : ""} · uploaded {formatDateTime(p.created_at)}</p></div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="card p-5">
        <h2 className="font-display text-xl font-extrabold text-plum">All checks and decisions</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {((allChecks.data ?? []) as Check[]).map((x) => (
            <li key={x.id} className={`rounded-2xl p-3 ${x.id === check.id ? "bg-sun/30" : "bg-cream"}`}>
              <b>{KIND[x.kind]}</b> · {x.result} · {x.source} · {formatDateTime(x.created_at)}<br />{x.reason}
              {x.human_decision && <><br /><b>Decision:</b> {x.human_decision}: {x.decision_note}</>}
            </li>
          ))}
          {((actions.data ?? []) as unknown as { id: string; action: string; note: string; created_at: string; staff: { username: string } | null }[]).map((a) => (
            <li key={a.id} className="rounded-2xl bg-white p-3 text-plum/70">Staff log: @{a.staff?.username ?? "?"} chose {a.action} · {formatDateTime(a.created_at)} · {a.note}</li>
          ))}
        </ul>
      </section>

      <section className="card p-5">
        <h2 className="font-display text-xl font-extrabold text-plum">Payments</h2>
        <ul className="mt-2 space-y-1 text-sm text-plum/80">
          {payments.map((p) => <li key={p.id}>{formatDateTime(p.created_at)} · {p.provider} · {money(p.amount_cents, p.currency)} · <b>{p.status}</b>{p.note ? ` · ${p.note}` : ""}</li>)}
        </ul>
      </section>

      <section className="card p-5">
        <h2 className="font-display text-xl font-extrabold text-plum">Messages</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {messages.map((m) => (
            <li key={m.id} className="rounded-2xl bg-cream p-3">
              <p className="text-xs font-bold text-plum/55">
                {m.kind === "system" ? "Update" : m.kind === "staff" ? "Staff" : m.sender_id === deal.buyer_id ? `Buyer (${buyer.display_name})` : `Seller (${seller.display_name})`} · {formatDateTime(m.created_at)}
              </p>
              <p className="whitespace-pre-line text-plum/85">{m.body}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
