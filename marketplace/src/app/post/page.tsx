import { redirect } from "next/navigation";
import { PageTitle, Notice } from "@/components/ui";
import { createClient, getMe } from "@/lib/supabase/server";
import { PostForm } from "./PostForm";
import Link from "next/link";

export const metadata = { title: "Post a listing" };

export default async function PostPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const me = await getMe();
  const { kind } = await searchParams;
  if (!me) redirect(`/login?next=${encodeURIComponent(`/post${kind ? `?kind=${kind}` : ""}`)}`);
  const supabase = await createClient();
  const [{ data: cfg }, { data: profile }] = await Promise.all([
    supabase.rpc("get_public_config"),
    supabase.from("profiles").select("city").eq("id", me.id).single(),
  ]);
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle sub="Add photos, details, a price and dates. You choose who to work with.">Post a listing</PageTitle>
      {!me.adult_confirmed_at ? (
        <Notice>
          Before posting, please confirm you are {cfg?.min_age ?? 18} or older on <Link className="font-bold underline" href="/profile/edit">your profile</Link>.
        </Notice>
      ) : (
        <PostForm
          userId={me.id}
          defaultKind={kind === "need" || kind === "offer" ? kind : null}
          city={profile?.city || cfg?.launch_city || ""}
          currency={cfg?.currency ?? "KES"}
        />
      )}
    </div>
  );
}
