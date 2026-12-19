#!/bin/bash
# Start Gesture Control on Linux:  ./run_linux.sh
# The first run sets everything up automatically (takes a few minutes).
cd "$(dirname "$0")" || exit 1
if ! command -v python3 >/dev/null 2>&1; then
    echo "Python is not installed. On Ubuntu/Debian: sudo apt install python3 python3-venv python3-tk"
    exit 1
fi
exec python3 start.py "$@"
