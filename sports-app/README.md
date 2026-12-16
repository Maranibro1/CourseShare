# Sports App

Your player card, your path into the game. A mobile app for athletes, coaches, club owners, league owners, referees and fans in basketball, soccer, American football, tennis, volleyball and rugby.

## Install on Android

Download [`release/SportsApp-v1.0.apk`](release/SportsApp-v1.0.apk) to your phone and open it. Android asks you to allow installs from your browser or file manager the first time. The app needs Android 6.0 or newer.

Every push that changes `sports-app/` also builds a debug APK in GitHub Actions (workflow **Sports App**, artifact `SportsApp-debug-apk`).

## What's in it

| Area | What you can do |
| --- | --- |
| Player card | Trading-card profile with photo, position, physical stats, game stats, overall rating, rank and highlights. Bronze, Silver, Gold and Elite tiers. Flip it for season stats; share it as an image to Instagram, TikTok, WhatsApp and more. |
| Levels and XP | Drills, games, highlights and referee work earn XP. Training raises attributes (speed, power, skill, stamina, game IQ, agility), with smaller gains near the top. |
| Training | A personalised 7-day plan for your sport, goal and level; a drill library with step-by-step timers; links to training videos; an AI coach. |
| AI coach | Built-in offline advice based on your card and plan. Paste an Anthropic API key in Settings to get full answers from Claude (`claude-opus-5-5`, streamed, with server-side model fallbacks turned on). |
| Rankings | By sport, country, position and age group. |
| Play | Apply with your card to clubs, tryouts, games, drafts and camps; answer game requests from coaches; Player mode, a game-style dashboard with quests. |
| Coaches and clubs | Scout and shortlist players, send game requests, post opportunities, create teams and set lineups on a field view. |
| Leagues | Create round-robin leagues, enter results, live tables. |
| Tickets | Book games, QR-code tickets, organisers schedule games and set prices. |
| Merch | Team, league and player stores, cart and checkout; open your own store and see sales. |
| Sponsorships | Apply to brands once you reach their level and follower requirements. |
| Live | Live game centre with play-by-play; **Go live** films your game with a scoreboard burned into the video and saves it as a highlight. |
| Referee academy | Lessons and an exam for each sport, an in-app certificate, then online officiating of match incidents. |
| Custom games | Your own formats and rules; schedule or log games with them. |
| Social | Feed, posts with photos, comments, likes, follows, direct messages, notifications, block. |
| Safety | Under-18 sign-up needs a parent or guardian's consent. Under-18s can only message verified coaches, clubs and leagues unless a parent turns that off behind a PIN. |
| Low-data mode | Smaller photos and recordings, no video preloading, fewer feed images. |

## How it works today

- **Local first.** Your card, training, posts, videos and settings are saved on the phone (IndexedDB). Nothing is sent to a server, except AI coach questions when you add your own Claude key.
- **Sample community.** The players, teams, leagues, opportunities, stores, sponsors and live games around you are a generated sample community, so every feature can be used straight away. Coaches reply to applications, players answer messages and fans buy from your store on a timer.
- **Demo payments.** Ticket, merch and sponsorship screens show the app's fees (5% booking fee, 8% of merch sales, 10% of sponsorships) but no money is charged and no card details are collected.
- **Go live** records on the phone. Broadcasting to other users needs a streaming server.

Making the community real (accounts, a shared database, real payments, streaming) means adding a backend; the screens and data types are already split so that `src/data/world.ts` can be replaced by API calls.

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
