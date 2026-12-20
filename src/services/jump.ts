/**
 * A hop for the twins. The game is seen from above, so a jump doesn't change where you stand:
 * the sprite rises and lands on the same spot while a shadow stays on the ground. Plain
 * TypeScript with no Phaser in it, so it is tested in tests/unit/jump.test.ts.
 */
export const JUMP_MS = 420;
/** Peak height in pixels (the twins are about 96 px tall). */
export const JUMP_HEIGHT = 30;

export class Jump {
  private t = -1;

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
    return true;
  }

  /** Lands at once (used when the twins swap or a conversation starts). */
  land(): void {
    this.t = -1;
  }

  /** Moves time on and returns the height above the ground: a smooth arc, 0 on the ground. */
  update(dtMs: number): number {
    if (!this.airborne) return 0;
    this.t += dtMs;
    if (this.t >= this.durationMs) {
      this.t = -1;
      return 0;
    }
    const k = this.t / this.durationMs;
    return 4 * this.peak * k * (1 - k);
  }
}
