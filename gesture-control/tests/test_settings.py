import json

from conftest import ROOT

from gesture_control.settings import DEFAULTS, SettingsError, load_settings, parse_settings, strip_json_comments


def test_shipped_settings_file_is_valid_and_complete():
    s, warnings = load_settings(ROOT / "settings.json")
    assert warnings == []
    # every built-in default is present (and so documented) in settings.json
    raw = json.loads(strip_json_comments((ROOT / "settings.json").read_text()))
    assert set(raw) == set(DEFAULTS)
    assert set(raw["talk_to_claude"]) == set(DEFAULTS["talk_to_claude"])
    assert s["talk_to_claude"]["action"] == "claude_desktop"


def test_comments_removed_but_urls_kept():
    text = '{ // note\n "talk_to_claude": {"browser_url": "https://claude.ai/new"}, /* x */ }'
    s, _ = parse_settings(text)
    assert s["talk_to_claude"]["browser_url"] == "https://claude.ai/new"


def test_out_of_range_values_are_fixed():
    s, warnings = parse_settings('{"smoothing": 5, "hand": "middle", "monitor": "two"}')
    assert s["smoothing"] == 0.95
    assert s["hand"] == "any"
    assert s["monitor"] == "all"
    assert len(warnings) == 3


def test_unknown_setting_warns():
    _, warnings = parse_settings('{"smoothnes": 0.5}')
    assert "smoothnes" in warnings[0]


def test_broken_file_gives_line_number(tmp_path):
    p = tmp_path / "settings.json"
    p.write_text('{\n "smoothing": 0.5\n "hand": "left"\n}')
    s, warnings = load_settings(p)
    assert "line 3" in warnings[0]
    assert s == DEFAULTS


def test_parse_error_raises():
    try:
        parse_settings("{ nope")
    except SettingsError:
        return
    raise AssertionError("expected SettingsError")
