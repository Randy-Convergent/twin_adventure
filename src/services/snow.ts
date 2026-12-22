/**
 * Snow, in plain TypeScript (tests/unit/snow.test.ts). The snowy look is painted from the normal
 * pictures while the game runs: every function here changes pixels (RGBA, four bytes each) in
 * place. So there is no second set of maps and tiles to keep up to date, and new houses or a
 * redrawn map get their snow by themselves. objects/snow.ts does the Phaser part.
 *
 * Roads, sidewalks, driveways and trails stay clear, so the way to go is easy to see.
 */

/** Side of a tile in the tileset picture, and how many are in a row. */
const T = 64;
const COLS = 16;

const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Mix the pixel at `i` toward snow by `w` (0..1). `shade` is how bright the snow is there: 0 in shadow, 1 in the sun. */
function snowOver(d: Uint8ClampedArray, i: number, w: number, shade: number): void {
  const s = clamp(shade);
  d[i] = d[i]! + (196 + 54 * s - d[i]!) * w;
  d[i + 1] = d[i + 1]! + (211 + 41 * s - d[i + 1]!) * w;
  d[i + 2] = d[i + 2]! + (233 + 22 * s - d[i + 2]!) * w;
}

/**
 * Snow on the ground: grass and the dry field turn white and keep a little of their texture.
 * They are the only ground colors with much more green than blue; the trails, creek and pavement
 * don't have that, and the yellow lines on the road are brighter.
 */
export function snowGround(d: Uint8ClampedArray): void {
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i]!, g = d[i + 1]!, b = d[i + 2]!;
    // anything a little green counts (grass fades into the pavement along its edges); the field needs to be clearly yellow
    const w = g > r + 4 ? clamp((g - b - 6) / 24) : clamp((g - b - 50) / 18);
    if (!w || r > 225) continue;
    // grass is about 160 bright here and the field about 175: tufts are darker, blades of light brighter
    const light = (r + g * 2) / 3;
    const middle = r > g ? 183 : 162;
    snowOver(d, i, w, 0.72 + (light - middle) / 110);
  }
}

/** The dark blue-gray of the shingles. The edge boards are a little darker and stay, so a roof keeps its shape. */
export function isShingle(r: number, g: number, b: number): boolean {
  return r >= 74 && g <= 125 && b - g >= 9 && b - r <= 26 && g - r >= 3 && g - r <= 9;
}

/** The gray metal of the barn's, the church's and the rectory's roofs. */
function isMetal(r: number, g: number, b: number): boolean {
  return r >= 85 && r <= 185 && b - r >= 6 && b - r <= 16 && g >= r && b >= g;
}

/** Buildings with a metal roof, and how many rows of tiles from the top it reaches. */
const METAL: Readonly<Record<string, number>> = { barn: 2, rectory: 2, church: 4 };
/** Snow lying on top of things: how thick (pixels), by the start of the tile's name. */
const CAPS: readonly [RegExp, number][] = [
  [/^(tree_top|bush|sapling_top)$/, 9], [/^fir_top$/, 7],
  [/^(fence|tall_fence)(_j\d+)?$/, 6], [/^headstone/, 6], [/^(hydrant|street_sign)$/, 4],
  [/^(durango|gti|car[fs]_\w+|picnic)$/, 7], [/^(playset|library)$/, 5], [/^church$/, 4],
];
const FOLIAGE = /^(tree_top|tree_trunk|fir_top|fir_trunk|bush|hedge|sapling_top|sapling_trunk|ellie|church)$/;
const GROUND = /^(grass|park|field|mud|gate|gate_v)$/;

/** A picture made of tiles: where each of its pixels is in the tileset. */
export interface Picture {
  name: string;
  width: number;
  height: number;
  /** The index in the tileset's bytes of pixel x, y. */
  at(x: number, y: number): number;
}

/** The tile list's pictures: houses and props are named <picture>_<row>_<column>, everything else is one tile. */
export function pictures(names: readonly string[]): Picture[] {
  const groups = new Map<string, Map<string, number>>();
  names.forEach((name, i) => {
    const m = /^(.+)_(\d+)_(\d+)$/.exec(name);
    const key = m ? m[1]! : name;
    if (!groups.has(key)) groups.set(key, new Map());
    groups.get(key)!.set(m ? `${m[2]},${m[3]}` : '0,0', i);
  });
  return [...groups].map(([name, tiles]) => {
    const cells = [...tiles.keys()].map((k) => k.split(',').map(Number));
    const rows = Math.max(...cells.map((c) => c[0]!)) + 1;
    const cols = Math.max(...cells.map((c) => c[1]!)) + 1;
    const grid = Array.from({ length: rows * cols }, (_, k) => tiles.get(`${Math.floor(k / cols)},${k % cols}`)!);
    return {
      name, width: cols * T, height: rows * T,
      at(x, y) {
        const tile = grid[Math.floor(y / T) * cols + Math.floor(x / T)]!;
        return ((Math.floor(tile / COLS) * T + (y % T)) * COLS * T + (tile % COLS) * T + (x % T)) * 4;
      },
    };
  });
}

/** Snow on the whole tileset: on the ground, roofs, trees, fences and parked cars. */
export function snowTiles(d: Uint8ClampedArray, names: readonly string[]): void {
  const all = pictures(names);
  for (const p of all) {
    const ground = GROUND.test(p.name);
    const metal = METAL[p.name] ?? 0;
    const foliage = FOLIAGE.test(p.name);
    const building = p.width >= T * 4 || p.name === 'library';
    if (!ground && !metal && !foliage && !building) continue;
    for (let y = 0; y < p.height; y++) {
      for (let x = 0; x < p.width; x++) {
        const i = p.at(x, y);
        if (d[i + 3]! < 200) continue;
        const r = d[i]!, g = d[i + 1]!, b = d[i + 2]!;
        if (ground) {
          const one = d.subarray(i, i + 4);
          snowGround(one);
        } else if (building && isShingle(r, g, b)) snowOver(d, i, 0.94, 0.3 + (g - 80) / 32);
        else if (y < metal * T && isMetal(r, g, b)) snowOver(d, i, 0.92, p.name === 'barn' ? (g - 130) / 55 : (g - 85) / 45);
        // the sunny side of the leaves holds the snow (on the church only the bushes at its foot: the spire is green too)
        else if (foliage && g > r + 12 && g > b && (p.name !== 'church' || y > p.height - T * 2)) {
          snowOver(d, i, clamp((g - 78) / 50) * 0.88, 0.5 + (g - 90) / 120);
        }
      }
    }
  }
  // flowers sleep under the snow
  const flowers = all.find((p) => p.name === 'grass_flowers');
  const grass = all.find((p) => p.name === 'grass');
  if (flowers && grass) for (let y = 0; y < T; y++) d.copyWithin(flowers.at(0, y), grass.at(0, y), grass.at(0, y) + T * 4);
  for (const p of all) {
    const thick = CAPS.find(([re]) => re.test(p.name))?.[1];
    if (thick) cap(d, p, thick);
  }
}

/** Snow lying along the top of a picture's outline, a little uneven, thinner where the outline is steep. */
function cap(d: Uint8ClampedArray, p: Picture, thick: number): void {
  const top = Array.from({ length: p.width }, (_, x) => {
    for (let y = 0; y < p.height; y++) if (d[p.at(x, y) + 3]! >= 200) return y;
    return -1;
  });
  // a fence corner with more fence above it: its post goes on up, so nothing lies on it
  const joined = /_j(\d+)$/.exec(p.name);
  const postAbove = !!joined && (Number(joined[1]) & 4) > 0;
  top.forEach((t, x) => {
    if (t < 0 || (postAbove && Math.abs(x - T / 2) < 8)) return;
    const near = [top[x - 3], top[x + 3]].filter((v): v is number => v !== undefined && v >= 0);
    const steep = Math.max(0, ...near.map((v) => Math.abs(v - t)));
    const n = Math.round(thick * (steep > 6 ? 0.5 : 1) + Math.sin(x * 0.45) * 1.2);
    for (let k = 0; k < n && t + k < p.height; k++) {
      const i = p.at(x, t + k);
      if (d[i + 3]! >= 200) snowOver(d, i, 1, k >= n - 2 ? 0.35 : 1);
    }
  });
}

// ---------------------------------------------------------------- falling
/** Snow is made of the same square of flakes over and over, so it needs only a few of them. World pixels. */
export const SNOW_FIELD = 1400;
export const FLAKES = 110;

export interface Flake {
  x: number;
  y: number;
  /** pixels per second down, and how far it swings to each side */
  fall: number;
  swing: number;
  /** 0 small, 1 middle, 2 big */
  size: number;
}

export function makeFlakes(n = FLAKES, random: () => number = Math.random): Flake[] {
  return Array.from({ length: n }, (_, i) => ({
    x: random() * SNOW_FIELD, y: random() * SNOW_FIELD, fall: 55 + (i % 3) * 22 + random() * 20, swing: 8 + random() * 16, size: i % 3,
  }));
}

/**
 * Where a flake is at time `t` (ms), in the square of the world whose corner is `left`, `top` (just
 * outside the view). Flakes belong to the world, not the screen, so walking goes past them.
 */
export function flakeAt(f: Flake, t: number, left: number, top: number): { x: number; y: number } {
  const wrap = (v: number, from: number) => from + ((((v - from) % SNOW_FIELD) + SNOW_FIELD) % SNOW_FIELD);
  const s = t / 1000;
  return { x: wrap(f.x + Math.sin(s * 0.8 + f.y) * f.swing + s * 10, left), y: wrap(f.y + s * f.fall, top) };
}
