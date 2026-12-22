/**
 * Cars that drive the neighborhood's streets, in plain TypeScript (no Phaser): tested in
 * tests/unit/traffic.test.ts.
 *
 * It is a quiet neighborhood: now and then a car (sometimes two, one behind the other) turns up just
 * out of sight, drives past the twins and is gone again. Only cars near the twins exist, so a big map
 * costs no more than a small one.
 *
 * A car can never hit anyone. It looks down the road, slows down to pass someone close by, stops well short of whoever is
 * there (a twin, a pet, a neighbor, a parked bike), and it never moves onto a spot somebody is on,
 * even if they jump right in front of it. It waits, gives a friendly beep or two, and if they stay the
 * driver turns around and goes back, so nobody has to move and a street is never blocked for good.
 */
import {
  POSE_GAP, allTiles, findDrives, footprint, keepRight, reversed, type Dir, type Pose, type Pt, type Rect, type StreetMap,
} from './streets';

/** Set to 'off' in the browser's storage, this keeps the streets empty (for the e2e tests). */
export const TRAFFIC_KEY = 'twin-adventure.traffic';
/** How fast cars go (px a second): a little slower than the twins walk, since children are playing. */
export const CAR_SPEED = 210;
/** Slower around corners. */
export const CORNER_SPEED = 120;
/** Slower still going past someone who stands close beside the car's way (within this many px). */
export const PASSING_SPEED = 80;
const CLOSE_BY = 36;
/** Speeding up and slowing down (px a second, every second). */
const SPEED_UP = 170;
const SLOW_DOWN = 260;
/** Cars stop this far (px) short of someone in the road (seen from above, a twin's head reaches well up the road). */
export const STOP_GAP = 84;
/** The first beep after waiting this long (ms), another one later, then the driver turns around. */
export const BEEPS_MS = [3500, 8000] as const;
export const GIVE_UP_MS = 13_000;
/** How long turning around takes (ms). */
export const TURN_MS = 1100;
export const MAX_CARS = 2;
/** Time between tries to send a car (ms), and how often a second one follows the first. */
const NEXT_CAR_MS: [number, number] = [5000, 12_000];
const FOLLOW_CHANCE = 0.35;
/** Cars turn up this far (px) outside the view, and are gone once this far outside it again. */
const OUT_OF_SIGHT = 160;
const GONE = 320;
/** A car that never came into view is taken away after this long (ms). */
const LOST_MS = 30_000;

export interface Car {
  id: number;
  /** Which of the car colors it is (0 up to the number of colors). */
  color: number;
  /** The poses it drives along, and how far along them it is (counted in poses). */
  lane: readonly Pose[];
  at: number;
  speed: number;
  /** Where it is now: the middle of its footprint, and the way it faces. */
  pose: Pose;
  /** px driven so far, for the turning wheels. */
  driven: number;
  /** ms it has been standing still for someone, and the beeps given in that time. */
  waited: number;
  beeps: number;
  /** Turning around: ms so far, and where it started. */
  turning?: { ms: number; from: Pose; lane: readonly Pose[]; at: number };
  /** The drive it is on, and whether it is on the way back along it. */
  drive: number;
  back: boolean;
  seen: boolean;
  unseenMs: number;
}

type Rand = () => number;

const OPPOSITE: Record<Dir, Dir> = { down: 'up', up: 'down', left: 'right', right: 'left' };

/** The ground someone stands on (their feet at x, y), with a little space around it. */
export function personBox(p: Pt): Rect {
  return { x: p.x - 20, y: p.y - 26, w: 40, h: 30 };
}

export function hits(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function grown(r: Rect, by: number): Rect {
  return { x: r.x - by, y: r.y - by, w: r.w + 2 * by, h: r.h + 2 * by };
}

/** The spot `at` poses along a lane (between two poses, somewhere in between). */
export function poseAt(lane: readonly Pose[], at: number): Pose {
  const i = Math.max(0, Math.min(lane.length - 1, Math.floor(at)));
  const a = lane[i]!;
  const b = lane[Math.min(lane.length - 1, i + 1)]!;
  const t = Math.max(0, Math.min(1, at - i));
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, dir: a.dir };
}

export class Traffic {
  readonly cars: Car[] = [];
  readonly drives: readonly Pose[][];
  /** Each drive's right-hand lane, there and back, worked out the first time a car needs it. */
  private lanes = new Map<string, Pose[]>();
  private next: number;
  private made = 0;

  constructor(private readonly map: StreetMap, private readonly rand: Rand = Math.random, private readonly colors = 5) {
    this.drives = findDrives(map);
    this.next = 3000;
  }

  /**
   * Everything the cars do in dtMs. `view` is what the players see, `people` is where everyone stands
   * (their feet). Returns the cars that beep right now.
   */
  update(dtMs: number, view: Rect, people: readonly Pt[]): Car[] {
    const dt = Math.min(dtMs, 100);
    const boxes = people.map(personBox);
    const beeping = this.cars.filter((c) => this.drive(c, dt, boxes));
    for (const c of [...this.cars]) if (this.gone(c, dt, view)) this.cars.splice(this.cars.indexOf(c), 1);
    this.next -= dt;
    if (this.next <= 0) {
      this.next = NEXT_CAR_MS[0] + this.rand() * (NEXT_CAR_MS[1] - NEXT_CAR_MS[0]);
      if (!this.cars.length || this.rand() < FOLLOW_CHANCE) this.send(view, boxes);
    }
    return beeping;
  }

  /** Everyone off the streets (the family bike ride needs them). */
  clear(): void {
    this.cars.length = 0;
  }

  /** The lane a car keeps to on a drive, there or back. Pose i on one is beside pose (last - i) on the other. */
  lane(drive: number, back: boolean): Pose[] {
    const key = `${drive}${back}`;
    let lane = this.lanes.get(key);
    if (!lane) {
      const way = this.drives[drive]!;
      lane = keepRight(this.map, back ? reversed(way) : way);
      this.lanes.set(key, lane);
    }
    return lane;
  }

  // ------------------------------------------------------------------ driving
  /** One car's step. True when it beeps. */
  private drive(c: Car, dt: number, people: readonly Rect[]): boolean {
    const others = this.cars.filter((o) => o !== c).map((o) => footprint(o.pose, o.pose.dir));
    if (c.turning) {
      this.turn(c, dt, [...people, ...others]);
      return false;
    }
    // look down the road, as far as it takes to stop: how far is it to whoever is in the way?
    const look = (c.speed * c.speed) / (2 * SLOW_DOWN) + STOP_GAP + 40;
    let room = Infinity;
    let top = CAR_SPEED;
    let person = false;
    for (let d = POSE_GAP; d <= look; d += POSE_GAP) {
      const p = poseAt(c.lane, c.at + d / POSE_GAP);
      if (p.dir !== c.pose.dir) top = Math.min(top, CORNER_SPEED);
      const box = footprint(p, p.dir);
      person = people.some((b) => hits(box, b));
      if (people.some((b) => hits(grown(box, CLOSE_BY), b))) top = PASSING_SPEED;
      if (person || others.some((b) => hits(box, b))) {
        room = d;
        break;
      }
    }
    const safe = Math.sqrt(2 * SLOW_DOWN * Math.max(0, room - STOP_GAP));
    const want = Math.min(top, safe);
    c.speed = want > c.speed ? Math.min(want, c.speed + (SPEED_UP * dt) / 1000) : Math.max(want, c.speed - (3 * SLOW_DOWN * dt) / 1000);
    if (room <= STOP_GAP) c.speed = 0; // someone ran out right in front
    let left = (c.speed * dt) / 1000;
    const atEnd = c.at >= c.lane.length - 1;
    while (left > 0 && c.at < c.lane.length - 1) {
      // in steps no longer than a pose, each only onto a spot nobody is on
      const step = Math.min(left, POSE_GAP);
      // (poses are a little closer together on the inside of a bend and farther apart on the outside)
      const here = c.lane[Math.floor(c.at)]!;
      const next = c.lane[Math.floor(c.at) + 1]!;
      const to = Math.min(c.lane.length - 1, c.at + step / Math.max(POSE_GAP / 3, Math.hypot(next.x - here.x, next.y - here.y)));
      const p = poseAt(c.lane, to);
      const box = footprint(p, p.dir);
      if (people.some((b) => hits(box, b)) || others.some((b) => hits(box, b))) {
        c.speed = 0;
        break;
      }
      c.at = to;
      c.pose = p;
      c.driven += step;
      left -= step;
    }
    if (atEnd) {
      c.speed = 0;
      this.startTurn(c);
      return false;
    }
    if (c.speed > 4) {
      c.waited = 0;
      c.beeps = 0;
      return false;
    }
    if (room === Infinity) return false; // only just setting off
    c.waited += dt;
    if (c.waited >= GIVE_UP_MS) this.startTurn(c);
    else if (person && c.beeps < BEEPS_MS.length && c.waited >= BEEPS_MS[c.beeps]!) {
      c.beeps++;
      return true;
    }
    return false;
  }

  /** The driver turns around, unless another car is right behind: that one goes back first. */
  private startTurn(c: Car): void {
    const behind = this.cars.some((o) => o !== c && (o.turning || (o.drive === c.drive && o.back === c.back && o.at < c.at)));
    if (behind) return;
    const lane = this.lane(c.drive, !c.back);
    c.turning = { ms: 0, from: c.pose, lane, at: lane.length - 1 - c.at };
  }

  /** Turning around on the spot, over to the other lane: side on, then nose on, then side on the other way. */
  private turn(c: Car, dt: number, taken: readonly Rect[]): void {
    const t = c.turning!;
    const ms = Math.min(TURN_MS, t.ms + dt);
    const k = ms / TURN_MS;
    const to = poseAt(t.lane, t.at);
    const pose: Pose = { x: t.from.x + (to.x - t.from.x) * k, y: t.from.y + (to.y - t.from.y) * k, dir: k < 0.33 ? t.from.dir : k > 0.67 ? to.dir : this.halfway(t.from, to) };
    if (taken.some((b) => hits(footprint(pose, pose.dir), b))) return; // wait until there is room
    t.ms = ms;
    c.pose = pose;
    c.driven += dt * 0.08;
    if (ms < TURN_MS) return;
    c.turning = undefined;
    c.lane = t.lane;
    c.at = t.at;
    c.pose = to;
    c.back = !c.back;
    c.waited = 0;
    c.beeps = 0;
  }

  /** The way a car faces halfway through turning around, if there is room for it to stand that way. */
  private halfway(from: Pose, to: Pose): Dir {
    const dir: Dir = from.dir === 'left' || from.dir === 'right' ? 'down' : 'right';
    const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < this.map.width && y < this.map.height;
    const reach = grown(footprint(mid, dir), 24);
    return allTiles(this.map, reach, (x, y) => !inside(x, y) || !this.map.solid(x, y)) ? dir : OPPOSITE[from.dir];
  }

  // ------------------------------------------------------------------ coming and going
  private gone(c: Car, dt: number, view: Rect): boolean {
    const box = footprint(c.pose, c.pose.dir);
    if (hits(box, view)) {
      c.seen = true;
      c.unseenMs = 0;
      return false;
    }
    c.unseenMs += dt;
    return (c.seen && !hits(box, grown(view, GONE))) || c.unseenMs > LOST_MS;
  }

  /** Sends a car past the twins: it starts just out of sight on a drive that crosses the view. */
  private send(view: Rect, people: readonly Rect[]): void {
    const first = this.cars[0];
    if (this.cars.length >= MAX_CARS || first?.turning) return;
    const ways: { drive: number; back: boolean }[] = [];
    // a second car drives behind the first; on an empty street, any drive will do
    if (first) ways.push({ drive: first.drive, back: first.back });
    else this.drives.forEach((way, drive) => {
      // (the plain drive is close enough to its lanes to see whether it crosses the view)
      if (this.crosses(way, view)) ways.push({ drive, back: false }, { drive, back: true });
    });
    while (ways.length) {
      const { drive, back } = ways.splice(Math.floor(this.rand() * ways.length), 1)[0]!;
      const lane = this.lane(drive, back);
      const at = this.outOfSight(lane, view);
      if (at === undefined || (first && at > first.at - 60)) continue;
      const pose = lane[at]!;
      const box = grown(footprint(pose, pose.dir), 40);
      if (people.some((b) => hits(box, b)) || this.cars.some((o) => hits(box, footprint(o.pose, o.pose.dir)))) continue;
      const id = this.made++;
      const color = (Math.floor(this.rand() * (this.colors - 1)) + 1 + (first?.color ?? 0)) % this.colors;
      this.cars.push({ id, color, lane, at, speed: CAR_SPEED, pose, driven: 0, waited: 0, beeps: 0, drive, back, seen: false, unseenMs: 0 });
      return;
    }
  }

  /** Does a drive go through the view for a good stretch? */
  private crosses(way: readonly Pose[], view: Rect): boolean {
    let n = 0;
    for (const p of way) if (hits(footprint(p, p.dir), view) && ++n >= 40) return true;
    return false;
  }

  /** The last pose before a lane comes into view, or undefined if it starts inside it (or never comes in). */
  private outOfSight(lane: readonly Pose[], view: Rect): number | undefined {
    let i = lane.findIndex((p) => hits(footprint(p, p.dir), view));
    if (i < 0) return undefined;
    const near = grown(view, OUT_OF_SIGHT);
    while (i >= 0 && hits(footprint(lane[i]!, lane[i]!.dir), near)) i--;
    return i < 0 ? undefined : i;
  }
}
