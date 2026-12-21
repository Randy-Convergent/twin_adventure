import { describe, expect, it } from 'vitest';
import { GOAT, HORSE, greetGrazer, spawnGrazer, stepGrazer, type Area } from '../../src/services/grazing';

/** A small repeatable random source (so the tests always see the same walk). */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const pasture: Area = { x: 640, y: 320, width: 896, height: 960 };

describe('pasture animals', () => {
  it('never leave the pasture, however long they wander', () => {
    for (const kind of [GOAT, HORSE]) {
      const rand = seeded(7);
      let s = spawnGrazer(pasture, kind, rand);
      for (let i = 0; i < 20_000; i++) {
        s = stepGrazer(s, pasture, kind, 16, rand);
        expect(s.x).toBeGreaterThanOrEqual(pasture.x + kind.margin);
        expect(s.x).toBeLessThanOrEqual(pasture.x + pasture.width - kind.margin);
        expect(s.y).toBeGreaterThanOrEqual(pasture.y + kind.margin);
        expect(s.y).toBeLessThanOrEqual(pasture.y + pasture.height - kind.margin);
      }
    }
  });

  it('graze for a while, then walk somewhere new facing the way they go', () => {
    const rand = seeded(3);
    let s = spawnGrazer(pasture, GOAT, rand);
    const start = { x: s.x, y: s.y };
    expect(s.mode).toBe('graze');
    s = stepGrazer(s, pasture, GOAT, GOAT.graze[1] + 1, rand);
    expect(s.mode).toBe('walk');
    const before = s.x;
    s = stepGrazer(s, pasture, GOAT, 500, rand);
    if (s.x !== before) expect(s.facing).toBe(s.x < before ? 'left' : 'right');
    for (let i = 0; i < 2000 && s.mode === 'walk'; i++) s = stepGrazer(s, pasture, GOAT, 16, rand);
    expect(s.mode).toBe('graze');
    expect(Math.hypot(s.x - start.x, s.y - start.y)).toBeGreaterThan(0);
  });

  it('do not change the state they were given', () => {
    const rand = seeded(1);
    const s = spawnGrazer(pasture, HORSE, rand);
    const copy = { ...s };
    stepGrazer(s, pasture, HORSE, 100_000, rand);
    expect(s).toEqual(copy);
  });

  it('stop, turn to face a twin and stay put while being talked to', () => {
    const rand = seeded(3);
    const walking = { ...spawnGrazer(pasture, GOAT, rand), mode: 'walk' as const, tx: 1400, ty: 1200, facing: 'right' as const, wait: 0 };
    const greeted = greetGrazer(walking, walking.x - 100, 5000);
    expect(greeted).toMatchObject({ mode: 'graze', facing: 'left', tx: walking.x, ty: walking.y, wait: 5000 });
    expect(walking.mode).toBe('walk'); // the input is not changed
    let s = greeted;
    for (let t = 0; t < 4900; t += 100) s = stepGrazer(s, pasture, GOAT, 100, rand);
    expect([s.x, s.y, s.mode]).toEqual([walking.x, walking.y, 'graze']);
    // a twin straight above or below: keep the facing it had
    expect(greetGrazer(walking, walking.x, 1000).facing).toBe('right');
  });
});
