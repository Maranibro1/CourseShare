# Gesture Control

Control your computer with hand gestures in front of your webcam: move the
cursor, click, drag, scroll, talk to Claude, and close the app, with no
mouse needed.

> **On a Chromebook?** Use the Chrome extension version instead: see
> [`../gesture-control-chrome`](../gesture-control-chrome/README.md).

![Preview window examples](docs/preview-example.png)

*The preview window shows the status (green = Tracking, red = Ending,
blue = Talking to Claude), the gesture it sees, the FPS, your hand's
skeleton and the yellow **active zone**.*

---

## The 5 gestures (cheat sheet)

| # | Gesture | What it does |
|---|---------|--------------|
| 1 | ☝️ **Index finger up** (other fingers folded), move your hand | Moves the cursor |
| 2 | 🤏 **Pinch** thumb + index together | Quick pinch = **click**. Hold the pinch (over ~0.6 s) = **click and drag**; open your fingers to drop |
| 3 | ✌️ **Index + middle up**, move your hand | **Scrolls** up / down / left / right. Move further or faster to scroll more |
| 4 | ✊ **Fist** (thumb tucked in), hold 2 seconds | **Closes the app**. A countdown appears; open your hand to cancel |
| 5 | 👋 **Wave** (open hand, side to side ~3 times) | **Talk to Claude**: opens Claude and starts voice dictation. The cursor pauses. **Wave again** to come back |

Tips:
- Keep your hand inside the **yellow box** on the preview. That box covers your whole screen.
- To click precisely: point at the target, hold still, then pinch. The cursor freezes while you pinch so it doesn't slip.
- A thumbs-up is **not** a fist, so it won't close the app.

**Two ways to stop at any time:**
- Press **Q** while the preview window is selected.
- **Emergency stop:** move your real mouse quickly into any **corner** of your main screen. This is PyAutoGUI's "failsafe"; it stays on for safety.

---

## How to run it

You only need **Python** installed. Everything else (a private "virtual
environment" and all the libraries) is set up automatically the first
time, which takes a few minutes. After that it starts in seconds.

### Step 1: Get the files onto your computer
Download this project from GitHub (green **Code** button → **Download ZIP**),
unzip it, and open the `gesture-control` folder.

### Step 2: Start it

**Windows:** double-click **`run_windows.bat`**.
If Python isn't installed, it offers to install it for you (type `Y`).

**Mac:** open the **Terminal** app, type `cd ` (with a space), drag the
`gesture-control` folder into the Terminal window, press Enter, then run:
```bash
python3 start.py
```
(Or double-click `run_mac.command`. If macOS says it can't be opened,
right-click it → **Open** → **Open**.)

**Linux:**
```bash
./run_linux.sh
```

### Practice mode (recommended the first time)
Shows the preview and the gestures it recognises **without controlling
your mouse**:
- Windows: open the folder, type `cmd` in the address bar, press Enter, then run `py start.py --preview-only`
- Mac/Linux: `python3 start.py --preview-only`

---

## Permissions you need to grant

### Mac (System Settings → Privacy & Security)
macOS asks the first time; if you clicked "Don't allow", turn these on by hand.
Grant them to the app you start Gesture Control from (**Terminal**):
1. **Camera** → turn on **Terminal**. Without this, the preview stays black or the camera won't open.
2. **Accessibility** → click **+**, add **Terminal** (in Applications → Utilities), and turn it on. Without this, the cursor won't move and clicks won't work.
3. **Microphone**: for talking to Claude, the **Claude** app needs microphone access (it asks the first time you dictate).
4. In the **Claude desktop app**: open Settings → Desktop app and **turn on voice dictation** (it's off by default because it uses Caps Lock).

After changing a permission, **quit Terminal completely (Cmd+Q) and reopen it**.

### Windows (Settings → Privacy & security)
1. **Camera** → turn on **"Let desktop apps access your camera"**.
2. **Microphone** → turn on **"Let desktop apps access your microphone"** (for voice dictation).
3. No extra permission is needed for mouse control. Note: Windows won't let the
   app control windows that are "Run as administrator".

### Linux
- The mouse can only be controlled in an **X11 / "Xorg"** session. On Ubuntu's
  login screen, click the ⚙️ gear and choose **"Ubuntu on Xorg"**.
- If setup fails: `sudo apt install python3-venv python3-tk`

---

## Talking to Claude (the wave)

What a wave does is set in `settings.json` under `"talk_to_claude"`:

- `"action": "claude_desktop"` (current choice) opens the Claude desktop app and starts dictation:
  - **Mac:** double-taps **Option** (opens Claude's Quick Entry), then presses **Caps Lock** (starts dictation). Waving again presses Caps Lock to stop.
  - **Windows:** presses **Ctrl+Alt+Space** (opens Claude), then **Win+H** (Windows' own dictation types your words into Claude, because Claude has no voice shortcut on Windows yet).
  - **Linux:** there's no official Claude desktop app, so it opens claude.ai in your browser.
  - If the Claude app isn't installed, it opens claude.ai in your browser instead.
- `"action": "browser"` opens claude.ai in your web browser.
- `"action": "nothing"` only pauses and resumes the cursor.

If you changed Claude's shortcuts in its settings, type the same keys in
`open_keys` / `voice_keys` (for example `"ctrl+alt+space"`, `"cmd+shift+k"`,
`"double_tap:alt"`).

---

## Adjusting it: `settings.json`

Open `settings.json` in any text editor (Notepad, TextEdit). Every setting
has a note above it. Change a value, save, and restart the app. The most
useful ones:

| Setting | What it changes |
|---------|-----------------|
| `smoothing` | 0 = fast but jittery, 0.95 = very smooth but laggy |
| `active_zone_width` / `_height` | Size of the yellow box (smaller = less hand movement needed) |
| `click_hold_time` | How long a pinch must last to count as a click |
| `drag_hold_time` | Pinch longer than this = drag |
| `click_cooldown` | Minimum time between clicks |
| `scroll_speed` | Scrolling speed |
| `wave_min_swings`, `wave_min_distance` | How big a wave must be (raise if waves trigger by accident) |
| `fist_hold_time` | Seconds to hold a fist before closing |
| `hand` | `"any"`, `"right"` or `"left"` |
| `monitor` | `"all"` monitors, or `1`, `2`… for just one |
| `talk_to_claude` | What the wave opens (see above) |

If you make a typing mistake in the file, the app tells you which line and
uses safe defaults.

---

## Troubleshooting

- **"Could not open the camera"**: check the camera permission (above) and close Zoom/Teams/FaceTime.
- **Cursor doesn't move (Mac)**: Accessibility permission for Terminal, then restart Terminal.
- **Hand not detected**: use good light (face a window or lamp), keep your hand 40–80 cm from the camera, and check `hand` is `"any"`.
- **Cursor too shaky**: raise `smoothing` (e.g. 0.8). **Too slow**: lower it (e.g. 0.5).
- **Accidental clicks**: raise `click_hold_time` (e.g. 0.2) or lower `pinch_threshold` (e.g. 0.25).
- **Voice doesn't start on Mac**: turn on voice dictation in Claude's settings. If Caps Lock still doesn't work, set a custom voice shortcut in Claude and put it in `voice_keys`.

---

## For later changes: how the code is organised

```
gesture-control/
├── start.py                 one-step launcher (sets up .venv, installs, runs)
├── run_windows.bat / run_mac.command / run_linux.sh   double-click launchers
├── settings.json            all adjustable values, with explanations
├── requirements.txt         libraries to install
├── gesture_control/
│   ├── app.py               main program: camera loop + preview window
│   ├── controller.py        the "brain": gestures → actions, modes, safety rules
│   ├── gestures.py          recognises gestures from the 21 hand points
│   ├── hand_tracker.py      MediaPipe hand tracking (downloads its model once)
│   ├── cursor.py            active zone + smoothing
│   ├── monitors.py          multi-monitor support
│   ├── actions.py           mouse/keyboard control + PyAutoGUI failsafe
│   ├── claude_launcher.py   what the wave does
│   ├── preview.py           draws the preview window
│   └── settings.py          reads settings.json
└── tests/                   automatic tests (to run: install pytest in .venv, then `python -m pytest tests`)
```

Built with Python, OpenCV (camera), MediaPipe Hands (hand tracking),
pynput (mouse/keyboard) and PyAutoGUI (failsafe).
