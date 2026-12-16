# Sports App

Your player card, your path into the game. A mobile app for athletes, coaches, club owners, league owners, referees and fans in 11 sports: basketball, soccer, American football, tennis, volleyball, rugby, baseball, cricket, ice hockey, handball and table tennis.

## Install on Android

Download [`release/SportsApp-v1.1.apk`](release/SportsApp-v1.1.apk) to your phone and open it. Android asks you to allow installs from your browser or file manager the first time. The app needs Android 6.0 or newer.

Every push that changes `sports-app/` also builds a debug APK in GitHub Actions (workflow **Sports App**, artifact `SportsApp-debug-apk`).

## What's in it

| Area | What you can do |
| --- | --- |
| Accounts | One role and one sport per account (athlete, coach, club owner, league owner, referee or fan). Add as many accounts as you like on the same phone and switch between them from **Me**. Log out at any time. |
| Profile photo | Taken with the phone's camera inside the app. Photos from the gallery aren't accepted. |
| Player card | Game-style card with your photo, position, OVR and six attributes. Bronze under 50, Silver 50+, Gold 65+, Elite 80+. Flip it for game stats; share it as an image. |
| Ratings | Everyone starts at 40 in every attribute. Ratings change only through an assessment: the AI assessment (fitness tests, a skill test and a rules quiz, judged by the built-in model or by Claude) or a certified referee in your sport. Each assessment can move an attribute by at most 6 points; one AI assessment per day, and each referee can rate a player once per day. |
| Stats | The Me page shows your record, season totals and per-game averages, attributes, rating history, training and game log. Referees see their certificates and calls; organisers see what they run. |
| Levels and XP | Drills, games, highlights and referee work earn XP and levels. XP doesn't change your rating. |
| Training | A 7-day plan for your sport, goal and level, a drill library with timers (3+ sport drills for every sport), and an AI coach. |
| AI coach | Built-in offline advice. Paste an Anthropic API key in Settings for full answers from Claude (`claude-opus-5-5`, streamed, with server-side model fallbacks turned on). |
| Create a game | Answer a short set of questions (sport, teams, date, venue, format, rules, tickets), or describe the game in a sentence and let Claude (or the built-in parser without a key) fill it in. |
| Referee academy | Every sport has 7+ lessons from its official rulebook, a 14 to 16 question pool and 6 match incidents. Each exam draws 12 random questions with shuffled answers; 80% passes. Download or share your certificate as an image. |
| Rankings, teams, leagues, tickets, merch, messages | Everything is created by the accounts on the phone. There are no sample players, teams or games. |
| Safety | Under-18 sign-up needs a parent or guardian's consent. Under-18s can only message coach, club and league accounts unless a parent turns that off behind a PIN. |

## How it works today

- **Nothing is made up.** There are no sample people, teams, leagues, sponsors or live games. Everything you see was created by an account on this phone.
- **Local first.** Accounts, cards, posts, videos and settings are saved on the phone (IndexedDB). Nothing is sent to a server, except Claude requests when you add your own key.
- **Accounts live on the phone.** Accounts on the same phone can follow, message, apply to and rate each other. Reaching people on other phones needs the online backend described in [NEXT-STEPS.md](NEXT-STEPS.md).
- **Demo payments.** Ticket and merch checkouts show the app's fees but no money is charged and no card details are collected.
- **Recording, not streaming.** "Record a game" films your game with a scoreboard and saves it as a highlight. Live streaming to other people needs a streaming service; see [NEXT-STEPS.md](NEXT-STEPS.md).
- Updating from version 1.0 starts fresh: the old sample community is removed.

## Develop

```bash
npm install
```

```bash
npm run dev
```

```bash
npm run typecheck && npm test
```

Build the APK (needs Java 21 and the Android SDK with platform 35):

```bash
npm run android
```

```bash
cd android && ./gradlew assembleDebug
```

The debug APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. For a release build, run `./gradlew assembleRelease` and sign the APK with your own keystore (`zipalign`, then `apksigner`).

Stack: React 18, TypeScript, Vite, Zustand, Capacitor 7. Fonts: Fredoka One for headings, Nunito for body text.
