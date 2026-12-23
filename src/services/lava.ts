/**
 * The floor is lava, at the playground: a hopping race against the clock, in plain TypeScript so
 * the rules are easy to test (tests/unit/lava.test.ts). The HUD scene draws it (src/ui/lava-hop.ts).
 *
 * It is all pretend: Ellie's stopwatch is running and nobody may touch the ground. A twin starts on
 * the picnic table and hops from spot to spot, always forward, to the slide:
 *  - picnic tables and posts never move, and are safe for as long as a twin likes;
 *  - a pile of bark chips holds for a moment and then sinks under the twin's feet;
 *  - tires bob: up for a while, a wobble as a warning, then under for a moment.
 * Landing on (or waiting too long on) something that has sunk is only "Hot, hot, hot!": the twin
 * bounces back to the last table or post, which costs a few seconds. When the time is up the lava
 * cools down and the round ends; there is no game over.
 *
 * With two players both twins race at the same time, each in their own lane with the same course
 * and the same bobbing tires. First to the slide wins. After a round that someone finished, the
 * next one gives a little less time.
 */
import type { Difficulty } from './difficulty';
import { hoopsKey } from './hoops';
import { seeded } from './horse-ride';
import { KEYS, keyButton } from './players';

export type SpotKind = 'table' | 'slide' | 'post' | 'bark' | 'tire';

/** Something to stand on. Rows go from 0 (far, at the top) to 2 (near, at the bottom). */
export interface LavaSpot {
  kind: SpotKind;
  row: number;
  /** For a tire: where in its bobbing it starts (ms), so they don't all sink together. */
  phase: number;
}

/** The course: a list of spots per column. Column 0 is the picnic table at the start, the last one the slide. */
export type Course = readonly (readonly LavaSpot[])[];

export const ROWS = 3;
/** Hops from the first table to the slide, and how often a picnic table comes along. */
export const HOPS = 24;
export const TABLE_EVERY = 8;

/** How long a hop takes (ms). A press in its second half is kept for the landing. */
export const HOP_MS = 300;
/** A pile of bark chips sinks this long after a twin lands on it; it shakes for the second half of that. */
export const BARK_MS = 2600;
/** A tire's bobbing (ms): up (the last part wobbling), then under. Under is always shorter than BARK_MS. */
export const TIRE_UP_MS = 2400;
export const TIRE_WOBBLE_MS = 600;
export const TIRE_DOWN_MS = 1100;
/** Bouncing back from the lava takes this long (ms). */
export const HOT_MS = 1100;
/** "3, 2, 1" before the clock starts (ms). */
export const READY_MS = 2400;
/** The time for the first round, what each next round takes off, and the least it can be (ms). */
export const TIME_START = 45_000;
export const TIME_STEP = 4_000;
export const TIME_MIN = 29_000;
/** The longest step the game takes at once (ms), so a slow frame can't skip past a sinking tire. */
export const MAX_STEP_MS = 34;

/** What each level changes: the clock, and how long bark chips hold. They always hold until any tire is back up. */
export const LEVELS: Record<Difficulty, { start: number; step: number; min: number; bark: number }> = {
  easy: { start: 65_000, step: 4_000, min: 45_000, bark: 4000 },
  medium: { start: TIME_START, step: TIME_STEP, min: TIME_MIN, bark: BARK_MS },
  hard: { start: 34_000, step: 2_000, min: 27_000, bark: 2100 },
};

/** The time for a round (ms). `level` counts the rounds somebody finished, from 1. */
export function timeFor(level: number, difficulty: Difficulty = 'medium'): number {
  const { start, step, min } = LEVELS[difficulty];
  return Math.max(min, start - step * (level - 1));
}

/** Tables and posts: safe to stand on, and where a twin bounces back to. */
export function isSteady(kind: SpotKind): boolean {
  return kind === 'table' || kind === 'slide' || kind === 'post';
}

/** The big things in the middle of the course, which every row can reach and be reached from. */
function isWide(kind: SpotKind): boolean {
  return kind === 'table' || kind === 'slide';
}

/** Can a twin hop from one spot to another in the next column? One row up or down at most, except at a table or the slide. */
export function canReach(from: LavaSpot, to: LavaSpot): boolean {
  return isWide(from.kind) || isWide(to.kind) || Math.abs(from.row - to.row) <= 1;
}

export type TireState = 'up' | 'wobble' | 'down';

/** What a tire is doing at a time in the round (ms). */
export function tireAt(spot: LavaSpot, now: number): TireState {
  const t = (now + spot.phase) % (TIRE_UP_MS + TIRE_DOWN_MS);
  if (t >= TIRE_UP_MS) return 'down';
  return t >= TIRE_UP_MS - TIRE_WOBBLE_MS ? 'wobble' : 'up';
}

/**
 * Lay out a course from a seed. Every spot leads on to another one, every spot can be got to, and a
 * tire always has something that isn't a tire after it, so nobody is ever stuck on a sinking tire.
 */
export function makeCourse(seed: number): Course {
  const rand = seeded(seed);
  const course: LavaSpot[][] = [[{ kind: 'table', row: 1, phase: 0 }]];
  for (let c = 1; c < HOPS; c++) {
    if (c % TABLE_EVERY === 0) {
      course.push([{ kind: 'table', row: 1, phase: 0 }]);
      continue;
    }
    const before = course[c - 1]!;
    let spots = randomColumn(rand);
    for (let tries = 0; tries < 60 && !follows(before, spots); tries++) spots = randomColumn(rand);
    // (never seen, but then posts all the way across always work)
    if (!follows(before, spots)) spots = [0, 1, 2].map((row) => ({ kind: 'post', row, phase: 0 }));
    course.push(spots);
  }
  course.push([{ kind: 'slide', row: 1, phase: 0 }]);
  return course;
}

function randomColumn(rand: () => number): LavaSpot[] {
  const rows = [0, 1, 2];
  if (rand() < 0.75) rows.splice(Math.floor(rand() * ROWS), 1); // mostly two spots, sometimes three
  return rows.map((row) => {
    const r = rand();
    const kind = r < 0.24 ? 'post' : r < 0.62 ? 'bark' : 'tire';
    return { kind, row, phase: Math.floor(rand() * (TIRE_UP_MS + TIRE_DOWN_MS)) };
  });
}

function follows(before: readonly LavaSpot[], next: readonly LavaSpot[]): boolean {
  return before.every((a) => next.some((b) => canReach(a, b) && (a.kind !== 'tire' || b.kind !== 'tire')))
    && next.every((b) => before.some((a) => canReach(a, b)));
}

/** Which way to hop: up a row, straight on, or down a row (always one column forward). */
export type HopDir = -1 | 0 | 1;

/** One twin on the course. */
export interface Runner {
  /** The twin (0 or 1). */
  twin: number;
  col: number;
  spot: LavaSpot;
  /** How long they have stood here (ms). */
  stoodMs: number;
  /** On the way to the next column, `t` ms into the hop. */
  hop?: { to: LavaSpot; t: number; next?: HopDir };
  /** Bouncing back from the lava, `t` ms in; `from` is where it was hot. */
  hot?: { fromCol: number; from: LavaSpot; t: number };
  /** The last table or post they stood on. */
  safe: { col: number; spot: LavaSpot };
  /** How many times it was hot. */
  splashes: number;
  /** When they got to the slide (ms since "Go!"). */
  finishedAt?: number;
}

/** Something that happened, for the screen's words and the sounds. `twin` is who. */
export type LavaEvent =
  | { kind: 'count'; n: number }
  | { kind: 'go' }
  | { kind: 'hop'; twin: number }
  | { kind: 'hot'; twin: number }
  | { kind: 'finish'; twin: number }
  | { kind: 'over' };

export type LavaPhase = 'ready' | 'playing' | 'over';

/** One round, with one or two twins on the course at once. */
export class LavaGame {
  phase: LavaPhase = 'ready';
  /** Goes up after a round someone finished. */
  level = 1;
  course: Course;
  runners: Runner[] = [];
  /** Time since "Go!" (ms), and what is left of "3, 2, 1". */
  now = 0;
  readyMs = READY_MS;

  /** `twins` are twin numbers (0 or 1), one lane each. `seed` picks the course. */
  constructor(readonly twins: readonly number[], private seed = 1, public difficulty: Difficulty = 'medium') {
    if (!twins.length) throw new Error('LavaGame needs at least one twin');
    this.course = makeCourse(seed);
    this.lineUp();
  }

  get timeLimit(): number {
    return timeFor(this.level, this.difficulty);
  }

  get timeLeft(): number {
    return Math.max(0, this.timeLimit - this.now);
  }

  runner(twin: number): Runner | undefined {
    return this.runners.find((r) => r.twin === twin);
  }

  /** The spots this twin can hop to next. */
  options(twin: number): LavaSpot[] {
    const r = this.runner(twin);
    if (!r || r.finishedAt !== undefined) return [];
    return (this.course[r.col + 1] ?? []).filter((s) => canReach(r.spot, s));
  }

  /**
   * Hop forward. Straight on with nothing there picks the best spot next to it, so one button is
   * enough to play; up or down with nothing there does nothing. Returns whether the press counted.
   */
  hop(twin: number, dir: HopDir): boolean {
    const r = this.runner(twin);
    if (this.phase !== 'playing' || !r || r.hot) return false;
    if (r.hop) {
      if (r.hop.t < HOP_MS / 2) return false;
      r.hop.next = dir;
      return true;
    }
    const to = this.pick(twin, r, dir);
    return !!to && this.hopTo(twin, to);
  }

  /** Hop to one of the `options` (a tap on the screen). */
  hopTo(twin: number, to: LavaSpot): boolean {
    const r = this.runner(twin);
    if (this.phase !== 'playing' || !r || r.hot || r.hop || !this.options(twin).includes(to)) return false;
    r.hop = { to, t: 0 };
    return true;
  }

  private pick(twin: number, r: Runner, dir: HopDir): LavaSpot | undefined {
    const options = this.options(twin);
    const wide = options.find((s) => isWide(s.kind));
    if (wide) return wide; // the only thing there: any direction gets to it
    const exact = options.find((s) => s.row === r.spot.row + dir);
    if (exact || dir !== 0) return exact;
    return options.find((s) => !this.sunk(s)) ?? options[0];
  }

  private sunk(s: LavaSpot): boolean {
    return s.kind === 'tire' && tireAt(s, this.now) === 'down';
  }

  /** Move time on by `ms` and return what happened. */
  step(ms: number): LavaEvent[] {
    const events: LavaEvent[] = [];
    let left = Math.max(0, ms);
    while (left > 0 && this.phase !== 'over') {
      const dt = Math.min(MAX_STEP_MS, left);
      left -= dt;
      if (this.phase === 'ready') this.countDown(dt, events);
      else this.stepOnce(dt, events);
    }
    return events;
  }

  /** The number showing before the start: 3, 2, 1. */
  get count(): number {
    return Math.ceil((this.readyMs / READY_MS) * 3);
  }

  private countDown(dt: number, events: LavaEvent[]): void {
    const before = this.count;
    this.readyMs = Math.max(0, this.readyMs - dt);
    if (this.readyMs === 0) {
      this.phase = 'playing';
      events.push({ kind: 'go' });
    } else if (this.count !== before) events.push({ kind: 'count', n: this.count });
  }

  private stepOnce(dt: number, events: LavaEvent[]): void {
    this.now += dt;
    for (const r of this.runners) this.stepRunner(r, dt, events);
    if (this.timeLeft === 0 || this.runners.every((r) => r.finishedAt !== undefined)) {
      this.phase = 'over';
      events.push({ kind: 'over' });
    }
  }

  private stepRunner(r: Runner, dt: number, events: LavaEvent[]): void {
    if (r.finishedAt !== undefined) return;
    if (r.hot) {
      r.hot.t += dt;
      if (r.hot.t >= HOT_MS) r.hot = undefined;
      return;
    }
    if (r.hop) {
      if (r.hop.t === 0) events.push({ kind: 'hop', twin: r.twin });
      r.hop.t += dt;
      if (r.hop.t < HOP_MS) return;
      const { to, next } = r.hop;
      r.hop = undefined;
      r.col++;
      r.spot = to;
      r.stoodMs = 0;
      if (this.sunk(to)) return this.tooHot(r, events);
      if (isSteady(to.kind)) r.safe = { col: r.col, spot: to };
      if (to.kind === 'slide') {
        r.finishedAt = this.now;
        events.push({ kind: 'finish', twin: r.twin });
      } else if (next !== undefined) this.hop(r.twin, next);
      return;
    }
    r.stoodMs += dt;
    if (this.sunk(r.spot) || (r.spot.kind === 'bark' && r.stoodMs >= LEVELS[this.difficulty].bark)) this.tooHot(r, events);
  }

  private tooHot(r: Runner, events: LavaEvent[]): void {
    r.hot = { fromCol: r.col, from: r.spot, t: 0 };
    r.splashes++;
    r.col = r.safe.col;
    r.spot = r.safe.spot;
    r.stoodMs = 0;
    events.push({ kind: 'hot', twin: r.twin });
  }

  /** Did anyone make it to the slide? */
  get madeIt(): boolean {
    return this.runners.some((r) => r.finishedAt !== undefined);
  }

  /** A new round on a new course, with less time if someone made it. Another difficulty starts over at its first round. */
  again(seed = this.seed + 1, difficulty = this.difficulty): void {
    if (difficulty !== this.difficulty) this.level = 1;
    else if (this.madeIt) this.level++;
    this.difficulty = difficulty;
    this.seed = seed;
    this.course = makeCourse(seed);
    this.lineUp();
  }

  private lineUp(): void {
    const start = this.course[0]![0]!;
    this.runners = this.twins.map((twin) => ({ twin, col: 0, spot: start, stoodMs: 0, safe: { col: 0, spot: start }, splashes: 0 }));
    this.now = 0;
    this.readyMs = READY_MS;
    this.phase = 'ready';
  }

  /** The twins in front: first to the slide, or else the farthest along. Both, when it's a tie. */
  get leaders(): number[] {
    // (anyone at the slide is ahead of anyone who isn't, even when they landed on the last tick)
    const score = (r: Runner) => (r.finishedAt !== undefined ? 1_000_000 - r.finishedAt : r.col);
    const best = Math.max(...this.runners.map(score));
    return this.runners.filter((r) => score(r) === best).map((r) => r.twin);
  }
}

/** The line shown when a round ends. `names` are the twins' names by twin number. */
export function roundMessage(game: LavaGame, names: readonly string[]): string {
  if (game.runners.length === 1) {
    const r = game.runners[0]!;
    const name = names[r.twin]!;
    if (r.finishedAt === undefined) return `Time's up! The lava cooled down. Good hopping, ${name}!`;
    return r.splashes === 0 ? `Not one hot foot! Amazing, ${name}!` : `You made it to the slide, ${name}!`;
  }
  const top = game.leaders;
  if (top.length > 1) return "It's a tie! Great hopping, both of you!";
  const name = names[top[0]!]!;
  return game.madeIt ? `${name} got to the slide first! Great race!` : `Time's up! ${name} hopped the farthest!`;
}

/** How one twin did: their time at the slide, or how many hops they made. */
export function result(r: Runner): string {
  if (r.finishedAt !== undefined) return `${(r.finishedAt / 1000).toFixed(1)} seconds`;
  return `${r.col} hop${r.col === 1 ? '' : 's'}`;
}

/** One press: hop, or leave. `player` is 0 or 1 (with one player always 0). */
export type LavaPress = { player: 0 | 1; dir: HopDir } | 'quit';

/**
 * Keyboard keys. Right (or Action, or Jump) hops straight on, Up and Down hop forward and up or
 * down. With two players each has their half of the keyboard, as in the neighborhood
 * (services/players.ts). Esc, P or Backspace leaves.
 */
export function lavaKey(e: { key: string; code: string }, players: 1 | 2): LavaPress | undefined {
  if (hoopsKey(e.key) === 'quit') return 'quit';
  const layouts = players === 2 ? [KEYS.p1, KEYS.p2] : [KEYS.one];
  for (const [i, keys] of layouts.entries()) {
    const has = (codes: readonly string[]) => codes.includes(e.code);
    const player = i as 0 | 1;
    if (has(keys.up)) return { player, dir: -1 };
    if (has(keys.down)) return { player, dir: 1 };
    const button = keyButton(keys, e.code);
    if (has(keys.right) || button === 'action' || button === 'jump') return { player, dir: 0 };
  }
  return undefined;
}

/** Which way a controller's stick or d-pad is pushed, or undefined when it is resting (or pushed back). */
export function stickDir(x: number, y: number): HopDir | undefined {
  if (Math.abs(y) > 0.5) return y < 0 ? -1 : 1;
  return x > 0.5 ? 0 : undefined;
}

/** Is a twin's feet at this place (px) inside the playground (its box on the map)? */
export function inPlayground(box: { x: number; y: number; width: number; height: number }, x: number, y: number): boolean {
  return x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height;
}
