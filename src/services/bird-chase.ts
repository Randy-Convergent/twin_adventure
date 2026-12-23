/**
 * Cubby and the bird: a tap-to-flap chase, in plain TypeScript so the rules are easy to test
 * (tests/unit/bird-chase.test.ts). The HUD scene draws it (src/ui/bird-chase.ts).
 *
 * Cubby watches a little blue bird by the front door, dozes off, and dreams she can fly. The
 * player picks who to be: Cubby chasing the bird, or the bird with Cubby behind. Either way they
 * glide along on their own, and Action (or a tap anywhere) flaps the wings. Pillow stacks stand on
 * the ground and clouds hang from the sky; fly through the space between them. Bumping one is
 * soft: "Boing!", a short stop, and the pillow bounces the flyer up to the opening. Landing on the
 * grass is fine too (Cubby runs, the bird hops). The score is the stars picked up on the way.
 *
 * The bird always gets away: Cubby never comes closer than MIN_LEAD, however well (or badly)
 * anyone plays. With two players the twins take turns in the same sky, both as the one they
 * picked, and the most stars wins. There is no game over.
 *
 * Distances are in points (the HUD's 640 x 360 view), heights in points above the grass, measured
 * to the middle of the flyer.
 */
import type { Difficulty } from './difficulty';
import { hoopsKey } from './hoops';
import { seeded } from './horse-ride';

export type ChaseRole = 'cubby' | 'bird';

export function isChaseRole(s: string | undefined): s is ChaseRole {
  return s === 'cubby' || s === 'bird';
}

/** The other one, for "Be the bird" / "Be Cubby" after a round. */
export function otherRole(r: ChaseRole): ChaseRole {
  return r === 'cubby' ? 'bird' : 'cubby';
}

/** How each one flies: how hard it is pulled down (points/s²), how fast a flap sends it up (points/s), and half its size. */
export const FLYERS: Record<ChaseRole, { gravity: number; flap: number; half: number }> = {
  cubby: { gravity: 620, flap: 215, half: 16 },
  bird: { gravity: 540, flap: 200, half: 11 },
};

/** How fast the sky goes by (points per second), and how long the flight is: about 25 seconds. */
export const SPEED = 130;
export const FLIGHT_LENGTH = 3300;
/** From the grass to the top of the sky. */
export const SKY_HEIGHT = 240;
/** Where a flight starts. */
export const START_HEIGHT = 130;

/** The first pillows, how far apart they are, and the clear stretch before the end. */
export const FIRST_GATE = 420;
export const GATE_SPACING = 300;
export const END_CLEAR = 300;
/** Half the width of a pillow stack, and half the height of the opening. */
export const GATE_HALF = 24;
export const GAP_HALF = 60;
/** The lowest and highest an opening's middle can be. */
export const GAP_LOW = 75;
export const GAP_HIGH = 165;

/** What each level changes: how fast the sky goes by, half the height of the openings, and how low and high their middles are. */
export const LEVELS: Record<Difficulty, { speed: number; gapHalf: number; low: number; high: number }> = {
  easy: { speed: 105, gapHalf: 74, low: 95, high: 145 },
  medium: { speed: SPEED, gapHalf: GAP_HALF, low: GAP_LOW, high: GAP_HIGH },
  hard: { speed: 165, gapHalf: 50, low: 65, high: 175 },
};

/** A star is picked up within this distance. */
export const STAR_REACH = 26;
/** After a bump the flyer stops this long while the pillow lifts it to the opening. */
export const BUMP_MS = 800;
/** The longest step the game takes at once (ms), so a slow frame can't skip past anything. */
export const MAX_STEP_MS = 34;

/** How far ahead of Cubby the bird is: at the start, and the least and most it can be. */
export const START_LEAD = 170;
export const MIN_LEAD = 90;
export const MAX_LEAD = 230;
const LEAD_PER_STAR = 5;
const LEAD_PER_BUMP = 20;

/** Pillows below and clouds above, with an opening whose middle is at height `gap`. */
export interface PillowGate {
  x: number;
  gap: number;
}

export interface Star {
  x: number;
  y: number;
}

export interface Sky {
  gates: PillowGate[];
  stars: Star[];
}

/** The height of the easiest way through the sky at `x`: a smooth curve through every opening. */
export function pathAt(gates: readonly PillowGate[], x: number): number {
  let from: PillowGate = { x: 0, gap: START_HEIGHT };
  for (const to of gates) {
    if (x < to.x) {
      const t = Math.max(0, (x - from.x) / (to.x - from.x));
      return from.gap + (to.gap - from.gap) * t * t * (3 - 2 * t);
    }
    from = to;
  }
  return from.gap;
}

/** Lay out a sky from a seed: gates at random heights, with three stars leading from each to the next. */
export function makeSky(seed: number, { low, high } = LEVELS.medium): Sky {
  const rand = seeded(seed);
  const gates: PillowGate[] = [];
  for (let x = FIRST_GATE; x <= FLIGHT_LENGTH - END_CLEAR; x += GATE_SPACING) {
    gates.push({ x, gap: Math.round(low + rand() * (high - low)) });
  }
  const stars = gates.flatMap((g) => [-210, -150, -90].map((dx) => ({ x: g.x + dx, y: Math.round(pathAt(gates, g.x + dx)) })));
  return { gates, stars };
}

/** Something that happened in the sky, for the screen's words and the sounds. */
export type ChaseEvent =
  | { kind: 'flap' }
  | { kind: 'star'; item: number }
  | { kind: 'bump'; item: number }
  | { kind: 'finish' };

export type ChasePhase = 'flying' | 'finished' | 'over';

/** One round: who flies in what order, where the flyer is, stars so far. */
export class ChaseGame {
  phase: ChasePhase = 'flying';
  /** Index into `players` of whoever is flying now. */
  turn = 0;
  sky: Sky;
  /** How far along the flyer is, its height, and how fast it is going up (points per second). */
  x = 0;
  y = START_HEIGHT;
  vy = 0;
  /** Milliseconds left resting on a pillow after a bump. */
  bumpMs = 0;
  /** Bumps this turn. */
  bumps = 0;
  /** Stars picked up and gates bumped this turn (indexes into the sky's lists). */
  picked = new Set<number>();
  private bumped = new Set<number>();
  /** The height a bump lifts the flyer to. */
  private liftTo = START_HEIGHT;
  /** Stars, one total per player (same order as `players`). */
  scores: number[];

  /** `players` are twin numbers (0 or 1), in the order they fly. `seed` picks the sky. */
  constructor(readonly players: readonly number[], public role: ChaseRole, private seed = 1, public difficulty: Difficulty = 'medium') {
    if (!players.length) throw new Error('ChaseGame needs at least one player');
    this.sky = makeSky(seed, this.rules);
    this.scores = players.map(() => 0);
    this.takeOff();
  }

  /** This level's numbers. */
  get rules(): (typeof LEVELS)[Difficulty] {
    return LEVELS[this.difficulty];
  }

  /** The twin flying now. */
  get player(): number {
    return this.players[this.turn]!;
  }

  /** Down on the grass, running or hopping along. */
  get grounded(): boolean {
    return this.y <= FLYERS[this.role].half;
  }

  /**
   * How far ahead of Cubby the bird is. Playing well helps whoever you are (Cubby gets closer, or
   * the bird gets farther away) and a bump helps the other one, but Cubby never catches the bird.
   */
  get lead(): number {
    const good = this.picked.size * LEAD_PER_STAR - this.bumps * LEAD_PER_BUMP;
    return Math.min(MAX_LEAD, Math.max(MIN_LEAD, START_LEAD + (this.role === 'cubby' ? -good : good)));
  }

  /** Flap the wings. Returns whether it did (not while resting on a pillow). */
  flap(): boolean {
    if (this.phase !== 'flying' || this.bumpMs > 0) return false;
    this.vy = FLYERS[this.role].flap;
    return true;
  }

  /** Move time on by `ms` and return what happened. */
  step(ms: number): ChaseEvent[] {
    const events: ChaseEvent[] = [];
    let left = Math.max(0, ms);
    while (left > 0 && this.phase === 'flying') {
      const dt = Math.min(MAX_STEP_MS, left);
      left -= dt;
      this.stepOnce(dt, events);
    }
    return events;
  }

  private stepOnce(dt: number, events: ChaseEvent[]): void {
    const { gravity, flap, half } = FLYERS[this.role];
    if (this.bumpMs > 0) {
      // the pillow lifts the flyer up (or a cloud lets it down) to the opening, then off it goes
      this.y += (this.liftTo - this.y) * Math.min(1, dt / this.bumpMs);
      this.bumpMs = Math.max(0, this.bumpMs - dt);
      if (this.bumpMs === 0) this.vy = flap;
      return;
    }
    const s = dt / 1000;
    this.x += this.rules.speed * s;
    this.y += this.vy * s - (gravity * s * s) / 2;
    this.vy -= gravity * s;
    if (this.y <= half) {
      this.y = half;
      this.vy = Math.max(0, this.vy);
    } else if (this.y >= SKY_HEIGHT - half) {
      this.y = SKY_HEIGHT - half;
      this.vy = Math.min(0, this.vy);
    }
    this.sky.stars.forEach((star, i) => {
      if (this.picked.has(i) || Math.hypot(star.x - this.x, star.y - this.y) > STAR_REACH) return;
      this.picked.add(i);
      this.scores[this.turn]!++;
      events.push({ kind: 'star', item: i });
    });
    const g = this.sky.gates.findIndex((gate, i) => !this.bumped.has(i) && Math.abs(gate.x - this.x) <= GATE_HALF + half
      && Math.abs(this.y - gate.gap) > this.rules.gapHalf - half);
    if (g >= 0) {
      this.bumped.add(g); // each stack bumps once: after the lift the flyer goes through
      this.bumps++;
      this.bumpMs = BUMP_MS;
      this.vy = 0;
      this.liftTo = this.sky.gates[g]!.gap;
      events.push({ kind: 'bump', item: g });
    }
    if (this.x >= FLIGHT_LENGTH) {
      this.x = FLIGHT_LENGTH;
      this.phase = 'finished';
      events.push({ kind: 'finish' });
    }
  }

  /** After a flight ends: the next twin flies through the same sky, or the round is over. */
  next(): void {
    if (this.phase !== 'finished') return;
    if (this.turn + 1 < this.players.length) {
      this.turn++;
      this.takeOff();
      return;
    }
    this.phase = 'over';
  }

  /** Start a new round in a new sky, as the same one or the other one, on another level if one is given. */
  again(seed = this.seed + 1, role = this.role, difficulty = this.difficulty): void {
    this.difficulty = difficulty;
    this.seed = seed;
    this.role = role;
    this.sky = makeSky(seed, this.rules);
    this.turn = 0;
    this.scores = this.players.map(() => 0);
    this.takeOff();
  }

  private takeOff(): void {
    this.x = 0;
    this.y = START_HEIGHT;
    this.vy = FLYERS[this.role].flap; // the first flap is free, so nobody drops while getting ready
    this.bumpMs = 0;
    this.bumps = 0;
    this.picked = new Set();
    this.bumped = new Set();
    this.phase = 'flying';
  }

  /** Which players (indexes into `players`) have the most stars: one winner, or everyone tied. */
  get leaders(): number[] {
    const best = Math.max(...this.scores);
    return this.scores.flatMap((s, i) => (s === best ? [i] : []));
  }
}

/** "3 stars" / "1 star". */
export function stars(n: number): string {
  return `${n} star${n === 1 ? '' : 's'}`;
}

/** What the screen says when a flight ends: the bird gets away every time. */
export function getawayWords(role: ChaseRole, cat: string): string {
  return role === 'cubby' ? 'The bird got away! Bye, bird!' : `You got away! ${cat} waves bye!`;
}

/** The line shown when a round ends. `names` are the players' names in flying order. */
export function roundMessage(game: ChaseGame, names: readonly string[]): string {
  if (game.players.length === 1) {
    const n = game.scores[0]!;
    if (n === game.sky.stars.length) return `Every star! Amazing flying, ${names[0]}!`;
    if (n === 0) return `Nice flying, ${names[0]}! Try for some stars?`;
    return `${names[0]} found ${stars(n)}!`;
  }
  const top = game.leaders;
  if (top.length > 1) return "It's a tie! Great flying, both of you!";
  return `${names[top[0]!]} wins this round! Great flying!`;
}

/** One press: flap (or play again), be the other one (once a round is over), or leave. */
export type ChaseInput = 'shoot' | 'switch' | 'quit';

/** Keyboard keys (KeyboardEvent.key): the other minigames' keys, W or Up to flap too, and Left or Right to switch. */
export function chaseKey(key: string): ChaseInput | undefined {
  if (['ArrowUp', 'w', 'W'].includes(key)) return 'shoot';
  return hoopsKey(key);
}
