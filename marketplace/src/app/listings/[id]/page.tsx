import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Avatar, KindBadge, Notice, SampleBadge, Stars, VerifiedBadge } from "@/components/ui";
import { applyToListing, setListingStatus, withdrawApplication } from "@/app/actions/listings";
import { ACCOUNT_TYPES, categoryLabel, subLabel, type AccountType } from "@/lib/constants";
import { dateRange, formatDate, money } from "@/lib/format";
import { mediaUrl } from "@/lib/media";
import { statsFor } from "@/lib/stats";
import { createClient, getMe } from "@/lib/supabase/server";
import { PROFILE_LITE, type Listing } from "@/lib/types";

export default async function ListingPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ posted?: string }>;
}) {
  const { id } = await params;
  const { posted } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const me = await getMe();
  const { data } = await supabase.from("listings").select(`*, owner:profiles(${PROFILE_LITE})`).eq("id", id).maybeSingle();
  if (!data) notFound();
  const listing = data as Listing;
  const isOwner = Boolean(me && listing.owner_id === me.id);

  const [{ data: myApp }, { count: appCount }, stats] = await Promise.all([
    me && !isOwner
      ? supabase.from("applications").select("id, status, proposed_price_cents, message").eq("listing_id", id).eq("applicant_id", me.id).maybeSingle()
      : Promise.resolve({ data: null }),
    isOwner
      ? supabase.from("applications").select("id", { count: "exact", head: true }).eq("listing_id", id).eq("status", "pending")
      : Promise.resolve({ count: 0 }),
    listing.owner ? statsFor(supabase, [listing.owner.id]) : Promise.resolve({} as Awaited<ReturnType<typeof statsFor>>),
  ]);
  let myDealId: string | null = null;
  if (myApp?.status === "accepted") {
    const { data: d } = await supabase.from("deals").select("id").eq("application_id", myApp.id).maybeSingle();
    myDealId = d?.id ?? null;
  }
  const photos = listing.photos.map(mediaUrl).filter(Boolean) as string[];
  const ownerStats = listing.owner ? stats[listing.owner.id] : null;
  const applyVerb = listing.kind === "need" ? "Offer to do this" : "Ask to book this";

  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <div>
        {posted && <div className="mb-4"><Notice tone="green">Your listing is live. People can now apply, and you&apos;ll choose who to work with.</Notice></div>}
        <div className="card overflow-hidden">
          <div className="relative aspect-[16/10] bg-plum-2">
            {photos[0] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photos[0]} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center font-display text-5xl font-extrabold text-sun/80">{categoryLabel(listing.category)}</div>
            )}
            <div className="absolute left-4 top-4 flex gap-2">
              <KindBadge kind={listing.kind} />
              {listing.is_sample && <SampleBadge />}
            </div>
          </div>
          {photos.length > 1 && (
            <div className="grid grid-cols-4 gap-2 p-2">
              {photos.slice(1).map((p) => (
                <a key={p} href={p} target="_blank" rel="noreferrer" className="aspect-square overflow-hidden rounded-xl">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p} alt="" className="h-full w-full object-cover" />
                </a>
              ))}
            </div>
          )}
          <div className="p-5 sm:p-7">
            <p className="text-sm font-bold uppercase tracking-wide text-orange-2">
              {categoryLabel(listing.category)} · {subLabel(listing.category, listing.subcategory)}
            </p>
            <h1 className="mt-1 font-display text-3xl font-extrabold leading-tight text-plum sm:text-4xl">{listing.title}</h1>
            <p className="mt-3 font-display text-3xl font-extrabold text-plum">
              {money(listing.price_cents, listing.currency)}
              <span className="ml-2 text-base font-semibold text-plum/60">{listing.kind === "need" ? "budget" : "asking price"}</span>
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-2xl bg-cream p-3"><dt className="font-bold text-plum/60">City</dt><dd className="font-semibold text-plum">{listing.city}</dd></div>
              <div className="rounded-2xl bg-cream p-3"><dt className="font-bold text-plum/60">Dates</dt><dd className="font-semibold text-plum">{dateRange(listing.starts_on, listing.ends_on)}</dd></div>
            </dl>
            <p className="mt-5 whitespace-pre-line text-plum/85">{listing.description}</p>
            <p className="mt-5 text-xs text-plum/50">Posted {formatDate(listing.created_at)}</p>
          </div>
        </div>
      </div>

      <aside className="space-y-4">
        {listing.owner ? (
          <Link href={`/u/${listing.owner.username}`} className="card flex items-center gap-3 p-4 hover:bg-cream/50">
            <Avatar path={listing.owner.avatar_path} name={listing.owner.display_name} size={52} />
            <div className="min-w-0">
              <p className="font-display text-lg font-extrabold text-plum">
                {listing.owner.display_name} <VerifiedBadge verified={listing.owner.is_verified} />
              </p>
              <p className="text-sm text-plum/60">
                @{listing.owner.username} · {ACCOUNT_TYPES[listing.owner.account_type as AccountType] ?? ""}
              </p>
              {ownerStats && <Stars rating={ownerStats.rating} count={ownerStats.reviews} />}
            </div>
          </Link>
        ) : (
          <div className="card p-4 text-sm text-plum/70">Posted by the team as a sample.</div>
        )}

        {listing.is_sample ? (
          <Notice>This is a <b>sample listing</b> to show how the marketplace works. Samples can&apos;t be applied to.</Notice>
        ) : isOwner ? (
          <div className="card space-y-3 p-5">
            <p className="font-display text-xl font-extrabold text-plum">Your listing</p>
            <Link href={`/listings/${id}/applicants`} className="btn-primary w-full">
              See applicants {appCount ? `(${appCount} new)` : ""}
            </Link>
            <ActionForm action={setListingStatus.bind(null, id, listing.status === "open" ? "closed" : "open")}>
              <SubmitButton className="btn-ghost w-full">{listing.status === "open" ? "Close listing" : "Reopen listing"}</SubmitButton>
            </ActionForm>
          </div>
        ) : !me ? (
          <div className="card p-5">
            <p className="font-display text-xl font-extrabold text-plum">Interested?</p>
            <p className="mt-1 text-sm text-plum/70">Applying is free. Sign in to send a message and your price.</p>
            <Link href={`/login?next=/listings/${id}`} className="btn-primary mt-4 w-full">Sign in to apply</Link>
          </div>
        ) : myApp && myApp.status !== "withdrawn" ? (
          <div className="card space-y-3 p-5">
            <p className="font-display text-xl font-extrabold text-plum">Your application</p>
            <p className="text-sm text-plum/80">You proposed <b>{money(myApp.proposed_price_cents, listing.currency)}</b>.</p>
            <p className="rounded-2xl bg-cream p-3 text-sm text-plum/80">{myApp.message}</p>
            {myApp.status === "pending" && (
              <>
                <Notice tone="plum">Waiting for the poster to choose.</Notice>
                <ActionForm action={withdrawApplication.bind(null, myApp.id, id)}>
                  <SubmitButton className="btn-ghost btn-sm" confirm="Withdraw your application?">Withdraw</SubmitButton>
                </ActionForm>
              </>
            )}
            {myApp.status === "declined" && <Notice>The poster chose someone else this time.</Notice>}
            {myApp.status === "accepted" && myDealId && (
              <Link href={`/deals/${myDealId}`} className="btn-primary w-full">You were chosen: open the deal</Link>
            )}
          </div>
        ) : listing.status === "closed" ? (
          <Notice tone="plum">This listing is closed.</Notice>
        ) : (
          <ActionForm action={applyToListing.bind(null, id)} className="card space-y-4 p-5">
            <p className="font-display text-xl font-extrabold text-plum">{applyVerb}</p>
            <div>
              <label className="label" htmlFor="message">Message to the poster</label>
              <textarea id="message" name="message" required maxLength={2000} className="field min-h-28"
                placeholder={listing.kind === "need" ? "Why you're a good fit, past work, your audience…" : "What you'd advertise or need, and when…"} />
            </div>
            <div>
              <label className="label" htmlFor="price">Your price ({listing.currency})</label>
              <input id="price" name="price" required inputMode="decimal" className="field" defaultValue={String(listing.price_cents / 100)} />
            </div>
            <SubmitButton className="btn-primary w-full" pendingText="Sending…">Send application</SubmitButton>
            <p className="text-xs text-plum/60">Nobody is committed until the poster accepts and you both agree the terms. The buyer pays before any work begins.</p>
          </ActionForm>
        )}
      </aside>
    </div>
  );
}
