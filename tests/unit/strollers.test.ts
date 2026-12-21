import { describe, expect, it } from 'vitest';
import {
  DOG_WALKER, GIVE_WAY_MS, JOGGER, MAIL_CARRIER, claimed, occupies, chooseNext, greetStroller, position, sidewalks, spawnStroller,
  startTiles, stepStroller, type PathMap, type StrollerState,
} from '../../src/services/strollers';

/** A small repeatable random source (so the tests always see the same walk). */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** A map drawn in text: '#' is sidewalk, anything else is not. */
function drawn(rows: string[]): PathMap {
  return { width: rows[0]!.length, height: rows.length, onPath: (x, y) => rows[y]![x] === '#' };
}

// a loop of sidewalk round a block, a spur off it, and a short separate stretch
const TOWN = drawn([
  '..........................',
  '.##############...........',
  '.#............#...........',
  '.#............#####.......',
  '.#............#...........',
  '.##############...........',
  '..........................',
  '..........#############...',
]);
const nobody = () => false;

describe('walking neighbors', () => {
  it('only ever stand on the sidewalk, however long they walk', () => {
    for (const kind of [JOGGER, DOG_WALKER, MAIL_CARRIER]) {
      const rand = seeded(11);
      let s = spawnStroller({ x: 1, y: 1 }, rand);
      for (let i = 0; i < 20_000; i++) {
        s = stepStroller(s, TOWN, kind, 16, rand, nobody);
        for (const t of [s.from, s.to]) expect(TOWN.onPath(t.x, t.y), `${t.x},${t.y}`).toBe(true);
        expect(Math.abs(s.to.x - s.from.x) + Math.abs(s.to.y - s.from.y)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('get around: a jogger covers most of the loop in a couple of minutes', () => {
    const rand = seeded(5);
    let s = spawnStroller({ x: 1, y: 1 }, rand, 'right');
    const visited = new Set<string>();
    for (let i = 0; i < 120_000 / 16; i++) {
      s = stepStroller(s, TOWN, JOGGER, 16, rand, nobody);
      visited.add(`${s.to.x},${s.to.y}`);
    }
    expect(visited.size).toBeGreaterThan(30);
  });

  it('walk at their own speed and face the way they go', () => {
    const line = drawn(['##########']);
    const s0 = spawnStroller({ x: 0, y: 0 }, () => 0.99, 'right');
    const s = stepStroller(s0, line, JOGGER, 1000, () => 0.99, nobody);
    expect(s.facing).toBe('right');
    expect(position(s).x).toBeCloseTo(JOGGER.speed, 5);
    const slow = stepStroller(s0, line, DOG_WALKER, 1000, () => 0.99, nobody);
    expect(position(slow).x).toBeLessThan(position(s).x);
  });

  it('turn around at the end of the sidewalk', () => {
    const line = drawn(['####']);
    let s = spawnStroller({ x: 0, y: 0 }, () => 0.99, 'right');
    const xs: number[] = [];
    for (let i = 0; i < 200; i++) {
      s = stepStroller(s, line, JOGGER, 50, () => 0.99, nobody);
      xs.push(position(s).x);
    }
    expect(Math.max(...xs)).toBeGreaterThan(2.9);
    expect(xs[xs.length - 1]!).toBeLessThan(3);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
  });

  it('mostly keep straight at a corner of a branching sidewalk, but can turn', () => {
    const cross = drawn(['.#.', '###', '.#.']);
    const at = { x: 1, y: 1 };
    expect(chooseNext(cross, at, 'right', JOGGER, () => 0.1, nobody)).toBe('right');
    expect(['up', 'down']).toContain(chooseNext(cross, at, 'right', JOGGER, () => 0.95, nobody));
    // a bend with no way on: turn; a dead end: back
    expect(chooseNext(drawn(['##', '.#']), { x: 1, y: 0 }, 'right', JOGGER, () => 0.1, nobody)).toBe('down');
    expect(chooseNext(drawn(['##']), { x: 1, y: 0 }, 'right', JOGGER, () => 0.1, nobody)).toBe('left');
  });

  it('wait for a twin standing in the way, then turn back', () => {
    const line = drawn(['#####']);
    const twinAt = (x: number, y: number) => x === 2 && y === 0;
    let s: StrollerState = spawnStroller({ x: 0, y: 0 }, () => 0.99, 'right');
    for (let i = 0; i < 20; i++) s = stepStroller(s, line, DOG_WALKER, 50, () => 0.99, twinAt);
    // walked up to the twin and stopped short of their tile
    expect(claimed(s)).toEqual({ x: 1, y: 0 });
    for (let i = 0; i < GIVE_WAY_MS / 50 + 40; i++) {
      s = stepStroller(s, line, DOG_WALKER, 50, () => 0.99, twinAt);
      expect(claimed(s)).not.toEqual({ x: 2, y: 0 });
    }
    expect(s.facing).toBe('left');
  });

  it('never share a tile with each other', () => {
    const rand = seeded(9);
    const kinds = [JOGGER, DOG_WALKER, MAIL_CARRIER];
    let all = [spawnStroller({ x: 1, y: 1 }, rand, 'right'), spawnStroller({ x: 5, y: 1 }, rand, 'left'), spawnStroller({ x: 1, y: 3 }, rand, 'up')];
    for (let i = 0; i < 10_000; i++) {
      all = all.map((s, k) => {
        const others = all.filter((_, j) => j !== k).flatMap(occupies);
        return stepStroller(s, TOWN, kinds[k]!, 16, rand, (x, y) => others.some((o) => o.x === x && o.y === y));
      });
      const tiles = all.map((s) => `${claimed(s).x},${claimed(s).y}`);
      expect(new Set(tiles).size).toBe(3);
    }
  });

  it('stop, turn to face the twin who talks to them, and stay put a while', () => {
    const line = drawn(['#####']);
    let s = spawnStroller({ x: 0, y: 0 }, () => 0.99, 'right');
    s = stepStroller(s, line, JOGGER, 300, () => 0.99, nobody); // mid-stride, heading right
    s = greetStroller(s, -1, 0, 5000);
    expect(s.facing).toBe('left');
    expect(s.from).toEqual(s.to);
    const where = position(s);
    for (let i = 0; i < 4900 / 50; i++) s = stepStroller(s, line, JOGGER, 50, () => 0.99, nobody);
    expect(position(s)).toEqual(where);
    for (let i = 0; i < 40; i++) s = stepStroller(s, line, JOGGER, 50, () => 0.99, nobody);
    expect(position(s)).not.toEqual(where);
  });

  it('start on different stretches of sidewalk, nearest home first, and not on the doorstep', () => {
    const parts = sidewalks(TOWN, { x: 20, y: 6 });
    expect(parts.map((p) => p.tiles.length)).toEqual([13, 38]);
    const starts = startTiles(TOWN, { x: 20, y: 6 }, 3, 12);
    expect(starts).toHaveLength(2); // only two stretches long enough
    expect(starts[0]!.y).toBe(7);
    expect(starts[1]!.y).toBeLessThan(7);
    for (const t of starts) expect(TOWN.onPath(t.x, t.y)).toBe(true);
    expect(starts[0]).not.toEqual(parts[0]!.nearest);
    // by default a stretch needs room for a proper walk: the short one is skipped
    expect(startTiles(TOWN, { x: 20, y: 6 }, 3, 20)).toHaveLength(1);
  });
});
