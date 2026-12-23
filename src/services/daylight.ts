/**
 * Day and night, in plain TypeScript (tests/unit/daylight.test.ts). The neighborhood goes slowly
 * around: day, sunset, night, sunrise. The Settings page can also keep it always day or always
 * night. Night is only a color laid over the world, and never so dark that paths, people and clues
 * are hard to find. Nothing in the quests depends on it.
 */
import type { SettingStore } from './quests';

export type TimeOfDay = 'changes' | 'day' | 'night';

/** The choices on the Settings page, in the order the button goes through them. */
export const TIMES: Readonly<Record<TimeOfDay, string>> = { changes: 'day and night', day: 'always day', night: 'always night' };
const ORDER = Object.keys(TIMES) as TimeOfDay[];

export const nextTime = (t: TimeOfDay): TimeOfDay => ORDER[(ORDER.indexOf(t) + 1) % ORDER.length]!;

const MIN = 60_000;
/** How long each part lasts (ms). Tune here. */
export const PARTS = { day: 5 * MIN, sunset: 1.25 * MIN, night: 4 * MIN, sunrise: 1.25 * MIN } as const;
export const CYCLE_MS = PARTS.day + PARTS.sunset + PARTS.night + PARTS.sunrise;
/** The game opens in the afternoon, so even a short visit gets to see the sun go down. */
export const START_MS = PARTS.day - 2 * MIN;

type Rgb = readonly [number, number, number];
/** The color laid over the world (it multiplies what is under it, so white changes nothing). */
const NOON: Rgb = [255, 255, 255];
const NIGHT: Rgb = [104, 120, 190];
const SUNSET: Rgb = [255, 186, 140];
const SUNRISE: Rgb = [255, 200, 190];

export interface Sky {
  /** 0 in the day, 1 at night: how strongly lamps, windows and Christmas lights glow. */
  dark: number;
  color: Rgb;
}

/** Would you call this night? From the end of sunset until the sky starts to turn pink. People talk differently then (small-talk.ts). */
export const isNight = (sky: Sky): boolean => sky.dark >= 0.5;

const mix = (a: Rgb, b: Rgb, k: number): Rgb => [0, 1, 2].map((i) => Math.round(a[i]! + (b[i]! - a[i]!) * k)) as unknown as Rgb;

/** The sky `ms` into the cycle, which starts in the morning. */
export function skyAt(ms: number): Sky {
  let t = ((ms % CYCLE_MS) + CYCLE_MS) % CYCLE_MS;
  if (t < PARTS.day) return { dark: 0, color: NOON };
  t -= PARTS.day;
  /** From one light to another by way of a warm one. */
  const turn = (k: number, from: Rgb, warm: Rgb, to: Rgb) => (k < 0.5 ? mix(from, warm, k * 2) : mix(warm, to, k * 2 - 1));
  if (t < PARTS.sunset) {
    const k = t / PARTS.sunset;
    return { dark: Math.max(0, k * 1.6 - 0.6), color: turn(k, NOON, SUNSET, NIGHT) };
  }
  t -= PARTS.sunset;
  if (t < PARTS.night) return { dark: 1, color: NIGHT };
  const k = (t - PARTS.night) / PARTS.sunrise;
  return { dark: Math.max(0, 1 - k * 1.6), color: turn(k, NIGHT, SUNRISE, NOON) };
}

export const TIME_KEY = 'twin-adventure.time-of-day';
let choice: TimeOfDay = 'changes';
/** The clock keeps its time when the world starts again (after a party, or going to the title screen and back). */
let clock = START_MS;

export const timeOfDay = (): TimeOfDay => choice;

export function loadTimeOfDay(store: SettingStore | null): void {
  choice = 'changes';
  try {
    choice = ORDER.find((t) => t === store?.getItem(TIME_KEY)) ?? 'changes';
  } catch {
    // private mode: day and night take turns
  }
}

export function setTimeOfDay(store: SettingStore | null, t: TimeOfDay): void {
  choice = t;
  try {
    store?.setItem(TIME_KEY, t);
  } catch {
    // nothing to do: the choice still works until the page reloads
  }
}

/** Let `dtMs` go by (the clock stands still while it is always day or always night) and say what the sky looks like now. */
export function passTime(dtMs: number): Sky {
  if (choice === 'day') return skyAt(0);
  if (choice === 'night') return skyAt(PARTS.day + PARTS.sunset);
  clock = (clock + dtMs) % CYCLE_MS;
  return skyAt(clock);
}

/**
 * Make it night now, with the whole night still to come (after the Christmas party). A game kept
 * always day goes back to day and night taking turns, or there would be no night to see.
 */
export function startNight(store: SettingStore | null): void {
  if (choice === 'day') setTimeOfDay(store, 'changes');
  setClock(PARTS.day + PARTS.sunset);
}

/** Set the clock: for a new adventure, which opens in the afternoon, and for tests. */
export function setClock(ms: number = START_MS): void {
  clock = ms;
}
