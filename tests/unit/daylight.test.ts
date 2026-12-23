import { beforeEach, describe, expect, it } from 'vitest';
import { CYCLE_MS, PARTS, START_MS, TIME_KEY, loadTimeOfDay, nextTime, passTime, setClock, setTimeOfDay, skyAt, startNight, timeOfDay } from '../../src/services/daylight';

const bright = (c: readonly number[]) => c[0]! + c[1]! + c[2]!;

describe('day and night', () => {
  beforeEach(() => {
    loadTimeOfDay(null);
    setClock(START_MS);
  });

  it('opens by day and gets dark within a few minutes', () => {
    expect(passTime(0)).toEqual({ dark: 0, color: [255, 255, 255] });
    expect(passTime(2 * 60_000 + PARTS.sunset).dark).toBe(1);
    expect(passTime(PARTS.night + PARTS.sunrise).dark).toBe(0);
  });

  it('changes slowly, without a jump anywhere, all the way around', () => {
    let last = skyAt(CYCLE_MS - 100);
    for (let t = 0; t < CYCLE_MS; t += 100) {
      const now = skyAt(t);
      expect(Math.abs(now.dark - last.dark)).toBeLessThan(0.01);
      now.color.forEach((v, i) => expect(Math.abs(v - last.color[i]!)).toBeLessThanOrEqual(2));
      last = now;
    }
  });

  it('is never too dark to find the way', () => {
    for (let t = 0; t < CYCLE_MS; t += 5000) expect(bright(skyAt(t).color)).toBeGreaterThan(765 * 0.5);
  });

  it('can stay day or night, and goes on from where it was after that', () => {
    setTimeOfDay(null, 'night');
    expect(passTime(CYCLE_MS / 3).dark).toBe(1);
    setTimeOfDay(null, 'day');
    expect(passTime(CYCLE_MS / 2).dark).toBe(0);
    setTimeOfDay(null, 'changes');
    expect(passTime(0)).toEqual(skyAt(START_MS));
  });

  it('can turn to night at once, with the whole night to come, even when it was kept always day', () => {
    for (const [before, after] of [['changes', 'changes'], ['day', 'changes'], ['night', 'night']] as const) {
      setTimeOfDay(null, before);
      setClock();
      startNight(null);
      expect(timeOfDay()).toBe(after);
      expect(passTime(PARTS.night - 1000).dark).toBe(1);
    }
    setTimeOfDay(null, 'changes');
    setClock();
    expect(passTime(0)).toEqual(skyAt(START_MS));
  });

  it('remembers the choice, and ignores one it does not know', () => {
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    setTimeOfDay(store, 'night');
    loadTimeOfDay(null);
    expect(timeOfDay()).toBe('changes');
    loadTimeOfDay(store);
    expect(timeOfDay()).toBe('night');
    m.set(TIME_KEY, 'noon');
    loadTimeOfDay(store);
    expect(timeOfDay()).toBe('changes');
  });

  it('the button goes through all three', () => {
    expect([nextTime('changes'), nextTime('day'), nextTime('night')]).toEqual(['day', 'night', 'changes']);
  });
});
