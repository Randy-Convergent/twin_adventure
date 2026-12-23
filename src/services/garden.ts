/**
 * Strawberry tag in Mom's garden: a maze chase, in plain TypeScript so the rules are easy to test
 * (tests/unit/garden.test.ts). The HUD scene draws it (src/ui/garden-maze.ts).
 *
 * The garden is a hedge maze full of strawberries. Mom runs along the paths and picks them while
 * the twins and their friends try to catch her. Each player picks who to be, Mom or anyone who
 * chases her, and the game plays everyone else (see GardenPicks).
 *
 *  - Catching Mom is a big group hug. Then everyone goes back to their places and carries on. The
 *    third hug ends the round, and the chasers share the berries.
 *  - A soap bucket makes it bath time: now Mom does the chasing. Whoever she tags is covered in
 *    bubbles and trots back to the picnic blanket to dry off.
 *  - When every berry is picked, Mom has won. Either way it ends in shortcake; there is no game over.
 *
 * Everyone keeps running the way they were last steered until a hedge stops them, and a turn asked
 * for early waits for the next opening.
 *
 * Every garden is a new maze, made from a seed: the left half is a random maze, the right half is
 * its mirror image, and dead ends are opened up so there is always a way out. When the players' side
 * wins, the next garden is a little harder. When players are on both sides it stays the same.
 */
import type { Difficulty } from './difficulty';
import { hoopsKey } from './hoops';
import { seeded } from './horse-ride';
import { KEYS, keyButton } from './players';

/** The garden in cells. Paths cross on the odd columns and rows; the cells between are hedge or an opening. */
export const COLS = 25;
export const ROWS = 13;
/** The picnic blanket in the middle, where the chasers start and dry off, and the row of low gates above it. Mom may not go there. */
export const BLANKET = { left: 9, right: 15, y: 5 } as const;
const GATE_Y = BLANKET.y - 1;
/** Where Mom starts: at the bottom, in the middle. */
export const MOM_START: Cell = { x: 12, y: 11 };

/** Everyone in the garden: Mom, and the five who chase her. */
export type Who = 'mom' | 'twin1' | 'twin2' | 'friend1' | 'friend2' | 'friend3';
export const CHASERS = ['twin1', 'twin2', 'friend1', 'friend2', 'friend3'] as const;
export const EVERYONE: readonly Who[] = ['mom', ...CHASERS];

/** What a garden looks like, with the words that go with it. Each is one round, in this order, then around again. */
export interface GardenTheme {
  id: 'strawberry' | 'pumpkin' | 'snow' | 'night';
  /** One of the things Mom gathers, and more than one. */
  one: string;
  many: string;
  /** What Mom does to them ("Pick every berry!") and has done ("Every berry picked!"). */
  gather: string;
  gathered: string;
  /** What she does with them once she has them all. */
  treat: string;
}
export const THEMES: readonly GardenTheme[] = [
  { id: 'strawberry', one: 'berry', many: 'berries', gather: 'Pick', gathered: 'picked', treat: 'She made strawberry shortcake for everyone!' },
  { id: 'pumpkin', one: 'pumpkin', many: 'pumpkins', gather: 'Pick', gathered: 'picked', treat: 'She made pumpkin pie for everyone!' },
  { id: 'snow', one: 'candy cane', many: 'candy canes', gather: 'Find', gathered: 'found', treat: 'She made hot cocoa for everyone!' },
  { id: 'night', one: 'firefly', many: 'fireflies', gather: 'Catch', gathered: 'caught', treat: 'Then she let them all fly free!' },
];

/** How fast everyone goes, in cells a second. */
export const MOM_SPEED = 4.4;
/** A chaser steered by a player: after the game's Mom, and after a Mom who is a player too. */
export const PLAYER_SPEED = 4.3;
export const RIVAL_SPEED = 3.6;
/** A chaser played by the game, when a player is Mom and when not. */
export const FRIEND_SPEED = 2.5;
export const HELPER_SPEED = 2.4;
/** Each garden won makes the other side this much faster, up to a limit. */
export const FRIEND_STEP = 0.25;
export const FRIEND_MAX = 3.7;
export const MOM_STEP = 0.1;
export const MOM_MAX = 4.8;
/** At bath time the chasers slip about, at this part of their speed; after their bath they trot back this fast. */
export const SLIPPERY = 0.6;
export const HOME_SPEED = 7;
/** How often each friend heads straight for Mom where paths cross (the rest of the time they wander). Later gardens add a bit. */
const KEEN = [0.5, 0.35, 0.25, 0.15, 0.1] as const;
const KEEN_STEP = 0.1;
/** Played by the game, Mom keeps this many steps away from a chaser, except when she isn't looking (less often in later gardens). */
const WATCHFUL = 5;
const DREAMY = 0.45;
const DREAMY_STEP = 0.08;
/**
 * What each level adds to the side the game plays: to the friends' speed and the most it gets, and how often they head for
 * Mom; or to Mom's speed and the most that gets, and how often she isn't looking. With players on both sides nothing changes, so it stays fair.
 */
export const LEVELS: Record<Difficulty, { friend: number; keen: number; mom: number; dreamy: number }> = {
  easy: { friend: -0.6, keen: -0.1, mom: -0.5, dreamy: 0.15 },
  medium: { friend: 0, keen: 0, mom: 0, dreamy: 0 },
  hard: { friend: 0.6, keen: 0.15, mom: 0.2, dreamy: -0.15 },
};
/** How far (steps) she goes after a chaser at bath time. */
const HUNT = 8;
/** How long bath time lasts (ms). */
export const BATH_MS = 7000;
/** Friends leave the blanket one after another; a dripping chaser dries off this long. */
const LEAVE_GAP_MS = 1800;
export const DRY_MS = 2000;
/** The hug, then everyone is back in their places. */
export const HUG_MS = 1700;
export const HUGS = 3;
export const READY_MS = 2400;
/** Closer than this (cells) is caught. */
export const TOUCH = 0.7;
/** A turn pressed just after an opening still counts, up to this far past it (cells). */
const LATE_TURN = 0.25;
/** The longest step the game takes at once (ms), so nobody can jump past a corner or each other. */
const MAX_STEP_MS = 34;

export interface Cell {
  x: number;
  y: number;
}
export type Way = 'up' | 'down' | 'left' | 'right';
export const WAYS: Record<Way, Cell> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
const ALL: readonly Way[] = ['up', 'left', 'down', 'right'];
const BACK: Record<Way, Way> = { up: 'down', down: 'up', left: 'right', right: 'left' };

export type Ground = 'hedge' | 'path' | 'blanket' | 'gate';
export interface Garden {
  /** ground[y][x] */
  ground: Ground[][];
  berries: Cell[];
  buckets: Cell[];
}

const same = (a: Cell, b: Cell): boolean => a.x === b.x && a.y === b.y;
const index = (c: Cell): number => c.y * COLS + c.x;

/** Grow a new garden. The same seed always gives the same one. */
export function makeGarden(seed: number): Garden {
  const rand = seeded(seed);
  const ground: Ground[][] = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => 'hedge' as Ground));
  const open = (x: number, y: number) => {
    ground[y]![x] = 'path';
    ground[y]![COLS - 1 - x] = 'path'; // and in the mirror
  };
  // the crossings of the left half (the blanket takes the place of two)
  const isCrossing = (c: Cell) => c.x > 0 && c.x < COLS / 2 && c.y > 0 && c.y < ROWS && !(c.x >= BLANKET.left && c.y === BLANKET.y);
  const next = (c: Cell, w: Way): Cell => ({ x: c.x + WAYS[w].x * 2, y: c.y + WAYS[w].y * 2 });
  const between = (c: Cell, w: Way): Cell => ({ x: c.x + WAYS[w].x, y: c.y + WAYS[w].y });

  // a random maze that reaches every crossing: walk to a new neighbor while there is one, else step back
  const trail: Cell[] = [{ x: MOM_START.x - 1, y: MOM_START.y }];
  open(trail[0]!.x, trail[0]!.y);
  while (trail.length) {
    const at = trail[trail.length - 1]!;
    const fresh = ALL.filter((w) => isCrossing(next(at, w)) && ground[next(at, w).y]![next(at, w).x] === 'hedge');
    const w = fresh[Math.floor(rand() * fresh.length)];
    if (!w) {
      trail.pop();
      continue;
    }
    open(between(at, w).x, between(at, w).y);
    open(next(at, w).x, next(at, w).y);
    trail.push(next(at, w));
  }

  // join the halves above and below the blanket, and at the bottom where Mom starts; the lane above
  // the gates is open all along
  for (const y of [3, 7, 11]) open(12, y);
  for (let x: number = BLANKET.left; x < 12; x++) open(x, GATE_Y - 1);
  if (rand() < 0.5) open(12, 1);

  // no dead ends: every crossing gets a second way out, and a few get a third
  const crossings: Cell[] = [];
  for (let y = 1; y < ROWS; y += 2) for (let x = 1; x < COLS / 2; x += 2) if (isCrossing({ x, y })) crossings.push({ x, y });
  const exits = (c: Cell) => ALL.filter((w) => ground[between(c, w).y]![between(c, w).x] === 'path');
  const openOne = (c: Cell) => {
    const shut = ALL.filter((w) => isCrossing(next(c, w)) && !exits(c).includes(w));
    const w = shut[Math.floor(rand() * shut.length)];
    if (w) open(between(c, w).x, between(c, w).y);
  };
  for (const c of crossings) if (exits(c).length < 2) openOne(c);
  for (let i = 0; i < 3; i++) openOne(crossings[Math.floor(rand() * crossings.length)]!);

  for (let x: number = BLANKET.left; x <= BLANKET.right; x++) {
    ground[BLANKET.y]![x] = 'blanket';
    ground[GATE_Y]![x] = 'gate';
  }

  // a soap bucket near each corner, and a berry on every other crossing
  const near = (rows: readonly number[]): Cell => ({ x: 1 + 2 * Math.floor(rand() * 3), y: rows[Math.floor(rand() * rows.length)]! });
  const buckets = [near([1, 3]), near([9, 11])].flatMap((b) => [b, { x: COLS - 1 - b.x, y: b.y }]);
  const berries: Cell[] = [];
  for (let y = 1; y < ROWS; y += 2) {
    for (let x = 1; x < COLS; x += 2) {
      const c = { x, y };
      if (ground[y]![x] === 'path' && !buckets.some((b) => same(b, c))) berries.push(c);
    }
  }
  return { ground, berries, buckets };
}

/** May someone step here? Everyone uses the paths; only chasers may go through the gates to the blanket. */
function canGo(g: Garden, c: Cell, gates = false): boolean {
  const at = g.ground[c.y]?.[c.x];
  return at === 'path' || (gates && (at === 'blanket' || at === 'gate'));
}

/** How many steps every cell is from the nearest of these (Infinity where there is no way). */
export function stepsFrom(g: Garden, from: readonly Cell[], gates = false): number[] {
  const steps = Array<number>(COLS * ROWS).fill(Infinity);
  let edge = from.filter((c) => canGo(g, c, gates));
  for (const c of edge) steps[index(c)] = 0;
  for (let n = 1; edge.length; n++) {
    const further: Cell[] = [];
    for (const c of edge) {
      for (const w of ALL) {
        const to = stepTo(c, w);
        if (!canGo(g, to, gates) || steps[index(to)]! <= n) continue;
        steps[index(to)] = n;
        further.push(to);
      }
    }
    edge = further;
  }
  return steps;
}

/** Someone in the maze: on `cell`, `along` (0 to 1) of the way to the next one if they are going somewhere. */
export interface Walker {
  cell: Cell;
  way?: Way;
  along: number;
}

export function spot(w: Walker): Cell {
  const d = w.way ? WAYS[w.way] : { x: 0, y: 0 };
  return { x: w.cell.x + d.x * w.along, y: w.cell.y + d.y * w.along };
}

export interface Runner extends Walker {
  who: Who;
  /** The player steering them (0 or 1), or undefined when the game does. */
  player?: number;
  /** The way they were last steered. */
  want?: Way;
}

export interface Chaser extends Runner {
  who: (typeof CHASERS)[number];
  /** Waiting on the blanket, on the way out, chasing, or on the way back to dry off. */
  mode: 'waiting' | 'leaving' | 'chasing' | 'home';
  /** Covered in bubbles, until they leave the blanket again. */
  bubbly: boolean;
  /** Time left on the blanket (ms). */
  rest: number;
}

export type GardenEvent =
  | { kind: 'count'; n: number }
  | { kind: 'go' }
  | { kind: 'berry'; cell: Cell }
  | { kind: 'bath'; cell: Cell }
  | { kind: 'bath-over' }
  | { kind: 'bubbles'; who: Who }
  | { kind: 'hug'; who: Who }
  | { kind: 'over'; won: boolean };

export class GardenGame {
  readonly mom: Runner;
  readonly chasers: Chaser[];
  garden!: Garden;
  /** "3, 2, 1", running, everyone in a hug, or done. */
  phase: 'ready' | 'playing' | 'hug' | 'over' = 'ready';
  level = 1;
  /** Rounds finished, won or not. */
  private rounds = 0;
  /** Mom picked every berry (else the chasers got their last hug). */
  momWon = false;
  hugs = 0;
  /** Bath time left (ms). */
  bath = 0;
  /** How many times Mom put bubbles on someone this round. */
  bubbled = 0;
  private berries = new Set<number>();
  private buckets = new Set<number>();
  private clock = READY_MS;
  private rand: () => number = Math.random;

  /** `roles`: who each player is, player 1 first. The game plays the rest. */
  constructor(readonly roles: readonly Who[], seed: number, public difficulty: Difficulty = 'medium') {
    const player = (who: Who) => {
      const i = roles.indexOf(who);
      return i < 0 ? undefined : i;
    };
    this.mom = { who: 'mom', player: player('mom'), cell: { ...MOM_START }, along: 0 };
    this.chasers = CHASERS.map((who) => ({ who, player: player(who), cell: { x: 0, y: 0 }, along: 0, mode: 'waiting' as const, bubbly: false, rest: 0 }));
    this.plant(seed);
  }

  /** Every garden won leads to a new kind of garden. Two players against each other get a new kind every round. */
  get theme(): GardenTheme {
    return THEMES[(this.versus ? this.rounds : this.level - 1) % THEMES.length]!;
  }

  /** How many gardens the players have won since they picked who to be. Undefined when they are on different sides. */
  get gardensWon(): number | undefined {
    return this.versus ? undefined : this.level - 1 + (this.playersWon ? 1 : 0);
  }

  /** This level's numbers. */
  private get rules(): (typeof LEVELS)[Difficulty] {
    return LEVELS[this.versus ? 'medium' : this.difficulty];
  }

  /** The next round, a bit harder if the players' side just won. Another difficulty starts over at the first garden. */
  again(seed: number, difficulty = this.difficulty): void {
    if (difficulty !== this.difficulty && !this.versus) this.level = 1;
    else if (this.playersWon) this.level += 1;
    this.difficulty = difficulty;
    this.rounds += 1;
    this.plant(seed);
  }

  private plant(seed: number): void {
    this.garden = makeGarden(seed);
    this.rand = seeded(seed + 1);
    this.berries = new Set(this.garden.berries.map(index));
    this.buckets = new Set(this.garden.buckets.map(index));
    this.hugs = 0;
    this.bubbled = 0;
    this.momWon = false;
    this.places();
  }

  /** Everyone to their places, for a new round and after a hug. Berries that are picked stay picked. */
  private places(): void {
    Object.assign(this.mom, { cell: { ...MOM_START }, way: undefined, want: undefined, along: 0 });
    let n = 0;
    this.chasers.forEach((c, i) => Object.assign(c, {
      cell: { x: BLANKET.left + 1 + i, y: BLANKET.y }, way: undefined, want: undefined, along: 0, bubbly: false,
      // a player is off at once; friends come one after another
      mode: c.player === undefined ? 'waiting' : 'chasing', rest: c.player === undefined ? LEAVE_GAP_MS * n++ : 0,
    }));
    this.bath = 0;
    this.phase = 'ready';
    this.clock = READY_MS;
  }

  /** Berries still to pick, and how many there were. */
  get left(): number {
    return this.berries.size;
  }

  get total(): number {
    return this.garden.berries.length;
  }

  /** Are players on both sides, one as Mom and one after her? */
  get versus(): boolean {
    return this.roles.includes('mom') && this.roles.length > 1;
  }

  /** Did the players win, all on the same side? */
  get playersWon(): boolean {
    return this.phase === 'over' && !this.versus && this.momWon === this.roles.includes('mom');
  }

  /** "3", "2" or "1" before everyone runs. */
  get count(): number {
    return Math.max(1, Math.ceil(this.clock / (READY_MS / 3)));
  }

  hasBerry(c: Cell): boolean {
    return this.berries.has(index(c));
  }

  hasBucket(c: Cell): boolean {
    return this.buckets.has(index(c));
  }

  /** Steer a player's runner. During "3, 2, 1" too, so they are off at once. */
  steer(player: number, way: Way): void {
    if (this.phase === 'over' || this.phase === 'hug') return;
    const r = [this.mom, ...this.chasers].find((x) => x.player === player);
    if (r) r.want = way;
  }

  /**
   * A key or stick that is still held down. A group hug and a bath forget where everyone was
   * going, so this sends a player off again; a newer turn they asked for is left alone.
   */
  hold(player: number, way: Way): void {
    if (![this.mom, ...this.chasers].some((x) => x.player === player && x.want)) this.steer(player, way);
  }

  step(deltaMs: number): GardenEvent[] {
    const events: GardenEvent[] = [];
    for (let left = deltaMs; left > 0 && this.phase !== 'over'; left -= MAX_STEP_MS) this.tick(Math.min(left, MAX_STEP_MS), events);
    return events;
  }

  private tick(ms: number, events: GardenEvent[]): void {
    if (this.phase === 'ready') {
      const before = this.count;
      this.clock -= ms;
      if (this.clock <= 0) {
        this.phase = 'playing';
        events.push({ kind: 'go' });
      } else if (this.count !== before) events.push({ kind: 'count', n: this.count });
      return;
    }
    if (this.phase === 'hug') {
      this.clock -= ms;
      if (this.clock > 0) return;
      if (this.hugs < HUGS) this.places();
      else this.finish(false, events);
      return;
    }
    if (this.bath > 0) {
      this.bath = Math.max(0, this.bath - ms);
      if (!this.bath) events.push({ kind: 'bath-over' });
    }
    this.moveMom(ms, events);
    for (const c of this.chasers) this.moveChaser(c, ms);
    if (!this.left) this.finish(true, events);
    else this.meet(events);
  }

  private finish(momWon: boolean, events: GardenEvent[]): void {
    this.momWon = momWon;
    this.phase = 'over';
    events.push({ kind: 'over', won: momWon });
  }

  /** The speed of a chaser out in the garden (cells a second). */
  private chaserSpeed(c: Chaser): number {
    const momPlays = this.mom.player !== undefined;
    const harder = momPlays && !this.versus ? FRIEND_STEP * (this.level - 1) : 0;
    const speed = c.player !== undefined ? (this.versus ? RIVAL_SPEED : PLAYER_SPEED) : momPlays ? this.rules.friend + Math.min(FRIEND_MAX, FRIEND_SPEED + harder) : HELPER_SPEED;
    return this.bath > 0 ? speed * SLIPPERY : speed;
  }

  // ------------------------------------------------------------------ Mom
  private moveMom(ms: number, events: GardenEvent[]): void {
    const m = this.mom;
    const speed = m.player === undefined ? this.rules.mom + Math.min(MOM_MAX, MOM_SPEED + MOM_STEP * (this.level - 1)) : MOM_SPEED;
    if (m.player !== undefined) this.turn(m, false);
    advance(m, (speed * ms) / 1000, () => {
      this.pick(m.cell, events);
      return m.player === undefined ? this.momChooses() : this.steered(m, false);
    });
  }

  /** Whatever lies on the cell Mom just got to. */
  private pick(cell: Cell, events: GardenEvent[]): void {
    if (this.berries.delete(index(cell))) events.push({ kind: 'berry', cell: { ...cell } });
    if (this.buckets.delete(index(cell))) {
      this.bath = BATH_MS;
      for (const c of this.chasers) if (c.mode === 'chasing' && c.player === undefined) turnBack(c); // "Not a bath!"
      events.push({ kind: 'bath', cell: { ...cell } });
    }
  }

  /** Played by the game: to the nearest berry, but away from anyone close, and after them at bath time. */
  private momChooses(): Way | undefined {
    const m = this.mom;
    const ways = this.waysFrom(m.cell);
    const chasing = this.chasers.filter((c) => c.mode === 'chasing').map((c) => c.cell);
    const near = stepsFrom(this.garden, chasing, true);
    const berries = stepsFrom(this.garden, this.garden.berries.filter((b) => this.hasBerry(b)));
    const buckets = stepsFrom(this.garden, this.garden.buckets.filter((b) => this.hasBucket(b)));
    const here = near[index(m.cell)]!;
    const hunting = this.bath > 1500 && here <= HUNT;
    const dreaming = this.rand() < Math.max(0.04, DREAMY + this.rules.dreamy - DREAMY_STEP * (this.level - 1));
    const badness = (w: Way): number => {
      const i = index(stepTo(m.cell, w));
      if (hunting) return near[i]!;
      let bad = berries[i]! + (m.way && w === BACK[m.way] ? 1.5 : 0);
      if (dreaming || this.bath > 0) return bad;
      if (here <= WATCHFUL) bad = Math.min(bad, buckets[i]!); // soap would help now
      if (near[i]! < WATCHFUL) bad += (WATCHFUL - near[i]!) * 9;
      return bad;
    };
    return ways.reduce((a, b) => (badness(b) < badness(a) ? b : a));
  }

  // ------------------------------------------------------------------ the chasers
  private moveChaser(c: Chaser, ms: number): void {
    if (c.rest > 0) {
      c.rest = Math.max(0, c.rest - ms);
      return;
    }
    if (c.mode === 'waiting') {
      if (this.bath > 0 && c.player === undefined) return; // friends stay where the soap isn't
      c.mode = c.player === undefined ? 'leaving' : 'chasing';
      c.bubbly = false;
    }
    const steering = c.player !== undefined && c.mode === 'chasing';
    if (steering) this.turn(c, true);
    const speed = c.mode === 'home' ? HOME_SPEED : this.chaserSpeed(c);
    advance(c, (speed * ms) / 1000, () => (steering ? this.steered(c, true) : this.friendChooses(c)));
  }

  /** On a new cell, played by the game (or trotting home): which way now? */
  private friendChooses(c: Chaser): Way | undefined {
    if (c.mode === 'home') {
      const w = this.toward(c.cell, { x: BLANKET.left + 1 + CHASERS.indexOf(c.who), y: BLANKET.y });
      if (!w) Object.assign(c, { mode: 'waiting', rest: DRY_MS, want: undefined });
      return w;
    }
    if (c.mode === 'leaving') {
      if (!canGo(this.garden, c.cell)) return 'up';
      c.mode = 'chasing';
    }
    let ways = this.waysFrom(c.cell);
    if (ways.length > 1 && c.way) ways = ways.filter((w) => w !== BACK[c.way!]);
    const steps = stepsFrom(this.garden, [this.mom.cell]);
    const far = (w: Way) => steps[index(stepTo(c.cell, w))]!;
    if (this.bath > 0) return ways.reduce((a, b) => (far(b) > far(a) ? b : a));
    const keen = KEEN[CHASERS.indexOf(c.who)]! + (this.mom.player !== undefined && !this.versus ? this.rules.keen + KEEN_STEP * (this.level - 1) : 0);
    if (this.rand() >= keen) return ways[Math.floor(this.rand() * ways.length)];
    return ways.reduce((a, b) => (far(b) < far(a) ? b : a));
  }

  /** The next step of the shortest way there, gates and all (undefined on arrival). */
  private toward(from: Cell, to: Cell): Way | undefined {
    const steps = stepsFrom(this.garden, [to], true);
    return ALL.find((w) => (steps[index(stepTo(from, w))] ?? Infinity) < steps[index(from)]!);
  }

  private waysFrom(c: Cell): Way[] {
    return ALL.filter((w) => canGo(this.garden, stepTo(c, w)));
  }

  // ------------------------------------------------------------------ steering
  /** On a new cell, steered by a player: the way asked for if it is open, else straight on, else stop. */
  private steered(r: Runner, gates: boolean): Way | undefined {
    return [r.want, r.way].find((w) => w && canGo(this.garden, stepTo(r.cell, w), gates));
  }

  /** Between two cells a player can turn right around, or take an opening they only just passed. */
  private turn(r: Runner, gates: boolean): void {
    if (!r.way || !r.want || r.want === r.way) return;
    if (r.want === BACK[r.way]) turnBack(r);
    else if (r.along > 0 && r.along < LATE_TURN && canGo(this.garden, stepTo(r.cell, r.want), gates)) Object.assign(r, { way: r.want, along: 0 });
  }

  // ------------------------------------------------------------------ meeting Mom
  private meet(events: GardenEvent[]): void {
    const m = spot(this.mom);
    for (const c of this.chasers) {
      const at = spot(c);
      if (c.mode !== 'chasing' || Math.hypot(at.x - m.x, at.y - m.y) >= TOUCH) continue;
      if (this.bath > 0) {
        this.bubbled += 1;
        Object.assign(c, { mode: 'home', bubbly: true });
        events.push({ kind: 'bubbles', who: c.who });
        continue;
      }
      this.hugs += 1;
      this.phase = 'hug';
      this.clock = HUG_MS;
      events.push({ kind: 'hug', who: c.who });
      return;
    }
  }
}

function stepTo(c: Cell, w: Way): Cell {
  return { x: c.x + WAYS[w].x, y: c.y + WAYS[w].y };
}

/** Turn around on the spot, even between two cells. */
function turnBack(w: Walker): void {
  if (!w.way) return;
  if (w.along > 0) {
    w.cell = stepTo(w.cell, w.way);
    w.along = 1 - w.along;
  }
  w.way = BACK[w.way];
}

/** Move along by this many cells. On each cell `choose` says which way to go on (undefined: stop there). */
function advance(w: Walker, by: number, choose: () => Way | undefined): void {
  if (w.along === 0) w.way = choose();
  if (!w.way) return;
  w.along += by;
  if (w.along < 1) return;
  const over = w.along - 1;
  w.cell = stepTo(w.cell, w.way);
  w.along = 0;
  w.way = choose();
  if (w.way) w.along = over;
}

/** The words on the end panel. `mom` is her name. */
export function roundMessage(g: GardenGame, mom: string): string {
  const t = g.theme;
  if (g.momWon) return `${mom} ${t.gathered} every ${t.one}! ${t.treat}`;
  const n = g.total - g.left;
  return `${HUGS} big hugs! ${mom} shares her ${n} ${n === 1 ? t.one : t.many} with everyone!`;
}

// ---------------------------------------------------------------- picking who to be
/**
 * Before a round each player picks who to be. Both can look around at the same time, each with their
 * own marker, and whoever is taken is taken (so the first to pick Mom gets Mom).
 */
export class GardenPicks {
  readonly at: Who[];
  readonly picked: (Who | undefined)[];

  /** `before`: who they were last time; the first time each starts on her own twin. */
  constructor(readonly players: 1 | 2, before: readonly Who[]) {
    this.at = Array.from({ length: players }, (_, i) => before[i] ?? CHASERS[i]!);
    this.picked = this.at.map(() => undefined);
  }

  /** The first player who hasn't picked yet: a tap is theirs. */
  get next(): number | undefined {
    const i = this.picked.findIndex((p) => !p);
    return i < 0 ? undefined : i;
  }

  get done(): boolean {
    return this.next === undefined;
  }

  takenBy(who: Who): number | undefined {
    const i = this.picked.indexOf(who);
    return i < 0 ? undefined : i;
  }

  /** Move a player's marker, past anyone already taken. */
  move(player: number, by: 1 | -1): void {
    const from = this.at[player];
    if (!from || this.picked[player]) return;
    let i = EVERYONE.indexOf(from);
    do i = (i + by + EVERYONE.length) % EVERYONE.length;
    while (this.takenBy(EVERYONE[i]!) !== undefined);
    this.at[player] = EVERYONE[i]!;
  }

  /** Pick whoever the marker is on, or `who` for a tap. False if someone else has them, or this player has picked. */
  pick(player: number, who = this.at[player]): boolean {
    if (!who || player >= this.players || this.picked[player] || this.takenBy(who) !== undefined) return false;
    this.at[player] = who;
    this.picked[player] = who;
    // someone else still looking at them moves on
    this.at.forEach((w, i) => {
      if (w === who && !this.picked[i]) this.move(i, 1);
    });
    return true;
  }
}

// ---------------------------------------------------------------- keys, sticks and fingers
export type GardenPress = 'quit' | { player: 0 | 1; do: Way | 'pick' };

/** What a key does (the action keys only pick who to be): with two players the keyboard is split down the middle. */
export function gardenKey(e: { key: string; code: string }, players: 1 | 2): GardenPress | undefined {
  if (hoopsKey(e.key) === 'quit') return 'quit';
  const layouts = players === 2 ? [KEYS.p1, KEYS.p2] : [KEYS.one];
  for (const [i, keys] of layouts.entries()) {
    const way = ALL.find((w) => (keys[w] as readonly string[]).includes(e.code));
    if (way) return { player: i as 0 | 1, do: way };
    if (keyButton(keys, e.code) === 'action' || keyButton(keys, e.code) === 'jump') return { player: i as 0 | 1, do: 'pick' };
  }
  return undefined;
}

/** The way a stick is pushed, or a finger has moved: the longer of the two directions, once it is at least `least`. */
export function wayOf(dx: number, dy: number, least: number): Way | undefined {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < least) return undefined;
  return Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
}
