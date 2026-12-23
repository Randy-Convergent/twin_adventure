import { describe, expect, it } from 'vitest';
import { DIFFICULTIES } from '../../src/services/difficulty';
import {
  BATTERY_MS, DONE_MS, DroneGame, FINDER_HALF, LEVELS, LIST_SIZE, LOW_MS, MAX_STEP_MS, POINTER_MS, TAKEOFF_MS, TOP_SPEED, findSubjects, nearestPoint, reachable, starsAt,
  starsFor, wallMessage, type DroneEvent, type FlightMap, type Subject,
} from '../../src/services/drone';

const HALF = { x: 1280, y: 720 };
const STILL = { x: 0, y: 0 };
/** Ten things in a row, well apart. */
const subjects: Subject[] = Array.from({ length: 10 }, (_, i) => ({ id: `s${i}`, name: `Thing ${i}`, points: [{ x: 2000 + i * 1500, y: 3000 }] }));
const map: FlightMap = { start: { x: 5000, y: 5000 }, width: 20_000, height: 10_000, subjects };

const run = (g: DroneGame, ms: number, steer = STILL): DroneEvent[] => {
  const out: DroneEvent[] = [];
  for (let t = 0; t < ms; t += 20) out.push(...g.step(20, steer));
  return out;
};
const flying = (twins = [0]) => {
  const g = new DroneGame(twins, map, HALF, 7);
  run(g, TAKEOFF_MS);
  return g;
};
/** Put the drone over something, a little off the middle. */
const over = (g: DroneGame, s: Subject, dx = 0, dy = 0) => { g.pos = { x: s.points[0]!.x + dx, y: s.points[0]!.y + dy }; };
const snapAll = (g: DroneGame, off = 0) => { for (const s of g.list) { over(g, s, off); g.snap(); } };

describe('stars', () => {
  it('gives three in the middle, fewer toward the edge and none outside', () => {
    expect(starsAt(0, 0)).toBe(3);
    expect(starsAt(FINDER_HALF.x * 0.5, 0)).toBe(2);
    expect(starsAt(0, -FINDER_HALF.y * 0.9)).toBe(1);
    expect(starsAt(FINDER_HALF.x + 1, 0)).toBe(0);
    expect(starsAt(0, FINDER_HALF.y + 1)).toBe(0);
  });

  it('counts the best of many points (any red car will do)', () => {
    const cars: Subject = { id: 'red', name: 'A red car', points: [{ x: 0, y: 0 }, { x: 5000, y: 0 }] };
    expect(starsFor(cars, { x: 5010, y: 0 })).toBe(3);
    expect(starsFor(cars, { x: 2500, y: 0 })).toBe(0);
    expect(nearestPoint(cars, { x: 4000, y: 0 })).toEqual({ x: 5000, y: 0 });
  });
});

describe('finding things on the map', () => {
  const cells = [{ name: 'barn_0_0', x: 10, y: 10 }, { name: 'barn_1_3', x: 13, y: 11 }, { name: 'water', x: 1, y: 1 }, { name: 'water', x: 2, y: 1 }];
  it('takes the middle of a building, every bit of the creek, and leaves out what is not there', () => {
    const found = findSubjects(cells, new Map([['archery', { x: 5, y: 6 }]]), new Map([['pasture', { x: 100, y: 200, width: 50, height: 60 }]]));
    const by = new Map(found.map((s) => [s.id, s.points]));
    expect([...by.keys()].sort()).toEqual(['barn', 'creek', 'pasture', 'target']);
    expect(by.get('barn')).toEqual([{ x: 12 * 64, y: 11 * 64 }]);
    expect(by.get('creek')).toHaveLength(2);
    expect(by.get('pasture')).toEqual([{ x: 125, y: 230 }]);
  });

  it('never lists something the drone cannot get in the middle of a picture', () => {
    const corner: Subject = { id: 'c', name: 'Corner', points: [{ x: 10, y: 10 }] };
    expect(reachable(corner, map, HALF)).toBe(false);
    const g = new DroneGame([0], { ...map, subjects: [corner, subjects[0]!] }, HALF);
    expect(g.list.map((s) => s.id)).toEqual(['s0']);
  });
});

describe('a flight', () => {
  it('takes off first, then flies where it is steered and drifts to a stop', () => {
    const g = new DroneGame([0], map, HALF, 7);
    expect(g.step(20, { x: 1, y: 0 })).toEqual([{ kind: 'takeoff' }]);
    expect(g.pos).toEqual(map.start);
    expect(g.snap()).toBeUndefined();
    run(g, TAKEOFF_MS);
    expect(g.phase).toBe('flying');
    expect(g.height).toBe(1);
    run(g, 2000, { x: 1, y: 0 });
    expect(g.pos.x).toBeGreaterThan(map.start.x + TOP_SPEED);
    expect(g.pos.y).toBe(map.start.y);
    run(g, 2000);
    const x = g.pos.x;
    run(g, 200);
    expect(g.pos.x - x).toBeLessThan(1);
  });

  it('is no faster on a diagonal, and a long frame is only a short step', () => {
    const g = flying();
    run(g, 3000, { x: 1, y: 1 });
    const from = { ...g.pos };
    g.step(1000, { x: 1, y: 1 });
    expect(Math.hypot(g.pos.x - from.x, g.pos.y - from.y)).toBeLessThanOrEqual((TOP_SPEED * MAX_STEP_MS) / 1000 + 0.01);
  });

  it('stays over the map', () => {
    const g = flying();
    run(g, 30_000, { x: -1, y: -1 });
    expect(g.pos).toEqual({ x: HALF.x, y: HALF.y });
  });

  it('snaps a new photo, keeps the better one, and says so when it is no better', () => {
    const g = flying();
    const s = g.list[0]!;
    over(g, s, FINDER_HALF.x * 0.5);
    expect(g.inFinder()).toEqual({ subject: s, stars: 2 });
    expect(g.snap()).toMatchObject({ kind: 'photo', stars: 2, result: 'new' });
    expect(g.snap()).toMatchObject({ result: 'same' });
    over(g, s);
    expect(g.snap()).toMatchObject({ stars: 3, result: 'better' });
    expect(g.photos.get(s.id)).toBe(3);
    expect(g.photos.size).toBe(1);
  });

  it('says when something was close, just outside the viewfinder', () => {
    const g = flying();
    over(g, g.list[0]!, FINDER_HALF.x + 50);
    expect(g.snap()).toEqual({ kind: 'miss', near: true });
    g.pos = { x: 5000, y: 8000 };
    expect(g.snap()).toEqual({ kind: 'miss', near: false });
  });

  it('prefers something still needed over one already photographed', () => {
    const a: Subject = { id: 'a', name: 'A', points: [{ x: 5000, y: 5000 }] };
    const b: Subject = { id: 'b', name: 'B', points: [{ x: 5300, y: 5000 }] };
    const g = new DroneGame([0], { ...map, subjects: [a, b] }, HALF);
    run(g, TAKEOFF_MS);
    over(g, a);
    expect(g.snap()).toMatchObject({ subject: a });
    expect(g.inFinder()!.subject).toBe(b);
  });

  it('points the way after a while without a new photo', () => {
    const g = flying();
    g.pos = { x: g.list[0]!.points[0]!.x, y: 6000 };
    expect(g.pointer()).toBeUndefined();
    run(g, POINTER_MS);
    expect(g.pointer()).toBeCloseTo(-Math.PI / 2, 1);
    over(g, g.list[0]!);
    expect(g.pointer()).toBeUndefined(); // it is right there
  });

  it('still points the way while hovering over something already photographed', () => {
    const g = flying();
    over(g, g.list[0]!);
    g.snap();
    run(g, POINTER_MS);
    expect(g.inFinder()?.subject).toBe(g.list[0]);
    expect(g.pointer()).toBeDefined();
  });

  it('points to one it can get right over, not a nearer one at the edge of the map', () => {
    const cars: Subject = { id: 'red', name: 'A red car', points: [{ x: 6000, y: 10 }, { x: 6000, y: 6000 }] };
    const g = new DroneGame([0], { ...map, subjects: [cars] }, HALF);
    run(g, TAKEOFF_MS);
    g.pos = { x: 6000, y: 1500 };
    run(g, POINTER_MS);
    expect(g.pointer()).toBeCloseTo(Math.PI / 2, 1);
  });

  it('ends a moment after the last photo', () => {
    const g = flying();
    snapAll(g);
    expect(g.complete).toBe(true);
    expect(g.snap()).toBeUndefined();
    expect(run(g, DONE_MS - 100)).toEqual([]);
    expect(run(g, 200)).toEqual([{ kind: 'home' }]);
    expect(g.phase).toBe('over');
    expect(wallMessage(g)).toMatch(/perfect/);
  });

  it('warns once when the battery is low, then flies home', () => {
    const g = flying();
    expect(run(g, BATTERY_MS - LOW_MS + 100)).toEqual([{ kind: 'low' }]);
    expect(run(g, LOW_MS)).toEqual([{ kind: 'home' }]);
    expect(wallMessage(g)).toMatch(/nice flight/);
  });

  it('has a different list on the next flight', () => {
    const g = flying();
    const first = g.list.map((s) => s.id);
    expect(new Set(first).size).toBe(LIST_SIZE);
    snapAll(g, FINDER_HALF.x * 0.5);
    expect(wallMessage(g)).toBe('You got the whole list!');
    g.again();
    expect(g.phase).toBe('takeoff');
    expect(g.photos.size).toBe(0);
    expect(g.list.some((s) => first.includes(s.id))).toBe(false);
  });
});

describe('easy, medium and hard', () => {
  it('change the battery and how soon the pointer helps, also for the next flight', () => {
    const times = (g: DroneGame) => {
      run(g, TAKEOFF_MS + 50);
      const full = g.battery;
      let ms = 0;
      for (; g.pointer() === undefined && ms < 60_000; ms += 50) g.step(50, STILL);
      return { full, ms };
    };
    const [easy, medium, hard] = DIFFICULTIES.map((d) => times(new DroneGame([0], map, HALF, 1, d)));
    expect(easy!.full).toBeGreaterThan(medium!.full);
    expect(hard!.full).toBeLessThan(medium!.full);
    expect(easy!.ms).toBeLessThan(medium!.ms);
    expect(hard!.ms).toBeGreaterThan(medium!.ms);
    expect(hard!.ms).toBeLessThan(hard!.full / 2); // still in time to help
    const g = flying();
    g.again('hard');
    expect([g.difficulty, g.battery]).toEqual(['hard', LEVELS.hard.battery]);
  });
});

describe('two players', () => {
  it('one flies and one snaps, trading after each new photo', () => {
    const g = flying([1, 0]);
    expect(g.crew).toEqual({ pilot: 1, photographer: 0 });
    over(g, g.list[0]!, FINDER_HALF.x * 0.5);
    g.snap();
    expect(g.crew).toEqual({ pilot: 0, photographer: 1 });
    over(g, g.list[0]!);
    g.snap(); // a better one of the same thing: no trade
    expect(g.crew).toEqual({ pilot: 0, photographer: 1 });
    expect(flying([0]).crew).toEqual({ pilot: 0, photographer: 0 });
  });
});
