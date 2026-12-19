#!/bin/bash
# Double-click this file to start Gesture Control on a Mac.
# (If macOS says it can't be opened: right-click it > Open > Open.)
# The first run sets everything up automatically (takes a few minutes).
cd "$(dirname "$0")" || exit 1

if ! command -v python3 >/dev/null 2>&1; then
    echo "Python is not installed."
    echo "Install Python 3.12 from https://www.python.org/downloads/ and double-click this file again."
    read -r -p "Press Enter to close."
    exit 1
fi
python3 start.py "$@"
echo
read -r -p "Press Enter to close this window."
