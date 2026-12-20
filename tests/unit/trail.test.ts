import { describe, expect, it } from 'vitest';
import { Trail } from '../../src/objects/trail';

describe('Trail', () => {
  it('lets followers stand on older points of the path', () => {
    const t = new Trail(10);
    t.reset({ x: 0, y: 0 });
    for (let x = 4; x <= 40; x += 4) t.push({ x, y: 0 });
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

  it('reset lays followers out behind the head', () => {
    const t = new Trail(20);
    t.reset({ x: 100, y: 100 }, { x: 100, y: 60 });
    expect(t.at(0)).toEqual({ x: 100, y: 100 });
    expect(t.at(19).y).toBeCloseTo(60);
  });
});
