import test from "node:test";
import assert from "node:assert/strict";
import { Gesture, GestureStabilizer, WaveDetector, classify, pinchRatio } from "../lib/gestures.js";
import { FIST, OPEN, POINT, THUMB_UP, TWO, pinchHand, realHand } from "./helpers.mjs";

const cls = (h, was = false) => classify(h, 0.30, 0.45, was);

test("real photos are recognised", () => {
  assert.equal(cls(realHand(POINT)), Gesture.POINT);
  assert.equal(cls(realHand(OPEN)), Gesture.OPEN);
  assert.equal(cls(realHand(FIST)), Gesture.FIST);
  assert.equal(cls(realHand(TWO)), Gesture.SCROLL);
});

test("thumbs-up is not a fist", () => assert.equal(cls(realHand(THUMB_UP)), Gesture.NONE));

test("fist is never a pinch even though thumb is near index tip", () => {
  assert.ok(pinchRatio(realHand(FIST)) < 0.30);
  assert.equal(cls(realHand(FIST)), Gesture.FIST);
});

test("pinch detected; no hand is NONE", () => {
  assert.equal(cls(pinchHand()), Gesture.PINCH);
  assert.equal(cls(null), Gesture.NONE);
});

test("gestures don't depend on hand position", () => {
  for (const [dx, dy] of [[-0.2, 0.1], [0.15, -0.1]]) {
    assert.equal(cls(realHand(POINT, dx, dy)), Gesture.POINT);
    assert.equal(cls(realHand(TWO, dx, dy)), Gesture.SCROLL);
  }
});

test("stabilizer ignores a single odd frame", () => {
  const s = new GestureStabilizer(3);
  const out = [...Array(3).fill(Gesture.POINT), Gesture.PINCH, Gesture.POINT, Gesture.POINT].map((g) => s.update(g));
  assert.equal(out[2], Gesture.POINT);
  assert.ok(!out.includes(Gesture.PINCH));
});

function zigzag(swings, amplitude = 0.12, perSwing = 8) {
  const xs = []; let x = 0.5, dir = 1;
  for (let s = 0; s < swings; s++) { for (let i = 0; i < perSwing; i++) { x += dir * amplitude / perSwing; xs.push(x); } dir *= -1; }
  return xs;
}
const feed = (d, xs, open = true) => xs.map((x, i) => d.update(i / 30, x, open));
const newWave = () => new WaveDetector(3, 1.5, 0.08, 2.0);

test("wave detected", () => assert.ok(feed(newWave(), zigzag(4)).some(Boolean)));
test("wave needs an open hand", () => assert.ok(!feed(newWave(), zigzag(6), false).some(Boolean)));
test("small jitter and one-way drift are not waves", () => {
  assert.ok(!feed(newWave(), zigzag(10, 0.04)).some(Boolean));
  assert.ok(!feed(newWave(), Array.from({ length: 120 }, (_, i) => 0.2 + i * 0.005)).some(Boolean));
});
test("too-slow swings are not waves", () => assert.ok(!feed(newWave(), zigzag(3, 0.12, 30)).some(Boolean)));
