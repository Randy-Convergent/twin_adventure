import { beforeEach, describe, expect, it } from 'vitest';
import { LOOK_IDS, inSeason, loadLooks, lookKey, lookOn, setAllLooks, setLook } from '../../src/services/looks';

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);
const CHRISTMAS = day(2026, 12, 23);
const SPRING = day(2027, 3, 21);

function fakeStore(start: Record<string, string> = {}) {
  const m = new Map(Object.entries(start));
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

describe('seasonal looks', () => {
  beforeEach(() => loadLooks(null));

  it('start off, also in December', () => {
    for (const id of LOOK_IDS) {
      expect(lookOn(id, CHRISTMAS)).toBe(false);
      expect(lookOn(id, SPRING)).toBe(false);
    }
  });

  it('have a season from December 1 through January 6', () => {
    for (const id of LOOK_IDS) {
      expect(inSeason(id, day(2026, 11, 30))).toBe(false);
      expect(inSeason(id, day(2026, 12, 1))).toBe(true);
      expect(inSeason(id, new Date(2027, 0, 6, 23, 59))).toBe(true);
      expect(inSeason(id, day(2027, 1, 7))).toBe(false);
    }
  });

  it('switch on and off one by one, and are remembered', () => {
    const store = fakeStore();
    setLook(store, 'snow', true, CHRISTMAS);
    expect([lookOn('snow', CHRISTMAS), lookOn('lights', CHRISTMAS)]).toEqual([true, false]);
    loadLooks(null);
    expect(lookOn('snow', CHRISTMAS)).toBe(false);
    loadLooks(store);
    expect([lookOn('snow', CHRISTMAS), lookOn('lights', CHRISTMAS)]).toEqual([true, false]);
    setLook(store, 'snow', false, CHRISTMAS);
    loadLooks(store);
    expect(lookOn('snow', CHRISTMAS)).toBe(false);
  });

  it('come on together after the Christmas party, stay in the saved game, and go when the season ends', () => {
    const store = fakeStore();
    setAllLooks(store, true, CHRISTMAS);
    loadLooks(store);
    for (const id of LOOK_IDS) {
      expect(lookOn(id, day(2027, 1, 6))).toBe(true);
      expect(lookOn(id, day(2027, 1, 7))).toBe(false);
      expect(lookOn(id, day(2027, 12, 1))).toBe(false); // and they don't come back by themselves next year
    }
    setAllLooks(store, true, day(2027, 1, 2)); // in January the season ends the same year
    expect([day(2027, 1, 6), day(2027, 1, 7), day(2027, 12, 25)].map((d) => lookOn('snow', d))).toEqual([true, false, false]);
  });

  it('are put away for a new adventure', () => {
    const store = fakeStore();
    setAllLooks(store, true, CHRISTMAS);
    setAllLooks(store, false, CHRISTMAS);
    expect(LOOK_IDS.some((id) => lookOn(id, CHRISTMAS))).toBe(false);
    loadLooks(store);
    expect(LOOK_IDS.some((id) => lookOn(id, CHRISTMAS))).toBe(false);
  });

  it('can be on in spring if someone wants them', () => {
    const store = fakeStore();
    setLook(store, 'lights', true, SPRING);
    loadLooks(store);
    expect(lookOn('lights', SPRING)).toBe(true);
  });

  it('start off when the saved choice makes no sense (or is from before they were a surprise) or storage is refused', () => {
    loadLooks(fakeStore({ [lookKey('snow')]: 'maybe', [lookKey('lights')]: 'auto' }));
    expect(LOOK_IDS.some((id) => lookOn(id, CHRISTMAS))).toBe(false);
    const refuse = () => { throw new Error('private mode'); };
    const store = { getItem: refuse, setItem: refuse };
    expect(() => loadLooks(store)).not.toThrow();
    setLook(store, 'snow', true, CHRISTMAS);
    expect(lookOn('snow', CHRISTMAS)).toBe(true);
  });
});
