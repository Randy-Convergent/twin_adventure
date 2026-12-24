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
