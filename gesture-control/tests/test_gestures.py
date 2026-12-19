from conftest import FIST, OPEN, POINT, THUMB_UP, TWO, pinch_hand, real_hand

from gesture_control.gestures import Gesture, GestureStabilizer, WaveDetector, classify


def cls(hand, was_pinching=False):
    return classify(hand, 0.30, 0.45, was_pinching)


def test_real_photos_are_recognised():
    assert cls(real_hand(POINT)) == Gesture.POINT
    assert cls(real_hand(OPEN)) == Gesture.OPEN
    assert cls(real_hand(FIST)) == Gesture.FIST
    assert cls(real_hand(TWO)) == Gesture.SCROLL


def test_thumbs_up_is_not_a_fist():
    assert cls(real_hand(THUMB_UP)) == Gesture.NONE


def test_fist_is_never_a_pinch():
    # In the fist photo the thumb is close to the index tip (pinch-like
    # distance), yet it must count as a fist, never a click.
    from gesture_control.gestures import pinch_ratio
    assert pinch_ratio(real_hand(FIST)) < 0.30
    assert cls(real_hand(FIST)) == Gesture.FIST


def test_pinch_and_release_hysteresis():
    assert cls(pinch_hand()) == Gesture.PINCH
    assert cls(real_hand(POINT)) == Gesture.POINT
    assert cls(None) == Gesture.NONE


def test_gesture_is_position_independent():
    for dx, dy in [(-0.2, 0.1), (0.15, -0.1)]:
        assert cls(real_hand(POINT, dx, dy)) == Gesture.POINT
        assert cls(real_hand(TWO, dx, dy)) == Gesture.SCROLL


def test_stabilizer_ignores_single_odd_frames():
    s = GestureStabilizer(3)
    seq = [Gesture.POINT] * 3 + [Gesture.PINCH] + [Gesture.POINT] * 2
    out = [s.update(g) for g in seq]
    assert out[2] == Gesture.POINT
    assert Gesture.PINCH not in out


def _feed_wave(det, xs, fps=30, t0=0.0, is_open=True):
    fired = []
    for i, x in enumerate(xs):
        fired.append(det.update(t0 + i / fps, x, is_open))
    return fired


def _zigzag(swings, amplitude=0.12, frames_per_swing=8, start=0.5):
    xs, x, direction = [], start, 1
    for _ in range(swings):
        for _ in range(frames_per_swing):
            x += direction * amplitude / frames_per_swing
            xs.append(x)
        direction *= -1
    return xs


def test_wave_detected():
    det = WaveDetector(3, 1.5, 0.08, 2.0)
    assert any(_feed_wave(det, _zigzag(4)))


def test_wave_needs_open_hand():
    det = WaveDetector(3, 1.5, 0.08, 2.0)
    assert not any(_feed_wave(det, _zigzag(6), is_open=False))


def test_small_jitter_and_slow_drift_are_not_waves():
    det = WaveDetector(3, 1.5, 0.08, 2.0)
    assert not any(_feed_wave(det, _zigzag(10, amplitude=0.04)))   # too small
    det = WaveDetector(3, 1.5, 0.08, 2.0)
    assert not any(_feed_wave(det, [0.2 + i * 0.005 for i in range(120)]))  # one direction


def test_too_slow_swings_are_not_waves():
    det = WaveDetector(3, 1.5, 0.08, 2.0)
    # each swing takes 1 second -> 3 swings take > 1.5 s
    assert not any(_feed_wave(det, _zigzag(3, frames_per_swing=30)))
