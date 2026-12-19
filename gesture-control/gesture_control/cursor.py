"""
Cursor maths: turns a fingertip position in the camera image into a
smooth screen position.

1. Active zone: only the middle part of the camera view (the yellow box on
   the preview) is used. Its edges map to your screen's edges, so small
   hand movements cover the whole screen.
2. Smoothing: the cursor glides towards where your finger points instead
   of jumping there. Small, slow movements are smoothed a lot (steady for
   aiming); big movements are smoothed less (so the cursor keeps up).
3. Dead zone: changes of only a pixel or two are ignored (no shaking).
"""

from __future__ import annotations

import math
from dataclasses import dataclass


@dataclass
class ScreenBounds:
    """The rectangle the cursor may move in, in mouse coordinates.
    With several monitors this can start at negative numbers."""
    left: int
    top: int
    width: int
    height: int

    @property
    def right(self) -> int:
        return self.left + self.width - 1

    @property
    def bottom(self) -> int:
        return self.top + self.height - 1


class CursorMapper:
    def __init__(self, bounds: ScreenBounds, zone_center: tuple[float, float],
                 zone_size: tuple[float, float], smoothing: float, deadzone_px: float):
        self.bounds = bounds
        self.smoothing = smoothing
        self.deadzone_px = deadzone_px
        cx, cy = zone_center
        zw, zh = zone_size
        # Keep the zone inside the camera image.
        x0 = min(max(cx - zw / 2, 0.0), 1.0 - zw)
        y0 = min(max(cy - zh / 2, 0.0), 1.0 - zh)
        self.zone = (x0, y0, x0 + zw, y0 + zh)   # (left, top, right, bottom), 0-1 units
        self._smoothed: tuple[float, float] | None = None
        self._output: tuple[int, int] | None = None

    def map_to_screen(self, point: tuple[float, float]) -> tuple[float, float]:
        """Active-zone position (0-1 camera units) -> screen position, no smoothing."""
        x0, y0, x1, y1 = self.zone
        fx = (point[0] - x0) / (x1 - x0)
        fy = (point[1] - y0) / (y1 - y0)
        fx = min(max(fx, 0.0), 1.0)   # outside the zone = stick to the screen edge
        fy = min(max(fy, 0.0), 1.0)
        b = self.bounds
        return b.left + fx * (b.width - 1), b.top + fy * (b.height - 1)

    def update(self, point: tuple[float, float]) -> tuple[int, int]:
        """Feed the latest fingertip position; get the smoothed screen position."""
        target = self.map_to_screen(point)
        if self._smoothed is None:
            self._smoothed = target
        else:
            sx, sy = self._smoothed
            distance = math.hypot(target[0] - sx, target[1] - sy)
            base = 1.0 - self.smoothing  # how far to move towards the target each frame
            # Big jumps (more than ~1/6 of the screen) get less smoothing.
            diag = math.hypot(self.bounds.width, self.bounds.height)
            boost = min(1.0, distance / (diag / 6.0))
            alpha = base + (1.0 - base) * boost * 0.5
            self._smoothed = (sx + alpha * (target[0] - sx), sy + alpha * (target[1] - sy))

        new = (int(round(self._smoothed[0])), int(round(self._smoothed[1])))
        if self._output is not None and math.dist(new, self._output) < self.deadzone_px:
            return self._output
        b = self.bounds
        self._output = (min(max(new[0], b.left), b.right), min(max(new[1], b.top), b.bottom))
        return self._output

    def scale_to_screen(self, dx: float, dy: float) -> tuple[float, float]:
        """How many screen pixels a camera-units movement corresponds to."""
        x0, y0, x1, y1 = self.zone
        return dx / (x1 - x0) * self.bounds.width, dy / (y1 - y0) * self.bounds.height

    def reset(self) -> None:
        """Forget the smoothing history (e.g. after the hand was lost)."""
        self._smoothed = None
        self._output = None
