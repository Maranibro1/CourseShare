import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type PersonStats = { rating: number | null; reviews: number; completed: number };

// Review averages and completed-deal counts for a set of people (reviews are public; deal counts come
// from reviews too, so nobody sees deals they're not part of).
export async function statsFor(supabase: SupabaseClient, ids: string[]): Promise<Record<string, PersonStats>> {
  const out: Record<string, PersonStats> = {};
  for (const id of ids) out[id] = { rating: null, reviews: 0, completed: 0 };
  if (!ids.length) return out;
  const { data } = await supabase.from("reviews").select("reviewee_id, rating, deal_id").in("reviewee_id", ids).limit(2000);
  const sums: Record<string, number> = {};
  const deals: Record<string, Set<string>> = {};
  for (const r of data ?? []) {
    const id = r.reviewee_id as string;
    out[id].reviews += 1;
    sums[id] = (sums[id] ?? 0) + (r.rating as number);
    (deals[id] ??= new Set()).add(r.deal_id as string);
  }
  for (const id of ids) {
    if (out[id].reviews) out[id].rating = Math.round((sums[id] / out[id].reviews) * 10) / 10;
    out[id].completed = deals[id]?.size ?? 0;
  }
  return out;
}
