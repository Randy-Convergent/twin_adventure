import { describe, expect, it } from 'vitest';
import { castLayout, castMembers } from '../../src/services/cast';
import { family } from '../../src/services/family';

describe('title screen cast', () => {
  it('shows every character with their name', () => {
    const names = castMembers().map((m) => m.name);
    const everyone = [...family.twins.map((t) => t.name), family.parent.name, family.parent2.name,
      family.friend1.name, family.friend2.name, family.friend3.name, family.dog, family.cat, family.cat2];
    expect([...names].sort()).toEqual([...everyone].sort());
    expect(new Set(names).size).toBe(names.length);
  });

  it('puts the twins side by side in the middle, with Mom and Dad on either side', () => {
    const names = castMembers().map((m) => m.name);
    const at = (n: string) => names.indexOf(n);
    const twinA = at(family.twins[0]!.name);
    const twinB = at(family.twins[1]!.name);
    const mid = (names.length - 1) / 2;
    expect(Math.abs(twinA - twinB)).toBe(1);
    expect((twinA + twinB) / 2).toBeCloseTo(mid);
    const twins = [twinA, twinB].sort((x, y) => x - y);
    const parents = [at(family.parent.name), at(family.parent2.name)].sort((x, y) => x - y);
    expect(parents).toEqual([twins[0]! - 1, twins[1]! + 1]);
  });

  it('spaces the line-up evenly across the screen, centered, with room for each name', () => {
    const xs = castLayout(castMembers().length, 640);
    expect(xs[0]).toBeGreaterThanOrEqual(24);
    expect(xs[xs.length - 1]).toBeLessThanOrEqual(640 - 24);
    expect((xs[0]! + xs[xs.length - 1]!) / 2).toBeCloseTo(320);
    for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!).toBeGreaterThanOrEqual(56);
    expect(castLayout(0, 640)).toEqual([]);
  });
});
