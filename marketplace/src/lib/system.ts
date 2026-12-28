import "server-only";
import { createAnonClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";

// Calls a database function that only the server may use. The secret proves the call comes from here.
export async function sys<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await createAnonClient().rpc(fn, { p_secret: env.systemSecret(), ...args });
  if (error) throw new Error(error.message);
  return data as T;
}
