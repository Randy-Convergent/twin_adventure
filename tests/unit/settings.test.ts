import { beforeEach, describe, expect, it } from 'vitest';
import { exportFile, importFile } from '../../src/services/save';
import {
  GUIDE_ARROW_KEY, TEXT_SPEEDS, TEXT_SPEED_KEY, loadSettings, nextTextSpeed, setGuideArrow, setTextSpeed, settings, type TextSpeed,
} from '../../src/services/settings';

/** A pretend localStorage. */
function fakeStore(start: Record<string, string> = {}) {
  const m = new Map(Object.entries(start));
  return {
    get length() { return m.size; },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

describe('reading and help settings', () => {
  beforeEach(() => loadSettings(null));

  it('start with normal text and the arrow on', () => {
    expect(settings()).toEqual({ textSpeed: 'normal', guideArrow: true });
  });

  it('are remembered for the next visit', () => {
    const store = fakeStore();
    setTextSpeed(store, 'slow');
    setGuideArrow(store, false);
    loadSettings(null);
    expect(settings()).toEqual({ textSpeed: 'normal', guideArrow: true });
    loadSettings(store);
    expect(settings()).toEqual({ textSpeed: 'slow', guideArrow: false });
    setGuideArrow(store, true);
    loadSettings(store);
    expect(settings().guideArrow).toBe(true);
  });

  it('ignore a saved speed this version does not know', () => {
    loadSettings(fakeStore({ [TEXT_SPEED_KEY]: 'toString', [GUIDE_ARROW_KEY]: '0' }));
    expect(settings()).toEqual({ textSpeed: 'normal', guideArrow: false });
  });

  it('still work when the browser refuses storage', () => {
    const refuse = () => { throw new Error('private mode'); };
    const store = { getItem: refuse, setItem: refuse };
    expect(() => loadSettings(store)).not.toThrow();
    setTextSpeed(store, 'fast');
    setGuideArrow(store, false);
    expect(settings()).toEqual({ textSpeed: 'fast', guideArrow: false });
  });

  it('go through every speed and back around', () => {
    const seen: TextSpeed[] = ['slow'];
    for (let i = 0; i < 3; i++) seen.push(nextTextSpeed(seen[i]!));
    expect(seen).toEqual(['slow', 'normal', 'fast', 'instant']);
    expect(nextTextSpeed('instant')).toBe('slow');
  });

  it('each speed is quicker than the one before', () => {
    const { slow, normal, fast, instant } = TEXT_SPEEDS;
    const perLetter = [slow, normal, fast, instant].map((s) => s.delay / s.letters);
    expect(perLetter).toEqual([...perLetter].sort((a, b) => b - a));
    expect(new Set(perLetter).size).toBe(4);
  });

  it('travel in the save file', () => {
    const ipad = fakeStore({ 'twin-adventure.save': JSON.stringify({ version: 1, scenario: 'lilly', quests: {} }) });
    setTextSpeed(ipad, 'instant');
    setGuideArrow(ipad, false);
    const pc = fakeStore();
    expect(importFile(pc, exportFile(ipad))).not.toBeNull();
    loadSettings(null);
    loadSettings(pc);
    expect(settings()).toEqual({ textSpeed: 'instant', guideArrow: false });
  });
});
