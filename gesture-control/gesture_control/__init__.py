"""Gesture Control: move, click, scroll and talk to Claude with hand gestures.

Files in this folder:
    app.py             - main program: camera loop + preview window
    controller.py      - the "brain": gestures -> actions, modes, safety rules
    gestures.py        - recognises gestures from hand points (pure maths)
    hand_tracker.py    - MediaPipe hand tracking
    cursor.py          - active zone mapping + cursor smoothing
    monitors.py        - finds your monitor(s)
    actions.py         - moves the mouse / presses keys (with PyAutoGUI failsafe)
    claude_launcher.py - what a wave does (open Claude + voice)
    preview.py         - draws the preview window
    settings.py        - reads settings.json
"""
