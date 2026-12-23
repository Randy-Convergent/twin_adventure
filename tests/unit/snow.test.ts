import { describe, expect, it } from 'vitest';
import tileNames from '../../tools/art/tile_names.json';
import { SNOW_FIELD, flakeAt, makeFlakes, pictures, snowGround, snowTiles } from '../../src/services/snow';

type Rgb = [number, number, number];
const after = (c: Rgb): Rgb => {
  const d = new Uint8ClampedArray([...c, 255]);
  snowGround(d);
  return [d[0]!, d[1]!, d[2]!];
};
const isSnow = ([r, g, b]: Rgb) => r > 200 && g > 215 && b > 230;

describe('snow on the ground', () => {
  it('covers grass and the dry field', () => {
    for (const c of [[106, 190, 48], [75, 150, 40], [196, 176, 102]] as Rgb[]) expect(isSnow(after(c)), String(c)).toBe(true);
  });

  it('leaves the ways to go clear: road and its lines, sidewalk, driveway, trail, creek', () => {
    for (const c of [[89, 86, 82], [238, 214, 96], [203, 199, 189], [192, 188, 178], [178, 140, 96], [150, 130, 96], [38, 80, 126]] as Rgb[]) {
      expect(after(c), String(c)).toEqual(c);
    }
  });
});

describe('snow on the tiles', () => {
  const SHINGLE: Rgb = [90, 96, 108];
  const WALL: Rgb = [190, 178, 150];
  /** A tileset where every tile is one flat color. */
  const flat = (color: (name: string) => Rgb) => {
    const d = new Uint8ClampedArray(1024 * Math.ceil(tileNames.length / 16) * 64 * 4);
    tileNames.forEach((name, i) => {
      const c = color(name);
      for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) d.set([...c, 255], ((Math.floor(i / 16) * 64 + y) * 1024 + (i % 16) * 64 + x) * 4);
    });
    return d;
  };
  const middle = (d: Uint8ClampedArray, name: string): Rgb => {
    const i = pictures([...tileNames]).find((p) => p.name === name)!.at(32, 32);
    return [d[i]!, d[i + 1]!, d[i + 2]!];
  };

  it('turns shingles white on every house, and leaves walls, doors and the road alone', () => {
    const roofs = flat(() => SHINGLE);
    snowTiles(roofs, tileNames);
    for (const house of ['home', 'nb1', 'up2', 'sl3', 'ellie', 'library']) expect(isSnow(middle(roofs, house)), house).toBe(true);
    const walls = flat((n) => (n === 'road' ? [89, 86, 82] : WALL));
    snowTiles(walls, tileNames);
    expect(middle(walls, 'home')).toEqual(WALL);
    expect(middle(walls, 'road')).toEqual([89, 86, 82]);
  });

  it('lies on top of a fence without hiding it', () => {
    const d = flat(() => [120, 90, 60]);
    snowTiles(d, tileNames);
    const p = pictures([...tileNames]).find((q) => q.name === 'fence')!;
    expect(d[p.at(20, 1) + 2]).toBeGreaterThan(230);
    expect(d[p.at(20, 20) + 2]).toBe(60);
  });
});

describe('falling snow', () => {
  it('always has its flakes in the square around the view, and they fall', () => {
    for (const f of makeFlakes(40)) {
      for (const [t, left, top] of [[0, 0, 0], [5_000, 3210, 9876], [3_600_000, -16, 20_000]] as const) {
        const p = flakeAt(f, t, left, top);
        expect(p.x).toBeGreaterThanOrEqual(left);
        expect(p.x).toBeLessThan(left + SNOW_FIELD);
        expect(p.y).toBeGreaterThanOrEqual(top);
        expect(p.y).toBeLessThan(top + SNOW_FIELD);
      }
    }
    const f = { x: 100, y: 100, fall: 60, swing: 0, size: 0 };
    expect(flakeAt(f, 1000, 0, 0).y).toBeCloseTo(160);
  });

  it('stays in its place in the world when the twins walk', () => {
    const f = { x: 700, y: 700, fall: 60, swing: 10, size: 1 };
    expect(flakeAt(f, 2000, 100, 100)).toEqual(flakeAt(f, 2000, 260, 180));
  });
});
