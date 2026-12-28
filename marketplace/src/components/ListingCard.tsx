import Link from "next/link";
import { KindBadge, SampleBadge, VerifiedBadge } from "@/components/ui";
import { categoryLabel, subLabel } from "@/lib/constants";
import { dateRange, money } from "@/lib/format";
import { mediaUrl } from "@/lib/media";
import type { Listing } from "@/lib/types";

export function ListingCard({ listing }: { listing: Listing }) {
  const photo = mediaUrl(listing.photos[0]);
  return (
    <Link href={`/listings/${listing.id}`} className="card group block overflow-hidden transition hover:-translate-y-0.5">
      <div className="relative aspect-[4/3] bg-plum-2">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" className="h-full w-full object-cover transition group-hover:scale-[1.02]" loading="lazy" />
        ) : (
          <div className="flex h-full items-center justify-center font-display text-4xl font-extrabold text-sun/80">
            {categoryLabel(listing.category)}
          </div>
        )}
        <div className="absolute left-3 top-3 flex gap-2">
          <KindBadge kind={listing.kind} />
          {listing.is_sample && <SampleBadge />}
        </div>
        {listing.status === "closed" && (
          <span className="chip absolute right-3 top-3 bg-plum/80 text-cream">Closed</span>
        )}
      </div>
      <div className="p-4">
        <p className="text-xs font-bold uppercase tracking-wide text-orange-2">
          {categoryLabel(listing.category)} · {subLabel(listing.category, listing.subcategory)}
        </p>
        <h3 className="mt-1 line-clamp-2 font-display text-lg font-extrabold leading-snug text-plum">{listing.title}</h3>
        <p className="mt-2 font-display text-xl font-extrabold text-plum">{money(listing.price_cents, listing.currency)}</p>
        <p className="mt-1 text-sm text-plum/65">{listing.city} · {dateRange(listing.starts_on, listing.ends_on)}</p>
        {listing.owner && (
          <p className="mt-2 text-sm text-plum/70">
            by {listing.owner.display_name} <VerifiedBadge verified={listing.owner.is_verified} />
          </p>
        )}
        {listing.is_sample && <p className="mt-2 text-xs font-semibold text-plum/55">Sample listing to show how the app works</p>}
      </div>
    </Link>
  );
}
