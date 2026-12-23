/**
 * The drone photo hunt, in plain TypeScript so the rules are easy to test
 * (tests/unit/drone.test.ts). The HUD scene draws the viewfinder (src/ui/drone-flight.ts) and the
 * World scene moves its camera, so the picture is the game's own neighborhood seen from high up.
 *
 * The drone takes off from the back deck with a list of five things to photograph. The twins fly it
 * around, put something from the list inside the viewfinder, and snap. The closer it is to the
 * middle, the more stars (one to three), and a better picture replaces an old one. The flight ends
 * when the list is done or the battery is low and the drone flies itself home; either way the
 * photos go up on the wall. Nothing can crash and there is no game over.
 *
 * With two players it is a team game: one twin flies and the other snaps, and they trade jobs after
 * each new photo.
 *
 * Distances are world pixels (a tile is 64). The drone's position is the middle of the screen.
 */
import { TILE } from '../config';
import type { Difficulty } from './difficulty';
import { seeded } from './horse-ride';
import type { Spot } from './scenarios';

// ---------------------------------------------------------------- the place on the map
/** The middle of the back deck: right behind the house, above the front door. */
export const DECK_SPOT: Spot = { marker: 'home_door', dy: -7 };
/** The deck's size (px). It lies flat, so the twins walk on it. */
export const DECK_W = 5 * TILE;
export const DECK_H = 2 * TILE;
/** How close (px, from a twin's feet) to the middle of the deck Action starts a flight. */
export const DECK_REACH = 150;

// ---------------------------------------------------------------- things to photograph
export interface Point {
  x: number;
  y: number;
}

export interface Subject {
  id: string;
  name: string;
  /** Where it is, in world pixels. Something there are many of (red cars, the creek) has many points, and any will do. */
  points: Point[];
}

/** What World tells the HUD when a flight starts. */
export interface FlightMap {
  start: Point;
  width: number;
  height: number;
  subjects: Subject[];
}

/** Where to find each subject: a marker, the middle of an area, or tiles by name (the middle of them all, or each one). */
interface SubjectDef {
  id: string;
  name: string;
  from: { marker: string } | { area: string } | { tiles: RegExp; each?: boolean };
}

export const SUBJECT_DEFS: readonly SubjectDef[] = [
  { id: 'home', name: 'Our house', from: { tiles: /^home_\d+_\d+$/ } },
  { id: 'barn', name: 'The barn', from: { tiles: /^barn_\d+_\d+$/ } },
  { id: 'pasture', name: 'The horse field', from: { area: 'pasture' } },
  { id: 'creek', name: 'The creek', from: { tiles: /^water$/, each: true } },
  { id: 'court', name: 'The basketball court', from: { tiles: /^court_\d+_\d+$/ } },
  { id: 'slide', name: 'The playground slide', from: { tiles: /^playset_\d+_\d+$/ } },
  { id: 'trampoline', name: 'The trampoline', from: { marker: 'trampoline' } },
  { id: 'target', name: 'The archery target', from: { marker: 'archery' } },
  { id: 'library', name: 'The little library', from: { tiles: /^library_\d+_\d+$/ } },
  { id: 'ellie', name: "{friend1}'s house", from: { tiles: /^ellie_\d+_\d+$/ } },
  { id: 'trail', name: 'The dirt trail', from: { tiles: /^trail$/, each: true } },
  { id: 'hydrant', name: 'A fire hydrant', from: { tiles: /^hydrant$/, each: true } },
  { id: 'red_car', name: 'A red car', from: { tiles: /^car[sf]_red_\d+_\d+$/, each: true } },
  { id: 'green_car', name: 'A green car', from: { tiles: /^car[sf]_green_\d+_\d+$/, each: true } },
];

/** The subjects this map has, from its tiles (tile positions), markers and areas (world pixels). */
export function findSubjects(
  cells: readonly { name: string; x: number; y: number }[],
  markers: ReadonlyMap<string, Point>,
  areas: ReadonlyMap<string, { x: number; y: number; width: number; height: number }>,
): Subject[] {
  const out: Subject[] = [];
  for (const { id, name, from } of SUBJECT_DEFS) {
    let points: Point[] = [];
    if ('marker' in from) {
      const m = markers.get(from.marker);
      if (m) points = [{ x: m.x, y: m.y }];
    } else if ('area' in from) {
      const a = areas.get(from.area);
      if (a) points = [{ x: a.x + a.width / 2, y: a.y + a.height / 2 }];
    } else {
      points = cells.filter((c) => from.tiles.test(c.name)).map((c) => ({ x: (c.x + 0.5) * TILE, y: (c.y + 0.5) * TILE }));
      if (points.length && !from.each) {
        const mid = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2;
        points = [{ x: mid(points.map((p) => p.x)), y: mid(points.map((p) => p.y)) }];
      }
    }
    if (points.length) out.push({ id, name, points });
  }
  return out;
}

// ---------------------------------------------------------------- flying
/** The world camera's zoom at cruising height. Exactly half, so the pixel art stays even. */
export const HIGH_ZOOM = 0.5;
/** The viewfinder's size in HUD points, and in world pixels at cruising height (a point is 2 canvas pixels). */
export const FINDER_W = 260;
export const FINDER_H = 180;
const PX_PER_POINT = 2 / HIGH_ZOOM;
export const FINDER_HALF: Point = { x: (FINDER_W * PX_PER_POINT) / 2, y: (FINDER_H * PX_PER_POINT) / 2 };

/** How many things are on a list. */
export const LIST_SIZE = 5;
/** Going up from the deck (ms), and how long the battery lasts after that (ms). */
export const TAKEOFF_MS = 1600;
export const BATTERY_MS = 120_000;
/** The battery bar turns orange for the last stretch (ms). */
export const LOW_MS = 20_000;
/** Top speed (px a second) and how quickly the drone gets there and drifts to a stop (ms). */
export const TOP_SPEED = 1150;
export const EASE_MS = 260;
/** No new photo for this long (ms) and a pointer shows the way to the nearest thing left. */
export const POINTER_MS = 12_000;
/** What each level changes: how long the battery lasts, and how soon the pointer helps (ms). */
export const LEVELS: Record<Difficulty, { battery: number; pointer: number }> = {
  easy: { battery: 180_000, pointer: 7_000 },
  medium: { battery: BATTERY_MS, pointer: POINTER_MS },
  hard: { battery: 80_000, pointer: 18_000 },
};
/** After the last photo there is a moment to look before the flight ends (ms). */
export const DONE_MS = 1600;
/** The longest step taken at once (ms), so a slow frame doesn't jump the drone across the street. */
export const MAX_STEP_MS = 50;

export type Stars = 1 | 2 | 3;

/** Stars for something this far from the middle of the viewfinder, or 0 if it is outside. */
export function starsAt(dx: number, dy: number): 0 | Stars {
  const off = Math.max(Math.abs(dx) / FINDER_HALF.x, Math.abs(dy) / FINDER_HALF.y);
  if (off > 1) return 0;
  return off <= 0.3 ? 3 : off <= 0.65 ? 2 : 1;
}

/** The subject's point nearest to a place. */
export function nearestPoint(s: Subject, at: Point): Point {
  let best = s.points[0]!;
  let d = Infinity;
  for (const p of s.points) {
    const e = Math.hypot(p.x - at.x, p.y - at.y);
    if (e < d) [best, d] = [p, e];
  }
  return best;
}

/** The most stars any of the subject's points is worth from here. */
export function starsFor(s: Subject, at: Point): 0 | Stars {
  return Math.max(0, ...s.points.map((p) => starsAt(p.x - at.x, p.y - at.y))) as 0 | Stars;
}

/** Can the drone get this thing in the middle of a picture, when the view may not pass the map's edge? `half` is half the view (px). */
export function reachable(s: Subject, map: { width: number; height: number }, half: Point): boolean {
  return s.points.some((p) => starsAt(p.x - within(p.x, half.x, map.width), p.y - within(p.y, half.y, map.height)) === 3);
}

/** Keeps the middle of the view far enough from the edges (a map smaller than the view stays centered). */
function within(v: number, half: number, size: number): number {
  return size <= half * 2 ? size / 2 : Math.min(size - half, Math.max(half, v));
}

/** Something that happened, for the screen and the sounds. */
export type DroneEvent =
  | { kind: 'takeoff' }
  /** A picture of something on the list: a new one, a better one, or no better than the one they have. */
  | { kind: 'photo'; subject: Subject; stars: Stars; result: 'new' | 'better' | 'same' }
  /** Nothing from the list in the viewfinder. `near`: something was in view, just outside it. */
  | { kind: 'miss'; near: boolean }
  | { kind: 'low' }
  | { kind: 'home' };

export type DronePhase = 'takeoff' | 'flying' | 'over';

export class DroneGame {
  phase: DronePhase = 'takeoff';
  pos: Point;
  list: Subject[] = [];
  /** The best stars so far, by subject id. */
  photos = new Map<string, Stars>();
  battery: number;
  private vel: Point = { x: 0, y: 0 };
  private riseMs = 0;
  private sincePhoto = 0;
  private doneMs = 0;
  /** Every subject in a shuffled order; each flight takes the next five, so lists don't repeat right away. */
  private readonly deck: Subject[];
  private next = 0;
  private flown = 0;

  /**
   * `twins` are twin numbers (0 or 1); with two, the first flies first. `half` is half of what the
   * screen shows at cruising height (px).
   */
  constructor(readonly twins: readonly number[], private readonly map: FlightMap, private half: Point, seed = 1, public difficulty: Difficulty = 'medium') {
    if (!twins.length) throw new Error('DroneGame needs at least one twin');
    const rand = seeded(seed);
    this.deck = map.subjects.filter((s) => reachable(s, map, half));
    for (let i = this.deck.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [this.deck[i], this.deck[j]] = [this.deck[j]!, this.deck[i]!];
    }
    this.pos = { ...map.start };
    this.battery = LEVELS[difficulty].battery;
    this.lineUp();
  }

  private lineUp(): void {
    this.phase = 'takeoff';
    this.list = [];
    for (let i = 0; i < Math.min(LIST_SIZE, this.deck.length); i++) this.list.push(this.deck[(this.next + i) % this.deck.length]!);
    this.next += LIST_SIZE;
    this.photos = new Map();
    this.battery = LEVELS[this.difficulty].battery;
    this.riseMs = this.sincePhoto = this.doneMs = 0;
    this.vel = { x: 0, y: 0 };
    this.pos = this.clamp(this.map.start);
  }

  /** Another flight with the next list. With two players the other twin flies first. */
  again(difficulty = this.difficulty): void {
    this.difficulty = difficulty;
    this.flown += 1;
    this.lineUp();
  }

  /** The screen changed size (an iPad turned, or a window resized). */
  resize(half: Point): void {
    this.half = half;
    this.pos = this.clamp(this.pos);
  }

  /** How far up the drone is, 0 on the deck to 1 at cruising height. */
  get height(): number {
    return Math.min(1, this.riseMs / TAKEOFF_MS);
  }

  get stars(): number {
    return [...this.photos.values()].reduce((a, b) => a + b, 0);
  }

  get complete(): boolean {
    return this.photos.size === this.list.length;
  }

  /** Who flies and who snaps now. One player does both. */
  get crew(): { pilot: number; photographer: number } {
    const n = this.twins.length;
    const i = (this.flown + this.photos.size) % n;
    return { pilot: this.twins[i]!, photographer: this.twins[(i + 1) % n]! };
  }

  /** The thing on the list in the viewfinder now, if any: one they still need first, then the best placed. */
  inFinder(): { subject: Subject; stars: Stars } | undefined {
    let best: { subject: Subject; stars: Stars; score: number } | undefined;
    for (const subject of this.list) {
      const stars = starsFor(subject, this.pos);
      if (!stars) continue;
      const score = stars + (this.photos.has(subject.id) ? 0 : 10);
      if (!best || score > best.score) best = { subject, stars, score };
    }
    return best && { subject: best.subject, stars: best.stars };
  }

  /** The way to the nearest thing still to photograph (radians), once the twins have looked for a while. */
  pointer(): number | undefined {
    if (this.phase !== 'flying' || this.sincePhoto < LEVELS[this.difficulty].pointer) return undefined;
    const got = this.inFinder(); // (inFinder gives something still needed before something already photographed)
    if (got && !this.photos.has(got.subject.id)) return undefined;
    let best: Point | undefined;
    let d = Infinity;
    for (const s of this.list) {
      if (this.photos.has(s.id)) continue;
      const points = s.points.filter((p) => this.canCenter(p));
      if (!points.length) continue;
      const p = nearestPoint({ ...s, points }, this.pos);
      const e = Math.hypot(p.x - this.pos.x, p.y - this.pos.y);
      if (e < d) [best, d] = [p, e];
    }
    return best && Math.atan2(best.y - this.pos.y, best.x - this.pos.x);
  }

  /** Can the drone get right over this place? Not at the very edge of the map, where the view stops. */
  canCenter(p: Point): boolean {
    const c = this.clamp(p);
    return starsAt(p.x - c.x, p.y - c.y) === 3;
  }

  /** Take a picture. Undefined when the drone isn't flying, or the list is already done. */
  snap(): DroneEvent | undefined {
    if (this.phase !== 'flying' || this.complete) return undefined;
    const got = this.inFinder();
    if (!got) {
      const near = this.list.some((s) => !this.photos.has(s.id)
        && s.points.some((p) => Math.abs(p.x - this.pos.x) <= this.half.x && Math.abs(p.y - this.pos.y) <= this.half.y));
      return { kind: 'miss', near };
    }
    const { subject, stars } = got;
    const had = this.photos.get(subject.id);
    if (had && had >= stars) return { kind: 'photo', subject, stars, result: 'same' };
    this.photos.set(subject.id, stars);
    if (!had) this.sincePhoto = 0;
    return { kind: 'photo', subject, stars, result: had ? 'better' : 'new' };
  }

  /** Move on by `ms`, steering this way (each -1 to 1). */
  step(ms: number, steer: Point): DroneEvent[] {
    const dt = Math.min(ms, MAX_STEP_MS);
    if (this.phase === 'over') return [];
    if (this.phase === 'takeoff') {
      const first = this.riseMs === 0;
      this.riseMs += dt;
      if (this.riseMs >= TAKEOFF_MS) this.phase = 'flying';
      return first ? [{ kind: 'takeoff' }] : [];
    }
    const len = Math.max(1, Math.hypot(steer.x, steer.y));
    const k = 1 - Math.exp(-dt / EASE_MS);
    this.vel.x += ((steer.x / len) * TOP_SPEED - this.vel.x) * k;
    this.vel.y += ((steer.y / len) * TOP_SPEED - this.vel.y) * k;
    const want = { x: this.pos.x + (this.vel.x * dt) / 1000, y: this.pos.y + (this.vel.y * dt) / 1000 };
    this.pos = this.clamp(want);
    if (this.pos.x !== want.x) this.vel.x = 0;
    if (this.pos.y !== want.y) this.vel.y = 0;

    if (this.complete) {
      this.doneMs += dt;
      return this.doneMs >= DONE_MS ? this.end() : [];
    }
    this.sincePhoto += dt;
    const before = this.battery;
    this.battery = Math.max(0, this.battery - dt);
    if (this.battery === 0) return this.end();
    return before > LOW_MS && this.battery <= LOW_MS ? [{ kind: 'low' }] : [];
  }

  private end(): DroneEvent[] {
    this.phase = 'over';
    return [{ kind: 'home' }];
  }

  private clamp(p: Point): Point {
    return { x: within(p.x, this.half.x, this.map.width), y: within(p.y, this.half.y, this.map.height) };
  }
}

/** What the photo wall says at the end. */
export function wallMessage(g: DroneGame): string {
  const n = g.photos.size;
  if (n === 0) return 'What a nice flight! Next time, snap some photos.';
  if (g.stars === g.list.length * 3) return 'Wow! Every photo is perfect!';
  if (g.complete) return 'You got the whole list!';
  return `You got ${n} of ${g.list.length} photos!`;
}
