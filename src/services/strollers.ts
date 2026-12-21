/**
 * Neighbors who walk around: a jogger, someone walking their dog and the mail carrier.
 *
 * Plain TypeScript so the rules can be tested without Phaser. A neighbor walks along the
 * sidewalk one tile at a time: at each tile they mostly keep going straight, sometimes turn
 * where the sidewalk branches, and turn around at a dead end. They never step onto a tile that
 * isn't sidewalk, so they stay off lawns, roads and out of fences and houses. They wait for
 * anyone in their way (a twin, a friend, another neighbor) and turn back if the wait drags on.
 * When a twin talks to them they stop and face the twin.
 */
import type { Tile } from './grid';

export type Dir = 'down' | 'left' | 'right' | 'up';

/** Where neighbors may walk: the sidewalk tiles that nothing blocks. */
export interface PathMap {
  width: number;
  height: number;
  onPath(x: number, y: number): boolean;
}

export interface StrollerKind {
  /** Walking speed in tiles per second. */
  speed: number;
  /** Chance of stopping for a moment on arriving at a tile. */
  pauseChance: number;
  /** How long a stop lasts, in ms. */
  pause: [number, number];
  /** Chance of keeping straight on where the sidewalk branches. */
  straight: number;
}

/** A steady jog, rarely stopping. */
export const JOGGER: StrollerKind = { speed: 3.2, pauseChance: 0.01, pause: [600, 1200], straight: 0.9 };
/** A slow stroll with plenty of sniffing stops for the dog. */
export const DOG_WALKER: StrollerKind = { speed: 1.3, pauseChance: 0.08, pause: [1200, 3000], straight: 0.75 };
/** Walks the route at a good pace, stopping now and then (at a mailbox). */
export const MAIL_CARRIER: StrollerKind = { speed: 1.8, pauseChance: 0.06, pause: [1500, 2500], straight: 0.85 };

export interface StrollerState {
  /** The tile being walked from and the tile being walked to (the same when standing). */
  from: Tile;
  to: Tile;
  /** How far along from `from` to `to`, 0..1. */
  t: number;
  facing: Dir;
  /** ms left standing still before walking on. */
  wait: number;
  /** ms spent waiting for someone to get out of the way. */
  stuck: number;
}

/** Turn back after waiting this long (ms) for someone standing in the way. */
export const GIVE_WAY_MS = 1200;

type Rand = () => number;

const STEP: Record<Dir, Tile> = { down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, up: { x: 0, y: -1 } };
const DIRS: Dir[] = ['down', 'left', 'right', 'up'];
const BACK: Record<Dir, Dir> = { down: 'up', up: 'down', left: 'right', right: 'left' };

function inside(m: PathMap, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < m.width && y < m.height;
}

function walkable(m: PathMap, x: number, y: number): boolean {
  return inside(m, x, y) && m.onPath(x, y);
}

/** Where a neighbor is now, in tiles (fractional while walking between two tiles). */
export function position(s: StrollerState): { x: number; y: number } {
  return { x: s.from.x + (s.to.x - s.from.x) * s.t, y: s.from.y + (s.to.y - s.from.y) * s.t };
}

/** The tiles a neighbor takes up: the one they stand on and, while walking, the one they step onto. Others keep off both. */
export function occupies(s: StrollerState): Tile[] {
  return s.from.x === s.to.x && s.from.y === s.to.y ? [s.to] : [s.from, s.to];
}

/** The tile a neighbor is standing on, or stepping onto (the nearer one). */
export function claimed(s: StrollerState): Tile {
  return s.t >= 0.5 || (s.from.x === s.to.x && s.from.y === s.to.y) ? s.to : s.from;
}

/**
 * The separate stretches of sidewalk (tiles joined side by side), each listed with its walking
 * distance to `home`, nearest first. Stretches smaller than `minSize` tiles are left out.
 */
export function sidewalks(m: PathMap, home: Tile, minSize = 12): { tiles: Tile[]; distance: number; nearest: Tile }[] {
  const seen = new Set<number>();
  const out: { tiles: Tile[]; distance: number; nearest: Tile }[] = [];
  for (let y = 0; y < m.height; y++) {
    for (let x = 0; x < m.width; x++) {
      if (seen.has(y * m.width + x) || !walkable(m, x, y)) continue;
      const tiles: Tile[] = [];
      const queue: Tile[] = [{ x, y }];
      seen.add(y * m.width + x);
      while (queue.length) {
        const c = queue.pop()!;
        tiles.push(c);
        for (const d of DIRS) {
          const nx = c.x + STEP[d].x;
          const ny = c.y + STEP[d].y;
          const k = ny * m.width + nx;
          if (walkable(m, nx, ny) && !seen.has(k)) {
            seen.add(k);
            queue.push({ x: nx, y: ny });
          }
        }
      }
      if (tiles.length < minSize) continue;
      let nearest = tiles[0]!;
      let distance = Infinity;
      for (const t of tiles) {
        const dd = Math.abs(t.x - home.x) + Math.abs(t.y - home.y);
        if (dd < distance || (dd === distance && (t.y < nearest.y || (t.y === nearest.y && t.x < nearest.x)))) {
          distance = dd;
          nearest = t;
        }
      }
      out.push({ tiles, distance, nearest });
    }
  }
  return out.sort((a, b) => a.distance - b.distance || b.tiles.length - a.tiles.length);
}

/**
 * Starting tiles for `count` neighbors: each on a different stretch of sidewalk near home (so the
 * twins meet them early) that is at least `minSize` tiles long (room for a proper walk), skipping
 * the closest `skip` tiles of each stretch so nobody starts on the doorstep. Fewer when the map
 * has fewer stretches.
 */
export function startTiles(m: PathMap, home: Tile, count: number, minSize = 40, skip = 4): Tile[] {
  return sidewalks(m, home, minSize).slice(0, count).map((s) => {
    const byDistance = [...s.tiles].sort((a, b) => manhattan(a, s.nearest) - manhattan(b, s.nearest) || a.y - b.y || a.x - b.x);
    return byDistance[Math.min(skip, byDistance.length - 1)]!;
  });
}

function manhattan(a: Tile, b: Tile): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

/** A neighbor standing on `tile`, about to set off. */
export function spawnStroller(tile: Tile, rand: Rand, facing: Dir = DIRS[Math.floor(rand() * 4)]!): StrollerState {
  return { from: { ...tile }, to: { ...tile }, t: 1, facing, wait: 0, stuck: 0 };
}

/**
 * The next tile to walk to from `at`, heading `facing`: straight on when it can (most of the
 * time), else a turn, else back the way they came. Undefined when there is nowhere to go.
 */
export function chooseNext(m: PathMap, at: Tile, facing: Dir, kind: StrollerKind, rand: Rand, blocked: (x: number, y: number) => boolean): Dir | undefined {
  const free = (d: Dir) => walkable(m, at.x + STEP[d].x, at.y + STEP[d].y) && !blocked(at.x + STEP[d].x, at.y + STEP[d].y);
  const turns = DIRS.filter((d) => d !== facing && d !== BACK[facing] && free(d));
  if (free(facing) && (turns.length === 0 || rand() < kind.straight)) return facing;
  if (turns.length) return turns[Math.floor(rand() * turns.length)]!;
  if (free(facing)) return facing;
  return free(BACK[facing]) ? BACK[facing] : undefined;
}

/**
 * Advance one neighbor by dt ms. `blocked(x, y)` says whether someone else stands on a tile.
 * Returns a new state; the input is not changed.
 */
export function stepStroller(s: StrollerState, m: PathMap, kind: StrollerKind, dt: number, rand: Rand, blocked: (x: number, y: number) => boolean): StrollerState {
  const n: StrollerState = { ...s, from: { ...s.from }, to: { ...s.to } };
  if (n.wait > 0) {
    n.wait = Math.max(0, n.wait - dt);
    return n;
  }
  let left = (kind.speed * dt) / 1000; // tiles to walk this frame
  for (let guard = 0; guard < 4 && left > 0; guard++) {
    const standing = n.from.x === n.to.x && n.from.y === n.to.y;
    if (standing || n.t >= 1) {
      // arrived at a tile: maybe stop for a moment, then pick the next tile
      n.from = { ...n.to };
      n.t = 0;
      if (!standing && rand() < kind.pauseChance) {
        n.to = { ...n.from };
        n.t = 1;
        n.wait = between(kind.pause, rand);
        return n;
      }
      const d = chooseNext(m, n.from, n.facing, kind, rand, blocked);
      if (!d) {
        // someone is in the way everywhere: wait, then try again
        n.to = { ...n.from };
        n.t = 1;
        n.stuck += dt;
        n.wait = 300;
        return n;
      }
      n.facing = d;
      n.to = { x: n.from.x + STEP[d].x, y: n.from.y + STEP[d].y };
    }
    if (n.t < 0.5 && blocked(n.to.x, n.to.y)) {
      // someone stepped in front: wait for them, and turn back if they stay
      n.stuck += dt;
      if (n.stuck >= GIVE_WAY_MS) {
        n.stuck = 0;
        n.facing = BACK[n.facing];
        [n.from, n.to] = [n.to, n.from];
        n.t = 1 - n.t;
      }
      return n;
    }
    n.stuck = 0;
    const move = Math.min(left, 1 - n.t);
    n.t += move;
    left -= move;
    if (n.t >= 1) n.t = 1;
  }
  return n;
}

/**
 * A neighbor a twin is talking to: they finish standing on a tile (the nearer one), turn to
 * face the twin (at tile position x, y) and keep still for at least pauseMs.
 */
export function greetStroller(s: StrollerState, x: number, y: number, pauseMs: number): StrollerState {
  const stand = s.t >= 0.5 ? s.to : s.from;
  const dx = x - stand.x;
  const dy = y - stand.y;
  const facing: Dir = Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01 ? s.facing : Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
  return { from: { ...stand }, to: { ...stand }, t: 1, facing, wait: Math.max(s.wait, pauseMs), stuck: 0 };
}

function between([lo, hi]: [number, number], rand: Rand): number {
  return lo + rand() * (hi - lo);
}
