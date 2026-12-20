/*
 * The "brain": takes the hands seen in each camera frame and decides what to
 * do. It never touches the page itself: it calls methods on an `output`:
 *   moveTo(x, y)   click(x, y)   press(x, y)   release(x, y)
 *   hold(x, y)     (pinch held still: copy, or paste into a text box)
 *   scroll(dx, dy)
 * (page pixels). Bigger actions are reported as `info.events`:
 *   "talk"      fist held       -> open Claude and start dictation
 *   "stop_talk" open hand       -> stop dictation, cursor comes back
 *   "music"     rock sign held  -> music on / off
 *   "quit"      two fists held  -> turn Gesture Control off
 *
 * Modes:
 *   TRACKING - normal: gestures control the page
 *   TALKING  - dictating to Claude: cursor paused; open your hand to stop
 *   ENDING   - both fists held: counting down; open a hand to cancel
 */

import { CursorMapper } from "./cursor.js";
import {
  Gesture, GestureStabilizer, classify, pinchRatio, INDEX_TIP, MIDDLE_TIP, THUMB_TIP,
} from "./gestures.js";

export const TRACKING = "Tracking";
export const TALKING = "Talking to Claude";
export const ENDING = "Ending";

// Scroll distance (pixels) for moving two fingers across the whole camera
// view, before speed-ups. scroll_speed multiplies this.
const SCROLL_PIXELS_PER_VIEW = 1500;
// Don't show the copy/paste progress ring for normal quick clicks.
const SHOW_HOLD_RING_AFTER = 0.35;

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
    this.mode = TRACKING;
    this.quitRequested = false;
    this.prevGesture = Gesture.NONE;

    // Pinch: click / drag / copy-paste
    this.pinchStart = null;
    this.pinchOrigin = null;
    this.dragging = false;
    this.holdFired = false;
    this.lastClick = -1e9;
    this.lastCursorPoint = null;
    this.cursorPos = null;
    this.dragOffset = [0, 0];

    this.scrollPrev = null;
    this.scrollPrevT = 0;

    this.talkStart = null;      // single fist held since
    this.openStart = null;      // open hand held since (while talking)
    this.rockStart = null;      // rock sign held since
    this.rockFired = false;
    this.twoFistFrames = 0;     // frames in a row showing two fists
    this.endStart = null;

    this.message = "";
    this.messageUntil = 0;
  }

  setViewport(viewport) {
    this.cursor.setViewport(viewport);
  }

  /**
   * Handle one camera frame taken at time t (seconds).
   * hand     = the hand that controls the cursor (or null)
   * allHands = every hand in view (used for the two-fists "off" gesture)
   */
  process(t, hand, allHands = hand ? [hand] : []) {
    const info = {
      status: this.mode, gesture: Gesture.NONE, rawGesture: Gesture.NONE,
      countdown: null, progress: null, message: "", cursor: this.cursorPos, events: [],
    };
    const raw = classify(hand, this.s.pinch_threshold, this.s.pinch_release_threshold,
      this.stabilizer.current === Gesture.PINCH);
    const gesture = this.stabilizer.update(raw);
    info.rawGesture = raw;
    info.gesture = gesture;

    // ---- 1. Both hands in fists: turn off (works in every mode) --------
    const fists = allHands.filter((h) => classify(h, this.s.pinch_threshold,
      this.s.pinch_release_threshold) === Gesture.FIST).length;
    this.twoFistFrames = fists >= 2 ? this.twoFistFrames + 1 : 0;
    if (this.twoFistFrames >= this.s.gesture_confirm_frames) {
      if (this.endStart === null) {
        this.endStart = t;
        this.endPointerActions(info);
        this.talkStart = null;
      }
      let remaining = this.s.off_hold_time - (t - this.endStart);
      if (remaining <= 0) {
        this.quitRequested = true;
        info.events.push("quit");
        remaining = 0;
      }
      info.countdown = remaining;
      info.status = ENDING;
      return this.finish(info, Gesture.FIST, t);
    }
    if (this.endStart !== null && fists < 2) {
      this.endStart = null;
      this.flash("Cancelled", t);
    }
    const secondFistComing = fists >= 2; // don't start talking if both hands are closing

    // ---- 2. Talking to Claude: only an open hand matters ---------------
    if (this.mode === TALKING) {
      info.status = TALKING;
      if (gesture === Gesture.OPEN) {
        this.openStart ??= t;
        if (t - this.openStart >= this.s.talk_stop_hold_time) {
          this.mode = TRACKING;
          this.openStart = null;
          info.events.push("stop_talk");
          info.status = TRACKING;
          this.flash("Stopped dictating", t);
          this.cursor.reset(); // fresh start for the cursor
        }
      } else {
        this.openStart = null;
      }
      return this.finish(info, gesture, t);
    }

    // ---- 3. Normal tracking ---------------------------------------------
    info.status = TRACKING;

    // Fist (one hand): hold to talk to Claude
    if (gesture === Gesture.FIST && !secondFistComing) {
      if (this.talkStart === null) {
        this.talkStart = t;
        this.endPointerActions(info);
      }
      const held = t - this.talkStart;
      // With two hands in view you may be about to make two fists (= off),
      // so wait a little longer before opening Claude.
      const needed = allHands.length >= 2
        ? Math.max(1.5, 2.5 * this.s.talk_fist_hold_time) : this.s.talk_fist_hold_time;
      info.progress = { kind: "talk", value: Math.min(held / needed, 1) };
      if (held >= needed) {
        this.mode = TALKING;
        this.talkStart = null;
        info.status = TALKING;
        info.progress = null;
        info.events.push("talk");
        this.flash("Talk to Claude! Open your hand to stop", t, 2.5);
      }
      return this.finish(info, gesture, t);
    }
    this.talkStart = null;

    // Rock sign: hold to turn music on / off (once per hold)
    if (gesture === Gesture.ROCK) {
      this.rockStart ??= t;
      const held = t - this.rockStart;
      if (!this.rockFired) {
        info.progress = { kind: "music", value: Math.min(held / this.s.music_hold_time, 1) };
        if (held >= this.s.music_hold_time) {
          this.rockFired = true;
          info.progress = null;
          info.events.push("music");
          this.flash("Music on/off", t);
        }
      }
      return this.finish(info, gesture, t);
    }
    this.rockStart = null;
    this.rockFired = false;

    if (gesture !== Gesture.PINCH && this.prevGesture === Gesture.PINCH) {
      this.endPinch(t, info, hand === null); // hand vanished mid-pinch -> cancel
    }
    if (gesture !== Gesture.SCROLL) this.scrollPrev = null;

    if (hand) {
      if (gesture === Gesture.POINT) {
        // Hold still while the hand changes shape or the thumb closes in for
        // a pinch, so the cursor doesn't drift just before a click.
        const aboutToPinch = pinchRatio(hand) < this.s.pinch_release_threshold;
        if (raw === Gesture.POINT && !aboutToPinch) this.moveCursor(hand.norm[INDEX_TIP], info);
      } else if (gesture === Gesture.PINCH) {
        // (Skip frames where the fingers are already opening: the stabilizer
        // still says "pinch" for a moment, but the thumb is moving away.)
        if (raw === Gesture.PINCH) this.handlePinch(t, hand, info);
      } else if (gesture === Gesture.SCROLL) {
        this.handleScroll(t, hand, info);
      }
    }
    return this.finish(info, gesture, t);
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

  /*
   * Pinch:
   *   quick pinch and let go          -> click
   *   pinch and MOVE your hand        -> drag (also selects text)
   *   pinch and hold STILL 2 seconds  -> copy (or paste, if pointing at a text box)
   */
  handlePinch(t, hand, info) {
    const pinchPoint = [
      (hand.norm[THUMB_TIP][0] + hand.norm[INDEX_TIP][0]) / 2,
      (hand.norm[THUMB_TIP][1] + hand.norm[INDEX_TIP][1]) / 2,
    ];
    if (this.pinchStart === null) {
      this.pinchStart = t;          // cursor freezes so the click lands where you aimed
      this.pinchOrigin = pinchPoint;
      this.holdFired = false;
      return;
    }
    const held = t - this.pinchStart;
    if (!this.dragging && !this.holdFired && this.cursorPos) {
      const moved = Math.hypot(pinchPoint[0] - this.pinchOrigin[0], pinchPoint[1] - this.pinchOrigin[1]);
      if (moved > this.s.drag_start_distance) {
        this.dragging = true;
        this.out.press(this.cursorPos[0], this.cursorPos[1]);
        info.events.push("drag_start");
        this.flash("Dragging", t);
        // Carry on from where the cursor is (no jump when the drag starts).
        const base = this.lastCursorPoint ?? pinchPoint;
        this.dragOffset = [base[0] - pinchPoint[0], base[1] - pinchPoint[1]];
      } else if (held >= this.s.copy_paste_hold_time) {
        this.holdFired = true;
        this.out.hold(this.cursorPos[0], this.cursorPos[1]);
        info.events.push("hold");
      } else if (held >= SHOW_HOLD_RING_AFTER) {
        info.progress = { kind: "copy", value: held / this.s.copy_paste_hold_time };
      }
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
    } else if (!cancel && !this.holdFired && this.cursorPos && held >= this.s.click_hold_time
               && t - this.lastClick >= this.s.click_cooldown) {
      this.out.click(this.cursorPos[0], this.cursorPos[1]);
      this.lastClick = t;
      info.events.push("click");
      this.flash("Click!", t);
    }
    this.pinchStart = null;
    this.dragging = false;
    this.holdFired = false;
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
    // Hand up (smaller y) -> negative -> page scrolls up.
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
    this.holdFired = false;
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
