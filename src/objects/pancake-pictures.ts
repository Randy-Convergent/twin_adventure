import type * as Phaser from 'phaser';
import { HALF, KINDS, THICK, type PancakeKind } from '../services/pancakes';

/** The pancake pictures are drawn at twice their size on screen, so they stay sharp under the HUD's 2x zoom. */
export const PANCAKE_SCALE = 0.5;
/** A picture's size (texture pixels). The bottom of the pancake is at the bottom of the picture. */
const W = HALF * 4 + 8;
/** How much of the round top shows above the side (texture pixels). */
const TOP = 18;
const H = THICK * 2 + TOP + 4;

const EDGE = 0x7a4517;
const SIDE = 0xe0a04e;
const CRUST = 0xb96f2a;
const FACE = 0xc98237;
const SHINE = 0xdc9c50;
/** What is in each kind: its color and a darker edge. */
const BITS: Record<PancakeKind, readonly [number, number] | undefined> = {
  plain: undefined, blueberry: [0x4a5fc1, 0x27357e], chocolate: [0x5b3218, 0x38200f], strawberry: [0xe5484d, 0x9c2430],
};

export function pancakeKey(kind: PancakeKind): string {
  return `pancake-${kind}`;
}

/** Draws each kind of pancake once into a texture: a thick side, a browned round top, and its berries or chips. */
export function makePancakeTextures(scene: Phaser.Scene): void {
  for (const kind of KINDS) {
    const key = pancakeKey(kind);
    if (scene.textures.exists(key)) continue;
    const g = scene.make.graphics({}, false);
    const c = W / 2;
    const side = THICK * 2;
    const y = H - side - 2;
    // the side: pale batter between two browned edges
    g.fillStyle(EDGE, 1).fillRoundedRect(0, y - 2, W, side + 4, 13);
    g.fillStyle(CRUST, 1).fillRoundedRect(2, y, W - 4, side, 11);
    g.fillStyle(SIDE, 1).fillRoundedRect(4, y + 7, W - 8, side - 13, 5);
    // the top
    g.fillStyle(EDGE, 1).fillEllipse(c, y + 3, W - 8, TOP * 2 + 2);
    g.fillStyle(FACE, 1).fillEllipse(c, y + 3, W - 12, TOP * 2 - 2);
    g.fillStyle(SHINE, 1).fillEllipse(c - 6, y, W - 60, TOP * 2 - 16);
    const bits = BITS[kind];
    if (bits) {
      for (const [dx, dy, r] of [[-62, 4, 6], [-34, -6, 6], [-12, 7, 7], [16, -7, 6], [38, 5, 7], [64, 1, 6]] as const) {
        g.fillStyle(bits[1], 1).fillCircle(c + dx, y + dy, r);
        g.fillStyle(bits[0], 1).fillCircle(c + dx, y + dy - 1, r - 2);
      }
      // a few poke out of the side, so the kind still shows once another pancake is on top
      for (const dx of [-70, -28, 22, 66]) g.fillStyle(bits[0], 1).fillCircle(c + dx, y + side - 9, 4);
    }
    g.generateTexture(key, W, H);
    g.destroy();
  }
}
