/**
 * The trampoline in the next-door neighbor's backyard. Plain TypeScript with no Phaser in it, so
 * it is tested in tests/unit/trampoline.test.ts.
 *
 * Standing on the mat, a twin bounces by itself in little hops. Jump (Space, J, controller B or
 * the touch button) makes a big bounce. Pressing Jump again just before landing goes higher each
 * time, up to MAX_LEVEL; a bounce with no press in time comes down one step. Like a jump, only the
 * picture goes up: the feet (the physics body) stay on the ground, so a bounce never lets anyone
 * through a fence.
 */

/** Peak height of each bounce level in pixels (the twins are 96 px tall). Level 0 is the little hop. */
export const BOUNCE_HEIGHTS = [12, 48, 80, 112, 144] as const;
export const MAX_LEVEL = BOUNCE_HEIGHTS.length - 1;
/** A press this close before landing (ms) counts as in time for a higher bounce. */
export const TIMING_WINDOW_MS = 240;

/** Time in the air for a bounce this high: higher bounces hang longer (about 420 ms for a 30 px jump). */
export function bounceMs(peak: number): number {
  return Math.round(77 * Math.sqrt(peak));
}

/** The springy part of the trampoline: an ellipse in world pixels. */
export interface Mat {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

/** The mat for a trampoline whose middle is the middle of marker tile (tx, ty). */
export function matAt(tx: number, ty: number, tile: number): Mat {
  return { x: tx * tile + tile / 2, y: ty * tile + tile / 2, rx: tile * 1.3, ry: tile * 0.75 };
}

/** Whether the point (a twin's feet) is on the mat. */
export function onMat(m: Mat, x: number, y: number): boolean {
  const dx = (x - m.x) / m.rx;
  const dy = (y - m.y) / m.ry;
  return dx * dx + dy * dy <= 1;
}

export class Bounce {
  private t = -1;
  private dur = 0;
  private peak = 0;
  private queued = false;
  /** The current bounce's level (0 is a little hop). */
  level = 0;

  get airborne(): boolean {
    return this.t >= 0;
  }

  /**
   * Jump was pressed. Standing on the mat (or in a little hop) it asks for a big bounce; near the
   * end of a big bounce it asks for a higher one at the next landing. Returns the level of a
   * bounce that starts right now (for its sound), or null.
   */
  press(isOnMat: boolean): number | null {
    if (!this.airborne) return isOnMat ? this.takeOff(1) : null;
    // a little hop takes any press; a big bounce wants it just before landing
    if (this.level === 0 || this.dur - this.t <= TIMING_WINDOW_MS) this.queued = true;
    return null;
  }

  /** Lands at once (a conversation or a minigame starts, or the twins swap or teleport). */
  land(): void {
    this.t = -1;
    this.level = 0;
    this.queued = false;
  }

  /**
   * Moves time on. isOnMat says the twin's feet are on the mat now. Returns the height above the
   * ground (0 on the ground) and the level of a bounce that took off this frame, if any.
   */
  update(dtMs: number, isOnMat: boolean): { height: number; takeOff: number | null } {
    if (!this.airborne) {
      return isOnMat ? { height: 0, takeOff: this.takeOff(0) } : { height: 0, takeOff: null };
    }
    this.t += dtMs;
    if (this.t < this.dur) return { height: this.height(), takeOff: null };
    if (!isOnMat) {
      this.land(); // came down off the trampoline: back to walking
      return { height: 0, takeOff: null };
    }
    const next = this.queued ? Math.min(this.level + 1, MAX_LEVEL) : Math.max(this.level - 1, 0);
    return { height: 0, takeOff: this.takeOff(next) };
  }

  private takeOff(level: number): number {
    this.level = level;
    this.peak = BOUNCE_HEIGHTS[level]!;
    this.dur = bounceMs(this.peak);
    this.t = 0;
    this.queued = false;
    return level;
  }

  private height(): number {
    const k = this.t / this.dur;
    return 4 * this.peak * k * (1 - k);
  }
}
