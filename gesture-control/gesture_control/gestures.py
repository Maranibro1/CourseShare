"""
Turns hand landmarks (21 points on the hand) into one of the gestures.

This file contains only maths: no camera, no mouse. That makes it easy to
test (see tests/test_gestures.py).

MediaPipe numbers the 21 hand points like this:
    0 = wrist
    1-4   thumb  (4 = thumb tip)
    5-8   index  (5 = knuckle, 6 = middle joint, 8 = fingertip)
    9-12  middle finger
    13-16 ring finger
    17-20 pinky

The ONLY gestures that do anything are:
    POINT  - only the index finger up            -> move cursor
    PINCH  - thumb tip touching index tip        -> click / drag
    SCROLL - index + middle up, others folded    -> scroll
    FIST   - all four fingers folded             -> (held) quit
    OPEN   - all four fingers up                 -> used only for the wave
Anything else is NONE and does nothing.
"""

from __future__ import annotations

import math
from collections import deque
from dataclasses import dataclass
from enum import Enum
from typing import Sequence

# Landmark index numbers (see the table above).
WRIST = 0
THUMB_TIP = 4
INDEX_MCP, INDEX_PIP, INDEX_TIP = 5, 6, 8
MIDDLE_MCP, MIDDLE_TIP = 9, 12
PINKY_MCP = 17

# For each finger: (knuckle, middle joint, top joint, tip)
FINGERS = {
    "index": (5, 6, 7, 8),
    "middle": (9, 10, 11, 12),
    "ring": (13, 14, 15, 16),
    "pinky": (17, 18, 19, 20),
}

# Lines between points, used to draw the hand skeleton on the preview.
HAND_CONNECTIONS = [
    (0, 1), (1, 2), (2, 3), (3, 4),          # thumb
    (0, 5), (5, 6), (6, 7), (7, 8),          # index
    (5, 9), (9, 10), (10, 11), (11, 12),     # middle
    (9, 13), (13, 14), (14, 15), (15, 16),   # ring
    (13, 17), (0, 17), (17, 18), (18, 19), (19, 20),  # pinky + palm
]


class Gesture(str, Enum):
    NONE = "None"
    POINT = "Point (move)"
    PINCH = "Pinch (click)"
    SCROLL = "Two fingers (scroll)"
    FIST = "Fist"
    OPEN = "Open hand"


Point3 = Sequence[float]


@dataclass
class Hand:
    """One detected hand.

    norm:  21 (x, y) points from 0 to 1 across the (mirrored) camera image.
           Used for the cursor, scrolling and drawing.
    pts:   21 (x, y, z) points in equal units on every axis (the camera
           image's height = 1). Used for measuring finger shapes, because
           distances there aren't stretched by the image's width/height.
    handedness: "Right" or "Left" (from the user's point of view).
    """
    norm: list[tuple[float, float]]
    pts: list[tuple[float, float, float]]
    handedness: str = "Right"

    @staticmethod
    def from_normalized(landmarks: Sequence[Point3], image_w: int, image_h: int,
                        handedness: str = "Right") -> "Hand":
        aspect = image_w / image_h
        norm = [(float(p[0]), float(p[1])) for p in landmarks]
        pts = [(float(p[0]) * aspect, float(p[1]), float(p[2]) * aspect) for p in landmarks]
        return Hand(norm=norm, pts=pts, handedness=handedness)


def _dist(a: Point3, b: Point3) -> float:
    return math.dist(a, b)


def palm_size(hand: Hand) -> float:
    """A measure of how big the hand looks, so other distances can be
    compared to it (a hand close to the camera looks bigger)."""
    p = hand.pts
    return max(_dist(p[WRIST], p[MIDDLE_MCP]), _dist(p[INDEX_MCP], p[PINKY_MCP]) * 1.3, 1e-6)


def finger_state(hand: Hand, finger: str) -> str:
    """Return "extended", "curled" or "unsure" for one finger.

    Two checks are combined:
      * straightness: distance knuckle->tip divided by the length of the
        finger's bones. A straight finger is ~1.0, a folded one is small.
      * the tip must be further from the wrist than the middle joint.
    """
    mcp, pip, dip, tip = (hand.pts[i] for i in FINGERS[finger])
    wrist = hand.pts[WRIST]
    bone_length = _dist(mcp, pip) + _dist(pip, dip) + _dist(dip, tip)
    straightness = _dist(mcp, tip) / max(bone_length, 1e-6)
    tip_beyond_joint = _dist(tip, wrist) / max(_dist(pip, wrist), 1e-6)

    if straightness > 0.75 and tip_beyond_joint > 1.1:
        return "extended"
    if straightness < 0.55 or tip_beyond_joint < 1.0:
        return "curled"
    return "unsure"


def thumb_tucked(hand: Hand) -> bool:
    """True when the thumb tip is near the middle knuckle (folded over the
    fingers), as in a fist. Measured on real photos: fist ~0.5,
    thumbs-up ~1.2."""
    return _dist(hand.pts[THUMB_TIP], hand.pts[MIDDLE_MCP]) / palm_size(hand) < 0.8


def pinch_ratio(hand: Hand) -> float:
    """Thumb-tip to index-tip distance compared with hand size."""
    return _dist(hand.pts[THUMB_TIP], hand.pts[INDEX_TIP]) / palm_size(hand)


def classify(hand: Hand | None, pinch_threshold: float, pinch_release_threshold: float,
             was_pinching: bool = False) -> Gesture:
    """Decide which gesture a single camera frame shows.

    The order of the checks matters - it's what stops gestures being
    mixed up:
      1. FIST first, so a fist can never be read as a pinch (no clicks).
      2. PINCH next. Once pinching, the fingers must open wider
         (pinch_release_threshold) to let go, so it doesn't flicker.
      3. SCROLL, POINT and OPEN need clear finger shapes; an "unsure"
         finger makes the frame NONE (do nothing) rather than guess.
    """
    if hand is None:
        return Gesture.NONE

    states = {name: finger_state(hand, name) for name in FINGERS}
    ext = {name: s == "extended" for name, s in states.items()}
    curled = {name: s == "curled" for name, s in states.items()}

    if all(curled.values()):
        # A real fist has the thumb tucked in. A thumbs-up (thumb sticking
        # out) is NOT a fist, so it can't accidentally close the app.
        return Gesture.FIST if thumb_tucked(hand) else Gesture.NONE

    limit = pinch_release_threshold if was_pinching else pinch_threshold
    # A pinch with the index finger completely folded is really a fist-ish
    # shape, so require the index tip to be away from the palm.
    if pinch_ratio(hand) < limit and not curled["index"]:
        return Gesture.PINCH

    if ext["index"] and ext["middle"] and not ext["ring"] and not ext["pinky"]:
        if states["ring"] == "curled" or states["pinky"] == "curled":
            return Gesture.SCROLL
    if ext["index"] and curled["middle"] and not ext["ring"] and not ext["pinky"]:
        return Gesture.POINT
    if all(ext.values()):
        return Gesture.OPEN
    return Gesture.NONE


class GestureStabilizer:
    """Only accepts a new gesture after it has been seen in `frames`
    camera frames in a row. One odd frame (motion blur, a twitch) can
    therefore never trigger an action."""

    def __init__(self, frames: int):
        self.frames = max(1, frames)
        self.current = Gesture.NONE
        self._candidate = Gesture.NONE
        self._count = 0

    def update(self, raw: Gesture) -> Gesture:
        if raw == self.current:
            self._candidate, self._count = raw, 0
            return self.current
        if raw == self._candidate:
            self._count += 1
        else:
            self._candidate, self._count = raw, 1
        if self._count >= self.frames:
            self.current, self._count = raw, 0
        return self.current

    def reset(self) -> None:
        self.current = self._candidate = Gesture.NONE
        self._count = 0


class WaveDetector:
    """Spots a wave: an OPEN hand moving side to side several times.

    It follows the palm's left/right position and counts "swings" - moves
    of at least `min_distance` (fraction of the camera width) in one
    direction followed by a move back. `min_swings` swings within
    `time_window` seconds = a wave.
    """

    def __init__(self, min_swings: int, time_window: float, min_distance: float,
                 cooldown: float):
        self.min_swings = min_swings
        self.time_window = time_window
        self.min_distance = min_distance
        self.cooldown = cooldown
        self._last_wave = -1e9
        self._last_open_time = -1e9
        self.reset()

    def reset(self) -> None:
        self._direction = 0          # +1 moving right, -1 moving left, 0 unknown
        self._extreme = None         # furthest x reached in current direction
        self._low = self._high = None
        self._swings: deque[float] = deque()

    @property
    def swings_in_progress(self) -> int:
        return len(self._swings)

    def last_swing_time(self) -> float:
        return self._swings[-1] if self._swings else -1e9

    def update(self, t: float, x: float | None, is_open: bool) -> bool:
        """Feed one frame. x = palm position (0-1). Returns True once when a
        wave is completed."""
        if not is_open or x is None:
            # Allow very short gaps (a blurry frame) without forgetting.
            if t - self._last_open_time > 0.3:
                self.reset()
            return False
        self._last_open_time = t

        while self._swings and t - self._swings[0] > self.time_window:
            self._swings.popleft()

        if self._direction == 0:
            self._low = x if self._low is None else min(self._low, x)
            self._high = x if self._high is None else max(self._high, x)
            if self._high - self._low >= self.min_distance:
                self._direction = 1 if x >= self._high else -1
                self._extreme = x
                self._swings.append(t)
        elif self._direction == 1:
            if x > self._extreme:
                self._extreme = x
            elif self._extreme - x >= self.min_distance:
                self._direction, self._extreme = -1, x
                self._swings.append(t)
        else:
            if x < self._extreme:
                self._extreme = x
            elif x - self._extreme >= self.min_distance:
                self._direction, self._extreme = 1, x
                self._swings.append(t)

        if len(self._swings) >= self.min_swings and t - self._last_wave >= self.cooldown:
            self._last_wave = t
            self.reset()
            return True
        return False


def palm_center(hand: Hand) -> tuple[float, float]:
    """Middle of the palm in 0-1 camera coordinates (steadier than a fingertip)."""
    ids = (WRIST, INDEX_MCP, MIDDLE_MCP, PINKY_MCP)
    return (sum(hand.norm[i][0] for i in ids) / 4, sum(hand.norm[i][1] for i in ids) / 4)
