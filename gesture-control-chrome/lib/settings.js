/*
 * Reads settings.json: normal JSON plus // comments.
 *  1. strips comments (carefully, so "https://..." inside text survives),
 *  2. merges the values over the built-in DEFAULTS below,
 *  3. fixes anything out of range (with a warning).
 *
 * To add a setting: add it to DEFAULTS, to settings.json (with a note) and,
 * if it's a number, to NUMBER_RANGES.
 */

export const DEFAULTS = Object.freeze({
  hand: "any",
  mirror_camera: true,
  camera_width: 640,
  camera_height: 480,
  detection_confidence: 0.6,
  tracking_confidence: 0.5,
  processor: "auto",
  smoothing: 0.7,
  cursor_deadzone_pixels: 2,
  active_zone_width: 1.0,
  active_zone_height: 1.0,
  active_zone_center_x: 0.5,
  active_zone_center_y: 0.5,
  cursor_size: 22,
  pinch_threshold: 0.30,
  pinch_release_threshold: 0.45,
  click_hold_time: 0.12,
  click_cooldown: 0.4,
  drag_start_distance: 0.04,
  copy_paste_hold_time: 2.0,
  input_mode: "real",
  scroll_speed: 1.0,
  scroll_acceleration: 1.5,
  scroll_deadzone: 0.004,
  scroll_natural: false,
  off_hold_time: 1.5,
  talk_fist_hold_time: 0.6,
  talk_stop_hold_time: 0.3,
  music_url: "https://www.youtube.com/watch?v=jfKfPfyJRdk",
  music_hold_time: 1.0,
  talk_to_claude: Object.freeze({
    action: "claude_tab",
    url: "https://claude.ai/new",
    auto_start_voice: true,
    voice_button_words: Object.freeze(["voice", "dictat", "microphone", "speak"]),
    stop_voice_on_open_hand: true,
    stop_button_words: Object.freeze(["stop", "end", "voice", "dictat", "microphone"]),
  }),
  gesture_confirm_frames: 3,
  preview_corner: "bottom-right",
  preview_width: 240,
  preview_show_camera: true,
});

const NUMBER_RANGES = {
  camera_width: [160, 1920],
  camera_height: [120, 1080],
  detection_confidence: [0.1, 1.0],
  tracking_confidence: [0.1, 1.0],
  smoothing: [0.0, 0.95],
  cursor_deadzone_pixels: [0, 50],
  active_zone_width: [0.1, 1.0],
  active_zone_height: [0.1, 1.0],
  active_zone_center_x: [0.0, 1.0],
  active_zone_center_y: [0.0, 1.0],
  cursor_size: [6, 80],
  pinch_threshold: [0.05, 1.0],
  pinch_release_threshold: [0.05, 1.5],
  click_hold_time: [0.0, 2.0],
  drag_start_distance: [0.005, 0.5],
  copy_paste_hold_time: [0.5, 10.0],
  click_cooldown: [0.0, 5.0],
  scroll_speed: [0.05, 20.0],
  scroll_acceleration: [0.0, 20.0],
  scroll_deadzone: [0.0, 0.1],
  off_hold_time: [0.3, 10.0],
  talk_fist_hold_time: [0.1, 5.0],
  talk_stop_hold_time: [0.0, 5.0],
  music_hold_time: [0.1, 5.0],
  gesture_confirm_frames: [1, 15],
  preview_width: [120, 640],
};
const INTEGER_SETTINGS = new Set([
  "camera_width", "camera_height", "gesture_confirm_frames",
  "preview_width", "cursor_size",
]);
const CHOICES = {
  hand: ["any", "right", "left"],
  processor: ["auto", "gpu", "cpu"],
  input_mode: ["simulated", "real"],
  preview_corner: ["bottom-right", "bottom-left", "top-right", "top-left"],
};
const BOOLEANS = ["mirror_camera", "scroll_natural", "preview_show_camera"];

export class SettingsError extends Error {}

/** Remove // and /* *\/ comments outside "strings", and trailing commas. */
export function stripJsonComments(text) {
  let out = "";
  let i = 0;
  let inString = false;
  while (i < text.length) {
    const ch = text[i];
    if (inString) {
      out += ch;
      if (ch === "\\" && i + 1 < text.length) { out += text[i + 1]; i += 2; continue; }
      if (ch === '"') inString = false;
      i += 1;
    } else if (ch === '"') {
      inString = true; out += ch; i += 1;
    } else if (text.startsWith("//", i)) {
      while (i < text.length && text[i] !== "\n") i += 1; // keep the newline
    } else if (text.startsWith("/*", i)) {
      let end = text.indexOf("*/", i + 2);
      end = end === -1 ? text.length : end + 2;
      out += text.slice(i, end).replace(/[^\n]/g, ""); // keep line numbers
      i = end;
    } else {
      out += ch; i += 1;
    }
  }
  return removeTrailingCommas(out);
}

function removeTrailingCommas(text) {
  let out = "";
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      out += ch;
      if (ch === "\\" && i + 1 < text.length) { out += text[i + 1]; i++; continue; }
      if (ch === '"') inString = false;
    } else if (ch === '"') {
      inString = true; out += ch;
    } else if (ch === ",") {
      let j = i + 1;
      while (j < text.length && " \t\r\n".includes(text[j])) j++;
      if (j < text.length && "}]".includes(text[j])) continue;
      out += ch;
    } else {
      out += ch;
    }
  }
  return out;
}

function lineAndColumn(text, position) {
  const before = text.slice(0, position);
  const line = before.split("\n").length;
  return { line, column: position - before.lastIndexOf("\n") };
}

const clone = (x) => JSON.parse(JSON.stringify(x));
const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

function deepMerge(base, override, warnings, path = "") {
  const result = clone(base);
  for (const [key, value] of Object.entries(override)) {
    const full = path + key;
    if (!(key in base)) {
      warnings.push(`Unknown setting "${full}" was ignored (check the spelling).`);
    } else if (isPlainObject(base[key])) {
      if (isPlainObject(value)) result[key] = deepMerge(base[key], value, warnings, full + ".");
      else warnings.push(`"${full}" should be a group of settings { ... }; using defaults.`);
    } else {
      result[key] = value;
    }
  }
  return result;
}

function validate(s, warnings) {
  for (const [key, [lo, hi]] of Object.entries(NUMBER_RANGES)) {
    let v = s[key];
    if (typeof v !== "number" || !Number.isFinite(v)) {
      warnings.push(`"${key}" should be a number; using default ${DEFAULTS[key]}.`);
      s[key] = DEFAULTS[key];
      continue;
    }
    if (v < lo || v > hi) {
      const fixed = Math.min(Math.max(v, lo), hi);
      warnings.push(`"${key}" = ${v} is outside ${lo}-${hi}; using ${fixed}.`);
      v = fixed;
    }
    s[key] = INTEGER_SETTINGS.has(key) ? Math.round(v) : v;
  }
  for (const key of BOOLEANS) {
    if (typeof s[key] !== "boolean") {
      warnings.push(`"${key}" should be true or false; using ${DEFAULTS[key]}.`);
      s[key] = DEFAULTS[key];
    }
  }
  for (const [key, options] of Object.entries(CHOICES)) {
    const v = String(s[key]).toLowerCase();
    if (!options.includes(v)) {
      warnings.push(`"${key}" should be one of ${options.map((o) => `"${o}"`).join(", ")}; using "${DEFAULTS[key]}".`);
      s[key] = DEFAULTS[key];
    } else {
      s[key] = v;
    }
  }
  if (s.pinch_release_threshold <= s.pinch_threshold) {
    s.pinch_release_threshold = s.pinch_threshold + 0.1;
    warnings.push('"pinch_release_threshold" must be bigger than "pinch_threshold"; adjusted.');
  }
  if (s.copy_paste_hold_time <= s.click_hold_time) {
    s.copy_paste_hold_time = s.click_hold_time + 1;
    warnings.push('"copy_paste_hold_time" must be bigger than "click_hold_time"; adjusted.');
  }
  if (typeof s.music_url !== "string" || !/^https?:\/\//.test(s.music_url)) {
    warnings.push('"music_url" should be a web address starting with https://; using the default.');
    s.music_url = DEFAULTS.music_url;
  }
  const talk = s.talk_to_claude;
  const td = DEFAULTS.talk_to_claude;
  if (!["claude_tab", "nothing"].includes(talk.action)) {
    warnings.push('"talk_to_claude.action" should be "claude_tab" or "nothing"; using "claude_tab".');
    talk.action = td.action;
  }
  if (typeof talk.url !== "string" || !/^https?:\/\//.test(talk.url)) {
    warnings.push('"talk_to_claude.url" should be a web address starting with https://; using the default.');
    talk.url = td.url;
  }
  for (const key of ["auto_start_voice", "stop_voice_on_open_hand"]) {
    if (typeof talk[key] !== "boolean") {
      warnings.push(`"talk_to_claude.${key}" should be true or false; using ${td[key]}.`);
      talk[key] = td[key];
    }
  }
  for (const key of ["voice_button_words", "stop_button_words"]) {
    if (!Array.isArray(talk[key]) || !talk[key].every((w) => typeof w === "string")) {
      warnings.push(`"talk_to_claude.${key}" should be a list like ["voice", "microphone"]; using the default.`);
      talk[key] = [...td[key]];
    }
  }
}

/** settings.json text -> { settings, warnings }. Throws SettingsError on broken JSON. */
export function parseSettings(text) {
  const cleaned = stripJsonComments(text);
  let data;
  try {
    data = JSON.parse(cleaned);
  } catch (e) {
    const m = /position (\d+)/.exec(e.message);
    const where = m ? lineAndColumn(cleaned, Number(m[1])) : null;
    const near = where ? ` near line ${where.line}, column ${where.column}` : "";
    throw new SettingsError(`settings.json has a mistake${near}. (Common causes: a missing comma `
      + "between settings, or a missing quote.)");
  }
  if (!isPlainObject(data)) throw new SettingsError("settings.json must start with { and end with }.");
  const warnings = [];
  const merged = deepMerge(DEFAULTS, data, warnings);
  validate(merged, warnings);
  return { settings: merged, warnings };
}

/** Load settings from a URL. Never throws: on problems returns defaults + warnings. */
export async function loadSettings(url) {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new SettingsError("settings.json could not be read.");
    return parseSettings(await response.text());
  } catch (e) {
    return {
      settings: clone(DEFAULTS),
      warnings: [String(e.message || e), "Using built-in defaults for everything."],
    };
  }
}
