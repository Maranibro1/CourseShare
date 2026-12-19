import pytest
import statistics

from gesture_control.cursor import CursorMapper, ScreenBounds
from gesture_control.monitors import combine


def mapper(smoothing=0.0, deadzone=0, bounds=ScreenBounds(0, 0, 1920, 1080)):
    return CursorMapper(bounds, (0.5, 0.5), (0.6, 0.6), smoothing, deadzone)


def test_active_zone_corners_reach_screen_corners():
    m = mapper()
    assert m.map_to_screen((0.2, 0.2)) == (0, 0)
    assert m.map_to_screen((0.8, 0.8)) == (1919, 1079)
    assert m.map_to_screen((0.5, 0.5)) == pytest.approx((959.5, 539.5))


def test_outside_zone_sticks_to_edge():
    m = mapper()
    assert m.map_to_screen((0.0, 1.0)) == (0, 1079)


def test_multi_monitor_negative_coordinates():
    # second monitor to the LEFT of the main one
    b = combine([ScreenBounds(0, 0, 1920, 1080), ScreenBounds(-1280, 0, 1280, 1024)])
    assert (b.left, b.width, b.height) == (-1280, 3200, 1080)
    m = mapper(bounds=b)
    assert m.map_to_screen((0.2, 0.2))[0] == -1280


def test_smoothing_reduces_jitter():
    import random
    random.seed(1)
    pts = [(0.5 + random.uniform(-0.01, 0.01), 0.5) for _ in range(200)]
    raw = mapper(0.0)
    smooth = mapper(0.8)
    raw_x = [raw.update(p)[0] for p in pts][20:]
    smooth_x = [smooth.update(p)[0] for p in pts][20:]
    assert statistics.pstdev(smooth_x) < statistics.pstdev(raw_x) / 2


def test_smoothed_cursor_still_arrives():
    m = mapper(0.7)
    for _ in range(60):
        pos = m.update((0.8, 0.8))
    m.update((0.2, 0.2))
    for _ in range(60):
        pos = m.update((0.2, 0.2))
    assert pos == (0, 0)


def test_deadzone_holds_still():
    m = mapper(0.0, deadzone=5)
    first = m.update((0.5, 0.5))
    assert m.update((0.5005, 0.5)) == first
