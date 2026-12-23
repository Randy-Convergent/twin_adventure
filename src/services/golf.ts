/**
 * Golf with Dad, in plain TypeScript so the rules are easy to test (tests/unit/golf.test.ts).
 * The HUD scene draws it.
 *
 * Two games:
 *  - The driving range (RangeGame): five balls a turn, hit toward three flags. A ball that lands on
 *    a flag's circle scores its points (the furthest flag scores the most).
 *  - The course (CourseGame): nine holes (services/golf-holes.ts), seen from above. A round can be
 *    stopped and carried on later (services/golf-round.ts). Fewest
 *    strokes wins, and nobody needs more than par + 3 on a hole: after that Dad says "let's pick it
 *    up" and everyone moves on.
 *
 * Every swing is two presses of the same button, so a keyboard, a controller and a tap all work:
 *  1. Aim. A dotted line points at the flag, or at the spot Dad would play to when the hole bends
 *     (Hole.route). Left and Right turn it (keys, the d-pad, or the arrow buttons on the iPad).
 *     Press to keep the aim.
 *  2. Power. A meter fills and empties; press to swing. Full power hits the club's longest shot,
 *     and a mark on the meter shows the power that reaches the spot (powerTo).
 * The club is picked for you from how far away the flag is and where the ball sits.
 *
 * Positions are in yards: x to the right, y down the screen (the tee is near the bottom of a hole,
 * the flag near the top). Nobody gets hurt, nobody loses anything, and "Play again" starts over.
 */
import { meterAt } from './hoops';

export { shootingOrder, meterAt } from './hoops';

export interface Point {
  x: number;
  y: number;
}

// ---------------------------------------------------------------- the ground
/** What the ball can sit on. `out` is past the edge of the hole (out of bounds). */
export type Lie = 'tee' | 'fairway' | 'rough' | 'green' | 'sand' | 'water' | 'trees' | 'out';

/** An oval, or a box, of ground on a hole (x, y is the middle; rx, ry half the size). */
export interface Patch {
  lie: Lie;
  x: number;
  y: number;
  rx: number;
  ry: number;
  box?: boolean;
}

/** A band of ground that follows a line of points, `r` yards to each side: a creek, or a fairway that bends. */
export interface Band {
  lie: Lie;
  path: Point[];
  r: number;
}

export type Area = Patch | Band;

export interface Hole {
  name: string;
  par: number;
  /** Its length on the scorecard, tee to flag along the fairway. */
  yards?: number;
  /** The hole's size in yards; anything outside is out of bounds. */
  width: number;
  height: number;
  tee: Point;
  pin: Point;
  /** Drawn and checked in order: a later area covers an earlier one. Anything not covered is rough. */
  areas: Area[];
  /** Where Dad would play to on the way, from the tee on, when straight at the flag is not the way to go. */
  route?: Point[];
  /** Uphill the ball flies shorter, downhill further (HILL); level if left out. */
  hill?: 'up' | 'down';
  /** Drawn on the hole: an old bare tree, and the clubhouse. */
  deadPine?: Point;
  clubhouse?: Point;
  /** What Dad says on the tee. */
  tip: string;
}

/** Whether p is inside the area. */
export function inArea(a: Area, p: Point): boolean {
  if ('path' in a) return distanceToPath(a.path, p) <= a.r;
  const dx = (p.x - a.x) / a.rx;
  const dy = (p.y - a.y) / a.ry;
  return a.box ? Math.abs(dx) <= 1 && Math.abs(dy) <= 1 : dx * dx + dy * dy <= 1;
}

/** How far p is from the nearest point of a line of points. */
export function distanceToPath(path: readonly Point[], p: Point): number {
  let best = Infinity;
  path.forEach((a, i) => {
    const b = path[i + 1] ?? a;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
    best = Math.min(best, Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t));
  });
  return best;
}

/** The ground at p: the last area that covers it, rough if none, `out` past the hole's edge. */
export function lieAt(hole: Hole, p: Point): Lie {
  if (p.x < 0 || p.y < 0 || p.x > hole.width || p.y > hole.height) return 'out';
  for (let i = hole.areas.length - 1; i >= 0; i--) if (inArea(hole.areas[i]!, p)) return hole.areas[i]!.lie;
  return 'rough';
}

/** Water and out of bounds cost a stroke, and the ball is dropped back on dry ground (dropSpot). */
export function isHazard(lie: Lie): boolean {
  return lie === 'water' || lie === 'out';
}

// ---------------------------------------------------------------- clubs
export type ClubId = 'driver' | 'iron' | 'wedge' | 'putter';

export interface Club {
  id: ClubId;
  name: string;
  /** The longest shot (yards in the air, or rolling for the putter) at full power. */
  max: number;
  /** How far the ball rolls after it lands, as a fraction of the carry (on the fairway). */
  roll: number;
}

export const CLUBS: Record<ClubId, Club> = {
  driver: { id: 'driver', name: 'Driver', max: 200, roll: 0.15 },
  iron: { id: 'iron', name: 'Iron', max: 130, roll: 0.1 },
  wedge: { id: 'wedge', name: 'Wedge', max: 60, roll: 0.05 },
  putter: { id: 'putter', name: 'Putter', max: 24, roll: 0 },
};

/** How much of a club's distance a ball sitting here can get (a full swing from the sand goes shorter). */
export const LIE_POWER: Record<Lie, number> = {
  tee: 1, fairway: 1, green: 1, rough: 0.85, sand: 0.6, trees: 0.5, water: 1, out: 1,
};

/** How far a ball rolls after landing here, compared with the fairway. */
export const LIE_ROLL: Record<Lie, number> = {
  tee: 1, fairway: 1, green: 1.3, rough: 0.4, sand: 0, trees: 0, water: 0, out: 0,
};

/** Within this many yards of the flag the putter comes out even off the green. */
export const PUTT_FROM = 12;

/** The club for a ball on `lie` that is `distance` yards from the flag. */
export function clubFor(lie: Lie, distance: number): Club {
  if (lie === 'green' || (distance <= PUTT_FROM && (lie === 'fairway' || lie === 'tee'))) return CLUBS.putter;
  const needs = distance / LIE_POWER[lie]; // sand and long grass take some of the swing, so it may need a bigger club
  if (needs <= CLUBS.wedge.max - 5) return CLUBS.wedge;
  if (needs <= CLUBS.iron.max - 5) return CLUBS.iron;
  return CLUBS.driver;
}

// ---------------------------------------------------------------- aiming
/** One press of Left or Right turns the aim this much (radians); holding one turns it AIM_TURN a second. */
export const AIM_STEP = 0.03;
export const AIM_TURN = 0.9;
/** The aim can turn at most this far either way from the flag (radians). */
export const AIM_MAX = 1.4;
/** One fill and empty of the power meter (ms). */
export const POWER_PERIOD = 1700;

/** The direction (radians, 0 = right, -PI/2 = up the screen) from a to b. */
export function angleTo(a: Point, b: Point): number {
  return Math.atan2(b.y - a.y, b.x - a.x);
}

/** Turn the aim by `delta` (radians), staying within AIM_MAX of `base` (the direction of the flag). */
export function turnAim(aim: number, delta: number, base: number): number {
  let off = aim + delta - base;
  off = Math.atan2(Math.sin(off), Math.cos(off)); // the shortest way round
  return base + Math.max(-AIM_MAX, Math.min(AIM_MAX, off));
}

/** The power meter `ms` into the swing: 0 up to 1 and back down, over and over. */
export function powerAt(ms: number): number {
  return meterAt(ms, POWER_PERIOD);
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** The point `d` yards from `from` along `angle`. */
export function along(from: Point, angle: number, d: number): Point {
  return { x: from.x + Math.cos(angle) * d, y: from.y + Math.sin(angle) * d };
}

/** How much of its usual distance a ball flies up or down a hill (putts don't change). */
export const HILL = { up: 0.88, down: 1.12 } as const;

/** How far (yards) a full swing with this club flies from a ball on `lie`. */
export function reachOf(hole: Hole, club: Club, lie: Lie): number {
  if (club.id === 'putter') return club.max;
  return club.max * LIE_POWER[lie] * (hole.hill ? HILL[hole.hill] : 1);
}

/** The club for a ball at `from`, allowing for the hill. */
export function clubAt(hole: Hole, from: Point): Club {
  const lie = lieAt(hole, from);
  const d = distance(from, hole.pin);
  const club = clubFor(lie, d);
  return club.id === 'putter' || !hole.hill ? club : clubFor(lie, Math.max(PUTT_FROM + 1, d / HILL[hole.hill]));
}

// ---------------------------------------------------------------- where to aim
/** From this close (yards) the aim always starts at the flag. */
export const FLAG_FROM = 120;
/** A spot on the way is skipped unless playing to it gets the ball at least this much (yards) nearer the flag. */
export const SPOT_PASSED = 30;

/** Where the aim starts from `ball`: the next spot on Dad's route, or the flag once it is close or the spots are behind. */
export function targetFor(hole: Hole, ball: Point): Point {
  const left = distance(ball, hole.pin);
  if (left <= FLAG_FROM) return hole.pin;
  return hole.route?.find((p) => distance(p, hole.pin) < left - SPOT_PASSED && distance(p, ball) > SPOT_PASSED) ?? hole.pin;
}

/**
 * The power (0..1) that stops a ball hit from `from` nearest to `to`, for the mark on the power meter.
 * How far a ball rolls depends on the ground it comes down on, so this tries every power (hit) and
 * keeps the best dry one. 1 if `to` is out of reach.
 */
export function powerTo(hole: Hole, from: Point, to: Point): number {
  const club = clubAt(hole, from);
  const d = distance(from, to);
  if (club.id === 'putter') return Math.min(1, (d + PUTT_PAST) / club.max);
  const angle = angleTo(from, to);
  let best = 1;
  let off = Infinity;
  for (let i = 1; i <= POWER_STEPS; i++) {
    const s = hit(hole, from, angle, i / POWER_STEPS);
    // a tap-in ends at the cup too, but costs a stroke more than a ball that drops
    const miss = s.penalty ? Infinity : s.gimme ? GIMME / 2 : distance(s.rest, to);
    if (miss < off) [best, off] = [i / POWER_STEPS, miss];
  }
  return best;
}
const POWER_STEPS = 200;

// ---------------------------------------------------------------- a shot
/** The meter's mark for a putt is this far (yards) past the cup: a putt that is short never drops. */
export const PUTT_PAST = 1.5;
/** The cup is generous (yards from its middle); real cups are much smaller. */
export const CUP = 0.9;
/** A putt that reaches the cup still drops if it would have rolled on no more than this (yards). */
export const TOO_FAST = 6;
/** A ball that stops this close to the flag is tapped in for one more stroke. */
export const GIMME = 2;

export interface Shot {
  club: ClubId;
  from: Point;
  /** Where the ball came down (for the putter, where it started rolling). */
  landed: Point;
  /** Where it stopped (after a splash or out of bounds, where Dad drops it: see dropSpot). */
  rest: Point;
  lie: Lie;
  /** In the cup, straight from this swing. */
  holed: boolean;
  /** Stopped close enough to tap in (counts one more stroke). */
  gimme: boolean;
  /** Splashed or went out of bounds (counts one more stroke; Dad drops the ball on dry ground). */
  penalty: boolean;
  /** Where the ball went into the water or out of bounds, for the splash. */
  hazardAt?: Point;
}

/** Whether a putt along `angle` that rolls `roll` yards from `from` drops into the cup at `pin`. */
function puttDrops(from: Point, angle: number, roll: number, pin: Point): boolean {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const t = (pin.x - from.x) * dx + (pin.y - from.y) * dy; // how far along the line the cup is
  if (t < 0) return false;
  const side = Math.abs((pin.x - from.x) * dy - (pin.y - from.y) * dx);
  if (side > CUP) return false;
  return roll >= t - CUP && roll - t <= TOO_FAST;
}

/**
 * Hit a ball at `from` on `hole` along `angle` with `power` (0..1). The club comes from clubFor.
 * The ball flies straight along the aim (the putter rolls it), then rolls on and stops early in a
 * bunker. A ball that lands or rolls into water or out of bounds costs a stroke and is dropped short of it.
 */
export function hit(hole: Hole, from: Point, angle: number, power: number): Shot {
  const startLie = lieAt(hole, from);
  const club = clubAt(hole, from);
  const p = Math.max(0, Math.min(1, power));
  const base: Pick<Shot, 'club' | 'from'> = { club: club.id, from: { ...from } };
  if (club.id === 'putter') {
    const roll = club.max * p;
    if (puttDrops(from, angle, roll, hole.pin)) {
      return { ...base, landed: { ...from }, rest: { ...hole.pin }, lie: 'green', holed: true, gimme: false, penalty: false };
    }
    return finish(hole, base, from, angle, roll);
  }
  const carry = reachOf(hole, club, startLie) * p;
  const landed = along(from, angle, carry);
  const landLie = lieAt(hole, landed);
  if (isHazard(landLie)) {
    return dropped(hole, base, landed, landed);
  }
  if (distance(landed, hole.pin) <= CUP) {
    return { ...base, landed, rest: { ...hole.pin }, lie: 'green', holed: true, gimme: false, penalty: false };
  }
  const roll = carry * club.roll * LIE_ROLL[landLie];
  // a ball that lands short and rolls through the cup drops, like a putt
  if (roll > 0 && puttDrops(landed, angle, roll, hole.pin)) {
    return { ...base, landed, rest: { ...hole.pin }, lie: 'green', holed: true, gimme: false, penalty: false };
  }
  return finish(hole, base, landed, angle, roll);
}

/** How far back from the water (yards) Dad drops a ball. */
export const DROP_BACK = 4;

/**
 * Where a ball that went into a hazard at `at` is dropped: on the line it was hit along, a few yards
 * short of the hazard, clear of trees and sand. So a splash costs a stroke but not the whole shot.
 */
export function dropSpot(hole: Hole, from: Point, at: Point): Point {
  const angle = angleTo(from, at);
  const good = (d: number) => ['fairway', 'rough', 'green', 'tee'].includes(lieAt(hole, along(from, angle, d)));
  let d = distance(from, at);
  while (d > 0 && isHazard(lieAt(hole, along(from, angle, d)))) d--; // back to the edge
  for (d -= DROP_BACK; d > 0; d--) if (good(d)) return along(from, angle, d);
  return { ...from };
}

function dropped(hole: Hole, base: Pick<Shot, 'club' | 'from'>, landed: Point, hazardAt: Point): Shot {
  const rest = dropSpot(hole, base.from, hazardAt);
  return { ...base, landed, rest, lie: lieAt(hole, rest), holed: false, gimme: false, penalty: true, hazardAt };
}

/** Roll a ball from `start` for `roll` yards a yard at a time: a bunker or a tree stops it, water costs a stroke. */
function finish(hole: Hole, base: Pick<Shot, 'club' | 'from'>, start: Point, angle: number, roll: number): Shot {
  let at = { ...start };
  const steps = Math.ceil(Math.max(0, roll));
  for (let k = 1; k <= steps; k++) {
    const next = along(start, angle, Math.min(roll, k));
    const lie = lieAt(hole, next);
    if (isHazard(lie)) {
      return dropped(hole, base, start, next);
    }
    at = next;
    if (lie === 'sand' || lie === 'trees') break;
  }
  const lie = lieAt(hole, at);
  const gimme = distance(at, hole.pin) <= GIMME;
  return { ...base, landed: start, rest: gimme ? { ...hole.pin } : at, lie, holed: false, gimme, penalty: false };
}

/** Strokes this swing counts for: one, plus one for a penalty or a tap-in. */
export function strokesFor(s: Shot): number {
  return 1 + (s.penalty ? 1 : 0) + (s.gimme ? 1 : 0);
}

/** What the screen says after a shot. */
export function shotWords(s: Shot, hole: Hole, strokes: number): string {
  if (s.holed) return strokes === 1 ? 'Hole in one!!' : 'In the cup!';
  if (s.gimme) return 'So close! Tap it in.';
  if (s.penalty) return lieAt(hole, s.hazardAt ?? s.from) === 'water' ? 'Splash! Dad fishes it out.' : 'Out of bounds! Drop it back in.';
  if (s.lie === 'green') return s.club === 'putter' ? 'Nice putt!' : 'On the green!';
  if (s.lie === 'sand') return 'In the sand!';
  if (s.lie === 'trees') return 'In the trees!';
  if (s.lie === 'fairway') return 'Right down the middle!';
  return 'In the long grass.';
}

/** Golf words for a hole's score against par. */
export function scoreName(strokes: number, par: number): string {
  if (strokes === 1) return 'Hole in one';
  const d = strokes - par;
  if (d <= -2) return 'Eagle';
  if (d === -1) return 'Birdie';
  if (d === 0) return 'Par';
  if (d === 1) return 'Bogey';
  if (d === 2) return 'Double bogey';
  return `${strokes} strokes`;
}

// ---------------------------------------------------------------- the course
/** Nobody takes more than par + this on a hole: Dad picks the ball up. */
export const MAX_OVER = 3;

export type CoursePhase = 'aim' | 'power' | 'flying' | 'over';

/**
 * A round on the course. With two players each twin plays the whole hole in turn (the first
 * twin, then the other), then both move to the next hole; the twin who played second tees off
 * first on the next hole, so nobody always waits.
 */
export class CourseGame {
  phase: CoursePhase = 'aim';
  hole = 0;
  /** Index into `players` of whoever is playing now. */
  turn = 0;
  /** The order the twins play the current hole in (indexes into `players`). */
  order: number[];
  /** Strokes on each hole, one list per player (same order as `players`); undefined until played. */
  cards: (number | undefined)[][];
  /** Strokes so far on the hole being played. */
  strokes = 0;
  ball: Point;
  /** The aim the player kept, while the power meter runs. */
  aim = 0;
  last?: Shot;
  /** The hole just ended for the player (holed, or picked up after par + MAX_OVER). */
  holeDone = false;
  pickedUp = false;

  /** `players` are twin numbers (0 or 1) in the order they play the first hole. */
  constructor(readonly players: readonly number[], readonly holes: readonly Hole[]) {
    if (!players.length) throw new Error('CourseGame needs at least one player');
    if (!holes.length) throw new Error('CourseGame needs at least one hole');
    this.order = players.map((_, i) => i);
    this.cards = players.map(() => holes.map(() => undefined));
    this.ball = { ...holes[0]!.tee };
  }

  get current(): Hole {
    return this.holes[this.hole]!;
  }

  /** The twin playing now. */
  get player(): number {
    return this.players[this.order[this.turn]!]!;
  }

  /** Index into `players` of whoever is playing now. */
  get who(): number {
    return this.order[this.turn]!;
  }

  get lie(): Lie {
    return lieAt(this.current, this.ball);
  }

  get club(): Club {
    return clubAt(this.current, this.ball);
  }

  /** How far a full swing flies from here. */
  get reach(): number {
    return reachOf(this.current, this.club, this.lie);
  }

  /** The spot the aim starts at: the flag, or the next spot on the way there. */
  get target(): Point {
    return targetFor(this.current, this.ball);
  }

  /** Straight at the target from the ball. */
  get baseAim(): number {
    return angleTo(this.ball, this.target);
  }

  /** The power that reaches the target. */
  get targetPower(): number {
    return powerTo(this.current, this.ball, this.target);
  }

  /** Keep this aim and start the power meter. */
  lockAim(angle: number): boolean {
    if (this.phase !== 'aim') return false;
    this.aim = angle;
    this.phase = 'power';
    return true;
  }

  /** Swing with this much power (0..1) along the kept aim. */
  swing(power: number): Shot | undefined {
    if (this.phase !== 'power') return undefined;
    const s = hit(this.current, this.ball, this.aim, power);
    this.last = s;
    this.strokes += strokesFor(s);
    this.ball = { ...s.rest };
    const par = this.current.par;
    this.holeDone = s.holed || s.gimme;
    this.pickedUp = false;
    if (!this.holeDone && this.strokes >= par + MAX_OVER) {
      this.strokes = par + MAX_OVER;
      this.holeDone = true;
      this.pickedUp = true;
    }
    if (this.holeDone) this.cards[this.who]![this.hole] = Math.min(this.strokes, par + MAX_OVER);
    this.phase = 'flying';
    return s;
  }

  /** The ball has stopped: aim again, next player, next hole, or the end of the round. */
  landed(): void {
    if (this.phase !== 'flying') return;
    if (!this.holeDone) {
      this.phase = 'aim';
      return;
    }
    this.holeDone = false;
    this.strokes = 0;
    if (this.turn + 1 < this.order.length) {
      this.turn++;
    } else if (this.hole + 1 < this.holes.length) {
      this.hole++;
      this.turn = 0;
      this.order = [...this.order.slice(1), this.order[0]!]; // take turns going first
    } else {
      this.phase = 'over';
      return;
    }
    this.ball = { ...this.current.tee };
    this.phase = 'aim';
  }

  /** Whether the next landed() moves to another player or hole (the screen redraws the hole). */
  get turnEnding(): boolean {
    return this.phase === 'flying' && this.holeDone;
  }

  /** Total strokes so far, one per player (same order as `players`). */
  get totals(): number[] {
    return this.cards.map((c) => c.reduce<number>((a, b) => a + (b ?? 0), 0));
  }

  /** The course's par. */
  get par(): number {
    return this.holes.reduce((a, h) => a + h.par, 0);
  }

  /** Which players (indexes into `players`) have the fewest strokes: one winner, or everyone tied. */
  get leaders(): number[] {
    const t = this.totals;
    const best = Math.min(...t);
    return t.flatMap((s, i) => (s === best ? [i] : []));
  }

  /** Start the round over with the same players. */
  again(): void {
    this.phase = 'aim';
    this.hole = 0;
    this.turn = 0;
    this.order = this.players.map((_, i) => i);
    this.cards = this.players.map(() => this.holes.map(() => undefined));
    this.strokes = 0;
    this.ball = { ...this.holes[0]!.tee };
    this.last = undefined;
    this.holeDone = false;
    this.pickedUp = false;
  }
}

/** "3 strokes" / "1 stroke". */
export function strokes(n: number): string {
  return `${n} stroke${n === 1 ? '' : 's'}`;
}

/** The line shown when a round on the course ends. `names` are the players' names in `players` order. */
export function courseMessage(game: CourseGame, names: readonly string[]): string {
  const t = game.totals;
  if (game.players.length === 1) {
    const d = t[0]! - game.par;
    if (d < 0) return `Under par! Amazing golf, ${names[0]}!`;
    if (d === 0) return `Right on par! Great round, ${names[0]}!`;
    return `${names[0]} finished in ${strokes(t[0]!)}! Dad says: great round!`;
  }
  const top = game.leaders;
  if (top.length > 1) return "It's a tie! Great golf, both of you!";
  return `${names[top[0]!]} wins with ${strokes(t[top[0]!]!)}! Great round!`;
}

// ---------------------------------------------------------------- the driving range
/** Balls in one turn on the range. */
export const BALLS_PER_TURN = 5;

/** The range's flags, straight out from the mat (yards out, how big the circle is, points). */
export const FLAGS = [
  { distance: 60, r: 10, points: 3, color: 0xe2483d },
  { distance: 110, r: 12, points: 6, color: 0xf6c83c },
  { distance: 160, r: 14, points: 10, color: 0x3d8fe0 },
] as const;

/** The mat is at (0, 0) and the flags straight up the screen from it. */
export const RANGE_MAT: Point = { x: 0, y: 0 };

export function flagAt(i: number): Point {
  return { x: 0, y: -FLAGS[i]!.distance };
}

/** Points for a range ball that came down at p: the flag whose circle it landed in, else 0. */
export function rangePoints(p: Point): number {
  let best = 0;
  FLAGS.forEach((f, i) => {
    if (distance(p, flagAt(i)) <= f.r) best = Math.max(best, f.points);
  });
  return best;
}

export interface RangeBall {
  landed: Point;
  yards: number;
  points: number;
}

/** Where a range ball hit along `angle` with `power` comes down (the driver, no roll counted). */
export function rangeShot(angle: number, power: number): RangeBall {
  const yards = CLUBS.driver.max * Math.max(0, Math.min(1, power));
  const landed = along(RANGE_MAT, angle, yards);
  return { landed, yards: Math.round(yards), points: rangePoints(landed) };
}

export type RangePhase = 'aim' | 'power' | 'flying' | 'over';

/** One round at the range: who hits in what order, balls left, points so far. */
export class RangeGame {
  phase: RangePhase = 'aim';
  turn = 0;
  ballsLeft = BALLS_PER_TURN;
  aim = -Math.PI / 2;
  scores: number[];
  balls: RangeBall[][];
  last?: RangeBall;

  constructor(readonly players: readonly number[]) {
    if (!players.length) throw new Error('RangeGame needs at least one player');
    this.scores = players.map(() => 0);
    this.balls = players.map(() => []);
  }

  get player(): number {
    return this.players[this.turn]!;
  }

  /** Straight down the range. */
  get baseAim(): number {
    return -Math.PI / 2;
  }

  lockAim(angle: number): boolean {
    if (this.phase !== 'aim') return false;
    this.aim = angle;
    this.phase = 'power';
    return true;
  }

  swing(power: number): RangeBall | undefined {
    if (this.phase !== 'power') return undefined;
    const b = rangeShot(this.aim, power);
    this.last = b;
    this.ballsLeft--;
    this.balls[this.turn]!.push(b);
    this.scores[this.turn]! += b.points;
    this.phase = 'flying';
    return b;
  }

  landed(): void {
    if (this.phase !== 'flying') return;
    if (this.ballsLeft > 0) {
      this.phase = 'aim';
      return;
    }
    if (this.turn + 1 < this.players.length) {
      this.turn++;
      this.ballsLeft = BALLS_PER_TURN;
      this.phase = 'aim';
      return;
    }
    this.phase = 'over';
  }

  get turnEnding(): boolean {
    return this.phase === 'flying' && this.ballsLeft === 0;
  }

  /** The longest ball each player hit. */
  get longest(): number[] {
    return this.balls.map((bs) => Math.max(0, ...bs.map((b) => b.yards)));
  }

  get leaders(): number[] {
    const best = Math.max(...this.scores);
    return this.scores.flatMap((s, i) => (s === best ? [i] : []));
  }

  again(): void {
    this.phase = 'aim';
    this.turn = 0;
    this.ballsLeft = BALLS_PER_TURN;
    this.scores = this.players.map(() => 0);
    this.balls = this.players.map(() => []);
    this.last = undefined;
  }
}

/** What the screen says after a range ball. */
export function rangeWords(b: RangeBall): string {
  if (b.points === 10) return `${b.yards} yards! On the far flag!`;
  if (b.points) return `${b.yards} yards! On a flag!`;
  return `${b.yards} yards!`;
}

/** "12 points" / "1 point". */
export function points(n: number): string {
  return `${n} point${n === 1 ? '' : 's'}`;
}

/** The line shown when a round at the range ends. */
export function rangeMessage(game: RangeGame, names: readonly string[]): string {
  if (game.players.length === 1) {
    const n = game.scores[0]!;
    if (n === BALLS_PER_TURN * FLAGS[2].points) return `Five on the far flag! Wow, ${names[0]}!`;
    if (n === 0) return `Longest ball: ${game.longest[0]} yards! Try for a flag next time.`;
    return `${names[0]} scored ${points(n)}!`;
  }
  const top = game.leaders;
  if (top.length > 1) return "It's a tie! Great hitting, both of you!";
  return `${names[top[0]!]} wins at the range! Great hitting!`;
}

// ---------------------------------------------------------------- input
/** One press, from the keyboard, a controller or the screen. */
export type GolfInput = 'shoot' | 'quit' | 'left' | 'right';

/** Space, Enter, E or / swings; Esc, P or Backspace leaves; the arrow keys, A and D steer the aim. */
export function golfKey(key: string): GolfInput | undefined {
  if ([' ', 'Enter', 'e', 'E', '/'].includes(key)) return 'shoot';
  if (['Escape', 'p', 'P', 'Backspace'].includes(key)) return 'quit';
  if (['ArrowLeft', 'a', 'A'].includes(key)) return 'left';
  if (['ArrowRight', 'd', 'D'].includes(key)) return 'right';
  return undefined;
}
