import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { cache } from "react";
import { env } from "@/lib/env";

// A client that acts as the signed-in person. Database security rules decide what they can see and do.
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(env.supabaseUrl(), env.supabaseAnonKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component: the proxy refreshes the session instead.
        }
      },
    },
  });
}

// A client with no signed-in person, for public reads and for system calls (which carry the secret).
export function createAnonClient() {
  return createPlainClient(env.supabaseUrl(), env.supabaseAnonKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export type Me = {
  id: string;
  username: string;
  display_name: string;
  is_staff: boolean;
  is_verified: boolean;
  adult_confirmed_at: string | null;
  avatar_path: string | null;
};

// The signed-in person, checked with Supabase Auth (not just read from the cookie).
export const getMe = cache(async (): Promise<Me | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, username, display_name, is_staff, is_verified, adult_confirmed_at, avatar_path")
    .eq("id", data.user.id)
    .single();
  return (profile as Me | null) ?? null;
});
