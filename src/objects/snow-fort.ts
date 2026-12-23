import * as Phaser from 'phaser';

/** Olivia's snow fort on the map: its picture's size and how much of its foot blocks walking (world pixels). */
export const SNOW_FORT = 'snow-fort';
export const FORT_W = 176;
export const FORT_H = 116;
export const FORT_FOOT = 34;

/** A snowball, and the hat of soft snow someone wears after one lands on them. Drawn at twice their size on screen. */
export const SNOWBALL = 'snowball';
export const SNOW_HAT = 'snow-hat';

const SNOW = 0xf7fbff;
const SHADE = 0xc3d6ee;
const EDGE = 0x7f9cc4;
const RED = 0xe2342b;

/** Draws the snowball fight's pictures once, into textures, so each is an ordinary image afterwards. */
export function makeSnowTextures(scene: Phaser.Scene): void {
  const draw = (key: string, w: number, h: number, paint: (g: Phaser.GameObjects.Graphics) => void) => {
    if (scene.textures.exists(key)) return;
    const g = scene.make.graphics({}, false);
    paint(g);
    g.generateTexture(key, w, h);
    g.destroy();
  };
  draw(SNOWBALL, 32, 32, (g) => ball(g, 16, 16, 13));
  draw(SNOW_HAT, 64, 40, (g) => {
    for (const [color, grow] of [[EDGE, 2], [SNOW, 0]] as const) {
      g.fillStyle(color, 1).fillEllipse(32, 27, 48 + grow * 2, 16 + grow * 2).fillEllipse(31, 19, 36 + grow * 2, 20 + grow * 2).fillCircle(35, 9, 7 + grow);
    }
    g.fillStyle(SHADE, 1).fillEllipse(34, 31, 38, 6);
  });
  draw(SNOW_FORT, FORT_W, FORT_H, (g) => {
    // the flag stands behind the wall
    g.fillStyle(EDGE, 1).fillRect(136, 4, 6, 70);
    g.fillStyle(0x8a5a32, 1).fillRect(137, 5, 4, 68);
    g.fillStyle(0x8f1f1a, 1).fillTriangle(141, 4, 141, 36, 175, 20);
    g.fillStyle(RED, 1).fillTriangle(141, 6, 141, 33, 171, 19.5);
    snowWall(g, 8, 48, FORT_W - 16, FORT_H - 52);
    // snowballs ready to throw, piled up in front
    for (const [x, y] of [[22, 106], [40, 106], [58, 106], [31, 92], [49, 92], [40, 78]] as const) ball(g, x, y, 9);
  });
}

function ball(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number): void {
  g.fillStyle(EDGE, 1).fillCircle(x, y, r + 1.5);
  g.fillStyle(SHADE, 1).fillCircle(x, y, r);
  g.fillStyle(SNOW, 1).fillCircle(x - r * 0.15, y - r * 0.2, r * 0.8);
}

/** A wall of packed snow blocks with a bumpy top, its corner at x, y. */
export function snowWall(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
  const bumps = Math.max(2, Math.round(w / 32));
  const step = w / bumps;
  for (const [color, grow] of [[EDGE, 2], [SNOW, 0]] as const) {
    g.fillStyle(color, 1).fillRoundedRect(x - grow, y + 8 - grow, w + grow * 2, h - 8 + grow * 2, 6);
    for (let i = 0; i < bumps; i++) g.fillRoundedRect(x + i * step + 3 - grow, y - grow, step - 6 + grow * 2, 18 + grow * 2, 6);
  }
  g.fillStyle(SHADE, 1).fillRoundedRect(x, y + h - 9, w, 9, { tl: 0, tr: 0, bl: 6, br: 6 });
  // the lines between the blocks
  g.lineStyle(2, SHADE, 1);
  const rows = Math.max(1, Math.floor((h - 14) / 16));
  for (let r = 0; r < rows; r++) {
    const ly = y + 18 + r * 16;
    if (ly > y + h - 8) break;
    g.lineBetween(x + 3, ly, x + w - 3, ly);
    for (let bx = x + (r % 2 ? step : step / 2); bx < x + w - 6; bx += step) g.lineBetween(bx, ly, bx, Math.min(ly + 16, y + h - 6));
  }
}
