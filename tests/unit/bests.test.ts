import { describe, expect, it } from 'vitest';
import { BESTS_KEY, bestLine, keepBests, newBestWords, teamOf } from '../../src/services/bests';
import { eraseAll } from '../../src/services/save';

class Store {
  readonly data = new Map<string, string>();
  getItem = (k: string) => this.data.get(k) ?? null;
  setItem = (k: string, v: string) => void this.data.set(k, v);
  removeItem = (k: string) => void this.data.delete(k);
  key = (i: number) => [...this.data.keys()][i] ?? null;
  get length() { return this.data.size; }
}
const NAMES = ['Ann', 'Bea'];

describe('best scores', () => {
  it('a first score sets a best, and only a better one beats it', () => {
    const s = new Store();
    expect(keepBests(s, 'hoops', [{ who: 0, score: 3 }])).toEqual([{ who: 0, score: 3, beat: false }]);
    expect(keepBests(s, 'hoops', [{ who: 0, score: 3 }])).toEqual([{ who: 0, score: 3, beat: false }]);
    expect(keepBests(s, 'hoops', [{ who: 0, score: 4 }])).toEqual([{ who: 0, score: 4, beat: true }]);
    expect(keepBests(s, 'hoops', [{ who: 0, score: 1 }])).toEqual([{ who: 0, score: 4, beat: false }]);
  });

  it('keeps each twin, each game and the team apart', () => {
    const s = new Store();
    keepBests(s, 'hoops', [{ who: 0, score: 5 }, { who: 1, score: 2 }]);
    keepBests(s, 'drone', [{ who: teamOf([1, 0]), score: 9 }]);
    keepBests(s, 'drone', [{ who: teamOf([1]), score: 4 }]);
    expect(keepBests(s, 'hoops', [{ who: 1, score: 3 }])).toEqual([{ who: 1, score: 3, beat: true }]);
    expect(keepBests(s, 'archery', [{ who: 0, score: 10 }])[0]!.beat).toBe(false);
    expect(keepBests(s, 'drone', [{ who: 'team', score: 10 }])).toEqual([{ who: 'team', score: 10, beat: true }]);
    expect(keepBests(s, 'drone', [{ who: 1 }])).toEqual([{ who: 1, score: 4, beat: false }]);
  });

  it('keeps each level apart, and a score from before there were levels is a medium one', () => {
    const s = new Store();
    s.setItem(BESTS_KEY, JSON.stringify({ hoops: { 0: 4 } }));
    expect(keepBests(s, 'hoops', [{ who: 0, score: 6 }], 'easy')).toEqual([{ who: 0, score: 6, beat: false }]);
    expect(keepBests(s, 'hoops', [{ who: 0, score: 1 }], 'hard')).toEqual([{ who: 0, score: 1, beat: false }]);
    expect(keepBests(s, 'hoops', [{ who: 0, score: 5 }], 'medium')).toEqual([{ who: 0, score: 5, beat: true }]);
    const easy = keepBests(s, 'hoops', [{ who: 0, score: 2 }], 'easy');
    expect(easy).toEqual([{ who: 0, score: 6, beat: false }]);
    expect(bestLine('hoops', easy, NAMES, 'easy')).toBe('Best on Easy: 6 points');
    expect(bestLine('hoops', easy, NAMES)).toBe('Best so far: 6 points');
  });

  it('a quicker time is better in floor-is-lava, and not reaching the slide changes nothing', () => {
    const s = new Store();
    keepBests(s, 'lava', [{ who: 0, score: 30_000 }]);
    expect(keepBests(s, 'lava', [{ who: 0, score: 32_000 }])[0]).toEqual({ who: 0, score: 30_000, beat: false });
    expect(keepBests(s, 'lava', [{ who: 0, score: 28_400 }])[0]).toEqual({ who: 0, score: 28_400, beat: true });
    const out = keepBests(s, 'lava', [{ who: 0 }, { who: 1 }]);
    expect(out).toEqual([{ who: 0, score: 28_400, beat: false }, { who: 1, score: undefined, beat: false }]);
    expect(bestLine('lava', out, NAMES)).toBe('Best so far: Ann 28.4 seconds');
  });

  it('a score of nothing is no best', () => {
    const out = keepBests(new Store(), 'hoops', [{ who: 0, score: 0 }]);
    expect(bestLine('hoops', out, NAMES)).toBeUndefined();
  });

  it('says it in words', () => {
    expect(bestLine('hoops', [{ who: 1, score: 1, beat: false }], NAMES)).toBe('Best so far: 1 point');
    expect(bestLine('snowball', [{ who: 'team', score: 12, beat: true }], NAMES)).toBe('Best so far: 12 snowy hats');
    expect(bestLine('cattree', [{ who: 0, score: 1, beat: false }], NAMES)).toBe('Best so far: 1 tree in a row');
    const both = [{ who: 1, score: 20, beat: true }, { who: 0, score: 12, beat: false }];
    expect(bestLine('horses', both, NAMES)).toBe('Best so far: Bea 20 apples   ·   Ann 12 apples');
    expect(newBestWords(both, NAMES)).toBe('New best, Bea!');
    expect(newBestWords(both.map((b) => ({ ...b, beat: true })), NAMES)).toBe('New best for both of you!');
    expect(newBestWords([{ who: 'team', score: 12, beat: true }], NAMES)).toBe('New team best!');
    expect(newBestWords([{ who: 0, score: 1, beat: false }], NAMES)).toBeUndefined();
  });

  it('copes with a store that is broken or missing', () => {
    const s = new Store();
    for (const junk of ['nonsense', 'null', '[1]', '{"hoops":5}', '{"hoops":{"0":"lots","1":-2}}']) {
      s.setItem(BESTS_KEY, junk);
      expect(keepBests(s, 'hoops', [{ who: 0, score: 2 }])[0], junk).toEqual({ who: 0, score: 2, beat: false });
    }
    const full = { getItem: () => null, setItem: () => { throw new Error('full'); } };
    expect(keepBests(full, 'hoops', [{ who: 0, score: 2 }])[0]!.score).toBe(2);
    expect(keepBests(null, 'hoops', [{ who: 0, score: 2 }])[0]!.score).toBe(2);
  });

  it('a fresh start erases them', () => {
    const s = new Store();
    keepBests(s, 'hoops', [{ who: 0, score: 5 }]);
    expect(eraseAll(s)).toBe(true);
    expect(s.length).toBe(0);
    expect(keepBests(s, 'hoops', [{ who: 0, score: 1 }])[0]).toEqual({ who: 0, score: 1, beat: false });
  });
});
