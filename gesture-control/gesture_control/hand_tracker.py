"""
Finds your hand in each camera frame using Google's MediaPipe.

MediaPipe needs a small model file (about 8 MB). If it's missing, it is
downloaded automatically the first time the app runs.
"""

from __future__ import annotations

import contextlib
import os
import sys
import urllib.request
from pathlib import Path

import mediapipe as mp
from mediapipe.tasks.python import BaseOptions
from mediapipe.tasks.python import vision

from .gestures import Hand

MODEL_URL = ("https://storage.googleapis.com/mediapipe-models/hand_landmarker/"
             "hand_landmarker/float16/latest/hand_landmarker.task")


def ensure_model(path: Path) -> Path:
    """Download the hand-tracking model if it isn't there yet."""
    if path.exists() and path.stat().st_size > 1_000_000:
        return path
    path.parent.mkdir(parents=True, exist_ok=True)
    print("Downloading the hand-tracking model (about 8 MB, one time only)...")
    tmp = path.with_suffix(".download")
    try:
        urllib.request.urlretrieve(MODEL_URL, tmp)
    except Exception as e:  # noqa: BLE001 - explain any network problem plainly
        tmp.unlink(missing_ok=True)
        raise RuntimeError(
            "Could not download the hand-tracking model. Check your internet "
            f"connection and try again.\n(Details: {e})"
        ) from e
    tmp.replace(path)
    return path


@contextlib.contextmanager
def quiet_native_logs():
    """Temporarily hide the technical "INFO: ..." lines MediaPipe's C++ code
    prints while starting and stopping. Real Python errors still appear,
    because they are raised after this block ends."""
    try:
        sys.stderr.flush()
        saved = os.dup(2)
        devnull = os.open(os.devnull, os.O_WRONLY)
        os.dup2(devnull, 2)
    except OSError:  # e.g. no real terminal - just don't hide anything
        yield
        return
    try:
        yield
    finally:
        sys.stderr.flush()
        os.dup2(saved, 2)
        os.close(saved)
        os.close(devnull)


class HandTracker:
    """Wraps MediaPipe's HandLandmarker.

    which_hand: "right", "left" or "any" (from your point of view).
    mirrored:   True if frames are flipped like a mirror before being given
                to the tracker (MediaPipe's left/right labels assume that).
    """

    def __init__(self, model_path: Path, which_hand: str = "right", mirrored: bool = True,
                 detection_confidence: float = 0.6, tracking_confidence: float = 0.5,
                 video_mode: bool = True):
        self.which_hand = which_hand
        self.mirrored = mirrored
        self.video_mode = video_mode
        options = vision.HandLandmarkerOptions(
            base_options=BaseOptions(model_asset_path=str(model_path)),
            running_mode=(vision.RunningMode.VIDEO if video_mode else vision.RunningMode.IMAGE),
            # Look for 2 hands so we can pick the right one even if both are visible.
            num_hands=2,
            min_hand_detection_confidence=detection_confidence,
            min_hand_presence_confidence=detection_confidence,
            min_tracking_confidence=tracking_confidence,
        )
        with quiet_native_logs():
            self._landmarker = vision.HandLandmarker.create_from_options(options)
        self._last_ts = -1
        self._first_frame = True

    def detect(self, rgb_frame, timestamp_ms: int = 0) -> Hand | None:
        """Find the chosen hand in one RGB image (a numpy array).
        Returns None if it isn't visible."""
        h, w = rgb_frame.shape[:2]
        image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb_frame)
        if self.video_mode:
            # MediaPipe requires timestamps that always increase.
            timestamp_ms = max(int(timestamp_ms), self._last_ts + 1)
            self._last_ts = timestamp_ms
            if self._first_frame:  # the first frame prints more set-up messages
                with quiet_native_logs():
                    result = self._landmarker.detect_for_video(image, timestamp_ms)
                self._first_frame = False
            else:
                result = self._landmarker.detect_for_video(image, timestamp_ms)
        else:
            result = self._landmarker.detect(image)

        best: Hand | None = None
        best_score = -1.0
        for landmarks, handed in zip(result.hand_landmarks, result.handedness):
            label = handed[0].category_name  # "Left" / "Right"
            score = handed[0].score
            if not self.mirrored:  # labels assume a mirrored image
                label = "Left" if label == "Right" else "Right"
            if self.which_hand != "any" and label.lower() != self.which_hand:
                continue
            if score > best_score:
                pts = [(lm.x, lm.y, lm.z) for lm in landmarks]
                best = Hand.from_normalized(pts, w, h, handedness=label)
                best_score = score
        return best

    def close(self) -> None:
        with quiet_native_logs():
            self._landmarker.close()
