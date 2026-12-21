/**
 * Map teleport rules, in plain TypeScript so they can be tested without Phaser.
 *
 * On the map popout, one tap picks a spot (it gets a ring) and a quick second tap on the same spot
 * goes there. Needing a double tap means a stray touch never moves the twins by accident.
 * Tested in tests/unit/teleport.test.ts.
 */

/** Two taps count as a double tap when they are this close in time (ms) ... */
export const DOUBLE_TAP_MS = 450;
/** ... and this close on screen (HUD points, so the same on every screen size). */
export const DOUBLE_TAP_POINTS = 28;

export type TapResult = 'pick' | 'go';

/** Tells a single tap (pick a spot) from a double tap (go there). */
export class DoubleTap {
  private last?: { x: number; y: number; t: number };

  tap(x: number, y: number, t: number): TapResult {
    const l = this.last;
    if (l && t - l.t <= DOUBLE_TAP_MS && Math.hypot(x - l.x, y - l.y) <= DOUBLE_TAP_POINTS) {
      this.last = undefined; // a third tap starts over
      return 'go';
    }
    this.last = { x, y, t };
    return 'pick';
  }

  reset(): void {
    this.last = undefined;
  }
}

/** A point in the map popout (screen points) as a fraction of the map, 0..1 on each side; undefined if outside. */
export function popoutFraction(
  px: number,
  py: number,
  view: { x: number; y: number; width: number; height: number },
): { fx: number; fy: number } | undefined {
  const fx = (px - view.x) / view.width;
  const fy = (py - view.y) / view.height;
  if (fx < 0 || fy < 0 || fx > 1 || fy > 1) return undefined;
  return { fx, fy };
}

/**
 * The walkable tile nearest to (tx, ty), searching outward ring by ring up to maxRadius tiles.
 * `blocked` says whether a tile is a wall, water, a house and so on (out-of-map tiles count as blocked).
 */
export function nearestOpenTile(
  tx: number,
  ty: number,
  blocked: (x: number, y: number) => boolean,
  maxRadius = 12,
): { x: number; y: number } | undefined {
  for (let r = 0; r <= maxRadius; r++) {
    let best: { x: number; y: number; d: number } | undefined;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; // only this ring
        const x = tx + dx;
        const y = ty + dy;
        if (blocked(x, y)) continue;
        const d = dx * dx + dy * dy;
        if (!best || d < best.d) best = { x, y, d };
      }
    }
    if (best) return { x: best.x, y: best.y };
  }
  return undefined;
}
