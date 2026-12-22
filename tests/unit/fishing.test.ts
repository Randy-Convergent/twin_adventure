import { describe, expect, it } from 'vitest';
import {
  CASTS, CREEK_DEPTH, CREEK_WIDTH, EDGE, FISH, FISH_BOOK_KEY, FishingGame, GRAB_X, GRAB_Y, HELLO_MS, HURRY_MS, LANES, LINE_X, SINK_SPEED, fishKind,
  loadFishBook, makeCreek, roundMessage, saveFishBook, swimAt, type FishId, type FishingEvent,
} from '../../src/services/fishing';

/** Play one turn at 60 frames a second, pressing whenever `press` says so. */
function fish(g: FishingGame, press: (g: FishingGame, frame: number) => boolean): FishingEvent[] {
  const events: FishingEvent[] = [];
  for (let i = 0; i < 60 * 300 && g.phase !== 'finished'; i++) {
    if (press(g, i)) events.push(...g.press());
    events.push(...g.step(1000 / 60));
  }
  return events;
}

/** Drops as soon as it can, without looking. */
const quick = (g: FishingGame) => g.phase === 'ready';

/** Would a cracker dropped now, and left to sink, miss everyone and reach a deep fish? `off` allows for a slightly late press. */
function deepFishNext(g: FishingGame, off = 3): boolean {
  const near = g.swimming; // worked out once: this runs for every frame of every turn
  for (let t = 0; t <= (CREEK_DEPTH / SINK_SPEED) * 1000; t += 1000 / 60) {
    const depth = (t / 1000) * SINK_SPEED;
    for (const { swimmer } of near) {
      if (Math.abs(swimmer.depth - depth) > GRAB_Y) continue;
      const at = swimAt(swimmer, g.clock + t);
      const deep = fishKind(at.kind).stars === 3;
      if (Math.abs(at.x - LINE_X) <= GRAB_X + (deep ? -off : off)) return deep;
    }
  }
  return false;
}
const patient = (g: FishingGame) => g.phase === 'ready' && deepFishNext(g);

describe('the creek', () => {
  it('is the same for the same seed, with every lane inside the water and in reach', () => {
    expect(makeCreek(7)).toEqual(makeCreek(7));
    expect(makeCreek(7)).not.toEqual(makeCreek(8));
    for (const l of LANES) {
      expect(l.depth).toBeGreaterThan(GRAB_Y);
      expect(l.depth).toBeLessThanOrEqual(CREEK_DEPTH);
    }
    LANES.slice(1).forEach((l, i) => {
      expect(l.depth - LANES[i]!.depth, 'lanes never overlap').toBeGreaterThan(GRAB_Y * 2);
      expect(l.stars, 'deeper is worth more').toBeGreaterThanOrEqual(LANES[i]!.stars);
    });
  });

  it('keeps every fish between the edges, turning into another kind only out of sight', () => {
    for (const s of makeCreek(3)) {
      let last = swimAt(s, 0);
      for (let t = 50; t < 60_000; t += 50) {
        const now = swimAt(s, t);
        expect(now.x).toBeGreaterThanOrEqual(-EDGE);
        expect(now.x).toBeLessThanOrEqual(CREEK_WIDTH + EDGE);
        if (now.kind !== last.kind) expect(Math.abs(now.x - CREEK_WIDTH / 2)).toBeGreaterThan(CREEK_WIDTH / 2 + GRAB_X);
        else expect(Math.sign(now.x - last.x)).toBe(s.dir);
        last = now;
      }
    }
  });

  it('always has Mister Mustache at the start, and every kind of fish comes by in the end', () => {
    for (let seed = 0; seed < 30; seed++) {
      const creek = makeCreek(seed);
      expect(creek.map((s) => swimAt(s, 0).kind)).toContain('mustache');
      expect(new Set(creek.flatMap((s) => s.kinds)).size).toBe(FISH.length);
    }
  });
});

describe('one cast', () => {
  it('drops on a press, sinks, and comes back up on the next press', () => {
    const g = new FishingGame([0], 1);
    g.creek = []; // nobody home
    expect(g.press()).toEqual([{ kind: 'drop' }]);
    expect(g.casts).toBe(CASTS - 1);
    g.step(500);
    const deep = g.depth;
    expect(deep).toBeGreaterThan(40);
    g.press();
    g.step(100);
    expect(g.depth).toBeLessThan(deep);
    expect(g.step(2000)).toEqual([{ kind: 'empty' }]);
    expect(g).toMatchObject({ phase: 'ready', depth: 0, scores: [0] });
  });

  it('comes up by itself from the bottom', () => {
    const g = new FishingGame([0], 1);
    g.creek = [];
    g.press();
    expect(g.step(10_000)).toEqual([{ kind: 'empty' }]);
    expect(g.phase).toBe('ready');
  });

  it('brings up the fish that grabs on, which says hello and splashes back', () => {
    const g = new FishingGame([0], 1);
    // one Queen Fish, about to swim past the line just as the cracker gets there
    const depth = 180;
    const speed = 50;
    const start = EDGE + LINE_X - speed * (depth / SINK_SPEED);
    g.creek = [{ lane: 4, depth, dir: 1, speed, start, kinds: ['queen', 'cat', 'boot'] }];
    g.press();
    const events = [...g.step(1700)];
    expect(events).toEqual([{ kind: 'grab', fish: 'queen' }]);
    expect(g.swimming).toEqual([]); // it is on the line now, not in its lane
    while (g.phase === 'riding') events.push(...g.step(16));
    expect(events.at(-1)).toEqual({ kind: 'hello', fish: 'queen' });
    expect(g).toMatchObject({ phase: 'hello', scores: [3], met: [['queen']] });
    expect(g.press()).toEqual([]); // too soon: read its hello first
    g.step(HURRY_MS);
    expect(g.press()).toEqual([{ kind: 'splash', fish: 'queen' }]);
    expect(g.phase).toBe('ready');
    g.step(14_000); // round it comes again, as someone new
    expect(g.swimming.map((f) => f.kind)).toEqual(['cat']);
  });

  it('lets the fish go by itself after a while', () => {
    const g = new FishingGame([0], 2);
    while (g.phase !== 'hello') {
      if (g.phase === 'ready') g.press();
      g.step(16);
    }
    expect(g.step(HELLO_MS + 50)[0]).toMatchObject({ kind: 'splash' });
  });

  it('plays the same on a slow browser as on a fast one', () => {
    const run = (dt: number) => {
      const g = new FishingGame([0], 5);
      for (let c = 0; c < 3; c++) {
        g.press();
        for (let t = 0; t < 8000; t += dt) g.step(dt);
      }
      return g.met;
    };
    expect(run(1000)).toEqual(run(20));
  });
});

describe('a turn', () => {
  it('has fish enough that dropping without looking still meets a few', () => {
    let met = 0;
    for (let seed = 0; seed < 60; seed++) {
      const g = new FishingGame([0], seed);
      const events = fish(g, quick);
      expect(events.at(-1)).toEqual({ kind: 'finish' });
      expect(g.casts).toBe(0);
      met += g.met[0]!.length;
    }
    expect(met / 60).toBeGreaterThan(CASTS / 2);
  });

  it('rewards waiting for a gap: a patient player can always meet deep fish on every cast', () => {
    for (let seed = 0; seed < 40; seed++) {
      const g = new FishingGame([0], seed);
      fish(g, patient);
      expect(g.phase, `${seed}`).toBe('finished');
      expect(g.scores[0], `${seed}`).toBe(CASTS * 3);
    }
  });
});

describe('rounds', () => {
  it('gives both twins the same creek, then the most stars wins', () => {
    const g = new FishingGame([1, 0], 9);
    const creek = g.creek;
    fish(g, patient);
    g.next();
    expect(g).toMatchObject({ phase: 'ready', turn: 1, player: 0, clock: 0, casts: CASTS });
    expect(g.creek).toBe(creek);
    fish(g, quick);
    g.next();
    expect(g.phase).toBe('over');
    expect(roundMessage(g, ['Madison', 'Amelia'])).toBe('Madison wins this round! Great fishing!');
    g.scores = [4, 4];
    expect(roundMessage(g, ['Madison', 'Amelia'])).toContain('tie');
    g.again();
    expect(g).toMatchObject({ phase: 'ready', turn: 0, scores: [0, 0], met: [[], []] });
    expect(g.creek).not.toEqual(creek);
  });

  it('has kind words for every score', () => {
    const g = new FishingGame([0], 1);
    expect(roundMessage(g, ['Amelia'])).toContain('shy');
    g.met = [['cat']];
    expect(roundMessage(g, ['Amelia'])).toBe('Amelia met 1 silly friend!');
    g.met = [Array(CASTS).fill('cat')];
    expect(roundMessage(g, ['Amelia'])).toContain('every cast');
  });
});

describe('the fish book', () => {
  it('remembers who was met, and shrugs off a broken or missing save', () => {
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    expect(loadFishBook(store).size).toBe(0);
    saveFishBook(store, new Set<FishId>(['cat', 'giggle']));
    expect([...loadFishBook(store)]).toEqual(['giggle', 'cat']); // in the book's order
    for (const bad of ['oops', '{}', 'null', '["shark"]']) {
      data.set(FISH_BOOK_KEY, bad);
      expect(loadFishBook(store).size, bad).toBe(0);
    }
    expect(loadFishBook(null).size).toBe(0);
  });

  it('has a name and a short hello for every fish', () => {
    expect(new Set(FISH.map((f) => f.id)).size).toBe(FISH.length);
    for (const f of FISH) expect(f.hello.length, f.id).toBeLessThanOrEqual(32);
  });
});
