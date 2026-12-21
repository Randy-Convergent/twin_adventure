import { describe, expect, it } from 'vitest';
import { BIKE_REACH, BIKE_SPEED, Bikes, bikeView, parkingTiles, speedFor } from '../../src/services/bikes';
import { WALK_SPEED } from '../../src/config';

const parked = [{ x: 100, y: 100 }, { x: 100, y: 164 }];

describe('Bikes, one player', () => {
  it('the leader hops on and the twin behind takes the other bike: each rides their own', () => {
    const b = new Bikes();
    const changes = b.press(1, 1, [{ x: 40, y: 150 }, { x: 100, y: 110 }], parked);
    expect(changes).toEqual([{ twin: 1, bike: 1, on: true }, { twin: 0, bike: 0, on: true }]);
    expect(b.riding(0) && b.riding(1)).toBe(true);
  });

  it('Action while riding gets both twins off', () => {
    const b = new Bikes();
    b.press(1, 1, [{ x: 0, y: 0 }, { x: 100, y: 110 }], parked);
    const changes = b.press(1, 1, [{ x: 500, y: 500 }, { x: 560, y: 500 }], parked);
    expect(changes).toEqual([{ twin: 1, bike: 1, on: false }, { twin: 0, bike: 0, on: false }]);
    expect(b.riders).toEqual([undefined, undefined]);
  });

  it('nothing happens with no bike in reach', () => {
    const b = new Bikes();
    expect(b.press(0, 1, [{ x: 100 + BIKE_REACH + 1, y: 100 }, { x: 0, y: 0 }], [parked[0]!])).toEqual([]);
    expect(b.riding(0)).toBe(false);
  });
});

describe('Bikes, two players', () => {
  it('each twin hops on and off by themselves', () => {
    const b = new Bikes();
    expect(b.press(0, 2, [{ x: 100, y: 100 }, { x: 300, y: 300 }], parked)).toEqual([{ twin: 0, bike: 0, on: true }]);
    expect(b.riding(1)).toBe(false);
    // the second twin can't take the bike the first is on; the other one is in reach
    expect(b.press(1, 2, [{ x: 100, y: 100 }, { x: 100, y: 150 }], parked)).toEqual([{ twin: 1, bike: 1, on: true }]);
    expect(b.press(0, 2, [{ x: 0, y: 0 }, { x: 0, y: 0 }], parked)).toEqual([{ twin: 0, bike: 0, on: false }]);
    expect(b.riding(1)).toBe(true);
  });

  it("a twin takes their own bike when it is in reach, else the other one", () => {
    const own = new Bikes();
    expect(own.press(1, 2, [{ x: 0, y: 0 }, { x: 100, y: 110 }], parked)).toEqual([{ twin: 1, bike: 1, on: true }]);
    const other = new Bikes();
    expect(other.press(1, 2, [{ x: 0, y: 0 }, { x: 100, y: 90 }], parked)).toEqual([{ twin: 1, bike: 0, on: true }]);
  });

  it('a bike someone rides is never offered to the other twin', () => {
    const b = new Bikes();
    b.press(0, 2, [{ x: 100, y: 100 }, { x: 999, y: 999 }], [parked[0]!]);
    expect(b.parkedNear({ x: 100, y: 100 }, [parked[0]!])).toBeUndefined();
    expect(b.press(1, 2, [{ x: 100, y: 100 }, { x: 100, y: 100 }], [parked[0]!])).toEqual([]);
  });
});

describe('speed and pictures', () => {
  it('riding is faster than walking', () => {
    expect(speedFor(true, WALK_SPEED)).toBe(BIKE_SPEED);
    expect(speedFor(false, WALK_SPEED)).toBe(WALK_SPEED);
    expect(BIKE_SPEED).toBeGreaterThan(WALK_SPEED * 1.5);
  });

  it('a bike heading left is the side picture flipped', () => {
    expect(bikeView('left')).toEqual({ view: 'side', flip: true });
    expect(bikeView('right')).toEqual({ view: 'side', flip: false });
    expect(bikeView('down').view).toBe('front');
    expect(bikeView('up').view).toBe('back');
  });
});

describe('parkingTiles', () => {
  // a little map: D = driveway, # = blocked, . = open; the door is at (2, 1)
  const rows = [
    '#######',
    '#..DD..',
    '#..DD..',
    '#......',
  ];
  const at = (x: number, y: number) => rows[y]?.[x] ?? '#';
  const driveway = (x: number, y: number) => at(x, y) === 'D';
  const open = (x: number, y: number) => at(x, y) === '.';

  it('parks the bikes just past the end of the driveway, beside it', () => {
    expect(parkingTiles({ x: 2, y: 1 }, open, driveway)).toEqual([{ x: 5, y: 1 }, { x: 5, y: 2 }]);
  });

  it('with no driveway, parks them on open ground by the door', () => {
    const spots = parkingTiles({ x: 2, y: 1 }, open, () => false)!;
    expect(spots).toHaveLength(2);
    for (const s of spots) expect(open(s.x, s.y)).toBe(true);
    expect(Math.abs(spots[0]!.x - 2) + Math.abs(spots[0]!.y - 1)).toBeLessThanOrEqual(2);
  });

  it('gives up when nothing is open', () => {
    expect(parkingTiles({ x: 2, y: 1 }, () => false, () => false)).toBeUndefined();
  });
});
