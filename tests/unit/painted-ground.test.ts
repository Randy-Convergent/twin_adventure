import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { paintedGround } from '../../src/services/painted-ground';

const prop = (value: unknown) => [{ name: 'groundChunks', type: 'string', value }];

describe('painted ground', () => {
  it('reads the chunk list from the map properties', () => {
    const info = paintedGround(prop(JSON.stringify({ scale: 2, chunks: [{ file: 'm.ground_0_0.jpg', x: 0, y: 0 }] })));
    expect(info).toEqual({ scale: 2, chunks: [{ file: 'm.ground_0_0.jpg', x: 0, y: 0 }] });
  });

  it('falls back to tiles when the property is missing or bad', () => {
    expect(paintedGround(undefined)).toBeNull();
    expect(paintedGround([])).toBeNull();
    expect(paintedGround(prop('not json'))).toBeNull();
    expect(paintedGround(prop(JSON.stringify({ scale: 2, chunks: [] })))).toBeNull();
    // only plain file names next to the map, never a path or URL
    expect(paintedGround(prop(JSON.stringify({ scale: 2, chunks: [{ file: '../x.jpg', x: 0, y: 0 }] })))).toBeNull();
    expect(paintedGround(prop(JSON.stringify({ scale: 2, chunks: [{ file: 'https://a.b/x.jpg', x: 0, y: 0 }] })))).toBeNull();
  });

  it('the neighborhood map covers itself with painted chunks that exist', () => {
    const map = JSON.parse(readFileSync('public/assets/maps/neighborhood.tmj', 'utf8'));
    const info = paintedGround(map.properties)!;
    expect(info).not.toBeNull();
    for (const c of info.chunks) expect(existsSync(`public/assets/maps/${c.file}`), c.file).toBe(true);
    expect(info.chunks.some((c) => c.x === 0 && c.y === 0)).toBe(true);
    const ground = map.layers.find((l: { name: string }) => l.name === 'ground');
    expect(ground.visible).toBe(false); // the blocky layer only decides where you can walk
  });
});
