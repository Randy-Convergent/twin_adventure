/**
 * The archery game in the big field behind the house, in plain TypeScript so the rules are easy to
 * test (tests/unit/archery.test.ts). The HUD scene draws it (src/ui/archery-range.ts).
 *
 * Kid archery: a little recurve bow and suction-cup arrows that stick to the target with a "thwop".
 * A twin walks up to the target stand in the field and presses Action. A round sight drifts over
 * the target in a slow loop (like a real bow that is hard to hold still); pressing Action (or
 * tapping the screen) lets the arrow go, and it sticks where the sight was. The rings score 10
 * (the gold bullseye), 8, 6, 4 and 2; off the target is a miss. Each turn is five arrows. With two
 * players the twins take turns and the most points wins; a tie is a tie. Nobody gets hurt, nobody
 * loses anything, and "Play again" starts a new round.
 *
 * Positions on the target are in target radii: (0, 0) is the middle of the bullseye and a distance
 * of 1 is the outside edge of the white ring.
 */
import type { Difficulty } from './difficulty';
import { points } from './hoops';
export { points, shootingOrder, hoopsKey as archeryKey, type HoopsInput as ArcheryInput } from './hoops';

/** Arrows in one turn. */
export const ARROWS_PER_TURN = 5;

/** The rings from the middle out: how far each reaches (target radii), its points, and its color. */
export const RINGS = [
  { reach: 0.2, points: 10, color: 0xf6c83c, name: 'gold' },
  { reach: 0.4, points: 8, color: 0xe2483d, name: 'red' },
  { reach: 0.6, points: 6, color: 0x3d8fe0, name: 'blue' },
  { reach: 0.8, points: 4, color: 0x2b2b33, name: 'black' },
  { reach: 1, points: 2, color: 0xf4f1e8, name: 'white' },
] as const;

/** Best possible score in one turn. */
export const PERFECT = ARROWS_PER_TURN * RINGS[0].points;

/**
 * The sight's loop: it swings side to side and up and down at different speeds (ms for one swing),
 * so it traces a slow, changing figure over the target. SWAY is how far it reaches (target radii);
 * just past 1, so it sometimes drifts off the edge.
 */
export const SWING_X = 2600;
export const SWING_Y = 1900;
export const SWAY = 1.1;
/** Each bullseye in a row makes the sight swing this much faster (a fraction), up to MAX_SPEEDUP. */
export const SPEEDUP = 0.12;
export const MAX_SPEEDUP = 0.5;

/** What each level changes: how fast the sight swings, and how far (times SWAY). The rings stay the same. */
export const LEVELS: Record<Difficulty, { speed: number; sway: number }> = {
  easy: { speed: 0.65, sway: 0.8 },
  medium: { speed: 1, sway: 1 },
  hard: { speed: 1.4, sway: 1.1 },
};

export interface Point {
  x: number;
  y: number;
}

/**
 * Where the sight is `ms` milliseconds into an arrow's aim. `phase` (0..1) starts each arrow at a
 * different place in the loop so no two arrows feel the same; `speed` is 1 normally and a little
 * more after bullseyes; `sway` is how far it swings, 1 normally.
 */
export function sightAt(ms: number, phase = 0, speed = 1, sway = 1): Point {
  const t = ms * speed;
  return {
    x: sway * SWAY * Math.sin((2 * Math.PI * t) / SWING_X + phase * 2 * Math.PI),
    y: sway * SWAY * 0.85 * Math.sin((2 * Math.PI * t) / SWING_Y + phase * 4.4),
  };
}

/** How fast the sight swings after this many bullseyes in a row. */
export function speedFor(streak: number): number {
  return 1 + Math.min(MAX_SPEEDUP, SPEEDUP * Math.max(0, streak));
}

/** Which ring an arrow at p lands in (an index into RINGS), or -1 for off the target. */
export function ringAt(p: Point): number {
  const d = Math.hypot(p.x, p.y);
  return RINGS.findIndex((r) => d <= r.reach);
}

/** Points for an arrow at p: 10, 8, 6, 4, 2, or 0 off the target. */
export function pointsAt(p: Point): number {
  const r = ringAt(p);
  return r < 0 ? 0 : RINGS[r]!.points;
}

/** What the screen says after each arrow, by its points. */
export function arrowWords(points: number): string {
  if (points === 10) return 'Bullseye!';
  if (points === 8) return 'So close to the middle!';
  if (points >= 4) return 'Nice shot!';
  if (points > 0) return 'On the target!';
  return 'Just missed!';
}

export type ArcheryPhase = 'aim' | 'flying' | 'over';

export interface Arrow {
  at: Point;
  points: number;
}

/** One round: who shoots in what order, arrows left, points so far. */
export class ArcheryGame {
  phase: ArcheryPhase = 'aim';
  /** Index into `shooters` of whoever is shooting now. */
  turn = 0;
  arrowsLeft = ARROWS_PER_TURN;
  /** Bullseyes in a row this turn (speeds the sight up a little). */
  streak = 0;
  /** Points, one total per shooter (same order as `shooters`). */
  scores: number[];
  /** Every arrow so far, one list per shooter (the scoreboard shows each one's points). */
  arrows: Arrow[][];
  last?: Arrow;

  /** `shooters` are twin numbers (0 or 1), in the order they shoot. */
  constructor(readonly shooters: readonly number[], public difficulty: Difficulty = 'medium') {
    if (!shooters.length) throw new Error('ArcheryGame needs at least one shooter');
    this.scores = shooters.map(() => 0);
    this.arrows = shooters.map(() => []);
  }

  /** The twin shooting now. */
  get shooter(): number {
    return this.shooters[this.turn]!;
  }

  get speed(): number {
    return LEVELS[this.difficulty].speed * speedFor(this.streak);
  }

  /** Where the sight is `ms` milliseconds into this arrow's aim (see sightAt). */
  sight(ms: number, phase: number): Point {
    return sightAt(ms, phase, this.speed, LEVELS[this.difficulty].sway);
  }

  /** Let an arrow go with the sight at p. Only while aiming; returns the arrow, or undefined if it wasn't time to shoot. */
  shoot(p: Point): Arrow | undefined {
    if (this.phase !== 'aim') return undefined;
    const a: Arrow = { at: { x: p.x, y: p.y }, points: pointsAt(p) };
    this.last = a;
    this.arrowsLeft--;
    this.arrows[this.turn]!.push(a);
    this.scores[this.turn]! += a.points;
    this.streak = a.points === RINGS[0].points ? this.streak + 1 : 0;
    this.phase = 'flying';
    return a;
  }

  /** The arrow has stuck (or flown past): next arrow, next shooter, or the end of the round. */
  landed(): void {
    if (this.phase !== 'flying') return;
    if (this.arrowsLeft > 0) {
      this.phase = 'aim';
      return;
    }
    if (this.turn + 1 < this.shooters.length) {
      this.turn++;
      this.arrowsLeft = ARROWS_PER_TURN;
      this.streak = 0;
      this.phase = 'aim';
      return;
    }
    this.phase = 'over';
  }

  /** Whether the next landed() starts a new shooter's turn (the target is cleared for them). */
  get turnEnding(): boolean {
    return this.phase === 'flying' && this.arrowsLeft === 0;
  }

  /** Start a new round with the same shooters, on another level if one is given. */
  again(difficulty = this.difficulty): void {
    this.difficulty = difficulty;
    this.phase = 'aim';
    this.turn = 0;
    this.arrowsLeft = ARROWS_PER_TURN;
    this.streak = 0;
    this.scores = this.shooters.map(() => 0);
    this.arrows = this.shooters.map(() => []);
    this.last = undefined;
  }

  /** Which shooters (indexes into `shooters`) have the most points: one winner, or everyone tied. */
  get leaders(): number[] {
    const best = Math.max(...this.scores);
    return this.scores.flatMap((s, i) => (s === best ? [i] : []));
  }
}

/** The line shown when a round ends. `names` are the shooters' names in shooting order. */
export function roundMessage(game: ArcheryGame, names: readonly string[]): string {
  if (game.shooters.length === 1) {
    const n = game.scores[0]!;
    if (n === PERFECT) return `Five bullseyes! Amazing, ${names[0]}!`;
    if (n === 0) return `Nice try, ${names[0]}! Play again?`;
    return `${names[0]} scored ${points(n)}!`;
  }
  const top = game.leaders;
  if (top.length > 1) return "It's a tie! Great shooting, both of you!";
  return `${names[top[0]!]} wins this round! Great game!`;
}

/** How close (px, from a twin's feet) to the foot of the target stand Action starts the game. */
export const TARGET_REACH = 120;

/** Whether a twin's feet at (x, y) are close enough to the target stand's foot (tx, ty) to start. */
export function atTarget(tx: number, ty: number, x: number, y: number, reach = TARGET_REACH): boolean {
  return Math.hypot(x - tx, y - ty) <= reach;
}
