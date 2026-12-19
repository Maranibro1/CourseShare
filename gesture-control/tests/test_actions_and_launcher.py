import pytest
from conftest import FakeOutput

from gesture_control import claude_launcher
from gesture_control.actions import parse_shortcut


def test_parse_shortcut():
    assert parse_shortcut("ctrl+alt+space") == (["ctrl", "alt", "space"], 1)
    assert parse_shortcut("double_tap:alt") == (["alt"], 2)
    assert parse_shortcut("Cmd + Shift + K") == (["cmd", "shift", "k"], 1)
    assert parse_shortcut("win+h") == (["cmd", "h"], 1)
    assert parse_shortcut("caps_lock") == (["caps_lock"], 1)
    assert parse_shortcut("") == ([], 0)
    with pytest.raises(ValueError):
        parse_shortcut("ctrl+banana")


def test_all_shipped_shortcuts_parse(settings):
    for os_name in ("mac", "windows", "linux"):
        block = settings["talk_to_claude"][os_name]
        parse_shortcut(block["open_keys"])
        parse_shortcut(block["voice_keys"])


def _launcher(settings, monkeypatch, os_key, app_status="running"):
    monkeypatch.setattr(claude_launcher, "OS_KEY", os_key)
    monkeypatch.setattr(claude_launcher.time, "sleep", lambda s: None)
    opened = []
    monkeypatch.setattr(claude_launcher.webbrowser, "open", lambda url: opened.append(url))
    out = FakeOutput()
    launcher = claude_launcher.ClaudeLauncher(settings["talk_to_claude"], out, log=lambda m: None)
    monkeypatch.setattr(launcher, "_ensure_desktop_app_running", lambda: app_status)
    return launcher, out, opened


def _wait(launcher):
    launcher._thread.join(timeout=5)


def test_mac_desktop_sequence(settings, monkeypatch):
    launcher, out, opened = _launcher(settings, monkeypatch, "mac")
    launcher.start_talking()
    _wait(launcher)
    assert out.shortcuts == ["double_tap:alt", "caps_lock"] and opened == []
    launcher.stop_talking()
    _wait(launcher)
    assert out.shortcuts[-1] == "caps_lock"


def test_windows_desktop_sequence(settings, monkeypatch):
    launcher, out, _ = _launcher(settings, monkeypatch, "windows")
    launcher.start_talking()
    _wait(launcher)
    assert out.shortcuts == ["ctrl+alt+space", "win+h"]


def test_missing_app_falls_back_to_browser(settings, monkeypatch):
    launcher, out, opened = _launcher(settings, monkeypatch, "mac", app_status="missing")
    launcher.start_talking()
    _wait(launcher)
    assert opened == ["https://claude.ai/new"] and out.shortcuts == []


def test_linux_without_shortcuts_opens_browser(settings, monkeypatch):
    launcher, out, opened = _launcher(settings, monkeypatch, "linux")
    launcher.start_talking()
    _wait(launcher)
    assert opened == ["https://claude.ai/new"]


def test_browser_action(settings, monkeypatch):
    settings["talk_to_claude"]["action"] = "browser"
    launcher, out, opened = _launcher(settings, monkeypatch, "windows")
    launcher.start_talking()
    _wait(launcher)
    launcher.stop_talking()
    _wait(launcher)
    assert opened == ["https://claude.ai/new"] and out.shortcuts == []
