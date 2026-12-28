"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient, getMe } from "@/lib/supabase/server";
import { ACCOUNT_TYPES } from "@/lib/constants";
import { friendlyError } from "@/lib/errors";
import type { ActionState } from "@/components/forms";

const str = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim() : "");

export async function updateProfile(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const me = await getMe();
  if (!me) return { error: "Please sign in." };
  const username = str(fd.get("username")).toLowerCase();
  const display_name = str(fd.get("display_name"));
  const account_type = str(fd.get("account_type"));
  const city = str(fd.get("city"));
  const bio = str(fd.get("bio"));
  const audience = str(fd.get("audience"));
  const avatar = str(fd.get("avatar"));
  let avatar_path: string | null = null;
  let work_photos: string[] = [];
  try {
    const a = JSON.parse(avatar || "[]");
    avatar_path = Array.isArray(a) && typeof a[0] === "string" ? a[a.length - 1] : null;
    const w = JSON.parse(str(fd.get("work_photos")) || "[]");
    work_photos = Array.isArray(w) ? w.filter((x) => typeof x === "string").slice(0, 12) : [];
  } catch {
    return { error: "Something was wrong with the photos. Remove them and add them again." };
  }
  const work_links = str(fd.get("work_links")).split(/\s+/).filter(Boolean).slice(0, 10);

  if (!/^[a-z0-9_]{3,24}$/.test(username)) return { error: "Usernames are 3–24 characters: lowercase letters, numbers and _." };
  if (!display_name || display_name.length > 80) return { error: "Enter your name (up to 80 characters)." };
  if (!(account_type in ACCOUNT_TYPES)) return { error: "Choose what describes you best." };
  if (bio.length > 2000 || audience.length > 500 || city.length > 80) return { error: "One of the fields is too long." };
  if (!work_links.every((l) => /^https?:\/\/\S+$/.test(l) && l.length <= 500)) return { error: "Links must start with http:// or https://" };
  if (avatar_path && !avatar_path.startsWith(`${me.id}/`)) return { error: "That photo can't be used." };
  if (!work_photos.every((p) => p.startsWith(`${me.id}/`))) return { error: "One of the photos can't be used." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ username, display_name, account_type, city, bio, audience, avatar_path, work_photos, work_links })
    .eq("id", me.id);
  if (error) return { error: friendlyError(error) };
  if (fd.get("adult") === "on" && !me.adult_confirmed_at) {
    const { error: e2 } = await supabase.rpc("confirm_adult");
    if (e2) return { error: friendlyError(e2) };
  }
  revalidatePath("/", "layout");
  redirect(`/u/${username}`);
}
