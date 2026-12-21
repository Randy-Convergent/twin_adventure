/**
 * Field animals (goats and horses) that wander and graze inside their pasture.
 *
 * Plain TypeScript so the rules can be tested without Phaser: an animal either grazes in place for
 * a while or walks in a straight line to a random spot inside its area, and never leaves the area.
 */

export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Facing = 'left' | 'right';

export interface GrazerState {
  x: number;
  y: number;
  facing: Facing;
  /** 'graze': head down, standing still; 'walk': heading for (tx, ty). */
  mode: 'graze' | 'walk';
  tx: number;
  ty: number;
  /** Milliseconds left grazing before the next walk. */
  wait: number;
}

export interface GrazerKind {
  /** Walking speed in px per second. */
  speed: number;
  /** Grazing time range in ms. */
  graze: [number, number];
  /** Keep this far (px) inside the area edges: half the animal's width. */
  margin: number;
}

export const GOAT: GrazerKind = { speed: 50, graze: [1500, 4500], margin: 32 };
export const HORSE: GrazerKind = { speed: 36, graze: [3000, 8000], margin: 64 };

type Rand = () => number;

/** A starting state at a random spot in the area. */
export function spawnGrazer(area: Area, kind: GrazerKind, rand: Rand): GrazerState {
  const [x, y] = randomSpot(area, kind, rand);
  return { x, y, facing: rand() < 0.5 ? 'left' : 'right', mode: 'graze', tx: x, ty: y, wait: between(kind.graze, rand) };
}

/** Advance one animal by dt milliseconds. Returns a new state; the input is not changed. */
export function stepGrazer(s: GrazerState, area: Area, kind: GrazerKind, dt: number, rand: Rand): GrazerState {
  const n = { ...s };
  if (n.mode === 'graze') {
    n.wait -= dt;
    if (n.wait <= 0) {
      [n.tx, n.ty] = randomSpot(area, kind, rand);
      n.mode = 'walk';
      if (Math.abs(n.tx - n.x) > 1) n.facing = n.tx < n.x ? 'left' : 'right';
    }
    return n;
  }
  const dx = n.tx - n.x;
  const dy = n.ty - n.y;
  const dist = Math.hypot(dx, dy);
  const move = (kind.speed * dt) / 1000;
  if (dist <= move) {
    n.x = n.tx;
    n.y = n.ty;
    n.mode = 'graze';
    n.wait = between(kind.graze, rand);
  } else {
    n.x += (dx / dist) * move;
    n.y += (dy / dist) * move;
  }
  [n.x, n.y] = clampTo(area, kind, n.x, n.y);
  return n;
}

/**
 * An animal the twins are talking to: it stops where it is, turns to face them (at x) and keeps
 * still for at least pauseMs. Returns a new state; the input is not changed.
 */
export function greetGrazer(s: GrazerState, x: number, pauseMs: number): GrazerState {
  const facing = Math.abs(x - s.x) > 1 ? (x < s.x ? 'left' : 'right') : s.facing;
  return { ...s, mode: 'graze', tx: s.x, ty: s.y, facing, wait: Math.max(s.wait, pauseMs) };
}

function randomSpot(area: Area, kind: GrazerKind, rand: Rand): [number, number] {
  const m = Math.min(kind.margin, area.width / 2, area.height / 2);
  return [area.x + m + rand() * (area.width - 2 * m), area.y + m + rand() * (area.height - 2 * m)];
}

function clampTo(area: Area, kind: GrazerKind, x: number, y: number): [number, number] {
  const m = Math.min(kind.margin, area.width / 2, area.height / 2);
  return [Math.min(Math.max(x, area.x + m), area.x + area.width - m), Math.min(Math.max(y, area.y + m), area.y + area.height - m)];
}

function between([lo, hi]: [number, number], rand: Rand): number {
  return lo + rand() * (hi - lo);
}
