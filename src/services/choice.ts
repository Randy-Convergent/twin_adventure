/**
 * Picking one of a row of buttons with keys or a controller ("Play again" or "Done" when a minigame
 * ends), in plain TypeScript: tested in tests/unit/choice.test.ts. ui/choice-buttons.ts draws it.
 *
 * Both players can pick: every direction key and every Action or Jump key works, on either half of
 * the keyboard and on either controller.
 */
import { KEYS, keyButton, type Push } from './players';

export type ChoiceInput = 'prev' | 'next' | 'ok';

/**
 * For this long after the buttons appear, taps, keys and controllers do nothing: the twins may still
 * be tapping away at the game that just ended, and its last hop mustn't also pick a button.
 */
export const SETTLE_MS = 700;

/** What a key does to a row of choices (undefined: it isn't one of the choosing keys). */
export function choiceKey(e: { key: string; code: string }): ChoiceInput | undefined {
  const has = (codes: readonly string[]) => codes.includes(e.code);
  if (has(KEYS.one.left) || has(KEYS.one.up)) return 'prev';
  if (has(KEYS.one.right) || has(KEYS.one.down)) return 'next';
  if (e.key === 'Enter') return 'ok'; // (the number pad's Enter too)
  const pressed = [KEYS.one, KEYS.p2].map((k) => keyButton(k, e.code));
  return pressed.includes('action') || pressed.includes('jump') ? 'ok' : undefined;
}

/** What a new push of a controller's stick or d-pad does to a row of choices. */
export function choicePush(push: Push): ChoiceInput {
  return push === 'left' || push === 'up' ? 'prev' : 'next';
}

/** Which button is picked. It stops at the ends, so two players pushing the same way at once agree. */
export class Choice {
  picked: number;
  private age = 0;

  /** `start`: the button that is picked at first. `settle`: how long (ms) presses do nothing. */
  constructor(readonly count: number, start = 0, private readonly settle = SETTLE_MS) {
    this.picked = start;
  }

  tick(ms: number): void {
    this.age += ms;
  }

  /** Do presses count yet? A tap on a button asks this too (it needs no picking first). */
  get ready(): boolean {
    return this.age >= this.settle;
  }

  /** One new press. Returns true when it chooses the picked button. */
  input(i: ChoiceInput): boolean {
    if (!this.ready) return false;
    if (i === 'ok') return true;
    this.picked = Math.max(0, Math.min(this.count - 1, this.picked + (i === 'prev' ? -1 : 1)));
    return false;
  }
}
