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
- **Or use a ready-made trivia.** Twelve come built in, 15 questions each:
  General Knowledge, Science Starter, Around the World, Football Fever,
  Tech & Internet, Kenya & East Africa, World History, Animals & Nature,
  Space & Stars, Movies & Music, Food & Drink, and Maths & Logic. Host one as it is, or edit a copy. Add more in `library.js`
  (mark the right option with a leading `*`). The library preview ticks each
  right answer ✓.
- **Choose how to play.** After you pick or make a trivia, choose
  **Everyone on their own phone** (online, with a PIN) or **Pass one phone
  around** (Vercel version). In the one-phone mode you type in 2 to 8 player
  names. The app tells you who to pass the phone to, and each player answers on
  their own turn with the timer running; the order moves round one place each
  question. After everyone has answered, the whole group sees the right answer,
  who got it, and the leaderboard. The end has a podium, XP and levels (saved
  per name on that phone), and the answers for every question. A reload picks
  the game back up, and once the page is open it needs no internet.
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
- **The right answer is always shown.** In the Vercel version, after each
  question the host's screen has a big "Right answer" banner, and each phone
  ticks the right option and crosses out a wrong pick ("Your answer"). At the
  end, an **Answers** list goes through every question with its right answer:
  the host sees how many got each one right, and each player sees what they
  picked.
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

## Vercel version (`web/`), with everything in Supabase

Vercel runs code in short-lived functions that can't hold a live game in
memory, so `web/` is a version for Vercel: one static page, with all the data
in the repository's Supabase project:

- **Tables** (`qh_` prefix, next to the `kazi_` ones): `qh_profiles` (one per
  device, with its XP), `qh_trivias` (ready-made and saved trivias),
  `qh_games`, `qh_players` and `qh_answers`. The SQL is in
  [`supabase/migrations/`](supabase/migrations).
- **Closed tables, open functions.** Row level security is on with no
  policies, so the publishable key can't read or write the tables. The page
  calls `qh_*` database functions instead (`qh_create_game`, `qh_find_game`,
  `qh_join`, `qh_answer`, `qh_host`, `qh_state`, `qh_library`,
  `qh_save_trivia`, `qh_top`, ...). They check a random secret key each device
  keeps in its browser (only its SHA-256 hash is stored), so only the host can
  run their game and only you can edit your trivias.
- **Scoring happens in the database**, from the database's clock, so players
  can't fake points. The right answer isn't sent until the question closes.
- **Live updates:** the functions ping the game's Realtime channel
  (`realtime.send`), and each screen then fetches its state. Screens also check
  every few seconds in case a ping is missed.
- **Joining:** the PIN is looked up in `qh_games` before asking for a
  nickname. Reopening the link on the same device puts you back in your place.
- An all-time **Top players** board on the home page ranks devices by XP.

**Live:** https://quizhive-ashy.vercel.app (Vercel project `quizhive`).

The Vercel account isn't connected to GitHub, so the live site is deployed with
a build step that downloads `trivia/web` from this public repository at a fixed
commit (`curl https://codeload.github.com/Maranibro1/CourseShare/tar.gz/<commit>`
unpacked into `public/`). To update it, deploy again with the new commit. Or
connect GitHub in Vercel and set **Root Directory** `trivia/web` with no build
step (Framework: Other); then every push redeploys. `supabase.js` (supabase-js 2.120.1) and `qrcode.js`
(qrcode-generator 1.4.4) are copied in as fallbacks in case jsDelivr is
unreachable.

XP belongs to a device (its browser storage), not an account: clearing site
data starts a new profile. Unfinished drafts in the editor stay in the browser
until you press Save. Supabase's free plan allows about 200 people connected to
Realtime at once.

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
