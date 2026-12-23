/**
 * The twins' flashlights after dark, in plain TypeScript (tests/unit/flashlight.test.ts): where one
 * is held, which way it points, and the shape of its light. objects/night.ts draws them.
 */
import type { Dir } from './facing';

interface Held {
  /** The hand, and where the light starts (pixels from the middle of the feet; up is minus). */
  hand: { x: number; y: number };
  from: { x: number; y: number };
  /** Which way it points, in radians: 0 is right, and it turns clockwise as Phaser's angles do. */
  angle: number;
}

/** To the side it points a little down, at the path ahead. */
const TILT = 0.1;
const HELD: Readonly<Record<Dir, Held>> = {
  right: { hand: { x: 15, y: -34 }, from: { x: 26, y: -33 }, angle: TILT },
  left: { hand: { x: -15, y: -34 }, from: { x: -26, y: -33 }, angle: Math.PI - TILT },
  down: { hand: { x: 13, y: -32 }, from: { x: 12, y: -22 }, angle: Math.PI / 2 },
  // she holds it in front of her, so the light starts beyond her head and the flashlight is hidden behind her
  up: { hand: { x: 0, y: -40 }, from: { x: 0, y: -74 }, angle: -Math.PI / 2 },
};

export const held = (dir: Dir): Held => HELD[dir];

/** Whose flashlight is on. They start on, so the first night needs no button. */
const on = [true, true];

export const flashlightOn = (twin: number): boolean => on[twin]!;

/** Someone pressed the flashlight button: with two players it is for their own twin, with one it is for both. */
export function switchFlashlight(twin: number, players: 1 | 2): void {
  const now = !on[twin];
  if (players === 2) on[twin] = now;
  else on.fill(now);
}

/** Both on again, for a new adventure. */
export function resetFlashlights(): void {
  on.fill(true);
}

/** How fast it swings around when she turns: the part of the way left after this long (ms) is a third. */
const SWING_MS = 55;

/** The angle `dtMs` later on the way from one angle to another, the short way around. */
export function swing(from: number, to: number, dtMs: number): number {
  const turn = 2 * Math.PI;
  const left = ((((to - from + Math.PI) % turn) + turn) % turn) - Math.PI;
  return from + left * (1 - Math.exp(-dtMs / SWING_MS));
}

/** The picture of the light: how far it reaches, and half its width at the far end (pixels). */
export const BEAM = { length: 380, half: 150 } as const;
/** Half its width at the flashlight. */
const LENS = 7;

/** How bright the light is (0 to 1) `along` the beam and `across` from its middle. The edges are soft, and it fades with distance. */
export function beamAt(along: number, across: number): number {
  if (along < 0 || along > BEAM.length) return 0;
  const far = Math.min(1, Math.hypot(along, across) / BEAM.length); // a round end
  const off = Math.abs(across) / (LENS + ((BEAM.half - LENS) * along) / BEAM.length);
  if (off >= 1) return 0;
  const edge = Math.min(1, (1 - off) / 0.6);
  const soft = edge * edge * (3 - 2 * edge);
  return soft * (1 - far ** 2) * Math.min(1, (along + 4) / 14);
}
