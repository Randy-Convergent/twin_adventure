/**
 * Bikes for the twins, in plain TypeScript (no Phaser): tested in tests/unit/bikes.test.ts.
 *
 * Two bikes are parked at home beside the driveway, one each. Walk up to one and press Action to
 * hop on; riding is faster than walking; Action again hops off and parks the bike right there.
 *
 * With one player the twins ride together: the leader hops on and the twin behind takes the other
 * bike, and getting off gets both off. With two players each twin hops on and off by themselves.
 */

/** Riding speed in pixels per second (walking is WALK_SPEED, 240). */
export const BIKE_SPEED = 420;
/** How close (px, from a twin's feet to the bike's wheels) to hop on. */
export const BIKE_REACH = 72;
/** A rider sits this many pixels higher than a walker (on the seat, feet on the pedals). */
export const RIDE_LIFT = 8;
/** Bike frame colors, one per bike: Amelia's pink, Madison's mint. */
export const BIKE_COLORS = [0xe8618c, 0x3fb8a0] as const;

/** The picture for a bike seen from one side: 'side' faces right (flipped for left), 'front' faces the camera, 'back' away. */
export type BikeView = 'side' | 'front' | 'back';

export function bikeKey(bike: number, view: BikeView): string {
  return `bike${bike}-${view}`;
}

/** Which picture (and whether to flip it) shows a bike heading in direction `dir`. */
export function bikeView(dir: 'down' | 'left' | 'right' | 'up'): { view: BikeView; flip: boolean } {
  if (dir === 'down') return { view: 'front', flip: false };
  if (dir === 'up') return { view: 'back', flip: false };
  return { view: 'side', flip: dir === 'left' };
}

export interface Pt {
  x: number;
  y: number;
}

/** One twin getting on (on: true) or off a bike. */
export interface BikeChange {
  twin: number;
  bike: number;
  on: boolean;
}

export class Bikes {
  /** Which twin rides each bike; undefined while it is parked. */
  readonly riders: (number | undefined)[];

  constructor(count = BIKE_COLORS.length) {
    this.riders = Array.from({ length: count }, () => undefined);
  }

  /** The bike twin `twin` is riding, if any. */
  bikeOf(twin: number): number | undefined {
    const b = this.riders.indexOf(twin);
    return b < 0 ? undefined : b;
  }

  riding(twin: number): boolean {
    return this.bikeOf(twin) !== undefined;
  }

  /**
   * The parked bike nearest to `p` within `reach`, if any. A twin's own bike (bike 0 is the first
   * twin's, bike 1 the second's) wins when it is in reach too.
   */
  parkedNear(p: Pt, bikes: readonly Pt[], reach = BIKE_REACH, own?: number): number | undefined {
    const inReach = (i: number) => this.riders[i] === undefined && !!bikes[i] && Math.hypot(bikes[i].x - p.x, bikes[i].y - p.y) <= reach;
    if (own !== undefined && inReach(own)) return own;
    let best: number | undefined;
    let bestD = Infinity;
    bikes.forEach((b, i) => {
      if (this.riders[i] !== undefined) return;
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d <= reach && d < bestD) {
        best = i;
        bestD = d;
      }
    });
    return best;
  }

  /**
   * Twin `i` pressed Action. If riding, they hop off (with one player, so does the other twin).
   * If not, they hop on the nearest parked bike in reach (with one player, the other twin takes
   * the other bike). Returns what changed, in order; empty if nothing did (no bike in reach).
   */
  press(i: number, players: 1 | 2, twins: readonly Pt[], bikes: readonly Pt[]): BikeChange[] {
    const out: BikeChange[] = [];
    const off = (t: number) => {
      const b = this.bikeOf(t);
      if (b === undefined) return;
      this.riders[b] = undefined;
      out.push({ twin: t, bike: b, on: false });
    };
    const on = (t: number, b: number) => {
      this.riders[b] = t;
      out.push({ twin: t, bike: b, on: true });
    };
    if (this.riding(i)) {
      off(i);
      if (players === 1) twins.forEach((_, t) => t !== i && off(t));
      return out;
    }
    const near = twins[i] ? this.parkedNear(twins[i], bikes, BIKE_REACH, i) : undefined;
    if (near === undefined) return out;
    if (players === 2) {
      on(i, near);
      return out;
    }
    // One player: the twins ride together, each on their own bike when it is free. The twin behind
    // is close by, so they take theirs wherever it was parked (the two are always parked together).
    const free = (t: number) => (this.riders[t] === undefined && t < this.riders.length ? t : this.riders.findIndex((r) => r === undefined));
    on(i, this.riders[i] === undefined ? i : near);
    twins.forEach((_, t) => {
      if (t === i || this.riding(t)) return;
      const b = free(t);
      if (b >= 0) on(t, b);
    });
    return out;
  }

  /** Everyone off (a new adventure, or back to the title). */
  clear(): void {
    this.riders.fill(undefined);
  }
}

/** Walking or riding speed for a twin. */
export function speedFor(riding: boolean, walk: number): number {
  return riding ? BIKE_SPEED : walk;
}

/**
 * Where the two bikes are parked at the start: on open ground just past the end of the driveway
 * nearest the front door (beside the garage), one above the other. Tiles are [x, y] numbers.
 * `open` says a tile can be walked on (and isn't driveway), `driveway` says it is driveway.
 * If there is no driveway near the door, they stand on open ground by the door instead.
 */
export function parkingTiles(
  door: Pt,
  open: (x: number, y: number) => boolean,
  driveway: (x: number, y: number) => boolean,
  search = 6,
): [Pt, Pt] | undefined {
  // the driveway tile closest to the door
  let drive: Pt | undefined;
  let bestD = Infinity;
  for (let y = door.y - search; y <= door.y + search; y++) {
    for (let x = door.x - search; x <= door.x + search; x++) {
      const d = Math.abs(x - door.x) + Math.abs(y - door.y);
      if (driveway(x, y) && d < bestD) {
        bestD = d;
        drive = { x, y };
      }
    }
  }
  const pair = (x: number, y: number): [Pt, Pt] | undefined => {
    if (!open(x, y)) return undefined;
    if (open(x, y + 1)) return [{ x, y }, { x, y: y + 1 }];
    if (open(x, y - 1)) return [{ x, y: y - 1 }, { x, y }];
    return undefined;
  };
  if (drive) {
    // walk along the driveway's row away from the door, past the driveway, to the first open tile
    const step = drive.x >= door.x ? 1 : -1;
    let x = drive.x;
    while (driveway(x, drive.y) && Math.abs(x - drive.x) <= search) x += step;
    const spot = pair(x, drive.y);
    if (spot) return spot;
  }
  // no driveway (another map): the nearest open pair of tiles to the door
  for (let r = 1; r <= search; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const spot = pair(door.x + dx, door.y + dy);
        if (spot) return spot;
      }
    }
  }
  return undefined;
}
