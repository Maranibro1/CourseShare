"""
Loads settings.json.

settings.json is normal JSON plus // comments (so each setting can be
explained right next to it). This module:
  1. strips the comments (carefully, so "https://..." inside text survives),
  2. merges what it reads on top of the built-in DEFAULTS below,
  3. checks each value is sensible and fixes it (with a warning) if not.

If you add a new setting, add it to DEFAULTS (and to settings.json with a
comment) and, if it is a number, give it a range in _NUMBER_RANGES.
"""

from __future__ import annotations

import copy
import json
from pathlib import Path
from typing import Any

# Built-in values used when settings.json is missing a setting.
DEFAULTS: dict[str, Any] = {
    "hand": "any",
    "camera_index": 0,
    "camera_width": 640,
    "camera_height": 480,
    "mirror_camera": True,
    "detection_confidence": 0.6,
    "tracking_confidence": 0.5,
    "smoothing": 0.7,
    "cursor_deadzone_pixels": 2,
    "active_zone_width": 0.6,
    "active_zone_height": 0.55,
    "active_zone_center_x": 0.5,
    "active_zone_center_y": 0.45,
    "monitor": "all",
    "pinch_threshold": 0.30,
    "pinch_release_threshold": 0.45,
    "click_hold_time": 0.12,
    "drag_hold_time": 0.6,
    "click_cooldown": 0.4,
    "scroll_speed": 1.0,
    "scroll_acceleration": 1.5,
    "scroll_deadzone": 0.004,
    "scroll_natural": False,
    "fist_hold_time": 2.0,
    "wave_min_swings": 3,
    "wave_time_window": 1.5,
    "wave_min_distance": 0.08,
    "wave_cooldown": 2.0,
    "talk_to_claude": {
        "action": "claude_desktop",
        "browser_url": "https://claude.ai/new",
        "mac": {
            "open_keys": "double_tap:alt",
            "voice_keys": "caps_lock",
            "voice_delay": 0.8,
            "stop_voice_on_resume": True,
        },
        "windows": {
            "open_keys": "ctrl+alt+space",
            "voice_keys": "win+h",
            "voice_delay": 1.0,
            "stop_voice_on_resume": True,
        },
        "linux": {
            "open_keys": "",
            "voice_keys": "",
            "voice_delay": 0.8,
            "stop_voice_on_resume": False,
        },
    },
    "gesture_confirm_frames": 3,
    "preview_width": 400,
    "preview_always_on_top": True,
}

# Allowed (min, max) for number settings. Out-of-range values are clamped.
_NUMBER_RANGES: dict[str, tuple[float, float]] = {
    "camera_index": (0, 10),
    "camera_width": (160, 1920),
    "camera_height": (120, 1080),
    "detection_confidence": (0.1, 1.0),
    "tracking_confidence": (0.1, 1.0),
    "smoothing": (0.0, 0.95),
    "cursor_deadzone_pixels": (0, 50),
    "active_zone_width": (0.1, 1.0),
    "active_zone_height": (0.1, 1.0),
    "active_zone_center_x": (0.0, 1.0),
    "active_zone_center_y": (0.0, 1.0),
    "pinch_threshold": (0.05, 1.0),
    "pinch_release_threshold": (0.05, 1.5),
    "click_hold_time": (0.0, 2.0),
    "drag_hold_time": (0.1, 5.0),
    "click_cooldown": (0.0, 5.0),
    "scroll_speed": (0.05, 20.0),
    "scroll_acceleration": (0.0, 20.0),
    "scroll_deadzone": (0.0, 0.1),
    "fist_hold_time": (0.5, 10.0),
    "wave_min_swings": (2, 10),
    "wave_time_window": (0.3, 5.0),
    "wave_min_distance": (0.01, 0.5),
    "wave_cooldown": (0.0, 10.0),
    "gesture_confirm_frames": (1, 15),
    "preview_width": (160, 1280),
}

_INT_SETTINGS = {
    "camera_index", "camera_width", "camera_height", "wave_min_swings",
    "gesture_confirm_frames", "preview_width",
}


class SettingsError(Exception):
    """settings.json could not be read as JSON."""


def strip_json_comments(text: str) -> str:
    """Remove // line comments and /* block */ comments, but not ones that
    appear inside "quoted text". Also drops trailing commas before } or ],
    which are an easy mistake to make when editing by hand."""
    out: list[str] = []
    i, n = 0, len(text)
    in_string = False
    while i < n:
        ch = text[i]
        if in_string:
            out.append(ch)
            if ch == "\\" and i + 1 < n:  # keep escaped characters as-is
                out.append(text[i + 1])
                i += 2
                continue
            if ch == '"':
                in_string = False
            i += 1
            continue
        if ch == '"':
            in_string = True
            out.append(ch)
            i += 1
        elif text.startswith("//", i):
            # Skip to end of line, but keep the newline so line numbers in
            # error messages still match the file.
            while i < n and text[i] != "\n":
                i += 1
        elif text.startswith("/*", i):
            end = text.find("*/", i + 2)
            end = n if end == -1 else end + 2
            out.append("\n" * text.count("\n", i, end))
            i = end
        else:
            out.append(ch)
            i += 1
    cleaned = "".join(out)
    return _remove_trailing_commas(cleaned)


def _remove_trailing_commas(text: str) -> str:
    out: list[str] = []
    in_string = False
    i = 0
    while i < len(text):
        ch = text[i]
        if in_string:
            out.append(ch)
            if ch == "\\" and i + 1 < len(text):
                out.append(text[i + 1])
                i += 2
                continue
            if ch == '"':
                in_string = False
        elif ch == '"':
            in_string = True
            out.append(ch)
        elif ch == ",":
            j = i + 1
            while j < len(text) and text[j] in " \t\r\n":
                j += 1
            if j < len(text) and text[j] in "}]":
                i += 1
                continue  # drop the trailing comma
            out.append(ch)
        else:
            out.append(ch)
        i += 1
    return "".join(out)


def _deep_merge(base: dict, override: dict, warnings: list[str], path: str = "") -> dict:
    result = copy.deepcopy(base)
    for key, value in override.items():
        full = f"{path}{key}"
        if key not in base:
            warnings.append(f'Unknown setting "{full}" was ignored (check the spelling).')
            continue
        if isinstance(base[key], dict):
            if isinstance(value, dict):
                result[key] = _deep_merge(base[key], value, warnings, full + ".")
            else:
                warnings.append(f'"{full}" should be a group of settings {{ ... }}; using defaults.')
        else:
            result[key] = value
    return result


def _validate(s: dict, warnings: list[str]) -> None:
    """Fix wrong types and out-of-range numbers in place."""
    for key, (lo, hi) in _NUMBER_RANGES.items():
        value = s[key]
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            warnings.append(f'"{key}" should be a number; using default {DEFAULTS[key]}.')
            s[key] = DEFAULTS[key]
            continue
        if not lo <= value <= hi:
            fixed = min(max(value, lo), hi)
            warnings.append(f'"{key}" = {value} is outside {lo}-{hi}; using {fixed}.')
            value = fixed
        s[key] = int(round(value)) if key in _INT_SETTINGS else float(value)

    for key in ("mirror_camera", "scroll_natural", "preview_always_on_top"):
        if not isinstance(s[key], bool):
            warnings.append(f'"{key}" should be true or false; using {str(DEFAULTS[key]).lower()}.')
            s[key] = DEFAULTS[key]

    if str(s["hand"]).lower() not in ("right", "left", "any"):
        warnings.append('"hand" should be "any", "right" or "left"; using "any".')
        s["hand"] = "any"
    s["hand"] = str(s["hand"]).lower()

    mon = s["monitor"]
    if not (mon == "all" or (isinstance(mon, int) and not isinstance(mon, bool) and mon >= 1)):
        warnings.append('"monitor" should be "all" or a number like 1 or 2; using "all".')
        s["monitor"] = "all"

    if s["pinch_release_threshold"] <= s["pinch_threshold"]:
        s["pinch_release_threshold"] = s["pinch_threshold"] + 0.1
        warnings.append('"pinch_release_threshold" must be bigger than "pinch_threshold"; adjusted.')

    if s["drag_hold_time"] <= s["click_hold_time"]:
        s["drag_hold_time"] = s["click_hold_time"] + 0.3
        warnings.append('"drag_hold_time" must be bigger than "click_hold_time"; adjusted.')

    talk = s["talk_to_claude"]
    if talk["action"] not in ("claude_desktop", "browser", "nothing"):
        warnings.append('"talk_to_claude.action" should be "claude_desktop", "browser" or "nothing"; '
                        'using "claude_desktop".')
        talk["action"] = "claude_desktop"
    for os_name in ("mac", "windows", "linux"):
        block = talk[os_name]
        for key in ("open_keys", "voice_keys"):
            if not isinstance(block[key], str):
                warnings.append(f'"talk_to_claude.{os_name}.{key}" should be text in quotes; using default.')
                block[key] = DEFAULTS["talk_to_claude"][os_name][key]
        if isinstance(block["voice_delay"], bool) or not isinstance(block["voice_delay"], (int, float)):
            block["voice_delay"] = DEFAULTS["talk_to_claude"][os_name]["voice_delay"]
        block["voice_delay"] = float(min(max(block["voice_delay"], 0.0), 10.0))
        if not isinstance(block["stop_voice_on_resume"], bool):
            block["stop_voice_on_resume"] = DEFAULTS["talk_to_claude"][os_name]["stop_voice_on_resume"]


def parse_settings(text: str) -> tuple[dict, list[str]]:
    """Turn the text of settings.json into a complete, checked settings dict.
    Returns (settings, warnings). Raises SettingsError on broken JSON."""
    try:
        data = json.loads(strip_json_comments(text))
    except json.JSONDecodeError as e:
        raise SettingsError(
            f"settings.json has a mistake near line {e.lineno}, column {e.colno}: {e.msg}. "
            "(Common causes: a missing comma between settings, or a missing quote.)"
        ) from e
    if not isinstance(data, dict):
        raise SettingsError("settings.json must start with { and end with }.")
    warnings: list[str] = []
    merged = _deep_merge(DEFAULTS, data, warnings)
    _validate(merged, warnings)
    return merged, warnings


def load_settings(path: Path) -> tuple[dict, list[str]]:
    """Read settings from a file. Never crashes: on any problem it returns
    the defaults plus a warning explaining what went wrong."""
    if not path.exists():
        return copy.deepcopy(DEFAULTS), [f"{path.name} not found; using built-in defaults."]
    try:
        return parse_settings(path.read_text(encoding="utf-8"))
    except SettingsError as e:
        return copy.deepcopy(DEFAULTS), [str(e), "Using built-in defaults for everything."]
