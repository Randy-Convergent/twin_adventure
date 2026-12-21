/**
 * A hop for the twins. The game is seen from above, so the jump is drawn by lifting the sprite
 * while a shadow stays on the ground. While in the air the twins can pass over low things
 * (fences, hedges, bushes); houses, trees, cars and water still block. Plain TypeScript with no
 * Phaser in it, so it is tested in tests/unit/jump.test.ts.
 */
export const JUMP_MS = 420;
/** Peak height in pixels (the twins are about 96 px tall). */
export const JUMP_HEIGHT = 30;

/** Tiles a jump clears. Tall things (houses, trees, cars, water) and the electric field fence don't. */
export const LOW_TILES: ReadonlySet<string> = new Set(['fence', 'tall_fence', 'hedge', 'bush']);
/** If a jump would come down on top of a fence, it glides on at this height... */
export const HOLD_MS = 60;
/** ...for at most this long (about two tiles at walking speed) before landing anyway. */
export const MAX_CARRY_MS = 500;

export class Jump {
  private t = -1;
  private carried = 0;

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
    return true;
  }

  /** Lands at once (used when the twins swap or a conversation starts). */
  land(): void {
    this.t = -1;
    this.carried = 0;
  }

  /** True while the jump is gliding on to get clear of something low it would land on. */
  get carrying(): boolean {
    return this.airborne && this.carried > 0;
  }

  /**
   * Moves time on and returns the height above the ground: a smooth arc, 0 on the ground.
   * overLow says the twin is above a low obstacle right now; then the jump doesn't come down
   * on it but stays just off the ground (for at most MAX_CARRY_MS) so the twin can glide clear.
   */
  update(dtMs: number, overLow = false): number {
    if (!this.airborne) return 0;
    this.t += dtMs;
    if (this.t >= this.durationMs) {
      if (overLow && this.carried < MAX_CARRY_MS) {
        this.carried += dtMs;
        this.t = this.durationMs - HOLD_MS;
      } else {
        this.land();
        return 0;
      }
    }
    const k = this.t / this.durationMs;
    return 4 * this.peak * k * (1 - k);
  }
}
