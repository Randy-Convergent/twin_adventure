/**
 * The basketball game at the court behind the house, in plain TypeScript so the rules are easy to
 * test (tests/unit/hoops.test.ts). The HUD scene draws it (src/ui/hoops-court.ts).
 *
 * A twin walks onto the court and presses Action. A power meter slides back and forth under the
 * shooter; pressing Action (or tapping the screen) shoots. Stop it in the green and the ball
 * swishes in; just off the green it hits the rim and may roll in; further off it falls short or
 * bangs off the backboard. Each turn is five shots, each from its own spot on the court: the further
 * from the hoop, the more power it needs, so the green moves along the meter. A basket is a point,
 * and the last ball is gold and worth two. With two players the twins take turns (the same five spots
 * each) and the most points wins; a tie is a tie. Nobody loses anything and there is no game over:
 * "Play again" starts a new round.
 */
import type { Difficulty } from './difficulty';

/** A place to shoot from. */
export interface ShotSpot {
  /** Where the shooter's feet are on screen (points): across from the hoop, and down from it. */
  x: number;
  y: number;
  /** Where on the meter (0 = softest, 1 = hardest) a perfect shot is from here. */
  target: number;
  /** What a basket from here is worth. */
  points: number;
}

/** One turn: a shot from each spot, from close by the hoop to far out, where the gold ball is. */
export const SPOTS: readonly ShotSpot[] = [
  { x: -92, y: 156, target: 0.42, points: 1 },
  { x: 100, y: 164, target: 0.52, points: 1 },
  { x: 0, y: 186, target: 0.62, points: 1 },
  { x: -182, y: 184, target: 0.72, points: 1 },
  { x: 0, y: 248, target: 0.8, points: 2 },
];
/** Shots in one turn. */
export const SHOTS_PER_TURN = SPOTS.length;
/** The most points in one turn. */
export const PERFECT = SPOTS.reduce((sum, s) => sum + s.points, 0);

/** How far from a spot's target each result reaches (half-widths on the 0..1 meter). */
export const WINDOW = { swish: 0.07, rimIn: 0.12, rimOut: 0.18 } as const;

/** The meter's back-and-forth time (ms) at the start of a turn, and the fastest it gets. */
export const PERIOD_START = 1700;
export const PERIOD_MIN = 950;
/** Each basket in a row makes the meter this much quicker (ms), so a hot streak gets harder. */
export const PERIOD_STEP = 150;

/** What each level changes: how wide the green is, and how quick the arrow. The spots stay where they are. */
export const LEVELS: Record<Difficulty, { window: { swish: number; rimIn: number; rimOut: number }; start: number; min: number; step: number }> = {
  easy: { window: { swish: 0.1, rimIn: 0.165, rimOut: 0.2 }, start: 2300, min: 1700, step: 100 },
  medium: { window: WINDOW, start: PERIOD_START, min: PERIOD_MIN, step: PERIOD_STEP },
  hard: { window: { swish: 0.045, rimIn: 0.08, rimOut: 0.14 }, start: 1350, min: 850, step: 100 },
};

export type ShotResult = 'swish' | 'rim-in' | 'rim-out' | 'short' | 'long';

export function isBasket(r: ShotResult): boolean {
  return r === 'swish' || r === 'rim-in';
}

/** What the screen says after each shot. */
export const SHOT_WORDS: Record<ShotResult, string> = {
  swish: 'Swish!',
  'rim-in': 'In off the rim!',
  'rim-out': 'So close!',
  short: 'A little harder!',
  long: 'A little softer!',
};

/** The meter's place (0..1) after `ms` milliseconds: up from 0 to 1 and back down, over and over. */
export function meterAt(ms: number, period: number): number {
  const t = (((ms % period) + period) % period) / period; // 0..1 through one back-and-forth
  return t < 0.5 ? t * 2 : 2 - t * 2;
}

/** How long one back-and-forth takes with this many baskets in a row. */
export function periodFor(streak: number, difficulty: Difficulty = 'medium'): number {
  const { start, min, step } = LEVELS[difficulty];
  return Math.max(min, start - step * Math.max(0, streak));
}

/** The result of a shot taken with the meter at p, from a spot with this target. */
export function judge(p: number, target: number, window = LEVELS.medium.window): ShotResult {
  const off = p - target;
  const d = Math.abs(off);
  if (d <= window.swish) return 'swish';
  if (d <= window.rimIn) return 'rim-in';
  if (d <= window.rimOut) return 'rim-out';
  return off < 0 ? 'short' : 'long';
}

export type HoopsPhase = 'aim' | 'flying' | 'over';

/** One round: who shoots in what order, shots left, points so far. */
export class HoopsGame {
  phase: HoopsPhase = 'aim';
  /** Index into `shooters` of whoever is shooting now. */
  turn = 0;
  shotsLeft = SHOTS_PER_TURN;
  /** Baskets in a row this turn (speeds the meter up). */
  streak = 0;
  /** Points, one total per shooter (same order as `shooters`). */
  scores: number[];
  /** Every shot so far, one list per shooter (the scoreboard draws a dot for each). */
  shots: ShotResult[][];
  last?: ShotResult;

  /** `shooters` are twin numbers (0 or 1), in the order they shoot. */
  constructor(readonly shooters: readonly number[], public difficulty: Difficulty = 'medium') {
    if (!shooters.length) throw new Error('HoopsGame needs at least one shooter');
    this.scores = shooters.map(() => 0);
    this.shots = shooters.map(() => []);
  }

  /** The twin shooting now. */
  get shooter(): number {
    return this.shooters[this.turn]!;
  }

  /** Which of SPOTS the next shot is from. */
  get spot(): number {
    return Math.min(SHOTS_PER_TURN - this.shotsLeft, SHOTS_PER_TURN - 1);
  }

  get period(): number {
    return periodFor(this.streak, this.difficulty);
  }

  /** Take a shot with the meter at p. Only while aiming; returns the result, or undefined if it wasn't time to shoot. */
  shoot(p: number): ShotResult | undefined {
    if (this.phase !== 'aim') return undefined;
    const { target, points } = SPOTS[this.spot]!;
    const r = judge(p, target, LEVELS[this.difficulty].window);
    this.last = r;
    this.shotsLeft--;
    this.shots[this.turn]!.push(r);
    if (isBasket(r)) {
      this.scores[this.turn]! += points;
      this.streak++;
    } else this.streak = 0;
    this.phase = 'flying';
    return r;
  }

  /** The ball has landed: next shot, next shooter, or the end of the round. */
  landed(): void {
    if (this.phase !== 'flying') return;
    if (this.shotsLeft > 0) {
      this.phase = 'aim';
      return;
    }
    if (this.turn + 1 < this.shooters.length) {
      this.turn++;
      this.shotsLeft = SHOTS_PER_TURN;
      this.streak = 0;
      this.phase = 'aim';
      return;
    }
    this.phase = 'over';
  }

  /** Start a new round with the same shooters, on another level if one is given. */
  again(difficulty = this.difficulty): void {
    this.difficulty = difficulty;
    this.phase = 'aim';
    this.turn = 0;
    this.shotsLeft = SHOTS_PER_TURN;
    this.streak = 0;
    this.scores = this.shooters.map(() => 0);
    this.shots = this.shooters.map(() => []);
    this.last = undefined;
  }

  /** Which shooters (indexes into `shooters`) have the most points: one winner, or everyone tied. */
  get leaders(): number[] {
    const best = Math.max(...this.scores);
    return this.scores.flatMap((s, i) => (s === best ? [i] : []));
  }
}

/** The order the twins shoot in: whoever pressed Action first, then (with two players) the other twin. */
export function shootingOrder(first: number, players: 1 | 2): number[] {
  return players === 2 ? [first, 1 - first] : [first];
}

/** "3 points" / "1 point". */
export function points(n: number): string {
  return `${n} point${n === 1 ? '' : 's'}`;
}

/** The line shown when a round ends. `names` are the shooters' names in shooting order. */
export function roundMessage(game: HoopsGame, names: readonly string[]): string {
  if (game.shooters.length === 1) {
    const n = game.scores[0]!;
    if (n === PERFECT) return `Every ball! Perfect shooting, ${names[0]}!`;
    if (n === 0) return `Nice try, ${names[0]}! Play again?`;
    return `${names[0]} scored ${points(n)}!`;
  }
  const top = game.leaders;
  if (top.length > 1) return "It's a tie! Great shooting, both of you!";
  return `${names[top[0]!]} wins this round! Great game!`;
}

/** One press, from the keyboard, a controller or the screen. */
export type HoopsInput = 'shoot' | 'quit';

/** Keyboard keys (KeyboardEvent.key): Space, Enter, E or / shoots; Esc, P or Backspace leaves. */
export function hoopsKey(key: string): HoopsInput | undefined {
  if ([' ', 'Enter', 'e', 'E', '/'].includes(key)) return 'shoot';
  if (['Escape', 'p', 'P', 'Backspace'].includes(key)) return 'quit';
  return undefined;
}

// ---------------------------------------------------------------- the court on the map
export interface Cell {
  x: number;
  y: number;
}

/** The court's area on the map, in tiles (inclusive), and the tile under the hoop. */
export interface CourtArea {
  left: number;
  top: number;
  right: number;
  bottom: number;
  hoop: Cell;
}

/**
 * The court from its picture tiles (court_<row>_<col>). The hoop is at the middle of the top edge.
 * Undefined when the map has no court.
 */
export function courtArea(cells: readonly Cell[] | undefined): CourtArea | undefined {
  if (!cells?.length) return undefined;
  const xs = cells.map((c) => c.x);
  const ys = cells.map((c) => c.y);
  const left = Math.min(...xs);
  const right = Math.max(...xs);
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);
  return { left, top, right, bottom, hoop: { x: Math.floor((left + right + 1) / 2), y: top } };
}

/**
 * Whether a twin's feet (world pixels) are on the court, where Action starts a game. The bottom
 * row is left out: that's the open side where friends stand and chat.
 */
export function onCourt(court: CourtArea, x: number, y: number, tile: number): boolean {
  const tx = Math.floor(x / tile);
  const ty = Math.floor(y / tile);
  return tx >= court.left && tx <= court.right && ty >= court.top && ty < court.bottom;
}
