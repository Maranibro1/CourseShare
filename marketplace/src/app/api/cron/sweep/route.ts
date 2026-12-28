import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { sweep } from "@/lib/settle";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

// Called once a day by Vercel Cron. Finishes anything left half-done: expired problem windows,
// payouts and refunds that need retrying, and AI checks that never completed.
export async function GET(request: NextRequest) {
  const secret = env.cronSecret();
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const due = await sweep();
  return NextResponse.json({
    ok: true,
    handled: Object.fromEntries(Object.entries(due).map(([k, v]) => [k, (v as unknown[]).length])),
  });
}
