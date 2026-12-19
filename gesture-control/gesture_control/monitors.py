"""
Finds your monitor(s) so the cursor can reach all of them.

Each operating system reports screens differently, so there is one small
function per system. Everything returns ScreenBounds in the same
coordinates the mouse uses.
"""

from __future__ import annotations

import platform

from .cursor import ScreenBounds

SYSTEM = platform.system()  # "Windows", "Darwin" (macOS) or "Linux"


def enable_windows_dpi_awareness() -> None:
    """On Windows with display scaling (e.g. 150%), make sure screen sizes
    and mouse positions use real pixels so they match each other.
    Must run before anything measures the screen."""
    if SYSTEM != "Windows":
        return
    import ctypes
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)  # per-monitor aware
    except Exception:  # noqa: BLE001 - older Windows versions
        try:
            ctypes.windll.user32.SetProcessDPIAware()
        except Exception:  # noqa: BLE001
            pass


def _mac_monitors() -> list[ScreenBounds]:
    # Quartz uses the same top-left-origin "points" as the mouse on macOS.
    import Quartz  # installed with pynput / pyautogui on macOS

    main_id = Quartz.CGMainDisplayID()
    err, ids, count = Quartz.CGGetActiveDisplayList(16, None, None)
    if err or not ids:
        ids = [main_id]
    ids = sorted(ids, key=lambda d: (d != main_id,))  # main display first
    result = []
    for d in ids:
        r = Quartz.CGDisplayBounds(d)
        result.append(ScreenBounds(int(r.origin.x), int(r.origin.y),
                                   int(r.size.width), int(r.size.height)))
    return result


def _screeninfo_monitors() -> list[ScreenBounds]:
    from screeninfo import get_monitors

    mons = get_monitors()
    mons = sorted(mons, key=lambda m: (not getattr(m, "is_primary", False), m.x, m.y))
    return [ScreenBounds(m.x, m.y, m.width, m.height) for m in mons]


def list_monitors() -> list[ScreenBounds]:
    """All monitors, main monitor first. Falls back to the main screen size."""
    try:
        mons = _mac_monitors() if SYSTEM == "Darwin" else _screeninfo_monitors()
        if mons:
            return mons
    except Exception as e:  # noqa: BLE001
        print(f"(Could not list monitors: {e}. Using the main screen only.)")
    from .actions import import_pyautogui
    w, h = import_pyautogui().size()
    return [ScreenBounds(0, 0, w, h)]


def combine(monitors: list[ScreenBounds]) -> ScreenBounds:
    """One rectangle surrounding every monitor."""
    left = min(m.left for m in monitors)
    top = min(m.top for m in monitors)
    right = max(m.left + m.width for m in monitors)
    bottom = max(m.top + m.height for m in monitors)
    return ScreenBounds(left, top, right - left, bottom - top)


def screen_bounds(monitor_setting) -> tuple[ScreenBounds, list[ScreenBounds]]:
    """Area the cursor may use, based on the "monitor" setting
    ("all" or a monitor number starting at 1). Also returns the monitor list."""
    mons = list_monitors()
    if monitor_setting == "all":
        return combine(mons), mons
    index = int(monitor_setting) - 1
    if 0 <= index < len(mons):
        return mons[index], mons
    print(f'(Monitor {monitor_setting} not found - you have {len(mons)}. Using all monitors.)')
    return combine(mons), mons
