/**
 * Movement and button state shared by keyboard (World scene) and touch controls (HUD scene).
 * Touch writes the joystick vector here; World reads it each frame.
 */
export const inputState = {
  /** Joystick vector, each axis -1..1. */
  stickX: 0,
  stickY: 0,
  /** Set by a button tap; the reader clears it. */
  talk: false,
  swap: false,
  jump: false,
};

export function consume(flag: 'talk' | 'swap' | 'jump'): boolean {
  const v = inputState[flag];
  inputState[flag] = false;
  return v;
}
