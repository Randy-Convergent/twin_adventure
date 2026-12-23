/**
 * Fishing at the creek, in plain TypeScript so the rules are easy to test
 * (tests/unit/fishing.test.ts). The HUD scene draws it (src/ui/fishing-creek.ts).
 *
 * Gentle and silly: there is no hook. A cracker hangs on the end of the line, and a fish that likes
 * it holds on for a ride up, says hello, and splashes back into the creek.
 *
 * One button does it all. Press Action (or tap) to drop the cracker, and press again to pull it up
 * early. The first fish it touches, going down or coming up, grabs on. Each twin gets CASTS casts.
 * Fish swim by in five lanes, and the deeper ones are sillier and worth more stars, so the trick is
 * to wait for a gap in the fish above. With two players the twins take turns in the same creek, and
 * the most stars wins. Every kind of fish met goes in the fish book, which is kept on the device.
 *
 * Distances are in points (the HUD's 640 x 360 view). Depth is measured down from the water's top.
 */
import type { Difficulty } from './difficulty';
import { seeded } from './horse-ride';
import type { SettingStore } from './quests';
import type { Spot } from './scenarios';

// ---------------------------------------------------------------- the place on the map
/**
 * The fishing sign on the bank of the creek, past the archery target. World moves it onto open
 * ground; tests/unit/map.test.ts checks that the water is right beside it.
 */
export const FISHING_SPOT: Spot = { marker: 'archery', dx: 5, dy: 4 };
/** How close (px, from a twin's feet) to the foot of the sign Action starts the game. */
export const FISHING_REACH = 110;

// ---------------------------------------------------------------- the fish
export type FishId = 'giggle' | 'pajama' | 'bubblegum' | 'mustache' | 'cool' | 'party' | 'rainbow' | 'queen' | 'cat' | 'boot';

export interface FishKind {
  id: FishId;
  name: string;
  /** How deep it swims, and so how many stars it is worth. */
  stars: 1 | 2 | 3;
  /** What the screen says when it comes up. */
  hello: string;
}

export const FISH: readonly FishKind[] = [
  { id: 'giggle', name: 'Giggle Fish', stars: 1, hello: 'Hee hee! That tickles!' },
  { id: 'pajama', name: 'Pajama Fish', stars: 1, hello: 'Yawn! Is it bedtime?' },
  { id: 'bubblegum', name: 'Bubblegum Fish', stars: 1, hello: 'Pop! Want some gum?' },
  { id: 'mustache', name: 'Mister Mustache', stars: 2, hello: 'Good day to you!' },
  { id: 'cool', name: 'Cool Fish', stars: 2, hello: 'Nice cracker, dude.' },
  { id: 'party', name: 'Party Fish', stars: 2, hello: 'Woo-hoo! Is it my birthday?' },
  { id: 'rainbow', name: 'Rainbow Fish', stars: 2, hello: 'Look at all my colors!' },
  { id: 'queen', name: 'Queen Fish', stars: 3, hello: 'You may take a bow.' },
  { id: 'cat', name: 'Cat Fish', stars: 3, hello: 'Meow! I mean, blub!' },
  { id: 'boot', name: 'Crab in a Boot', stars: 3, hello: 'Knock first, please!' },
];

export function fishKind(id: FishId): FishKind {
  return FISH.find((f) => f.id === id)!;
}

// ---------------------------------------------------------------- the creek
/** How wide the creek is on screen, and how deep the cracker can go. */
export const CREEK_WIDTH = 600;
export const CREEK_DEPTH = 196;
/** Where the line goes down, from the creek's left edge. */
export const LINE_X = 330;
/** How far a fish swims past the edge before it comes back around. */
export const EDGE = 44;
const LAP = CREEK_WIDTH + EDGE * 2;
/** A fish grabs the cracker when it is this close (half a fish wide, half a fish tall). */
export const GRAB_X = 26;
export const GRAB_Y = 13;

/** The lanes: how deep, and which fish swim there (by their stars). */
export const LANES: readonly { depth: number; stars: 1 | 2 | 3 }[] = [
  { depth: 38, stars: 1 }, { depth: 74, stars: 1 }, { depth: 110, stars: 2 }, { depth: 146, stars: 2 }, { depth: 180, stars: 3 },
];
/** Two fish to a lane, half a lap apart. */
export const FISH_PER_LANE = 2;
const SLOWEST = 45;
const FASTEST = 75;
/** What each level changes: how fast the fish swim, times their usual speed. */
export const LEVELS: Record<Difficulty, { speed: number }> = { easy: { speed: 0.65 }, medium: { speed: 1 }, hard: { speed: 1.5 } };

/** One fish going round and round in its lane. */
export interface Swimmer {
  lane: number;
  depth: number;
  /** 1 swims right, -1 swims left. */
  dir: 1 | -1;
  /** Points per second. */
  speed: number;
  /** How far round its lap it starts. */
  start: number;
  /** The kinds it is, one after another: a different fish each time round. */
  kinds: readonly FishId[];
}

/** Stock the creek from a seed. Mister Mustache is always there at the start, right in the middle lane. */
export function makeCreek(seed: number, difficulty: Difficulty = 'medium'): Swimmer[] {
  const rand = seeded(seed);
  return LANES.flatMap(({ depth, stars }, lane) => {
    const pool = FISH.filter((f) => f.stars === stars).map((f) => f.id);
    const dir = rand() < 0.5 ? 1 : -1;
    const speed = Math.round((SLOWEST + rand() * (FASTEST - SLOWEST)) * LEVELS[difficulty].speed);
    const start = rand() * LAP;
    const first = lane === 2 ? pool.indexOf('mustache') : Math.floor(rand() * pool.length);
    return Array.from({ length: FISH_PER_LANE }, (_, n): Swimmer => ({
      lane, depth, dir, speed,
      start: (start + (n * LAP) / FISH_PER_LANE) % LAP,
      kinds: pool.map((_k, i) => pool[(first + n + i) % pool.length]!),
    }));
  });
}

/** Where a fish is after `ms`: how far across the creek, which time round this is, and what kind it is now. */
export function swimAt(s: Swimmer, ms: number): { x: number; lap: number; kind: FishId } {
  const along = s.start + (s.speed * ms) / 1000;
  const lap = Math.floor(along / LAP);
  const x = along - lap * LAP - EDGE;
  return { x: s.dir === 1 ? x : CREEK_WIDTH - x, lap, kind: s.kinds[lap % s.kinds.length]! };
}

// ---------------------------------------------------------------- the game
export const CASTS = 5;
/** How fast the cracker sinks, comes up empty, and comes up with a fish holding on (points per second). */
export const SINK_SPEED = 110;
export const PULL_SPEED = 190;
export const RIDE_SPEED = 140;
/** How long a fish says hello before it splashes back (ms), and how soon a press can hurry it along. */
export const HELLO_MS = 2400;
export const HURRY_MS = 700;
/** The longest step the game takes at once (ms), so a slow frame can't skip past a fish. */
export const MAX_STEP_MS = 34;

/** Something that happened, for the screen's words and the sounds. */
export type FishingEvent =
  | { kind: 'drop' }
  | { kind: 'grab'; fish: FishId }
  | { kind: 'hello'; fish: FishId }
  | { kind: 'splash'; fish: FishId }
  | { kind: 'empty' }
  | { kind: 'finish' };

/**
 * ready: the cracker hangs at the top. sinking, pulling: going down, coming up empty. riding: a
 * fish is holding on. hello: it is up on the bank. finished: this twin's casts are used up.
 */
export type FishingPhase = 'ready' | 'sinking' | 'pulling' | 'riding' | 'hello' | 'finished' | 'over';

/** One round: whose turn it is, where the cracker is, and the fish met so far. */
export class FishingGame {
  phase: FishingPhase = 'ready';
  /** Index into `players` of whoever is fishing now. */
  turn = 0;
  creek: Swimmer[];
  /** Time in the creek (ms). The fish keep swimming the whole turn. */
  clock = 0;
  /** How deep the cracker is. */
  depth = 0;
  /** Casts left this turn, with the one in the water already taken off. */
  casts = CASTS;
  /** The fish holding on or saying hello. */
  fish?: FishId;
  private helloMs = 0;
  /** For each swimmer, the lap it was caught on: it stays out of sight until it comes round again. */
  private gone = new Map<Swimmer, number>();
  /** Stars, and the fish met, per player (same order as `players`). */
  scores: number[];
  met: FishId[][];

  /** `players` are twin numbers (0 or 1), in the order they fish. `seed` picks the fish. */
  constructor(readonly players: readonly number[], private seed = 1, public difficulty: Difficulty = 'medium') {
    if (!players.length) throw new Error('FishingGame needs at least one player');
    this.creek = makeCreek(seed, difficulty);
    this.scores = players.map(() => 0);
    this.met = players.map(() => []);
  }

  /** The twin fishing now. */
  get player(): number {
    return this.players[this.turn]!;
  }

  /** The fish in the water now, without the ones that were just caught. */
  get swimming(): { swimmer: Swimmer; x: number; kind: FishId }[] {
    return this.creek.flatMap((swimmer) => {
      const { x, lap, kind } = swimAt(swimmer, this.clock);
      return this.gone.get(swimmer) === lap ? [] : [{ swimmer, x, kind }];
    });
  }

  /** The one button: drop the cracker, pull it up early, or say goodbye to the fish. */
  press(): FishingEvent[] {
    if (this.phase === 'ready') {
      this.phase = 'sinking';
      this.casts--;
      return [{ kind: 'drop' }];
    }
    if (this.phase === 'sinking') this.phase = 'pulling';
    else if (this.phase === 'hello' && this.helloMs >= HURRY_MS) return this.letGo();
    return [];
  }

  /** Move time on by `ms` and return what happened. */
  step(ms: number): FishingEvent[] {
    const events: FishingEvent[] = [];
    let left = Math.max(0, ms);
    while (left > 0 && this.phase !== 'finished' && this.phase !== 'over') {
      const dt = Math.min(MAX_STEP_MS, left);
      left -= dt;
      this.stepOnce(dt, events);
    }
    return events;
  }

  private stepOnce(dt: number, events: FishingEvent[]): void {
    this.clock += dt;
    const s = dt / 1000;
    if (this.phase === 'hello') {
      this.helloMs += dt;
      if (this.helloMs >= HELLO_MS) events.push(...this.letGo());
      return;
    }
    if (this.phase === 'riding') {
      this.depth = Math.max(0, this.depth - RIDE_SPEED * s);
      if (this.depth > 0) return;
      this.phase = 'hello';
      this.helloMs = 0;
      this.scores[this.turn]! += fishKind(this.fish!).stars;
      this.met[this.turn]!.push(this.fish!);
      events.push({ kind: 'hello', fish: this.fish! });
      return;
    }
    if (this.phase === 'sinking') {
      this.depth = Math.min(CREEK_DEPTH, this.depth + SINK_SPEED * s);
      if (this.depth >= CREEK_DEPTH) this.phase = 'pulling';
    } else if (this.phase === 'pulling') this.depth = Math.max(0, this.depth - PULL_SPEED * s);
    else return;
    const near = this.swimming.find((f) => Math.abs(f.x - LINE_X) <= GRAB_X && Math.abs(f.swimmer.depth - this.depth) <= GRAB_Y);
    if (near) {
      this.gone.set(near.swimmer, swimAt(near.swimmer, this.clock).lap);
      this.fish = near.kind;
      this.phase = 'riding';
      events.push({ kind: 'grab', fish: near.kind });
    } else if (this.phase === 'pulling' && this.depth === 0) {
      events.push({ kind: 'empty' }, ...this.castDone());
    }
  }

  /** The fish splashes back into the creek. */
  private letGo(): FishingEvent[] {
    const fish = this.fish!;
    this.fish = undefined;
    return [{ kind: 'splash', fish }, ...this.castDone()];
  }

  private castDone(): FishingEvent[] {
    this.depth = 0;
    this.phase = this.casts > 0 ? 'ready' : 'finished';
    return this.phase === 'finished' ? [{ kind: 'finish' }] : [];
  }

  /** After a turn ends: the next twin fishes in the same creek, or the round is over. */
  next(): void {
    if (this.phase !== 'finished') return;
    if (this.turn + 1 < this.players.length) {
      this.turn++;
      this.startTurn();
    } else this.phase = 'over';
  }

  /** Start a new round with new fish, on another level if one is given. */
  again(seed = this.seed + 1, difficulty = this.difficulty): void {
    this.difficulty = difficulty;
    this.seed = seed;
    this.creek = makeCreek(seed, difficulty);
    this.turn = 0;
    this.scores = this.players.map(() => 0);
    this.met = this.players.map(() => []);
    this.startTurn();
  }

  private startTurn(): void {
    this.clock = 0;
    this.depth = 0;
    this.casts = CASTS;
    this.fish = undefined;
    this.gone.clear();
    this.phase = 'ready';
  }

  /** Which players (indexes into `players`) have the most stars: one winner, or everyone tied. */
  get leaders(): number[] {
    const best = Math.max(...this.scores);
    return this.scores.flatMap((s, i) => (s === best ? [i] : []));
  }
}

/** The line shown when a round ends. `names` are the players' names in fishing order. */
export function roundMessage(game: FishingGame, names: readonly string[]): string {
  if (game.players.length === 1) {
    const n = game.met[0]!.length;
    if (n === 0) return `The fish were shy today, ${names[0]}. Try again?`;
    if (n === CASTS) return `A fish on every cast! Great fishing, ${names[0]}!`;
    return `${names[0]} met ${n} silly ${n === 1 ? 'friend' : 'friends'}!`;
  }
  const top = game.leaders;
  if (top.length > 1) return "It's a tie! Great fishing, both of you!";
  return `${names[top[0]!]} wins this round! Great fishing!`;
}

// ---------------------------------------------------------------- the fish book
export const FISH_BOOK_KEY = 'twin-adventure.fish-book';

/** Every kind of fish met so far on this device. Anything unreadable is an empty book. */
export function loadFishBook(store: SettingStore | null): Set<FishId> {
  try {
    const saved: unknown = JSON.parse(store?.getItem(FISH_BOOK_KEY) ?? '[]');
    return new Set(FISH.map((f) => f.id).filter((id) => Array.isArray(saved) && saved.includes(id)));
  } catch {
    return new Set();
  }
}

export function saveFishBook(store: SettingStore | null, book: ReadonlySet<FishId>): void {
  try {
    store?.setItem(FISH_BOOK_KEY, JSON.stringify([...book]));
  } catch {
    // private browsing: the book lasts until the page reloads
  }
}
