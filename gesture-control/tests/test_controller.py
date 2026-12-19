"""Simulates camera frames (30 per second) and checks what the controller does."""
from conftest import FIST, OPEN, POINT, THUMB_UP, TWO, FakeLauncher, FakeOutput, pinch_hand, real_hand

from gesture_control.controller import ENDING, TALKING, TRACKING, GestureController
from gesture_control.cursor import ScreenBounds

FPS = 30


class Sim:
    def __init__(self, settings, **overrides):
        settings.update(overrides)
        self.out = FakeOutput()
        self.launcher = FakeLauncher()
        self.c = GestureController(settings, ScreenBounds(0, 0, 1920, 1080), self.out, self.launcher)
        self.t = 0.0
        self.infos = []

    def run(self, hand_fn, seconds):
        """hand_fn(i) -> Hand for frame i."""
        for i in range(int(seconds * FPS)):
            self.t += 1 / FPS
            self.infos.append(self.c.process(self.t, hand_fn(i)))
        return self.infos[-1]


def test_point_moves_cursor(settings):
    s = Sim(settings)
    s.run(lambda i: real_hand(POINT, dx=-0.1 + i * 0.005), 1.0)
    xs = [x for x, _ in s.out.moves]
    assert len(xs) > 20 and xs[-1] > xs[0] + 300
    assert s.out.events == []


def test_quick_accidental_pinch_does_not_click(settings):
    s = Sim(settings, click_hold_time=0.15)
    s.run(lambda i: real_hand(POINT), 0.5)
    s.run(lambda i: pinch_hand(), 0.1)   # only 3 frames
    s.run(lambda i: real_hand(POINT), 0.5)
    assert "click" not in s.out.events


def test_short_pinch_clicks_once_and_freezes_cursor(settings):
    s = Sim(settings)
    s.run(lambda i: real_hand(POINT), 0.5)
    moves_before = len(s.out.moves)
    s.run(lambda i: pinch_hand(dx=0.01 * (i % 2)), 0.3)   # slightly shaky pinch
    assert len(s.out.moves) - moves_before <= settings["gesture_confirm_frames"]
    s.run(lambda i: real_hand(POINT), 0.3)
    assert s.out.events == ["click"]


def test_long_pinch_drags(settings):
    s = Sim(settings)
    s.run(lambda i: real_hand(POINT), 0.5)
    before = len(s.out.moves)
    s.run(lambda i: pinch_hand(dx=i * 0.004), 1.5)
    drag_moves = s.out.moves[before:]
    s.run(lambda i: real_hand(POINT), 0.3)
    assert s.out.events == ["press", "release"]
    assert len(drag_moves) > 10
    assert drag_moves[-1][0] > drag_moves[0][0] + 100   # cursor followed the drag
    # no jump when the drag starts: first drag position is near the frozen click spot
    assert abs(drag_moves[0][0] - s.out.moves[before - 1][0]) < 60


def test_click_cooldown(settings):
    s = Sim(settings, click_cooldown=1.0)
    for _ in range(2):
        s.run(lambda i: pinch_hand(), 0.3)
        s.run(lambda i: real_hand(POINT), 0.2)
    assert s.out.events.count("click") == 1


def test_fist_ends_session_after_hold(settings):
    s = Sim(settings)
    info = s.run(lambda i: real_hand(FIST), 1.0)
    assert info.status == ENDING and 0.9 < info.countdown < 1.2
    assert not s.c.quit_requested
    s.run(lambda i: real_hand(FIST), 1.2)
    assert s.c.quit_requested
    assert s.out.events == []          # a fist never clicks


def test_opening_hand_cancels_fist(settings):
    s = Sim(settings)
    s.run(lambda i: real_hand(FIST), 1.5)
    info = s.run(lambda i: real_hand(OPEN), 0.3)
    s.run(lambda i: real_hand(FIST), 1.5)
    assert not s.c.quit_requested
    assert info.status == TRACKING


def test_thumbs_up_does_not_end_session(settings):
    s = Sim(settings)
    s.run(lambda i: real_hand(THUMB_UP), 3.0)
    assert not s.c.quit_requested


def test_fist_during_drag_releases_button(settings):
    s = Sim(settings)
    s.run(lambda i: pinch_hand(), 1.0)
    s.run(lambda i: real_hand(FIST), 0.5)
    assert s.out.events == ["press", "release"]


def test_hand_lost_during_pinch_cancels_click(settings):
    s = Sim(settings)
    s.run(lambda i: pinch_hand(), 0.3)
    s.run(lambda i: None, 0.5)
    assert s.out.events == []


def _scroll_total(settings, fn, seconds=0.6):
    s = Sim(settings)
    s.run(lambda i: real_hand(TWO), 0.2)
    s.run(fn, seconds)
    return (sum(d[0] for d in s.out.scrolls), sum(d[1] for d in s.out.scrolls)), s


def test_scroll_four_directions(settings):
    (x, y), _ = _scroll_total(settings, lambda i: real_hand(TWO, dy=-i * 0.01))
    assert y > 0 and x == 0          # hand up -> scroll up
    (x, y), _ = _scroll_total(settings, lambda i: real_hand(TWO, dy=i * 0.01))
    assert y < 0                     # hand down -> scroll down
    (x, y), _ = _scroll_total(settings, lambda i: real_hand(TWO, dx=i * 0.01))
    assert x > 0 and y == 0          # right
    (x, y), _ = _scroll_total(settings, lambda i: real_hand(TWO, dx=-i * 0.01))
    assert x < 0                     # left


def test_faster_scroll_scrolls_more_for_same_distance(settings):
    import copy
    (_, slow), _ = _scroll_total(copy.deepcopy(settings), lambda i: real_hand(TWO, dy=-min(i * 0.005, 0.2)), 1.5)
    (_, fast), _ = _scroll_total(copy.deepcopy(settings), lambda i: real_hand(TWO, dy=-min(i * 0.02, 0.2)), 1.5)
    assert fast > slow * 1.3


def test_still_two_fingers_do_not_scroll(settings):
    (x, y), s = _scroll_total(settings, lambda i: real_hand(TWO, dx=0.001 * (i % 2)), 1.0)
    assert s.out.scrolls == []
    assert s.out.moves == []          # scrolling never moves the cursor


def _wave(i, amplitude=0.07, period=16):
    # side-to-side motion: triangle wave, `period` frames per left+right
    phase = (i % period) / period
    offset = amplitude * (4 * phase - 1 if phase < 0.5 else 3 - 4 * phase)
    return real_hand(OPEN, dx=offset)


def test_wave_toggles_talking_mode_and_pauses_cursor(settings):
    s = Sim(settings)
    s.run(lambda i: real_hand(POINT), 0.3)
    info = s.run(_wave, 1.5)
    assert info.status == TALKING and s.launcher.calls == ["start"]

    moves = len(s.out.moves)
    s.run(lambda i: real_hand(POINT, dx=i * 0.005), 1.0)    # pointing while talking
    s.run(lambda i: pinch_hand(), 0.5)
    s.run(lambda i: real_hand(POINT), 0.3)
    assert len(s.out.moves) == moves and s.out.events == []   # paused: nothing happened

    s.run(lambda i: real_hand(OPEN), 2.0)   # wait for wave cooldown
    info = s.run(_wave, 1.5)
    assert info.status == TRACKING and s.launcher.calls == ["start", "stop"]
    s.run(lambda i: real_hand(POINT, dx=i * 0.005), 0.5)
    assert len(s.out.moves) > moves


def test_wave_does_not_move_cursor_or_click(settings):
    s = Sim(settings)
    s.run(_wave, 1.5)
    assert s.out.moves == [] and s.out.events == [] and s.out.scrolls == []


def test_fist_ends_session_even_while_talking(settings):
    s = Sim(settings)
    s.run(_wave, 1.5)
    s.run(lambda i: real_hand(FIST), 2.3)
    assert s.c.quit_requested


def test_cursor_holds_still_while_making_a_fist(settings):
    s = Sim(settings)
    s.run(lambda i: real_hand(POINT), 0.5)
    moves = len(s.out.moves)
    s.run(lambda i: real_hand(FIST), 0.5)
    assert len(s.out.moves) == moves


def test_cursor_holds_still_as_thumb_approaches(settings):
    from gesture_control.gestures import Gesture, classify
    s = Sim(settings)
    s.run(lambda i: real_hand(POINT), 0.5)
    moves = len(s.out.moves)

    def closing(i):
        # thumb tip moves part of the way towards the index tip, not touching yet
        h = real_hand(POINT, dx=0.01 * i)
        t = 0.62  # thumb-index gap ~0.38: between pinch (0.30) and release (0.45)
        h.pts[4] = tuple(a + (b - a) * t for a, b in zip(h.pts[4], h.pts[8]))
        h.norm[4] = tuple(a + (b - a) * t for a, b in zip(h.norm[4], h.norm[8]))
        assert classify(h, 0.30, 0.45) == Gesture.POINT   # still "pointing"...
        return h
    s.run(closing, 0.3)
    assert len(s.out.moves) == moves                      # ...but the cursor waits
