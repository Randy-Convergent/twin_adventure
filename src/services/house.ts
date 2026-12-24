import house from '../../content/house.json';
import type { Box } from './fences';

/**
 * The inside of the family's house: where the twins can walk and what they are looking at. Plain
 * TypeScript with no Phaser in it (tests/unit/house.test.ts). The rooms and furniture are data in
 * content/house.json, in tiles; everything here is in pixels.
 */
const TILE = 64;

type Rect = readonly number[];
const box = ([x0, y0, x1, y1]: Rect): Box => ({ x: x0! * TILE, y: y0! * TILE, w: (x1! - x0!) * TILE, h: (y1! - y0!) * TILE });

/** A piece of furniture (or a door, a rug...): its picture stands with the middle of its bottom edge at (x, y). */
export interface HouseThing {
  id: string;
  x: number;
  y: number;
  /** Lies on the floor: always drawn under everyone. */
  flat: boolean;
  /** Only there while the Christmas lights are on. */
  season: boolean;
  /** The part of the floor it blocks. */
  foot?: Box;
}

interface RawThing {
  id: string;
  at: number[];
  foot?: number[];
  near?: number[];
  look?: string;
  flat?: boolean;
  season?: boolean;
}
const raw = house.things as RawThing[];
const footOf = (t: RawThing): Box | undefined => t.foot && box([t.at[0]! - t.foot[0]! / 2, t.at[1]! - t.foot[1]!, t.at[0]! + t.foot[0]! / 2, t.at[1]!]);

export const HOUSE_SIZE = { width: house.size[0]! * TILE, height: house.size[1]! * TILE };
export const HOUSE_THINGS: readonly HouseThing[] = raw.map((t) => ({
  id: t.id, x: t.at[0]! * TILE, y: t.at[1]! * TILE, flat: !!t.flat, season: !!t.season, foot: footOf(t),
}));
export const HOUSE_FLOORS = house.floors.map((f) => ({ id: f.id, kind: f.kind, ...box(f.rect) }));
export const HOUSE_WINDOWS = house.windows.map((w) => ({ id: w.id, ...box(w.rect) }));

/** The front door, at the bottom of the hall, and where the twins stand when they have just come in. */
export const FRONT_DOOR = { x: house.door.x * TILE, y: house.door.y * TILE };
export const INSIDE = { x: FRONT_DOOR.x, y: FRONT_DOOR.y - 40 };

export type HousePet = keyof typeof house.pets;
/** Where each pet likes to be when she is in: her feet, and how far up on something she sits. */
export const HOUSE_PETS = Object.fromEntries(Object.entries(house.pets).map(([id, p]) => [
  id, { x: p.at[0]! * TILE, y: p.at[1]! * TILE, up: 'up' in p ? p.up : 0, look: p.look },
])) as Record<HousePet, { x: number; y: number; up: number; look: string }>;

/** What is in the house right now. */
export interface HouseNow {
  /** The Christmas things are out. */
  season: boolean;
  /** The pets that are in. */
  pets: readonly HousePet[];
}

/** A twin's feet, as a box: this wide and deep, with the bottom middle at her spot. */
const FEET = { w: 28, h: 14 };
const PET_FOOT = { w: 40, h: 18 };
const inside = (b: Box, x: number, y: number) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
const meets = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Everything that stands in the way now. */
export function houseBlocks(now: HouseNow): Box[] {
  return [
    ...house.blocks.map((b) => box(b.rect)),
    ...HOUSE_THINGS.flatMap((t) => (t.foot && (now.season || !t.season) ? [t.foot] : [])),
    // a pet up on something is not in the way
    ...now.pets.map((id) => HOUSE_PETS[id]).filter((p) => !p.up).map((p) => ({ x: p.x - PET_FOOT.w / 2, y: p.y - PET_FOOT.h, ...PET_FOOT })),
  ];
}

/** Can a twin stand with her feet at (x, y)? On a floor, and not in anything. */
export function canStand(x: number, y: number, blocks: readonly Box[]): boolean {
  const feet = { x: x - FEET.w / 2, y: y - FEET.h, ...FEET };
  const corners = [[feet.x, feet.y], [feet.x + feet.w, feet.y], [feet.x, y], [feet.x + feet.w, y]] as const;
  return corners.every(([cx, cy]) => HOUSE_FLOORS.some((f) => inside(f, cx, cy))) && !blocks.some((b) => meets(b, feet));
}

/** No single step is longer than this, so a slow frame never carries anyone through a wall. */
const STEP = 6;

/** Walk from `p` by (dx, dy), sliding along whatever is in the way. */
export function walkInHouse(p: { x: number; y: number }, dx: number, dy: number, blocks: readonly Box[]): { x: number; y: number } {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / STEP));
  let { x, y } = p;
  for (let i = 0; i < n; i++) {
    if (canStand(x + dx / n, y, blocks)) x += dx / n;
    if (canStand(x, y + dy / n, blocks)) y += dy / n;
  }
  return { x, y };
}

/** Walking down into the front door: time to go out. */
export function atFrontDoor(p: { x: number; y: number }): boolean {
  return Math.abs(p.x - FRONT_DOOR.x) <= 46 && p.y >= FRONT_DOOR.y - 14;
}

/** How far ahead of her feet a twin looks, and how far from there a thing may be. */
const AHEAD = 26;
const LOOK_REACH = 38;
const WAY = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] } as const;

/** The knot for what a twin at `p`, facing `dir`, is looking at (undefined: nothing special). */
export function lookedAt(p: { x: number; y: number }, dir: keyof typeof WAY, now: HouseNow): string | undefined {
  const [ax, ay] = WAY[dir];
  const x = p.x + ax * AHEAD;
  const y = p.y - FEET.h / 2 + ay * AHEAD;
  const spots: { look: string; at: Box }[] = [
    ...now.pets.map((id) => HOUSE_PETS[id]).map((t) => ({ look: t.look, at: { x: t.x - PET_FOOT.w / 2, y: t.y - PET_FOOT.h, ...PET_FOOT } })),
    ...raw.filter((t) => now.season || !t.season).flatMap((t) => {
      const at = t.near ? box(t.near) : footOf(t);
      return t.look && at ? [{ look: t.look, at }] : [];
    }),
    ...(house.blocks as { rect: number[]; look?: string }[]).flatMap((b) => (b.look ? [{ look: b.look, at: box(b.rect) }] : [])),
  ];
  let best: string | undefined;
  let bestD = LOOK_REACH;
  for (const { look, at } of spots) {
    const d = Math.hypot(Math.max(at.x - x, 0, x - at.x - at.w), Math.max(at.y - y, 0, y - at.y - at.h));
    // nearest wins, and what is out for the season before what it sits on
    if (d < bestD || (d === bestD && raw.some((t) => t.look === look && t.season))) {
      best = look;
      bestD = d;
    }
  }
  return best;
}

/** What is underfoot, for the sound of a step: carpet is quiet. */
export function floorAt(x: number, y: number): 'wood' | 'carpet' {
  return HOUSE_FLOORS.find((f) => inside(f, x, y))?.kind === 'wood' ? 'wood' : 'carpet';
}
