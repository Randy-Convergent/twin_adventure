/**
 * Which part of a golf hole to show, in plain TypeScript (tests/unit/golf-view.test.ts). The screen
 * works like a camera: it takes in the ball, the spot being aimed at and as far as the club can hit,
 * so a long hole is seen a shot at a time and a putt is seen from close up.
 */
import { along, distance, type ClubId, type Hole, type Point } from './golf';

/** A window onto the hole, in yards: its top left corner and its size. */
export interface Frame {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The closest look for each club: the window is at least this tall (yards). */
export const MIN_HEIGHT: Record<ClubId, number> = { driver: 220, iron: 140, wedge: 80, putter: 30 };
/** The flag is in the picture from this far away (yards), even when the aim is at a nearer spot. */
export const SHOW_FLAG = 280;
/** Room kept around the ball and the target, as a share of the window (more below, where the words are). */
const EDGE = 0.09;
const BELOW = 0.16;

/** The window for a ball at `ball` aimed at `target` with a club that flies `reach` yards; `aspect` is width / height. */
export function frameFor(hole: Hole, ball: Point, target: Point, club: ClubId, reach: number, aspect: number): Frame {
  const far = along(ball, Math.atan2(target.y - ball.y, target.x - ball.x), reach);
  const inside = { x: clamp(far.x, 0, hole.width), y: clamp(far.y, 0, hole.height) };
  const see = [ball, target, inside];
  if (distance(ball, hole.pin) <= SHOW_FLAG) see.push(hole.pin);
  const x0 = Math.min(...see.map((p) => p.x));
  const x1 = Math.max(...see.map((p) => p.x));
  const y0 = Math.min(...see.map((p) => p.y));
  const y1 = Math.max(...see.map((p) => p.y));
  const h = Math.max(MIN_HEIGHT[club], (y1 - y0) / (1 - EDGE - BELOW), (x1 - x0) / (1 - 2 * EDGE) / aspect);
  const w = h * aspect;
  const spare = h * (1 - EDGE - BELOW) - (y1 - y0);
  return { x: slide((x0 + x1) / 2 - w / 2, w, hole.width), y: y0 - h * EDGE - spare / 2, w, h };
}

/** Keep a window on the hole: centered when the hole is narrower, otherwise not past its sides. */
function slide(at: number, size: number, whole: number): number {
  return size >= whole ? (whole - size) / 2 : clamp(at, 0, whole - size);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
