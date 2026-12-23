/**
 * Seasonal looks, in plain TypeScript (tests/unit/looks.test.ts): what the neighborhood can be
 * dressed in, when each look comes on by itself, and the choice made on the Settings page.
 *
 * A look follows the calendar until someone picks something else. Picking what the calendar says
 * anyway goes back to following it, so switching the snow off and on again in December doesn't
 * leave it lying there in spring. The choices travel in the save file like every other
 * `twin-adventure.*` key.
 *
 * To add another season, add its looks here and draw them (objects/snow.ts and objects/holiday-lights.ts are the
 * examples); the Settings page has a button for each.
 */
import type { SettingStore } from './quests';

export type LookId = 'snow' | 'lights';

interface Look {
  /** The name on its button on the Settings page. */
  label: string;
  /** The first and last day (MM-DD, by the device's clock) it is on by itself. It may run past New Year. */
  from: string;
  to: string;
}

export const LOOKS: Readonly<Record<LookId, Look>> = {
  snow: { label: 'Snow', from: '12-01', to: '01-06' },
  lights: { label: 'Christmas lights', from: '12-01', to: '01-06' },
};

export const LOOK_IDS = Object.keys(LOOKS) as LookId[];

export const lookKey = (id: LookId): string => `twin-adventure.look-${id}`;

/** What was picked on the Settings page; a look that isn't here follows the calendar. */
let picked: Partial<Record<LookId, boolean>> = {};

/** Is `now` one of the days this look comes on by itself? */
export function inSeason(id: LookId, now: Date): boolean {
  const { from, to } = LOOKS[id];
  const pad = (n: number) => String(n).padStart(2, '0');
  const day = `${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return from <= to ? day >= from && day <= to : day >= from || day <= to;
}

export function lookOn(id: LookId, now = new Date()): boolean {
  return picked[id] ?? inSeason(id, now);
}

export function setLook(store: SettingStore | null, id: LookId, on: boolean, now = new Date()): void {
  picked[id] = on === inSeason(id, now) ? undefined : on;
  try {
    store?.setItem(lookKey(id), picked[id] === undefined ? 'auto' : on ? '1' : '0');
  } catch {
    // nothing to do: the choice still works until the page reloads
  }
}

/** Read the saved choices (when the game starts, and after a save file replaced them). */
export function loadLooks(store: SettingStore | null): void {
  picked = {};
  try {
    for (const id of LOOK_IDS) {
      const v = store?.getItem(lookKey(id));
      if (v === '1' || v === '0') picked[id] = v === '1';
    }
  } catch {
    // private mode: the calendar decides
  }
}
