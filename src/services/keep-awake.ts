/**
 * Keeps the screen on while the game is played with controllers: a tablet only counts touches, so it
 * would dim and lock in the middle of a game. Uses the browser's Screen Wake Lock. Safari gives it
 * only after the screen has been touched once, and every browser takes it back when the game is
 * hidden, so it is asked for again while a controller is in use. (tests/unit/keep-awake.test.ts)
 */
interface Lock {
  released: boolean;
  release(): Promise<void>;
}
export interface WakeLockSource {
  request(type: 'screen'): Promise<Lock>;
}

/** With no controller used for this long, the screen may go off again. */
export const IDLE_MS = 5 * 60_000;
const RETRY_MS = 5_000;

export class KeepAwake {
  private lock?: Lock;
  private asking = false;
  private usedAt = -Infinity;
  private askedAt = -Infinity;

  constructor(private readonly source: WakeLockSource | undefined) {}

  /** Every frame: is a controller in use, and the time now (ms). */
  tick(inUse: boolean, now: number): void {
    if (inUse) this.usedAt = now;
    if (now - this.usedAt > IDLE_MS) {
      void this.lock?.release().catch(() => undefined);
      this.lock = undefined;
    } else if (inUse && now - this.askedAt > RETRY_MS) this.ask(now);
  }

  /** The screen was touched: the moment Safari allows it. Only if controllers are being used too. */
  touched(now: number, connected: boolean): void {
    if (!connected) return;
    this.usedAt = now;
    this.ask(now);
  }

  private ask(now: number): void {
    if (!this.source || this.asking || (this.lock && !this.lock.released)) return;
    this.asking = true;
    this.askedAt = now;
    this.source.request('screen').then((l) => (this.lock = l), () => undefined).finally(() => (this.asking = false));
  }
}
