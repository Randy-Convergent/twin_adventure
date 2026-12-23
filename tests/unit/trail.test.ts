import { describe, expect, it } from 'vitest';
import { Trail } from '../../src/objects/trail';

describe('Trail', () => {
  it('lets followers stand on older points of the path', () => {
    const t = new Trail(10);
    t.reset({ x: 0, y: 0 });
    for (let x = 4; x <= 40; x += 4) t.push({ x, y: 0 }, 4);
    expect(t.at(0)).toEqual({ x: 40, y: 0 });
    expect(t.at(3)).toEqual({ x: 28, y: 0 });
    expect(t.length).toBe(10);
  });

  it('ignores tiny moves so standing still does not pull followers in', () => {
    const t = new Trail(10);
    t.reset({ x: 0, y: 0 });
    expect(t.push({ x: 1, y: 0 })).toBe(false);
    expect(t.push({ x: 3, y: 0 })).toBe(true);
  });

  it('keeps followers the same distance behind on a slow device as on a fast one', () => {
    for (const perFrame of [2, 4, 8, 16, 37]) { // px the leader moves in a frame: 120, 60, 30, 15 and 6 frames a second
      const t = new Trail(200);
      t.reset({ x: 0, y: 0 });
      let x = 0;
      while (x < 600) t.push({ x: (x += perFrame), y: 0 }, 4);
      expect(x - t.at(14).x, `${perFrame} px a frame`).toBeGreaterThanOrEqual(56 - 1e-6);
      expect(x - t.at(14).x, `${perFrame} px a frame`).toBeLessThan(60);
    }
  });

  it('copes with a leap far longer than the trail', () => {
    const t = new Trail(10);
    t.reset({ x: 0, y: 0 });
    t.push({ x: 0, y: 10_000 }, 4);
    expect(t.length).toBe(10);
    expect(t.at(0).y).toBeCloseTo(10_000);
    expect(t.at(9).y).toBeCloseTo(10_000 - 36);
  });

  it('reset lays followers out behind the head', () => {
    const t = new Trail(20);
    t.reset({ x: 100, y: 100 }, { x: 100, y: 60 });
    expect(t.at(0)).toEqual({ x: 100, y: 100 });
    expect(t.at(19).y).toBeCloseTo(60);
  });
});
