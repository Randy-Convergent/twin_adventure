/**
 * A hop for the twins. The game is seen from above, so the jump is drawn by lifting the sprite
 * while a shadow stays on the ground. While in the air the twins can pass over low things
 * (fences, hedges, bushes); houses, trees, cars and water still block. Plain TypeScript with no
 * Phaser in it, so it is tested in tests/unit/jump.test.ts.
 */
export const JUMP_MS = 420;
/** Peak height in pixels (the twins are about 96 px tall). */
export const JUMP_HEIGHT = 30;

/** Corner and T pieces of a fence: "<fence>_j<mask>" (see tools/art/tile_names.py FENCE_JOINTS). */
const joints = (fence: string): string[] => Array.from({ length: 16 }, (_, m) => m).filter((m) => m & 12).map((m) => `${fence}_j${m}`);

/** Tiles a jump clears: every kind of fence (the electric wire one around the field too), hedges and bushes. Tall things (houses, trees, cars, water) aren't here. */
export const LOW_TILES: ReadonlySet<string> = new Set([
  'fence', 'fence_v', ...joints('fence'), 'tall_fence', 'tall_fence_v', ...joints('tall_fence'),
  'wire_fence', 'wire_fence_v', ...joints('wire_fence'), 'hedge', 'bush',
]);
/** If a jump would come down on top of a fence, it glides on at this height... */
export const HOLD_MS = 60;
/** ...for at most this long (about two tiles at walking speed) before landing anyway. */
export const MAX_CARRY_MS = 500;

export class Jump {
  private t = -1;
  private carried = 0;
  private gliding = false;

  constructor(
    readonly durationMs = JUMP_MS,
    readonly peak = JUMP_HEIGHT,
  ) {}

  get airborne(): boolean {
    return this.t >= 0;
  }

  /** Starts a jump. Returns false (and does nothing) while already in the air. */
  start(): boolean {
    if (this.airborne) return false;
    this.t = 0;
    this.carried = 0;
    this.gliding = false;
    return true;
  }

  /** Lands at once (used when the twins swap or a conversation starts). */
  land(): void {
    this.t = -1;
    this.carried = 0;
    this.gliding = false;
  }

  /** True while the jump is gliding on to get clear of something low it would land on. */
  get carrying(): boolean {
    return this.airborne && this.gliding;
  }

  /**
   * Moves time on and returns the height above the ground: a smooth arc, 0 on the ground.
   * overLow says the twin is above a low obstacle right now; then the jump doesn't come down
   * on it but stays just off the ground so the twin can glide clear. Every gliding frame counts
   * toward MAX_CARRY_MS, so the glide lasts the same time at any frame rate.
   */
  update(dtMs: number, overLow = false): number {
    if (!this.airborne) return 0;
    if (this.gliding) {
      if (overLow && this.carried < MAX_CARRY_MS) {
        this.carried += dtMs;
        return this.height();
      }
      this.gliding = false; // clear of it (or out of time): finish the last bit of the arc
    }
    this.t += dtMs;
    if (this.t >= this.durationMs) {
      if (overLow && this.carried < MAX_CARRY_MS) {
        this.gliding = true;
        this.carried += dtMs;
        this.t = this.durationMs - HOLD_MS;
        return this.height();
      }
      this.land();
      return 0;
    }
    return this.height();
  }

  private height(): number {
    const k = this.t / this.durationMs;
    return 4 * this.peak * k * (1 - k);
  }
}
