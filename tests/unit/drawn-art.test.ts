import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { family, portraitKeys } from '../../src/services/family';

/** Width and height of a PNG, read from its header. */
function pngSize(path: string): [number, number] {
  const b = readFileSync(path);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

const drawn = JSON.parse(readFileSync('tools/art/drawn_art.json', 'utf8')) as { sprites: string[]; portraits: string[] };

describe('drawn character art', () => {
  it('fills the frame grids the game slices', () => {
    const grid: Record<string, [number, number]> = { lilly: [192, 320], stormy: [192, 192], cubby: [192, 192] };
    for (const key of drawn.sprites) {
      expect(pngSize(`public/assets/sprites/${key}.png`), key).toEqual(grid[key] ?? [192, 384]);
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

  it('carries no text or EXIF chunks in the PNGs', () => {
    const files = [...drawn.sprites.map((k) => `public/assets/sprites/${k}.png`), ...drawn.portraits.map((k) => `public/assets/portraits/${k}.png`)];
    for (const f of files) {
      const s = readFileSync(f).toString('latin1');
      for (const chunk of ['tEXt', 'iTXt', 'zTXt', 'eXIf']) expect(s.includes(chunk), `${f} ${chunk}`).toBe(false);
    }
  });
});
