import { describe, expect, it } from 'vitest';
import { DOUBLE_TAP_MS, DoubleTap, nearestOpenTile, popoutFraction } from '../../src/services/teleport';

describe('map teleport double tap', () => {
  it('a single tap only picks a spot', () => {
    expect(new DoubleTap().tap(100, 100, 0)).toBe('pick');
  });

  it('a quick second tap on the same spot goes there', () => {
    const d = new DoubleTap();
    d.tap(100, 100, 0);
    expect(d.tap(104, 98, 200)).toBe('go');
  });

  it('a slow second tap just picks again', () => {
    const d = new DoubleTap();
    d.tap(100, 100, 0);
    expect(d.tap(100, 100, DOUBLE_TAP_MS + 50)).toBe('pick');
  });

  it('a quick tap somewhere else picks the new spot instead', () => {
    const d = new DoubleTap();
    d.tap(100, 100, 0);
    expect(d.tap(200, 100, 100)).toBe('pick');
    expect(d.tap(200, 102, 200)).toBe('go');
  });

  it('a third tap starts over, and reset forgets the first tap', () => {
    const d = new DoubleTap();
    d.tap(100, 100, 0);
    d.tap(100, 100, 100);
    expect(d.tap(100, 100, 200)).toBe('pick');
    d.reset();
    expect(d.tap(100, 100, 250)).toBe('pick');
  });
});

describe('popoutFraction', () => {
  const view = { x: 100, y: 50, width: 200, height: 100 };
  it('maps the popout to 0..1', () => {
    expect(popoutFraction(100, 50, view)).toEqual({ fx: 0, fy: 0 });
    expect(popoutFraction(200, 100, view)).toEqual({ fx: 0.5, fy: 0.5 });
  });
  it('is undefined outside the popout', () => {
    expect(popoutFraction(99, 60, view)).toBeUndefined();
    expect(popoutFraction(150, 151, view)).toBeUndefined();
  });
});

describe('nearestOpenTile', () => {
  // a 5 x 5 block of walls with an open tile at (7, 5)
  const blocked = (x: number, y: number) => (x >= 3 && x <= 7 && y >= 3 && y <= 7 && !(x === 7 && y === 5)) || x < 0 || y < 0;
  it('keeps an open tile as it is', () => {
    expect(nearestOpenTile(10, 10, blocked)).toEqual({ x: 10, y: 10 });
  });
  it('moves a tap inside a wall to the closest open tile', () => {
    expect(nearestOpenTile(6, 5, blocked)).toEqual({ x: 7, y: 5 });
    expect(nearestOpenTile(4, 3, blocked)).toEqual({ x: 4, y: 2 });
  });
  it('gives up beyond the search radius', () => {
    expect(nearestOpenTile(5, 5, () => true, 3)).toBeUndefined();
  });
});
