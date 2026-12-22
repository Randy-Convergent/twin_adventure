import * as Phaser from 'phaser';

/** The little blue bird's pictures: wings up, wings down, and sitting. It faces right. */
export const BIRD_UP = 'bluebird-up';
export const BIRD_DOWN = 'bluebird-down';
export const BIRD_SIT = 'bluebird-sit';
/** The wing Cubby has in her dream (one picture, used for both wings). */
export const DREAM_WING = 'dream-wing';

/** The bird pictures are this big (pixels). The HUD shows them at half size, sharp under its 2x zoom. */
export const BIRD_W = 88;
export const BIRD_H = 80;
export const WING_W = 64;
export const WING_H = 72;

const OUTLINE = 0x1d1b2e;
const BLUE = 0x4f9be8;
const BLUE_DARK = 0x2f6fc0;
const BELLY = 0xffd9a8;
const BEAK = 0xf5a623;

/**
 * Draw the bird and the dream wing once, into textures. Graphics are drawn with lines and circles;
 * generateTexture() takes a snapshot of them, and from then on the snapshot is an ordinary picture
 * any scene can use (textures belong to the whole game, not to one scene).
 */
export function makeBluebirdTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists(BIRD_UP)) return;
  const snap = (key: string, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics) => void) => {
    const g = scene.make.graphics({}, false);
    draw(g);
    g.generateTexture(key, w, h);
    g.destroy();
  };
  snap(BIRD_UP, BIRD_W, BIRD_H, (g) => bird(g, 'up'));
  snap(BIRD_DOWN, BIRD_W, BIRD_H, (g) => bird(g, 'down'));
  snap(BIRD_SIT, BIRD_W, BIRD_H, (g) => bird(g, 'sit'));
  snap(DREAM_WING, WING_W, WING_H, dreamWing);
}

function bird(g: Phaser.GameObjects.Graphics, wing: 'up' | 'down' | 'sit'): void {
  const p = (x: number, y: number) => new Phaser.Math.Vector2(x, y);
  const shape = (pts: Phaser.Math.Vector2[], fill: number) => {
    g.fillStyle(fill, 1).fillPoints(pts, true);
    g.lineStyle(3, OUTLINE, 1).strokePoints(pts, true);
  };
  if (wing === 'sit') g.lineStyle(3, BEAK, 1).lineBetween(38, 62, 38, 76).lineBetween(47, 62, 47, 76);
  // tail, body, belly, head
  shape([p(22, 42), p(3, 32), p(5, 44), p(2, 52), p(24, 54)], BLUE_DARK);
  g.fillStyle(BLUE, 1).fillEllipse(42, 48, 48, 34);
  g.lineStyle(3, OUTLINE, 1).strokeEllipse(42, 48, 48, 34);
  g.fillStyle(BLUE, 1).fillCircle(60, 36, 16);
  g.lineStyle(3, OUTLINE, 1).beginPath().arc(60, 36, 16, -2.9, 1.5).strokePath();
  g.fillStyle(BELLY, 1).fillEllipse(48, 55, 28, 15);
  // beak, eye with a glint, a pink cheek
  shape([p(74, 32), p(86, 38), p(74, 42)], BEAK);
  g.fillStyle(OUTLINE, 1).fillCircle(65, 33, 4);
  g.fillStyle(0xffffff, 1).fillCircle(66.5, 31.5, 1.6);
  g.fillStyle(0xff9fb0, 0.9).fillCircle(61, 42, 3.5);
  if (wing === 'up') shape([p(48, 44), p(42, 22), p(28, 5), p(22, 8), p(20, 20), p(28, 44)], BLUE_DARK);
  else if (wing === 'down') shape([p(48, 44), p(42, 64), p(28, 77), p(21, 73), p(22, 60), p(28, 44)], BLUE_DARK);
  else shape([p(50, 42), p(46, 54), p(30, 58), p(18, 52), p(30, 40)], BLUE_DARK);
}

/** A soft white wing that points up and back; it is joined on at its bottom right corner. */
function dreamWing(g: Phaser.GameObjects.Graphics): void {
  const feathers = [[34, 20, 26, 34], [22, 30, 26, 30], [16, 43, 26, 24], [30, 50, 34, 26], [44, 40, 28, 46]] as const;
  for (const [x, y, w, h] of feathers) g.fillStyle(OUTLINE, 1).fillEllipse(x, y, w + 5, h + 5);
  for (const [x, y, w, h] of feathers) g.fillStyle(0xffffff, 1).fillEllipse(x, y, w, h);
  g.lineStyle(2, 0xb9c8ea, 1);
  for (const [x, y] of [[32, 12], [18, 27], [12, 43]] as const) g.lineBetween(x + 6, y + 4, 46, 52);
}
