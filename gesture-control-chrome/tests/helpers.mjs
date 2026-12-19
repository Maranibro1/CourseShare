// Shared test helpers. hands.json holds the 21 hand points MediaPipe found
// in real photos (fist, pointing up, open hand, thumbs up, two fingers).
import { readFileSync } from "node:fs";
import { Hand } from "../lib/gestures.js";
import { DEFAULTS } from "../lib/settings.js";
import { GestureController } from "../lib/controller.js";

const FIX = JSON.parse(readFileSync(new URL("./hands.json", import.meta.url)));
const ASPECT = 640 / 480;
export const POINT = "pointing_up", OPEN = "right_hands", FIST = "fist", TWO = "victory", THUMB_UP = "thumb_up";

export function realHand(name, dx = 0, dy = 0) {
  const f = FIX[name];
  return new Hand(f.norm.map(([x, y]) => [x + dx, y + dy]),
    f.pts.map(([x, y, z]) => [x + dx * ASPECT, y + dy, z]));
}

export function pinchHand(dx = 0, dy = 0) {
  const h = realHand(POINT, dx, dy);
  h.norm[4] = [h.norm[8][0] + 0.005, h.norm[8][1] + 0.01];
  h.pts[4] = [h.pts[8][0] + 0.005, h.pts[8][1] + 0.01, h.pts[8][2]];
  return h;
}

export const settings = (overrides = {}) => ({ ...JSON.parse(JSON.stringify(DEFAULTS)), ...overrides });

export class FakeOutput {
  constructor() { this.moves = []; this.events = []; this.scrolls = []; }
  moveTo(x, y) { this.moves.push([x, y]); }
  click(x, y) { this.events.push("click"); }
  press(x, y) { this.events.push("press"); }
  release(x, y) { this.events.push("release"); }
  scroll(dx, dy) { this.scrolls.push([dx, dy]); }
}

const FPS = 30;
export class Sim {
  constructor(overrides = {}) {
    this.s = settings(overrides);
    this.out = new FakeOutput();
    this.c = new GestureController(this.s, { width: 1366, height: 768 }, this.out);
    this.t = 0;
    this.infos = [];
    this.events = [];
  }
  run(handFn, seconds) {
    let info;
    for (let i = 0; i < Math.round(seconds * FPS); i++) {
      this.t += 1 / FPS;
      info = this.c.process(this.t, handFn(i));
      this.events.push(...info.events);
      this.infos.push(info);
    }
    return info;
  }
}
