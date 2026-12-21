# Shadow Box

A boxing game you play with your whole body through a webcam, or with the keyboard, mouse or touch. Fight a computer boxer over 3 rounds of 60 seconds. The mirror box in the bottom-right corner shows a red zone where each of his attacks will land.

The game is one file, `index.html`, with no build step (plus `vendor/`, a pinned copy of supabase-js for online play). Open it in Chrome or Edge, or host it on any https site (camera access needs https). Body tracking uses MediaPipe Pose Landmarker (lite, tasks-vision 0.10.14), downloaded from cdn.jsdelivr.net and storage.googleapis.com on first launch. Video never leaves the player's computer.

## Accounts, leaderboards and online fights

Anyone can play as a guest. A free account (username and password, no email) saves solo scores to the leaderboard and unlocks online fights against real people: quick match, or a private room code to share with a friend. Online fights use free aim with kicks allowed, run 3 rounds, and change an Elo rating (K = 32).

Data lives in the Supabase project that also hosts the team's other apps, in tables named `sb_…`. The tables are locked (row level security on, no table access for the browser); the page only calls these functions with the public key:

| Function | Does |
| --- | --- |
| `sb_signup`, `sb_login`, `sb_logout`, `sb_me` | Accounts. Passwords are bcrypt hashes; a login returns a session token, stored hashed. Five wrong passwords lock the account for a minute. |
| `sb_submit_solo` | Saves a finished solo fight. The score is worked out on the server from level, result, strikes landed and health left. One save per 15 seconds. |
| `sb_leaderboard` | Top 25: solo best score, or online rating. |
| `sb_match` | Matchmaking queue: quick match, host a room code, join a code, cancel. |
| `sb_report` | Online results. A reported loss settles the match at once; otherwise both games must agree, or the match is marked disputed and no rating changes. |

During an online fight the two games talk over a Supabase Realtime broadcast channel named after the match. Each game owns its own player's health: it sends its body position about 8 times a second and each strike that lands on the opponent as drawn on its screen, and the defender's game decides whether that strike was dodged or blocked. Strikes show up 0.38 s before they land, so they can be slipped. The host's game runs the round clock and the guest's follows it.

## Levels

Rookie, Easy, Normal, Hard, Expert, Champion, Legend and Nightmare. Easy to Champion follow the design document. Rookie is gentler, and Legend and Nightmare push every setting further. From Hard up, the rival moves around the ring, weaves and slips punches, so you have to aim. From Expert up, free aim is always on.

## Menu options

- **Aim.** *Assisted*: every strike goes to the spot he is open. *Free*: strikes land exactly where you throw them, on his head, body or legs, and miss if he isn't there. On touch screens, free aim removes the punch buttons: you tap where you want to hit.
- **Strikes.** *Punches*, or *Punches and kicks*. Kicking tracks your legs, so stand back far enough that your feet are in view.
- **Your view.** *Follows your body*: the ring tilts and moves with you, so if you crouch or lie down the fight is seen from there. *Fixed*: the view stays level.

## Controls

| Move | Camera | Keyboard and mouse |
| --- | --- | --- |
| Jab / Cross | Punch with left / right hand | J / K, or left / right click where you want to hit |
| Hook | Swing a hand sideways | U |
| Uppercut | Punch upward from below your chin | I |
| Body shot | Punch at his stomach (or duck, then punch) | Hold ↓, then punch |
| Kick / High kick | Kick at him with either leg | L / O, or Shift-click |
| Low kick | Kick at his legs | Hold ↓, then L |
| Block | Both hands up at your face, arms bent | Space (hold) |
| Slip | Lean your head left or right | ← / → |
| Duck | Drop your head quickly | ↓ |
| Lean back | Step back from the camera | ↑ |
| Move around the ring | Step left or right | A / D |
| Pause | | P or Esc |

The rival also kicks: lift your leg or step back from a low kick, and block or lean back from a body kick. If tracking is lost for more than a second and a half, the game pauses. The pause screen has a Recalibrate button.
