# QuizHive

Live multiplayer trivia in yellow, white and black. One person hosts on a big
screen; everyone else joins on their phone with a **6-digit game PIN**, a
**link** or a **QR code**, races the clock, and climbs the leaderboard.

## What it does

- **Make your own trivia.** It asks, step by step:
  1. What's the name of your trivia?
  2. What's the topic?
  3. Your questions: each one has 2 to 4 options. Tap the letter of the right
     one, and pick how long players get (10, 20, 30 or 60 seconds).

  Trivias you make are saved in your browser under **Your trivias**, so you can
  host them again or edit them later. A half-finished trivia is kept as a draft.
- **Or use a ready-made trivia.** Five come built in (General Knowledge,
  Science, Geography, Football, Tech & Internet). Host one as it is, or edit a
  copy. Add more in `library.js`.
- **Invite players.** The lobby shows the game PIN, a join link with a Copy
  button, and a QR code. Players appear on the host's screen as they join; tap a
  name to remove someone.
- **Play.** The question and its options show on the host's screen *and* on
  every player's phone. Players tap their answer before the timer runs out. The
  question closes early once everyone has answered.
- **Scoring.** A right answer is worth 1000 points if instant, sliding to 500 at
  the buzzer. Two or more right in a row adds a streak bonus (+100 each, up to
  +500). After each question the host's screen shows how many picked each
  option and the top 5.
- **XP and the final leaderboard.** At the end there's a podium and a full
  leaderboard. Everyone earns XP: 25 for playing, 10 per right answer, 1 per 20
  points, and a podium bonus (150 / 100 / 50). Each phone keeps its player's
  total XP and level (300 XP per level) between games.

## Run it

Needs Node 18 or newer.

```bash
cd trivia
npm install
npm start
```

Open <http://localhost:3000> on the computer you'll host from. The server also
prints its Wi-Fi address (like `http://192.168.1.20:3000`); when you host from
`localhost`, the join link and QR code use that address automatically, so phones
on the same Wi-Fi can join. Set `PORT` to use another port.

## Put it online (so anyone can join from anywhere)

The easiest free option is [Render](https://render.com). About 5 minutes:

1. Sign in to Render with your GitHub account.
2. Click **New +** → **Web Service**, and pick the `CourseShare` repository.
   (If it isn't listed, click **Configure account** and give Render access to it.)
3. Fill in the form:

   | Setting | Value |
   | --- | --- |
   | Name | anything, e.g. `quizhive` (it becomes `quizhive.onrender.com`) |
   | Branch | the branch QuizHive is on (`main` once it's merged) |
   | Root Directory | `trivia` |
   | Language | Node |
   | Build Command | `npm ci` |
   | Start Command | `npm start` |
   | Instance Type | Free |

   Under **Advanced**, set **Health Check Path** to `/api/health`.
4. Click **Deploy Web Service**. When the log says *QuizHive is running*, open
   the `https://….onrender.com` address at the top of the page. That's your
   site: host from it, and the join link and QR code will point there
   automatically.

Render redeploys by itself each time that branch changes on GitHub.

**About the free plan:** Render puts a free site to sleep after about 15
minutes without visits. The next visit wakes it, which takes up to a minute, so
open the site a minute before you start. Waking up starts fresh, so games from
before the nap are gone (nobody would still be in them). A paid instance stays
awake.

**Other hosts.** Any host that runs Node works: use `trivia` as the folder,
`npm ci` to build and `npm start` to run. The host must set `PORT` (they all
do). There's also a `Dockerfile` for hosts that run containers (Fly.io, Railway,
a VPS). Run just one copy of the server: games live in its memory, and
they're forgotten after 3 idle hours or when it restarts.

## Vercel version (`web/`)

Vercel runs code in short-lived functions that can't hold a live game in
memory, so `web/` is a version for Vercel: one static page, the same game, with
the live connection running over [Supabase Realtime](https://supabase.com/docs/guides/realtime)
(the host's page broadcasts each screen; players' pages publish their name and
answer as presence). It uses the repository's existing Supabase project and its
publishable key, which is meant to be public, and needs no database tables.
Anyone with the link can host or join.

Deploy it on Vercel with **Root Directory** `trivia/web` and no build step
(Framework: Other). `supabase.js` (supabase-js 2.120.1) and `qrcode.js`
(qrcode-generator 1.4.4) are copied in so the page doesn't depend on outside
script hosts.

With no server to referee, a determined player could forge messages; players
trust only the first host they hear in a game, which is fine for friendly
games. Supabase's free plan allows about 200 people connected at once.

## Tests

```bash
npm test
```

## How it's built

- `game.js`: the rules (joining, answering, scoring, streaks, ranks, XP), with
  no networking, so it's easy to test.
- `server.js`: a plain Node HTTP server. A JSON API for actions, and
  Server-Sent Events push each screen its own view of the game, so players never
  receive the right answer before the reveal.
- `library.js`: the ready-made trivias.
- `public/`: the web app. Plain HTML, CSS and JavaScript, no build step.
