import { describe, expect, it } from 'vitest';
import { BOUNCE_HEIGHTS, Bounce, MAX_LEVEL, TIMING_WINDOW_MS, bounceMs, matAt, onMat } from '../../src/services/trampoline';

/** Runs a bounce until it lands (or takes off again), in 10 ms steps. Returns the highest point and the next take-off. */
function untilLanding(b: Bounce, onMatNow = true, pressAtMsLeft?: number): { peak: number; next: number | null } {
  let peak = 0;
  let left = bounceMs(BOUNCE_HEIGHTS[b.level]!);
  for (let i = 0; i < 1000; i++) {
    if (pressAtMsLeft !== undefined && left <= pressAtMsLeft) {
      b.press(onMatNow);
      pressAtMsLeft = undefined;
    }
    const r = b.update(10, onMatNow);
    left -= 10;
    peak = Math.max(peak, r.height);
    if (r.takeOff !== null || !b.airborne) return { peak, next: r.takeOff };
  }
  throw new Error('never landed');
}

describe('trampoline mat', () => {
  it('is an ellipse around the middle of its marker tile', () => {
    const m = matAt(10, 5, 64);
    expect(m).toMatchObject({ x: 672, y: 352 });
    expect(onMat(m, 672, 352)).toBe(true);
    expect(onMat(m, 672 + m.rx - 1, 352)).toBe(true);
    expect(onMat(m, 672 + m.rx + 1, 352)).toBe(false);
    expect(onMat(m, 672, 352 + m.ry + 1)).toBe(false);
    expect(onMat(m, 672 + m.rx * 0.8, 352 + m.ry * 0.8)).toBe(false); // outside the rounded corner
  });
});

describe('Bounce', () => {
  it('hops by itself on the mat, and not off it', () => {
    const off = new Bounce();
    expect(off.update(16, false)).toEqual({ height: 0, takeOff: null });
    expect(off.airborne).toBe(false);
    const b = new Bounce();
    expect(b.update(16, true).takeOff).toBe(0);
    const { peak, next } = untilLanding(b);
    expect(peak).toBeCloseTo(BOUNCE_HEIGHTS[0], 0);
    expect(next).toBe(0); // and again
  });

  it('jump on the mat makes a big bounce at once; off the mat it does nothing', () => {
    expect(new Bounce().press(false)).toBeNull();
    const b = new Bounce();
    expect(b.press(true)).toBe(1);
    expect(untilLanding(b).peak).toBeCloseTo(BOUNCE_HEIGHTS[1], 0);
  });

  it('a press during a little hop makes the next bounce big', () => {
    const b = new Bounce();
    b.update(16, true);
    b.update(16, true);
    expect(b.press(true)).toBeNull();
    expect(untilLanding(b).next).toBe(1);
  });

  it('goes higher with each press just before landing, up to the top level', () => {
    const b = new Bounce();
    b.press(true);
    const levels = [];
    for (let i = 0; i < 4; i++) levels.push(untilLanding(b, true, TIMING_WINDOW_MS - 20).next);
    expect(levels).toEqual([2, 3, 4, 4]);
    expect(MAX_LEVEL).toBe(4);
    expect(untilLanding(b).peak).toBeCloseTo(BOUNCE_HEIGHTS[MAX_LEVEL], 0);
  });

  it('a press too early does not count, and a bounce with no press in time comes down a step', () => {
    const b = new Bounce();
    b.press(true);
    expect(untilLanding(b, true, TIMING_WINDOW_MS - 20).next).toBe(2);
    const early = bounceMs(BOUNCE_HEIGHTS[2]) - 40; // just after take-off
    expect(untilLanding(b, true, early).next).toBe(1);
    expect(untilLanding(b).next).toBe(0);
    expect(untilLanding(b).next).toBe(0);
  });

  it('higher bounces hang in the air longer', () => {
    expect(bounceMs(30)).toBeGreaterThan(400);
    expect(bounceMs(30)).toBeLessThan(440);
    expect(bounceMs(BOUNCE_HEIGHTS[MAX_LEVEL])).toBeGreaterThan(bounceMs(BOUNCE_HEIGHTS[1]));
  });

  it('coming down off the mat ends the bouncing, and land() stops it at once', () => {
    const b = new Bounce();
    b.press(true);
    expect(untilLanding(b, false)).toMatchObject({ next: null });
    expect(b.airborne).toBe(false);
    expect(b.level).toBe(0);
    b.press(true);
    b.update(100, true);
    b.land();
    expect(b.airborne).toBe(false);
    expect(b.update(16, false).height).toBe(0);
  });
});
