/**
 * Stormy's cat tree, in plain TypeScript (tests/unit/cat-tree.test.ts): a climb, seen from the side.
 *
 * Stormy sits at the very top of a tall gray cat tree and tosses her toys down. The twins climb the
 * rope posts from shelf to shelf, hop over the toys, and find the jingle bells that fell off
 * Stormy's collar. With every bell found, the rope to Stormy's perch rolls down. A toy that bumps a climber sends her on a
 * silly tumble to the shelf below; she giggles, gets up, and nothing can bump her for a moment. Too
 * many bumps on one tree and Stormy wins that one. Reaching the top means petting Stormy, and the
 * next tree is a little faster, with other shelves, other toys and another room around it.
 *
 * Two players climb at the same time, as a team: they share the bells and the bumps, and the tree is climbed when
 * both are at the top. While one is petting Stormy, Stormy is too happy to throw as often.
 *
 * A fish treat on a shelf makes Stormy stop to eat for a few seconds.
 *
 * The screen (ui/cat-tree.ts) calls step() every frame, and draws everything where this file says.
 * Places are in points: x from the left edge, y down from the top.
 */
import type { Difficulty } from './difficulty';
import { hoopsKey } from './hoops';
import { KEYS, keyButton } from './players';

// ---------------------------------------------------------------- numbers to tune
/** The room the tree stands in. */
export const W = 392;
export const H = 312;
/** The height of the floor, then of each row of shelves going up. The last is Stormy's perch. */
export const ROWS = [304, 254, 204, 154, 104, 58] as const;
export const TOP_ROW = ROWS.length - 1;

/** How fast a climber runs and climbs (points a second). */
export const RUN = 78;
export const CLIMB = 54;
/** A jump: up at this speed, pulled down by this much. It lifts her about 30 points for 0.6 s. */
export const JUMP = 195;
export const GRAVITY = 630;
/** How close (points) to the middle of a post she must be to climb it. */
export const GRAB = 11;
/** How far (points) a climber's body reaches from her feet: up, and to each side. A little small, to be kind. */
export const TALL = 27;
const WIDE = 5;
/** On a post only her middle counts, so a toy rolling over the top of it is easier to wait for. */
const TALL_CLIMBING = 20;

/** The bumps a tree allows: for one climber, and for two together. */
export const BUMPS = { 1: 6, 2: 9 } as const;
/** How long a tumble takes, and how long nothing can bump her after it (ms). */
export const TUMBLE_MS = 900;
export const SAFE_MS = 1800;
/** How long Stormy eats a fish treat (ms). She throws nothing then. */
export const TREAT_MS = 5000;
/** How long Stormy wiggles before a throw, so everyone sees it coming (ms). */
export const WINDUP_MS = 600;
/** The first throw comes this soon (ms). */
const FIRST_THROW_MS = 1200;
/** The time between throws on the first tree, how much less on each one after it, and the least it gets (ms). */
const THROW_MS = 3400;
const THROW_LESS_MS = 260;
const THROW_LEAST_MS = 1900;
/** With one climber up there already, Stormy waits this many times longer. */
const HAPPY = 1.7;
/** How fast the toys go, how much faster on each tree, and the most it gets (times the speeds in TOYS). */
const FASTER = 0.07;
const FASTEST = 1.5;
/** What each level changes: the bumps a tree allows, and the time between throws and the toys' speed (times the usual). */
export const LEVELS: Record<Difficulty, { bumps: Record<1 | 2, number>; wait: number; speed: number }> = {
  easy: { bumps: { 1: 8, 2: 12 }, wait: 1.4, speed: 0.8 },
  medium: { bumps: BUMPS, wait: 1, speed: 1 },
  hard: { bumps: { 1: 5, 2: 7 }, wait: 0.85, speed: 1.15 },
};
/** 3, 2, 1, go: how long each number stays (ms). */
export const COUNT_MS = 650;

/** The toys: their size (radius, points) and how fast they go on the first tree (points a second). */
export const TOYS = {
  /** A ball of yarn rolls along. */
  yarn: { size: 8, speed: 60, from: 1 },
  /** A bouncy ball goes in big hops: run under it, or hop over it when it is low. */
  ball: { size: 7, speed: 50, from: 2 },
  /** A wind-up mouse dashes, stops to think, and dashes on. */
  mouse: { size: 6, speed: 92, from: 3 },
} as const;
export type ToyKind = keyof typeof TOYS;
/** How high the bouncy ball hops, and how far each hop takes it (points). */
export const HOP = 44;
export const HOP_LONG = 84;
/** The mouse dashes this long, then stops this long (ms). */
const DASH_MS = 900;
const STOP_MS = 550;

// ---------------------------------------------------------------- the trees
export interface Shelf {
  row: number;
  left: number;
  right: number;
}
/** A rope post to climb, from the shelf (or floor) on one row up to the next row. */
export interface Post {
  x: number;
  row: number;
}
export interface Spot {
  x: number;
  row: number;
}
export interface Tree {
  shelves: readonly Shelf[];
  posts: readonly Post[];
  treats: readonly Spot[];
  /** The jingle bells to find before the rope to the perch rolls down. */
  bells: readonly Spot[];
  /** Where Stormy sits on her perch. */
  stormy: number;
}

const FLOOR: Shelf = { row: 0, left: 0, right: W };

/**
 * The trees, by hand. A shelf that reaches the side of the room is closed there; a toy always rolls
 * to an open end and drops to the row below, so every open end needs a shelf (or the floor) under it.
 */
const TREES: readonly Tree[] = [
  {
    // two sides to climb, with the toys snaking down through the middle and around the outside
    stormy: 196,
    shelves: [
      FLOOR, { row: 1, left: 50, right: 342 }, { row: 2, left: 0, right: 166 }, { row: 2, left: 226, right: W },
      { row: 3, left: 50, right: 342 }, { row: 4, left: 0, right: 166 }, { row: 4, left: 226, right: W }, { row: 5, left: 128, right: 264 },
    ],
    posts: [
      { x: 150, row: 0 }, { x: 242, row: 0 }, { x: 74, row: 1 }, { x: 318, row: 1 }, { x: 136, row: 2 }, { x: 256, row: 2 },
      { x: 74, row: 3 }, { x: 318, row: 3 }, { x: 146, row: 4 }, { x: 246, row: 4 },
    ],
    treats: [{ x: 196, row: 3 }],
    bells: [{ x: 326, row: 1 }, { x: 18, row: 2 }, { x: 374, row: 2 }, { x: 18, row: 4 }, { x: 374, row: 4 }],
  },
  {
    // one long zigzag, with a shortcut in the middle
    stormy: 72,
    shelves: [
      FLOOR, { row: 1, left: 56, right: W }, { row: 2, left: 0, right: 336 }, { row: 3, left: 56, right: W }, { row: 4, left: 0, right: 336 }, { row: 5, left: 0, right: 140 },
    ],
    posts: [
      { x: 352, row: 0 }, { x: 206, row: 0 }, { x: 88, row: 1 }, { x: 286, row: 1 }, { x: 304, row: 2 }, { x: 160, row: 2 },
      { x: 92, row: 3 }, { x: 250, row: 3 }, { x: 118, row: 4 },
    ],
    treats: [{ x: 376, row: 3 }],
    bells: [{ x: 376, row: 1 }, { x: 146, row: 1 }, { x: 18, row: 2 }, { x: 206, row: 3 }, { x: 318, row: 4 }],
  },
  {
    // small shelves like steps: the toys fall a lot, and so can the twins
    stormy: 316,
    shelves: [
      FLOOR, { row: 1, left: 0, right: 262 }, { row: 1, left: 306, right: W }, { row: 2, left: 56, right: 190 }, { row: 2, left: 230, right: W },
      { row: 3, left: 0, right: 262 }, { row: 3, left: 306, right: W }, { row: 4, left: 60, right: W }, { row: 5, left: 248, right: 384 },
    ],
    posts: [
      { x: 36, row: 0 }, { x: 348, row: 0 }, { x: 92, row: 1 }, { x: 244, row: 1 }, { x: 334, row: 1 }, { x: 154, row: 2 }, { x: 246, row: 2 }, { x: 366, row: 2 },
      { x: 84, row: 3 }, { x: 212, row: 3 }, { x: 328, row: 3 }, { x: 268, row: 4 },
    ],
    treats: [{ x: 16, row: 3 }],
    bells: [{ x: 374, row: 1 }, { x: 72, row: 2 }, { x: 290, row: 2 }, { x: 140, row: 3 }, { x: 376, row: 4 }],
  },
];

const flip = (t: Tree): Tree => ({
  stormy: W - t.stormy,
  shelves: t.shelves.map((s) => ({ row: s.row, left: W - s.right, right: W - s.left })),
  posts: t.posts.map((p) => ({ ...p, x: W - p.x })),
  treats: t.treats.map((s) => ({ ...s, x: W - s.x })),
  bells: t.bells.map((s) => ({ ...s, x: W - s.x })),
});

/** The shelves of tree number `level` (from 1): every tree in turn, then all of them the other way around. */
export function treeFor(level: number): Tree {
  const t = TREES[(level - 1) % TREES.length]!;
  return Math.floor((level - 1) / TREES.length) % 2 ? flip(t) : t;
}

/** The room around the tree, a new one each time. */
export const ROOMS = ['sunny', 'rainy', 'bedtime', 'clouds'] as const;
export type Room = (typeof ROOMS)[number];
export const roomFor = (level: number): Room => ROOMS[(level - 1) % ROOMS.length]!;

/** The toys Stormy has on this tree. */
export function toysFor(level: number): ToyKind[] {
  return (Object.keys(TOYS) as ToyKind[]).filter((k) => TOYS[k].from <= level);
}
export const throwMs = (level: number): number => Math.max(THROW_LEAST_MS, THROW_MS - (level - 1) * THROW_LESS_MS);
export const speedUp = (level: number): number => Math.min(FASTEST, 1 + (level - 1) * FASTER);

/** The shelf on a row that x is on, if there is one. `give`: how far past its end still counts. */
export function shelfAt(tree: Tree, row: number, x: number, give = 0): Shelf | undefined {
  return tree.shelves.find((s) => s.row === row && x >= s.left - give && x <= s.right + give);
}

// ---------------------------------------------------------------- who and what is on the tree
export type Mood = 'stand' | 'climb' | 'air' | 'tumble' | 'top';

export interface Climber {
  /** Which player (0 or 1). */
  player: number;
  x: number;
  /** Her feet. */
  y: number;
  vy: number;
  mood: Mood;
  /** The row she stands on, was last on, or is climbing up from. */
  row: number;
  post?: Post;
  facing: 'left' | 'right';
  /** Moving this frame, so the picture walks or climbs. */
  moving: boolean;
  /** Left of her tumble, and of the time nothing can bump her (ms). */
  tumble: number;
  safe: number;
  /** Which way she is steering, held until it changes. */
  wantX: number;
  wantY: number;
  /** A jump pressed just before landing still counts, for this long (ms). */
  jump: number;
}

export interface Toy {
  id: number;
  kind: ToyKind;
  x: number;
  /** Its middle. */
  y: number;
  /** The shelf it is on, or nothing while it drops. */
  shelf?: Shelf;
  /** The row it is on, or dropped from. */
  row: number;
  dir: 1 | -1;
  vy: number;
  /** How far it has gone along this shelf (points), and for how long (ms). */
  gone: number;
  time: number;
}

export type TreeEvent =
  | { kind: 'count'; n: number }
  | { kind: 'go' }
  | { kind: 'throw'; toy: ToyKind }
  | { kind: 'jump'; player: number }
  | { kind: 'bump'; player: number; toy: ToyKind; x: number; y: number }
  | { kind: 'bell'; spot: Spot; left: number }
  | { kind: 'treat'; spot: Spot }
  | { kind: 'top'; player: number }
  | { kind: 'over'; won: boolean };

/** Rules move on in small, equal steps, so a slow iPad plays the same game as a fast one. */
const TICK_MS = 1000 / 120;
const JUMP_EARLY_MS = 130;

export class CatTreeGame {
  level: number;
  tree!: Tree;
  room!: Room;
  phase: 'count' | 'playing' | 'over' = 'count';
  climbers: Climber[] = [];
  toys: Toy[] = [];
  treats: Spot[] = [];
  /** The bells still to find. */
  bells: Spot[] = [];
  bumps = 0;
  won = false;
  /** Trees climbed one after another, without Stormy winning one. */
  streak = 0;
  /** Stormy eats for this much longer (ms). */
  eating = 0;
  /** Until the next throw (ms); under WINDUP_MS she is wiggling. */
  next = 0;
  /** The toy she throws next. */
  holding: ToyKind = 'yarn';
  /** The side of her perch it goes over. */
  side: 1 | -1 = 1;
  /** The number on screen before the start: 3, 2, 1. */
  count = 3;
  private wait = COUNT_MS;
  private left = 0;
  private ids = 0;
  private readonly events: TreeEvent[] = [];
  private readonly random: () => number;

  constructor(readonly players: 1 | 2, seed = 1, level = 1, public difficulty: Difficulty = 'medium') {
    this.random = rng(seed);
    this.level = level;
    this.start();
  }

  get maxBumps(): number {
    return LEVELS[this.difficulty].bumps[this.players];
  }

  get bumpsLeft(): number {
    return Math.max(0, this.maxBumps - this.bumps);
  }

  /** The posts that can be climbed now: the last ones only once every bell is found. */
  get posts(): readonly Post[] {
    return this.bells.length ? this.tree.posts.filter((p) => p.row < TOP_ROW - 1) : this.tree.posts;
  }

  /** Is Stormy about to throw? */
  get windup(): boolean {
    return this.phase === 'playing' && this.eating <= 0 && this.next < WINDUP_MS;
  }

  /** After a round: the next tree if this one was climbed, or the same one again. Another difficulty starts over at the first tree. */
  again(difficulty = this.difficulty): void {
    if (difficulty !== this.difficulty) {
      this.difficulty = difficulty;
      this.level = 1;
      this.streak = 0;
    } else if (this.won) this.level++;
    else this.streak = 0;
    this.start();
  }

  private start(): void {
    this.tree = treeFor(this.level);
    this.room = roomFor(this.level);
    this.phase = 'count';
    this.count = 3;
    this.wait = COUNT_MS;
    this.won = false;
    this.bumps = 0;
    this.toys = [];
    this.treats = [...this.tree.treats];
    this.bells = [...this.tree.bells];
    this.eating = 0;
    this.next = FIRST_THROW_MS;
    this.holding = 'yarn';
    this.pickSide();
    this.climbers = Array.from({ length: this.players }, (_, player): Climber => ({
      player, x: this.players === 1 ? W / 2 : W / 2 + (player ? 26 : -26), y: ROWS[0], vy: 0, mood: 'stand', row: 0, facing: player ? 'left' : 'right',
      moving: false, tumble: 0, safe: 0, wantX: 0, wantY: 0, jump: 0,
    }));
  }

  /** Which way a player is steering: -1, 0 or 1 each way. It holds until the next call. */
  steer(player: number, x: number, y: number): void {
    const c = this.climbers[player];
    if (c) Object.assign(c, { wantX: Math.sign(x), wantY: Math.sign(y) });
  }

  jump(player: number): void {
    const c = this.climbers[player];
    if (c && this.phase === 'playing') c.jump = JUMP_EARLY_MS;
  }

  /** Move everything on. Returns what happened, in order. */
  step(ms: number): TreeEvent[] {
    // a long pause (another app on the iPad) is not played out
    this.left += Math.min(ms, 100);
    while (this.left >= TICK_MS) {
      this.left -= TICK_MS;
      this.tick(TICK_MS);
    }
    return this.events.splice(0);
  }

  private tick(ms: number): void {
    if (this.phase === 'over') return;
    if (this.phase === 'count') {
      if (this.count === 3 && this.wait === COUNT_MS) this.events.push({ kind: 'count', n: 3 });
      this.wait -= ms;
      if (this.wait > 0) return;
      this.wait += COUNT_MS;
      this.count--;
      if (this.count) this.events.push({ kind: 'count', n: this.count });
      else {
        this.phase = 'playing';
        this.events.push({ kind: 'go' });
      }
      return;
    }
    this.stormy(ms);
    for (const c of this.climbers) this.move(c, ms);
    for (const t of this.toys) this.roll(t, ms);
    this.toys = this.toys.filter((t) => t.x > -20 && t.x < W + 20);
    this.meet();
  }

  // ------------------------------------------------------------------ Stormy
  private stormy(ms: number): void {
    if (this.eating > 0) {
      this.eating = Math.max(0, this.eating - ms);
      return;
    }
    this.next -= ms;
    if (this.next > 0) return;
    const kind = this.holding;
    this.toys.push({ id: ++this.ids, kind, x: this.edge(this.side), y: ROWS[TOP_ROW] - TOYS[kind].size, row: TOP_ROW, dir: this.side, vy: 0, gone: 0, time: 0 });
    this.events.push({ kind: 'throw', toy: kind });
    const happy = this.climbers.some((c) => c.mood === 'top') ? HAPPY : 1;
    this.next = throwMs(this.level) * LEVELS[this.difficulty].wait * happy * (0.85 + 0.3 * this.random());
    const toys = toysFor(this.level);
    this.holding = toys[Math.floor(this.random() * toys.length)]!;
    this.pickSide();
  }

  /** Where a toy goes over the edge of the perch. */
  edge(side: 1 | -1): number {
    const perch = this.tree.shelves.find((s) => s.row === TOP_ROW)!;
    const { size } = TOYS[this.holding];
    return side > 0 ? perch.right + size : perch.left - size;
  }

  /** The next throw goes over the side with a shelf below, taking turns when both have one. */
  private pickSide(): void {
    const open = ([1, -1] as const).filter((side) => shelfAt(this.tree, TOP_ROW - 1, this.edge(side)));
    this.side = open.length > 1 ? (-this.side as 1 | -1) : open[0]!;
  }

  // ------------------------------------------------------------------ toys
  private roll(t: Toy, ms: number): void {
    const s = ms / 1000;
    const { size, speed } = TOYS[t.kind];
    t.time += ms;
    if (!t.shelf) {
      t.vy += GRAVITY * 0.7 * s;
      const before = t.y + size;
      t.y += t.vy * s;
      for (let row = t.row; row >= 0; row--) {
        const y = ROWS[row]!;
        const shelf = before <= y && t.y + size >= y ? shelfAt(this.tree, row, t.x) : undefined;
        if (!shelf) continue;
        Object.assign(t, { shelf, row, y: y - size, vy: 0, gone: 0, time: 0, dir: wayDown(shelf, t.x) });
        return;
      }
      return;
    }
    const going = t.kind !== 'mouse' || t.time % (DASH_MS + STOP_MS) < DASH_MS;
    const by = going ? speed * speedUp(this.level) * LEVELS[this.difficulty].speed * s : 0;
    t.x += t.dir * by;
    t.gone += by;
    t.y = ROWS[t.row]! - size - (t.kind === 'ball' ? HOP * Math.abs(Math.sin((Math.PI * t.gone) / HOP_LONG)) : 0);
    // off the open end: drop to the next row (on the floor it rolls out of the room)
    if (t.row > 0 && (t.x < t.shelf.left - size || t.x > t.shelf.right + size)) {
      t.x = t.dir > 0 ? t.shelf.right + size : t.shelf.left - size;
      t.shelf = undefined;
      t.vy = 0;
      t.row--;
    }
  }

  // ------------------------------------------------------------------ climbers
  private move(c: Climber, ms: number): void {
    const s = ms / 1000;
    c.safe = Math.max(0, c.safe - ms);
    c.jump = Math.max(0, c.jump - ms);
    c.moving = false;
    if (c.mood === 'top') return;
    if (c.mood === 'tumble') {
      this.fall(c, s);
      c.tumble -= ms;
      if (c.tumble > 0 || c.vy !== 0) return;
      c.mood = 'stand';
      c.safe = SAFE_MS;
      return;
    }
    if (c.mood === 'climb') {
      this.climb(c, s);
      return;
    }
    if (c.mood === 'stand' && c.wantY && this.grab(c)) return;
    if (c.wantX) {
      c.facing = c.wantX < 0 ? 'left' : 'right';
      c.x = Math.min(W - 8, Math.max(8, c.x + c.wantX * RUN * s));
      c.moving = true;
    }
    if (c.mood === 'stand') {
      if (c.jump) {
        Object.assign(c, { jump: 0, mood: 'air', vy: -JUMP });
        this.events.push({ kind: 'jump', player: c.player });
      } else if (!shelfAt(this.tree, c.row, c.x, 3)) {
        c.mood = 'air'; // walked off the end: down to the next shelf
        c.vy = 0;
        c.row = Math.max(0, c.row - 1);
      }
    }
    if (c.mood === 'air') {
      this.fall(c, s);
      if (c.vy === 0) c.mood = 'stand';
    }
    if (c.mood === 'stand' && c.row === TOP_ROW) this.arrive(c);
  }

  /** Down to the next shelf. vy is 0 once she has landed. */
  private fall(c: Climber, s: number): void {
    if (c.mood === 'tumble' && c.vy === 0) return;
    const before = c.y;
    c.vy += GRAVITY * s;
    c.y += c.vy * s;
    if (c.vy <= 0) return;
    for (let row = c.row; row >= 0; row--) {
      const y = ROWS[row]!;
      if (before > y + 0.01 || c.y < y || !shelfAt(this.tree, row, c.x, 3)) continue;
      Object.assign(c, { y, vy: 0, row });
      return;
    }
  }

  /** Onto a post, if there is one here that goes the way she wants. */
  private grab(c: Climber): boolean {
    const up = c.wantY < 0;
    const post = this.posts.filter((p) => p.row === (up ? c.row : c.row - 1) && Math.abs(p.x - c.x) <= GRAB)
      .sort((a, b) => Math.abs(a.x - c.x) - Math.abs(b.x - c.x))[0];
    if (!post) return false;
    Object.assign(c, { mood: 'climb', post, x: post.x, row: post.row, jump: 0 });
    return true;
  }

  private climb(c: Climber, s: number): void {
    const { row, x } = c.post!;
    const bottom = ROWS[row]!;
    const top = ROWS[row + 1]!;
    c.x = x;
    // close to an end, stepping off sideways finishes the climb
    const near = c.y - top < 9 ? -1 : bottom - c.y < 9 ? 1 : 0;
    const way = c.wantY || (c.wantX ? near : 0);
    if (!way) return;
    c.moving = true;
    c.y = Math.min(bottom, Math.max(top, c.y + way * CLIMB * s));
    if (c.y > top && c.y < bottom) return;
    Object.assign(c, { mood: 'stand', post: undefined, row: c.y <= top ? row + 1 : row });
    if (c.row === TOP_ROW) this.arrive(c);
  }

  private arrive(c: Climber): void {
    c.mood = 'top';
    c.moving = false;
    this.events.push({ kind: 'top', player: c.player });
    if (this.climbers.every((o) => o.mood === 'top')) this.finish(true);
  }

  // ------------------------------------------------------------------ bumps, bells and treats
  private meet(): void {
    for (const c of this.climbers) {
      if (c.mood === 'top' || c.mood === 'tumble' || this.phase === 'over') continue;
      const near = (t: Spot) => Math.abs(t.x - c.x) < 14 && Math.abs(ROWS[t.row]! - c.y) < 24;
      const bell = this.bells.find(near);
      if (bell) {
        this.bells = this.bells.filter((b) => b !== bell);
        this.events.push({ kind: 'bell', spot: bell, left: this.bells.length });
      }
      const treat = this.treats.find(near);
      if (treat) {
        this.treats = this.treats.filter((t) => t !== treat);
        this.eating = TREAT_MS;
        this.next = Math.max(this.next, WINDUP_MS + 200);
        this.events.push({ kind: 'treat', spot: treat });
      }
      if (c.safe > 0) continue;
      const toy = this.toys.find((t) => touches(c, t));
      if (toy) this.bump(c, toy);
    }
  }

  private bump(c: Climber, toy: Toy): void {
    this.toys = this.toys.filter((t) => t !== toy);
    this.bumps++;
    this.events.push({ kind: 'bump', player: c.player, toy: toy.kind, x: toy.x, y: toy.y });
    // down through this shelf to the next one; on the floor she only sits down with a bounce
    Object.assign(c, { mood: 'tumble', tumble: TUMBLE_MS, post: undefined, jump: 0, moving: false });
    // (from a post, or from a hop, that is the shelf she came from)
    if (c.y >= ROWS[c.row]! - 0.01) c.row = Math.max(0, c.row - 1);
    c.vy = c.y >= ROWS[0] ? 0 : -60;
    if (this.bumps >= this.maxBumps) this.finish(false);
  }

  private finish(won: boolean): void {
    this.won = won;
    if (won) this.streak++;
    this.phase = 'over';
    this.events.push({ kind: 'over', won });
  }
}

/** Which way a toy rolls on this shelf: to the open end, the farther one when both are open. */
function wayDown(s: Shelf, x: number): 1 | -1 {
  const left = s.left > 0 || s.row === 0;
  const right = s.right < W || s.row === 0;
  if (left !== right) return left ? -1 : 1;
  return x - s.left > s.right - x ? -1 : 1;
}

/** Is a toy bumping into her? A box for her body, a circle (a little small) for the toy. */
export function touches(c: Pick<Climber, 'x' | 'y' | 'mood'>, t: Pick<Toy, 'x' | 'y' | 'kind'>): boolean {
  const r = TOYS[t.kind].size - 1;
  const tall = c.mood === 'climb' ? TALL_CLIMBING : TALL;
  const dx = Math.max(0, Math.abs(t.x - c.x) - WIDE);
  const dy = t.y > c.y ? t.y - c.y : t.y < c.y - tall ? c.y - tall - t.y : 0;
  return dx * dx + dy * dy < r * r;
}

/** Small repeatable random numbers from a seed (mulberry32), so tests play the same game every time. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- words
/** The end panel's headline. */
export function treeMessage(g: Pick<CatTreeGame, 'won' | 'bumps' | 'players'>, cat: string): string {
  if (!g.won) return `${cat} wins this one! She does a happy dance.`;
  if (!g.bumps) return `Not one bump! ${cat} is so surprised!`;
  return g.players === 2 ? `You both made it! ${cat} purrs and purrs.` : `You made it to the top! ${cat} purrs and purrs.`;
}

// ---------------------------------------------------------------- keys, sticks and fingers
export type TreePress = 'quit' | { player: 0 | 1; do: 'jump' | 'left' | 'right' | 'up' | 'down' };
const WAYS = ['left', 'right', 'up', 'down'] as const;

/** What a key does. With two players the keyboard is split down the middle. */
export function treeKey(e: { key: string; code: string }, players: 1 | 2): TreePress | undefined {
  if (hoopsKey(e.key) === 'quit') return 'quit';
  const layouts = players === 2 ? [KEYS.p1, KEYS.p2] : [KEYS.one];
  for (const [i, keys] of layouts.entries()) {
    const player = i as 0 | 1;
    const way = WAYS.find((w) => (keys[w] as readonly string[]).includes(e.code));
    if (way) return { player, do: way };
    if (['action', 'jump'].includes(keyButton(keys, e.code) ?? '')) return { player, do: 'jump' };
  }
  return undefined;
}

/** A stick or a thumb, as left/right and up/down (-1, 0 or 1). A bit of the other direction is ignored, so running doesn't climb by accident. */
export function steerOf(x: number, y: number, least: number): { x: number; y: number } {
  const big = Math.max(Math.abs(x), Math.abs(y));
  if (big < least) return { x: 0, y: 0 };
  const part = (v: number) => (Math.abs(v) >= least && Math.abs(v) >= big * 0.5 ? Math.sign(v) : 0);
  return { x: part(x), y: part(y) };
}
