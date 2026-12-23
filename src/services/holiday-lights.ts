/**
 * Where the Christmas lights go, in plain TypeScript (tests/unit/holiday-lights.test.ts). Nothing
 * is placed by hand: the strings follow the white boards under each roof in the tile pictures, and
 * the wreath hangs on the brown front door, so a new or redrawn house gets its lights by itself.
 */
import { isShingle, type Picture } from './snow';

export interface Point {
  x: number;
  y: number;
}

/** Pixels between two bulbs. */
const APART = 15;

/** The family's home and the neighbors' houses. */
export const isHouse = (name: string): boolean => /^(home|nb\d|up\d|s[rl]\d|ellie)$/.test(name);

/** A string of bulbs along every edge of a house's roof, in order from left to right (pixels in its picture). */
export function roofBulbs(d: Uint8ClampedArray, p: Picture): Point[] {
  const out: Point[] = [];
  const roof = (i: number): boolean => {
    const r = d[i]!, g = d[i + 1]!, b = d[i + 2]!;
    // shingles, or the dark board along a gable
    return d[i + 3]! > 200 && (isShingle(r, g, b) || (r >= 66 && r < 76 && b - r >= 12 && b - r <= 18));
  };
  const trim = (i: number): boolean => d[i]! >= 226 && d[i]! <= 238 && d[i + 1]! >= 224 && d[i + 2]! >= 212 && d[i + 2]! < 228;
  for (let x = 2; x < p.width - 2; x++) {
    for (let y = 2; y < p.height - 4; y++) {
      if (!roof(p.at(x, y - 1)) || !trim(p.at(x, y)) || !trim(p.at(x, y + 1))) continue;
      const at = { x, y: y + 2 };
      if (out.every((o) => (o.x - at.x) ** 2 + (o.y - at.y) ** 2 >= APART * APART)) out.push(at);
    }
  }
  return out;
}

/** The dark blue of the window glass. */
export const isWindow = (r: number, g: number, b: number): boolean => r >= 64 && r <= 76 && g >= 84 && g <= 96 && b >= 104 && b <= 116;

/** The middle of the front door, a little above halfway, if the picture shows one. */
export function doorOf(d: Uint8ClampedArray, p: Picture): Point | undefined {
  if (!/^(home|nb\d)$/.test(p.name)) return undefined; // the others show their back or side
  const row = p.height - 24; // across the bottom of the wall, where the door is the only thing brown
  const xs: number[] = [];
  for (let x = 0; x < p.width; x++) {
    const i = p.at(x, row);
    const r = d[i]!, g = d[i + 1]!, b = d[i + 2]!;
    if (d[i + 3]! > 200 && r >= 95 && r <= 135 && r - g >= 18 && r - b >= 40) xs.push(x);
  }
  return xs.length >= 12 ? { x: (xs[0]! + xs[xs.length - 1]!) / 2, y: p.height - 44 } : undefined;
}

/** Two strings of bulbs hung across the leaves of a tree. `leafy(x, y)`: is there a leaf there? */
export function treeBulbs(width: number, height: number, leafy: (x: number, y: number) => boolean): Point[] {
  const out: Point[] = [];
  for (let start = 14; start < height; start += 17) {
    for (let x = 5; x < width - 4; x += 11) {
      const y = Math.round(start + (x / width) * 9);
      if (y < height && leafy(x, y)) out.push({ x, y });
    }
  }
  return out;
}

/** The same "random" number (0..1) for a tile every time, so the same yards are dressed up each day. */
export function pick(x: number, y: number): number {
  const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return v - Math.floor(v);
}
