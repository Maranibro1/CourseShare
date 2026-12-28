import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";

export default async function MyProfile() {
  const me = await getMe();
  redirect(me ? `/u/${me.username}` : "/login?next=/profile");
}
