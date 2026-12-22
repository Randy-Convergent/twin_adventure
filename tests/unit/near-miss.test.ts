import { describe, expect, it } from 'vitest';
import { WALK_SPEED } from '../../src/config';
import { BIKE_SPEED } from '../../src/services/bikes';
import { DASH_SPEED, Dash, SEEN_REACH, alongPath, wentPast } from '../../src/services/near-miss';

describe('a pet dashing off', () => {
  it('runs through every point at a steady speed, around corners', () => {
    const d = new Dash([{ x: 100, y: 0 }, { x: 100, y: 100 }], 100);
    let p = d.update({ x: 0, y: 0 }, 500);
    expect(p).toMatchObject({ x: 50, y: 0, dx: 50, dy: 0 });
    p = d.update(p, 1000);
    expect(p.x).toBeCloseTo(100);
    expect(p.y).toBeCloseTo(50);
    expect(d.done).toBe(false);
    p = d.update(p, 5000);
    expect(p).toMatchObject({ x: 100, y: 100 });
    expect(d.done).toBe(true);
    expect(d.update(p, 100)).toMatchObject({ dx: 0, dy: 0 });
  });

  it('is done at once with nowhere to go', () => {
    expect(new Dash([]).done).toBe(true);
  });

  it('is faster than the twins, even on their bikes, so it always gets away', () => {
    expect(DASH_SPEED).toBeGreaterThan(Math.max(WALK_SPEED, BIKE_SPEED) * 1.3);
  });
});

describe('where a near miss happens', () => {
  it('is on screen when it starts (the view is 1280 x 720 around the twins)', () => {
    expect(SEEN_REACH).toBeLessThan(330);
  });

  it('finds the tile part of the way along a walk', () => {
    expect(alongPath(['a', 'b', 'c', 'd', 'e'], 0.5)).toBe('c');
    expect(alongPath(['a', 'b'], 1)).toBe('b');
    expect(alongPath([], 0.5)).toBeUndefined();
  });

  it('is over once the twins are at the hiding place, but not while they are still on the way', () => {
    const seen = { x: 0, y: 0 };
    const hide = { x: 2000, y: 0 };
    expect(wentPast({ x: 200, y: 0 }, seen, hide)).toBe(false);
    expect(wentPast({ x: 1100, y: 0 }, seen, hide)).toBe(false); // nearer the hiding place, but still far from it
    expect(wentPast({ x: 1900, y: 0 }, seen, hide)).toBe(true);
  });
});
