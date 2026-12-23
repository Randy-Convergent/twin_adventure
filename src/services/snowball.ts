/**
 * The snowball fight, in plain TypeScript so the rules are easy to test (tests/unit/snowball.test.ts).
 * The HUD scene draws it (src/ui/snowball-fight.ts).
 *
 * The twins are one team behind their snow wall. Across the yard, family and friends pop up from
 * behind five more walls. A snowball that lands on someone who is up gives them a hat of soft snow,
 * and they giggle and sink back down. Give out enough snowy hats before the time is up and it's
 * time for hot cocoa; the next round then asks for a few more.
 *
 * The others lob snowballs back, slowly and one at a time per twin. Ducking lets one fly over. A
 * twin who is hit wears the snowy hat for a moment and giggles too much to throw. That is all that
 * happens: nobody is hurt, nobody is out, and no hats are taken away.
 */
import type { Difficulty } from './difficulty';
import { seeded } from './horse-ride';
import { hoopsKey } from './hoops';
import { KEYS, keyButton } from './players';
import type { Spot } from './scenarios';

/** Where the snow fort stands on the map: the open snow between the basketball court and the creek. */
export const FORT_SPOT: Spot = { marker: 'clue_ball', dx: 9, dy: -3 };
/** How close (px, from a twin's feet) to the foot of the fort Action starts the game. */
export const FORT_REACH = 130;

/** Snow walls across the yard, from left to right. */
export const SPOTS = 5;
/** Who pops up, by their id in content/family.json. */
export const FRIENDS = ['friend3', 'friend1', 'parent', 'friend2', 'parent2'] as const;
export type Friend = (typeof FRIENDS)[number];

/** One round (ms), and the "3, 2, 1" before it (ms a number). */
export const ROUND_MS = 45_000;
export const COUNT_MS = 700;
/** A twin's snowball takes this long to cross the yard, and the next one this long to pack. */
export const THROW_MS = 380;
export const PACK_MS = 420;
/** A snowball lobbed back is much slower, so there is time to duck. */
export const LOB_MS = 1500;
/** One duck lasts this long. */
export const DUCK_MS = 1000;
/** How long someone giggles under a snowy hat: the others across the yard, and a twin. */
export const GIGGLE_MS = 1100;
export const TWIN_GIGGLE_MS = 1300;
/** Popping up and sinking down take this long; a snowball counts during both. */
export const RISE_MS = 200;
/** Someone who throws does it this long after popping up, with an arm full of snow for all to see. */
export const LOB_AFTER_MS = 1200;
/** Nobody throws back in the first seconds of the first round. */
export const QUIET_MS = 6000;

/**
 * What each level changes: how many more hats the first round asks for, how much longer friends stay up (ms) and the least
 * that gets, how long a snowball lobbed back takes (ms), and how often they throw one (times the usual).
 */
export const LEVELS: Record<Difficulty, { hats: number; stay: number; least: number; lob: number; throws: number }> = {
  easy: { hats: -2, stay: 800, least: 2800, lob: 1900, throws: 0.5 },
  medium: { hats: 0, stay: 0, least: 2000, lob: LOB_MS, throws: 1 },
  hard: { hats: 0, stay: -450, least: 1700, lob: 1150, throws: 1.3 },
};

/** How many snowy hats a round asks for: a few more each time, and half as many again with two twins throwing. */
export function goalFor(level: number, twins: number, difficulty: Difficulty = 'medium'): number {
  const one = LEVELS[difficulty].hats + 8 + 2 * (Math.min(level, 4) - 1);
  return twins > 1 ? one * 1.5 : one;
}

/** How long someone stays up (ms): a little shorter each round, and never too quick. */
export function upFor(level: number, difficulty: Difficulty = 'medium'): number {
  const { stay, least } = LEVELS[difficulty];
  return Math.max(least, 2750 + stay - 150 * level);
}

export interface Popped {
  who: Friend;
  spot: number;
  /** How long they have been up, and when they sink down by themselves (ms). */
  t: number;
  stay: number;
  /** They mean to throw a snowball at this twin (0 or 1). */
  target?: number;
  /** Since when (ms) they have been giggling under a snowy hat. */
  snowy?: number;
}

export interface Ball {
  /** Who it flies to: a wall across the yard, or a twin. */
  to: { spot: number } | { twin: number };
  from: { spot: number } | { twin: number };
  t: number;
  flight: number;
}

export interface Thrower {
  twin: number;
  /** The wall the keyboard and controllers aim at. */
  aim: number;
  /** ms until: the next snowball is packed, the duck is over, the giggles stop. */
  packing: number;
  ducking: number;
  giggling: number;
  /** A throw asked for while the snowball was still being packed. */
  next?: number;
}

export type SnowballEvent =
  | { kind: 'count'; n: number }
  | { kind: 'go' }
  | { kind: 'throw'; twin: number; spot: number }
  | { kind: 'hat'; twin: number; spot: number; who: Friend }
  | { kind: 'miss'; spot: number }
  | { kind: 'lob'; spot: number; twin: number }
  | { kind: 'dodge'; twin: number }
  | { kind: 'splat'; twin: number }
  | { kind: 'over' };

export class SnowballGame {
  phase: 'count' | 'playing' | 'over' = 'count';
  level = 1;
  hats = 0;
  /** Snowballs the twins ducked under, and snowy hats they got themselves. */
  dodged = 0;
  splats = 0;
  timeLeft = ROUND_MS;
  count = 3;
  up: Popped[] = [];
  balls: Ball[] = [];
  readonly throwers: Thrower[];
  private countT = 0;
  private events: SnowballEvent[] = [];
  /** ms until each empty place across the yard sends someone up. */
  private gaps: number[] = [];
  private random: () => number;

  constructor(readonly twins: readonly number[], seed: number, public difficulty: Difficulty = 'medium') {
    this.throwers = twins.map((twin) => ({ twin, aim: 2, packing: 0, ducking: 0, giggling: 0 }));
    this.random = seeded(seed);
    this.reset();
  }

  get goal(): number {
    return goalFor(this.level, this.twins.length, this.difficulty);
  }

  get won(): boolean {
    return this.hats >= this.goal;
  }

  thrower(twin: number): Thrower | undefined {
    return this.throwers.find((t) => t.twin === twin);
  }

  /** Another round: a harder one after a win, the same one otherwise, and the first one of another difficulty. */
  again(seed: number, difficulty = this.difficulty): void {
    if (difficulty !== this.difficulty) this.level = 1;
    else if (this.won) this.level += 1;
    this.difficulty = difficulty;
    this.random = seeded(seed);
    this.reset();
  }

  /** Move the aim one wall left or right. */
  aim(twin: number, dir: -1 | 1): void {
    const t = this.thrower(twin);
    if (t) t.aim = Math.min(SPOTS - 1, Math.max(0, t.aim + dir));
  }

  /** Throw at a wall (the one aimed at, if none is given). Throwing stands a ducking twin up again. */
  throwAt(twin: number, spot?: number): void {
    const t = this.thrower(twin);
    if (!t || this.phase !== 'playing' || t.giggling > 0) return;
    t.aim = spot ?? t.aim;
    t.ducking = 0;
    if (t.packing > 0) {
      t.next = t.aim;
      return;
    }
    t.packing = PACK_MS;
    this.balls.push({ from: { twin }, to: { spot: t.aim }, t: 0, flight: THROW_MS });
    this.events.push({ kind: 'throw', twin, spot: t.aim });
  }

  duck(twin: number): void {
    const t = this.thrower(twin);
    if (!t || this.phase !== 'playing' || t.giggling > 0) return;
    t.ducking = DUCK_MS;
    t.next = undefined;
  }

  /** Is a snowball on its way to this twin? */
  incoming(twin: number): boolean {
    return this.balls.some((b) => 'twin' in b.to && b.to.twin === twin);
  }

  /**
   * Which twin throws when the screen is tapped: with two, the one on that side of the yard
   * (`side` 0 left, 1 right), or her sister while she can't.
   */
  tapThrower(side: 0 | 1): number {
    const mine = this.throwers[side] ?? this.throwers[0]!;
    const other = this.throwers.find((t) => t !== mine);
    const ready = (t: Thrower) => t.giggling <= 0 && t.packing <= 0;
    return !ready(mine) && other && ready(other) ? other.twin : mine.twin;
  }

  /** Move everything on, in small steps so a slow frame changes nothing. Returns what happened since the last call. */
  step(ms: number): SnowballEvent[] {
    for (let left = Math.min(ms, 500); left > 0 && this.phase !== 'over'; left -= 25) this.tick(Math.min(left, 25));
    const out = this.events;
    this.events = [];
    return out;
  }

  // ------------------------------------------------------------------
  private reset(): void {
    this.phase = 'count';
    this.count = 3;
    this.countT = 0;
    this.hats = this.dodged = this.splats = 0;
    this.timeLeft = ROUND_MS;
    this.up = [];
    this.balls = [];
    this.events = [];
    for (const t of this.throwers) Object.assign(t, { aim: 2, packing: 0, ducking: 0, giggling: 0, next: undefined });
    // someone pops up soon after "Go!", the others a little later
    this.gaps = Array.from({ length: this.twins.length > 1 ? 3 : 2 }, (_, i) => 200 + i * 900);
  }

  private tick(ms: number): void {
    if (this.phase === 'count') {
      this.countT += ms;
      if (this.countT < COUNT_MS) return;
      this.countT = 0;
      this.count -= 1;
      if (this.count > 0) this.events.push({ kind: 'count', n: this.count });
      else {
        this.phase = 'playing';
        this.events.push({ kind: 'go' });
      }
      return;
    }
    this.timeLeft = Math.max(0, this.timeLeft - ms);
    for (const t of this.throwers) {
      t.packing = Math.max(0, t.packing - ms);
      t.ducking = Math.max(0, t.ducking - ms);
      t.giggling = Math.max(0, t.giggling - ms);
      if (t.next !== undefined && !t.packing) {
        const spot = t.next;
        t.next = undefined;
        this.throwAt(t.twin, spot);
      }
    }
    this.fly(ms);
    this.popUp(ms);
    if (this.won || this.timeLeft <= 0) {
      this.phase = 'over';
      this.balls = [];
      this.events.push({ kind: 'over' });
    }
  }

  private fly(ms: number): void {
    for (const b of this.balls) b.t += ms;
    const landed = this.balls.filter((b) => b.t >= b.flight);
    this.balls = this.balls.filter((b) => b.t < b.flight);
    for (const { to, from } of landed) {
      if ('twin' in to) {
        const t = this.thrower(to.twin)!;
        if (t.ducking > 0) {
          this.dodged += 1;
          this.events.push({ kind: 'dodge', twin: to.twin });
        } else {
          this.splats += 1;
          t.giggling = TWIN_GIGGLE_MS;
          t.next = undefined;
          this.events.push({ kind: 'splat', twin: to.twin });
        }
        continue;
      }
      const p = this.up.find((x) => x.spot === to.spot && x.snowy === undefined);
      if (p && 'twin' in from) {
        p.snowy = 0;
        this.hats += 1;
        this.events.push({ kind: 'hat', twin: from.twin, spot: to.spot, who: p.who });
      } else this.events.push({ kind: 'miss', spot: to.spot });
    }
  }

  private popUp(ms: number): void {
    for (const p of this.up) {
      const before = p.t;
      p.t += ms;
      if (p.snowy !== undefined) p.snowy += ms;
      else if (p.target !== undefined && before < LOB_AFTER_MS && p.t >= LOB_AFTER_MS && !this.incoming(p.target)) {
        this.balls.push({ from: { spot: p.spot }, to: { twin: p.target }, t: 0, flight: LEVELS[this.difficulty].lob });
        this.events.push({ kind: 'lob', spot: p.spot, twin: p.target });
      }
    }
    const gone = (p: Popped) => (p.snowy !== undefined ? p.snowy >= GIGGLE_MS : p.t >= p.stay);
    for (const p of this.up.filter(gone)) this.gaps.push(400 + this.random() * 700 + (p.snowy === undefined ? 0 : 100));
    this.up = this.up.filter((p) => !gone(p));
    this.gaps = this.gaps.map((g) => g - ms);
    for (const g of this.gaps.filter((x) => x <= 0)) {
      this.gaps.splice(this.gaps.indexOf(g), 1);
      this.up.push(this.newcomer());
    }
  }

  /** Someone who isn't up yet, behind a wall nobody is using. */
  private newcomer(): Popped {
    const pick = <T>(from: readonly T[]): T => from[Math.floor(this.random() * from.length)]!;
    const who = pick(FRIENDS.filter((f) => !this.up.some((p) => p.who === f)));
    const spot = pick(Array.from({ length: SPOTS }, (_, i) => i).filter((s) => !this.up.some((p) => p.spot === s)));
    const quiet = this.level === 1 && ROUND_MS - this.timeLeft < QUIET_MS;
    const throws = this.random() < LEVELS[this.difficulty].throws * Math.min(0.65, 0.3 + 0.08 * this.level);
    const target = pick(this.twins);
    return { who, spot, t: 0, stay: upFor(this.level, this.difficulty), ...(throws && !quiet ? { target } : {}) };
  }
}

/** How far up someone is (0 behind the wall, 1 all the way up). */
export function rise(p: Popped): number {
  const down = p.snowy !== undefined ? GIGGLE_MS - p.snowy : p.stay - p.t;
  return Math.max(0, Math.min(1, p.t / RISE_MS, down / RISE_MS));
}

/** The line on the panel after a round. */
/** `more` is false when the snow went away during the round, so there is no next one. */
export function roundMessage(g: SnowballGame, more = true): string {
  if (g.won) return `Hooray! ${g.hats} snowy hats!\nTime for hot cocoa!`;
  if (!more) return `What a fun fight! ${g.hats} snowy ${g.hats === 1 ? 'hat' : 'hats'}.\nThe snow has melted now.`;
  return g.hats === 1 ? `What a fun fight! 1 snowy hat. Can you make ${g.goal}?` : `What a fun fight! ${g.hats} snowy hats. Can you make ${g.goal}?`;
}

/** What a key does here: with one player every key works, with two the keyboard is split down the middle. */
export type SnowballPress = 'quit' | { player: 0 | 1; do: SnowballMove };
export type SnowballMove = 'left' | 'right' | 'throw' | 'duck';

export function snowballKey(e: { key: string; code: string }, players: 1 | 2): SnowballPress | undefined {
  if (hoopsKey(e.key) === 'quit') return 'quit';
  const layouts = players === 2 ? [KEYS.p1, KEYS.p2] : [KEYS.one];
  for (const [i, keys] of layouts.entries()) {
    const has = (codes: readonly string[]) => codes.includes(e.code);
    const player = i as 0 | 1;
    if (has(keys.left)) return { player, do: 'left' };
    if (has(keys.right)) return { player, do: 'right' };
    if (has(keys.down)) return { player, do: 'duck' };
    const button = keyButton(keys, e.code);
    if (has(keys.up) || button === 'action' || button === 'jump') return { player, do: 'throw' };
  }
  return undefined;
}

/** Which way a controller's stick or d-pad is pushed (up does nothing: A throws). */
export function stickMove(x: number, y: number): SnowballMove | undefined {
  if (y > 0.5 && y >= Math.abs(x)) return 'duck';
  return x > 0.5 ? 'right' : x < -0.5 ? 'left' : undefined;
}
