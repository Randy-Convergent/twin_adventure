/**
 * Walking-grid helpers in plain TypeScript (no Phaser), tested in tests/unit/grid.test.ts.
 * The World scene builds a Grid from the map's tiles: a tile is open when nothing on it blocks
 * walking. Story spots snap to open ground, and the pet that leads the way walks a path on it.
 */

export interface Tile {
  x: number;
  y: number;
}

export interface Grid {
  width: number;
  height: number;
  /** True when a twin can stand on this tile. */
  open(x: number, y: number): boolean;
}

const STEPS: readonly Tile[] = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];

function inside(g: Grid, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < g.width && y < g.height;
}

/** Open tile with no blocked tile around it (all 8 neighbors open), so a clue never sits against a fence or wall. */
export function isClear(g: Grid, x: number, y: number): boolean {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inside(g, nx, ny) || !g.open(nx, ny)) return false;
    }
  }
  return true;
}

/** Every open tile reachable on foot from `from`, by walking distance (in steps). */
export function reachable(g: Grid, from: Tile): Map<number, number> {
  const dist = new Map<number, number>();
  if (!inside(g, from.x, from.y) || !g.open(from.x, from.y)) return dist;
  const key = (x: number, y: number) => y * g.width + x;
  const queue: number[] = [key(from.x, from.y)];
  dist.set(queue[0]!, 0);
  for (let i = 0; i < queue.length; i++) {
    const k = queue[i]!;
    const x = k % g.width;
    const y = (k - x) / g.width;
    const d = dist.get(k)!;
    for (const s of STEPS) {
      const nx = x + s.x;
      const ny = y + s.y;
      const nk = key(nx, ny);
      if (inside(g, nx, ny) && !dist.has(nk) && g.open(nx, ny)) {
        dist.set(nk, d + 1);
        queue.push(nk);
      }
    }
  }
  return dist;
}

/**
 * The tile nearest to `want` (straight-line distance) that is in `ok` and, if possible, clear
 * of anything blocking. Falls back to any tile in `ok`. Undefined only when `ok` is empty.
 */
export function nearestSpot(g: Grid, want: Tile, ok: Map<number, number>, needClear = true): Tile | undefined {
  let best: Tile | undefined;
  let bestD = Infinity;
  for (const pass of needClear ? [true, false] : [false]) {
    for (const k of ok.keys()) {
      const x = k % g.width;
      const y = (k - x) / g.width;
      const d = (x - want.x) ** 2 + (y - want.y) ** 2;
      if (d < bestD && (!pass || isClear(g, x, y))) {
        bestD = d;
        best = { x, y };
      }
    }
    if (best) return best;
  }
  return best;
}

/** Shortest walk from `from` to `to` on open tiles (both ends included); empty when there is none. */
export function findPath(g: Grid, from: Tile, to: Tile): Tile[] {
  const dist = reachable(g, to); // search back from the goal, then walk downhill from the start
  const key = (x: number, y: number) => y * g.width + x;
  if (!inside(g, from.x, from.y) || !dist.has(key(from.x, from.y))) return [];
  const path: Tile[] = [{ ...from }];
  let cur = from;
  while (cur.x !== to.x || cur.y !== to.y) {
    const d = dist.get(key(cur.x, cur.y))!;
    const next = STEPS.map((s) => ({ x: cur.x + s.x, y: cur.y + s.y })).find((n) => inside(g, n.x, n.y) && dist.get(key(n.x, n.y)) === d - 1)!;
    path.push(next);
    cur = next;
  }
  return path;
}

/** Drops the in-between tiles of straight runs, so a path is a short list of corners. */
export function corners(path: Tile[]): Tile[] {
  if (path.length <= 2) return path.slice();
  const out: Tile[] = [path[0]!];
  for (let i = 1; i < path.length - 1; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
    const c = path[i + 1]!;
    if (b.x - a.x !== c.x - b.x || b.y - a.y !== c.y - b.y) out.push(b);
  }
  out.push(path[path.length - 1]!);
  return out;
}
