import { describe, expect, it } from 'vitest';
import { DIFFICULTIES } from '../../src/services/difficulty';
import {
  BARK_MS, HOPS, HOP_MS, HOT_MS, LEVELS, LavaGame, READY_MS, TABLE_EVERY, TIME_MIN, TIME_START, TIRE_DOWN_MS, TIRE_UP_MS, TIRE_WOBBLE_MS,
  canReach, inPlayground, isSteady, lavaKey, makeCourse, result, roundMessage, stickDir, tireAt, timeFor,
  type LavaEvent, type LavaSpot,
} from '../../src/services/lava';

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);
const NAMES = ['Amelia', 'Madison'];
const spot = (kind: LavaSpot['kind'], row: number, phase = 0): LavaSpot => ({ kind, row, phase });

/** A game past "3, 2, 1", on this course if one is given. */
function started(twins = [0], course?: LavaSpot[][]): LavaGame {
  const g = new LavaGame(twins, 5);
  if (course) g.course = course;
  g.step(READY_MS);
  expect(g.phase).toBe('playing');
  return g;
}

/** Someone who looks before hopping: takes `react` ms after landing, and keeps off a tire that is down or about to go. */
function play(g: LavaGame, react: number): void {
  while (g.phase === 'playing') {
    for (const r of g.runners) {
      if (r.hop || r.hot || r.stoodMs < react) continue;
      const to = g.options(r.twin).find((s) => s.kind !== 'tire' || [0, react + 50].every((ms) => tireAt(s, g.now + HOP_MS + ms) !== 'down'));
      if (to) g.hopTo(r.twin, to);
    }
    g.step(16);
  }
}

describe('the course', () => {
  it('goes from the picnic table to the slide, with tables on the way', () => {
    const c = makeCourse(7);
    expect(c).toHaveLength(HOPS + 1);
    expect(c[0]!.map((s) => s.kind)).toEqual(['table']);
    expect(c[HOPS]!.map((s) => s.kind)).toEqual(['slide']);
    for (let i = TABLE_EVERY; i < HOPS; i += TABLE_EVERY) expect(c[i]!.map((s) => s.kind)).toEqual(['table']);
    expect(makeCourse(7)).toEqual(c); // the same seed is the same course, for both twins
    expect(makeCourse(8)).not.toEqual(c);
  });

  it('never has a dead end, or a spot nobody can get to', () => {
    for (const seed of SEEDS) {
      const c = makeCourse(seed);
      for (let i = 0; i < HOPS; i++) {
        for (const a of c[i]!) expect(c[i + 1]!.some((b) => canReach(a, b)), `seed ${seed}, column ${i}`).toBe(true);
        for (const b of c[i + 1]!) expect(c[i]!.some((a) => canReach(a, b)), `seed ${seed}, column ${i + 1}`).toBe(true);
      }
    }
  });

  it('never leaves anyone waiting on something that sinks first', () => {
    for (const seed of SEEDS) {
      const c = makeCourse(seed);
      c.slice(0, HOPS).forEach((col, i) => {
        for (const a of col.filter((s) => s.kind === 'tire')) {
          expect(c[i + 1]!.some((b) => canReach(a, b) && b.kind !== 'tire'), `seed ${seed}, column ${i}`).toBe(true);
        }
      });
    }
    expect(TIRE_DOWN_MS + 2 * HOP_MS).toBeLessThan(BARK_MS); // bark chips hold until any tire is back up
  });

  it('has every kind of spot in it', () => {
    const kinds = new Set(SEEDS.slice(0, 5).flatMap((s) => makeCourse(s).flat().map((x) => x.kind)));
    expect([...kinds].sort()).toEqual(['bark', 'post', 'slide', 'table', 'tire']);
  });

  it('can be finished in the shortest time without one hot foot, by someone who is not very fast', () => {
    for (const seed of SEEDS) {
      const g = new LavaGame([0], seed);
      g.step(READY_MS);
      play(g, 550);
      expect(g.runners[0]!.splashes, `seed ${seed}`).toBe(0);
      expect(g.runners[0]!.finishedAt, `seed ${seed}`).toBeLessThan(TIME_MIN);
    }
  });
});

describe('easy, medium and hard', () => {
  it.each(DIFFICULTIES)('%s: anyone quick enough makes it, even in the shortest round', (d) => {
    for (const seed of SEEDS) {
      const g = new LavaGame([0], seed, d);
      g.level = 20;
      g.step(READY_MS);
      play(g, 400);
      expect(g.runners[0]!.finishedAt, `seed ${seed}`).toBeDefined();
    }
  });

  it('give more or less time, and bark that holds longer or shorter', () => {
    const [easy, medium, hard] = DIFFICULTIES.map((d) => LEVELS[d]);
    for (const level of [1, 2, 9]) {
      expect(timeFor(level, 'easy')).toBeGreaterThan(timeFor(level));
      expect(timeFor(level, 'hard')).toBeLessThan(timeFor(level));
    }
    expect(easy!.bark).toBeGreaterThan(medium!.bark);
    expect(hard!.bark).toBeLessThan(medium!.bark);
    expect(hard!.bark).toBeGreaterThan(TIRE_DOWN_MS + 2 * HOP_MS); // it still holds until any tire is back up
  });

  it('start over at the first round when the next one is on another', () => {
    const g = started();
    g.level = 4;
    g.again(6);
    expect(g.level).toBe(4);
    g.again(7, 'easy');
    expect([g.difficulty, g.level, timeFor(g.level, g.difficulty)]).toEqual(['easy', 1, LEVELS.easy.start]);
  });
});

describe('spots', () => {
  it('tires go up, wobble as a warning, and go under', () => {
    const t = spot('tire', 1);
    expect(tireAt(t, 0)).toBe('up');
    expect(tireAt(t, TIRE_UP_MS - TIRE_WOBBLE_MS)).toBe('wobble');
    expect(tireAt(t, TIRE_UP_MS)).toBe('down');
    expect(tireAt(t, TIRE_UP_MS + TIRE_DOWN_MS)).toBe('up');
    expect(tireAt(spot('tire', 1, TIRE_UP_MS), 0)).toBe('down');
  });

  it('only tables, posts and the slide are steady', () => {
    expect((['table', 'slide', 'post', 'bark', 'tire'] as const).filter(isSteady)).toEqual(['table', 'slide', 'post']);
  });
});

describe('hopping', () => {
  const table = () => [spot('table', 1)];

  it('waits for "3, 2, 1, Go!"', () => {
    const g = new LavaGame([0], 5);
    expect(g.count).toBe(3);
    expect(g.hop(0, 0)).toBe(false);
    const said = g.step(READY_MS);
    expect(said).toEqual([{ kind: 'count', n: 2 }, { kind: 'count', n: 1 }, { kind: 'go' }]);
    expect(g.now).toBe(0);
    expect(g.hop(0, 0)).toBe(true);
  });

  it('goes up a row, straight on or down a row, and lands after the hop', () => {
    const cols = [table(), [0, 1, 2].map((r) => spot('post', r)), [0, 1, 2].map((r) => spot('post', r)), [spot('slide', 1)]];
    const g = started([0], cols);
    expect(g.hop(0, -1)).toBe(true);
    expect(g.hop(0, 0)).toBe(false); // already in the air
    g.step(HOP_MS);
    expect(g.runners[0]).toMatchObject({ col: 1, spot: { row: 0 } });
    expect(g.hop(0, -1)).toBe(false); // nothing up there
    expect(g.hop(0, 1)).toBe(true);
    g.step(HOP_MS);
    expect(g.runners[0]).toMatchObject({ col: 2, spot: { row: 1 } });
  });

  it('keeps a press made just before landing', () => {
    const g = started([0], [table(), [spot('post', 1)], [spot('post', 1)], [spot('slide', 1)]]);
    g.hop(0, 0);
    g.step(HOP_MS * 0.7);
    expect(g.hop(0, 0)).toBe(true);
    g.step(HOP_MS);
    g.step(HOP_MS);
    expect(g.runners[0]!.col).toBe(2);
  });

  it('finds the next spot by itself when straight on is empty, a sunken tire last', () => {
    const g = started([0], [table(), [spot('tire', 0, TIRE_UP_MS), spot('bark', 2)], [spot('slide', 1)]]);
    g.hop(0, 0);
    expect(g.runners[0]!.hop!.to.kind).toBe('bark');
  });

  it('a tap can only pick a spot in reach', () => {
    const far = spot('post', 2);
    const g = started([0], [table(), [spot('post', 0)], [spot('post', 0), far], [spot('slide', 1)]]);
    expect(g.hopTo(0, far)).toBe(false);
    g.hop(0, 0);
    g.step(HOP_MS);
    expect(g.options(0).map((s) => s.row)).toEqual([0]);
    expect(g.hopTo(0, far)).toBe(false);
  });

  it('bark chips sink after a moment: hot, and back to the last post', () => {
    const g = started([0], [table(), [spot('post', 1)], [spot('bark', 1)], [spot('slide', 1)]]);
    g.hop(0, 0);
    g.step(HOP_MS);
    g.hop(0, 0);
    g.step(HOP_MS);
    expect(g.step(BARK_MS - 100)).toEqual([]);
    expect(g.step(200)).toEqual([{ kind: 'hot', twin: 0 }]);
    expect(g.runners[0]).toMatchObject({ col: 1, spot: { kind: 'post' }, splashes: 1 });
    expect(g.hop(0, 0)).toBe(false); // still bouncing back
    g.step(HOT_MS);
    expect(g.hop(0, 0)).toBe(true);
  });

  it('landing on a sunken tire, or riding one down, is hot too; a post never is', () => {
    const down = started([0], [table(), [spot('tire', 1, TIRE_UP_MS)], [spot('slide', 1)]]);
    down.hop(0, 0);
    expect(down.step(HOP_MS + 40)).toContainEqual({ kind: 'hot', twin: 0 });
    const ride = started([0], [table(), [spot('tire', 1)], [spot('slide', 1)]]);
    ride.hop(0, 0);
    expect(ride.step(TIRE_UP_MS - 100).some((e) => e.kind === 'hot')).toBe(false);
    expect(ride.step(200)).toContainEqual({ kind: 'hot', twin: 0 });
    const post = started([0], [table(), [spot('post', 1)], [spot('slide', 1)]]);
    post.hop(0, 0);
    expect(post.step(20_000).some((e) => e.kind === 'hot')).toBe(false);
  });
});

describe('a round', () => {
  it('ends kindly when the time is up', () => {
    const g = started();
    g.hop(0, 0);
    const events: LavaEvent[] = g.step(TIME_START + 100);
    expect(events.at(-1)).toEqual({ kind: 'over' });
    expect(g.phase).toBe('over');
    expect(g.madeIt).toBe(false);
    expect(roundMessage(g, NAMES)).toContain("Time's up!");
    g.again();
    expect(g).toMatchObject({ level: 1, phase: 'ready' }); // the same time to try again
  });

  it('gives a little less time after each round someone finishes, down to a limit', () => {
    const g = started();
    play(g, 200);
    expect(g.madeIt).toBe(true);
    expect(roundMessage(g, NAMES)).toBe('Not one hot foot! Amazing, Amelia!');
    expect(result(g.runners[0]!)).toMatch(/^\d+\.\d seconds$/);
    g.again();
    expect(g.level).toBe(2);
    expect(g.timeLimit).toBeLessThan(TIME_START);
    expect(timeFor(1)).toBe(TIME_START);
    expect(timeFor(50)).toBe(TIME_MIN);
  });

  it('two twins race at once, and the first to the slide wins while the other may still finish', () => {
    const cols = [[spot('table', 1)], [spot('post', 1)], [spot('slide', 1)]];
    const g = started([0, 1], cols);
    g.hop(1, 0);
    g.step(HOP_MS);
    g.hop(1, 0);
    g.hop(0, 0);
    g.step(HOP_MS);
    expect(g.runner(1)!.finishedAt).toBeDefined();
    expect(g.phase).toBe('playing');
    g.hop(0, 0);
    g.step(HOP_MS);
    expect(g.phase).toBe('over');
    expect(g.leaders).toEqual([1]);
    expect(roundMessage(g, NAMES)).toBe('Madison got to the slide first! Great race!');
  });

  it('landing on the slide as the time runs out still beats a twin who is one hop away', () => {
    const cols = [[spot('table', 1)], ...Array.from({ length: 40 }, () => [spot('post', 1)]), [spot('slide', 1)]];
    const g = started([0, 1], cols);
    Object.assign(g.runner(0)!, { col: 40, spot: cols[40]![0] });
    Object.assign(g.runner(1)!, { col: 40, spot: cols[40]![0] });
    g.now = TIME_START - HOP_MS + 1; // the hop lands in the very last step
    g.hop(1, 0);
    g.step(HOP_MS + 40);
    expect(g.phase).toBe('over');
    expect(g.runner(1)!.finishedAt).toBeGreaterThan(TIME_START);
    expect(g.leaders).toEqual([1]);
  });

  it('a dead heat is a tie, and when nobody makes it the farthest is in front', () => {
    const cols = [[spot('table', 1)], [spot('post', 1)], [spot('slide', 1)]];
    const tie = started([0, 1], cols);
    for (let i = 0; i < 2; i++) {
      tie.hop(0, 0);
      tie.hop(1, 0);
      tie.step(HOP_MS);
    }
    expect(tie.leaders).toEqual([0, 1]);
    expect(roundMessage(tie, NAMES)).toContain('tie');
    const slow = started([0, 1], cols);
    slow.hop(0, 0);
    slow.step(TIME_START + 100);
    expect(slow.leaders).toEqual([0]);
    expect(roundMessage(slow, NAMES)).toBe("Time's up! Amelia hopped the farthest!");
    expect(slow.runners.map(result)).toEqual(['1 hop', '0 hops']);
  });
});

describe('controls', () => {
  const key = (code: string, key = '') => ({ code, key });

  it('one player can use either half of the keyboard, or just one button', () => {
    for (const code of ['ArrowRight', 'KeyD', 'Space', 'KeyE', 'Enter']) expect(lavaKey(key(code), 1), code).toEqual({ player: 0, dir: 0 });
    for (const code of ['ArrowUp', 'KeyW']) expect(lavaKey(key(code), 1), code).toEqual({ player: 0, dir: -1 });
    for (const code of ['ArrowDown', 'KeyS']) expect(lavaKey(key(code), 1), code).toEqual({ player: 0, dir: 1 });
    expect(lavaKey(key('ArrowLeft'), 1)).toBeUndefined();
    expect(lavaKey(key('Escape', 'Escape'), 1)).toBe('quit');
  });

  it('two players each have their own half', () => {
    expect(lavaKey(key('KeyD'), 2)).toEqual({ player: 0, dir: 0 });
    expect(lavaKey(key('KeyW'), 2)).toEqual({ player: 0, dir: -1 });
    expect(lavaKey(key('ArrowDown'), 2)).toEqual({ player: 1, dir: 1 });
    expect(lavaKey(key('Enter', 'Enter'), 2)).toEqual({ player: 1, dir: 0 });
  });

  it('a stick or d-pad hops forward, up or down, and does nothing pushed back', () => {
    expect(stickDir(1, 0)).toBe(0);
    expect(stickDir(0.6, -0.8)).toBe(-1);
    expect(stickDir(0, 1)).toBe(1);
    expect(stickDir(-1, 0)).toBeUndefined();
    expect(stickDir(0.2, 0.1)).toBeUndefined();
  });

  it('knows when a twin is in the playground', () => {
    const box = { x: 100, y: 200, width: 640, height: 448 };
    expect(inPlayground(box, 300, 300)).toBe(true);
    expect(inPlayground(box, 90, 300)).toBe(false);
    expect(inPlayground(box, 300, 700)).toBe(false);
  });
});
