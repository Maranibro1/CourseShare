"""
Draws the small camera preview: hand skeleton, active zone, status,
detected gesture, FPS and the fist countdown.
"""

from __future__ import annotations

import cv2

from .controller import ENDING, TALKING, TRACKING, FrameInfo
from .gestures import HAND_CONNECTIONS, Hand

WINDOW_NAME = "Gesture Control  (press Q to quit)"

# Colours are (Blue, Green, Red)
STATUS_COLOURS = {TRACKING: (80, 200, 80), TALKING: (230, 160, 40), ENDING: (60, 60, 230)}
YELLOW = (0, 215, 255)
WHITE = (255, 255, 255)


def open_window(always_on_top: bool) -> None:
    cv2.namedWindow(WINDOW_NAME, cv2.WINDOW_AUTOSIZE)
    if always_on_top:
        try:
            cv2.setWindowProperty(WINDOW_NAME, cv2.WND_PROP_TOPMOST, 1)
        except Exception:  # noqa: BLE001 - not supported on some Linux setups
            pass


def window_closed() -> bool:
    """True if the user closed the preview with the window's X button."""
    try:
        return cv2.getWindowProperty(WINDOW_NAME, cv2.WND_PROP_VISIBLE) < 1
    except cv2.error:
        return True


def _text(img, text, org, scale=0.5, colour=WHITE, thickness=1, box=True):
    """Write text; with box=True it sits on a dark box so it's readable on any background."""
    if box:
        (tw, th), base = cv2.getTextSize(text, cv2.FONT_HERSHEY_SIMPLEX, scale, thickness)
        x, y = org
        cv2.rectangle(img, (x - 3, y - th - 4), (x + tw + 3, y + base + 1), (25, 25, 25), -1)
    cv2.putText(img, text, org, cv2.FONT_HERSHEY_SIMPLEX, scale, colour, thickness, cv2.LINE_AA)


def draw(frame, hand: Hand | None, info: FrameInfo, zone: tuple[float, float, float, float],
         fps: float, target_width: int, hint: str = ""):
    """Draw everything on a copy of the frame, resized to target_width."""
    h, w = frame.shape[:2]
    scale = target_width / w
    img = cv2.resize(frame, (target_width, int(h * scale)))
    h, w = img.shape[:2]

    # Active zone rectangle
    x0, y0, x1, y1 = zone
    cv2.rectangle(img, (int(x0 * w), int(y0 * h)), (int(x1 * w), int(y1 * h)), YELLOW, 1)

    # Hand skeleton
    if hand is not None:
        pts = [(int(x * w), int(y * h)) for x, y in hand.norm]
        for a, b in HAND_CONNECTIONS:
            cv2.line(img, pts[a], pts[b], (230, 230, 230), 2, cv2.LINE_AA)
        for i, p in enumerate(pts):
            cv2.circle(img, p, 4 if i in (4, 8, 12) else 3, (40, 90, 255) if i == 8 else (0, 200, 0), -1)

    # Top bar: status / gesture / FPS
    colour = STATUS_COLOURS.get(info.status, WHITE)
    cv2.rectangle(img, (0, 0), (w, 44), (30, 30, 30), -1)
    cv2.circle(img, (12, 14), 6, colour, -1)
    _text(img, info.status, (24, 19), 0.5, colour, box=False)
    _text(img, f"FPS {fps:4.1f}", (w - 80, 19), 0.45, box=False)
    hand_label = f" [{hand.handedness} hand]" if hand else "  (no hand seen)"
    _text(img, f"Gesture: {info.gesture.value}{hand_label}", (8, 38), 0.42, box=False)

    # Fist countdown, big in the middle
    if info.countdown is not None:
        secs = max(info.countdown, 0.0)
        _text(img, f"Closing in {secs:.1f}s", (w // 2 - 100, h // 2), 0.8, (90, 90, 255), 2)
        _text(img, "open your hand to cancel", (w // 2 - 100, h // 2 + 30), 0.5)

    if info.status == TALKING:
        _text(img, "Cursor paused - wave again to resume", (8, h - 30), 0.45, (230, 160, 40))

    if info.message:
        _text(img, info.message, (8, h - 10), 0.55, YELLOW, 1)
    elif hint:
        _text(img, hint, (8, h - 10), 0.4)
    return img
