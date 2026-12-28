import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/forms";
import { PageTitle } from "@/components/ui";
import { signUp } from "@/app/actions/auth";
import { ACCOUNT_TYPES } from "@/lib/constants";
import { getMe, createAnonClient } from "@/lib/supabase/server";

export const metadata = { title: "Join" };

export default async function SignupPage() {
  if (await getMe()) redirect("/");
  const { data: cfg } = await createAnonClient().rpc("get_public_config");
  return (
    <div className="mx-auto max-w-md">
      <PageTitle sub="Browsing, posting and applying are free. One account can both post and apply.">Create your account</PageTitle>
      <ActionForm action={signUp} className="card space-y-4 p-6">
        <div>
          <label className="label" htmlFor="display_name">Your name or company name</label>
          <input className="field" id="display_name" name="display_name" maxLength={80} required autoComplete="name" />
        </div>
        <div>
          <label className="label" htmlFor="username">Username</label>
          <div className="flex items-center gap-2">
            <span className="font-bold text-plum/60">@</span>
            <input className="field" id="username" name="username" required pattern="[a-z0-9_]{3,24}" maxLength={24} autoCapitalize="none" autoComplete="username" />
          </div>
          <p className="hint">3–24 lowercase letters, numbers or _</p>
        </div>
        <div>
          <label className="label" htmlFor="account_type">What describes you best?</label>
          <select className="field" id="account_type" name="account_type" defaultValue="talent">
            {Object.entries(ACCOUNT_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <p className="hint">This only describes you. Every account can post and apply.</p>
        </div>
        <div>
          <label className="label" htmlFor="city">City</label>
          <input className="field" id="city" name="city" defaultValue={cfg?.launch_city ?? ""} maxLength={80} />
        </div>
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input className="field" id="email" name="email" type="email" required autoComplete="email" />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input className="field" id="password" name="password" type="password" minLength={8} required autoComplete="new-password" />
          <p className="hint">At least 8 characters</p>
        </div>
        <label className="flex items-start gap-3 rounded-2xl bg-cream p-3 text-sm text-plum">
          <input type="checkbox" name="adult" required className="mt-0.5 h-5 w-5 accent-orange" />
          <span>I am {cfg?.min_age ?? 18} or older.</span>
        </label>
        <SubmitButton className="btn-primary w-full" pendingText="Creating account…">Create account</SubmitButton>
      </ActionForm>
      <p className="mt-5 text-center text-plum/70">
        Already have an account? <Link href="/login" className="font-bold text-orange-2 underline">Sign in</Link>
      </p>
    </div>
  );
}
