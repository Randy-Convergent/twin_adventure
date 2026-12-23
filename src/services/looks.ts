/**
 * Seasonal looks, in plain TypeScript (tests/unit/looks.test.ts): what the neighborhood can be
 * dressed in, and whether each look is on.
 *
 * Every look starts off. The snow and the lights come on as the surprise at the end of the
 * Christmas party (`snowyNight` in party.ts), or with their switches on the Settings page. A look
 * switched on during its season goes away when the season ends, so the snow doesn't lie there in
 * spring; one switched on at any other time stays until it is switched off. The choices travel in
 * the save file like every other `twin-adventure.*` key.
 *
 * To add another season, add its looks here and draw them (objects/snow.ts and objects/holiday-lights.ts are the
 * examples); the Settings page has a button for each.
 */
import type { SettingStore } from './quests';

export type LookId = 'snow' | 'lights';

interface Look {
  /** The name on its button on the Settings page. */
  label: string;
  /** The first and last day (MM-DD, by the device's clock) of its season. It may run past New Year. */
  from: string;
  to: string;
}

export const LOOKS: Readonly<Record<LookId, Look>> = {
  snow: { label: 'Snow', from: '12-01', to: '01-06' },
  lights: { label: 'Christmas lights', from: '12-01', to: '01-06' },
};

export const LOOK_IDS = Object.keys(LOOKS) as LookId[];

export const lookKey = (id: LookId): string => `twin-adventure.look-${id}`;

/** Until when each look is on: a day (YYYY-MM-DD, its last), or until someone switches it off. One that isn't here is off. */
const ALWAYS = '1';
let until: Partial<Record<LookId, string>> = {};

const pad = (n: number) => String(n).padStart(2, '0');
const monthDay = (d: Date) => `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Is `now` in this look's season? */
export function inSeason(id: LookId, now: Date): boolean {
  const { from, to } = LOOKS[id];
  const day = monthDay(now);
  return from <= to ? day >= from && day <= to : day >= from || day <= to;
}

/** The last day of the season `now` is in. */
function seasonEnd(id: LookId, now: Date): string {
  const { from, to } = LOOKS[id];
  const nextYear = from > to && monthDay(now) >= from;
  return `${now.getFullYear() + (nextYear ? 1 : 0)}-${to}`;
}

export function lookOn(id: LookId, now = new Date()): boolean {
  const last = until[id];
  return last !== undefined && (last === ALWAYS || `${now.getFullYear()}-${monthDay(now)}` <= last);
}

export function setLook(store: SettingStore | null, id: LookId, turnOn: boolean, now = new Date()): void {
  const last = turnOn ? (inSeason(id, now) ? seasonEnd(id, now) : ALWAYS) : undefined;
  until[id] = last;
  try {
    store?.setItem(lookKey(id), last ?? '0');
  } catch {
    // nothing to do: the choice still works until the page reloads
  }
}

/** All of them on (the Christmas surprise) or off (a new adventure). */
export function setAllLooks(store: SettingStore | null, turnOn: boolean, now = new Date()): void {
  for (const id of LOOK_IDS) setLook(store, id, turnOn, now);
}

/** Read the saved choices (when the game starts, and after a save file replaced them). */
export function loadLooks(store: SettingStore | null): void {
  until = {};
  try {
    for (const id of LOOK_IDS) {
      const v = store?.getItem(lookKey(id));
      if (v && (v === ALWAYS || /^\d{4}-\d\d-\d\d$/.test(v))) until[id] = v;
    }
  } catch {
    // private mode: they start off
  }
}
