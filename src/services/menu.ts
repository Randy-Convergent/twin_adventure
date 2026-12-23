/**
 * The pause menu's rules, in plain TypeScript so they are easy to test (tests/unit/menu.test.ts).
 * The HUD scene draws the menu; the World scene pauses while it is open.
 */

/** What each button on the pause menu does. */
export type MenuAction = 'resume' | 'map' | 'quests' | 'controls' | 'settings' | 'save' | 'restart' | 'title';

/** The main page, in reading order (two columns on screen). */
export const MENU_ITEMS: readonly { action: MenuAction; label: string }[] = [
  { action: 'resume', label: 'Resume' },
  { action: 'map', label: 'Map' },
  { action: 'quests', label: 'Quests' },
  { action: 'controls', label: 'Controls' },
  { action: 'settings', label: 'Settings' },
  { action: 'save', label: 'Save file' },
  { action: 'restart', label: 'Start over' },
  { action: 'title', label: 'Title screen' },
];

/**
 * Actions that lose the adventure so far: the menu asks "Are you sure?" first. Going to the title
 * screen doesn't: the adventure is saved, and the title screen offers to continue it.
 */
export function needsConfirm(action: MenuAction): boolean {
  return action === 'restart';
}

/** Keys that open and close the menu (Esc first closes the map if it is open). */
export const MENU_KEYS = ['Escape', 'p', 'P'] as const;

/** How the game is played, shown on the Controls page. */
export const CONTROLS: readonly [string, string][] = [
  ['Walk', 'Arrow keys or WASD  ·  iPad: drag the joystick'],
  ['Action', 'E or Enter (talk, open, read)  ·  iPad: Action button'],
  ['Jump', 'Space or J  ·  iPad: Jump button'],
  ['Swap twins', 'Q or Tab  ·  iPad: Swap button'],
  ['Flashlight', 'F (P2: comma)  ·  iPad: Light button  ·  LB or ZL'],
  ['Map, stickers', 'M, B  ·  the map and star buttons'],
  ['Sound on/off', 'N  ·  the speaker button'],
  ['Menu', 'Esc or P  ·  the menu button'],
  ['Controller', 'Stick walk · A Action · B Jump · Y Swap · Start Menu'],
  ['One Joy-Con', 'Hold sideways: bottom button Action, sides Jump'],
  ['2 players', 'P1: WASD, E, Space  ·  P2: arrows, Enter, Right Shift'],
];

/** One line on the Quests page. */
export interface QuestLine {
  id: string;
  /** The quest the HUD's goal line follows. */
  tracked?: boolean;
  title: string;
  state: 'active' | 'available' | 'done';
  /** The current goal (active), or who offers it (available). Names still in {braces}. */
  note: string;
}

/** How many lines fit on the Quests page. */
export const QUEST_LINES = 7;

/**
 * What the Quests page shows: what the twins can do now comes first (the quest they follow, the
 * others under way, then the ones on offer), and the finished ones after that. When they don't all
 * fit, the last line says how many more there are.
 */
export function questPage(quests: readonly QuestLine[], max = QUEST_LINES): { text: string; state: QuestLine['state'] }[] {
  const rank = (q: QuestLine) => (q.tracked ? 0 : q.state === 'active' ? 1 : q.state === 'available' ? 2 : 3);
  const all = [...quests].sort((a, b) => rank(a) - rank(b)); // (sort keeps the order of equals)
  const line = (q: QuestLine) => ({ text: questLineText(q), state: q.state });
  if (all.length <= max) return all.map(line);
  const rest = all.slice(max - 1);
  const done = rest.every((q) => q.state === 'done');
  return [...all.slice(0, max - 1).map(line), done ? { text: `✓ ${rest.length} more done`, state: 'done' } : { text: `... and ${rest.length} more`, state: 'available' }];
}

/** A quest's line on the Quests page, e.g. "✓ The lost basketball" or "★ The lost basketball: Find the ball". */
export function questLineText(q: QuestLine): string {
  if (q.state === 'done') return `✓ ${q.title}`;
  if (q.state === 'active') return `${q.tracked ? '★' : '•'} ${q.title}: ${q.note}`;
  return `! ${q.title}: ${q.note}`;
}

/** Volume levels the Settings page steps through (0 is silent, 1 is full). */
export const VOLUME_STEPS: readonly number[] = [0, 0.25, 0.5, 0.75, 1];

/** The next volume step up (dir 1) or down (dir -1) from v, staying within 0..1. */
export function stepVolume(v: number, dir: 1 | -1): number {
  let i = 0;
  VOLUME_STEPS.forEach((s, k) => {
    if (Math.abs(s - v) < Math.abs(VOLUME_STEPS[i]! - v)) i = k;
  });
  return VOLUME_STEPS[Math.min(VOLUME_STEPS.length - 1, Math.max(0, i + dir))]!;
}

/** A volume as a row of five bars, e.g. 0.5 -> "▮▮▮▯▯" (the first bar is "on" at any sound). */
export function volumeBars(v: number): string {
  const n = Math.round(v * (VOLUME_STEPS.length - 1));
  return '▮'.repeat(n + (v > 0 ? 1 : 0)).padEnd(VOLUME_STEPS.length, '▯').slice(0, VOLUME_STEPS.length);
}
