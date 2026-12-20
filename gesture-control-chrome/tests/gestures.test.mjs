import test from "node:test";
import assert from "node:assert/strict";
import { Gesture, GestureStabilizer, classify, pinchRatio } from "../lib/gestures.js";
import { FIST, OPEN, POINT, THUMB_UP, TWO, otherFist, pinchHand, realHand, rockHand } from "./helpers.mjs";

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

test("rock sign (index + pinky up) is recognised, and isn't a point or scroll", () => {
  assert.equal(cls(rockHand()), Gesture.ROCK);
  assert.equal(cls(rockHand(0.1, -0.1)), Gesture.ROCK);
});

test("the mirrored fist (other hand) is still a fist", () => assert.equal(cls(otherFist()), Gesture.FIST));
