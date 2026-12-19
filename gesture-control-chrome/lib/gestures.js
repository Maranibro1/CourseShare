/*
 * Turns hand landmarks (21 points on the hand) into one of the gestures.
 * Pure maths: no camera, no page. Tested in tests/gestures.test.mjs.
 *
 * MediaPipe numbers the 21 hand points like this:
 *   0 = wrist
 *   1-4   thumb  (4 = thumb tip)
 *   5-8   index  (5 = knuckle, 6 = middle joint, 8 = fingertip)
 *   9-12  middle finger, 13-16 ring finger, 17-20 pinky
 *
 * The ONLY gestures that do anything are:
 *   POINT  - only the index finger up            -> move cursor
 *   PINCH  - thumb tip touching index tip        -> click / drag
 *   SCROLL - index + middle up, others folded    -> scroll
 *   FIST   - all four fingers folded, thumb in   -> (held) end session
 *   OPEN   - all four fingers up                 -> used only for the wave
 * Anything else is NONE and does nothing.
 */

export const WRIST = 0, THUMB_TIP = 4, INDEX_MCP = 5, INDEX_TIP = 8,
  MIDDLE_MCP = 9, MIDDLE_TIP = 12, PINKY_MCP = 17;

// For each finger: [knuckle, middle joint, top joint, tip]
export const FINGERS = {
  index: [5, 6, 7, 8],
  middle: [9, 10, 11, 12],
  ring: [13, 14, 15, 16],
  pinky: [17, 18, 19, 20],
};

// Lines between points, used to draw the hand skeleton on the preview.
export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

export const Gesture = Object.freeze({
  NONE: "None",
  POINT: "Point (move)",
  PINCH: "Pinch (click)",
  SCROLL: "Two fingers (scroll)",
  FIST: "Fist",
  OPEN: "Open hand",
});

/**
 * One detected hand.
 *  norm: 21 [x, y] points from 0 to 1 across the (mirrored) camera image.
 *  pts:  21 [x, y, z] points in equal units on every axis (image height = 1),
 *        used to measure finger shapes without width/height stretching.
 */
export class Hand {
  constructor(norm, pts, handedness = "Right") {
    this.norm = norm;
    this.pts = pts;
    this.handedness = handedness;
  }

  static fromNormalized(landmarks, imageW, imageH, handedness = "Right") {
    const aspect = imageW / imageH;
    const norm = landmarks.map((p) => [p.x ?? p[0], p.y ?? p[1]]);
    const pts = landmarks.map((p) => [
      (p.x ?? p[0]) * aspect, p.y ?? p[1], (p.z ?? p[2] ?? 0) * aspect,
    ]);
    return new Hand(norm, pts, handedness);
  }
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] ?? 0) - (b[2] ?? 0));

/** How big the hand looks, so other distances can be compared to it. */
export function palmSize(hand) {
  const p = hand.pts;
  return Math.max(dist(p[WRIST], p[MIDDLE_MCP]), dist(p[INDEX_MCP], p[PINKY_MCP]) * 1.3, 1e-6);
}

/**
 * "extended", "curled" or "unsure" for one finger. Combines:
 *  - straightness: knuckle->tip distance / length of the finger's bones
 *  - the tip must be further from the wrist than the middle joint
 */
export function fingerState(hand, finger) {
  const [mcp, pip, dip, tip] = FINGERS[finger].map((i) => hand.pts[i]);
  const wrist = hand.pts[WRIST];
  const bones = dist(mcp, pip) + dist(pip, dip) + dist(dip, tip);
  const straightness = dist(mcp, tip) / Math.max(bones, 1e-6);
  const tipBeyondJoint = dist(tip, wrist) / Math.max(dist(pip, wrist), 1e-6);
  if (straightness > 0.75 && tipBeyondJoint > 1.1) return "extended";
  if (straightness < 0.55 || tipBeyondJoint < 1.0) return "curled";
  return "unsure";
}

/** Thumb tip folded over the fingers (fist ~0.5) vs sticking out (thumbs-up ~1.2). */
export function thumbTucked(hand) {
  return dist(hand.pts[THUMB_TIP], hand.pts[MIDDLE_MCP]) / palmSize(hand) < 0.8;
}

/** Thumb-tip to index-tip distance compared with hand size. */
export function pinchRatio(hand) {
  return dist(hand.pts[THUMB_TIP], hand.pts[INDEX_TIP]) / palmSize(hand);
}

/**
 * Which gesture one camera frame shows. The order of checks stops mix-ups:
 *  1. FIST first, so a fist can never be read as a pinch (no clicks).
 *  2. PINCH next; once pinching, fingers must open wider to let go.
 *  3. SCROLL, POINT, OPEN need clear finger shapes; anything unclear is NONE.
 */
export function classify(hand, pinchThreshold, pinchReleaseThreshold, wasPinching = false) {
  if (!hand) return Gesture.NONE;
  const states = {};
  for (const name of Object.keys(FINGERS)) states[name] = fingerState(hand, name);
  const ext = (n) => states[n] === "extended";
  const curled = (n) => states[n] === "curled";

  if (["index", "middle", "ring", "pinky"].every(curled)) {
    return thumbTucked(hand) ? Gesture.FIST : Gesture.NONE; // thumbs-up is not a fist
  }
  const limit = wasPinching ? pinchReleaseThreshold : pinchThreshold;
  if (pinchRatio(hand) < limit && !curled("index")) return Gesture.PINCH;

  if (ext("index") && ext("middle") && !ext("ring") && !ext("pinky")
      && (curled("ring") || curled("pinky"))) return Gesture.SCROLL;
  if (ext("index") && curled("middle") && !ext("ring") && !ext("pinky")) return Gesture.POINT;
  if (["index", "middle", "ring", "pinky"].every(ext)) return Gesture.OPEN;
  return Gesture.NONE;
}

/** Accepts a new gesture only after `frames` frames in a row show it. */
export class GestureStabilizer {
  constructor(frames) {
    this.frames = Math.max(1, frames);
    this.reset();
  }
  update(raw) {
    if (raw === this.current) {
      this.candidate = raw;
      this.count = 0;
      return this.current;
    }
    if (raw === this.candidate) this.count += 1;
    else { this.candidate = raw; this.count = 1; }
    if (this.count >= this.frames) { this.current = raw; this.count = 0; }
    return this.current;
  }
  reset() {
    this.current = Gesture.NONE;
    this.candidate = Gesture.NONE;
    this.count = 0;
  }
}

/**
 * Spots a wave: an OPEN hand moving side to side. Counts "swings" - moves of
 * at least minDistance (fraction of camera width) in alternating directions.
 * minSwings swings within timeWindow seconds = a wave.
 */
export class WaveDetector {
  constructor(minSwings, timeWindow, minDistance, cooldown) {
    Object.assign(this, { minSwings, timeWindow, minDistance, cooldown });
    this.lastWave = -1e9;
    this.lastOpenTime = -1e9;
    this.reset();
  }
  reset() {
    this.direction = 0;
    this.extreme = null;
    this.low = null;
    this.high = null;
    this.swings = [];
  }
  lastSwingTime() {
    return this.swings.length ? this.swings[this.swings.length - 1] : -1e9;
  }
  /** Feed one frame (t in seconds, x = palm position 0-1). True once per wave. */
  update(t, x, isOpen) {
    if (!isOpen || x == null) {
      if (t - this.lastOpenTime > 0.3) this.reset(); // allow brief blurry gaps
      return false;
    }
    this.lastOpenTime = t;
    while (this.swings.length && t - this.swings[0] > this.timeWindow) this.swings.shift();

    if (this.direction === 0) {
      this.low = this.low == null ? x : Math.min(this.low, x);
      this.high = this.high == null ? x : Math.max(this.high, x);
      if (this.high - this.low >= this.minDistance) {
        this.direction = x >= this.high ? 1 : -1;
        this.extreme = x;
        this.swings.push(t);
      }
    } else if (this.direction === 1) {
      if (x > this.extreme) this.extreme = x;
      else if (this.extreme - x >= this.minDistance) {
        this.direction = -1; this.extreme = x; this.swings.push(t);
      }
    } else {
      if (x < this.extreme) this.extreme = x;
      else if (x - this.extreme >= this.minDistance) {
        this.direction = 1; this.extreme = x; this.swings.push(t);
      }
    }
    if (this.swings.length >= this.minSwings && t - this.lastWave >= this.cooldown) {
      this.lastWave = t;
      this.reset();
      return true;
    }
    return false;
  }
}

/** Middle of the palm in 0-1 camera coordinates (steadier than a fingertip). */
export function palmCenter(hand) {
  const ids = [WRIST, INDEX_MCP, MIDDLE_MCP, PINKY_MCP];
  return [
    ids.reduce((s, i) => s + hand.norm[i][0], 0) / 4,
    ids.reduce((s, i) => s + hand.norm[i][1], 0) / 4,
  ];
}
