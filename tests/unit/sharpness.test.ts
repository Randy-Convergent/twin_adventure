import { describe, expect, it } from 'vitest';
import { MAX_SHARPNESS, SlowFrames, sharpness } from '../../src/services/sharpness';

describe('how fine the canvas is on the title and the endings', () => {
  it('has one pixel for each pixel of the screen', () => {
    expect(sharpness(1920, 1080, 1)).toBe(1.5);
    expect(sharpness(1080, 810, 2)).toBeCloseTo(1.6875); // an iPad: the width decides
    expect(sharpness(844, 390, 3)).toBeCloseTo(1.625); // a phone: the height decides
    expect(sharpness(3840, 2160, 1)).toBe(3);
  });

  it('is never coarser than usual, and has a limit', () => {
    expect(sharpness(800, 450, 1)).toBe(1);
    expect(sharpness(0, 0, 1)).toBe(1); // the page has no size yet
    expect(sharpness(7680, 4320, 2)).toBe(MAX_SHARPNESS);
  });
});

describe('a device too slow for the finer canvas', () => {
  /** Runs frames that take these times; was any of them called too slow? */
  const run = (gaps: number[]) => {
    const slow = new SlowFrames();
    let now = 0;
    return [0, ...gaps].map((g) => slow.frame((now += g))).includes(true);
  };

  it('is noticed after ten slow frames', () => {
    expect(run(Array(9).fill(100))).toBe(false);
    expect(run(Array(10).fill(100))).toBe(true);
    expect(run([...Array(30).fill(16), ...Array(10).fill(100)])).toBe(true); // it got slow later
  });

  it('is not one that runs well, or stops for a moment', () => {
    expect(run(Array(60).fill(16.7))).toBe(false);
    expect(run(Array(60).fill(33.4))).toBe(false);
    expect(run([900, 400, ...Array(20).fill(16.7), 60_000, ...Array(20).fill(16.7)])).toBe(false);
  });
});
