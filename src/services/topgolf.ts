/**
 * The night out at Lobb Golf with Dad, in plain TypeScript so the rules are easy to test
 * (tests/unit/topgolf.test.ts). The HUD scene draws it (src/ui/topgolf-bay.ts).
 * ("Lobb" has two b's on purpose.) The code calls it `topgolf`, its first name: saved games, best scores and stickers use that id.
 *
 * The twins hit golf balls from an upstairs bay out over a field with five big round targets that
 * glow in the dark. A target farther away is worth more, and so is a ball nearer its middle: the
 * outside ring scores the target's points, the next ring twice that, and the bullseye three times.
 *
 * Each twin hits ten balls, five at a time, and two players take turns. For the last five a target
 * lights up gold for each ball and is worth double. Both twins get the same gold targets (and the same
 * wind on hard), so it is fair. The most points wins and a tie is a tie. Nobody loses anything.
 *
 * A swing is two presses of the same button, as on the golf course (services/golf.ts): one keeps the
 * aim, the next stops the power meter. There is no luck in where a ball goes, only the wind on hard,
 * and the screen shows that before the swing.
 *
 * Positions are in yards from the mat: x to the right, and y is negative out over the field.
 */
import type { Difficulty } from './difficulty';
import { along, angleTo, distance, type Point } from './golf';
import { meterAt, points } from './hoops';
export { golfKey as topgolfKey, type GolfInput as TopgolfInput } from './golf';
export { points, shootingOrder } from './hoops';

// ---------------------------------------------------------------- the targets
export interface Target {
  name: string;
  /** Yards to the right of the mat (less than 0 is left) and out from it. */
  side: number;
  out: number;
  /** Yards from the middle to the outside edge, on medium. */
  r: number;
  /** What the outside ring is worth. */
  points: number;
  color: number;
}

/** Nearest first. */
export const TARGETS: readonly Target[] = [
  { name: 'Red', side: -28, out: 45, r: 10, points: 1, color: 0xff5a4f },
  { name: 'Yellow', side: 30, out: 75, r: 12, points: 2, color: 0xffd84a },
  { name: 'Green', side: -48, out: 110, r: 14, points: 3, color: 0x55e07a },
  { name: 'Blue', side: 52, out: 150, r: 16, points: 4, color: 0x4fb4ff },
  { name: 'Purple', side: -4, out: 190, r: 18, points: 5, color: 0xc58bff },
];

/** The rings from the middle out: how far each reaches (a share of the target's size), and how many times the points. */
export const RINGS = [
  { reach: 0.32, times: 3 },
  { reach: 0.64, times: 2 },
  { reach: 1, times: 1 },
] as const;

/** A gold target is worth this many times its points. */
export const GOLD_TIMES = 2;

/** What each level changes: the targets' size, how long the meter takes to fill and empty (ms), and the strongest wind. */
export const LEVELS: Record<Difficulty, { size: number; period: number; wind: number }> = {
  easy: { size: 1.3, period: 2400, wind: 0 },
  medium: { size: 1, period: 1700, wind: 0 },
  hard: { size: 0.85, period: 1350, wind: 9 },
};

/** Where the balls are hit from. */
export const MAT: Point = { x: 0, y: 0 };

export function targetSpot(i: number): Point {
  const t = TARGETS[i]!;
  return { x: t.side, y: -t.out };
}

/** How big a target is on this level (yards from the middle to the edge). */
export function sizeOf(i: number, d: Difficulty = 'medium'): number {
  return TARGETS[i]!.r * LEVELS[d].size;
}

/** The ring (an index into RINGS) this far from the middle, as a share of the target's size; -1 is off the target. */
export function ringOf(share: number): number {
  return RINGS.findIndex((r) => share <= r.reach);
}

export interface Score {
  points: number;
  /** The target it landed on (an index into TARGETS), and the ring. */
  target?: number;
  ring?: number;
  /** That target was the gold one. */
  gold?: boolean;
}

/** What a ball that lands at p scores. `gold` is the target worth double now, if there is one. */
export function scoreAt(p: Point, d: Difficulty = 'medium', gold?: number): Score {
  for (let i = 0; i < TARGETS.length; i++) {
    const ring = ringOf(distance(p, targetSpot(i)) / sizeOf(i, d));
    if (ring < 0) continue;
    const isGold = i === gold;
    return { target: i, ring, points: TARGETS[i]!.points * RINGS[ring]!.times * (isGold ? GOLD_TIMES : 1), gold: isGold };
  }
  return { points: 0 };
}

// ---------------------------------------------------------------- aiming and swinging
/** Straight out over the field. */
export const STRAIGHT = -Math.PI / 2;
/** The aim turns at most this far either way (radians). */
export const AIM_MAX = 0.75;
/** One press of Left or Right turns the aim this much; holding one turns it AIM_SPEED a second (radians). */
export const AIM_STEP = 0.02;
export const AIM_SPEED = 0.55;
/** How far (yards) a full swing flies. */
export const MAX_CARRY = 215;

export function steer(aim: number, by: number): number {
  return STRAIGHT + Math.max(-AIM_MAX, Math.min(AIM_MAX, aim + by - STRAIGHT));
}

/** The aim from the mat toward p (a tap on the field). A tap behind the mat aims straight out. */
export function aimAt(p: Point): number {
  return p.y >= 0 ? STRAIGHT : steer(angleTo(MAT, p), 0);
}

/** The power meter `ms` into the swing: 0 up to 1 and back down, over and over. */
export function powerAt(ms: number, d: Difficulty = 'medium'): number {
  return meterAt(ms, LEVELS[d].period);
}

/** The power that reaches the middle of a target. */
export function powerFor(i: number): number {
  return distance(MAT, targetSpot(i)) / MAX_CARRY;
}

/** Where a ball comes down. Wind pushes it sideways: `wind` yards for every hundred it flies, to the right when more than 0. */
export function land(aim: number, power: number, wind = 0): Point {
  const carry = MAX_CARRY * Math.max(0, Math.min(1, power));
  const p = along(MAT, aim, carry);
  return { x: p.x + (wind * carry) / 100, y: p.y };
}

/** The targets a line from the mat along `aim` goes over, nearest first. */
export function crossed(aim: number, d: Difficulty = 'medium'): number[] {
  return TARGETS.flatMap((_, i) => {
    const at = targetSpot(i);
    const off = Math.abs(at.x * Math.sin(aim) - at.y * Math.cos(aim)); // how far the line passes from the middle
    return off <= sizeOf(i, d) ? [i] : [];
  });
}

// ---------------------------------------------------------------- a round
/** Balls in one turn, and turns for each twin. */
export const BALLS_PER_SET = 5;
export const SETS = 2;
export const BALLS_PER_TWIN = BALLS_PER_SET * SETS;

/** What is special about each of a twin's ten balls: the gold target (last set only), and the wind. */
export interface Plan {
  gold: (number | undefined)[];
  wind: number[];
}

/** `random` gives numbers from 0 up to 1, like Math.random. */
export function makePlan(d: Difficulty, random: () => number = Math.random): Plan {
  const gold: (number | undefined)[] = [];
  const wind: number[] = [];
  for (let k = 0; k < BALLS_PER_TWIN; k++) {
    const before = gold[k - 1];
    const others = TARGETS.map((_, i) => i).filter((i) => i !== before); // another target each time
    gold.push(k < BALLS_PER_TWIN - BALLS_PER_SET ? undefined : others[Math.floor(random() * others.length)]!);
    const most = LEVELS[d].wind;
    wind.push(most ? (random() < 0.5 ? -1 : 1) * Math.ceil(random() * 3 || 1) * (most / 3) : 0);
  }
  return { gold, wind };
}

export interface Ball extends Score {
  landed: Point;
  yards: number;
  /** How it was hit, and the wind it was hit in (the game's own wind has moved on to the next ball by then). */
  aim: number;
  power: number;
  wind: number;
}

/** The place under a flying ball, t (0..1) of the way there: it starts along the aim and the wind bends it more and more. */
export function flightAt(b: Pick<Ball, 'aim' | 'power' | 'wind'>, t: number): Point {
  return land(b.aim, b.power * t, b.wind * t);
}

export type TopgolfPhase = 'aim' | 'power' | 'flying' | 'over';

/** One round: whose turn it is, the balls left, and the points so far. */
export class TopgolfGame {
  phase: TopgolfPhase = 'aim';
  /** Index into `players` of whoever is hitting now. */
  turn = 0;
  /** Which five balls these are, from 0. */
  set = 0;
  ballsLeft = BALLS_PER_SET;
  aim = STRAIGHT;
  /** Points, and every ball so far, one of each per player (same order as `players`). */
  scores: number[] = [];
  balls: Ball[][] = [];
  last?: Ball;
  private plan!: Plan;

  /** `players` are twin numbers (0 or 1), in the order they hit. */
  constructor(readonly players: readonly number[], public difficulty: Difficulty = 'medium', private readonly random: () => number = Math.random) {
    if (!players.length) throw new Error('TopgolfGame needs at least one player');
    this.again(difficulty);
  }

  /** The twin hitting now. */
  get player(): number {
    return this.players[this.turn]!;
  }

  /** Which of her ten balls this is, from 0. */
  get ball(): number {
    return Math.min(BALLS_PER_TWIN - 1, this.set * BALLS_PER_SET + BALLS_PER_SET - this.ballsLeft);
  }

  /** The target that is gold for this ball, if any. */
  get gold(): number | undefined {
    return this.plan.gold[this.ball];
  }

  get wind(): number {
    return this.plan.wind[this.ball]!;
  }

  /** Keep this aim and start the power meter. */
  lockAim(angle: number): boolean {
    if (this.phase !== 'aim') return false;
    this.aim = angle;
    this.phase = 'power';
    return true;
  }

  /** Swing with this much power (0..1) along the kept aim. */
  swing(power: number): Ball | undefined {
    if (this.phase !== 'power') return undefined;
    const { aim, wind } = this;
    const landed = land(aim, power, wind);
    const b: Ball = { aim, power, wind, landed, yards: Math.round(distance(MAT, landed)), ...scoreAt(landed, this.difficulty, this.gold) };
    this.last = b;
    this.balls[this.turn]!.push(b);
    this.scores[this.turn]! += b.points;
    this.ballsLeft--;
    this.phase = 'flying';
    return b;
  }

  /** Is this the last ball of a turn, in the air? */
  get turnEnding(): boolean {
    return this.phase === 'flying' && this.ballsLeft === 0;
  }

  /** Has the last ball of the round been hit (even if it is still in the air)? */
  get roundOver(): boolean {
    return this.phase === 'over' || (this.turnEnding && this.set === SETS - 1 && this.turn === this.players.length - 1);
  }

  /** The ball has stopped: the next ball, the next twin, the next five, or the end. */
  landed(): void {
    if (this.phase !== 'flying') return;
    if (this.roundOver) {
      this.phase = 'over';
      return;
    }
    if (!this.ballsLeft) {
      this.ballsLeft = BALLS_PER_SET;
      this.turn = (this.turn + 1) % this.players.length;
      if (!this.turn) this.set++;
    }
    this.phase = 'aim';
  }

  /** Which players (indexes into `players`) have the most points: one winner, or everyone tied. */
  get leaders(): number[] {
    const best = Math.max(...this.scores);
    return this.scores.flatMap((s, i) => (s === best ? [i] : []));
  }

  /** A new round with the same players. */
  again(difficulty: Difficulty): void {
    this.difficulty = difficulty;
    this.plan = makePlan(difficulty, this.random);
    this.phase = 'aim';
    this.turn = 0;
    this.set = 0;
    this.ballsLeft = BALLS_PER_SET;
    this.aim = STRAIGHT;
    this.scores = this.players.map(() => 0);
    this.balls = this.players.map(() => []);
    this.last = undefined;
  }
}

/** Did somebody land every one of her balls on a target? */
export function perfectRound(g: TopgolfGame): boolean {
  return g.balls.some((bs) => bs.length === BALLS_PER_TWIN && bs.every((b) => b.points > 0));
}

// ---------------------------------------------------------------- the words
/** What the screen says when a ball lands. */
export function ballWords(b: Ball): string {
  if (b.points) return `${b.gold ? 'Gold! ' : ''}${b.ring === 0 ? 'Bullseye!' : b.ring === 1 ? 'Great shot!' : 'On target!'}  +${b.points}`;
  if (b.yards < 20) return 'Just a little one!';
  return b.yards > 205 ? `${b.yards} yards! All the way to the net!` : `${b.yards} yards! So close!`;
}

/** What a target is worth: "Purple: 5, 10 or 15 points". */
export function infoFor(i: number, gold = false): string {
  const t = TARGETS[i]!;
  const [three, two, one] = RINGS.map((r) => t.points * r.times * (gold ? GOLD_TIMES : 1));
  return `${gold ? 'Gold' : t.name}: ${one}, ${two} or ${three} points${gold ? '!' : ''}`;
}

/** An arrow the way the wind blows, one to three of them. Empty when there is none. */
export function windWords(wind: number): string {
  if (!wind) return '';
  const n = Math.min(3, Math.ceil((Math.abs(wind) / LEVELS.hard.wind) * 3));
  return wind > 0 ? `Wind ${'▶'.repeat(n)}` : `${'◀'.repeat(n)} Wind`;
}

/** The line shown when a round ends. `names` are the players' names in `players` order. */
export function roundMessage(g: TopgolfGame, names: readonly string[]): string {
  if (g.players.length === 1) {
    if (perfectRound(g)) return `Every ball hit a target! Wow, ${names[0]}!`;
    if (!g.scores[0]) return `Great swinging, ${names[0]}! Try the red one first. It is close.`;
    return `What a night, ${names[0]}!`; // (her points are on the next line)
  }
  const top = g.leaders;
  if (top.length > 1) return "It's a tie! What a night, both of you!";
  return `${names[top[0]!]} wins with ${points(g.scores[top[0]!]!)}!`;
}

// ---------------------------------------------------------------- the view from the bay
export interface Camera {
  toScreen(p: Point): Point;
  /** The place on the field under a point on the screen. */
  toField(p: Point): Point;
  /** How many points on the screen a yard is, this far out (y is negative out over the field). */
  scaleAt(y: number): number;
}

/** The far end of the field is this far down the screen (points), and the mat this far up from the bottom. */
export const FIELD_TOP = 80;
export const MAT_UP = 24;
/** The far end of the field, and how far behind the mat the camera stands (yards). */
export const FIELD_END = 220;
const BEHIND = 80;

/**
 * Looking down on the field from upstairs. A place z yards in front of the camera is drawn
 * `rise / z` below the horizon and `zoom * x / z` from the middle, so far things are smaller and
 * closer together. That one division is all there is to perspective.
 */
export function makeCamera(width: number, height: number): Camera {
  const near = height - MAT_UP;
  const rise = (near - FIELD_TOP) / (1 / BEHIND - 1 / (BEHIND + FIELD_END));
  const horizon = near - rise / BEHIND;
  const zoom = Math.min(560, width * 0.9);
  const depth = (y: number) => BEHIND - y;
  return {
    toScreen: (p) => ({ x: width / 2 + (zoom * p.x) / depth(p.y), y: horizon + rise / depth(p.y) }),
    toField: (p) => {
      const z = rise / Math.max(1, p.y - horizon);
      return { x: ((p.x - width / 2) * z) / zoom, y: BEHIND - z };
    },
    scaleAt: (y) => zoom / depth(y),
  };
}
