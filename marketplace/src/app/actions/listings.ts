"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient, getMe } from "@/lib/supabase/server";
import { CATEGORIES, type Category } from "@/lib/constants";
import { friendlyError } from "@/lib/errors";
import { toCents } from "@/lib/format";
import type { ActionState } from "@/components/forms";

const str = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim() : "");
const dateOrNull = (v: FormDataEntryValue | null) => {
  const s = str(v);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
};

function parsePhotos(raw: FormDataEntryValue | null, userId: string): string[] | null {
  try {
    const list = JSON.parse(typeof raw === "string" && raw ? raw : "[]");
    if (!Array.isArray(list) || list.length > 8) return null;
    if (!list.every((p) => typeof p === "string" && p.startsWith(`${userId}/`) && p.length < 300)) return null;
    return list;
  } catch {
    return null;
  }
}

export async function createListing(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const me = await getMe();
  if (!me) return { error: "Please sign in to post." };
  const kind = str(fd.get("kind"));
  const category = str(fd.get("category")) as Category;
  const subcategory = str(fd.get("subcategory"));
  const title = str(fd.get("title"));
  const description = str(fd.get("description"));
  const city = str(fd.get("city"));
  const price = toCents(fd.get("price"));
  const starts_on = dateOrNull(fd.get("starts_on"));
  const ends_on = dateOrNull(fd.get("ends_on"));
  const photos = parsePhotos(fd.get("photos"), me.id);

  if (kind !== "need" && kind !== "offer") return { error: "Choose “I need” or “I offer”." };
  if (!(category in CATEGORIES)) return { error: "Choose a category." };
  if (!(subcategory in CATEGORIES[category].subs)) return { error: "Choose a type within the category." };
  if (title.length < 3 || title.length > 120) return { error: "The title needs 3–120 characters." };
  if (description.length < 10 || description.length > 5000) return { error: "Describe it in 10–5000 characters." };
  if (!city || city.length > 80) return { error: "Enter a city." };
  if (!price) return { error: "Enter a price (numbers only, like 25000)." };
  if (starts_on && ends_on && ends_on < starts_on) return { error: "The end date is before the start date." };
  if (!photos) return { error: "Something was wrong with the photos. Remove them and add them again." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("listings")
    .insert({ kind, category, subcategory, title, description, city, price_cents: price, starts_on, ends_on, photos })
    .select("id")
    .single();
  if (error) return { error: friendlyError(error) };
  revalidatePath("/");
  redirect(`/listings/${data.id}?posted=1`);
}

export async function setListingStatus(listingId: string, status: "open" | "closed", _prev: ActionState, _fd: FormData): Promise<ActionState> {
  const me = await getMe();
  if (!me) return { error: "Please sign in." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("listings").update({ status }).eq("id", listingId).eq("owner_id", me.id).select("id");
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return { error: "Only the poster can change this listing." };
  revalidatePath(`/listings/${listingId}`);
  revalidatePath("/");
  return { ok: status === "closed" ? "Listing closed. It no longer shows in the feed." : "Listing reopened." };
}

export async function applyToListing(listingId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const me = await getMe();
  if (!me) return { error: "Please sign in to apply." };
  const message = str(fd.get("message"));
  const price = toCents(fd.get("price"));
  if (!message || message.length > 2000) return { error: "Write a short message (up to 2000 characters)." };
  if (!price) return { error: "Propose a price (numbers only)." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("apply_to_listing", { p_listing: listingId, p_message: message, p_price_cents: price });
  if (error) return { error: friendlyError(error) };
  revalidatePath(`/listings/${listingId}`);
  return { ok: "Application sent. The poster will compare applications and choose. You'll see the result in Activity." };
}

export async function withdrawApplication(applicationId: string, listingId: string, _prev: ActionState, _fd: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("withdraw_application", { p_application: applicationId });
  if (error) return { error: friendlyError(error) };
  revalidatePath(`/listings/${listingId}`);
  return { ok: "Application withdrawn." };
}

export async function declineApplication(applicationId: string, listingId: string, _prev: ActionState, _fd: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("decline_application", { p_application: applicationId });
  if (error) return { error: friendlyError(error) };
  revalidatePath(`/listings/${listingId}/applicants`);
  return { ok: "Declined." };
}

export async function acceptApplication(applicationId: string, _prev: ActionState, _fd: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("accept_application", { p_application: applicationId });
  if (error) return { error: friendlyError(error) };
  redirect(`/deals/${data}`);
}
