import "server-only";
import Stripe from "stripe";

// Test mode only, as the build plan requires. Live keys are refused unless someone deliberately
// sets ALLOW_LIVE_PAYMENTS=true after finishing the "Before taking real money" checklist.
let client: Stripe | null = null;

export function stripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Stripe is selected but STRIPE_SECRET_KEY is not set.");
  if (/^(sk|rk)_live_/.test(key) && process.env.ALLOW_LIVE_PAYMENTS !== "true") {
    throw new Error("Live Stripe keys are refused: this app takes test payments only.");
  }
  client ??= new Stripe(key, { maxNetworkRetries: 2 });
  return client;
}

export function stripeWebhookSecret(): string {
  const s = process.env.STRIPE_WEBHOOK_SECRET;
  if (!s) throw new Error("STRIPE_WEBHOOK_SECRET is not set.");
  return s;
}
