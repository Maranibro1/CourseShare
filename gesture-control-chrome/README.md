# Gesture Control for Chrome (Chromebook)

Control web pages with hand gestures in front of your webcam. Move a cursor,
click, drag, scroll, talk to Claude, and turn it off, all without touching
the touchpad.

![Gesture Control on a web page](docs/preview-example.png)

*The orange dot is your gesture cursor. The box in the corner shows the
status, the gesture it sees, the FPS, your hand's outline and the yellow
**active zone**.*

---

## The 5 gestures (cheat sheet)

| # | Gesture | What it does |
|---|---------|--------------|
| 1 | ☝️ **Index finger up** (other fingers folded), move your hand | Moves the orange cursor dot |
| 2 | 🤏 **Pinch** thumb + index together | Quick pinch = **click**. Hold the pinch (~0.6 s) = **drag**; open your fingers to drop |
| 3 | ✌️ **Index + middle up**, move your hand | **Scrolls** up / down / left / right. Move further or faster to scroll more |
| 4 | ✊ **Fist** (thumb tucked in), hold 2 seconds | **Turns Gesture Control off**. A countdown appears; open your hand to cancel |
| 5 | 👋 **Wave** (open hand, side to side ~3 times) | **Opens Claude** (claude.ai) and presses its microphone button. The cursor pauses. **Wave again** to come back |

Tips:
- Keep your hand inside the **yellow box** in the preview. That box covers the whole page.
- To click precisely: point at the target, hold still, then pinch. The dot freezes while you pinch.
- A thumbs-up is **not** a fist, so it won't turn anything off.

**Ways to turn it off:** make a fist for 2 s, click the ✋ toolbar button,
press **Alt+Shift+G**, press **Q** (when not typing in a text box), or
**emergency stop:** move your real touchpad pointer into any corner of the page.

---

## Install it on your Chromebook (one time, about 5 minutes)

### 1. Download
1. Open this link while signed in to GitHub:
   **https://github.com/maranibro1/CourseShare/archive/refs/heads/claude/confident-feynman-7foegr.zip**
2. Open the **Files** app → **Downloads**, and double-click the ZIP you just downloaded.
   It opens like a folder.
3. Inside it, find the folder **`gesture-control-chrome`**. Right-click it → **Copy**.
4. Go back to **Downloads** (left side), right-click an empty area → **Paste**.
   You now have a normal `gesture-control-chrome` folder in Downloads.
   (Don't delete it later: Chrome runs the extension from this folder.)

### 2. Add it to Chrome
1. In Chrome, type **`chrome://extensions`** in the address bar and press Enter.
2. Turn on **Developer mode** (switch at the top right).
3. Click **Load unpacked**.
4. Choose **Downloads → gesture-control-chrome** and click **Open**.
5. "Gesture Control" appears in the list, and a **Setup** page opens.

> If "Developer mode" is greyed out, the Chromebook is managed by a school or
> work, which blocks installing extensions this way. Ask the administrator.

### 3. Setup page
1. Click **Allow camera**, then **Allow** when Chrome asks.
2. Pin the button: click the puzzle piece 🧩 at the top right of Chrome, then the pin 📌 next to **Gesture Control**.

### 4. Use it
1. Go to any **website** (for example google.com or youtube.com).
   It can't run on Chrome's own pages, such as the New Tab page or Settings.
2. Click the **✋ Gesture Control** button (or press **Alt+Shift+G**).
3. After a few seconds the preview box appears in the bottom corner, saying **"Ready - show your hand!"**
4. Hold up your index finger and move it.

It keeps working as you switch tabs. The preview moves with you.

---

## Talking to Claude (the wave)

There's no Claude desktop app for Chromebooks, so the wave **opens claude.ai**
(or switches to it if it's already open) and **tries to press its microphone
button** so you can start talking. The cursor pauses while you talk; **wave
again** to get it back.

- The first time, claude.ai asks to use your **microphone**: click **Allow**.
- If Claude's website changes and the button can't be found, a note appears.
  Wave to get the cursor back and pinch the microphone button yourself.
- You can also use ChromeOS's own dictation: turn it on in Settings →
  Accessibility → Keyboard and text input → **Dictation**. Then press
  **Search + D** to speak into any text box.

---

## Changing settings

All adjustable values are in **`settings.json`** in the `gesture-control-chrome` folder,
each with a note explaining it.

1. In the Files app, right-click `settings.json` → **Open with** → **Text**.
2. Change a value and save (Ctrl+S).
3. Go to `chrome://extensions` and click the **reload ↻** arrow on Gesture Control.
4. Start it again.

The most useful settings:

| Setting | What it changes |
|---------|-----------------|
| `smoothing` | 0 = fast but jittery, 0.95 = very smooth but laggy |
| `active_zone_width` / `_height` | Size of the yellow box (smaller = less hand movement) |
| `click_hold_time`, `click_cooldown` | Click timing (raise them if you get accidental clicks) |
| `drag_hold_time` | Pinch longer than this = drag |
| `scroll_speed` | Scrolling speed |
| `wave_min_swings`, `wave_min_distance` | How big a wave must be |
| `fist_hold_time` | Seconds to hold a fist before it turns off |
| `hand` | `"any"`, `"right"` or `"left"` |
| `input_mode` | `"simulated"` (default) or `"real"`; see below |
| `processor` | `"auto"`, `"gpu"` or `"cpu"`, if the FPS is low |
| `preview_corner`, `preview_width` | Where the preview sits and how big it is |
| `talk_to_claude` | What the wave does |

If you make a typing mistake, the Setup page (right-click the ✋ button →
Options) tells you which line, and safe defaults are used.

**`input_mode`:** "simulated" tells the page it was clicked, which works on
most websites with no warnings. Choose "real" if some site ignores your
clicks. Chrome then makes genuine clicks, but shows a bar saying *"Gesture
Control started debugging this browser"* while it's on. That's expected;
don't click Cancel.

---

## Limits (Chrome's rules)

- It works **inside Chrome tabs only**. It can't control the Files app,
  ChromeOS settings, the shelf, or Chrome's own pages (`chrome://...`, the
  Chrome Web Store).
- It controls the **page you're looking at**, not other windows.
- Dragging works for things like sliders, maps and draggable items. Selecting
  text by dragging needs `input_mode: "real"`.

## Troubleshooting

- **Nothing appears:** make sure you're on a normal website (not the New Tab page), then click ✋ again.
- **Setup page says the camera isn't allowed:** click the camera icon in the address bar of the Setup page → "Always allow", then Allow camera again. Close Meet/Zoom if they're using the camera.
- **Cursor too shaky:** raise `smoothing` (e.g. 0.8). **Too slow:** lower it (e.g. 0.5).
- **Low FPS (under 10):** set `processor` to `"cpu"` or `"gpu"` and compare. Good lighting also helps.
- **Hand not detected:** face a window or lamp, and keep your hand 40-80 cm from the camera.

---

## For later changes: how it's organised

```
gesture-control-chrome/
├── manifest.json        tells Chrome what the extension is and may do
├── settings.json        all adjustable values, with explanations
├── background.js        manager: start/stop, tabs, opening Claude, real clicks
├── offscreen.js/.html   hidden page: camera + hand tracking + the "brain"
├── content.js           runs in web pages: cursor, preview, clicks, scrolling, Q / corner stop
├── setup.html/.js/.css  setup page (camera permission, cheat sheet)
├── lib/
│   ├── gestures.js      recognises gestures from the 21 hand points
│   ├── controller.js    gestures -> actions, modes, safety rules
│   ├── cursor.js        active zone + smoothing
│   └── settings.js      reads settings.json
├── vendor/mediapipe/    Google's MediaPipe hand tracking (bundled, Apache 2.0)
├── models/              hand-tracking model
└── tests/               automatic tests (run: node --test tests/*.test.mjs)
```
