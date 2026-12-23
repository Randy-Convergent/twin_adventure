/**
 * Breadcrumb trail of the leader's positions. Followers (the other twin, then Lilly) stand on
 * older points of the trail, so they walk the same path around corners and never get stuck.
 *
 * The points are laid a fixed distance apart, not one per frame: a slow device draws fewer frames,
 * so the leader moves further in each one, and counting frames would leave the followers far behind.
 */
export interface Pt {
  x: number;
  y: number;
}

export class Trail {
  private pts: Pt[] = [];

  constructor(private readonly max = 128) {}

  /** Restart the trail as a straight line ending at `head`, coming from `from`. */
  reset(head: Pt, from: Pt = head): void {
    this.pts = [];
    for (let i = this.max - 1; i >= 0; i--) {
      const t = i / (this.max - 1);
      this.pts.push({ x: head.x + (from.x - head.x) * Math.min(1, t * 4), y: head.y + (from.y - head.y) * Math.min(1, t * 4) });
    }
  }

  /**
   * The leader is at `p` now: lay points every `step` px along the way there from the last point.
   * Returns false when the leader hasn't gone that far yet (the next call carries on from there).
   */
  push(p: Pt, step = 2): boolean {
    const last = this.pts[this.pts.length - 1];
    if (!last) {
      this.pts.push({ x: p.x, y: p.y });
      return true;
    }
    const dist = Math.hypot(p.x - last.x, p.y - last.y);
    const n = Math.floor(dist / step + 1e-6); // a hair of slack, so rounding never loses a point
    if (n < 1) return false;
    // after a big leap only the newest `max` points matter
    for (let i = Math.max(1, n - this.max + 1); i <= n; i++) {
      const k = (i * step) / dist;
      this.pts.push({ x: last.x + (p.x - last.x) * k, y: last.y + (p.y - last.y) * k });
    }
    if (this.pts.length > this.max) this.pts.splice(0, this.pts.length - this.max);
    return true;
  }

  /** The point `back` samples behind the head (0 = head). */
  at(back: number): Pt {
    const i = Math.max(0, this.pts.length - 1 - back);
    return this.pts[i] ?? { x: 0, y: 0 };
  }

  get length(): number {
    return this.pts.length;
  }
}
