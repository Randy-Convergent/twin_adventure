import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

/** The tileset's pixels, decoded from its 8-bit RGBA PNG (no interlace). */
function decode(path: string): { w: number; h: number; px: Buffer } {
  const b = readFileSync(path);
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  const idat: Buffer[] = [];
  for (let o = 8; o < b.length; ) {
    const len = b.readUInt32BE(o);
    if (b.toString('latin1', o + 4, o + 8) === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + len));
    o += len + 12;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * 4;
  const px = Buffer.alloc(stride * h);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    const line = px.subarray(y * stride, (y + 1) * stride);
    raw.copy(line, 0, y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const a = i >= 4 ? line[i - 4] : 0, up = prev[i], c = i >= 4 ? prev[i - 4] : 0;
      const pa = Math.abs(up - c), pb = Math.abs(a - c), pc = Math.abs(a + up - 2 * c);
      const pred = [0, a, up, (a + up) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? up : c][f];
      line[i] = (line[i] + pred) & 255;
    }
    prev = line;
  }
  return { w, h, px };
}

const NAMES: string[] = JSON.parse(readFileSync('tools/art/tile_names.json', 'utf8'));
const sheet = decode('public/assets/tilesets/neighborhood.png');
const COLS = sheet.w / 64;

/** The pixels [r, g, b, a] of one car, put back together from its tiles. */
function car(key: string): { w: number; h: number; at: (x: number, y: number) => number[] } {
  const tiles = NAMES.map((n, i) => ({ n, i })).filter(({ n }) => n.startsWith(`${key}_`) && /_\d+_\d+$/.test(n.slice(key.length)));
  const rc = tiles.map(({ n, i }) => { const [r, c] = n.slice(key.length + 1).split('_').map(Number); return { r: r!, c: c!, i }; });
  const w = (Math.max(...rc.map((t) => t.c)) + 1) * 64, h = (Math.max(...rc.map((t) => t.r)) + 1) * 64;
  return {
    w, h,
    at(x, y) {
      const t = rc.find((k) => k.r === Math.floor(y / 64) && k.c === Math.floor(x / 64))!;
      const sx = (t.i % COLS) * 64 + (x % 64), sy = Math.floor(t.i / COLS) * 64 + (y % 64);
      const o = (sy * sheet.w + sx) * 4;
      return [...sheet.px.subarray(o, o + 4)];
    },
  };
}

const COLORS = ['red', 'blue', 'white', 'black', 'silver', 'green'];
const ALL = ['durango', 'gti', ...COLORS.map((c) => `carf_${c}`), ...COLORS.map((c) => `cars_${c}`)];

describe('parked cars', () => {
  it('are painted with shading, not a few flat colors', () => {
    for (const key of ALL) {
      const c = car(key), seen = new Set<string>();
      for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) { const p = c.at(x, y); if (p[3]! > 200) seen.add(p.slice(0, 3).join()); }
      expect(seen.size, key).toBeGreaterThan(40);
    }
  });

  it('have blue-gray glass windows and dark tires at the bottom', () => {
    for (const key of ALL) {
      const c = car(key);
      let glass = 0, tire = 0;
      for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
        const [r, g, b, a] = c.at(x, y);
        if (a! < 200) continue;
        if (b! > r! + 18 && b! > 60 && y < c.h - 40) glass++;
        if (r! < 34 && g! < 34 && b! < 38 && y > c.h - 30) tire++;
      }
      expect(glass, `${key} glass`).toBeGreaterThan(300);
      expect(tire, `${key} tires`).toBeGreaterThan(60);
    }
  });

  it("show Mom's roof rack and the red accents on Dad's hatchback", () => {
    const suv = car('durango');
    let rack = 0;
    for (let y = 0; y < 46; y++) for (let x = 0; x < suv.w; x++) { const [r, g, b, a] = suv.at(x, y); if (a! > 200 && r! < 40 && g! < 40 && b! < 44) rack++; }
    expect(rack).toBeGreaterThan(200);
    const gti = car('gti');
    let red = 0;
    for (let y = 80; y < gti.h; y++) for (let x = 0; x < gti.w; x++) { const [r, g, b, a] = gti.at(x, y); if (a! > 200 && r! > 180 && g! < 70 && b! < 70) red++; }
    expect(red).toBeGreaterThan(10);
  });
});
