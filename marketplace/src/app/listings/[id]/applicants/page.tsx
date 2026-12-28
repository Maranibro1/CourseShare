import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Avatar, EmptyState, PageTitle, Stars, VerifiedBadge } from "@/components/ui";
import { acceptApplication, declineApplication } from "@/app/actions/listings";
import { ACCOUNT_TYPES, type AccountType } from "@/lib/constants";
import { formatDate, money } from "@/lib/format";
import { statsFor } from "@/lib/stats";
import { createClient, getMe } from "@/lib/supabase/server";
import { PROFILE_LITE, type ProfileLite } from "@/lib/types";

export const metadata = { title: "Applicants" };

type App = {
  id: string; message: string; proposed_price_cents: number; status: string; created_at: string;
  applicant: (ProfileLite & { city: string; audience: string; created_at: string }) | null;
};

export default async function ApplicantsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const me = await getMe();
  if (!me) redirect(`/login?next=/listings/${id}/applicants`);
  const supabase = await createClient();
  const { data: listing } = await supabase.from("listings").select("id, title, kind, price_cents, currency, owner_id, status").eq("id", id).maybeSingle();
  if (!listing) notFound();
  if (listing.owner_id !== me.id) notFound();

  const { data } = await supabase
    .from("applications")
    .select(`id, message, proposed_price_cents, status, created_at, applicant:profiles(${PROFILE_LITE}, city, audience, created_at)`)
    .eq("listing_id", id)
    .order("created_at", { ascending: true });
  const apps = ((data ?? []) as unknown as App[]).filter((a) => a.status !== "withdrawn");
  const stats = await statsFor(supabase, apps.map((a) => a.applicant?.id).filter(Boolean) as string[]);
  const { data: deals } = await supabase.from("deals").select("id, application_id").eq("listing_id", id);
  const dealByApp = new Map((deals ?? []).map((d) => [d.application_id as string, d.id as string]));
  const order = { pending: 0, accepted: 1, declined: 2 } as Record<string, number>;
  apps.sort((a, b) => (order[a.status] ?? 3) - (order[b.status] ?? 3));

  return (
    <div>
      <Link href={`/listings/${id}`} className="text-sm font-bold text-orange-2">← {listing.title}</Link>
      <PageTitle sub={`Listed at ${money(listing.price_cents, listing.currency)}. Compare side by side, then accept or decline. Accepting starts a deal; nobody is committed until you both agree the terms.`}>
        Applicants
      </PageTitle>
      {apps.length === 0 ? (
        <EmptyState title="No applications yet">When people apply, you&apos;ll compare them here.</EmptyState>
      ) : (
        <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-4 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 xl:grid-cols-3">
          {apps.map((a) => {
            const p = a.applicant;
            const s = p ? stats[p.id] : null;
            const diff = a.proposed_price_cents - listing.price_cents;
            return (
              <article key={a.id} className={`card flex w-[85%] shrink-0 snap-start flex-col p-5 md:w-auto ${a.status === "declined" ? "opacity-60" : ""}`}>
                {p && (
                  <Link href={`/u/${p.username}`} className="flex items-center gap-3">
                    <Avatar path={p.avatar_path} name={p.display_name} size={48} />
                    <div className="min-w-0">
                      <p className="truncate font-display text-lg font-extrabold text-plum">{p.display_name} <VerifiedBadge verified={p.is_verified} /></p>
                      <p className="truncate text-sm text-plum/60">@{p.username} · {ACCOUNT_TYPES[p.account_type as AccountType] ?? ""}</p>
                    </div>
                  </Link>
                )}
                <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-2xl bg-cream p-3">
                    <dt className="font-bold text-plum/60">Proposed price</dt>
                    <dd className="font-display text-lg font-extrabold text-plum">{money(a.proposed_price_cents, listing.currency)}</dd>
                    <dd className={`text-xs font-bold ${diff === 0 ? "text-plum/50" : diff > 0 ? "text-orange-2" : "text-emerald-700"}`}>
                      {diff === 0 ? "Same as listed" : `${diff > 0 ? "+" : "−"}${money(Math.abs(diff), listing.currency)} vs listed`}
                    </dd>
                  </div>
                  <div className="rounded-2xl bg-cream p-3">
                    <dt className="font-bold text-plum/60">Track record</dt>
                    <dd className="text-plum">{s?.completed ?? 0} completed</dd>
                    <dd>{s && <Stars rating={s.rating} count={s.reviews} />}</dd>
                  </div>
                  {p?.audience && (
                    <div className="col-span-2 rounded-2xl bg-cream p-3">
                      <dt className="font-bold text-plum/60">Audience</dt><dd className="text-plum">{p.audience}</dd>
                    </div>
                  )}
                </dl>
                <p className="mt-3 flex-1 whitespace-pre-line text-sm text-plum/85">{a.message}</p>
                <p className="mt-2 text-xs text-plum/50">Applied {formatDate(a.created_at)}{p?.city ? ` · ${p.city}` : ""}</p>
                <div className="mt-4">
                  {a.status === "pending" && listing.status === "open" && (
                    <div className="flex gap-2">
                      <ActionForm action={acceptApplication.bind(null, a.id)} className="flex-1">
                        <SubmitButton className="btn-primary w-full" pendingText="Accepting…">Accept</SubmitButton>
                      </ActionForm>
                      <ActionForm action={declineApplication.bind(null, a.id, id)}>
                        <SubmitButton className="btn-ghost" confirm="Decline this application?">Decline</SubmitButton>
                      </ActionForm>
                    </div>
                  )}
                  {a.status === "pending" && listing.status !== "open" && <p className="text-sm text-plum/60">Reopen the listing to accept.</p>}
                  {a.status === "accepted" && dealByApp.get(a.id) && (
                    <Link href={`/deals/${dealByApp.get(a.id)}`} className="btn-dark w-full">Accepted · open deal</Link>
                  )}
                  {a.status === "declined" && <p className="text-sm font-bold text-plum/60">Declined</p>}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
