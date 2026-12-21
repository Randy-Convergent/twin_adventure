/**
 * The family bike ride, in plain TypeScript (no Phaser): tested in tests/unit/family-ride.test.ts.
 *
 * Ride a bike up to Mom or Dad and press Action: they grab their bikes too, and Dad leads the
 * family along the streets to the nearest roundabout, once around it, and back home (on a map with
 * no roundabout: out along the street and back). Mom rides behind Dad, and the twins follow. The
 * parents wait whenever the twins fall behind, so nobody gets lost.
 */
import { corners, findPath, reachable, type Grid } from './grid';

/** How fast the parents ride (px a second): a little slower than the twins, so they can keep up. */
export const PARENT_RIDE_SPEED = 340;
/** Dad stops and waits while no twin is this close to him (px). */
export const RIDE_WAIT = 300;
/** The parents' bikes, after the twins' two: Dad's blue, Mom's purple. */
export const PARENT_BIKE_COLORS = [0x3f7fbf, 0x8e5cc8] as const;
/** The longest ride out (road tiles) to look for a roundabout. */
export const MAX_RIDE_OUT = 220;

export interface Pt {
  x: number;
  y: number;
}

/** A traffic island: its middle (tile coordinates) and the road tiles around it, in order around the circle. */
export interface Roundabout {
  center: Pt;
  ring: Pt[];
}

/**
 * Roundabouts on the map: small, roundish patches of non-road tiles (an island of at most `maxSize`
 * tiles, no more than half again as long as it is wide) with road all the way around them. `road`
 * says a tile is street.
 */
export function findRoundabouts(width: number, height: number, road: (x: number, y: number) => boolean, maxSize = 80): Roundabout[] {
  const seen = new Uint8Array(width * height);
  const out: Roundabout[] = [];
  const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
  for (let y0 = 0; y0 < height; y0++) {
    for (let x0 = 0; x0 < width; x0++) {
      if (seen[y0 * width + x0] || road(x0, y0)) continue;
      // flood the patch of non-road tiles; it is an island if it is small and never reaches the edge
      const patch: Pt[] = [];
      const queue: Pt[] = [{ x: x0, y: y0 }];
      seen[y0 * width + x0] = 1;
      let island = true;
      while (queue.length) {
        const p = queue.pop()!;
        patch.push(p);
        if (patch.length > maxSize) island = false;
        for (const [dx, dy] of steps) {
          const x = p.x + dx;
          const y = p.y + dy;
          if (x < 0 || y < 0 || x >= width || y >= height) {
            island = false;
            continue;
          }
          if (seen[y * width + x] || road(x, y)) continue;
          seen[y * width + x] = 1;
          queue.push({ x, y });
        }
      }
      if (!island) continue;
      const xs = patch.map((p) => p.x);
      const ys = patch.map((p) => p.y);
      const across = Math.max(...xs) - Math.min(...xs) + 1;
      const down = Math.max(...ys) - Math.min(...ys) + 1;
      if (Math.max(across, down) > 1.5 * Math.min(across, down)) continue; // a long block, not a circle
      const center = {
        x: patch.reduce((s, p) => s + p.x, 0) / patch.length,
        y: patch.reduce((s, p) => s + p.y, 0) / patch.length,
      };
      // the road tiles touching the island (diagonals too), sorted by their angle around the middle
      const ring = new Map<string, Pt>();
      for (const p of patch) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const x = p.x + dx;
            const y = p.y + dy;
            if (road(x, y)) ring.set(`${x},${y}`, { x, y });
          }
        }
      }
      const angle = (p: Pt) => Math.atan2(p.y - center.y, p.x - center.x);
      out.push({ center, ring: [...ring.values()].sort((a, b) => angle(a) - angle(b)) });
    }
  }
  return out;
}

/**
 * The ride, as tiles to ride through in order: from `start` (a road tile) along the streets to the
 * nearest roundabout, once around it, and back to `start`. With no roundabout in reach, out to the
 * road tile farthest away (within half of `maxOut`) and back. Empty if `start` isn't on the road.
 */
export function rideRoute(road: Grid, roundabouts: readonly Roundabout[], start: Pt, maxOut = MAX_RIDE_OUT): Pt[] {
  const dist = reachable(road, start);
  if (!dist.size) return [];
  const key = (p: Pt) => p.y * road.width + p.x;
  // the nearest roundabout by riding distance, entered at its nearest ring tile
  let best: { r: Roundabout; entry: number; d: number } | undefined;
  for (const r of roundabouts) {
    r.ring.forEach((p, i) => {
      const d = dist.get(key(p));
      if (d !== undefined && d <= maxOut && (!best || d < best.d)) best = { r, entry: i, d };
    });
  }
  if (best) {
    const { r, entry } = best;
    const there = findPath(road, start, r.ring[entry]!);
    // once around: every ring tile in order from the entry, then the entry again
    // (every other tile, so the ride curves smoothly instead of zigzagging from tile to tile)
    const order = [...r.ring.slice(entry + 1), ...r.ring.slice(0, entry)];
    const around = [...order.filter((_, i) => i % 2 === 1), r.ring[entry]!];
    const back = there.slice().reverse();
    return [...corners(there), ...around, ...corners(back).slice(1)];
  }
  // no roundabout: out and back, to the farthest road tile within half the distance
  let far: Pt | undefined;
  let farD = -1;
  for (const [k, d] of dist) {
    if (d <= maxOut / 2 && d > farD) {
      farD = d;
      far = { x: k % road.width, y: Math.floor(k / road.width) };
    }
  }
  if (!far || farD === 0) return [];
  const there = findPath(road, start, far);
  return [...corners(there), ...corners(there.slice().reverse()).slice(1)];
}

/**
 * Dad riding the route: moves along the points (world pixels) at `speed`, but only while a twin is
 * within `wait` px of him. `done` once he has reached the last point.
 */
export class RideLeader {
  private step = 0;
  pos: Pt;

  constructor(
    readonly route: readonly Pt[],
    start: Pt,
    readonly speed = PARENT_RIDE_SPEED,
    readonly wait = RIDE_WAIT,
  ) {
    this.pos = { ...start };
  }

  get done(): boolean {
    return this.step >= this.route.length;
  }

  /** Index of the next point (the e2e test reads it). */
  get next(): number {
    return this.step;
  }

  /** Moves on by `dtMs`. Returns how far he moved this time (0, 0 while waiting or done). */
  update(dtMs: number, twins: readonly Pt[]): Pt {
    if (this.done) return { x: 0, y: 0 };
    const close = twins.some((t) => Math.hypot(t.x - this.pos.x, t.y - this.pos.y) <= this.wait);
    if (!close) return { x: 0, y: 0 };
    let budget = (this.speed * dtMs) / 1000;
    const start = { ...this.pos };
    while (budget > 0 && !this.done) {
      const to = this.route[this.step]!;
      const dx = to.x - this.pos.x;
      const dy = to.y - this.pos.y;
      const len = Math.hypot(dx, dy);
      if (len <= budget) {
        this.pos = { ...to };
        budget -= len;
        this.step++;
      } else {
        this.pos = { x: this.pos.x + (dx / len) * budget, y: this.pos.y + (dy / len) * budget };
        budget = 0;
      }
    }
    return { x: this.pos.x - start.x, y: this.pos.y - start.y };
  }
}

/**
 * Whether Action on a bike next to Mom or Dad asks them for a ride: not while a ride is on, and
 * only once per time on the bike (after a ride, the next Action by them hops off as usual).
 */
export function canInvite(riding: boolean, rideOn: boolean, askedThisTime: boolean): boolean {
  return riding && !rideOn && !askedThisTime;
}

/**
 * Conversations in which Mom or Dad speak at home (the story's own scenes). If one starts while the
 * parents are out on the ride, the ride ends first so they are home to say their lines.
 * tests/unit/family-ride.test.ts checks this list against the dialogue files.
 */
export const PARENT_SCENES: ReadonlySet<string> = new Set(['intro', 'parent', 'parent2', 'home_end']);

/** The ride is over once no twin is on a bike any more: the parents head home instead of waiting out on the street. */
export function rideAbandoned(riding: readonly boolean[]): boolean {
  return !riding.some(Boolean);
}
