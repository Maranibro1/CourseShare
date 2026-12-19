/*
 * Cursor maths: fingertip position in the camera image -> smooth position
 * on the web page.
 *  1. Active zone: only the middle part of the camera view (the yellow box on
 *     the preview) is used; its edges map to the page's edges.
 *  2. Smoothing: the cursor glides towards your finger. Small movements are
 *     smoothed a lot (steady aiming), big ones less (keeps up).
 *  3. Dead zone: changes of a pixel or two are ignored (no shaking).
 */

export class CursorMapper {
  /**
   * @param {{width:number,height:number}} viewport  page size in CSS pixels
   * @param {[number,number]} zoneCenter  0-1 camera units
   * @param {[number,number]} zoneSize    0-1 camera units
   */
  constructor(viewport, zoneCenter, zoneSize, smoothing, deadzonePx) {
    this.viewport = { ...viewport };
    this.smoothing = smoothing;
    this.deadzonePx = deadzonePx;
    const [cx, cy] = zoneCenter;
    const [zw, zh] = zoneSize;
    const x0 = Math.min(Math.max(cx - zw / 2, 0), 1 - zw);
    const y0 = Math.min(Math.max(cy - zh / 2, 0), 1 - zh);
    this.zone = [x0, y0, x0 + zw, y0 + zh]; // left, top, right, bottom
    this.reset();
  }

  setViewport(viewport) {
    this.viewport = { ...viewport };
  }

  /** Active-zone position -> page position (no smoothing). */
  mapToPage([px, py]) {
    const [x0, y0, x1, y1] = this.zone;
    const fx = Math.min(Math.max((px - x0) / (x1 - x0), 0), 1);
    const fy = Math.min(Math.max((py - y0) / (y1 - y0), 0), 1);
    return [fx * (this.viewport.width - 1), fy * (this.viewport.height - 1)];
  }

  /** Feed the latest fingertip position; get the smoothed page position. */
  update(point) {
    const target = this.mapToPage(point);
    if (!this.smoothed) {
      this.smoothed = target;
    } else {
      const [sx, sy] = this.smoothed;
      const distance = Math.hypot(target[0] - sx, target[1] - sy);
      const base = 1 - this.smoothing;
      const diag = Math.hypot(this.viewport.width, this.viewport.height);
      const boost = Math.min(1, distance / (diag / 6));
      const alpha = base + (1 - base) * boost * 0.5;
      this.smoothed = [sx + alpha * (target[0] - sx), sy + alpha * (target[1] - sy)];
    }
    // Keep 1px away from the page corners: the real-mouse "emergency stop"
    // watches those, and the gesture cursor must never trigger it itself.
    const w = this.viewport.width, h = this.viewport.height;
    const next = [
      Math.min(Math.max(Math.round(this.smoothed[0]), 1), w - 2),
      Math.min(Math.max(Math.round(this.smoothed[1]), 1), h - 2),
    ];
    if (this.output && Math.hypot(next[0] - this.output[0], next[1] - this.output[1]) < this.deadzonePx) {
      return this.output;
    }
    this.output = next;
    return next;
  }

  reset() {
    this.smoothed = null;
    this.output = null;
  }
}
