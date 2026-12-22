import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { POSE_GAP, allTiles, findDrives, footprint, keepRight, reversed, type Pt, type Rect, type StreetMap } from '../../src/services/streets';
import { GIVE_UP_MS, MAX_CARS, PASSING_SPEED, Traffic, hits, type Car } from '../../src/services/traffic';

/** A small repeatable random source. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** The real map, as the cars see it (the same rules as addCars in the World scene). */
function realMap(name: string): StreetMap {
  const names: string[] = JSON.parse(readFileSync('tools/art/tile_names.json', 'utf8'));
  const m = JSON.parse(readFileSync(`public/assets/maps/${name}.tmj`, 'utf8'));
  const layer = (n: string): number[] => m.layers.find((l: { name: string }) => l.name === n).data;
  const ground = layer('ground');
  const things = layer('solid');
  const solid = (x: number, y: number) => things[y * m.width + x]! > 0;
  const road = (x: number, y: number) => ['road', 'road_line'].includes(names[ground[y * m.width + x]! - 1]!);
  return { width: m.width, height: m.height, tile: 64, solid, road: (x, y) => road(x, y) && !solid(x, y) };
}

/** A straight street, 4 tiles wide, from one side of a 60 x 20 map to the other, with a car parked at the top curb. */
const STREET: StreetMap = {
  width: 60, height: 20, tile: 64,
  solid: (x, y) => y === 8 && x >= 40 && x < 43,
  road: (x, y) => y >= 8 && y < 12 && !(y === 8 && x >= 40 && x < 43),
};
/** The same street, but a dead end at x = 30. */
const DEAD_END: StreetMap = { ...STREET, width: 60, solid: () => false, road: (x, y) => x >= 30 && y >= 7 && y < 13 };

const VIEW: Rect = { x: 20 * 64, y: 5 * 64, w: 1280, h: 720 };
const box = (c: Car) => footprint(c.pose, c.pose.dir);
/** Somebody's body on the ground, as the World scene has it. */
const body = (p: Pt): Rect => ({ x: p.x - 16, y: p.y - 22, w: 32, h: 20 });

/** Runs until a car has come into view. */
function withCar(t: Traffic, view = VIEW, people: Pt[] = []): Car {
  for (let i = 0; i < 6000; i++) {
    t.update(16, view, people);
    const c = t.cars.find((o) => o.seen);
    if (c) return c;
  }
  throw new Error('no car came');
}

describe('the streets', () => {
  it.each(['neighborhood', 'placeholder'])('%s: every drive is smooth, on the right and clear of anything solid', (name) => {
    const m = realMap(name);
    const drives = findDrives(m);
    expect(drives.length).toBeGreaterThan(4);
    const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < m.width && y < m.height;
    for (const d of drives) {
      for (const lane of [keepRight(m, d), keepRight(m, reversed(d))]) {
        expect(lane.length).toBe(d.length);
        for (let i = 0; i < lane.length; i++) {
          const p = lane[i]!;
          if (!allTiles(m, footprint(p, p.dir), (x, y) => !inside(x, y) || !m.solid(x, y))) throw new Error(`touches something at tile ${p.x / 64}, ${p.y / 64}`);
          const middle = { x: Math.floor(p.x / 64), y: Math.floor(p.y / 64) };
          if (inside(middle.x, middle.y) && !m.road(middle.x, middle.y)) throw new Error(`off the road at ${middle.x}, ${middle.y}`);
          if (i) expect(Math.hypot(p.x - lane[i - 1]!.x, p.y - lane[i - 1]!.y)).toBeLessThan(POSE_GAP * 3.5);
        }
      }
    }
  });

  it('the drives reach nearly all of the street tiles on the real map', () => {
    const m = realMap('neighborhood');
    const near = new Set<number>();
    for (const d of findDrives(m)) {
      for (const p of d) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) near.add((Math.floor(p.y / 64) + y) * m.width + Math.floor(p.x / 64) + x);
    }
    let all = 0;
    let reached = 0;
    for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) if (m.road(x, y)) {
      all++;
      if (near.has(y * m.width + x)) reached++;
    }
    expect(reached / all).toBeGreaterThan(0.93);
  });

  it('cars keep to the right, and move over for a parked car', () => {
    const [d] = findDrives(STREET);
    const right = d![0]!.x < d![d!.length - 1]!.x ? d! : reversed(d!);
    const east = keepRight(STREET, right);
    const west = keepRight(STREET, reversed(right));
    const at = (lane: typeof east, tile: number) => lane.find((p) => Math.abs(p.x - tile * 64) < POSE_GAP)!.y;
    expect(at(east, 15)).toBeGreaterThan(10 * 64 + 20);
    expect(at(west, 15)).toBeLessThan(10 * 64 - 20);
    expect(at(west, 41)).toBeGreaterThan(9 * 64 + 26);
  });
});

describe('traffic', () => {
  it('cars turn up out of sight, drive past and leave; never more than two', () => {
    const t = new Traffic(STREET, seeded(3));
    const known = new Set<number>();
    let past = 0;
    for (let i = 0; i < 120_000 / 16; i++) {
      t.update(16, VIEW, []);
      expect(t.cars.length).toBeLessThanOrEqual(MAX_CARS);
      for (const c of t.cars) {
        if (!known.has(c.id)) expect(hits(box(c), VIEW), 'popped up in view').toBe(false);
        known.add(c.id);
        if (c.driven > 1500) past++;
      }
    }
    expect(known.size).toBeGreaterThan(4);
    expect(past).toBeGreaterThan(0);
  });

  it('two cars never touch, however long they drive, also at a dead end', () => {
    for (const m of [STREET, DEAD_END]) {
      const t = new Traffic(m, seeded(8));
      const view = { ...VIEW, x: 28 * 64 };
      let pairs = 0;
      for (let i = 0; i < 600_000 / 33; i++) {
        t.update(33, view, []);
        const [a, b] = t.cars;
        if (a && b) {
          pairs++;
          expect(hits(box(a), box(b))).toBe(false);
        }
      }
      expect(pairs).toBeGreaterThan(0);
    }
  });

  it('stops well short of someone standing in the road, beeps twice, then turns around and leaves', () => {
    const t = new Traffic(STREET, seeded(3));
    const twins = [{ x: 30 * 64, y: 9 * 64 }, { x: 30 * 64, y: 11 * 64 + 10 }]; // one in each lane
    const c = withCar(t, VIEW, twins);
    const way = c.pose.dir;
    let beeps = 0;
    let closest = Infinity;
    let turned = false;
    for (let i = 0; i < 60_000 / 16 && t.cars.includes(c); i++) {
      beeps += t.update(16, VIEW, twins).filter((b) => b === c).length;
      const b = box(c);
      closest = Math.min(closest, Math.max(b.x - 30 * 64, 30 * 64 - (b.x + b.w)));
      if (c.back || c.pose.dir !== way) turned = true;
    }
    expect(closest).toBeGreaterThan(40);
    expect(beeps).toBe(2);
    expect(turned).toBe(true);
    expect(t.cars.includes(c)).toBe(false);
  });

  it('slows right down to pass someone standing beside its lane', () => {
    const t = new Traffic(STREET, seeded(3));
    const c = withCar(t);
    const beside = [{ x: 30 * 64, y: 10 * 64 + 12 }]; // between the lanes
    let slowest = Infinity;
    for (let i = 0; i < 20_000 / 16 && t.cars.includes(c); i++) {
      t.update(16, VIEW, beside);
      if (Math.abs(c.pose.x - 30 * 64) < 60) slowest = Math.min(slowest, c.speed);
      expect(hits(box(c), body(beside[0]!))).toBe(false);
    }
    expect(slowest).toBeGreaterThan(0);
    expect(slowest).toBeLessThanOrEqual(PASSING_SPEED);
  });

  it('drives on once the road is clear again', () => {
    const t = new Traffic(STREET, seeded(3));
    const twins = [{ x: 30 * 64, y: 9 * 64 }, { x: 30 * 64, y: 11 * 64 + 10 }]; // one in each lane
    const c = withCar(t, VIEW, twins);
    for (let i = 0; i < (GIVE_UP_MS * 0.7) / 16; i++) t.update(16, VIEW, twins);
    expect(c.speed).toBe(0);
    const from = c.at;
    for (let i = 0; i < 3000 / 16; i++) t.update(16, VIEW, []);
    expect(c.at).toBeGreaterThan(from + 20);
  });

  it('a car never moves onto anyone, whatever they do', () => {
    // two children run about on the street, sometimes straight at the car, at walking and biking speed
    for (const seed of [1, 2, 3, 4]) {
      const rand = seeded(seed);
      const t = new Traffic(DEAD_END, seeded(seed + 50));
      const view = { ...VIEW, x: 28 * 64 };
      const kids = [{ x: 34 * 64, y: 9 * 64, vx: 0, vy: 0, v: 240 }, { x: 40 * 64, y: 11 * 64, vx: 0, vy: 0, v: 420 }];
      for (let i = 0; i < 300_000 / 16; i++) {
        for (const k of kids) {
          if (rand() < 0.03) {
            const c = t.cars[0];
            const a = c && rand() < 0.4 ? Math.atan2(c.pose.y - k.y, c.pose.x - k.x) : rand() * Math.PI * 2;
            const go = rand() < 0.75 ? k.v : 0;
            [k.vx, k.vy] = [Math.cos(a) * go, Math.sin(a) * go];
          }
          const to = { x: Math.min(48 * 64, Math.max(30 * 64, k.x + k.vx * 0.016)), y: Math.min(13 * 64, Math.max(7 * 64, k.y + k.vy * 0.016)) };
          // the car is solid: they bump into it instead of walking in
          if (!t.cars.some((c) => hits(box(c), body(to)))) Object.assign(k, to);
        }
        const before = t.cars.map((c) => ({ c, pose: c.pose }));
        t.update(16, view, kids);
        for (const { c, pose } of before) {
          if (c.pose === pose || (c.pose.x === pose.x && c.pose.y === pose.y && c.pose.dir === pose.dir)) continue;
          for (const k of kids) expect(hits(box(c), body(k)), `seed ${seed}, frame ${i}`).toBe(false);
        }
      }
    }
  });

  it('turns around at a dead end without leaving the road', () => {
    const t = new Traffic(DEAD_END, seeded(5));
    const c = withCar(t, { ...VIEW, x: 28 * 64 });
    let turned = false;
    for (let i = 0; i < 60_000 / 16 && t.cars.includes(c); i++) {
      t.update(16, { ...VIEW, x: 28 * 64 }, []);
      turned ||= c.back !== false;
      const b = box(c);
      expect(b.x).toBeGreaterThanOrEqual(30 * 64 - 1);
      expect(b.y).toBeGreaterThanOrEqual(7 * 64 - 1);
      expect(b.y + b.h).toBeLessThanOrEqual(13 * 64 + 1);
    }
    expect(turned || c.pose.x > 0).toBe(true);
    expect(t.cars.includes(c)).toBe(false);
  });

  it('comes past home, and no cars come where there is no street', () => {
    const m = realMap('neighborhood');
    const home = new Traffic(m, seeded(2));
    withCar(home, { x: 84 * 64 - 640, y: 77 * 64 - 360, w: 1280, h: 720 });
    const woods = new Traffic(m, seeded(2));
    for (let i = 0; i < 5000; i++) woods.update(16, { x: 90 * 64, y: 10 * 64, w: 1280, h: 720 }, []);
    expect(woods.cars).toHaveLength(0);
  });
});
