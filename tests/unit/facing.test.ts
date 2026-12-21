import { describe, expect, it } from 'vitest';
import { facingFor } from '../../src/services/facing';
import { CAT, DOG, PERSON } from '../../src/objects/character';

describe('facingFor', () => {
  it('faces the way a four-direction sprite moves', () => {
    expect(facingFor(-5, 1, 'down')).toBe('left');
    expect(facingFor(5, -1, 'down')).toBe('right');
    expect(facingFor(0, -5, 'left')).toBe('up');
    expect(facingFor(1, 5, 'left')).toBe('down');
  });

  it('keeps the old facing when standing still', () => {
    expect(facingFor(0, 0, 'up')).toBe('up');
    expect(facingFor(0, 0, 'down', true)).toBe('down');
  });

  it('keeps a side-only sprite (the cats) walking side-on when it moves up or down', () => {
    // straight up the screen after walking left: still the left walk, not the sitting front view
    expect(facingFor(0, -5, 'left', true)).toBe('left');
    expect(facingFor(0, 5, 'right', true)).toBe('right');
    // mostly vertical with a little sideways drift: face the drift
    expect(facingFor(-1, 8, 'right', true)).toBe('left');
    expect(facingFor(1, -8, 'left', true)).toBe('right');
    // starting from sitting (facing us) and heading straight up: pick a side walk
    expect(facingFor(0, -5, 'down', true)).toBe('right');
  });
});

describe('sheet layouts', () => {
  it('only the cats are side-only (their sheets have no up or down walk)', () => {
    expect(CAT.sideOnly).toBe(true);
    expect(DOG.sideOnly).toBeFalsy();
    expect(PERSON.sideOnly).toBeFalsy();
  });
});
