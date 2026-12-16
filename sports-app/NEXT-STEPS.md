# Next steps: database, accounts and streaming

Today every account lives on one phone. To let players, coaches, referees and fans on different phones find each other, the app needs an online backend. This plan keeps the app as it is and swaps the local store for an online one, one piece at a time.

## 1. Pick a backend

**Recommended: [Supabase](https://supabase.com)** (Postgres database, sign-in, file storage, realtime updates and edge functions in one service, with a free tier). Firebase also works; the steps are the same.

What you do:

1. Create a Supabase project. Note the **Project URL** and the **anon public key** (Settings → API).
2. Turn on sign-in methods: phone number (SMS) and email, plus Google if you want it (Authentication → Providers).
3. Send me the URL and the anon key (never the `service_role` key). I add `@supabase/supabase-js`, a sign-in screen and the database tables below.

## 2. Database tables

Each table matches a type that already exists in `src/lib/types.ts`, so the screens don't change.

| Table | Holds | Who can write |
| --- | --- | --- |
| `profiles` | One row per account: role, sport, name, username, country, photo URL, attributes, XP | The owner |
| `assessments` | Every rating change: source (AI or referee), before, after, note, referee id | AI: the owner, through an edge function that checks the 6-point cap and the 24-hour cooldown. Referee: only a certified referee in the same sport |
| `certificates` | Referee certificates with score and code | Edge function after a passed exam, so the result can't be forged |
| `teams`, `team_members` | Teams and rosters | The team's coach or club |
| `leagues`, `games` | Leagues, fixtures, results, ticket prices | The organiser |
| `opportunities`, `applications` | Tryouts and camps; who applied and the decision | The coach decides; the athlete applies |
| `posts`, `comments`, `likes`, `follows` | The feed | The author |
| `messages` | Direct messages | The sender; only the two people can read them |
| `tickets`, `orders`, `products` | Tickets and merch | Edge function after payment |
| `notifications` | Activity | Server only |

Rules to switch on from day one:

- **Row-level security on every table.** For example, `profiles` can be read by everyone but updated only where `auth.uid() = id`.
- Attributes can **only** change through the assessment function, never by editing a profile row, so nobody can give themselves a 99.
- Under-18 messaging rules from the app enforced in the database too (a policy on `messages`).
- Profile photos and highlights in Supabase Storage buckets, with size limits (2 MB photo, 100 MB video).

## 3. Moving the app over

1. Add sign-in. Each Supabase user becomes one account (one role, one sport, as now). The account switcher keeps working: it signs out of one and into another.
2. Replace the reads in `src/lib/view.ts` (`buildView`) with database queries. The screens only use `useView()`, so they keep working.
3. Replace each store action in `src/lib/store.ts` (`deliver(...)` calls are exactly the places where one account writes to another) with an insert or update.
4. Keep the local store as an offline cache, so the app still opens without a connection.
5. Realtime: subscribe to `messages`, `notifications` and `games` so chats and live scores update instantly.
6. Push notifications: Firebase Cloud Messaging with the `@capacitor/push-notifications` plugin.

Rough effort: about one to two weeks of development for sign-in, the tables, security rules and the switch-over.

## 4. Live streaming

Today "Record a game" saves the video on the phone. To let fans watch live:

**Recommended: [Mux](https://mux.com) Live** (or Cloudflare Stream; LiveKit or Agora if you want interactive, sub-second video calls).

How it works:

1. The organiser taps **Go live**. The backend (an edge function) asks Mux for a live stream and gets back an RTMP ingest URL and a stream key.
2. The phone sends video to that RTMP URL. In a Capacitor app this needs a native RTMP or WebRTC (WHIP) publisher plugin; Mux accepts both.
3. Mux turns it into an HLS playback URL. The app stores it on the `games` row, and the Watch screen plays it with a video player (hls.js on the web, the native player on Android).
4. The scoreboard overlay keeps working: the organiser's score updates go through Supabase Realtime and are drawn on top of the video.
5. When the game ends Mux saves the recording, and it becomes a highlight automatically.

What you do: create a Mux account, make an API access token (Settings → Access Tokens) and give it to the backend as a secret. Never put it in the app.

Costs (check current pricing): you pay per minute of video encoded and per minute watched. Small community games are cheap; set a maximum stream length.

## 5. Payments

- Kenya: **M-Pesa Daraja API** (STK Push) for tickets and merch.
- Everywhere else: **Stripe** (cards, Apple Pay, Google Pay) with Stripe Connect, so organisers and store owners get paid out and the app keeps its fee.
- Payments are confirmed by a server webhook. The app never marks something as paid by itself.

## 6. Trust and safety before launch

- Referee verification: an optional upload of a federation licence, checked by an admin, adds a "Federation verified" badge on top of the in-app certificate.
- Coach and club verification the same way.
- Report and block online, with an admin review queue.
- Privacy policy and terms, plus parental consent records for under-18s.
- Google Play listing: a privacy policy URL, a data-safety form and a signed app bundle (`./gradlew bundleRelease`).

## Order I recommend

1. Supabase sign-in + `profiles` + `assessments` (real accounts and trusted ratings).
2. Posts, follows and messages (the community).
3. Teams, games, leagues and opportunities.
4. Payments for tickets and merch.
5. Live streaming.
