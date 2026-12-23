import { describe, expect, it } from 'vitest';
import { BEAM, beamAt, held, swing } from '../../src/services/flashlight';

describe('the flashlights', () => {
  it('point the way the twin faces, and shine from in front of her', () => {
    for (const [dir, x, y] of [['right', 1, 0], ['left', -1, 0], ['up', 0, -1], ['down', 0, 1]] as const) {
      const { hand, from, angle } = held(dir);
      expect(Math.cos(angle) * x + Math.sin(angle) * y, dir).toBeGreaterThan(0.99);
      expect((from.x - hand.x) * x + (from.y - hand.y) * y, dir).toBeGreaterThan(0);
    }
  });

  it('swing quickly to a new direction, the short way around', () => {
    let a = held('left').angle;
    const up = held('up').angle;
    const first = swing(a, up, 16);
    expect(Math.sin(first)).toBeLessThan(Math.sin(a)); // by way of up-left, not down
    for (let t = 0; t < 400; t += 16) a = swing(a, up, 16);
    expect(Math.cos(a)).toBeCloseTo(Math.cos(up), 2);
    expect(Math.sin(a)).toBeCloseTo(Math.sin(up), 2);
    expect(swing(1, 1, 16)).toBe(1);
  });

  it('light a cone ahead that fades with distance and at its edges, and nothing behind', () => {
    expect(beamAt(-1, 0)).toBe(0);
    expect(beamAt(40, 0)).toBeGreaterThan(0.8);
    expect(beamAt(40, 60)).toBe(0);
    expect(beamAt(250, 60)).toBeGreaterThan(0);
    expect(beamAt(250, 60)).toBeLessThan(beamAt(250, 0));
    expect(beamAt(300, 0)).toBeLessThan(beamAt(100, 0));
    expect(beamAt(BEAM.length, 0)).toBe(0);
    for (let x = 0; x <= BEAM.length; x += 5) expect(beamAt(x, BEAM.half)).toBe(0); // inside its picture
  });
});
