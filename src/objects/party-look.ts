import type * as Phaser from 'phaser';

/** Confetti, balloons and lights. */
export const PARTY_COLORS = [0xffd166, 0xf7a8c4, 0xa9e5cb, 0x8fc7ff, 0xc9a6ff, 0xffffff];

/** What the twins act on at a party. */
export interface PartyProps {
  /** Number `n` on this twin's side is done: put out the candle, or turn on the light. `before`: it was already, and the party is being drawn again. */
  did(twin: number, n: number, before?: boolean): void;
  /** Both twins are done. */
  cheer?(): void;
}

/**
 * How a party looks in the Party scene. `floor` is the y of the ground the guests stand on (in
 * 640 x 360 points, though an iPad's view is taller). Depths: the scenery has none, the pets are
 * at 6, confetti at 15 and the words at 20.
 */
export interface PartyLook {
  /** Where the twins stand: this far left and right of the middle, and this far below the floor. */
  twins: { x: number; dy: number };
  scenery(scene: Phaser.Scene, floor: number): void;
  props(scene: Phaser.Scene, floor: number, each: number): PartyProps;
}
