import { describe, expect, it } from 'vitest';
import { Jump } from '../../src/services/jump';

describe('Jump', () => {
  it('rises to its peak halfway through and lands at the end', () => {
    const j = new Jump(400, 30);
    expect(j.update(16)).toBe(0); // on the ground until started
    expect(j.start()).toBe(true);
    expect(j.update(100)).toBeCloseTo(22.5);
    expect(j.update(100)).toBeCloseTo(30);
    expect(j.update(100)).toBeCloseTo(22.5);
    expect(j.airborne).toBe(true);
    expect(j.update(100)).toBe(0);
    expect(j.airborne).toBe(false);
  });

  it('cannot jump again in mid-air', () => {
    const j = new Jump(400, 30);
    j.start();
    j.update(50);
    expect(j.start()).toBe(false);
    j.update(400);
    expect(j.start()).toBe(true);
  });

  it('lands at once when asked', () => {
    const j = new Jump();
    j.start();
    j.update(100);
    j.land();
    expect(j.airborne).toBe(false);
    expect(j.update(16)).toBe(0);
  });
});
