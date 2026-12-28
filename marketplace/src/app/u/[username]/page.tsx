import Link from "next/link";
import { notFound } from "next/navigation";
import { ListingCard } from "@/components/ListingCard";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Avatar, Stars, VerifiedBadge } from "@/components/ui";
import { signOut } from "@/app/actions/auth";
import { setVerified } from "@/app/actions/deals";
import { ACCOUNT_TYPES, type AccountType } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { mediaUrl } from "@/lib/media";
import { statsFor } from "@/lib/stats";
import { createClient, getMe } from "@/lib/supabase/server";
import type { Listing } from "@/lib/types";

export default async function ProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  if (!/^[a-z0-9_]{3,40}$/.test(username)) notFound();
  const supabase = await createClient();
  const me = await getMe();
  const { data: p } = await supabase
    .from("profiles")
    .select("id, username, display_name, account_type, city, bio, audience, avatar_path, work_photos, work_links, is_verified, created_at")
    .eq("username", username)
    .maybeSingle();
  if (!p) notFound();
  const isMe = me?.id === p.id;
  const [stats, { data: reviews }, { data: listings }] = await Promise.all([
    statsFor(supabase, [p.id]),
    supabase.from("reviews").select("id, rating, comment, created_at, reviewer:profiles!reviews_reviewer_id_fkey(username, display_name)")
      .eq("reviewee_id", p.id).order("created_at", { ascending: false }).limit(20),
    supabase.from("listings").select("*").eq("owner_id", p.id).eq("status", "open").order("created_at", { ascending: false }).limit(12),
  ]);
  const s = stats[p.id];
  type ReviewRow = { id: string; rating: number; comment: string; created_at: string; reviewer: { username: string; display_name: string } | null };

  return (
    <div className="space-y-6">
      <section className="card overflow-hidden">
        <div className="h-24 bg-plum sm:h-32" aria-hidden="true">
          <div className="ml-auto h-full w-1/3 rounded-bl-[4rem] bg-orange" />
        </div>
        <div className="-mt-12 px-5 pb-6 sm:px-8">
          <div className="rounded-full border-4 border-white inline-block"><Avatar path={p.avatar_path} name={p.display_name} size={96} /></div>
          <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="font-display text-3xl font-extrabold text-plum">{p.display_name}</h1>
              <p className="text-plum/65">@{p.username} · {ACCOUNT_TYPES[p.account_type as AccountType] ?? ""}{p.city ? ` · ${p.city}` : ""}</p>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <VerifiedBadge verified={p.is_verified} withText />
                <Stars rating={s.rating} count={s.reviews} />
                <span className="text-sm text-plum/65">{s.completed} completed deal{s.completed === 1 ? "" : "s"}</span>
              </div>
            </div>
            {isMe && (
              <div className="flex gap-2">
                <Link href="/profile/edit" className="btn-dark btn-sm">Edit profile</Link>
                <form action={signOut}><button className="btn-ghost btn-sm">Sign out</button></form>
              </div>
            )}
          </div>
          {p.bio && <p className="mt-4 max-w-2xl whitespace-pre-line text-plum/85">{p.bio}</p>}
          {p.audience && (
            <p className="mt-3 max-w-2xl rounded-2xl bg-cream p-3 text-sm text-plum"><b>Audience:</b> {p.audience}</p>
          )}
          <p className="mt-3 text-xs text-plum/50">Member since {formatDate(p.created_at)}</p>
          {me?.is_staff && !isMe && (
            <ActionForm action={setVerified.bind(null, p.id, !p.is_verified)} className="mt-4">
              <SubmitButton className="btn-ghost btn-sm">{p.is_verified ? "Staff: remove verified" : "Staff: mark verified"}</SubmitButton>
            </ActionForm>
          )}
        </div>
      </section>

      {(p.work_photos?.length > 0 || p.work_links?.length > 0) && (
        <section aria-labelledby="work-h">
          <h2 id="work-h" className="mb-3 font-display text-2xl font-extrabold text-plum">Work</h2>
          {p.work_photos?.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(p.work_photos as string[]).map((ph) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={ph} src={mediaUrl(ph) ?? ""} alt="" className="aspect-square w-full rounded-3xl object-cover" loading="lazy" />
              ))}
            </div>
          )}
          {p.work_links?.length > 0 && (
            <ul className="mt-3 space-y-1">
              {(p.work_links as string[]).map((l) => (
                <li key={l}><a href={l} target="_blank" rel="noreferrer nofollow" className="break-all font-semibold text-orange-2 underline">{l}</a></li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section aria-labelledby="reviews-h">
        <h2 id="reviews-h" className="mb-3 font-display text-2xl font-extrabold text-plum">Reviews</h2>
        {(reviews ?? []).length === 0 ? (
          <p className="text-plum/65">No reviews yet. Reviews come only from people who completed a deal together.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {((reviews ?? []) as unknown as ReviewRow[]).map((r) => (
              <li key={r.id} className="card p-4">
                <p className="font-bold"><span className="text-orange">{"★".repeat(r.rating)}</span><span className="text-plum/20">{"★".repeat(5 - r.rating)}</span></p>
                {r.comment && <p className="mt-1 text-plum/85">{r.comment}</p>}
                <p className="mt-2 text-xs text-plum/55">{r.reviewer ? <Link href={`/u/${r.reviewer.username}`}>{r.reviewer.display_name}</Link> : "Someone"} · {formatDate(r.created_at)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {(listings ?? []).length > 0 && (
        <section aria-labelledby="pl-h">
          <h2 id="pl-h" className="mb-3 font-display text-2xl font-extrabold text-plum">Open listings</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {(listings as Listing[]).map((l) => <ListingCard key={l.id} listing={l} />)}
          </div>
        </section>
      )}
    </div>
  );
}
