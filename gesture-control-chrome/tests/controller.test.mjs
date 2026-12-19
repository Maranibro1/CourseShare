// Simulates camera frames (30 per second) and checks what the controller does.
import test from "node:test";
import assert from "node:assert/strict";
import { ENDING, TALKING, TRACKING } from "../lib/controller.js";
import { Gesture, classify } from "../lib/gestures.js";
import { FIST, OPEN, POINT, THUMB_UP, TWO, Sim, pinchHand, realHand } from "./helpers.mjs";

test("pointing moves the cursor, nothing else", () => {
  const s = new Sim();
  s.run((i) => realHand(POINT, -0.1 + i * 0.005), 1);
  const xs = s.out.moves.map((m) => m[0]);
  assert.ok(xs.length > 15 && xs.at(-1) > xs[0] + 200);
  assert.deepEqual(s.out.events, []);
});

test("very quick accidental pinch does not click", () => {
  const s = new Sim({ click_hold_time: 0.15 });
  s.run(() => realHand(POINT), 0.5);
  s.run(() => pinchHand(), 0.1);
  s.run(() => realHand(POINT), 0.5);
  assert.ok(!s.out.events.includes("click"));
});

test("short pinch clicks once and the cursor stays frozen", () => {
  const s = new Sim();
  s.run(() => realHand(POINT), 0.5);
  const before = s.out.moves.length;
  s.run((i) => pinchHand(0.01 * (i % 2)), 0.3);
  assert.ok(s.out.moves.length - before <= 3);
  s.run(() => realHand(POINT), 0.3);
  assert.deepEqual(s.out.events, ["click"]);
});

test("long pinch drags without jumping", () => {
  const s = new Sim();
  s.run(() => realHand(POINT), 0.5);
  const before = s.out.moves.length;
  const last = s.out.moves.at(-1);
  s.run((i) => pinchHand(i * 0.004), 1.5);
  const drag = s.out.moves.slice(before);
  s.run(() => realHand(POINT), 0.3);
  assert.deepEqual(s.out.events, ["press", "release"]);
  assert.ok(drag.length > 10 && drag.at(-1)[0] > drag[0][0] + 80);
  assert.ok(Math.abs(drag[0][0] - last[0]) < 50);
});

test("click cooldown", () => {
  const s = new Sim({ click_cooldown: 1.0 });
  for (let k = 0; k < 2; k++) { s.run(() => pinchHand(), 0.3); s.run(() => realHand(POINT), 0.2); }
  assert.equal(s.out.events.filter((e) => e === "click").length, 1);
});

test("fist held 2 s ends the session, never clicks", () => {
  const s = new Sim();
  s.run(() => realHand(POINT), 0.3);
  const info = s.run(() => realHand(FIST), 1);
  assert.equal(info.status, ENDING);
  assert.ok(info.countdown > 0.9 && info.countdown < 1.2);
  assert.ok(!s.c.quitRequested);
  s.run(() => realHand(FIST), 1.2);
  assert.ok(s.c.quitRequested);
  assert.deepEqual(s.out.events, []);
});

test("opening the hand cancels the fist countdown", () => {
  const s = new Sim();
  s.run(() => realHand(FIST), 1.5);
  const info = s.run(() => realHand(OPEN), 0.3);
  s.run(() => realHand(FIST), 1.5);
  assert.ok(!s.c.quitRequested);
  assert.equal(info.status, TRACKING);
});

test("thumbs-up never ends the session", () => {
  const s = new Sim();
  s.run(() => realHand(THUMB_UP), 3);
  assert.ok(!s.c.quitRequested);
});

test("fist during a drag releases the button", () => {
  const s = new Sim();
  s.run(() => realHand(POINT), 0.3);
  s.run(() => pinchHand(), 1);
  s.run(() => realHand(FIST), 0.5);
  assert.deepEqual(s.out.events, ["press", "release"]);
});

test("hand lost mid-pinch cancels the click", () => {
  const s = new Sim();
  s.run(() => realHand(POINT), 0.3);
  s.run(() => pinchHand(), 0.3);
  s.run(() => null, 0.5);
  assert.deepEqual(s.out.events, []);
});

function scrollTotal(fn, seconds = 0.6, overrides = {}) {
  const s = new Sim(overrides);
  s.run(() => realHand(TWO), 0.2);
  s.run(fn, seconds);
  return [s.out.scrolls.reduce((a, d) => a + d[0], 0), s.out.scrolls.reduce((a, d) => a + d[1], 0), s];
}

test("scroll in all four directions", () => {
  let [x, y] = scrollTotal((i) => realHand(TWO, 0, -i * 0.01));
  assert.ok(y < 0 && x === 0, "hand up -> scroll up");
  [x, y] = scrollTotal((i) => realHand(TWO, 0, i * 0.01));
  assert.ok(y > 0, "hand down -> scroll down");
  [x, y] = scrollTotal((i) => realHand(TWO, i * 0.01, 0));
  assert.ok(x > 0 && y === 0, "right");
  [x, y] = scrollTotal((i) => realHand(TWO, -i * 0.01, 0));
  assert.ok(x < 0, "left");
});

test("natural scrolling flips the direction", () => {
  const [, y] = scrollTotal((i) => realHand(TWO, 0, -i * 0.01), 0.6, { scroll_natural: true });
  assert.ok(y > 0);
});

test("faster movement scrolls more for the same distance", () => {
  const [, slow] = scrollTotal((i) => realHand(TWO, 0, -Math.min(i * 0.005, 0.2)), 1.5);
  const [, fast] = scrollTotal((i) => realHand(TWO, 0, -Math.min(i * 0.02, 0.2)), 1.5);
  assert.ok(Math.abs(fast) > Math.abs(slow) * 1.3);
});

test("still two fingers neither scroll nor move the cursor", () => {
  const [, , s] = scrollTotal((i) => realHand(TWO, 0.001 * (i % 2), 0), 1);
  assert.deepEqual(s.out.scrolls, []);
  assert.deepEqual(s.out.moves, []);
});

const wave = (i, amp = 0.07, period = 16) => {
  const ph = (i % period) / period;
  return realHand(OPEN, amp * (ph < 0.5 ? 4 * ph - 1 : 3 - 4 * ph));
};

test("wave toggles talking mode and pauses the cursor", () => {
  const s = new Sim();
  s.run(() => realHand(POINT), 0.3);
  let info = s.run(wave, 1.5);
  assert.equal(info.status, TALKING);
  assert.deepEqual(s.events.filter((e) => e === "talk" || e === "resume"), ["talk"]);
  const moves = s.out.moves.length;
  s.run((i) => realHand(POINT, i * 0.005), 1);
  s.run(() => pinchHand(), 0.5);
  s.run(() => realHand(POINT), 0.3);
  assert.equal(s.out.moves.length, moves);
  assert.deepEqual(s.out.events, []);
  s.run(() => realHand(OPEN), 2);
  info = s.run(wave, 1.5);
  assert.equal(info.status, TRACKING);
  assert.deepEqual(s.events.filter((e) => e === "talk" || e === "resume"), ["talk", "resume"]);
  s.run((i) => realHand(POINT, i * 0.005), 0.5);
  assert.ok(s.out.moves.length > moves);
});

test("a wave never moves the cursor, clicks or scrolls", () => {
  const s = new Sim();
  s.run(wave, 1.5);
  assert.deepEqual([s.out.moves, s.out.events, s.out.scrolls], [[], [], []]);
});

test("fist ends the session even while talking", () => {
  const s = new Sim();
  s.run(wave, 1.5);
  s.run(() => realHand(FIST), 2.3);
  assert.ok(s.c.quitRequested);
});

test("cursor holds still while making a fist or as the thumb closes in", () => {
  const s = new Sim();
  s.run(() => realHand(POINT), 0.5);
  let moves = s.out.moves.length;
  s.run(() => realHand(FIST), 0.5);
  assert.equal(s.out.moves.length, moves);

  const s2 = new Sim();
  s2.run(() => realHand(POINT), 0.5);
  moves = s2.out.moves.length;
  s2.run((i) => {
    const h = realHand(POINT, 0.01 * i);
    const t = 0.62; // thumb-index gap ~0.38: between pinch (0.30) and release (0.45)
    h.pts[4] = h.pts[4].map((a, k) => a + (h.pts[8][k] - a) * t);
    h.norm[4] = h.norm[4].map((a, k) => a + (h.norm[8][k] - a) * t);
    assert.equal(classify(h, 0.3, 0.45), Gesture.POINT);
    return h;
  }, 0.3);
  assert.equal(s2.out.moves.length, moves);
});
