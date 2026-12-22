import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { WALK_SPEED } from '../../src/config';
import { CREEK_REACH, STRIDE, StepCounter, creekLevel, surfaceOf } from '../../src/services/footsteps';

/** Walks right at `speed` px/s for a second at 60 frames a second and counts the footfalls. */
function walk(c: StepCounter, speed: number, walking = true, from = 0): number {
  let steps = 0;
  for (let f = 0; f <= 60; f++) if (c.update(from + (f * speed) / 60, 100, walking)) steps++;
  return steps;
}

describe('surfaces', () => {
  it('knows grass, hard ground and dirt', () => {
    expect(surfaceOf('grass_flowers')).toBe('grass');
    expect(surfaceOf('sidewalk')).toBe('hard');
    expect(surfaceOf('court_3_2')).toBe('hard');
    expect(surfaceOf('bark')).toBe('dirt');
    expect(surfaceOf('creek_bank')).toBe('dirt');
    expect(surfaceOf('')).toBe('grass'); // off the map
  });

  it('only leaves real grass to the grass sound: every other ground tile on the map is hard or dirt', () => {
    const map = JSON.parse(readFileSync('public/assets/maps/neighborhood.tmj', 'utf8'));
    const names: string[] = JSON.parse(readFileSync('tools/art/tile_names.json', 'utf8'));
    const ground: number[] = map.layers.find((l: { name: string }) => l.name === 'ground').data;
    const used = new Set(ground.filter(Boolean).map((g) => names[g - map.tilesets[0].firstgid]!));
    const grassy = [...used].filter((n) => surfaceOf(n) === 'grass').sort();
    // gates stand on grass, and nobody can walk on the water
    expect(grassy.filter((n) => !['grass', 'grass_flowers', 'field', 'park', 'gate', 'gate_v', 'farm_gate', 'water'].includes(n))).toEqual([]);
  });
});

describe('StepCounter', () => {
  it('lands a foot four times a second at walking speed, like the animation', () => {
    expect(WALK_SPEED / STRIDE).toBe(4);
    const n = walk(new StepCounter(), WALK_SPEED);
    expect(n).toBeGreaterThanOrEqual(3);
    expect(n).toBeLessThanOrEqual(5);
  });

  it('is silent when standing, pushing against a wall, jumping or riding', () => {
    expect(walk(new StepCounter(), 0)).toBe(0);
    expect(walk(new StepCounter(), WALK_SPEED, false)).toBe(0);
  });

  it('does not count a teleport as a step', () => {
    const c = new StepCounter();
    c.update(0, 0, true);
    expect(c.update(5000, 3000, true)).toBe(false);
    expect(c.update(5001, 3000, true)).toBe(false);
  });
});

describe('creekLevel', () => {
  const river = (x: number) => x === 20; // water all the way down column 20

  it('is silent far away, full beside the water, and rises on the way there', () => {
    expect(creekLevel(20 - CREEK_REACH - 1, 5.5, river)).toBe(0);
    expect(creekLevel(5, 5, () => false)).toBe(0);
    expect(creekLevel(19.5, 5.5, river)).toBe(1);
    const levels = [14, 15, 16, 17, 18, 19].map((x) => creekLevel(x, 5.5, river));
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    expect(new Set(levels).size).toBe(levels.length);
  });
});
