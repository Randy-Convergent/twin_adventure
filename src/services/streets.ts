/**
 * The streets as cars see them, in plain TypeScript (no Phaser): tested in tests/unit/traffic.test.ts.
 *
 * The map only knows which tiles are road. This works out, once when the world loads, the drives a
 * car can take: smooth lines from one end of the streets (the edge of the map, a dead end, a
 * roundabout) to another. A drive is a list of poses a few pixels apart, each with the way the car
 * faces there, so moving a car is just stepping along the list (services/traffic.ts).
 *
 * How: measure how far every road spot is from the farthest street end, take the farthest one as a
 * new end, join it to the streets found so far by the best path, and repeat until every street is
 * covered. The best path keeps clear of parked cars and curbs. Then the corners are rounded off and
 * the whole line moves over to the right-hand side of the road, as far as there is room.
 */
export type Dir = 'down' | 'left' | 'right' | 'up';

export interface Pt {
  x: number;
  y: number;
}

/** A box in world pixels. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What cars need to know about the map: which tiles are road with nothing standing on them. */
export interface StreetMap {
  width: number;
  height: number;
  tile: number;
  /** Is this tile road that a car can drive on (no parked car or anything else on it)? */
  road(x: number, y: number): boolean;
  /** Is something solid on this tile (a parked car, a fence, a house)? Cars never touch these. */
  solid(x: number, y: number): boolean;
}

/** One spot along a drive: the middle of the car's footprint, and the way the car faces. */
export interface Pose extends Pt {
  dir: Dir;
}

/** The ground a car covers (px): seen from the side it is long, from the front it is narrow. */
export const FOOTPRINT: Record<'side' | 'front', { w: number; h: number }> = {
  side: { w: 176, h: 52 },
  front: { w: 106, h: 52 },
};
/** Poses along a drive are this far apart (px). */
export const POSE_GAP = 8;
/** Streets shorter than this (tiles, all together) get no cars. */
const MIN_STREET_TILES = 150;
/** A new street end must be at least this far (half tiles) from the drives already found. */
const MIN_BRANCH = 20;
/** How far along the road (px, both ways together) a car starts moving over for something parked there. */
const LOOK = 260;
/** Cars drive in from this far (px) outside the map, and out again. */
const OFF_MAP = 480;
/** How far to the side (px) a car looks for room. */
const MAX_SHIFT = 136;
/** Cars keep this far (px) from curbs and parked cars. */
const CURB_GAP = 6;

export function footprint(p: Pt, dir: Dir): Rect {
  const { w, h } = FOOTPRINT[dir === 'left' || dir === 'right' ? 'side' : 'front'];
  return { x: p.x - w / 2, y: p.y - h / 2, w, h };
}

/** Does every tile the box touches pass the test? */
export function allTiles(m: StreetMap, r: Rect, ok: (x: number, y: number) => boolean): boolean {
  for (let y = Math.floor(r.y / m.tile); y * m.tile < r.y + r.h; y++) {
    for (let x = Math.floor(r.x / m.tile); x * m.tile < r.x + r.w; x++) if (!ok(x, y)) return false;
  }
  return true;
}

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/** A small binary heap: hands back the entry with the lowest cost first. */
class Heap {
  private items: { cost: number; id: number }[] = [];

  push(cost: number, id: number): void {
    const a = this.items;
    let i = a.push({ cost, id }) - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (a[up]!.cost <= a[i]!.cost) break;
      [a[up], a[i]] = [a[i]!, a[up]!];
      i = up;
    }
  }

  pop(): { cost: number; id: number } | undefined {
    const a = this.items;
    const top = a[0];
    const last = a.pop();
    if (!top || !last || !a.length) return top;
    a[0] = last;
    for (let i = 0; ;) {
      let k = i * 2 + 1;
      if (k >= a.length) break;
      if (k + 1 < a.length && a[k + 1]!.cost < a[k]!.cost) k++;
      if (a[i]!.cost <= a[k]!.cost) break;
      [a[i], a[k]] = [a[k]!, a[i]!];
      i = k;
    }
    return top;
  }
}

/** Every drive on the map: each goes from one street end to another, and can be driven either way. */
export function findDrives(m: StreetMap): Pose[][] {
  // spots half a tile apart where a car fits facing at least one way, with the cost of being there:
  // spots near a curb or a parked car cost more, so the best path runs down the clear middle
  const half = m.tile / 2;
  const w = m.width * 2;
  const h = m.height * 2;
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < m.width && y < m.height;
  // past the edge of the map a road simply goes on
  const road = (x: number, y: number) => m.road(Math.min(Math.max(x, 0), m.width - 1), Math.min(Math.max(y, 0), m.height - 1));
  const clear = (x: number, y: number) => !inside(x, y) || !m.solid(x, y);
  const fits = (x: number, y: number, fw: number, fh: number) =>
    allTiles(m, { x: x * half - fw / 2, y: y * half - fh / 2, w: fw, h: fh }, road);
  const spots = new Map<number, { across: number; along: number }>();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!m.road(x >> 1, y >> 1) || !fits(x, y, 72, 56)) continue;
      // (looking a little up and down the road as well, so it moves over in good time for a parked car)
      const cost = (f: { w: number; h: number }, ahead: { w: number; h: number }) => {
        const fw = f.w + ahead.w;
        const fh = f.h + ahead.h;
        if (!allTiles(m, { x: x * half - fw / 2, y: y * half - fh / 2, w: fw, h: fh }, clear)) return 60;
        return fits(x, y, f.w, f.h) ? (fits(x, y, f.w + 60, f.h + 60) ? 1 : 1.6) : 4;
      };
      spots.set(y * w + x, { across: cost(FOOTPRINT.side, { w: LOOK, h: 0 }), along: cost(FOOTPRINT.front, { w: 0, h: LOOK }) });
    }
  }

  // spreads out from some spots; given the distances found so far, it only updates what got closer
  const search = (from: Iterable<number>, costly: boolean, cost = new Map<number, number>()) => {
    const back = new Map<number, number>();
    const heap = new Heap();
    for (const id of from) {
      cost.set(id, 0);
      heap.push(0, id);
    }
    for (let top = heap.pop(); top; top = heap.pop()) {
      if (top.cost > cost.get(top.id)!) continue;
      const x = top.id % w;
      const y = (top.id - x) / w;
      for (const [dx, dy] of STEPS) {
        const id = (y + dy) * w + x + dx;
        const s = x + dx >= 0 && x + dx < w ? spots.get(id) : undefined;
        if (!s) continue;
        const k = !costly ? 1 : dx && dy ? Math.max(s.across, s.along) : dx ? s.across : s.along;
        const c = top.cost + Math.hypot(dx, dy) * k;
        if (c < (cost.get(id) ?? Infinity)) {
          cost.set(id, c);
          back.set(id, top.id);
          heap.push(c, id);
        }
      }
    }
    return { cost, back };
  };
  const farthest = (cost: Map<number, number>) => {
    let best = -1;
    let far = -1;
    for (const [id, c] of cost) if (c > far) [best, far] = [id, c];
    return { id: best, far };
  };

  const drives: Pose[][] = [];
  const seen = new Set<number>();
  for (const id of spots.keys()) {
    if (seen.has(id)) continue;
    const street = search([id], false).cost;
    for (const k of street.keys()) seen.add(k);
    if (street.size < MIN_STREET_TILES * 2) continue;
    // the farthest street end from anywhere is the first one; every other end is joined to it
    const root = farthest(street).id;
    const { back } = search([root], true);
    const near = search([root], false).cost; // how far every spot is from the drives found so far
    const lines: number[][] = [];
    for (let guard = 0; guard < 30; guard++) {
      const { id: end, far } = farthest(near);
      if (far < MIN_BRANCH) break;
      const line = [end];
      for (let k = back.get(end); k !== undefined; k = back.get(k)) line.push(k);
      search(line, false, near);
      lines.push(line);
    }
    const ways = [...lines];
    // from one end to another without going all the way to the first: along one line to where the
    // two meet, then back out along the other
    for (let i = 0; i + 1 < lines.length; i++) {
      const at = new Map(lines[i + 1]!.map((k, n) => [k, n]));
      const meet = lines[i]!.findIndex((k) => at.has(k));
      if (meet > 0) ways.push([...lines[i]!.slice(0, meet), ...lines[i + 1]!.slice(0, at.get(lines[i]![meet]!)! + 1).reverse()]);
    }
    for (const way of ways) {
      const pts = way.map((k) => ({ x: (k % w) * half, y: Math.floor(k / w) * half }));
      const drive = trimmed(m, smooth(m, pts));
      // never through anything solid, whatever the map looks like
      if (drive.length > 40 && drive.every((p) => allTiles(m, footprint(p, p.dir), clear))) drives.push(drive);
    }
  }
  return drives;
}

/** Rounds off a path's corners and turns it into poses. The ends at the map's edge run on outside it. */
function smooth(m: StreetMap, path: Pt[]): Pose[] {
  const pts = [...offMap(m, path[0]!).reverse(), ...path, ...offMap(m, path[path.length - 1]!)];
  // a point every POSE_GAP px along the path, then each one averaged with its neighbors, twice
  let line = spaced(pts);
  for (let k = 0; k < 2; k++) line = averaged(line, 10);
  return faced(spaced(line));
}

/** Cuts a drive's ends back to where the whole car is on the road (a dead end's curb, a parked car). */
function trimmed(m: StreetMap, drive: Pose[]): Pose[] {
  const ok = (x: number, y: number) => x < 0 || y < 0 || x >= m.width || y >= m.height || m.road(x, y);
  const fits = (p: Pose) => allTiles(m, footprint(p, p.dir), ok);
  const first = drive.findIndex(fits);
  if (first < 0) return [];
  let last = drive.length - 1;
  while (!fits(drive[last]!)) last--;
  return drive.slice(first, last + 1);
}

/** Points leading out of the map, if p is at its edge. */
function offMap(m: StreetMap, p: Pt): Pt[] {
  const edge = m.tile * 1.5;
  const W = m.width * m.tile;
  const H = m.height * m.tile;
  if (p.x <= edge) return [{ x: -OFF_MAP, y: p.y }];
  if (p.x >= W - edge) return [{ x: W + OFF_MAP, y: p.y }];
  if (p.y <= edge) return [{ x: p.x, y: -OFF_MAP }];
  if (p.y >= H - edge) return [{ x: p.x, y: H + OFF_MAP }];
  return [];
}

function spaced(pts: Pt[]): Pt[] {
  const out = [pts[0]!];
  let need = POSE_GAP;
  for (let i = 1; i < pts.length; i++) {
    let a = pts[i - 1]!;
    const b = pts[i]!;
    let len = Math.hypot(b.x - a.x, b.y - a.y);
    while (len >= need) {
      a = { x: a.x + ((b.x - a.x) / len) * need, y: a.y + ((b.y - a.y) / len) * need };
      out.push(a);
      len -= need;
      need = POSE_GAP;
    }
    need -= len;
  }
  return out;
}

/** Each point averaged with up to `reach` points on both sides (the same number, so the ends stay put). */
function averaged(line: Pt[], reach: number): Pt[] {
  return line.map((_, i) => {
    const r = Math.min(reach, i, line.length - 1 - i);
    let x = 0;
    let y = 0;
    for (let k = i - r; k <= i + r; k++) {
      x += line[k]!.x;
      y += line[k]!.y;
    }
    return { x: x / (2 * r + 1), y: y / (2 * r + 1) };
  });
}

/**
 * The way a car faces at each point: the way it is going, one of four. On a slanting road it keeps
 * the way it faced until the road clearly turns, so it never flickers between two pictures.
 */
function faced(line: Pt[]): Pose[] {
  let side: boolean | undefined;
  return line.map((p, i) => {
    const a = line[Math.max(0, i - 3)]!;
    const b = line[Math.min(line.length - 1, i + 3)]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    if (side === undefined) side = Math.abs(dx) > Math.abs(dy);
    else if (Math.abs(dx) > 1.4 * Math.abs(dy)) side = true;
    else if (Math.abs(dy) > 1.4 * Math.abs(dx)) side = false;
    return { ...p, dir: side ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down' };
  });
}

/** The same drive the other way. */
export function reversed(drive: Pose[]): Pose[] {
  const back: Record<Dir, Dir> = { down: 'up', up: 'down', left: 'right', right: 'left' };
  return drive.map((p) => ({ ...p, dir: back[p.dir] })).reverse();
}

/**
 * Moves a drive over to the right-hand side of the road: the middle of the right lane where the road
 * is wide enough, else as far as there is room beside the curb and the parked cars, drifting over gently. The list stays the same length: pose i is still beside pose i.
 */
export function keepRight(m: StreetMap, drive: Pose[]): Pose[] {
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < m.width && y < m.height;
  const free = (x: number, y: number) => !inside(x, y) || (m.road(x, y) && !m.solid(x, y));
  const n = drive.length;
  const right = drive.map((_, i) => {
    const a = drive[Math.max(0, i - 6)]!;
    const b = drive[Math.min(n - 1, i + 6)]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: -(b.y - a.y) / len, y: (b.x - a.x) / len };
  });
  // how far pose i can move to one side: every step over must be free, so it never jumps past something
  const space = (i: number, side: 1 | -1) => {
    const p = drive[i]!;
    let best = 0;
    for (let s = 8; s <= MAX_SHIFT; s += 8) {
      const box = footprint({ x: p.x + right[i]!.x * s * side, y: p.y + right[i]!.y * s * side }, p.dir);
      if (!allTiles(m, { x: box.x - CURB_GAP, y: box.y - CURB_GAP, w: box.w + 2 * CURB_GAP, h: box.h + 2 * CURB_GAP }, free)) break;
      best = s;
    }
    return best;
  };
  const room = drive.map((p, i) => {
    const toRight = space(i, 1);
    const car = (p.dir === 'left' || p.dir === 'right' ? FOOTPRINT.side.h : FOOTPRINT.front.w) + 2 * CURB_GAP;
    const lane = (toRight + space(i, -1) + car) / 4; // the middle of the right lane, from the right curb
    return Math.max(0, toRight - Math.max(0, lane - car / 2));
  });
  // the least room anywhere near, then averaged over a shorter stretch: gentle, and never more than there is
  const REACH = 24;
  const least = room.map((_, i) => Math.min(...room.slice(Math.max(0, i - REACH), i + REACH + 1)));
  return drive.map((p, i) => {
    const near = least.slice(Math.max(0, i - REACH), i + REACH + 1);
    const s = near.reduce((sum, v) => sum + v, 0) / near.length;
    return { x: p.x + right[i]!.x * s, y: p.y + right[i]!.y * s, dir: p.dir };
  });
}
