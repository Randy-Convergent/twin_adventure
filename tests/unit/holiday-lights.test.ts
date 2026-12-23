import { describe, expect, it } from 'vitest';
import { doorOf, isHouse, pick, roofBulbs, treeBulbs } from '../../src/services/holiday-lights';
import type { Picture } from '../../src/services/snow';

/** A little house: shingles, a white board under them, a wall with a white-framed window, and a brown door. */
function house(name = 'nb1') {
  const [width, height] = [200, 160];
  const d = new Uint8ClampedArray(width * height * 4);
  const p: Picture = { name, width, height, at: (x, y) => (y * width + x) * 4 };
  const box = (x0: number, y0: number, x1: number, y1: number, c: number[]) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) d.set([...c, 255], p.at(x, y));
  };
  box(0, 0, 200, 50, [90, 96, 108]);
  box(0, 50, 200, 58, [232, 230, 220]);
  box(0, 58, 200, 160, [190, 178, 150]);
  box(20, 70, 60, 100, [232, 230, 220]);
  box(24, 74, 56, 96, [70, 90, 110]);
  box(120, 90, 150, 160, [110, 84, 62]);
  return { d, p };
}

describe('Christmas lights', () => {
  it('hang along the board under the roof, evenly, and nowhere else', () => {
    const { d, p } = house();
    const bulbs = roofBulbs(d, p);
    expect(bulbs.length).toBeGreaterThan(10);
    expect(new Set(bulbs.map((b) => b.y))).toEqual(new Set([52]));
    bulbs.slice(1).forEach((b, i) => expect(b.x - bulbs[i]!.x).toBeGreaterThanOrEqual(15));
  });

  it('the wreath goes on the front door, and only where a front is drawn', () => {
    const { d, p } = house();
    const door = doorOf(d, p)!;
    expect(door.x).toBeGreaterThan(130);
    expect(door.x).toBeLessThan(140);
    expect(doorOf(d, { ...p, name: 'up1' })).toBeUndefined();
  });

  it('know the houses from other pictures', () => {
    expect(['home', 'nb5', 'up1', 'sr2', 'sl3', 'ellie'].every(isHouse)).toBe(true);
    expect(['church', 'barn', 'durango', 'bush'].some(isHouse)).toBe(false);
  });

  it('in a tree only sit on its leaves', () => {
    const leafy = (x: number, y: number) => Math.hypot(x - 32, y - 30) < 26;
    const bulbs = treeBulbs(64, 128, leafy);
    expect(bulbs.length).toBeGreaterThan(5);
    expect(bulbs.every((b) => leafy(b.x, b.y))).toBe(true);
  });

  it('choose the same yards every time', () => {
    expect(pick(12, 40)).toBe(pick(12, 40));
    expect(pick(12, 40)).not.toBe(pick(40, 12));
  });
});
