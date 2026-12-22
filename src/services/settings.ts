/**
 * Reading and help settings, in plain TypeScript (tests/unit/settings.test.ts): how fast the words
 * in the dialogue box appear, and whether the yellow arrow points the way.
 *
 * Shared state, like scenarios.ts: the pause menu's Settings page changes it, the HUD reads the text
 * speed for each new line and World reads the arrow every frame. The choices are kept between
 * visits, and travel in the save file like every other `twin-adventure.*` key.
 */
import type { SettingStore } from './quests';

export type TextSpeed = 'slow' | 'normal' | 'fast' | 'instant';

/** How each speed types a line: `letters` more every `delay` ms. Instant shows the whole line at once. */
export const TEXT_SPEEDS: Readonly<Record<TextSpeed, { label: string; delay: number; letters: number }>> = {
  slow: { label: 'slow', delay: 50, letters: 1 },
  normal: { label: 'normal', delay: 22, letters: 1 },
  // a Phaser timer fires at most once a frame, so going faster means more letters each time
  fast: { label: 'fast', delay: 22, letters: 3 },
  instant: { label: 'all at once', delay: 0, letters: Infinity },
};

const ORDER = Object.keys(TEXT_SPEEDS) as TextSpeed[];

export const TEXT_SPEED_KEY = 'twin-adventure.text-speed';
export const GUIDE_ARROW_KEY = 'twin-adventure.guide-arrow';

export interface Settings {
  textSpeed: TextSpeed;
  /** The yellow arrow by the twins that points at the next goal. */
  guideArrow: boolean;
}

const DEFAULTS: Settings = { textSpeed: 'normal', guideArrow: true };
let current: Settings = { ...DEFAULTS };

export function settings(): Readonly<Settings> {
  return current;
}

/** Read the saved choices (when the game starts, and after a save file replaced them). */
export function loadSettings(store: SettingStore | null): void {
  current = { ...DEFAULTS };
  try {
    const speed = ORDER.find((s) => s === store?.getItem(TEXT_SPEED_KEY));
    if (speed) current.textSpeed = speed;
    current.guideArrow = store?.getItem(GUIDE_ARROW_KEY) !== '0';
  } catch {
    // private mode: the usual settings
  }
}

/** The speed after this one, going around: slow, normal, fast, all at once, slow... */
export function nextTextSpeed(s: TextSpeed): TextSpeed {
  return ORDER[(ORDER.indexOf(s) + 1) % ORDER.length]!;
}

export function setTextSpeed(store: SettingStore | null, speed: TextSpeed): void {
  current.textSpeed = speed;
  write(store, TEXT_SPEED_KEY, speed);
}

export function setGuideArrow(store: SettingStore | null, on: boolean): void {
  current.guideArrow = on;
  write(store, GUIDE_ARROW_KEY, on ? '1' : '0');
}

function write(store: SettingStore | null, key: string, value: string): void {
  try {
    store?.setItem(key, value);
  } catch {
    // nothing to do: the setting still works until the page reloads
  }
}
