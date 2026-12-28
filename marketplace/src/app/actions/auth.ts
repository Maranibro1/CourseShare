"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { ACCOUNT_TYPES } from "@/lib/constants";
import type { ActionState } from "@/components/forms";

const str = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim() : "");

function safeNext(next: string): string {
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/";
}

export async function signUp(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const email = str(fd.get("email")).toLowerCase();
  const password = typeof fd.get("password") === "string" ? (fd.get("password") as string) : "";
  const username = str(fd.get("username")).toLowerCase();
  const displayName = str(fd.get("display_name"));
  const accountType = str(fd.get("account_type"));
  const city = str(fd.get("city"));
  const adult = fd.get("adult") === "on";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Please enter a valid email address." };
  if (password.length < 8) return { error: "Your password needs at least 8 characters." };
  if (!/^[a-z0-9_]{3,24}$/.test(username)) return { error: "Usernames are 3–24 characters: lowercase letters, numbers and _." };
  if (!displayName || displayName.length > 80) return { error: "Please enter your name or your company's name." };
  if (!(accountType in ACCOUNT_TYPES)) return { error: "Please choose what describes you best." };
  if (!adult) return { error: "You must be 18 or older to use the marketplace." };

  const supabase = await createClient();
  const { data: free } = await supabase.rpc("username_available", { p_username: username });
  if (free === false) return { error: "That username is taken. Please try another." };

  const origin = (await headers()).get("origin") ?? "";
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: origin ? `${origin}/auth/callback` : undefined,
      data: { username, display_name: displayName, account_type: accountType, city, adult_confirmed: "true" },
    },
  });
  if (error) {
    if (/already registered|already exists/i.test(error.message)) return { error: "An account with this email already exists. Try signing in." };
    if (/not authorized|invalid/i.test(error.message)) return { error: `Sign-up was refused: ${error.message}` };
    return { error: error.message };
  }
  if (!data.session) {
    return { ok: "Almost there: we sent you an email. Open the link in it to confirm your account, then sign in." };
  }
  redirect("/profile/edit?welcome=1");
}

export async function signIn(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const email = str(fd.get("email")).toLowerCase();
  const password = typeof fd.get("password") === "string" ? (fd.get("password") as string) : "";
  if (!email || !password) return { error: "Please enter your email and password." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (/confirm/i.test(error.message)) return { error: "Please confirm your email first: open the link we sent you." };
    return { error: "That email and password don't match an account." };
  }
  redirect(safeNext(str(fd.get("next"))));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
