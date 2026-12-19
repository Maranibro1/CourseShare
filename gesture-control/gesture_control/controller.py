"""
The "brain": takes the hand seen in each camera frame and decides what to
do (move, click, drag, scroll, talk to Claude, quit).

It doesn't touch the mouse directly - it calls methods on an `output`
object (see actions.DesktopOutput). Tests swap in a fake output to check
the behaviour without a real mouse.

Modes:
    TRACKING          - normal: gestures control the computer
    TALKING           - talking to Claude: cursor paused; wave again to resume
    ENDING            - fist held: counting down; open your hand to cancel
    (quit_requested)  - the app should close
"""

from __future__ import annotations

from dataclasses import dataclass, field

from .cursor import CursorMapper, ScreenBounds
from .gestures import (Gesture, GestureStabilizer, Hand, WaveDetector, classify,
                       palm_center, pinch_ratio, INDEX_TIP, MIDDLE_TIP, THUMB_TIP)

TRACKING = "Tracking"
TALKING = "Talking to Claude"
ENDING = "Ending"

# After any side-to-side wave motion, other gestures are ignored for this
# long, so a wave can't cause a stray click or scroll.
WAVE_GUARD_SECONDS = 0.4


@dataclass
class FrameInfo:
    """What the preview window shows about the latest frame."""
    status: str = TRACKING
    gesture: Gesture = Gesture.NONE
    raw_gesture: Gesture = Gesture.NONE
    countdown: float | None = None     # seconds left before the fist ends the session
    message: str = ""                  # short notice, e.g. "Click!"
    cursor: tuple[int, int] | None = None
    events: list[str] = field(default_factory=list)


class GestureController:
    def __init__(self, settings: dict, bounds: ScreenBounds, output, launcher=None):
        self.s = settings
        self.out = output
        self.launcher = launcher
        self.cursor = CursorMapper(
            bounds,
            zone_center=(settings["active_zone_center_x"], settings["active_zone_center_y"]),
            zone_size=(settings["active_zone_width"], settings["active_zone_height"]),
            smoothing=settings["smoothing"],
            deadzone_px=settings["cursor_deadzone_pixels"],
        )
        self.stabilizer = GestureStabilizer(settings["gesture_confirm_frames"])
        self.wave = WaveDetector(settings["wave_min_swings"], settings["wave_time_window"],
                                 settings["wave_min_distance"], settings["wave_cooldown"])
        self.mode = TRACKING
        self.quit_requested = False
        self._prev_gesture = Gesture.NONE

        # Pinch (click / drag) state
        self._pinch_start: float | None = None
        self._dragging = False
        self._last_click = -1e9
        self._last_cursor_point: tuple[float, float] | None = None  # finger pos used for cursor
        self._drag_offset = (0.0, 0.0)

        # Scroll state
        self._scroll_prev: tuple[float, float] | None = None
        self._scroll_prev_t = 0.0
        self._scroll_acc = [0.0, 0.0]

        # Fist state
        self._fist_start: float | None = None

        self._message = ""
        self._message_until = 0.0

    # ------------------------------------------------------------------
    def process(self, t: float, hand: Hand | None) -> FrameInfo:
        """Handle one camera frame taken at time t (seconds)."""
        info = FrameInfo()
        raw = classify(hand, self.s["pinch_threshold"], self.s["pinch_release_threshold"],
                       was_pinching=self.stabilizer.current == Gesture.PINCH)
        gesture = self.stabilizer.update(raw)
        info.raw_gesture, info.gesture = raw, gesture

        # Wave detection runs on the raw (unsmoothed) shape so it reacts quickly.
        palm_x = palm_center(hand)[0] if hand else None
        waved = self.wave.update(t, palm_x, is_open=(raw == Gesture.OPEN))

        # --- 1. Fist: end the session (works in every mode) -------------
        if gesture == Gesture.FIST:
            if self._fist_start is None:
                self._fist_start = t
                self._end_pointer_actions(info)
            remaining = self.s["fist_hold_time"] - (t - self._fist_start)
            if remaining <= 0:
                self.quit_requested = True
                info.events.append("quit")
                remaining = 0.0
            info.countdown = remaining
            info.status = ENDING
            self._finish(info, gesture, t)
            return info
        if self._fist_start is not None:
            self._fist_start = None
            self._flash("Cancelled", t)

        # --- 2. Wave: toggle talking to Claude --------------------------
        if waved:
            self._end_pointer_actions(info)
            if self.mode == TALKING:
                self.mode = TRACKING
                info.events.append("resume")
                self._flash("Back to tracking", t)
                if self.launcher:
                    self.launcher.stop_talking()
            else:
                self.mode = TALKING
                info.events.append("talk")
                self._flash("Opening Claude...", t)
                if self.launcher:
                    self.launcher.start_talking()

        if self.mode == TALKING:
            info.status = TALKING
            self._finish(info, gesture, t)
            return info

        # --- 3. Normal tracking -----------------------------------------
        info.status = TRACKING
        wave_guard = (t - self.wave.last_swing_time()) < WAVE_GUARD_SECONDS
        if wave_guard and gesture != Gesture.PINCH:
            gesture_for_action = Gesture.NONE
        else:
            gesture_for_action = gesture

        if gesture_for_action != Gesture.PINCH and self._prev_gesture == Gesture.PINCH:
            # If the hand vanished mid-pinch, cancel instead of clicking.
            self._end_pinch(t, info, cancel=hand is None)
        if gesture_for_action != Gesture.SCROLL:
            self._scroll_prev = None
            self._scroll_acc = [0.0, 0.0]

        if hand is not None:
            if gesture_for_action == Gesture.POINT:
                # Hold the cursor still while the hand is changing shape
                # (e.g. closing into a fist) or the thumb is closing in for a
                # pinch - otherwise the cursor would drift just before a click.
                about_to_pinch = pinch_ratio(hand) < self.s["pinch_release_threshold"]
                if raw == Gesture.POINT and not about_to_pinch:
                    self._move_cursor(hand.norm[INDEX_TIP], info)
            elif gesture_for_action == Gesture.PINCH:
                self._handle_pinch(t, hand, info)
            elif gesture_for_action == Gesture.SCROLL:
                self._handle_scroll(t, hand, info)

        self._finish(info, gesture_for_action, t)
        return info

    # ------------------------------------------------------------------
    def _move_cursor(self, point: tuple[float, float], info: FrameInfo) -> None:
        self._last_cursor_point = point
        pos = self.cursor.update(point)
        self.out.move_to(*pos)
        info.cursor = pos

    def _handle_pinch(self, t: float, hand: Hand, info: FrameInfo) -> None:
        pinch_point = ((hand.norm[THUMB_TIP][0] + hand.norm[INDEX_TIP][0]) / 2,
                       (hand.norm[THUMB_TIP][1] + hand.norm[INDEX_TIP][1]) / 2)
        if self._pinch_start is None:
            # Pinch just began: freeze the cursor so the click lands where you aimed.
            self._pinch_start = t
            return
        held = t - self._pinch_start
        if not self._dragging and held >= self.s["drag_hold_time"]:
            # Held long enough: press the button and start dragging.
            self._dragging = True
            self.out.press()
            info.events.append("drag_start")
            self._flash("Dragging", t)
            # Remember where the finger was, so the cursor doesn't jump when
            # it starts following the pinch.
            base = self._last_cursor_point or pinch_point
            self._drag_offset = (base[0] - pinch_point[0], base[1] - pinch_point[1])
        if self._dragging:
            self._move_cursor((pinch_point[0] + self._drag_offset[0],
                               pinch_point[1] + self._drag_offset[1]), info)

    def _end_pinch(self, t: float, info: FrameInfo, cancel: bool = False) -> None:
        if self._pinch_start is None:
            return
        held = t - self._pinch_start
        if self._dragging:
            self.out.release()
            info.events.append("drag_end")
        elif cancel:
            pass
        elif held >= self.s["click_hold_time"] and t - self._last_click >= self.s["click_cooldown"]:
            self.out.click()
            self._last_click = t
            info.events.append("click")
            self._flash("Click!", t)
        self._pinch_start = None
        self._dragging = False

    def _handle_scroll(self, t: float, hand: Hand, info: FrameInfo) -> None:
        point = ((hand.norm[INDEX_TIP][0] + hand.norm[MIDDLE_TIP][0]) / 2,
                 (hand.norm[INDEX_TIP][1] + hand.norm[MIDDLE_TIP][1]) / 2)
        if self._scroll_prev is None:
            self._scroll_prev, self._scroll_prev_t = point, t
            return
        dt = max(t - self._scroll_prev_t, 1e-3)
        dx = point[0] - self._scroll_prev[0]
        dy = point[1] - self._scroll_prev[1]
        self._scroll_prev, self._scroll_prev_t = point, t

        dz = self.s["scroll_deadzone"]
        dx = 0.0 if abs(dx) < dz else dx
        dy = 0.0 if abs(dy) < dz else dy
        if dx == 0.0 and dy == 0.0:
            return
        speed = (dx * dx + dy * dy) ** 0.5 / dt          # camera-widths per second
        factor = self.s["scroll_speed"] * (1.0 + self.s["scroll_acceleration"] * min(speed, 3.0))
        # 40 notches for moving across the whole camera view, before speed-ups.
        sx = dx * 40.0 * factor          # hand right -> scroll right
        sy = -dy * 40.0 * factor         # hand up (smaller y) -> scroll up
        if self.s["scroll_natural"]:
            sx, sy = -sx, -sy
        self._scroll_acc[0] += sx
        self._scroll_acc[1] += sy
        steps_x, steps_y = int(self._scroll_acc[0]), int(self._scroll_acc[1])
        if steps_x or steps_y:
            self._scroll_acc[0] -= steps_x
            self._scroll_acc[1] -= steps_y
            self.out.scroll(steps_x, steps_y)
            info.events.append(f"scroll {steps_x},{steps_y}")

    def _end_pointer_actions(self, info: FrameInfo) -> None:
        """Let go of any drag and forget click/scroll progress."""
        if self._dragging:
            self.out.release()
            info.events.append("drag_end")
        self._pinch_start = None
        self._dragging = False
        self._scroll_prev = None
        self._scroll_acc = [0.0, 0.0]

    def _flash(self, text: str, t: float, seconds: float = 0.8) -> None:
        self._message, self._message_until = text, t + seconds

    def _finish(self, info: FrameInfo, gesture: Gesture, t: float) -> None:
        self._prev_gesture = gesture
        if t < self._message_until:
            info.message = self._message

    def shutdown(self) -> None:
        """Called when the app closes: never leave the mouse button held."""
        if self._dragging:
            self.out.release()
            self._dragging = False
