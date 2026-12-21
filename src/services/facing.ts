/**
 * Which way a walking sprite should face, from the way it is moving.
 *
 * Most sheets have a walk cycle for all four directions. The cats' sheets only have side-on walks
 * (left and right) plus a sitting cat facing us, so a cat walking straight up or down the screen
 * must keep its side-on walk. Showing the sitting, front-facing frame while it slid up the screen
 * made the cat look as if it walked backwards.
 */
export type Dir = 'down' | 'left' | 'right' | 'up';

const STILL = 0.01;

/**
 * The direction to face for a movement of (dx, dy). Only the direction of the vector matters.
 * `prev` is the current facing, kept when the sprite is not moving (or, for a side-only sheet,
 * when it moves straight up or down). With `sideOnly` the answer is always 'left' or 'right'.
 */
export function facingFor(dx: number, dy: number, prev: Dir, sideOnly = false): Dir {
  const movingX = Math.abs(dx) > STILL;
  const movingY = Math.abs(dy) > STILL;
  if (!movingX && !movingY) return prev;
  if (sideOnly) {
    if (movingX) return dx < 0 ? 'left' : 'right';
    return prev === 'left' || prev === 'right' ? prev : 'right';
  }
  return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
}
