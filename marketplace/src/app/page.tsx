import Link from "next/link";
import { ListingCard } from "@/components/ListingCard";
import { EmptyState } from "@/components/ui";
import { CATEGORIES, CATEGORY_KEYS } from "@/lib/constants";
import { toCents } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { PROFILE_LITE, type Listing } from "@/lib/types";

type SP = { kind?: string; category?: string; sub?: string; city?: string; min?: string; max?: string; date?: string };

export default async function HomeFeed({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const supabase = await createClient();

  let q = supabase
    .from("listings")
    .select(`*, owner:profiles(${PROFILE_LITE})`)
    .eq("status", "open")
    .order("is_sample", { ascending: true })
    .order("created_at", { ascending: false })
    .limit(60);
  if (sp.kind === "need" || sp.kind === "offer") q = q.eq("kind", sp.kind);
  if (sp.category && sp.category in CATEGORIES) q = q.eq("category", sp.category);
  if (sp.sub && /^[a-z_]{2,30}$/.test(sp.sub)) q = q.eq("subcategory", sp.sub);
  if (sp.city) q = q.ilike("city", sp.city.replace(/[%_\\]/g, ""));
  const min = toCents(sp.min);
  const max = toCents(sp.max);
  if (min) q = q.gte("price_cents", min);
  if (max) q = q.lte("price_cents", max);
  if (sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date)) {
    q = q.or(`starts_on.is.null,starts_on.lte.${sp.date}`).or(`ends_on.is.null,ends_on.gte.${sp.date}`);
  }

  const [{ data, error }, { data: cityRows }] = await Promise.all([
    q,
    supabase.from("listings").select("city").eq("status", "open").limit(500),
  ]);
  const listings = (data ?? []) as Listing[];
  const cities = [...new Set((cityRows ?? []).map((r) => r.city as string))].sort();
  const filtered = Boolean(sp.kind || sp.category || sp.sub || sp.city || sp.min || sp.max || sp.date);

  return (
    <div>
      <section className="relative mb-6 overflow-hidden rounded-[2rem] bg-plum px-6 py-8 text-cream sm:px-10 sm:py-12">
        <div className="absolute -right-10 -top-16 h-56 w-56 rounded-full bg-orange/90" aria-hidden="true" />
        <div className="absolute -bottom-20 right-24 h-40 w-40 rounded-full bg-sun/90" aria-hidden="true" />
        <div className="relative max-w-xl">
          <h1 className="font-display text-4xl font-extrabold leading-[1.05] sm:text-5xl">
            Ad space, talent and sponsors, <span className="text-sun">in one place.</span>
          </h1>
          <p className="mt-3 text-lg text-cream/85">
            Post what you need or what you offer. The poster chooses, the buyer pays first, and the money is held until the work is proven.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/post?kind=need" className="btn-primary">I need something</Link>
            <Link href="/post?kind=offer" className="btn bg-sun text-plum hover:bg-sun/90">I offer something</Link>
          </div>
        </div>
      </section>

      <form method="get" className="card mb-6 grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 lg:grid-cols-8" aria-label="Filter listings">
        <select name="kind" defaultValue={sp.kind ?? ""} className="field col-span-1" aria-label="Need or offer">
          <option value="">Needs & offers</option>
          <option value="need">I need</option>
          <option value="offer">I offer</option>
        </select>
        <select name="category" defaultValue={sp.category ?? ""} className="field col-span-1" aria-label="Category">
          <option value="">All categories</option>
          {CATEGORY_KEYS.map((k) => <option key={k} value={k}>{CATEGORIES[k].label}</option>)}
        </select>
        <select name="sub" defaultValue={sp.sub ?? ""} className="field col-span-1" aria-label="Type">
          <option value="">Any type</option>
          {CATEGORY_KEYS.map((k) => (
            <optgroup key={k} label={CATEGORIES[k].label}>
              {Object.entries(CATEGORIES[k].subs).map(([s, v]) => <option key={s} value={s}>{v}</option>)}
            </optgroup>
          ))}
        </select>
        <select name="city" defaultValue={sp.city ?? ""} className="field col-span-1" aria-label="City">
          <option value="">Any city</option>
          {cities.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <input name="min" defaultValue={sp.min ?? ""} inputMode="decimal" placeholder="Min price" className="field" aria-label="Minimum price" />
        <input name="max" defaultValue={sp.max ?? ""} inputMode="decimal" placeholder="Max price" className="field" aria-label="Maximum price" />
        <input name="date" type="date" defaultValue={sp.date ?? ""} className="field" aria-label="Available on date" />
        <div className="col-span-2 flex gap-2 sm:col-span-1">
          <button type="submit" className="btn-dark flex-1">Filter</button>
          {filtered && <Link href="/" className="btn-ghost px-4" aria-label="Clear filters">✕</Link>}
        </div>
      </form>

      {error && <p className="mb-4 text-red-700">Couldn&apos;t load listings. Please refresh.</p>}
      {listings.length === 0 ? (
        <EmptyState title={filtered ? "Nothing matches those filters" : "No listings yet"} href="/post" cta="Post a listing">
          {filtered ? "Try fewer filters, or post what you're looking for." : "Be the first to post."}
        </EmptyState>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {listings.map((l) => <ListingCard key={l.id} listing={l} />)}
        </div>
      )}
    </div>
  );
}
