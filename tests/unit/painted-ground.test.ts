import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chunksNear, paintedGround } from '../../src/services/painted-ground';

const prop = (value: unknown) => [{ name: 'groundChunks', type: 'string', value }];

describe('painted ground', () => {
  it('reads the chunk list from the map properties', () => {
    const info = paintedGround(prop(JSON.stringify({ scale: 2, size: 1600, chunks: [{ file: 'm.ground_0_0.jpg', x: 0, y: 0 }] })));
    expect(info).toEqual({ scale: 2, size: 1600, chunks: [{ file: 'm.ground_0_0.jpg', x: 0, y: 0 }] });
  });

  it('falls back to tiles when the property is missing or bad', () => {
    expect(paintedGround(undefined)).toBeNull();
    expect(paintedGround([])).toBeNull();
    expect(paintedGround(prop('not json'))).toBeNull();
    expect(paintedGround(prop(JSON.stringify({ scale: 2, size: 1600, chunks: [] })))).toBeNull();
    // only plain file names next to the map, never a path or URL
    expect(paintedGround(prop(JSON.stringify({ scale: 2, size: 1600, chunks: [{ file: '../x.jpg', x: 0, y: 0 }] })))).toBeNull();
    expect(paintedGround(prop(JSON.stringify({ scale: 2, size: 1600, chunks: [{ file: 'https://a.b/x.jpg', x: 0, y: 0 }] })))).toBeNull();
  });

  it('picks only the chunks near the camera', () => {
    // a 4 x 3 grid of 100-px chunks
    const chunks: { file: string; x: number; y: number }[] = [];
    for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) chunks.push({ file: `c${x}${y}.jpg`, x: x * 100, y: y * 100 });
    const info = { scale: 2, size: 100, chunks };
    const names = (ids: number[]) => ids.map((i) => chunks[i]!.file).sort();
    expect(names(chunksNear(info, { x: 110, y: 110, width: 50, height: 50 }, 0))).toEqual(['c11.jpg']);
    // grown by 20 px the view spans 90..180, so it reaches into the chunks above and to the left
    expect(names(chunksNear(info, { x: 110, y: 110, width: 50, height: 50 }, 20))).toEqual(['c00.jpg', 'c01.jpg', 'c10.jpg', 'c11.jpg']);
    expect(chunksNear(info, { x: 1000, y: 1000, width: 10, height: 10 }, 0)).toEqual([]);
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
