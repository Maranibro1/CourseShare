import { redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/forms";
import { PhotoPicker } from "@/components/PhotoPicker";
import { Notice, PageTitle } from "@/components/ui";
import { updateProfile } from "@/app/actions/profile";
import { ACCOUNT_TYPES } from "@/lib/constants";
import { createClient, getMe } from "@/lib/supabase/server";

export const metadata = { title: "Edit profile" };

export default async function EditProfile({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const me = await getMe();
  if (!me) redirect("/login?next=/profile/edit");
  const { welcome } = await searchParams;
  const supabase = await createClient();
  const [{ data: p }, { data: cfg }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", me.id).single(),
    supabase.rpc("get_public_config"),
  ]);
  if (!p) redirect("/");
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle sub="Show your work and your audience. A good profile gets chosen more often.">Your profile</PageTitle>
      {welcome && <div className="mb-4"><Notice tone="green">Welcome! Add a photo and a few words about yourself, then start browsing or posting.</Notice></div>}
      <ActionForm action={updateProfile} className="space-y-5">
        <div className="card space-y-4 p-5">
          <PhotoPicker userId={me.id} name="avatar" initial={p.avatar_path ? [p.avatar_path] : []} max={1} label="Profile photo or logo" />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="display_name">Name</label>
              <input className="field" id="display_name" name="display_name" defaultValue={p.display_name} required maxLength={80} />
            </div>
            <div>
              <label className="label" htmlFor="username">Username</label>
              <input className="field" id="username" name="username" defaultValue={p.username} required pattern="[a-z0-9_]{3,24}" maxLength={24} autoCapitalize="none" />
            </div>
            <div>
              <label className="label" htmlFor="account_type">What describes you best?</label>
              <select className="field" id="account_type" name="account_type" defaultValue={p.account_type}>
                {Object.entries(ACCOUNT_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="city">City</label>
              <input className="field" id="city" name="city" defaultValue={p.city} maxLength={80} />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="bio">About you</label>
            <textarea className="field min-h-28" id="bio" name="bio" defaultValue={p.bio} maxLength={2000} placeholder="What you do, past work, who you've worked with…" />
          </div>
          <div>
            <label className="label" htmlFor="audience">Audience</label>
            <input className="field" id="audience" name="audience" defaultValue={p.audience} maxLength={500} placeholder="e.g. 40k Instagram followers, mostly Nairobi 18–30; or 12,000 daily passengers" />
          </div>
        </div>
        <div className="card space-y-4 p-5">
          <PhotoPicker userId={me.id} name="work_photos" initial={p.work_photos ?? []} max={12} label="Photos of your work" />
          <div>
            <label className="label" htmlFor="work_links">Links to your work</label>
            <textarea className="field min-h-20" id="work_links" name="work_links" defaultValue={(p.work_links ?? []).join("\n")} placeholder="One link per line: YouTube, Instagram, portfolio…" />
          </div>
        </div>
        {!p.adult_confirmed_at && (
          <label className="card flex items-start gap-3 p-4 text-sm text-plum">
            <input type="checkbox" name="adult" className="mt-0.5 h-5 w-5 accent-orange" />
            <span>I confirm I am {cfg?.min_age ?? 18} or older. (Needed before posting or applying.)</span>
          </label>
        )}
        <SubmitButton className="btn-primary w-full sm:w-auto" pendingText="Saving…">Save profile</SubmitButton>
      </ActionForm>
    </div>
  );
}
