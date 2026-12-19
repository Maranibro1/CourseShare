"""Shared test helpers.

tests/fixtures/hands.json holds the 21 hand points MediaPipe found in real
photos (fist, pointing up, open hand, thumbs up, two fingers), so the tests
use genuine hand shapes rather than made-up ones.
"""
import copy
import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from gesture_control.gestures import Hand  # noqa: E402
from gesture_control.settings import DEFAULTS  # noqa: E402

_FIXTURES = json.loads((ROOT / "tests" / "fixtures" / "hands.json").read_text())
ASPECT = 640 / 480  # the pts units: image height = 1


def real_hand(name: str, dx: float = 0.0, dy: float = 0.0) -> Hand:
    """A real hand shape, shifted by (dx, dy) in 0-1 camera units."""
    f = _FIXTURES[name]
    norm = [(x + dx, y + dy) for x, y in f["norm"]]
    pts = [(x + dx * ASPECT, y + dy, z) for x, y, z in f["pts"]]
    return Hand(norm=norm, pts=pts, handedness="Right")


def pinch_hand(dx: float = 0.0, dy: float = 0.0) -> Hand:
    """The pointing hand with the thumb tip moved onto the index tip."""
    h = real_hand("pointing_up", dx, dy)
    h.norm[4] = (h.norm[8][0] + 0.005, h.norm[8][1] + 0.01)
    h.pts[4] = (h.pts[8][0] + 0.005, h.pts[8][1] + 0.01, h.pts[8][2])
    return h


POINT = "pointing_up"
OPEN = "right_hands"
FIST = "fist"
TWO = "victory"
THUMB_UP = "thumb_up"


@pytest.fixture
def settings():
    return copy.deepcopy(DEFAULTS)


class FakeOutput:
    """Records what would have happened to the mouse/keyboard."""
    def __init__(self):
        self.moves, self.events, self.scrolls, self.shortcuts = [], [], [], []

    def check_failsafe(self): pass
    def move_to(self, x, y): self.moves.append((x, y))
    def click(self): self.events.append("click")
    def press(self): self.events.append("press")
    def release(self): self.events.append("release")
    def scroll(self, dx, dy): self.scrolls.append((dx, dy))
    def send_shortcut(self, text): self.shortcuts.append(text)
    def cleanup(self): pass


class FakeLauncher:
    def __init__(self): self.calls = []
    def start_talking(self): self.calls.append("start")
    def stop_talking(self): self.calls.append("stop")
