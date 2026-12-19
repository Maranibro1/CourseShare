"""
The main program: opens the camera, runs the loop, shows the preview.

Run it with the launcher for your system (see README.md) or:
    python -m gesture_control                 # normal
    python -m gesture_control --preview-only  # practise: shows gestures, controls nothing
"""

from __future__ import annotations

import argparse
import os
import platform
import sys
import threading
import time
from pathlib import Path

# Hide MediaPipe's technical start-up messages.
os.environ.setdefault("GLOG_minloglevel", "2")
os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "3")
os.environ.setdefault("OPENCV_LOG_LEVEL", "OFF")  # we explain camera problems ourselves

import warnings  # noqa: E402

# PyAutoGUI triggers a harmless warning on new Python versions; hide it.
warnings.filterwarnings("ignore", category=SyntaxWarning)

import cv2  # noqa: E402

from . import preview  # noqa: E402
from .monitors import enable_windows_dpi_awareness, screen_bounds  # noqa: E402
from .settings import load_settings  # noqa: E402

APP_DIR = Path(__file__).resolve().parent.parent
SETTINGS_PATH = APP_DIR / "settings.json"
MODEL_PATH = APP_DIR / "models" / "hand_landmarker.task"
SYSTEM = platform.system()


_print_lock = threading.Lock()


def log(message: str) -> None:
    """Print one line at a time (the Claude launcher prints from a background thread)."""
    with _print_lock:
        print(message, flush=True)


EVENT_TEXT = {
    "click": "Click",
    "drag_start": "Drag started (button held)",
    "drag_end": "Drag ended (button released)",
    "talk": "Wave -> talking to Claude (cursor paused, wave again to resume)",
    "resume": "Wave -> back to tracking",
}


class PreviewOnlyOutput:
    """Stands in for the real mouse in --preview-only mode: does nothing."""
    def check_failsafe(self): pass
    def move_to(self, x, y): pass
    def click(self): pass
    def press(self): pass
    def release(self): pass
    def scroll(self, dx, dy): pass
    def send_shortcut(self, text): log(f"(preview-only) would press: {text}")
    def cleanup(self): pass


def open_camera(index: int, width: int, height: int, video_file: str | None = None):
    if video_file:
        return cv2.VideoCapture(video_file)
    # On Windows, DirectShow usually opens webcams much faster.
    backends = [cv2.CAP_DSHOW, cv2.CAP_ANY] if SYSTEM == "Windows" else [cv2.CAP_ANY]
    for backend in backends:
        cap = cv2.VideoCapture(index, backend)
        if cap.isOpened():
            cap.set(cv2.CAP_PROP_FRAME_WIDTH, width)
            cap.set(cv2.CAP_PROP_FRAME_HEIGHT, height)
            ok, _ = cap.read()
            if ok:
                return cap
        cap.release()
    return None


CAMERA_HELP = {
    "Darwin": "On a Mac: System Settings > Privacy & Security > Camera, and turn ON "
              "the app you started this from (Terminal). Then run it again.",
    "Windows": "On Windows: Settings > Privacy & security > Camera, and turn ON "
               "'Let desktop apps access your camera'. Also close other apps using the "
               "camera (Zoom, Teams...).",
    "Linux": "Check the webcam is plugged in and not used by another app.",
}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Control your computer with hand gestures.")
    parser.add_argument("--preview-only", action="store_true",
                        help="show the camera and detected gestures without controlling anything")
    parser.add_argument("--video", help=argparse.SUPPRESS)          # testing: use a video file
    parser.add_argument("--max-frames", type=int, help=argparse.SUPPRESS)  # testing
    args = parser.parse_args(argv)

    enable_windows_dpi_awareness()

    settings, warnings = load_settings(SETTINGS_PATH)
    for w in warnings:
        print(f"Settings note: {w}")

    from .hand_tracker import HandTracker, ensure_model
    ensure_model(MODEL_PATH)

    print("Starting camera...")
    cap = open_camera(settings["camera_index"], settings["camera_width"],
                      settings["camera_height"], args.video)
    if cap is None or not cap.isOpened():
        print("\nCould not open the camera.")
        print(CAMERA_HELP.get(SYSTEM, CAMERA_HELP["Linux"]))
        return 1

    tracker = HandTracker(MODEL_PATH, which_hand=settings["hand"],
                          mirrored=settings["mirror_camera"],
                          detection_confidence=settings["detection_confidence"],
                          tracking_confidence=settings["tracking_confidence"])

    if args.preview_only:
        output = PreviewOnlyOutput()
    else:
        from .actions import DesktopOutput
        output = DesktopOutput()

    from .claude_launcher import ClaudeLauncher
    from .controller import GestureController

    bounds, monitors = screen_bounds(settings["monitor"])
    print(f"Found {len(monitors)} monitor(s). Cursor area: {bounds.width} x {bounds.height} "
          f"starting at ({bounds.left}, {bounds.top}).")
    launcher = ClaudeLauncher(settings["talk_to_claude"], output, log=log)
    controller = GestureController(settings, bounds, output, launcher)

    preview.open_window(settings["preview_always_on_top"])
    print("\nRunning! Press Q in the preview window to quit.")
    print("Emergency stop: move your real mouse into any corner of your main screen.\n")

    from .actions import import_pyautogui
    pyautogui = import_pyautogui()
    exit_reason = "You pressed Q."
    fps = 0.0
    last = time.perf_counter()
    start = last
    frames = 0
    failed_reads = 0
    hint = "Q = quit  |  mouse to a corner = emergency stop"
    if args.preview_only:
        hint = "PREVIEW ONLY - nothing is controlled. Q = quit"

    try:
        while True:
            ok, frame = cap.read()
            if not ok:
                failed_reads += 1
                if args.video or failed_reads > 60:
                    exit_reason = ("End of test video." if args.video
                                   else "The camera stopped sending pictures.")
                    break
                cv2.waitKey(10)
                continue
            failed_reads = 0
            now = time.perf_counter()
            dt = now - last
            last = now
            fps = (0.9 * fps + 0.1 / dt) if fps and dt > 0 else (1 / dt if dt > 0 else 0)

            if settings["mirror_camera"]:
                frame = cv2.flip(frame, 1)
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            hand = tracker.detect(rgb, int((now - start) * 1000))

            output.check_failsafe()   # mouse in a corner? -> stops via exception
            info = controller.process(now, hand)
            for event in info.events:
                if event in EVENT_TEXT:
                    log(f"  {EVENT_TEXT[event]}")

            img = preview.draw(frame, hand, info, controller.cursor.zone, fps,
                               settings["preview_width"], hint)
            cv2.imshow(preview.WINDOW_NAME, img)

            # Q always quits - this check runs every frame, in every mode.
            key = cv2.waitKey(1) & 0xFF
            if key in (ord("q"), ord("Q")):
                exit_reason = "You pressed Q."
                break
            if preview.window_closed():
                exit_reason = "The preview window was closed."
                break
            if controller.quit_requested:
                exit_reason = "Fist held - session ended."
                cv2.waitKey(400)  # let you see the final frame
                break
            frames += 1
            if args.max_frames and frames >= args.max_frames:
                exit_reason = "Test frame limit reached."
                break
    except pyautogui.FailSafeException:
        exit_reason = "Emergency stop: the mouse was moved into a screen corner."
    except KeyboardInterrupt:
        exit_reason = "Stopped with Ctrl+C."
    finally:
        controller.shutdown()
        output.cleanup()
        cap.release()
        tracker.close()
        cv2.destroyAllWindows()
        cv2.waitKey(1)

    print(f"\nGesture Control closed. {exit_reason}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
