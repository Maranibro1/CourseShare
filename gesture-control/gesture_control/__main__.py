"""Lets you start the app with:  python -m gesture_control"""
import gc
import sys

from .app import main

code = main()
gc.collect()  # tidy up camera/mouse objects now, avoiding noisy messages at exit
sys.exit(code)
