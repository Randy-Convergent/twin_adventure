import { describe, expect, it } from 'vitest';
import { MAX_SHARPNESS, sharpness } from '../../src/services/sharpness';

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
