import "server-only";

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing setting ${name}. Add it in Vercel → Project → Settings → Environment Variables.`);
  return v;
}

export const env = {
  supabaseUrl: () => need("NEXT_PUBLIC_SUPABASE_URL"),
  supabaseAnonKey: () => need("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  systemSecret: () => need("APP_SYSTEM_SECRET"),
  paymentProvider: (): "sandbox" | "stripe" => (process.env.PAYMENT_PROVIDER === "stripe" ? "stripe" : "sandbox"),
  cronSecret: () => process.env.CRON_SECRET ?? "",
};
