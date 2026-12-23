/**
 * The best scores in the minigames, in plain TypeScript (tests/unit/bests.test.ts). They are kept on
 * the device, so each twin has something to beat next time. ui/best-score.ts shows them when a round
 * ends.
 *
 * Each twin has her own best. The games the twins play as a team (the drone, the snowball fight, strawberry tag,
 * Stormy's cat tree) also have one best for the two of them together. A first score sets a best without beating anything, so
 * "New best!" always means better than last time.
 *
 * Each level (services/difficulty.ts) has its own bests, so an easy round never hides a hard one. Medium's are
 * kept under the game's plain name, where they were before there were levels.
 *
 * Golf, the pancake stack, fishing and the library keep their own records.
 */
import { stars } from './bird-chase';
import { DIFFICULTY_NAMES, type Difficulty } from './difficulty';
import { points } from './hoops';
import { apples } from './horse-ride';
import type { SettingStore } from './quests';

/** Like every `twin-adventure.*` key, it goes in the save file, and a fresh start erases it. */
export const BESTS_KEY = 'twin-adventure.bests';

interface BestDef {
  words: (n: number) => string;
  less?: boolean;
}

/** The games with a best score: how to say one, and whether a smaller number is better (a time). */
export const BEST_GAMES = {
  hoops: { words: points },
  archery: { words: points },
  horses: { words: apples },
  bird: { words: stars },
  lava: { words: seconds, less: true },
  drone: { words: stars },
  snowball: { words: hats },
  garden: { words: gardens },
  cattree: { words: trees },
  topgolf: { words: points },
} satisfies Record<string, BestDef>;
export type BestGame = keyof typeof BEST_GAMES;

/** Whose best it is: a twin (0 or 1), or the two of them together. */
export type Who = number | 'team';

/** How a round went for one of them. No score (or 0) means there is nothing to keep, like not reaching the slide. */
export interface RoundScore {
  who: Who;
  score?: number;
}

export interface Best {
  who: Who;
  /** The best score now, this round included. Undefined while there is none. */
  score?: number;
  /** This round beat an earlier best. */
  beat: boolean;
}

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)} seconds`;
}

function hats(n: number): string {
  return `${n} snowy ${n === 1 ? 'hat' : 'hats'}`;
}

function gardens(n: number): string {
  return `${n} ${n === 1 ? 'garden' : 'gardens'}`;
}

function trees(n: number): string {
  return `${n} ${n === 1 ? 'tree' : 'trees'} in a row`;
}

type Saved = Record<string, Record<string, number>>;

const isScore = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;

function load(store: SettingStore | null): Saved {
  const out: Saved = {};
  try {
    const saved: unknown = JSON.parse(store?.getItem(BESTS_KEY) ?? '{}');
    if (!saved || typeof saved !== 'object') return out;
    for (const [game, scores] of Object.entries(saved)) {
      if (scores && typeof scores === 'object') out[game] = Object.fromEntries(Object.entries(scores).filter((e): e is [string, number] => isScore(e[1])));
    }
  } catch {
    // nothing stored, or not readable: no bests yet
  }
  return out;
}

/** A round is over: keep every score that is a new best, and say where each one stands now. */
export function keepBests(store: SettingStore | null, game: BestGame, round: readonly RoundScore[], difficulty: Difficulty = 'medium'): Best[] {
  const def: BestDef = BEST_GAMES[game];
  const saved = load(store);
  const mine = (saved[difficulty === 'medium' ? game : `${game}-${difficulty}`] ??= {});
  const out = round.map(({ who, score }): Best => {
    const old = mine[who];
    if (!isScore(score)) return { who, score: old, beat: false };
    const better = old === undefined || (def.less ? score < old : score > old);
    if (better) mine[who] = score;
    return { who, score: mine[who], beat: better && old !== undefined };
  });
  try {
    store?.setItem(BESTS_KEY, JSON.stringify(saved));
  } catch {
    // storage is full or off: the game still works, the best just isn't kept
  }
  return out;
}

/** The twins (or the team) a round's one shared score belongs to. */
export function teamOf(twins: readonly number[]): Who {
  return twins.length > 1 ? 'team' : twins[0]!;
}

/** The line under the scores: "Best so far: 4 points" ("Best on Easy: 4 points"), or each twin's. Undefined while there is no best. */
export function bestLine(game: BestGame, bests: readonly Best[], names: readonly string[], difficulty: Difficulty = 'medium'): string | undefined {
  const { words } = BEST_GAMES[game];
  const known = bests.filter((b) => b.score !== undefined);
  if (!known.length) return undefined;
  const best = difficulty === 'medium' ? 'Best so far' : `Best on ${DIFFICULTY_NAMES[difficulty]}`;
  if (bests.length === 1) return `${best}: ${words(known[0]!.score!)}`;
  return `${best}: ${known.map((b) => `${nameOf(b.who, names)} ${words(b.score!)}`).join('   ·   ')}`;
}

/** What the badge says when somebody beat a best. Undefined when nobody did. */
export function newBestWords(bests: readonly Best[], names: readonly string[]): string | undefined {
  const beat = bests.filter((b) => b.beat);
  if (!beat.length) return undefined;
  if (beat.length > 1) return 'New best for both of you!';
  return beat[0]!.who === 'team' ? 'New team best!' : `New best, ${nameOf(beat[0]!.who, names)}!`;
}

function nameOf(who: Who, names: readonly string[]): string {
  return who === 'team' ? 'Team' : names[who] ?? '';
}
