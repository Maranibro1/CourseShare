"""
What happens when you wave: bring up Claude so you can talk to it.

The behaviour is chosen in settings.json -> "talk_to_claude":
  "claude_desktop": open the Claude desktop app with its shortcut, then
                    press the voice-dictation shortcut.
  "browser":        open claude.ai in your web browser.
  "nothing":        just pause the cursor.

The key presses run in the background so the camera preview never freezes.
"""

from __future__ import annotations

import os
import platform
import shutil
import subprocess
import threading
import time
import webbrowser
from pathlib import Path

SYSTEM = platform.system()
OS_KEY = {"Darwin": "mac", "Windows": "windows"}.get(SYSTEM, "linux")


class ClaudeLauncher:
    def __init__(self, talk_settings: dict, output, log=print):
        self.cfg = talk_settings
        self.out = output          # needs a send_shortcut(text) method
        self.log = log
        self.os_cfg = talk_settings[OS_KEY]
        self._thread: threading.Thread | None = None
        self._voice_started = False

    # Public ------------------------------------------------------------
    def start_talking(self) -> None:
        self._run_in_background(self._start)

    def stop_talking(self) -> None:
        self._run_in_background(self._stop)

    # Internals ---------------------------------------------------------
    def _run_in_background(self, fn) -> None:
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=5)
        self._thread = threading.Thread(target=self._safe(fn), daemon=True)
        self._thread.start()

    def _safe(self, fn):
        def wrapper():
            try:
                fn()
            except Exception as e:  # noqa: BLE001 - never crash the app over this
                self.log(f"Couldn't open Claude: {e}")
        return wrapper

    def _start(self) -> None:
        action = self.cfg["action"]
        if action == "nothing":
            return
        if action == "browser":
            self._open_browser()
            return
        # action == "claude_desktop"
        open_keys = self.os_cfg["open_keys"].strip()
        voice_keys = self.os_cfg["voice_keys"].strip()
        if not open_keys and not voice_keys:
            self.log("No Claude desktop shortcuts set for this computer - opening claude.ai instead.")
            self._open_browser()
            return
        status = self._ensure_desktop_app_running()
        if status == "missing":
            self.log("Claude desktop app not found - opening claude.ai in your browser instead.")
            self._open_browser()
            return
        if status == "just_started":
            time.sleep(4.0)  # give the app time to start before pressing keys
        if open_keys:
            self.log(f"Opening Claude ({open_keys})")
            self.out.send_shortcut(open_keys)
        if voice_keys:
            time.sleep(self.os_cfg["voice_delay"])
            self.log(f"Starting voice dictation ({voice_keys})")
            self.out.send_shortcut(voice_keys)
            self._voice_started = True

    def _stop(self) -> None:
        if (self.cfg["action"] == "claude_desktop" and self._voice_started
                and self.os_cfg["stop_voice_on_resume"] and self.os_cfg["voice_keys"].strip()):
            self.log("Stopping voice dictation")
            self.out.send_shortcut(self.os_cfg["voice_keys"])
        self._voice_started = False

    def _open_browser(self) -> None:
        self.log(f"Opening {self.cfg['browser_url']}")
        webbrowser.open(self.cfg["browser_url"])

    def _ensure_desktop_app_running(self) -> str:
        """Returns "running", "just_started", "missing" or "unknown"."""
        if SYSTEM == "Darwin":
            # Is it already running?
            if subprocess.run(["pgrep", "-xq", "Claude"]).returncode == 0:
                return "running"
            # -g starts it in the background without stealing focus.
            r = subprocess.run(["open", "-g", "-a", "Claude"], capture_output=True)
            return "just_started" if r.returncode == 0 else "missing"
        if SYSTEM == "Windows":
            try:
                out = subprocess.run(["tasklist", "/FI", "IMAGENAME eq claude.exe"],
                                     capture_output=True, text=True, timeout=5).stdout
                if "claude.exe" in out.lower():
                    return "running"
            except Exception:  # noqa: BLE001
                return "unknown"
            exe = Path(os.environ.get("LOCALAPPDATA", "")) / "AnthropicClaude" / "claude.exe"
            if exe.exists():
                subprocess.Popen([str(exe)])
                return "just_started"
            # Installed some other way (e.g. Microsoft Store): just try the shortcut.
            return "unknown"
        # Linux: unofficial builds may exist as a "claude-desktop" command.
        cmd = shutil.which("claude-desktop")
        if cmd:
            subprocess.Popen([cmd])
            return "just_started"
        return "unknown"
