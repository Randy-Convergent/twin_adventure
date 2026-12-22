/**
 * Stopping a round of golf and carrying on later, in plain TypeScript (tests/unit/golf-round.test.ts).
 * Nine holes can be a lot for one sitting, so the round is kept after every swing: which hole, every
 * score, and where the ball is. Amelia alone, Madison alone and both together each keep their own round.
 * Each twin's best full round is kept too.
 */
import { CourseGame, MAX_OVER, type Hole } from './golf';
import type { SettingStore } from './quests';

/** Saved with every other `twin-adventure.*` key, so they travel in the save file too. */
export const ROUNDS_KEY = 'twin-adventure.golf-rounds';
export const BEST_KEY = 'twin-adventure.golf-best';

/** A round in progress. `course` names the holes it was played on, so a changed course starts afresh. */
export interface SavedRound {
  course: string;
  players: number[];
  hole: number;
  turn: number;
  order: number[];
  cards: (number | null)[][];
  strokes: number;
  ball: { x: number; y: number };
}

/** Who is playing, whichever of them goes first: "0", "1" or "0+1". */
export function partyKey(players: readonly number[]): string {
  return [...players].sort().join('+');
}

export function courseId(holes: readonly Hole[]): string {
  return holes.map((h) => `${h.name}/${h.par}/${h.yards ?? 0}`).join(',');
}

/** The round as it stands, or undefined when there is nothing to come back to (not started, or finished). */
export function snapshot(g: CourseGame): SavedRound | undefined {
  if (g.phase === 'over' || (!g.strokes && g.cards.every((c) => c[0] === undefined))) return undefined;
  return {
    course: courseId(g.holes), players: [...g.players], hole: g.hole, turn: g.turn, order: [...g.order],
    cards: g.cards.map((c) => c.map((n) => n ?? null)), strokes: g.strokes, ball: { ...g.ball },
  };
}

/** A game carrying on from a saved round, or undefined if the round doesn't fit this course. */
export function resume(r: SavedRound | undefined, holes: readonly Hole[]): CourseGame | undefined {
  if (!r || !fits(r, holes)) return undefined;
  const g = new CourseGame(r.players, holes);
  g.hole = r.hole;
  g.turn = r.turn;
  g.order = [...r.order];
  g.cards = r.cards.map((c) => c.map((n) => n ?? undefined));
  g.strokes = r.strokes;
  g.ball = { ...r.ball };
  return g;
}

/** Whether every part of a saved round makes sense here (a file on disk can hold anything). */
function fits(r: SavedRound, holes: readonly Hole[]): boolean {
  const whole = (n: unknown, max: number) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= max;
  if (r.course !== courseId(holes) || !whole(r.hole, holes.length - 1)) return false;
  const h = holes[r.hole]!;
  const n = Array.isArray(r.players) ? r.players.length : 0;
  if (n < 1 || n > 2 || new Set(r.players).size !== n || !r.players.every((p) => whole(p, 1))) return false;
  if (!Array.isArray(r.order) || r.order.length !== n || new Set(r.order).size !== n || !r.order.every((i) => whole(i, n - 1))) return false;
  if (!whole(r.turn, n - 1) || !whole(r.strokes, h.par + MAX_OVER - 1)) return false;
  // a score for every hole that is finished, and none yet for the rest
  const played = (who: number, hole: number) => hole < r.hole || (hole === r.hole && r.order.indexOf(who) < r.turn);
  if (!Array.isArray(r.cards) || r.cards.length !== n) return false;
  if (!r.cards.every((c, who) => Array.isArray(c) && c.length === holes.length
    && c.every((s, i) => (played(who, i) ? whole(s, holes[i]!.par + MAX_OVER) && s! > 0 : s === null)))) return false;
  const b = r.ball;
  return Number.isFinite(b?.x) && Number.isFinite(b?.y) && b.x >= 0 && b.y >= 0 && b.x <= h.width && b.y <= h.height;
}

function read<T>(store: SettingStore | null, key: string): Record<string, T> {
  try {
    const saved: unknown = JSON.parse(store?.getItem(key) ?? '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? (saved as Record<string, T>) : {};
  } catch {
    return {};
  }
}

function write(store: SettingStore | null, key: string, value: unknown): void {
  try {
    store?.setItem(key, JSON.stringify(value));
  } catch {
    // storage is full or off: golf still works, it just isn't kept
  }
}

/** Keep this round for later; a finished one (or one not started) is taken out. */
export function keepRound(store: SettingStore | null, g: CourseGame): void {
  const rounds = read<SavedRound>(store, ROUNDS_KEY);
  const key = partyKey(g.players);
  const now = snapshot(g);
  if (now) rounds[key] = now;
  else delete rounds[key];
  write(store, ROUNDS_KEY, rounds);
}

/** The round these twins left, ready to play on, if there is one. */
export function keptRound(store: SettingStore | null, players: readonly number[], holes: readonly Hole[]): CourseGame | undefined {
  const g = resume(read<SavedRound>(store, ROUNDS_KEY)[partyKey(players)], holes);
  return g && partyKey(g.players) === partyKey(players) ? g : undefined;
}

/**
 * A finished round: keep each twin's total if it is their best on this course. Returns the players
 * (indexes into g.players) who beat an earlier best; a first round sets one without beating anything.
 */
export function keepBest(store: SettingStore | null, g: CourseGame): number[] {
  const best = read<{ course: string; strokes: number }>(store, BEST_KEY);
  const course = courseId(g.holes);
  const beat: number[] = [];
  g.players.forEach((twin, i) => {
    const old = best[twin]?.course === course && Number.isFinite(best[twin].strokes) ? best[twin].strokes : undefined;
    const total = g.totals[i]!;
    if (old !== undefined && total < old) beat.push(i);
    if (old === undefined || total < old) best[twin] = { course, strokes: total };
  });
  write(store, BEST_KEY, best);
  return beat;
}
