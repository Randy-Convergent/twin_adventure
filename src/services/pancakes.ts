/**
 * Mom's pancake stack, in plain TypeScript so the rules are easy to test
 * (tests/unit/pancakes.test.ts). The HUD scene draws it (src/ui/pancake-stack.ts).
 *
 * Mom has the griddle outside. Pancakes slide back and forth over a plate, and one button drops
 * them: press Action (or tap) when the next one is right over the tower. Reach the goal and Mom
 * pours the syrup; the next round then asks for a taller tower.
 *
 * The tower really balances. For every pancake, the middle of all the pancakes above it must stay
 * over it. How close the worst one is to tipping is the `lean` (0 straight, 1 falls over). A tower
 * that leans right can be saved by dropping the next pancake a little to the left. The taller it is
 * and the more it leans, the more it sways, so the top is a moving target.
 *
 * A pancake that misses flops on the table; there is batter for SPARES of those. Nobody loses
 * anything: a tower that tips over is just a silly pile of pancakes, and "Stack again" starts a
 * new one. Two players share one tower, taking turns, so they win or topple together.
 *
 * Distances are in points (the HUD's 640 x 360 view), across from the middle of the plate and up
 * from it.
 */
import type { Difficulty } from './difficulty';
import { seeded } from './horse-ride';
import type { SettingStore } from './quests';

/** A pancake is this wide from its middle to its edge, and this thick. */
export const HALF = 46;
export const THICK = 11;
/** A drop this close to the middle of the pancake below is perfect, and lands exactly on it. */
export const PERFECT = 9;
/** A drop up to this far off stays on; further off it flops onto the table. */
export const LAND = 38;
/** How far off the middle of everything above a pancake can be before the tower tips. */
export const BALANCE = 40;
/** From this much lean on, the screen warns and says which way to lean the next one. */
export const WARN = 0.55;

/** How far to each side of the plate the pancakes slide. */
export const SLIDE = 150;
/** One trip there and back (ms): slow at first, a little quicker with every pancake, but never too quick. */
export const PERIOD_START = 3600;
export const PERIOD_STEP = 80;
export const PERIOD_MIN = 2400;
/** How far above the tower the next pancake slides, and how long it takes to fall. */
export const DROP = 62;
export const FALL_MS = 320;
/** One sway of the tower, there and back (ms). */
export const SWAY_MS = 2200;

/** The tower to reach in the first round, how much taller each new one is, and the tallest. */
export const GOAL_START = 8;
export const GOAL_STEP = 2;
export const GOAL_MAX = 16;
/** Pancakes that may miss in one round. */
export const SPARES = 3;

/** What each level changes. `slide` and `sway` are times the usual: how long a trip takes, and how much the tower sways. */
export const LEVELS: Record<Difficulty, { slide: number; sway: number; balance: number; goal: number; spares: number }> = {
  easy: { slide: 1.35, sway: 0.5, balance: 50, goal: 6, spares: 5 },
  medium: { slide: 1, sway: 1, balance: BALANCE, goal: GOAL_START, spares: SPARES },
  hard: { slide: 0.75, sway: 1.4, balance: 35, goal: 10, spares: 2 },
};

export const KINDS = ['plain', 'blueberry', 'chocolate', 'strawberry'] as const;
export type PancakeKind = (typeof KINDS)[number];

export interface Pancake {
  /** How far its middle is from the middle of the plate. */
  x: number;
  kind: PancakeKind;
}

/** Something that happened, for the words, the sound and the picture. `dir` is 1 for right, -1 for left. */
export type PancakeEvent =
  | { kind: 'drop' }
  | { kind: 'land'; perfect: boolean }
  | { kind: 'flop'; dir: 1 | -1; pancake: Pancake }
  | { kind: 'topple'; dir: 1 | -1 }
  | { kind: 'goal' }
  | { kind: 'empty' };

/** How a round ended: the tower reached the goal, it tipped over, or the batter ran out. */
export type PancakeResult = 'goal' | 'topple' | 'empty';
export type PancakePhase = 'sliding' | 'falling' | 'ending' | 'over';

/** Where the sliding pancake is after `ms`: from the edge at `from` to the other one and back, over and over. */
export function slideAt(ms: number, period: number, from: 1 | -1): number {
  const t = (((ms % period) + period) % period) / period;
  const across = t < 0.5 ? t * 2 : 2 - t * 2; // 0 at the edge it came from, 1 at the other
  return from * SLIDE * (1 - 2 * across) + 0; // (+ 0 so the middle is never -0)
}

export function periodFor(height: number): number {
  return Math.max(PERIOD_MIN, PERIOD_START - PERIOD_STEP * height);
}

/**
 * How far the tower is from tipping: for each pancake, how far off its middle the rest of the tower
 * above it is, as a part of `balance`. The worst one counts; its sign is the side the tower leans to.
 */
export function leanOf(tower: readonly Pancake[], balance: number = BALANCE): number {
  let worst = 0;
  let sum = 0;
  for (let i = tower.length - 1; i > 0; i--) {
    sum += tower[i]!.x;
    const off = (sum / (tower.length - i) - tower[i - 1]!.x) / balance;
    if (Math.abs(off) > Math.abs(worst)) worst = off;
  }
  return worst;
}

export class PancakeGame {
  phase: PancakePhase = 'sliding';
  result?: PancakeResult;
  goal: number;
  tower: Pancake[] = [];
  spares: number;
  /** Index into `players` of whoever drops the next pancake. */
  turn = 0;
  /** Perfect drops this round. */
  perfects = 0;
  /** The pancake that slides or falls: what it is, and where it is across. */
  next: Pancake;
  /** Milliseconds this pancake has been sliding, or falling. */
  private ms = 0;
  private from: 1 | -1 = -1;
  /** Milliseconds this round has gone on (the tower's sway follows it). */
  private clock = 0;
  private rand: () => number;

  /** `players` are twin numbers (0 or 1), in the order they take turns. */
  constructor(readonly players: readonly number[], seed: number, public difficulty: Difficulty = 'medium') {
    if (!players.length) throw new Error('PancakeGame needs at least one player');
    this.goal = this.rules.goal;
    this.spares = this.rules.spares;
    this.rand = seeded(seed);
    this.next = this.pour();
  }

  /** This level's numbers. */
  get rules(): (typeof LEVELS)[Difficulty] {
    return LEVELS[this.difficulty];
  }

  /** The twin whose turn it is. */
  get player(): number {
    return this.players[this.turn]!;
  }

  /** -1 to 1: how close to tipping, and to which side. */
  get lean(): number {
    return leanOf(this.tower, this.rules.balance);
  }

  /** Which side the next pancake should go to when the tower is about to tip. */
  get advice(): 'left' | 'right' | undefined {
    const l = this.lean;
    if (Math.abs(l) < WARN) return undefined;
    return l > 0 ? 'left' : 'right';
  }

  /** How far the tower's sway moves something this many pancakes up, right now. */
  swayAt(level: number): number {
    const size = this.rules.sway * level * (0.2 + 0.8 * Math.abs(this.lean));
    return size * Math.sin((this.clock / SWAY_MS) * Math.PI * 2);
  }

  /** How high the bottom of the next pancake is above the plate. */
  get nextY(): number {
    const top = this.tower.length * THICK;
    if (this.phase !== 'falling') return top + DROP;
    const t = Math.min(1, this.ms / FALL_MS);
    return top + DROP * (1 - t * t);
  }

  /** The button: let go of the pancake. */
  drop(): PancakeEvent[] {
    if (this.phase !== 'sliding') return [];
    this.phase = 'falling';
    this.ms = 0;
    return [{ kind: 'drop' }];
  }

  /** Time goes on: the pancake slides or falls, and the tower sways. */
  step(deltaMs: number): PancakeEvent[] {
    if (this.phase === 'over' || this.phase === 'ending') {
      if (this.phase === 'ending') this.clock += deltaMs;
      return [];
    }
    if (this.phase === 'falling' && this.ms + deltaMs >= FALL_MS) {
      // stop the clock at the moment it lands, so a slow device plays by the same rules
      const left = this.ms + deltaMs - FALL_MS;
      this.clock += FALL_MS - this.ms;
      const events = this.landed();
      return [...events, ...this.step(left)];
    }
    this.clock += deltaMs;
    this.ms += deltaMs;
    if (this.phase === 'sliding') this.next.x = slideAt(this.ms, periodFor(this.tower.length) * this.rules.slide, this.from);
    return [];
  }

  private landed(): PancakeEvent[] {
    const below = this.tower[this.tower.length - 1]?.x ?? 0;
    const off = this.next.x - (below + this.swayAt(this.tower.length));
    const events: PancakeEvent[] = [];
    if (Math.abs(off) > LAND) {
      this.spares--;
      events.push({ kind: 'flop', dir: off > 0 ? 1 : -1, pancake: this.next });
      if (this.spares === 0) return [...events, ...this.end('empty')];
    } else {
      const perfect = Math.abs(off) <= PERFECT;
      if (perfect) this.perfects++;
      this.tower.push({ kind: this.next.kind, x: below + (perfect ? 0 : off) });
      const lean = this.lean;
      if (Math.abs(lean) >= 1) return this.end('topple', lean > 0 ? 1 : -1);
      events.push({ kind: 'land', perfect });
      if (this.tower.length >= this.goal) return [...events, ...this.end('goal')];
    }
    this.turn = (this.turn + 1) % this.players.length;
    this.from = this.from === 1 ? -1 : 1; // the next one comes in from the other side
    this.next = this.pour();
    this.phase = 'sliding';
    this.ms = 0;
    return events;
  }

  private end(result: PancakeResult, dir: 1 | -1 = 1): PancakeEvent[] {
    this.phase = 'ending';
    this.result = result;
    return [result === 'topple' ? { kind: 'topple', dir } : { kind: result }];
  }

  /** The screen has shown how it ended: time for the panel. */
  finish(): void {
    if (this.phase === 'ending') this.phase = 'over';
  }

  /** A new tower: taller if the last one reached its goal. Another level starts at its own first goal. */
  again(seed: number, difficulty = this.difficulty): void {
    if (difficulty !== this.difficulty) {
      this.difficulty = difficulty;
      this.goal = this.rules.goal;
    } else if (this.result === 'goal') this.goal = Math.min(GOAL_MAX, this.goal + GOAL_STEP);
    this.rand = seeded(seed);
    this.result = undefined;
    this.tower = [];
    this.spares = this.rules.spares;
    this.perfects = 0;
    this.turn = 0;
    this.ms = this.clock = 0;
    this.from = -1;
    this.next = this.pour();
    this.phase = 'sliding';
  }

  /** The next pancake off the griddle, waiting at the edge. */
  private pour(): Pancake {
    return { x: this.from * SLIDE, kind: KINDS[Math.floor(this.rand() * KINDS.length)]! };
  }
}

/** "8 pancakes" / "1 pancake". */
export function pancakes(n: number): string {
  return `${n} pancake${n === 1 ? '' : 's'}`;
}

/** The line shown when a round ends. `names` are the players' names. */
export function roundMessage(g: PancakeGame, names: readonly string[]): string {
  const who = names.join(' and ');
  if (g.result === 'goal') return `${pancakes(g.tower.length)} high! Yum! Great stacking, ${who}!`;
  if (g.result === 'topple') return `Whoops, a pancake pile! It was ${g.tower.length} high.`;
  return `The batter is all gone! You stacked ${pancakes(g.tower.length)}.`;
}

// ---------------------------------------------------------------- the tallest tower
export const TALLEST_KEY = 'twin-adventure.pancakes';

/** Each level has its own tallest tower. Medium's is where it was before there were levels. */
const tallestKey = (d: Difficulty): string => (d === 'medium' ? TALLEST_KEY : `${TALLEST_KEY}-${d}`);

/** The tallest tower on this device (0 when there is none yet, or it can't be read). */
export function loadTallest(store: SettingStore | null, difficulty: Difficulty = 'medium'): number {
  try {
    const n = Number(store?.getItem(tallestKey(difficulty)) ?? 0);
    return Number.isInteger(n) && n > 0 && n <= GOAL_MAX ? n : 0;
  } catch {
    return 0;
  }
}

export function saveTallest(store: SettingStore | null, n: number, difficulty: Difficulty = 'medium'): void {
  try {
    store?.setItem(tallestKey(difficulty), String(n));
  } catch {
    // private browsing: the record lasts until the page reloads
  }
}
