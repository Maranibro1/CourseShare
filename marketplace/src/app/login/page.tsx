import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/forms";
import { PageTitle, Notice } from "@/components/ui";
import { signIn } from "@/app/actions/auth";
import { getMe } from "@/lib/supabase/server";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next: rawNext = "/", error } = await searchParams;
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.startsWith("/\\") ? rawNext : "/";
  if (await getMe()) redirect(next);
  return (
    <div className="mx-auto max-w-md">
      <PageTitle sub="Welcome back.">Sign in</PageTitle>
      {error === "link" && <div className="mb-4"><Notice>That link has expired or was already used. Sign in, or sign up again.</Notice></div>}
      <ActionForm action={signIn} className="card space-y-4 p-6">
        <input type="hidden" name="next" value={next} />
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input className="field" id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input className="field" id="password" name="password" type="password" autoComplete="current-password" required />
        </div>
        <SubmitButton className="btn-primary w-full" pendingText="Signing in…">Sign in</SubmitButton>
      </ActionForm>
      <p className="mt-5 text-center text-plum/70">
        New here? <Link href="/signup" className="font-bold text-orange-2 underline">Create a free account</Link>
      </p>
    </div>
  );
}
