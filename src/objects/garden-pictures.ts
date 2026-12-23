import * as Phaser from 'phaser';
import type { GardenTheme } from '../services/garden';

/** The strawberry-tag pictures, drawn at twice their size on screen. */
/** What Mom gathers in each kind of garden. */
export const TREATS: Record<GardenTheme['id'], string> = {
  strawberry: 'garden-berry', pumpkin: 'garden-pumpkin', snow: 'garden-cane', night: 'garden-firefly',
};
export const SOAP = 'garden-soap';
export const BUBBLES = 'garden-bubbles';

const OUTLINE = 0x1d1b2e;

/** Draws them once, into textures, so each is an ordinary image afterwards. */
export function makeGardenTextures(scene: Phaser.Scene): void {
  const draw = (key: string, w: number, h: number, paint: (g: Phaser.GameObjects.Graphics) => void) => {
    if (scene.textures.exists(key)) return;
    const g = scene.make.graphics({}, false);
    paint(g);
    g.generateTexture(key, w, h);
    g.destroy();
  };
  draw(TREATS.strawberry, 24, 26, (g) => {
    for (const [color, grow] of [[OUTLINE, 2], [0xe8303a, 0]] as const) {
      g.fillStyle(color, 1).fillEllipse(12, 12, 16 + grow * 2, 11 + grow * 2).fillTriangle(4 - grow, 13, 20 + grow, 13, 12, 23 + grow);
    }
    g.fillStyle(0xffe08a, 1).fillRect(7, 12, 2, 2).fillRect(14, 12, 2, 2).fillRect(11, 17, 2, 2);
    g.fillStyle(0x3f9a3a, 1).fillTriangle(5, 5, 12, 3, 9, 10).fillTriangle(19, 5, 12, 3, 15, 10).fillRect(11, 0, 2, 5);
  });
  draw(TREATS.pumpkin, 28, 26, (g) => {
    g.fillStyle(OUTLINE, 1).fillEllipse(14, 16, 28, 20).fillRect(11, 0, 7, 9);
    g.fillStyle(0xe8791f, 1).fillEllipse(8, 16, 12, 15).fillEllipse(20, 16, 12, 15);
    g.fillStyle(0xff9a3c, 1).fillEllipse(14, 16, 11, 16);
    g.fillStyle(0xffc27a, 1).fillRect(11, 11, 2, 6);
    g.fillStyle(0x4f8f3a, 1).fillRect(13, 2, 3, 7);
  });
  draw(TREATS.snow, 22, 28, (g) => {
    // the crook and the stick, thick and dark first, then white, then the red stripes
    for (const [color, wide] of [[OUTLINE, 9], [0xffffff, 5]] as const) {
      g.lineStyle(wide, color, 1).beginPath().arc(11, 9, 5, Math.PI, 0).lineTo(16, 25).strokePath();
      g.fillStyle(color, 1).fillCircle(6, 10, wide / 2).fillCircle(16, 24, wide / 2);
    }
    g.fillStyle(0xe8303a, 1).fillRect(13.5, 11, 5, 3).fillRect(13.5, 17, 5, 3).fillRect(13.5, 23, 5, 3).fillRect(9, 1.5, 3, 5).fillRect(3.5, 8, 5, 3);
  });
  draw(TREATS.night, 32, 32, (g) => {
    // rings of light, brighter toward the middle, then the little bug
    for (const [r, alpha] of [[16, 0.12], [12, 0.2], [8, 0.4]] as const) g.fillStyle(0xfff27a, alpha).fillCircle(16, 16, r);
    g.fillStyle(0xffffff, 0.9).fillEllipse(11, 12, 8, 5).fillEllipse(21, 12, 8, 5);
    g.fillStyle(OUTLINE, 1).fillEllipse(16, 13, 7, 9);
    g.fillStyle(0xfff27a, 1).fillEllipse(16, 19, 8, 9);
  });
  draw(SOAP, 44, 44, (g) => {
    // a blue bucket heaped with suds
    g.lineStyle(3, OUTLINE, 1).beginPath().arc(22, 22, 15, Math.PI, 0).strokePath();
    g.fillStyle(OUTLINE, 1).fillPoints([[4, 18], [40, 18], [35, 43], [9, 43]].map(([x, y]) => new Phaser.Math.Vector2(x!, y!)), true);
    g.fillStyle(0x3f8fe0, 1).fillPoints([[7, 20], [37, 20], [33, 41], [11, 41]].map(([x, y]) => new Phaser.Math.Vector2(x!, y!)), true);
    g.fillStyle(0x8cc4ff, 1).fillRect(11, 24, 4, 14);
    for (const [x, y, r] of [[11, 16, 6], [20, 12, 7], [30, 15, 7], [25, 18, 6]] as const) bubble(g, x, y, r, 1);
  });
  draw(BUBBLES, 64, 88, (g) => {
    // bubbles to go over a whole person
    for (const [x, y, r] of [[20, 14, 9], [38, 9, 11], [48, 25, 7], [13, 36, 8], [50, 46, 9], [24, 54, 10], [40, 66, 11], [15, 72, 9], [30, 80, 8]] as const) bubble(g, x, y, r, 0.85);
  });
}

function bubble(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, alpha: number): void {
  g.fillStyle(0xeaf6ff, alpha).fillCircle(x, y, r);
  g.lineStyle(1.5, 0x7fb4e6, 1).strokeCircle(x, y, r);
  g.fillStyle(0xffffff, 1).fillCircle(x - r * 0.35, y - r * 0.35, r * 0.25);
}
