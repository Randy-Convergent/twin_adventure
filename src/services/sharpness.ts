import { GAME_HEIGHT, GAME_WIDTH } from '../config';

/** Finer than this isn't worth the graphics work (it is a 4K screen). */
export const MAX_SHARPNESS = 3;

/**
 * How many times finer than the usual canvas it must be to have one pixel for each pixel of the
 * screen. `width` and `height` are the game's room on the page, `ratio` the screen pixels in one of
 * the page's (2 on an iPad). Never below 1, the usual canvas.
 */
export function sharpness(width: number, height: number, ratio: number): number {
  const fit = Math.min(width / GAME_WIDTH, height / GAME_HEIGHT) * (ratio || 1);
  return Math.min(MAX_SHARPNESS, Math.max(1, fit));
}

/** Frames looked at together, and how long (ms) the middle one may take: under about 16 frames a second is too slow. */
const FRAMES = 10;
const SLOW_MS = 62;

/**
 * Tells when a device is too slow for the finer canvas. It looks at the middle frame of each ten, so
 * one long pause (loading, or the game in the background) doesn't count.
 */
export class SlowFrames {
  private gaps: number[] = [];
  private last?: number;

  /** Call every frame with the time now (ms). True when it is too slow. */
  frame(now: number): boolean {
    if (this.last !== undefined) this.gaps.push(now - this.last);
    this.last = now;
    if (this.gaps.length < FRAMES) return false;
    const middle = this.gaps.sort((a, b) => a - b)[FRAMES / 2]!;
    this.gaps = [];
    return middle > SLOW_MS;
  }
}
