import { describe, expect, it } from 'vitest';
import {
  APPLE_REACH, BUMP_MS, END_CLEAR, HOP_HEIGHT, HOP_MS, LOG_CLEAR, LOG_HALF, RideGame, SPEED, START_CLEAR, TRAIL_LENGTH, apples, applesOn,
  hopHeight, isHorse, ridingHorses, inPasture, makeTrail, rideKey, rideWords, ridingOrder, roundMessage, seeded, type Item,
} from '../../src/services/horse-ride';

/** A game on a hand-made trail. */
function gameOn(trail: Item[], riders = [0]): RideGame {
  const g = new RideGame(riders);
  g.trail = trail;
  return g;
}

/** Trot until the horse is at x (points along the trail). */
function trotTo(g: RideGame, x: number) {
  return g.step(((x - g.x) / SPEED) * 1000);
}

/**
 * A rider who never misses: hops so the top of the hop is right over each log and hanging apple,
 * and stays on the ground for apples in the grass.
 */
function ridePerfectly(g: RideGame): void {
  const half = (SPEED * HOP_MS) / 1000 / 2;
  while (g.phase === 'riding') {
    const next = g.trail.find((it, i) => !g.done.has(i) && it.kind !== 'apple' && it.x - g.x > 0);
    if (next && next.x - g.x <= half) g.hop();
    g.step(5);
  }
}

describe('horse ride trail', () => {
  it('is the same for the same seed (both twins ride the same trail) and different for another', () => {
    expect(makeTrail(7)).toEqual(makeTrail(7));
    expect(makeTrail(7)).not.toEqual(makeTrail(8));
    const r = seeded(3);
    for (let k = 0; k < 100; k++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('keeps the start and the finish clear, items in order, and logs a full hop apart', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const t = makeTrail(seed);
      expect(t.length).toBeGreaterThan(10);
      expect(t[0]!.x).toBeGreaterThanOrEqual(START_CLEAR - 60);
      expect(t[t.length - 1]!.x).toBeLessThanOrEqual(TRAIL_LENGTH - END_CLEAR);
      for (let i = 1; i < t.length; i++) expect(t[i]!.x).toBeGreaterThanOrEqual(t[i - 1]!.x);
      const logs = t.filter((i) => i.kind === 'log').map((i) => i.x);
      expect(logs.length).toBeGreaterThan(1);
      for (let i = 1; i < logs.length; i++) expect(logs[i]! - logs[i - 1]!).toBeGreaterThan((SPEED * HOP_MS) / 1000);
      expect(applesOn(t)).toBeGreaterThan(8);
    }
  });

  it('can be ridden with every apple and every log jumped, on any trail', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const g = new RideGame([0], seed);
      ridePerfectly(g);
      expect(g.phase).toBe('finished');
      expect(g.scores[0]).toBe(applesOn(g.trail));
      expect(g.jumps[0]).toBe(g.trail.filter((i) => i.kind === 'log').length);
    }
  });
});

describe('horse hop', () => {
  it('rises in a smooth arc to HOP_HEIGHT and lands', () => {
    expect(hopHeight(0)).toBe(0);
    expect(hopHeight(HOP_MS / 2)).toBeCloseTo(HOP_HEIGHT);
    expect(hopHeight(HOP_MS)).toBe(0);
    expect(hopHeight(HOP_MS / 4)).toBeCloseTo(hopHeight((3 * HOP_MS) / 4));
  });

  it('only hops from the ground, while riding', () => {
    const g = gameOn([]);
    expect(g.hop()).toBe(true);
    expect(g.hop()).toBe(false); // already in the air
    g.step(HOP_MS + 10);
    expect(g.height).toBe(0);
    expect(g.hop()).toBe(true);
  });
});

describe('horse ride', () => {
  it('trots along on its own and finishes at the end of the trail', () => {
    const g = gameOn([]);
    g.step(1000);
    expect(g.x).toBeCloseTo(SPEED);
    const ev = g.step(60_000);
    expect(g.x).toBe(TRAIL_LENGTH);
    expect(g.phase).toBe('finished');
    expect(ev).toEqual([{ kind: 'finish' }]);
    expect(g.hop()).toBe(false);
  });

  it('jumps a log cleanly with a well-timed hop', () => {
    const g = gameOn([{ kind: 'log', x: 500 }]);
    trotTo(g, 500 - (SPEED * HOP_MS) / 1000 / 2);
    g.hop();
    const ev = trotTo(g, 600);
    expect(ev).toEqual([{ kind: 'jump', item: 0 }]);
    expect(g.jumps[0]).toBe(1);
  });

  it('bumps a log gently: stops, then steps over it and trots on', () => {
    const g = gameOn([{ kind: 'log', x: 500 }]);
    const ev = trotTo(g, 500);
    expect(ev).toEqual([{ kind: 'bump', item: 0 }]);
    expect(g.stopped).toBe(true);
    const at = g.x;
    expect(at).toBeGreaterThanOrEqual(500 - LOG_HALF);
    expect(g.hop()).toBe(false); // standing still
    g.step(BUMP_MS - 50);
    expect(g.x).toBe(at);
    g.step(1000);
    expect(g.x).toBeGreaterThan(at + 100);
    expect(g.jumps[0]).toBe(0);
    expect(g.scores[0]).toBe(0); // nothing is taken away
  });

  it('bumps a log when the hop is far too early (landed before it)', () => {
    const g = gameOn([{ kind: 'log', x: 500 }]);
    trotTo(g, 300);
    g.hop();
    expect(trotTo(g, 520)).toEqual([{ kind: 'bump', item: 0 }]);
  });

  it('munches apples in the grass only on the ground', () => {
    const g = gameOn([{ kind: 'apple', x: 400 }, { kind: 'apple', x: 800 }]);
    expect(trotTo(g, 420)).toEqual([{ kind: 'apple', item: 0 }]);
    trotTo(g, 800 - (SPEED * HOP_MS) / 1000 / 2);
    g.hop(); // over the second apple
    expect(trotTo(g, 900)).toEqual([]);
    expect(g.scores[0]).toBe(1);
  });

  it('reaches hanging apples only near the top of a hop', () => {
    const g = gameOn([{ kind: 'high-apple', x: 400 }, { kind: 'high-apple', x: 800 }]);
    expect(trotTo(g, 400 + APPLE_REACH + 5)).toEqual([]); // trotted under it
    trotTo(g, 800 - (SPEED * HOP_MS) / 1000 / 2);
    g.hop();
    expect(trotTo(g, 900)).toEqual([{ kind: 'apple', item: 1 }]);
    expect(g.scores[0]).toBe(1);
  });

  it('takes small steps, so a slow frame cannot skip a log', () => {
    const g = gameOn([{ kind: 'log', x: 200 }]);
    const ev = g.step(5000); // one big jump in time
    expect(ev[0]).toEqual({ kind: 'bump', item: 0 });
    expect(LOG_CLEAR).toBeLessThan(HOP_HEIGHT);
  });

  it('gives each twin a turn on the same trail, then ends the round', () => {
    const g = new RideGame([1, 0], 5);
    const trail = g.trail;
    expect(g.rider).toBe(1);
    ridePerfectly(g);
    g.next();
    expect(g.phase).toBe('riding');
    expect(g.rider).toBe(0);
    expect(g.x).toBe(0);
    expect(g.trail).toBe(trail);
    g.step(60_000); // never hops
    g.next();
    expect(g.phase).toBe('over');
    expect(g.scores[0]).toBe(applesOn(trail));
    expect(g.leaders).toEqual([0]);
    g.next(); // nothing after the end
    expect(g.phase).toBe('over');
  });

  it('plays again on a new trail with fresh scores', () => {
    const g = new RideGame([0], 5);
    const first = g.trail;
    g.step(60_000);
    g.next();
    g.again();
    expect(g.phase).toBe('riding');
    expect(g.trail).not.toEqual(first);
    expect(g.scores).toEqual([0]);
    expect(g.x).toBe(0);
    expect(g.done.size).toBe(0);
  });

  it('needs a rider', () => {
    expect(() => new RideGame([])).toThrow();
  });
});

describe('horse ride words', () => {
  it('is friendly about everything', () => {
    expect(rideWords({ kind: 'bump', item: 0 })).toMatch(/Whoa/);
    expect(rideWords({ kind: 'apple', item: 0 })).toMatch(/apple/);
    expect(rideWords({ kind: 'jump', item: 0 })).toMatch(/!/);
    expect(apples(1)).toBe('1 apple');
    expect(apples(3)).toBe('3 apples');
  });

  it('cheers at the end of a round, for one rider or two', () => {
    const one = new RideGame([0], 2);
    expect(roundMessage(one, ['Amelia'])).toMatch(/Nice riding, Amelia/);
    ridePerfectly(one);
    expect(roundMessage(one, ['Amelia'])).toBe('Every apple! What a ride, Amelia!');
    const two = new RideGame([0, 1], 2);
    expect(roundMessage(two, ['Amelia', 'Madison'])).toMatch(/tie/);
    two.scores = [2, 5];
    expect(roundMessage(two, ['Amelia', 'Madison'])).toBe('Madison wins this round! Great riding!');
    two.scores = [4, 0];
    const solo = new RideGame([1], 2);
    solo.scores = [3];
    expect(roundMessage(solo, ['Madison'])).toBe('Madison and the horse found 3 apples!');
  });
});

describe('horse ride controls and the pasture', () => {
  it('uses the same keys as the other games and takes turns like them', () => {
    expect(rideKey(' ')).toBe('shoot');
    expect(rideKey('Enter')).toBe('shoot');
    expect(rideKey('Escape')).toBe('quit');
    expect(ridingOrder(1, 2)).toEqual([1, 0]);
    expect(ridingOrder(0, 1)).toEqual([0]);
  });

  it('rides the horse that was saddled, and gives the other twin the other horse', () => {
    expect(ridingHorses('horse', 1)).toEqual(['horse']);
    expect(ridingHorses('horse2', 1)).toEqual(['horse2']); // the grey, not always the bay
    expect(ridingHorses('horse2', 2)).toEqual(['horse2', 'horse']);
    expect(ridingHorses('horse', 2)).toEqual(['horse', 'horse2']);
    expect(isHorse('horse2')).toBe(true);
    expect(isHorse('goat')).toBe(false);
  });

  it('saddles up only inside the pasture (over the fence is for talking)', () => {
    const area = { x: 640, y: 320, width: 512, height: 384 };
    expect(inPasture(area, 700, 400)).toBe(true);
    expect(inPasture(area, 630, 400)).toBe(true); // by the fence, on the inside
    expect(inPasture(area, 640 - 64, 400)).toBe(false); // the other side of the fence
    expect(inPasture(area, 900, 320 + 384 + 70)).toBe(false);
  });
});
