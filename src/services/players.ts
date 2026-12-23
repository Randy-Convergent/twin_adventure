/**
 * Same-screen two-player rules, in plain TypeScript (no Phaser): tested in
 * tests/unit/players.test.ts.
 *
 * One player (the default, and always on the iPad's touch screen) steers the leading twin and
 * the other twin follows. With two players each steers one twin: player 1 is the first twin
 * (Amelia), player 2 the second (Madison). Each player uses a game controller (Joy-Con, Pro
 * Controller or any pad the browser's Gamepad API knows) or half of the keyboard.
 */

export type PlayerCount = 1 | 2;

/** What one player is doing this frame. Buttons are true only on the frame they are pressed. */
export interface PlayerInput {
  x: number;
  y: number;
  action: boolean;
  jump: boolean;
  swap: boolean;
  map: boolean;
  /** Switch the flashlight on or off (at night). */
  light: boolean;
}

export const NO_INPUT: PlayerInput = { x: 0, y: 0, action: false, jump: false, swap: false, map: false, light: false };

/**
 * Keyboard layouts (KeyboardEvent.code, so they work on any keyboard language). With one player
 * every key works; with two the keyboard is split down the middle.
 */
export const KEYS = {
  one: {
    left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
    action: ['KeyE', 'Enter'], jump: ['Space', 'KeyJ'], swap: ['KeyQ', 'Tab'], light: ['KeyF'],
  },
  p1: {
    left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'],
    action: ['KeyE'], jump: ['Space'], swap: [], light: ['KeyF'],
  },
  p2: {
    left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'],
    action: ['Enter', 'Slash'], jump: ['ShiftRight', 'Period'], swap: [], light: ['Comma'],
  },
} as const;

export type KeyLayout = (typeof KEYS)[keyof typeof KEYS];

/** Movement from the keys held down, as -1, 0 or 1 on each axis. */
export function keyAxes(layout: KeyLayout, held: ReadonlySet<string>): { x: number; y: number } {
  const any = (codes: readonly string[]) => codes.some((c) => held.has(c));
  return {
    x: (any(layout.right) ? 1 : 0) - (any(layout.left) ? 1 : 0),
    y: (any(layout.down) ? 1 : 0) - (any(layout.up) ? 1 : 0),
  };
}

/** Which button a key press is, for this layout (undefined if it isn't one of its keys). */
export function keyButton(layout: KeyLayout, code: string): 'action' | 'jump' | 'swap' | 'light' | undefined {
  if ((layout.action as readonly string[]).includes(code)) return 'action';
  if ((layout.jump as readonly string[]).includes(code)) return 'jump';
  if ((layout.swap as readonly string[]).includes(code)) return 'swap';
  if ((layout.light as readonly string[]).includes(code)) return 'light';
  return undefined;
}

// ---------------------------------------------------------------- game controllers
/** The parts of a browser Gamepad this game reads. */
export interface PadState {
  axes: readonly number[];
  buttons: readonly { pressed: boolean }[];
}

/**
 * Buttons in the browser's "standard" layout (a Pro Controller, an Xbox or PlayStation pad, a pair
 * of Joy-Cons): A (bottom) is Action, B (right) jumps, Y (top) swaps twins, Minus/Select opens the map,
 * the left shoulder button is the flashlight.
 */
export const PAD = { a: 0, b: 1, x: 2, y: 3, light: 4, select: 8, start: 9, up: 12, down: 13, left: 14, right: 15 } as const;

/** Sticks rest a little off center: smaller than this counts as not pushed. */
export const DEAD_ZONE = 0.25;

/** A push of a controller's stick or d-pad, for menus and choices. */
export type Push = 'up' | 'down' | 'left' | 'right';

/** A stick counts as pushed past the first, and as let go again only under the second, so one wobbly push isn't two. */
const PUSHED = 0.5;
const LET_GO = 0.35;

/** Turns one controller's state into a player's input, remembering the last frame to spot new presses. */
export class PadReader {
  /** Buttons down at the last read; undefined until the first read, so a button already held then (the press
   * that started the game on the title screen) doesn't count as a new press in the next scene. */
  private before?: boolean[];
  /** Buttons (PAD numbers) that went down in the last read: menus use these for the d-pad and Start. */
  pressed = new Set<number>();
  /** The way the d-pad or the stick was just pushed. A stick held over is one push, and one already held at the first read is none. */
  push?: Push;
  private stickOut = true;

  read(pad: PadState | null | undefined): PlayerInput {
    if (!pad) {
      this.reset();
      return NO_INPUT;
    }
    const down = (i: number) => pad.buttons[i]?.pressed ?? false;
    const before = this.before ?? pad.buttons.map((b) => b.pressed);
    const pressed = (i: number) => down(i) && !before[i];
    let x = pad.axes[0] ?? 0;
    let y = pad.axes[1] ?? 0;
    if (Math.hypot(x, y) < DEAD_ZONE) x = y = 0;
    if (down(PAD.left)) x = -1;
    if (down(PAD.right)) x = 1;
    if (down(PAD.up)) y = -1;
    if (down(PAD.down)) y = 1;
    const out: PlayerInput = {
      x, y,
      action: pressed(PAD.a),
      jump: pressed(PAD.b) || pressed(PAD.x),
      swap: pressed(PAD.y),
      map: pressed(PAD.select),
      light: pressed(PAD.light),
    };
    this.pressed = new Set(pad.buttons.flatMap((b, i) => (b.pressed && !before[i] ? [i] : [])));
    this.push = (['up', 'down', 'left', 'right'] as const).find((d) => this.pressed.has(PAD[d])) ?? this.stickPush(pad);
    this.before = pad.buttons.map((b) => b.pressed);
    return out;
  }

  /** The way the stick went, on the one frame it is pushed over. */
  private stickPush(pad: PadState): Push | undefined {
    const x = pad.axes[0] ?? 0;
    const y = pad.axes[1] ?? 0;
    const far = Math.max(Math.abs(x), Math.abs(y));
    if (far < LET_GO) this.stickOut = false;
    if (far <= PUSHED || this.stickOut) return undefined;
    this.stickOut = true;
    if (Math.abs(x) >= Math.abs(y)) return x < 0 ? 'left' : 'right';
    return y < 0 ? 'up' : 'down';
  }

  /** Forget the last frame, so buttons held right now count as already down (not as new presses).
   * Used when the game resumes from the pause menu: the A that picked Resume mustn't also talk. */
  reset(): void {
    this.before = undefined;
    this.pressed = new Set();
    this.push = undefined;
    this.stickOut = true;
  }
}

/** The connected controllers in a steady order (by slot), skipping empty slots. */
export function connectedPads<T extends PadState & { connected?: boolean }>(list: readonly (T | null)[]): T[] {
  return list.filter((p): p is T => !!p && p.connected !== false);
}

/**
 * Which controller each player uses with two players. Two controllers: one each, in slot order.
 * Only one: it's player 2's, because player 1 always has another way to play (WASD on a keyboard, or
 * the touch controls on an iPad), while player 2 on an iPad has nothing else.
 */
export function padsForTwo<T>(pads: readonly T[]): [T | undefined, T | undefined] {
  return pads.length >= 2 ? [pads[0], pads[1]] : [undefined, pads[0]];
}

// ---------------------------------------------------------------- staying together
/**
 * With two players the camera shows both twins, so neither may walk off the screen: a twin can't
 * move further than `max` away from the other on either axis. Returns the velocity with any part
 * that would pull them further apart past the limit taken out (moving back together is fine).
 */
export function leash(
  me: { x: number; y: number },
  other: { x: number; y: number },
  v: { x: number; y: number },
  max: { x: number; y: number },
): { x: number; y: number } {
  const dx = me.x - other.x;
  const dy = me.y - other.y;
  return {
    x: Math.abs(dx) >= max.x && Math.sign(v.x) === Math.sign(dx) ? 0 : v.x,
    y: Math.abs(dy) >= max.y && Math.sign(v.y) === Math.sign(dy) ? 0 : v.y,
  };
}

// ---------------------------------------------------------------- remembering the choice
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const PLAYERS_KEY = 'twin-adventure.players';

export function loadPlayerCount(store: KeyValueStore | null): PlayerCount {
  try {
    return store?.getItem(PLAYERS_KEY) === '2' ? 2 : 1;
  } catch {
    return 1;
  }
}

export function savePlayerCount(store: KeyValueStore | null, n: PlayerCount): void {
  try {
    store?.setItem(PLAYERS_KEY, String(n));
  } catch {
    // private browsing: starts at one player next time
  }
}

// Shared state, like scenarios.ts: the title screen sets it, World and HUD read it.
let count: PlayerCount = 1;

export function setPlayerCount(n: PlayerCount): void {
  count = n;
}

export function playerCount(): PlayerCount {
  return count;
}
