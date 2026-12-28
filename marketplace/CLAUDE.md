# Media & Sponsorship marketplace — rules for anyone (or any AI) working on this code

A marketplace where either side posts a listing and the other side applies. Brands post needs; ad space
owners, talent, media teams and sports organisations post offers. The poster chooses an applicant, then
the buyer pays before any work begins.

## The seven rules the app must always follow

1. **Both sides can post and both can apply.** One account can do both. Account type only describes a person.
2. **The poster chooses.** Nobody is committed until the poster accepts an applicant *and* both agree the terms.
3. **The buyer pays first.** Work can't start until full payment is confirmed.
4. **AI checks twice:** the accounts and deal before work starts, and the proof before the seller is paid.
5. **The payment provider confirms the money.** AI (or anything else) never decides on its own that a payment has arrived.
6. **A person handles doubt.** If the AI is unsure or either side disagrees, the money stays held and a person decides.
7. **Browsing, posting and applying are free.** A fee (default 10%) is taken only when a deal completes.

## How the code enforces them

- The database (`supabase/migrations/`) is the source of truth. Triggers enforce the deal stage machine:
  a deal can only reach `in_progress` with a payment in `held` **and** a deal check that passed or a staff approval.
  Don't weaken these triggers to make a feature work; change the feature.
- Who is buyer: for a **need** listing the poster buys; for an **offer** listing the poster sells.
- Money and AI results change only through `public.system_*` functions, which require `APP_SYSTEM_SECRET`
  (server-side only, never sent to browsers). There is deliberately **no Supabase service-role key** in the app.
- `system_confirm_payment` is called only after the provider confirms (Stripe webhook signature or a direct
  Stripe lookup; the sandbox provider's own checkout page in test mode). Wrong amounts, duplicates and late
  payments are marked `duplicate` and refunded.
- AI checks (`src/lib/ai.ts`) never pass by default: no key, errors, timeouts, refusals, cut-offs or low
  confidence all mean `needs_review`. User text is JSON-encoded inside `<marketplace_data>` and treated as data.
- Payouts and refunds use idempotency keys so a retry can never pay twice.
- Payments stay in **test mode**. Live Stripe keys are refused unless `ALLOW_LIVE_PAYMENTS=true`.
  Never store card details: checkout happens on the provider's page.
- Row level security is on for every table. Every new table needs RLS and explicit grants.

## Commands

- `npm run dev` — local site at http://localhost:3000
- `npm run typecheck`, `npm test` (unit tests + database tests; the database tests need test accounts, see README)
- `npm run build`

Explain things to the owner in plain words: they are not a coder.
