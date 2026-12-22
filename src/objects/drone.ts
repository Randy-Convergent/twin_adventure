import type * as Phaser from 'phaser';
import { DECK_H, DECK_W } from '../services/drone';

/** Texture keys for the back deck and the drone that waits on it. */
export const DECK = 'back-deck';
export const DRONE = 'drone';

/** Draws the wooden back deck and the drone once, into textures, so each is an ordinary image afterwards. */
export function makeDroneTextures(scene: Phaser.Scene): void {
  if (!scene.textures.exists(DECK)) {
    const g = scene.make.graphics({}, false);
    const [w, h] = [DECK_W, DECK_H];
    g.fillStyle(0x6b4524, 1).fillRect(0, 0, w, h);
    // the boards, each a slightly different brown, with a nail at both ends
    const board = 16;
    const browns = [0xb98350, 0xb07a48, 0xc08c58, 0xaa7444];
    for (let i = 0; i * board < h - 8; i++) {
      const y = 4 + i * board;
      g.fillStyle(browns[(i * 3) % 4]!, 1).fillRect(4, y, w - 8, board - 2);
      g.fillStyle(0xd3a472, 1).fillRect(4, y, w - 8, 2);
      g.fillStyle(0x6b4524, 1).fillRect(10, y + 6, 3, 3).fillRect(w - 13, y + 6, 3, 3);
      const seam = 60 + ((i * 97) % (w - 120));
      g.fillRect(seam, y, 2, board - 2);
    }
    // the landing pad: a white ring with an H
    const [cx, cy] = [w / 2, h / 2];
    g.lineStyle(5, 0xf4f1e8, 1).strokeEllipse(cx, cy, 108, 76);
    g.fillStyle(0xf4f1e8, 1).fillRect(cx - 18, cy - 18, 7, 36).fillRect(cx + 11, cy - 18, 7, 36).fillRect(cx - 14, cy - 3, 28, 6);
    g.generateTexture(DECK, w, h);
    g.destroy();
  }
  if (!scene.textures.exists(DRONE)) {
    const g = scene.make.graphics({}, false);
    const ink = 0x1d1b2e;
    // four arms with a motor and a see-through propeller on each, and a round body with a camera eye
    g.lineStyle(9, ink, 1).lineBetween(18, 14, 62, 42).lineBetween(62, 14, 18, 42);
    g.lineStyle(5, 0xe8ebf2, 1).lineBetween(18, 14, 62, 42).lineBetween(62, 14, 18, 42);
    for (const [x, y] of [[18, 42], [62, 42], [18, 14], [62, 14]] as const) {
      g.fillStyle(ink, 1).fillCircle(x, y, 5);
      g.fillStyle(0xcfe6ff, 0.55).fillEllipse(x, y - 3, 34, 13);
      g.lineStyle(2, 0x3f7ac8, 0.9).strokeEllipse(x, y - 3, 34, 13);
    }
    g.fillStyle(ink, 1).fillEllipse(40, 28, 34, 26);
    g.fillStyle(0xffffff, 1).fillEllipse(40, 27, 29, 21);
    g.fillStyle(0xff8a2a, 1).fillRect(28, 25, 24, 3);
    g.fillStyle(ink, 1).fillCircle(40, 34, 6);
    g.fillStyle(0x6ec1ff, 1).fillCircle(40, 34, 3);
    g.generateTexture(DRONE, 80, 52);
    g.destroy();
  }
}
