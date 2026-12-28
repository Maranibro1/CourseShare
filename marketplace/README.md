# Media & Sponsorship marketplace

A phone-first website where brands, ad space owners, talent, media teams and sports organisations post what
they **need** or **offer**, apply to each other, and do deals safely:

**Apply → poster chooses → both agree terms → buyer pays (money held) → AI checks the deal → work →
seller uploads proof → AI checks the proof → buyer has 72 hours to raise a problem → seller is paid (minus 10%) → reviews.**

If the AI is unsure, or anyone raises a problem, the money stays held and a staff member decides on the **Review desk**.

The rules the app follows are in [CLAUDE.md](CLAUDE.md).

**Live site:** https://media-sponsorship.vercel.app (test mode: no real money moves).

---

## Where things live

| Part | Service | What it does |
| --- | --- | --- |
| Website | **Vercel** (project `media-sponsorship`) | Runs the pages. Re-deploys when this folder changes on GitHub. |
| Database, sign-in, photo storage | **Supabase** (project `media-sponsorship`) | Stores accounts, listings, deals, payments, checks, proof and messages. |
| AI checks | **Claude API** (Anthropic) | Checks each deal after payment and each set of proof. |
| Payments | **Test provider built in** (default) or **Stripe test mode** | Holds the buyer's money until the work is proven. |

## Settings (environment variables)

Set these in Vercel → Project → Settings → Environment Variables. For running on your own computer, put them in
a file called `.env.local` in this folder (never commit that file).

| Name | Needed? | What it is |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Your Supabase project's URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase "publishable" key. Safe to be public. |
| `APP_SYSTEM_SECRET` | Yes | A long random password the server uses to move money and record AI results. Keep secret. Its fingerprint is stored in the database (`private.app_config.system_secret_hash`); if you change it, update that too (see below). |
| `CRON_SECRET` | Yes on Vercel | Random password that lets Vercel's daily clean-up job run. |
| `ANTHROPIC_API_KEY` | Strongly recommended | Turns on the AI checks. **Without it every deal and every proof goes to the Review desk**, which is safe but slow. |
| `PAYMENT_PROVIDER` | Optional | `sandbox` (default: a simulated checkout with "succeeds / declined / cancel" buttons) or `stripe`. |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Only for Stripe | Use **test** keys (`sk_test_…`). Live keys are refused. |
| `NEXT_PUBLIC_APP_NAME` | Optional | The app's name in the header. Default "Media & Sponsorship". |

Changing the system secret: pick a new value, then in Supabase → SQL Editor run
`update private.app_config set system_secret_hash = encode(extensions.digest('NEW-VALUE', 'sha256'), 'hex');`
and set the same value as `APP_SYSTEM_SECRET` in Vercel, then redeploy.

## Settings inside the database

Fee, objection window, currency, launch city and minimum age are in one row. Supabase → SQL Editor:

```sql
select fee_bps, objection_hours, currency, launch_city, min_age from private.app_config;
-- example: change the fee to 8% and the window to 48 hours
update private.app_config set fee_bps = 800, objection_hours = 48;
```

`fee_bps` is the fee in hundredths of a percent (1000 = 10%). A deal keeps the fee it had when both sides agreed.

## Making someone staff (for the Review desk)

Staff can't be set from the website, on purpose. Supabase → SQL Editor:

```sql
update public.profiles set is_staff = true where username = 'your_username';
```

The **Review** tab then appears in that person's menu.

## Running it on your own computer

You need Node.js 20 or newer.

```bash
cd marketplace
npm install
npm run dev
```

Open http://localhost:3000.

## Tests

```bash
npm run typecheck
npm test
```

`npm test` runs unit tests (AI checks, amounts, dates) and database tests. The database tests talk to the real
Supabase project and need four confirmed test accounts with the emails `test-alice@kazitest.dev`,
`test-bob@kazitest.dev`, `test-carol@kazitest.dev` and `test-staff@kazitest.dev`, all with the password in
`TEST_PASSWORD`, all confirmed as 18+, and `test-staff` made staff. Leave `TEST_PASSWORD` unset to skip them.
They create test deals, so run them on a copy of the database, not the one real users are on.

## Switching to Stripe (still test mode)

1. In Stripe (test mode), turn on **Connect** and choose Express accounts.
2. Add `STRIPE_SECRET_KEY` (the `sk_test_…` key) and `PAYMENT_PROVIDER=stripe` in Vercel.
3. Stripe → Developers → Webhooks → add endpoint `https://YOUR-SITE/api/stripe/webhook` with the events
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`,
   `checkout.session.expired`, `account.updated` (tick "listen to events on connected accounts" for the last one).
   Put its signing secret in `STRIPE_WEBHOOK_SECRET`. Redeploy.
4. Sellers set up payouts from the deal page ("set up payouts with Stripe").
5. Check that Stripe supports your launch country, currency and delayed payouts first. For Kenya, M-Pesa
   (for example through a provider that supports holding funds) may suit better: that needs a new provider file
   in `src/lib/payments/`.
