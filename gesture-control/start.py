"""
One-step launcher: sets everything up (the first time) and starts the app.

    python3 start.py                  (Mac / Linux)
    py start.py                       (Windows)
    ... start.py --preview-only       practise mode: shows gestures, controls nothing

What it does:
  1. checks your Python version,
  2. creates a private "virtual environment" folder (.venv) so the app's
     libraries don't interfere with anything else on your computer,
  3. installs the libraries listed in requirements.txt (only when needed),
  4. starts Gesture Control.

It only uses Python's built-in tools, so it works before anything is installed.
"""

import hashlib
import os
import platform
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
VENV = HERE / ".venv"
REQUIREMENTS = HERE / "requirements.txt"
STAMP = VENV / ".installed-requirements"
SYSTEM = platform.system()


def venv_python() -> Path:
    if SYSTEM == "Windows":
        return VENV / "Scripts" / "python.exe"
    return VENV / "bin" / "python"


def say(msg: str) -> None:
    print(msg, flush=True)


def check_python() -> None:
    v = sys.version_info
    if v < (3, 9):
        say(f"Your Python is version {v.major}.{v.minor}, which is too old.")
        say("Please install Python 3.12 from https://www.python.org/downloads/ and try again.")
        sys.exit(1)
    if v >= (3, 14):
        say(f"Note: you have Python {v.major}.{v.minor}. If installation fails, install "
            "Python 3.12 from https://www.python.org/downloads/ - the hand-tracking library "
            "may not support the newest Python yet.")


def create_venv() -> None:
    if venv_python().exists():
        return
    say("First run: creating a private Python environment (.venv)...")
    result = subprocess.run([sys.executable, "-m", "venv", str(VENV)])
    if result.returncode != 0 or not venv_python().exists():
        say("\nCould not create the virtual environment.")
        if SYSTEM == "Linux":
            say("On Ubuntu/Debian, run this once and try again:\n"
                "    sudo apt install python3-venv python3-tk")
        sys.exit(1)


def requirements_hash() -> str:
    return hashlib.sha256(REQUIREMENTS.read_bytes()).hexdigest()


def install_requirements() -> None:
    wanted = requirements_hash()
    if STAMP.exists() and STAMP.read_text().strip() == wanted:
        return  # already installed
    say("Installing the libraries the app needs (one time, takes a few minutes)...")
    py = str(venv_python())
    subprocess.run([py, "-m", "pip", "install", "--upgrade", "pip", "--quiet"])
    result = subprocess.run([py, "-m", "pip", "install", "-r", str(REQUIREMENTS)])
    if result.returncode != 0:
        say("\nInstalling libraries failed (see the messages above).")
        say("Check your internet connection and try again. If it still fails, "
            "copy the error messages and ask Claude for help.")
        sys.exit(1)
    STAMP.write_text(wanted)
    say("Libraries installed.\n")


def main() -> int:
    os.chdir(HERE)
    check_python()
    create_venv()
    install_requirements()
    say("Starting Gesture Control...")
    return subprocess.run([str(venv_python()), "-m", "gesture_control", *sys.argv[1:]]).returncode


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(0)
