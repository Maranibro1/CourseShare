# Gesture Control for Chrome (Chromebook)

Control web pages with hand gestures in front of your webcam. Move a cursor,
click, drag, copy and paste, scroll, dictate to Claude, play music, and turn
it off, all without touching the touchpad.

![Gesture Control on a web page](docs/preview-example.png)

*The orange dot is your gesture cursor. The box in the corner shows the
status, the gesture it sees, the FPS and your hand's outline. Your **whole
camera view** maps onto the whole page.*

---

## The gestures (cheat sheet)

| Gesture | What it does |
|---------|--------------|
| ☝️ **Index finger up** (other fingers folded), move your hand | Moves the orange cursor dot. Finger at the edge of the camera picture = cursor at the edge of the page |
| 🤏 **Quick pinch** (tap thumb + index together) | **Click** |
| 🤏 **Pinch and move** your hand | **Drag** (or select text). Open your fingers to let go |
| 🤏 **Pinch and hold still for 2 s**, then let go | **Copy**: selected text, or the link / text under the cursor. On a **text box**: **paste** what you copied. Your copy stays saved until you copy something else |
| ✌️ **Index + middle up**, move your hand | **Scrolls** up / down / left / right. Move further or faster to scroll more |
| ✊ **Fist** (one hand, thumb tucked in) | **Talk to Claude**: opens claude.ai and starts dictation. The cursor pauses |
| 🖐️ **Open hand** (while talking) | **Stops dictating** and brings the cursor back |
| 🤘 **Rock sign** (index + pinky up), hold 1 s | **Music on / off**. Plays in a background tab |
| ✊✊ **Both hands in fists**, hold 1.5 s | **Turns Gesture Control off**. A countdown appears; open a hand to cancel |

Tips:
- A ring fills up around the cursor while you hold a gesture (copy, talk, music), so you can see it's coming.
- To click precisely: point at the target, hold still, then pinch. The dot freezes while you pinch.
- **Copy and paste:** select text (pinch and move across it), then pinch and hold 2 s to copy.
  Then tap (quick pinch) the text box where it should go, pinch and hold 2 s
  there, and let go: it's pasted. Ctrl+V also works, because the copy goes on
  your Chromebook's clipboard too.
- A thumbs-up is **not** a fist, so it won't trigger anything.

**Ways to turn it off:** both fists for 1.5 s, click the ✋ toolbar button,
press **Alt+Shift+G**, press **Q** (when not typing in a text box), or
**emergency stop:** move your real touchpad pointer into any corner of the page.

> **The "debugging" bar:** while Gesture Control is on, Chrome shows *"Gesture
> Control started debugging this browser"*. That's how it makes real clicks
> that every website accepts. It's expected. If you click **Cancel**, it
> switches to the older "simulated" clicks, which some websites ignore.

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

## Talking to Claude (fist / open hand)

There's no Claude desktop app for Chromebooks, so making a **fist opens
claude.ai** (or switches to it if it's already open) and **tries to press its
microphone button** so you can start talking. The cursor pauses while you
talk. **Open your hand** to stop: it presses the button again and the cursor
comes back.

- The first time, claude.ai asks to use your **microphone**: click **Allow**.
- If Claude's website changes and the button can't be found, a note appears.
  Open your hand to get the cursor back and pinch the microphone button yourself.
- You can also use ChromeOS's own dictation: turn it on in Settings →
  Accessibility → Keyboard and text input → **Dictation**. Then press
  **Search + D** to speak into any text box.

---

## Music (rock sign 🤘)

Hold the rock sign (index and pinky up, middle and ring folded) for a second.
A music tab opens, shows for a moment while the music starts, then you're
taken back to your page and it keeps playing in the background. Rock sign
again closes it.

**Your own music:** right-click the ✋ button → **Options**, paste a YouTube
(or other) link under **Your music link**, and click **Save**. Without one, a
lofi music stream plays.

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
| `active_zone_width` / `_height` | 1.0 = whole camera view. Smaller = less hand movement, less precision |
| `click_hold_time`, `click_cooldown` | Click timing (raise them if you get accidental clicks) |
| `drag_start_distance` | How far a pinch must move to become a drag |
| `copy_paste_hold_time` | Seconds to hold a still pinch to copy / paste |
| `scroll_speed` | Scrolling speed |
| `talk_fist_hold_time`, `talk_stop_hold_time` | How long to hold the fist / open hand |
| `music_url`, `music_hold_time` | Default music link, and how long to hold the rock sign |
| `off_hold_time` | Seconds to hold both fists before it turns off |
| `hand` | `"any"`, `"right"` or `"left"` |
| `input_mode` | `"real"` (default) or `"simulated"`; see below |
| `processor` | `"auto"`, `"gpu"` or `"cpu"`, if the FPS is low |
| `preview_corner`, `preview_width` | Where the preview sits and how big it is |
| `talk_to_claude` | What the fist does |

If you make a typing mistake, the Setup page (right-click the ✋ button →
Options) tells you which line, and safe defaults are used.

**`input_mode`:** "real" (the default) makes genuine clicks that every website
accepts, with Chrome's "debugging" bar showing while it's on. "simulated" only
tells the page it was clicked: no bar, but many websites ignore those clicks.

---

## Limits (Chrome's rules)

- It works **inside Chrome tabs only**. It can't control the Files app,
  ChromeOS settings, the shelf, or Chrome's own pages (`chrome://...`, the
  Chrome Web Store).
- It controls the **page you're looking at**, not other windows.
- Dragging works for things like sliders, maps and draggable items. Selecting
  text by dragging needs `input_mode: "real"` (the default).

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
├── background.js        manager: start/stop, tabs, Claude, copy/paste, music, real clicks
├── offscreen.js/.html   hidden page: camera + hand tracking + the "brain"
├── content.js           runs in web pages: cursor, preview, clicks, scrolling, copy/paste, Q / corner stop
├── setup.html/.js/.css  setup page (camera permission, cheat sheet, your music link)
├── lib/
│   ├── gestures.js      recognises gestures from the 21 hand points
│   ├── controller.js    gestures -> actions, modes, safety rules
│   ├── cursor.js        active zone + smoothing
│   └── settings.js      reads settings.json
├── vendor/mediapipe/    Google's MediaPipe hand tracking (bundled, Apache 2.0)
├── models/              hand-tracking model
└── tests/               automatic tests (run: node --test tests/*.test.mjs)
```
