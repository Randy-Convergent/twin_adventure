import { describe, expect, it } from 'vitest';
import { CourseGame } from '../../src/services/golf';
import { HOLES } from '../../src/services/golf-holes';
import { BEST_KEY, ROUNDS_KEY, keepBest, keepRound, keptRound, partyKey } from '../../src/services/golf-round';

function memory() {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

/** One swing the way Dad would play it. */
function swing(g: CourseGame, power = g.targetPower) {
  g.lockAim(g.baseAim);
  g.swing(power);
  g.landed();
}
function playTo(g: CourseGame, hole: number) {
  while (g.phase !== 'over' && g.hole < hole) swing(g);
}

describe('stopping a round and carrying on', () => {
  it('comes back to the same hole, scores, ball and turn, and plays on to the end', () => {
    const store = memory();
    const g = new CourseGame([1, 0], HOLES);
    playTo(g, 4);
    swing(g);
    keepRound(store, g);
    const back = keptRound(store, [0, 1], HOLES)!; // the other twin asked Dad this time
    expect(back).toMatchObject({ hole: 4, strokes: g.strokes, ball: g.ball, turn: g.turn, order: g.order, cards: g.cards, phase: 'aim' });
    expect(back.player).toBe(g.player);
    playTo(back, 9);
    expect(back.phase).toBe('over');
    keepRound(store, back); // finished: nothing left to come back to
    expect(keptRound(store, [0, 1], HOLES)).toBeUndefined();
  });

  it('keeps one round for each twin alone and one for both together', () => {
    const store = memory();
    const amelia = new CourseGame([0], HOLES);
    playTo(amelia, 2);
    keepRound(store, amelia);
    expect(keptRound(store, [1], HOLES)).toBeUndefined();
    expect(keptRound(store, [0, 1], HOLES)).toBeUndefined();
    const both = new CourseGame([0, 1], HOLES);
    playTo(both, 1);
    keepRound(store, both);
    expect(keptRound(store, [0], HOLES)?.hole).toBe(2);
    expect(keptRound(store, [1, 0], HOLES)?.hole).toBe(1);
    expect(partyKey([1, 0])).toBe('0+1');
  });

  it('a round nobody has started is not kept', () => {
    const store = memory();
    keepRound(store, new CourseGame([0], HOLES));
    expect(keptRound(store, [0], HOLES)).toBeUndefined();
  });

  it('a broken round, or one from a different course, starts afresh', () => {
    const store = memory();
    const g = new CourseGame([0], HOLES);
    playTo(g, 3);
    keepRound(store, g);
    const good = JSON.parse(store.getItem(ROUNDS_KEY)!)['0'];
    const load = (change: object) => {
      store.setItem(ROUNDS_KEY, JSON.stringify({ 0: { ...good, ...change } }));
      return keptRound(store, [0], HOLES);
    };
    expect(load({})?.hole).toBe(3);
    for (const bad of [{ hole: 9 }, { hole: 5 }, { hole: '3' }, { cards: [[1]] }, { players: [7] }, { order: [1] }, { ball: null }, { ball: { x: -5, y: 2 } }, { strokes: 40 }, { course: 'old' }]) {
      expect(load(bad), JSON.stringify(bad)).toBeUndefined();
    }
    store.setItem(ROUNDS_KEY, 'not json');
    expect(keptRound(store, [0], HOLES)).toBeUndefined();
    store.setItem(ROUNDS_KEY, '{"0":null}');
    expect(keptRound(store, [0], HOLES)).toBeUndefined();
    expect(keptRound(null, [0], HOLES)).toBeUndefined();
  });
});

describe('best rounds', () => {
  const finished = (extra: number) => {
    const g = new CourseGame([0], HOLES);
    g.cards = [HOLES.map((h, i) => h.par + (i === 0 ? extra : 0))];
    g.phase = 'over';
    return g;
  };

  it('keeps the fewest strokes, and says so only when an earlier round is beaten', () => {
    const store = memory();
    expect(keepBest(store, finished(3))).toEqual([]); // the first round
    expect(keepBest(store, finished(3))).toEqual([]);
    expect(keepBest(store, finished(1))).toEqual([0]);
    expect(keepBest(store, finished(2))).toEqual([]);
    expect(JSON.parse(store.getItem(BEST_KEY)!)['0'].strokes).toBe(37);
  });
});
