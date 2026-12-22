/**
 * Near misses in the lost-pet stories: the twins spot the lost pet, it does something silly, and it
 * dashes off before they can catch it. Plain TypeScript with no Phaser in it
 * (tests/unit/near-miss.test.ts); where each one happens is data in scenarios.ts, and what everyone
 * says is a knot named `seen_...` in each find_<pet>.ink.
 *
 * On the way to a clue, the pet is sitting on the clue and leaves it behind, then runs off toward
 * the friend to ask next. While another pet leads the way at the end, the lost pet turns up along
 * the walk and runs on ahead, the last time to its hiding place.
 */
import { TILE } from '../config';

export interface Point {
  x: number;
  y: number;
}

/** How close (px) a twin gets before the pet does its trick: near enough that both are on screen. */
export const SEEN_REACH = TILE * 4.5;
/** A dashing pet's speed (px per second): well ahead of a twin on foot or on a bike. */
export const DASH_SPEED = 620;
/** The clue shows this long (ms) after the pet runs off, so the twins get to watch it go. */
export const CLUE_DELAY = 900;
/** This close (px) to the hiding place, a near miss the twins walked around (or teleported past) is over. Small, since a walk can wind past the hiding place first. */
const HIDE_NEAR = TILE * 5;

/** Have the twins gone past a near miss, to the hiding place? Then the pet must be there, not back at the near miss. */
export function wentPast(twin: Point, seenAt: Point, hide: Point): boolean {
  const toHide = Math.hypot(twin.x - hide.x, twin.y - hide.y);
  return toHide < HIDE_NEAR && toHide < Math.hypot(twin.x - seenAt.x, twin.y - seenAt.y);
}

/** The tile part of the way (0 to 1) along a walk. */
export function alongPath<T>(path: readonly T[], along: number): T | undefined {
  return path[Math.round((path.length - 1) * along)];
}

/** Running along a list of points at a steady speed. */
export class Dash {
  private next = 0;

  constructor(private readonly points: readonly Point[], private readonly speed = DASH_SPEED) {}

  get done(): boolean {
    return this.next >= this.points.length;
  }

  /** One frame: where the runner is now, starting from `at`, and which way it moved. */
  update(at: Point, dtMs: number): { x: number; y: number; dx: number; dy: number } {
    let left = (this.speed * dtMs) / 1000;
    let { x, y } = at;
    while (!this.done && left > 0) {
      const p = this.points[this.next]!;
      const len = Math.hypot(p.x - x, p.y - y);
      if (len <= left) {
        ({ x, y } = p);
        this.next += 1;
        left -= len;
      } else {
        x += ((p.x - x) / len) * left;
        y += ((p.y - y) / len) * left;
        left = 0;
      }
    }
    return { x, y, dx: x - at.x, dy: y - at.y };
  }
}
