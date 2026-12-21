import { describe, expect, it } from 'vitest';
import { corners, findPath, isClear, nearestSpot, reachable, type Grid } from '../../src/services/grid';

/** A grid from rows of text: '#' blocks, anything else is open. */
function grid(rows: string[]): Grid {
  return { width: rows[0]!.length, height: rows.length, open: (x, y) => rows[y]![x] !== '#' };
}

const yard = grid([
  '..........',
  '.####.....',
  '.#..#.....',
  '.#..#.....',
  '.####.....',
  '..........',
]);

describe('walking grid', () => {
  it('knows which tiles have nothing blocking around them', () => {
    expect(isClear(yard, 7, 2)).toBe(true);
    expect(isClear(yard, 5, 2)).toBe(false); // next to the wall
    expect(isClear(yard, 0, 0)).toBe(false); // the map edge counts as blocked
  });

  it('only reaches tiles you can walk to', () => {
    const r = reachable(yard, { x: 0, y: 0 });
    expect(r.has(2 * 10 + 2)).toBe(false); // inside the walled box
    expect(r.get(0 * 10 + 9)).toBe(9);
  });

  it('moves a spot to the nearest clear, reachable tile', () => {
    const r = reachable(yard, { x: 0, y: 0 });
    expect(nearestSpot(yard, { x: 2, y: 2 }, r)).toEqual({ x: 6, y: 2 }); // out of the box, off the wall
    expect(nearestSpot(yard, { x: 5, y: 2 }, r, false)).toEqual({ x: 5, y: 2 });
  });

  it('finds the shortest walk around walls, as corners', () => {
    const p = findPath(yard, { x: 0, y: 2 }, { x: 6, y: 2 });
    expect(p[0]).toEqual({ x: 0, y: 2 });
    expect(p[p.length - 1]).toEqual({ x: 6, y: 2 });
    expect(p.every((t) => yard.open(t.x, t.y))).toBe(true);
    expect(p).toHaveLength(11); // around the box: 6 across plus 2 up and 2 back down
    const c = corners(p);
    expect(c.length).toBeLessThan(p.length);
    expect(c[0]).toEqual(p[0]);
    expect(c[c.length - 1]).toEqual(p[p.length - 1]);
  });

  it('never steps off one side of the map onto the other', () => {
    // off the right edge, x + 1 would wrap onto the next row's first tile without a bounds check
    const open = grid(['...', '...', '...']);
    const p = findPath(open, { x: 2, y: 1 }, { x: 0, y: 1 });
    expect(p).toHaveLength(3);
    expect(p.every((t) => t.x >= 0 && t.x < 3 && t.y >= 0 && t.y < 3)).toBe(true);
    for (let i = 1; i < p.length; i++) expect(Math.abs(p[i]!.x - p[i - 1]!.x) + Math.abs(p[i]!.y - p[i - 1]!.y)).toBe(1);
  });

  it('has no path into a closed box', () => {
    expect(findPath(yard, { x: 0, y: 0 }, { x: 2, y: 2 })).toEqual([]);
  });
});
