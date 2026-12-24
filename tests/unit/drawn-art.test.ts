import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { PEOPLE, STANDING_WIDTHS } from '../../src/services/people';
import { family, portraitKeys } from '../../src/services/family';

/** Width and height of a PNG, read from its header. */
function pngSize(path: string): [number, number] {
  const b = readFileSync(path);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

/** Height in pixels of the drawing in the first frame (standing, facing down) of an 8-bit RGBA PNG sheet. */
function standingHeight(path: string, fw: number, fh: number): number {
  const b = readFileSync(path);
  const w = b.readUInt32BE(16);
  const idat: Buffer[] = [];
  for (let o = 8; o < b.length; ) {
    const len = b.readUInt32BE(o);
    if (b.toString('latin1', o + 4, o + 8) === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + len));
    o += len + 12;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * 4;
  const rows: Buffer[] = [];
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < fh; y++) {
    const f = raw[y * (stride + 1)];
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= 4 ? line[i - 4] : 0, up = prev[i], c = i >= 4 ? prev[i - 4] : 0;
      const pa = Math.abs(up - c), pb = Math.abs(a - c), pc = Math.abs(a + up - 2 * c);
      const pred = [0, a, up, (a + up) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? up : c][f];
      line[i] = (line[i] + pred) & 255;
    }
    rows.push(line);
    prev = line;
  }
  const solid = rows.map((line) => { for (let x = 0; x < fw; x++) if (line[x * 4 + 3] > 24) return true; return false; });
  return solid.lastIndexOf(true) - solid.indexOf(true) + 1;
}

const drawn = JSON.parse(readFileSync('tools/art/drawn_art.json', 'utf8')) as { sprites: string[]; portraits: string[] };

describe('drawn character art', () => {
  it('fills the frame grids the game slices', () => {
    const grid: Record<string, [number, number]> = { lilly: [192, 320], stormy: [192, 192], cubby: [192, 192] };
    for (const key of drawn.sprites) {
      expect(pngSize(`public/assets/sprites/${key}.png`), key).toEqual(grid[key] ?? [192, 384]);
    }
  });

  it('has larger standing pictures of every person, just as tall in proportion', () => {
    for (const key of PEOPLE) {
      const small = standingHeight(`public/assets/sprites/${key}.png`, 64, 96);
      for (const w of STANDING_WIDTHS) {
        const path = `public/assets/sprites/standing/${key}-${w}.png`;
        expect(pngSize(path), path).toEqual([w, w * 1.5]);
        expect(Math.abs((standingHeight(path, w, w * 1.5) * 64) / w - small), path).toBeLessThanOrEqual(1);
      }
    }
  });

  it('has a 192 px portrait for everyone the dialogue can show', () => {
    for (const key of portraitKeys()) expect(pngSize(`public/assets/portraits/${key}.png`), key).toEqual([192, 192]);
    expect(drawn.portraits.every((k) => portraitKeys().includes(k))).toBe(true);
  });

  it('gives Ellie a portrait now that she has one', () => {
    expect(family.friend1.name).toBe('Ellie');
    expect((family.friend1 as { portrait?: string }).portrait).toBe('ellie');
  });

  it('keeps the grown-ups taller than every kid, whatever scale each sheet was drawn at', () => {
    const h = (k: string) => standingHeight(`public/assets/sprites/${k}.png`, 64, 96);
    const kids = ['twin1', 'twin2', 'friend1', 'friend2', 'friend3'].map(h);
    const adults = ['parent', 'parent2'].map(h);
    expect(Math.max(...kids)).toBeLessThan(Math.min(...adults));
    expect(h('twin1')).toBeLessThan(h('twin2')); // Amelia is a little shorter than Madison
  });

  it('carries no text or EXIF chunks in the PNGs', () => {
    const files = [...PEOPLE.flatMap((k) => STANDING_WIDTHS.map((w) => `public/assets/sprites/standing/${k}-${w}.png`)), ...drawn.sprites.map((k) => `public/assets/sprites/${k}.png`), ...drawn.portraits.map((k) => `public/assets/portraits/${k}.png`)];
    for (const f of files) {
      const s = readFileSync(f).toString('latin1');
      for (const chunk of ['tEXt', 'iTXt', 'zTXt', 'eXIf']) expect(s.includes(chunk), `${f} ${chunk}`).toBe(false);
    }
  });
});

describe('horses', () => {
  it('are side-view sheets of 128-point frames (walk x3, graze x2; left and right)', () => {
    for (const key of ['horse', 'horse2']) expect(pngSize(`public/assets/sprites/${key}.png`)).toEqual([640, 256]);
  });

  it('stand tall, head up, from the tips of the ears to the hooves', () => {
    for (const key of ['horse', 'horse2']) {
      const h = standingHeight(`public/assets/sprites/${key}.png`, 128, 128);
      expect(h).toBeGreaterThan(110);
      expect(h).toBeLessThanOrEqual(128);
    }
  });
});
