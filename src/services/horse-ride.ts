/**
 * The horse ride in the pasture by the dead end, in plain TypeScript so the rules are easy to test
 * (tests/unit/horse-ride.test.ts). The HUD scene draws it (src/ui/riding-trail.ts).
 *
 * A twin goes through the pasture gate, walks up to a horse and presses Action to saddle up. The
 * horse trots along a short trail through the field on its own, seen from the side. Action (or a
 * tap anywhere) makes it hop. Logs lie across the trail: hop them for a clean jump. Bumping a log
 * is gentle: the horse stops ("Whoa!"), steps over it, and trots on. Apples lie in the grass (the
 * horse munches them as it trots by, so don't hop there) and hang from low branches (hop to reach
 * them). The score is apples. With two players each twin rides their own horse, taking turns on
 * the same trail, and the most apples wins; a tie is a tie. Nobody gets hurt, there is no game
 * over, and "Play again" lays out a new trail.
 *
 * Distances are in points along the trail (the HUD's 640 x 360 view), heights in points above
 * the grass.
 */
import type { Difficulty } from './difficulty';
export { shootingOrder as ridingOrder, hoopsKey as rideKey, type HoopsInput as RideInput } from './hoops';

/** How fast the horse trots (points a second). */
export const SPEED = 150;
/** What each level changes: how fast the horse trots. The trail and the apples stay the same. */
export const LEVELS: Record<Difficulty, { speed: number }> = { easy: { speed: 115 }, medium: { speed: SPEED }, hard: { speed: 195 } };
/** The trail's length (points): about 20 seconds of trotting. */
export const TRAIL_LENGTH = 3000;
/** The first and last stretch of the trail stay empty: time to get ready, and to see the finish. */
export const START_CLEAR = 360;
export const END_CLEAR = 260;

/** A hop: how long it lasts (ms) and how high the horse gets (points). */
export const HOP_MS = 800;
export const HOP_HEIGHT = 64;
/** A log is this wide (points, either side of its middle) and the horse clears it above this height. */
export const LOG_HALF = 14;
export const LOG_CLEAR = 24;
/** After bumping a log the horse stands still this long, then steps over it. */
export const BUMP_MS = 1000;
/** An apple is picked up within this distance (points) along the trail. */
export const APPLE_REACH = 20;
/** A hanging apple's height; the horse reaches it above HIGH_REACH. Grass apples need the horse below LOW_REACH. */
export const HIGH_APPLE = 58;
export const HIGH_REACH = 36;
export const LOW_REACH = 20;
/** The longest step the game takes at once (ms), so a slow frame can't skip past a log. */
export const MAX_STEP_MS = 50;

export type ItemKind = 'log' | 'apple' | 'high-apple';

export interface Item {
  kind: ItemKind;
  /** Where along the trail (points). */
  x: number;
}

/** A small seeded random number generator (mulberry32), so both twins ride the same trail. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How far apart (points) the trail's little stretches are. A hop covers SPEED * HOP_MS / 1000 = 120. */
export const STRETCH = 270;

/**
 * Lay out a trail from a seed: one little stretch after another, each one of
 *  - a log with an apple hanging over it (hop it and grab the apple),
 *  - a row of three apples in the grass (keep trotting and munch them),
 *  - two hanging apples in a row (hop, hop),
 *  - a log, then apples in the grass after it.
 * Items are in order along the trail.
 */
export function makeTrail(seed: number): Item[] {
  const rand = seeded(seed);
  const items: Item[] = [];
  let last = -1;
  for (let x = START_CLEAR; x <= TRAIL_LENGTH - END_CLEAR - STRETCH + 60; x += STRETCH) {
    let pick = Math.floor(rand() * 4);
    if (pick === last) pick = (pick + 1) % 4; // never the same stretch twice in a row
    last = pick;
    if (pick === 0) items.push({ kind: 'log', x }, { kind: 'high-apple', x });
    else if (pick === 1) items.push({ kind: 'apple', x: x - 40 }, { kind: 'apple', x }, { kind: 'apple', x: x + 40 });
    else if (pick === 2) items.push({ kind: 'high-apple', x: x - 60 }, { kind: 'high-apple', x: x + 80 });
    else items.push({ kind: 'log', x: x - 50 }, { kind: 'apple', x: x + 70 }, { kind: 'apple', x: x + 110 });
  }
  return items;
}

/** The most apples a trail has. */
export function applesOn(trail: readonly Item[]): number {
  return trail.filter((i) => i.kind !== 'log').length;
}

/** Height (points) of a hop `ms` milliseconds after it started: a smooth arc, 0 before and after. */
export function hopHeight(ms: number): number {
  if (ms <= 0 || ms >= HOP_MS) return 0;
  const t = ms / HOP_MS;
  return 4 * HOP_HEIGHT * t * (1 - t);
}

/** Something that happened on the trail, for the screen's words and the sounds. */
export type RideEvent =
  | { kind: 'hop' }
  | { kind: 'apple'; item: number }
  | { kind: 'jump'; item: number }
  | { kind: 'bump'; item: number }
  | { kind: 'finish' };

/** What the screen says for each thing that happens. */
export function rideWords(e: RideEvent): string {
  if (e.kind === 'apple') return 'Crunch! +1 apple';
  if (e.kind === 'jump') return 'Nice jump!';
  if (e.kind === 'bump') return 'Whoa! Easy there...';
  if (e.kind === 'finish') return 'Great ride!';
  return '';
}

export type RidePhase = 'riding' | 'finished' | 'over';

/** One round: who rides in what order, where the horse is, apples so far. */
export class RideGame {
  phase: RidePhase = 'riding';
  /** Index into `riders` of whoever is riding now. */
  turn = 0;
  trail: Item[];
  /** How far along the trail the horse is (points). */
  x = 0;
  /** Milliseconds into the current hop, or -1 on the ground. */
  hopMs = -1;
  /** Milliseconds left standing still after a bump. */
  bumpMs = 0;
  /** Trail items this rider has dealt with: apples picked, logs jumped or bumped. */
  done = new Set<number>();
  /** Apples, one total per rider (same order as `riders`). */
  scores: number[];
  /** Clean jumps, one total per rider. */
  jumps: number[];

  /** `riders` are twin numbers (0 or 1), in the order they ride. `seed` picks the trail. */
  constructor(readonly riders: readonly number[], private seed = 1, public difficulty: Difficulty = 'medium') {
    if (!riders.length) throw new Error('RideGame needs at least one rider');
    this.trail = makeTrail(seed);
    this.scores = riders.map(() => 0);
    this.jumps = riders.map(() => 0);
  }

  /** The twin riding now. */
  get rider(): number {
    return this.riders[this.turn]!;
  }

  /** The horse's height above the grass (points). */
  get height(): number {
    return this.hopMs < 0 ? 0 : hopHeight(this.hopMs);
  }

  /** Whether the horse is standing at a log it bumped. */
  get stopped(): boolean {
    return this.bumpMs > 0;
  }

  /** Hop, if the horse is trotting on the ground. Returns whether it hopped. */
  hop(): boolean {
    if (this.phase !== 'riding' || this.hopMs >= 0 || this.bumpMs > 0) return false;
    this.hopMs = 0;
    return true;
  }

  /** Move time on by `ms` and return what happened. */
  step(ms: number): RideEvent[] {
    const events: RideEvent[] = [];
    let left = Math.max(0, ms);
    while (left > 0 && this.phase === 'riding') {
      const dt = Math.min(MAX_STEP_MS, left);
      left -= dt;
      this.stepOnce(dt, events);
    }
    return events;
  }

  private stepOnce(dt: number, events: RideEvent[]): void {
    if (this.bumpMs > 0) {
      this.bumpMs = Math.max(0, this.bumpMs - dt);
      return; // standing still; the log is already marked, so the horse steps over it after
    }
    this.x += (LEVELS[this.difficulty].speed * dt) / 1000;
    if (this.hopMs >= 0) {
      this.hopMs += dt;
      if (this.hopMs >= HOP_MS) this.hopMs = -1;
    }
    const h = this.height;
    this.trail.forEach((item, i) => {
      if (this.done.has(i)) return;
      const d = Math.abs(item.x - this.x);
      if (item.kind === 'log') {
        if (d <= LOG_HALF && h < LOG_CLEAR) {
          // bumped: stop at the log, land, and step over it after a moment
          this.done.add(i);
          this.hopMs = -1;
          this.bumpMs = BUMP_MS;
          events.push({ kind: 'bump', item: i });
        } else if (this.x > item.x + LOG_HALF) {
          this.done.add(i);
          this.jumps[this.turn]!++;
          events.push({ kind: 'jump', item: i });
        }
        return;
      }
      if (d > APPLE_REACH) return;
      const reach = item.kind === 'high-apple' ? h >= HIGH_REACH : h < LOW_REACH;
      if (!reach) return;
      this.done.add(i);
      this.scores[this.turn]!++;
      events.push({ kind: 'apple', item: i });
    });
    if (this.x >= TRAIL_LENGTH) {
      this.x = TRAIL_LENGTH;
      this.hopMs = -1;
      this.phase = 'finished';
      events.push({ kind: 'finish' });
    }
  }

  /** After a rider finishes: the next twin rides the same trail, or the round is over. */
  next(): void {
    if (this.phase !== 'finished') return;
    if (this.turn + 1 < this.riders.length) {
      this.turn++;
      this.resetHorse();
      this.phase = 'riding';
      return;
    }
    this.phase = 'over';
  }

  /** Start a new round with the same riders, on a new trail (and another level if one is given). */
  again(seed = this.seed + 1, difficulty = this.difficulty): void {
    this.difficulty = difficulty;
    this.seed = seed;
    this.trail = makeTrail(seed);
    this.turn = 0;
    this.scores = this.riders.map(() => 0);
    this.jumps = this.riders.map(() => 0);
    this.resetHorse();
    this.phase = 'riding';
  }

  private resetHorse(): void {
    this.x = 0;
    this.hopMs = -1;
    this.bumpMs = 0;
    this.done = new Set();
  }

  /** Which riders (indexes into `riders`) have the most apples: one winner, or everyone tied. */
  get leaders(): number[] {
    const best = Math.max(...this.scores);
    return this.scores.flatMap((s, i) => (s === best ? [i] : []));
  }
}

/** "3 apples" / "1 apple". */
export function apples(n: number): string {
  return `${n} apple${n === 1 ? '' : 's'}`;
}

/** The line shown when a round ends. `names` are the riders' names in riding order. */
export function roundMessage(game: RideGame, names: readonly string[]): string {
  if (game.riders.length === 1) {
    const n = game.scores[0]!;
    if (n === applesOn(game.trail)) return `Every apple! What a ride, ${names[0]}!`;
    if (n === 0) return `Nice riding, ${names[0]}! Try for some apples?`;
    return `${names[0]} and the horse found ${apples(n)}!`;
  }
  const top = game.leaders;
  if (top.length > 1) return "It's a tie! Great riding, both of you!";
  return `${names[top[0]!]} wins this round! Great riding!`;
}

// ---------------------------------------------------------------- the horses on the map
/** How close (px, a twin's feet to a horse's feet) Action saddles up. */
export const HORSE_REACH = 110;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Whether a twin's feet at (x, y) are inside the pasture. Over the fence a twin talks to the
 * horses; inside (through the gate) Action saddles one up. `pad` lets the feet be a little past
 * the edge (the twin is standing by the fence on the inside).
 */
export function inPasture(area: Rect, x: number, y: number, pad = 16): boolean {
  return x >= area.x - pad && x <= area.x + area.width + pad && y >= area.y - pad && y <= area.y + area.height + pad;
}

/** The two horses in the pasture (their spritesheet keys): the bay with the blaze and the grey. */
export const HORSES = ['horse', 'horse2'] as const;
export type HorseKey = (typeof HORSES)[number];

/** Whether a sprite key is one of the horses. */
export function isHorse(key: string): key is HorseKey {
  return (HORSES as readonly string[]).includes(key);
}

/**
 * The horse for each turn: whoever saddled up rides the horse they walked up to, and with two
 * players the other twin rides the other horse. One horse each.
 */
export function ridingHorses(saddled: HorseKey, riders: number): HorseKey[] {
  const other = HORSES.find((h) => h !== saddled)!;
  return Array.from({ length: riders }, (_, i) => (i === 0 ? saddled : other));
}
