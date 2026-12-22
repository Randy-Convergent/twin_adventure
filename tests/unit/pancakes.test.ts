import { describe, expect, it } from 'vitest';
import {
  BALANCE, FALL_MS, GOAL_MAX, GOAL_START, GOAL_STEP, LAND, PERFECT, PERIOD_MIN, PancakeGame, SLIDE, SPARES, WARN,
  leanOf, loadTallest, pancakes, periodFor, roundMessage, saveTallest, slideAt, type Pancake, type PancakeEvent,
} from '../../src/services/pancakes';

const at = (...xs: number[]): Pancake[] => xs.map((x) => ({ x, kind: 'plain' }));

/** Drop the next pancake this far off the top of the tower (its sway counted in) and let it land. */
function drop(g: PancakeGame, off: number): PancakeEvent[] {
  g.drop();
  g.step(FALL_MS - 1);
  g.next.x = (g.tower[g.tower.length - 1]?.x ?? 0) + g.swayAt(g.tower.length) + off;
  return g.step(1);
}

describe('the slide', () => {
  it('goes from one edge to the other and back', () => {
    expect(slideAt(0, 1000, -1)).toBe(-SLIDE);
    expect(slideAt(250, 1000, -1)).toBe(0);
    expect(slideAt(500, 1000, -1)).toBe(SLIDE);
    expect(slideAt(1000, 1000, -1)).toBe(-SLIDE);
    expect(slideAt(0, 1000, 1)).toBe(SLIDE);
  });

  it('gets a little quicker as the tower grows, but never too quick', () => {
    expect(periodFor(1)).toBeLessThan(periodFor(0));
    expect(periodFor(100)).toBe(PERIOD_MIN);
  });
});

describe('the balance', () => {
  it('a straight tower does not lean, wherever it stands on the plate', () => {
    expect(leanOf([])).toBe(0);
    expect(leanOf(at(20))).toBe(0);
    expect(leanOf(at(20, 20, 20))).toBe(0);
  });

  it('leans to the side its top is on, and tips when that is no longer over the bottom', () => {
    expect(leanOf(at(0, BALANCE / 2))).toBeCloseTo(0.5);
    expect(leanOf(at(0, -BALANCE / 2))).toBeCloseTo(-0.5);
    // every step is small, but together the top is too far out
    expect(leanOf(at(0, 20, 40, 60))).toBeCloseTo(1);
  });

  it('a pancake on the other side straightens it', () => {
    const before = leanOf(at(0, 15, 30, 40));
    expect(leanOf(at(0, 15, 30, 40, 15))).toBeLessThan(before);
  });
});

describe('a round', () => {
  it('a perfect drop lands exactly on the one below; another good one lands where it fell', () => {
    const g = new PancakeGame([0], 1);
    expect(drop(g, PERFECT - 1)).toEqual([{ kind: 'land', perfect: true }]);
    expect(g.tower[0]!.x).toBe(0);
    expect(drop(g, 20)).toEqual([{ kind: 'land', perfect: false }]);
    expect(g.tower[1]!.x).toBeCloseTo(20);
    expect(g.perfects).toBe(1);
  });

  it('a miss flops and leaves the tower alone, until the batter runs out', () => {
    const g = new PancakeGame([0], 1);
    drop(g, 0);
    for (let i = 1; i < SPARES; i++) expect(drop(g, LAND + 5)).toMatchObject([{ kind: 'flop', dir: 1 }]);
    expect(g.phase).toBe('sliding');
    expect(drop(g, -LAND - 5)).toMatchObject([{ kind: 'flop', dir: -1 }, { kind: 'empty' }]);
    expect(g.tower).toHaveLength(1);
    expect(g).toMatchObject({ phase: 'ending', result: 'empty', spares: 0 });
  });

  it('tips over when it leans too far, after warning which way to put the next one', () => {
    const g = new PancakeGame([0], 1);
    drop(g, 0);
    expect(g.advice).toBeUndefined();
    drop(g, WARN * BALANCE + 2);
    expect(g.advice).toBe('left');
    drop(g, 30);
    expect(g.phase === 'ending' ? g.result : drop(g, 30)[0]!.kind).toBe('topple');
    expect(g.result).toBe('topple');
    expect(g.drop()).toEqual([]); // nothing to drop any more
  });

  it('ends at the goal, and the next tower is taller, up to a limit', () => {
    const g = new PancakeGame([0], 1);
    for (let i = 1; i < GOAL_START; i++) drop(g, 0);
    expect(drop(g, 0)).toEqual([{ kind: 'land', perfect: true }, { kind: 'goal' }]);
    g.finish();
    expect(g.phase).toBe('over');
    g.again(2);
    expect(g).toMatchObject({ phase: 'sliding', goal: GOAL_START + GOAL_STEP, tower: [], spares: SPARES, perfects: 0 });
    for (let round = 0; round < 10; round++) {
      while (g.phase !== 'ending') drop(g, 0);
      g.finish();
      g.again(round);
    }
    expect(g.goal).toBe(GOAL_MAX);
  });

  it('asks for the same height again after a tower that tipped', () => {
    const g = new PancakeGame([0], 1);
    while (g.phase !== 'ending') drop(g, 30);
    g.finish();
    g.again(2);
    expect(g.goal).toBe(GOAL_START);
  });

  it('two players share one tower and take turns, also after a flop', () => {
    const g = new PancakeGame([1, 0], 1);
    expect(g.player).toBe(1);
    drop(g, 0);
    expect(g.player).toBe(0);
    drop(g, 100);
    expect(g.player).toBe(1);
    expect(g.tower).toHaveLength(1);
  });

  it('plays the same on a slow device: one big step is many small ones', () => {
    const play = (dt: number) => {
      const g = new PancakeGame([0], 7);
      for (const wait of [900, 2700, 900]) {
        for (let t = 0; t < wait; t += dt) g.step(dt);
        g.drop();
        for (let t = 0; t < FALL_MS + 40; t += dt) g.step(dt);
      }
      return g.tower.map((p) => Math.round(p.x));
    };
    expect(play(10)).toEqual(play(90));
    expect(play(10).length).toBeGreaterThan(0);
  });

  it('sways more the taller it is and the more it leans, and the bottom stands still', () => {
    const sway = (tower: Pancake[]) => {
      const g = new PancakeGame([0], 1);
      g.tower = tower;
      g.step(550); // a quarter of the way through a sway: as far out as it goes
      return g.swayAt(tower.length);
    };
    expect(sway(at(0, 0, 0, 0))).toBeGreaterThan(sway(at(0, 0)));
    expect(sway(at(0, 20, 20, 20))).toBeGreaterThan(sway(at(0, 0, 0, 0)));
    expect(new PancakeGame([0], 1).swayAt(0)).toBe(0);
  });
});

describe('words and the record', () => {
  it('says how it went, for one or two players', () => {
    const g = new PancakeGame([0, 1], 1);
    while (g.phase !== 'ending') drop(g, 0);
    expect(roundMessage(g, ['Amelia', 'Madison'])).toBe('8 pancakes high! Yum! Great stacking, Amelia and Madison!');
    expect(pancakes(1)).toBe('1 pancake');
  });

  it('keeps the tallest tower on the device, and copes with a broken or missing one', () => {
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    expect(loadTallest(store)).toBe(0);
    saveTallest(store, 9);
    expect(loadTallest(store)).toBe(9);
    data.set('twin-adventure.pancakes', 'lots');
    expect(loadTallest(store)).toBe(0);
    expect(loadTallest(null)).toBe(0);
  });
});
