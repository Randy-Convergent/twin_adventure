import { describe, expect, it } from 'vitest';
import { Choice, SETTLE_MS, choiceKey, choicePush } from '../../src/services/choice';

const key = (code: string, k = code) => choiceKey({ code, key: k });

describe('keys that pick a button', () => {
  it('takes the arrows and WASD, so either player can pick', () => {
    for (const c of ['ArrowLeft', 'ArrowUp', 'KeyA', 'KeyW']) expect(key(c), c).toBe('prev');
    for (const c of ['ArrowRight', 'ArrowDown', 'KeyD', 'KeyS']) expect(key(c), c).toBe('next');
  });

  it("takes both players' Action and Jump keys", () => {
    for (const c of ['Space', 'KeyE', 'KeyJ', 'Enter', 'Slash', 'ShiftRight', 'Period']) expect(key(c), c).toBe('ok');
    expect(key('NumpadEnter', 'Enter')).toBe('ok');
  });

  it('leaves the other keys alone (Esc still leaves the minigame)', () => {
    for (const c of ['Escape', 'KeyP', 'KeyQ', 'KeyN']) expect(key(c), c).toBeUndefined();
  });

  it('takes any way a controller is pushed', () => {
    expect([choicePush('left'), choicePush('up')]).toEqual(['prev', 'prev']);
    expect([choicePush('right'), choicePush('down')]).toEqual(['next', 'next']);
  });
});

describe('picking a button', () => {
  it('can start on another button, and settle sooner', () => {
    const c = new Choice(3, 1, 300);
    expect(c.picked).toBe(1);
    c.tick(299);
    expect(c.input('ok')).toBe(false);
    c.tick(1);
    expect(c.input('ok')).toBe(true);
  });

  it('starts on the first, moves along the row and stops at the ends', () => {
    const c = new Choice(3);
    c.tick(SETTLE_MS);
    c.input('prev');
    expect(c.picked).toBe(0);
    for (const at of [1, 2, 2]) {
      expect(c.input('next')).toBe(false);
      expect(c.picked).toBe(at);
    }
    expect(c.input('ok')).toBe(true);
  });

  it('does nothing at first, while the twins may still be tapping at the game', () => {
    const c = new Choice(2);
    c.tick(SETTLE_MS - 1);
    expect(c.input('ok')).toBe(false);
    c.input('next');
    expect(c.picked).toBe(0);
    c.tick(1);
    expect(c.input('ok')).toBe(true);
  });

  it('is ready for a tap at the same moment as for keys', () => {
    const c = new Choice(2);
    expect(c.ready).toBe(false);
    c.tick(SETTLE_MS);
    expect(c.ready).toBe(true);
  });
});
