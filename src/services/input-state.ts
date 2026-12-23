/**
 * Movement and button state shared by keyboard (World scene) and touch controls (HUD scene).
 * Touch writes the joystick vector here; World reads it each frame.
 */
export const inputState = {
  /** Joystick vector, each axis -1..1. */
  stickX: 0,
  stickY: 0,
  /** Set by a button tap; the reader clears it. */
  /** The Action button: talk to someone, open or close a gate. */
  action: false,
  swap: false,
  jump: false,
  light: false,
};

export function consume(flag: 'action' | 'swap' | 'jump' | 'light'): boolean {
  const v = inputState[flag];
  inputState[flag] = false;
  return v;
}
