/*
 * The "brain": takes the hand seen in each camera frame and decides what to
 * do (move, click, drag, scroll, talk to Claude, end the session).
 *
 * It never touches the page itself: it calls methods on an `output` object:
 *   moveTo(x, y), click(x, y), press(x, y), release(x, y), scroll(dx, dy)
 * (x/y and dx/dy in page pixels). Tests use a fake output to check behaviour.
 *
 * Modes:
 *   TRACKING - normal: gestures control the page
 *   TALKING  - talking to Claude: cursor paused; wave again to resume
 *   ENDING   - fist held: counting down; open your hand to cancel
 */

import { CursorMapper } from "./cursor.js";
import {
  Gesture, GestureStabilizer, WaveDetector, classify, palmCenter, pinchRatio,
  INDEX_TIP, MIDDLE_TIP, THUMB_TIP,
} from "./gestures.js";

export const TRACKING = "Tracking";
export const TALKING = "Talking to Claude";
export const ENDING = "Ending";

// After any side-to-side wave motion, other gestures are ignored this long
// (seconds), so a wave can't cause a stray click or scroll.
const WAVE_GUARD_SECONDS = 0.4;
// Scroll distance (pixels) for moving two fingers across the whole camera
// view, before speed-ups. scroll_speed multiplies this.
const SCROLL_PIXELS_PER_VIEW = 1500;

export class GestureController {
  constructor(settings, viewport, output) {
    this.s = settings;
    this.out = output;
    this.cursor = new CursorMapper(
      viewport,
      [settings.active_zone_center_x, settings.active_zone_center_y],
      [settings.active_zone_width, settings.active_zone_height],
      settings.smoothing,
      settings.cursor_deadzone_pixels,
    );
    this.stabilizer = new GestureStabilizer(settings.gesture_confirm_frames);
    this.wave = new WaveDetector(settings.wave_min_swings, settings.wave_time_window,
      settings.wave_min_distance, settings.wave_cooldown);
    this.mode = TRACKING;
    this.quitRequested = false;
    this.prevGesture = Gesture.NONE;

    this.pinchStart = null;
    this.dragging = false;
    this.lastClick = -1e9;
    this.lastCursorPoint = null;   // camera-space finger position used for the cursor
    this.cursorPos = null;         // last page position
    this.dragOffset = [0, 0];

    this.scrollPrev = null;
    this.scrollPrevT = 0;

    this.fistStart = null;
    this.message = "";
    this.messageUntil = 0;
  }

  setViewport(viewport) {
    this.cursor.setViewport(viewport);
  }

  /** Handle one camera frame taken at time t (seconds). Returns what to show. */
  process(t, hand) {
    const info = {
      status: TRACKING, gesture: Gesture.NONE, rawGesture: Gesture.NONE,
      countdown: null, message: "", cursor: this.cursorPos, events: [],
    };
    const raw = classify(hand, this.s.pinch_threshold, this.s.pinch_release_threshold,
      this.stabilizer.current === Gesture.PINCH);
    const gesture = this.stabilizer.update(raw);
    info.rawGesture = raw;
    info.gesture = gesture;

    const palmX = hand ? palmCenter(hand)[0] : null;
    const waved = this.wave.update(t, palmX, raw === Gesture.OPEN);

    // 1. Fist: end the session (works in every mode)
    if (gesture === Gesture.FIST) {
      if (this.fistStart === null) {
        this.fistStart = t;
        this.endPointerActions(info);
      }
      let remaining = this.s.fist_hold_time - (t - this.fistStart);
      if (remaining <= 0) {
        this.quitRequested = true;
        info.events.push("quit");
        remaining = 0;
      }
      info.countdown = remaining;
      info.status = ENDING;
      return this.finish(info, gesture, t);
    }
    if (this.fistStart !== null) {
      this.fistStart = null;
      this.flash("Cancelled", t);
    }

    // 2. Wave: toggle talking to Claude
    if (waved) {
      this.endPointerActions(info);
      if (this.mode === TALKING) {
        this.mode = TRACKING;
        info.events.push("resume");
        this.flash("Back to tracking", t);
      } else {
        this.mode = TALKING;
        info.events.push("talk");
        this.flash("Opening Claude...", t);
      }
    }
    if (this.mode === TALKING) {
      info.status = TALKING;
      return this.finish(info, gesture, t);
    }

    // 3. Normal tracking
    const waveGuard = t - this.wave.lastSwingTime() < WAVE_GUARD_SECONDS;
    const g = waveGuard && gesture !== Gesture.PINCH ? Gesture.NONE : gesture;

    if (g !== Gesture.PINCH && this.prevGesture === Gesture.PINCH) {
      this.endPinch(t, info, hand === null); // hand vanished mid-pinch -> cancel
    }
    if (g !== Gesture.SCROLL) this.scrollPrev = null;

    if (hand) {
      if (g === Gesture.POINT) {
        // Hold still while the hand changes shape or the thumb closes in for
        // a pinch, so the cursor doesn't drift just before a click.
        const aboutToPinch = pinchRatio(hand) < this.s.pinch_release_threshold;
        if (raw === Gesture.POINT && !aboutToPinch) this.moveCursor(hand.norm[INDEX_TIP], info);
      } else if (g === Gesture.PINCH) {
        this.handlePinch(t, hand, info);
      } else if (g === Gesture.SCROLL) {
        this.handleScroll(t, hand, info);
      }
    }
    return this.finish(info, g, t);
  }

  moveCursor(point, info) {
    this.lastCursorPoint = point;
    const pos = this.cursor.update(point);
    if (!this.cursorPos || pos[0] !== this.cursorPos[0] || pos[1] !== this.cursorPos[1]) {
      this.out.moveTo(pos[0], pos[1]);
    }
    this.cursorPos = pos;
    info.cursor = pos;
  }

  handlePinch(t, hand, info) {
    const pinchPoint = [
      (hand.norm[THUMB_TIP][0] + hand.norm[INDEX_TIP][0]) / 2,
      (hand.norm[THUMB_TIP][1] + hand.norm[INDEX_TIP][1]) / 2,
    ];
    if (this.pinchStart === null) {
      this.pinchStart = t; // cursor freezes so the click lands where you aimed
      return;
    }
    const held = t - this.pinchStart;
    if (!this.dragging && held >= this.s.drag_hold_time && this.cursorPos) {
      this.dragging = true;
      this.out.press(this.cursorPos[0], this.cursorPos[1]);
      info.events.push("drag_start");
      this.flash("Dragging", t);
      const base = this.lastCursorPoint ?? pinchPoint;
      this.dragOffset = [base[0] - pinchPoint[0], base[1] - pinchPoint[1]];
    }
    if (this.dragging) {
      this.moveCursor([pinchPoint[0] + this.dragOffset[0], pinchPoint[1] + this.dragOffset[1]], info);
    }
  }

  endPinch(t, info, cancel = false) {
    if (this.pinchStart === null) return;
    const held = t - this.pinchStart;
    if (this.dragging) {
      this.out.release(this.cursorPos[0], this.cursorPos[1]);
      info.events.push("drag_end");
    } else if (!cancel && this.cursorPos && held >= this.s.click_hold_time
               && t - this.lastClick >= this.s.click_cooldown) {
      this.out.click(this.cursorPos[0], this.cursorPos[1]);
      this.lastClick = t;
      info.events.push("click");
      this.flash("Click!", t);
    }
    this.pinchStart = null;
    this.dragging = false;
  }

  handleScroll(t, hand, info) {
    const point = [
      (hand.norm[INDEX_TIP][0] + hand.norm[MIDDLE_TIP][0]) / 2,
      (hand.norm[INDEX_TIP][1] + hand.norm[MIDDLE_TIP][1]) / 2,
    ];
    if (this.scrollPrev === null) {
      this.scrollPrev = point;
      this.scrollPrevT = t;
      return;
    }
    const dt = Math.max(t - this.scrollPrevT, 1e-3);
    let dx = point[0] - this.scrollPrev[0];
    let dy = point[1] - this.scrollPrev[1];
    this.scrollPrev = point;
    this.scrollPrevT = t;
    const dz = this.s.scroll_deadzone;
    if (Math.abs(dx) < dz) dx = 0;
    if (Math.abs(dy) < dz) dy = 0;
    if (dx === 0 && dy === 0) return;
    const speed = Math.hypot(dx, dy) / dt; // camera-widths per second
    const factor = this.s.scroll_speed * (1 + this.s.scroll_acceleration * Math.min(speed, 3));
    // Page scroll: positive dy = page moves down (you see content further down).
    // Hand up (smaller y) -> scroll up, like the desktop version.
    let sx = dx * SCROLL_PIXELS_PER_VIEW * factor;
    let sy = dy * SCROLL_PIXELS_PER_VIEW * factor;
    if (this.s.scroll_natural) { sx = -sx; sy = -sy; }
    sx = Math.round(sx);
    sy = Math.round(sy);
    if (sx || sy) {
      this.out.scroll(sx, sy);
      info.events.push(`scroll ${sx},${sy}`);
    }
  }

  /** Let go of any drag and forget click/scroll progress. */
  endPointerActions(info) {
    if (this.dragging && this.cursorPos) {
      this.out.release(this.cursorPos[0], this.cursorPos[1]);
      info.events.push("drag_end");
    }
    this.pinchStart = null;
    this.dragging = false;
    this.scrollPrev = null;
  }

  flash(text, t, seconds = 0.8) {
    this.message = text;
    this.messageUntil = t + seconds;
  }

  finish(info, gesture, t) {
    this.prevGesture = gesture;
    if (t < this.messageUntil) info.message = this.message;
    return info;
  }

  /** Session ending: never leave the "mouse button" held. */
  shutdown() {
    if (this.dragging && this.cursorPos) this.out.release(this.cursorPos[0], this.cursorPos[1]);
    this.dragging = false;
  }
}
