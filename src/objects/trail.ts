/**
 * Breadcrumb trail of the leader's positions. Followers (the other twin, then Lilly) stand on
 * older points of the trail, so they walk the same path around corners and never get stuck.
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

  /** Add the leader's position if it moved at least `minStep` px since the last point. */
  push(p: Pt, minStep = 2): boolean {
    const last = this.pts[this.pts.length - 1];
    if (last && Math.hypot(p.x - last.x, p.y - last.y) < minStep) return false;
    this.pts.push({ x: p.x, y: p.y });
    if (this.pts.length > this.max) this.pts.shift();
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
