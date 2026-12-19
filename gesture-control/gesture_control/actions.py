"""
Everything that actually moves the mouse or presses keys.

* Mouse movement, clicks and scrolling use pynput (it supports multiple
  monitors and sideways scrolling on every system).
* PyAutoGUI's FAILSAFE stays ON: slam the real mouse into a corner of your
  main screen and the app stops immediately. The gesture cursor itself is
  kept one pixel away from those corners so it can never trigger the
  failsafe by accident - only you can.
"""

from __future__ import annotations

import importlib.util
import sys
import time


def import_pyautogui():
    """Import PyAutoGUI safely.

    PyAutoGUI loads an optional helper ("MouseInfo") that needs tkinter and
    *closes the whole program* if tkinter is missing (common on Linux and
    Homebrew Python). We don't need that helper, so when tkinter isn't
    available we tell Python to skip it; PyAutoGUI copes fine without it.
    """
    if "mouseinfo" not in sys.modules and importlib.util.find_spec("tkinter") is None:
        sys.modules["mouseinfo"] = None  # makes "import mouseinfo" fail politely
    import pyautogui
    return pyautogui


# Key names you can use in settings.json shortcuts -> pynput key names.
_KEY_ALIASES = {
    "ctrl": "ctrl", "control": "ctrl",
    "alt": "alt", "option": "alt", "opt": "alt",
    "shift": "shift",
    "cmd": "cmd", "command": "cmd", "win": "cmd", "windows": "cmd", "super": "cmd", "meta": "cmd",
    "space": "space", "enter": "enter", "return": "enter", "tab": "tab",
    "esc": "esc", "escape": "esc",
    "caps_lock": "caps_lock", "capslock": "caps_lock", "caps": "caps_lock",
    "backspace": "backspace", "delete": "delete",
    "up": "up", "down": "down", "left": "left", "right": "right",
    "home": "home", "end": "end", "page_up": "page_up", "page_down": "page_down",
    **{f"f{i}": f"f{i}" for i in range(1, 13)},
}


def parse_shortcut(text: str) -> tuple[list[str], int]:
    """'ctrl+alt+space' -> (['ctrl', 'alt', 'space'], 1)
    'double_tap:alt' -> (['alt'], 2)   (press the combination twice)
    Single letters/digits are allowed too: 'cmd+shift+k'.
    Raises ValueError with a friendly message for unknown keys."""
    text = text.strip().lower()
    if not text:
        return [], 0
    times = 1
    if text.startswith("double_tap:"):
        times, text = 2, text[len("double_tap:"):]
    keys = []
    for part in text.replace(" ", "").split("+"):
        if part in _KEY_ALIASES:
            keys.append(_KEY_ALIASES[part])
        elif len(part) == 1:
            keys.append(part)
        else:
            raise ValueError(f'Unknown key "{part}" in shortcut "{text}".')
    return keys, times


class DesktopOutput:
    """Real mouse/keyboard control. (Tests use a fake with the same methods.)"""

    def __init__(self):
        pyautogui = import_pyautogui()
        from pynput import keyboard, mouse

        pyautogui.FAILSAFE = True   # <-- the safety switch. Please leave it on.
        self._pyautogui = pyautogui
        self._mouse = mouse.Controller()
        self._keyboard = keyboard.Controller()
        self._Button = mouse.Button
        self._Key = keyboard.Key
        self._failsafe_points = set(map(tuple, pyautogui.FAILSAFE_POINTS))
        self._button_down = False

    # ---- safety -------------------------------------------------------
    def check_failsafe(self) -> None:
        """Raises pyautogui.FailSafeException if the mouse is in a screen
        corner. Called once per camera frame."""
        self._pyautogui.failSafeCheck()

    # ---- mouse --------------------------------------------------------
    def move_to(self, x: int, y: int) -> None:
        if (x, y) in self._failsafe_points:  # never trigger the failsafe ourselves
            x += 1 if x == 0 else -1
            y += 1 if y == 0 else -1
        self._mouse.position = (x, y)

    def click(self) -> None:
        self._mouse.click(self._Button.left, 1)

    def press(self) -> None:
        self._mouse.press(self._Button.left)
        self._button_down = True

    def release(self) -> None:
        self._mouse.release(self._Button.left)
        self._button_down = False

    def scroll(self, dx: int, dy: int) -> None:
        """dy > 0 scrolls up, dx > 0 scrolls right (one wheel 'notch' each)."""
        self._mouse.scroll(dx, dy)

    # ---- keyboard -----------------------------------------------------
    def send_shortcut(self, text: str) -> None:
        keys, times = parse_shortcut(text)
        resolved = [getattr(self._Key, k) if len(k) > 1 else k for k in keys]
        for n in range(times):
            for k in resolved:
                self._keyboard.press(k)
                time.sleep(0.02)
            for k in reversed(resolved):
                self._keyboard.release(k)
                time.sleep(0.02)
            if n + 1 < times:
                time.sleep(0.08)   # gap between the two taps of a double-tap

    def cleanup(self) -> None:
        """Make sure the mouse button isn't left pressed when we exit."""
        if self._button_down:
            try:
                self.release()
            except Exception:  # noqa: BLE001
                pass
        # Linux only: close pynput's connection to the screen now, while
        # Python is still fully running. Otherwise it closes itself during
        # shutdown and prints a scary-looking (but harmless) error.
        for ctrl in (self._mouse, self._keyboard):
            display = getattr(ctrl, "_display", None)
            if display is not None and hasattr(display, "close"):
                try:
                    display.close()
                except Exception:  # noqa: BLE001
                    pass
                ctrl._display = _ClosedDisplay()


class _ClosedDisplay:
    """Placeholder so pynput's own clean-up has nothing left to do."""
    def close(self) -> None:
        pass
