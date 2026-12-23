import { beforeEach, describe, expect, it } from 'vitest';
import { inSeason, loadLooks, lookKey, lookOn, setLook } from '../../src/services/looks';

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);
const CHRISTMAS = day(2026, 12, 23);
const SPRING = day(2027, 3, 21);

function fakeStore(start: Record<string, string> = {}) {
  const m = new Map(Object.entries(start));
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

describe('seasonal looks', () => {
  beforeEach(() => loadLooks(null));

  it('come on by themselves from December 1 through January 6', () => {
    for (const id of ['snow', 'lights'] as const) {
      expect(inSeason(id, day(2026, 11, 30))).toBe(false);
      expect(inSeason(id, day(2026, 12, 1))).toBe(true);
      expect(inSeason(id, new Date(2027, 0, 6, 23, 59))).toBe(true);
      expect(inSeason(id, day(2027, 1, 7))).toBe(false);
      expect(lookOn(id, CHRISTMAS)).toBe(true);
      expect(lookOn(id, SPRING)).toBe(false);
    }
  });

  it('switch on and off one by one, and are remembered', () => {
    const store = fakeStore();
    setLook(store, 'snow', false, CHRISTMAS);
    expect([lookOn('snow', CHRISTMAS), lookOn('lights', CHRISTMAS)]).toEqual([false, true]);
    loadLooks(null);
    expect(lookOn('snow', CHRISTMAS)).toBe(true);
    loadLooks(store);
    expect([lookOn('snow', CHRISTMAS), lookOn('lights', CHRISTMAS)]).toEqual([false, true]);
  });

  it('can be on in spring if someone wants them', () => {
    const store = fakeStore();
    setLook(store, 'lights', true, SPRING);
    loadLooks(store);
    expect(lookOn('lights', SPRING)).toBe(true);
  });

  it('off and on again in December still ends with the season', () => {
    const store = fakeStore();
    setLook(store, 'snow', false, CHRISTMAS);
    setLook(store, 'snow', true, CHRISTMAS);
    loadLooks(store);
    expect(lookOn('snow', CHRISTMAS)).toBe(true);
    expect(lookOn('snow', SPRING)).toBe(false);
  });

  it('follow the calendar when the saved choice makes no sense or storage is refused', () => {
    loadLooks(fakeStore({ [lookKey('snow')]: 'maybe' }));
    expect(lookOn('snow', CHRISTMAS)).toBe(true);
    const refuse = () => { throw new Error('private mode'); };
    const store = { getItem: refuse, setItem: refuse };
    expect(() => loadLooks(store)).not.toThrow();
    setLook(store, 'snow', false, CHRISTMAS);
    expect(lookOn('snow', CHRISTMAS)).toBe(false);
  });
});
