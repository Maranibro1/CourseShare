import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState, KindBadge, PageTitle, StagePill } from "@/components/ui";
import { formatDate, money } from "@/lib/format";
import { createClient, getMe } from "@/lib/supabase/server";

export const metadata = { title: "My activity" };

const YOUR_TURN: Record<string, (isBuyer: boolean) => boolean> = {
  agreeing: () => true,
  awaiting_payment: (b) => b,
  in_progress: (b) => !b,
  proof_submitted: (b) => b,
};

export default async function ActivityPage() {
  const me = await getMe();
  if (!me) redirect("/login?next=/activity");
  const supabase = await createClient();
  const [deals, listings, apps] = await Promise.all([
    supabase.from("deals").select("id, title, stage, price_cents, currency, buyer_id, seller_id, buyer_agreed_at, seller_agreed_at, stage_changed_at")
      .or(`buyer_id.eq.${me.id},seller_id.eq.${me.id}`).order("stage_changed_at", { ascending: false }).limit(100),
    supabase.from("listings").select("id, title, kind, status, price_cents, currency, created_at, applications(count)")
      .eq("owner_id", me.id).eq("applications.status", "pending").order("created_at", { ascending: false }).limit(100),
    supabase.from("applications").select("id, status, proposed_price_cents, created_at, listing:listings(id, title, kind, currency)")
      .eq("applicant_id", me.id).order("created_at", { ascending: false }).limit(100),
  ]);
  const dealRows = deals.data ?? [];
  const yourTurn = (d: (typeof dealRows)[number]) => {
    const isBuyer = d.buyer_id === me.id;
    if (d.stage === "agreeing") return !(isBuyer ? d.buyer_agreed_at : d.seller_agreed_at);
    return YOUR_TURN[d.stage]?.(isBuyer) ?? false;
  };
  type AppRow = { id: string; status: string; proposed_price_cents: number; created_at: string; listing: { id: string; title: string; kind: string; currency: string } | null };
  const appRows = (apps.data ?? []) as unknown as AppRow[];
  type ListingRow = { id: string; title: string; kind: string; status: string; price_cents: number; currency: string; created_at: string; applications: { count: number }[] };
  const listingRows = (listings.data ?? []) as unknown as ListingRow[];

  return (
    <div className="space-y-8">
      <PageTitle sub="Your deals, your listings and the listings you applied to.">My activity</PageTitle>

      <section aria-labelledby="deals-h">
        <h2 id="deals-h" className="mb-3 font-display text-2xl font-extrabold text-plum">Deals</h2>
        {dealRows.length === 0 ? (
          <EmptyState title="No deals yet">A deal starts when a poster accepts an application.</EmptyState>
        ) : (
          <ul className="space-y-3">
            {dealRows.map((d) => (
              <li key={d.id}>
                <Link href={`/deals/${d.id}`} className={`card flex items-center justify-between gap-3 p-4 ${yourTurn(d) ? "ring-2 ring-orange" : ""}`}>
                  <div className="min-w-0">
                    <p className="truncate font-display text-lg font-extrabold text-plum">{d.title}</p>
                    <p className="text-sm text-plum/65">
                      {d.buyer_id === me.id ? "You're buying" : "You're selling"} · {money(d.price_cents, d.currency)} · updated {formatDate(d.stage_changed_at)}
                    </p>
                    {yourTurn(d) && <p className="mt-1 text-sm font-bold text-orange-2">Your turn</p>}
                  </div>
                  <StagePill stage={d.stage} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="listings-h">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="listings-h" className="font-display text-2xl font-extrabold text-plum">My listings</h2>
          <Link href="/post" className="btn-primary btn-sm">+ Post</Link>
        </div>
        {listingRows.length === 0 ? (
          <EmptyState title="You haven't posted anything" href="/post" cta="Post a listing">Post what you need or what you offer.</EmptyState>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {listingRows.map((l) => {
              const pending = l.applications?.[0]?.count ?? 0;
              return (
                <li key={l.id} className="card p-4">
                  <div className="flex items-center gap-2"><KindBadge kind={l.kind} />{l.status === "closed" && <span className="chip bg-plum/10 text-plum/70">Closed</span>}</div>
                  <Link href={`/listings/${l.id}`} className="mt-2 block truncate font-display text-lg font-extrabold text-plum">{l.title}</Link>
                  <p className="text-sm text-plum/65">{money(l.price_cents, l.currency)} · posted {formatDate(l.created_at)}</p>
                  <Link href={`/listings/${l.id}/applicants`} className={`mt-3 ${pending ? "btn-primary" : "btn-ghost"} btn-sm`}>
                    {pending ? `${pending} new applicant${pending === 1 ? "" : "s"}` : "Applicants"}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="apps-h">
        <h2 id="apps-h" className="mb-3 font-display text-2xl font-extrabold text-plum">My applications</h2>
        {appRows.length === 0 ? (
          <EmptyState title="No applications yet" href="/" cta="Browse listings">Find something on the home feed and apply. It&apos;s free.</EmptyState>
        ) : (
          <ul className="space-y-2">
            {appRows.map((a) => a.listing && (
              <li key={a.id}>
                <Link href={`/listings/${a.listing.id}`} className="card flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-plum">{a.listing.title}</p>
                    <p className="text-sm text-plum/65">You proposed {money(a.proposed_price_cents, a.listing.currency)} · {formatDate(a.created_at)}</p>
                  </div>
                  <span className={`chip ${a.status === "accepted" ? "bg-emerald-600 text-white" : a.status === "pending" ? "bg-sun text-plum" : "bg-plum/10 text-plum/70"}`}>
                    {{ pending: "Waiting", accepted: "Chosen", declined: "Not chosen", withdrawn: "Withdrawn" }[a.status] ?? a.status}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
