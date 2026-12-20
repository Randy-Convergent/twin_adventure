import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The generated map must keep every story spot on a walkable tile that the twins can reach
// from the front door (the map builder places them; this catches a bad hand edit in Tiled).
const map = JSON.parse(readFileSync('public/assets/maps/neighborhood.tmj', 'utf8'));
const W: number = map.width;
const H: number = map.height;
const layer = (name: string): number[] => map.layers.find((l: { name: string }) => l.name === name).data;
const collides = new Set<number>(
  map.tilesets[0].tiles
    .filter((t: { properties?: { name: string; value: boolean }[] }) => t.properties?.some((p) => p.name === 'collides' && p.value))
    .map((t: { id: number }) => t.id + map.tilesets[0].firstgid),
);
const blocked = (x: number, y: number) =>
  collides.has(layer('ground')[y * W + x]!) || collides.has(layer('solid')[y * W + x]!);
const markers: Record<string, [number, number]> = Object.fromEntries(
  map.layers
    .find((l: { name: string }) => l.name === 'markers')
    .objects.map((o: { name: string; x: number; y: number }) => [o.name, [Math.floor(o.x / map.tilewidth), Math.floor(o.y / map.tileheight)]]),
);

describe('neighborhood map', () => {
  it('has every story marker', () => {
    for (const m of ['spawn', 'home_door', 'parent', 'parent2', 'clue_tag', 'friend1', 'clue_prints', 'friend2',
      'clue_ball', 'friend3', 'stormy', 'lilly_spot']) expect(markers[m], m).toBeDefined();
  });

  it('can reach every story spot on foot from the front door', () => {
    const [sx, sy] = markers.home_door!;
    const seen = new Set([sy * W + sx]);
    const queue = [[sx, sy]];
    while (queue.length) {
      const [x, y] = queue.shift()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x! + dx!, ny = y! + dy!;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen.has(ny * W + nx) || blocked(nx, ny)) continue;
        seen.add(ny * W + nx);
        queue.push([nx, ny]);
      }
    }
    for (const [name, [x, y]] of Object.entries(markers)) {
      expect(seen.has(y * W + x), `${name} at ${x},${y}`).toBe(true);
    }
  });
});
