import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CursorMapper } from "../lib/cursor.js";
import { DEFAULTS, parseSettings, stripJsonComments, SettingsError } from "../lib/settings.js";

const mapper = (smoothing = 0, dz = 0) => new CursorMapper({ width: 1366, height: 768 }, [0.5, 0.5], [0.6, 0.6], smoothing, dz);

test("active zone corners reach page edges; outside sticks to edge", () => {
  const m = mapper();
  assert.deepEqual(m.mapToPage([0.2, 0.2]), [0, 0]);
  assert.deepEqual(m.mapToPage([0.8, 0.8]), [1365, 767]);
  assert.deepEqual(m.mapToPage([0, 1]), [0, 767]);
});

test("default zone is the whole camera view", () => {
  const m = new CursorMapper({ width: 1366, height: 768 }, [DEFAULTS.active_zone_center_x, DEFAULTS.active_zone_center_y],
    [DEFAULTS.active_zone_width, DEFAULTS.active_zone_height], 0, 0);
  assert.deepEqual(m.mapToPage([0, 0]), [0, 0]);
  assert.deepEqual(m.mapToPage([1, 1]), [1365, 767]);
  assert.equal(DEFAULTS.input_mode, "real");
});

test("cursor never sits exactly on a page corner (failsafe spot)", () => {
  const m = mapper();
  assert.deepEqual(m.update([0, 0]), [1, 1]);
  m.reset();
  assert.deepEqual(m.update([1, 1]), [1364, 766]);
});

test("smoothing reduces jitter, but cursor still arrives", () => {
  let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.02;
  const pts = Array.from({ length: 200 }, () => [0.5 + rnd(), 0.5]);
  const sd = (a) => { const m = a.reduce((s, v) => s + v, 0) / a.length; return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length); };
  const raw = mapper(0), smooth = mapper(0.8);
  const rx = pts.map((p) => raw.update(p)[0]).slice(20), sx = pts.map((p) => smooth.update(p)[0]).slice(20);
  assert.ok(sd(sx) < sd(rx) / 2);
  const m = mapper(0.7); let pos;
  for (let i = 0; i < 80; i++) pos = m.update([0.8, 0.8]);
  assert.deepEqual(pos, [1364, 766]);
});

test("dead zone holds still", () => {
  const m = mapper(0, 5); const a = m.update([0.5, 0.5]);
  assert.deepEqual(m.update([0.5005, 0.5]), a);
});

test("shipped settings.json is valid and documents every setting", () => {
  const text = readFileSync(new URL("../settings.json", import.meta.url), "utf8");
  const { settings, warnings } = parseSettings(text);
  assert.deepEqual(warnings, []);
  const raw = JSON.parse(stripJsonComments(text));
  assert.deepEqual(Object.keys(raw).sort(), Object.keys(DEFAULTS).sort());
  assert.deepEqual(Object.keys(raw.talk_to_claude).sort(), Object.keys(DEFAULTS.talk_to_claude).sort());
  assert.equal(settings.talk_to_claude.url, "https://claude.ai/new");
});

test("bad values are fixed with warnings", () => {
  const { settings, warnings } = parseSettings('{"smoothing": 5, "hand": "middle", "input_mode": "magic", "smoothnes": 1, "music_url": "music",}');
  assert.equal(settings.smoothing, 0.95);
  assert.equal(settings.hand, "any");
  assert.equal(settings.input_mode, "real");
  assert.equal(settings.music_url, DEFAULTS.music_url);
  assert.equal(warnings.length, 5);
});

test("broken JSON reports the line", () => {
  assert.throws(() => parseSettings('{\n "smoothing": 0.5\n "hand": "left"\n}'), (e) => e instanceof SettingsError && /line 3/.test(e.message));
});
