import * as Phaser from 'phaser';
import { FISH, type FishId } from '../services/fishing';

/** The fish pictures are this big (pixels). They face right. The HUD shows them at half size, sharp under its 2x zoom. */
export const FISH_W = 112;
export const FISH_H = 88;
/** The wooden sign with a fish on it, and the bucket beside it, on the bank of the creek. */
export const FISHING_SIGN = 'fishing-sign';
export const SIGN_W = 96;
export const SIGN_H = 96;

export function fishKey(id: FishId): string {
  return `silly-fish-${id}`;
}

const OUTLINE = 0x1d1b2e;
const WHITE = 0xffffff;
const GOLD = 0xffd166;

type G = Phaser.GameObjects.Graphics;
const at = (x: number, y: number) => new Phaser.Math.Vector2(x, y);

/** A filled shape with a dark outline, from a list of corners. */
function shape(g: G, pts: readonly (readonly [number, number])[], fill: number, line = 3): void {
  const v = pts.map(([x, y]) => at(x, y));
  g.fillStyle(fill, 1).fillPoints(v, true);
  g.lineStyle(line, OUTLINE, 1).strokePoints(v, true);
}

/** The body most of them share: tail, fins, belly, a big eye and a smile. */
function fish(g: G, body: number, fin: number, belly: number, eye = true): void {
  shape(g, [[30, 48], [8, 28], [12, 48], [8, 68]], fin);
  shape(g, [[46, 32], [56, 16], [72, 30]], fin);
  g.fillStyle(body, 1).fillEllipse(60, 48, 72, 42);
  g.fillStyle(belly, 1).fillEllipse(62, 59, 46, 14);
  g.lineStyle(3, OUTLINE, 1).strokeEllipse(60, 48, 72, 42);
  shape(g, [[50, 52], [38, 60], [54, 64]], fin, 2);
  if (eye) {
    g.fillStyle(WHITE, 1).fillCircle(78, 42, 8);
    g.lineStyle(2, OUTLINE, 1).strokeCircle(78, 42, 8);
    g.fillStyle(OUTLINE, 1).fillCircle(80, 42, 4);
    g.fillStyle(WHITE, 1).fillCircle(81.5, 40.5, 1.5);
  }
}

function smile(g: G): void {
  g.lineStyle(2.5, OUTLINE, 1).beginPath().arc(84, 52, 6, 0.2, 2.2).strokePath();
}

const DRAW: Record<FishId, (g: G) => void> = {
  giggle(g) {
    fish(g, 0xffc94d, 0xf08a3c, 0xfff0b8, false);
    // eyes squeezed shut and a wide open laugh
    g.lineStyle(3, OUTLINE, 1).lineBetween(72, 38, 80, 42).lineBetween(80, 42, 72, 46);
    g.fillStyle(0xb8323f, 1).beginPath().arc(82, 50, 9, 0, Math.PI).closePath().fillPath();
    g.lineStyle(2, OUTLINE, 1).beginPath().arc(82, 50, 9, 0, Math.PI).closePath().strokePath();
  },
  pajama(g) {
    fish(g, 0x9ad4f5, 0x5b8fd6, 0xe4f5ff, false);
    g.lineStyle(4, WHITE, 0.9);
    for (const [x, h] of [[38, 11], [48, 16], [58, 18]] as const) g.lineBetween(x, 48 - h, x, 48 + h);
    g.lineStyle(3, OUTLINE, 1).beginPath().arc(78, 41, 6, 0.3, Math.PI - 0.3).strokePath(); // a sleepy eye
    g.fillStyle(OUTLINE, 1).fillEllipse(88, 53, 5, 7); // mid-yawn
    shape(g, [[58, 29], [84, 32], [50, 6]], 0x5b8fd6); // a nightcap with a bobble
    g.fillStyle(WHITE, 1).fillCircle(50, 8, 6);
    g.lineStyle(2, OUTLINE, 1).strokeCircle(50, 8, 6);
  },
  bubblegum(g) {
    fish(g, 0xff9ccf, 0xe0609f, 0xffdcee);
    g.fillStyle(0xff6fb5, 0.9).fillCircle(98, 54, 11);
    g.lineStyle(2, OUTLINE, 1).strokeCircle(98, 54, 11);
    g.fillStyle(WHITE, 0.9).fillCircle(94, 50, 3);
  },
  mustache(g) {
    fish(g, 0x7bbf7a, 0x4d8f58, 0xd9f0c9);
    // a curly mustache, a monocle and a little top hat
    g.lineStyle(6, 0x5a3520, 1);
    g.beginPath().arc(76, 53, 8, 0.1, 2.6).strokePath();
    g.beginPath().arc(92, 53, 8, 0.5, 3.0).strokePath();
    g.lineStyle(3, GOLD, 1).strokeCircle(78, 42, 10).lineBetween(70, 49, 62, 58);
    g.fillStyle(OUTLINE, 1).fillRect(52, 23, 34, 5).fillRect(58, 6, 22, 18);
    g.fillStyle(0xd83a3a, 1).fillRect(58, 18, 22, 4);
  },
  cool(g) {
    fish(g, 0x5c7fe0, 0x3a4fa8, 0xc4d2ff, false);
    shape(g, [[46, 30], [40, 10], [54, 20], [58, 6], [66, 20], [78, 10], [74, 31]], 0xff7a3c); // spiky hair
    g.fillStyle(OUTLINE, 1).fillRoundedRect(62, 36, 15, 12, 4).fillRoundedRect(80, 36, 15, 12, 4).fillRect(50, 37, 44, 4);
    g.fillStyle(0x8fd8ff, 1).fillRect(65, 39, 5, 3).fillRect(83, 39, 5, 3);
    smile(g);
  },
  party(g) {
    fish(g, 0xb58cf0, 0x7d55c7, 0xeadcff);
    for (const [x, y, col] of [[40, 40, 0xff6b6b], [50, 48, GOLD], [44, 56, 0x6fd8b0], [60, 38, 0x6ab0ff], [62, 54, 0xff9ccf]] as const) g.fillStyle(col, 1).fillCircle(x, y, 3.5);
    shape(g, [[54, 29], [80, 31], [70, 4]], 0xff6b6b);
    g.lineStyle(3, GOLD, 1).lineBetween(60, 23, 77, 25).lineBetween(64, 15, 74, 17);
    g.fillStyle(GOLD, 1).fillCircle(70, 5, 5);
    smile(g);
  },
  rainbow(g) {
    fish(g, 0xff7b7b, 0xffb347, 0xfff0b8, false);
    const colors = [0xffa64d, 0xffe066, 0x7ed98a, 0x6ab0ff, 0xb58cf0];
    colors.forEach((col, i) => g.fillStyle(col, 1).fillEllipse(34 + i * 9, 48, 9, 24 + Math.sin(((i + 1) / 6) * Math.PI) * 14));
    g.fillStyle(WHITE, 1).fillCircle(82, 42, 7);
    g.lineStyle(2, OUTLINE, 1).strokeCircle(82, 42, 7);
    g.fillStyle(OUTLINE, 1).fillCircle(84, 42, 3.5);
    smile(g);
  },
  queen(g) {
    fish(g, 0xf7a8c4, 0xb04a8c, 0xffe3ee);
    shape(g, [[50, 30], [46, 8], [58, 18], [66, 4], [74, 18], [86, 9], [81, 32]], GOLD);
    for (const [x, y, col] of [[57, 24, 0xd83a3a], [66, 23, 0x4f9be8], [75, 25, 0x5fcf8a]] as const) g.fillStyle(col, 1).fillCircle(x, y, 3);
    g.lineStyle(2, OUTLINE, 1).lineBetween(72, 33, 68, 28).lineBetween(78, 32, 77, 27); // eyelashes
    g.fillStyle(0xd83a5a, 1).fillEllipse(90, 53, 8, 6);
    g.fillStyle(0xf4f1e8, 1);
    for (const [x, y] of [[66, 64], [71, 63], [76, 61], [81, 58]] as const) g.fillCircle(x, y, 2.5); // pearls
  },
  cat(g) {
    shape(g, [[52, 32], [54, 10], [68, 28]], 0xf2a54a);
    shape(g, [[74, 30], [86, 11], [91, 36]], 0xf2a54a);
    fish(g, 0xf2a54a, 0xc9742a, 0xffe2b8);
    g.fillStyle(0xf2a54a, 1).fillTriangle(48, 34, 58, 16, 74, 31); // no back fin under the ears
    shape(g, [[52, 31], [54, 10], [68, 28]], 0xf2a54a);
    g.fillStyle(0xffb3c7, 1).fillTriangle(56, 27, 56, 16, 64, 26).fillTriangle(79, 28, 85, 17, 88, 32);
    g.lineStyle(3, 0xc9742a, 1).lineBetween(40, 34, 42, 44).lineBetween(49, 31, 51, 42);
    g.fillStyle(0xff8fa8, 1).fillTriangle(88, 47, 96, 47, 92, 52);
    g.lineStyle(2, OUTLINE, 1);
    for (const dy of [-3, 1, 5]) g.lineBetween(82, 54 + dy / 2, 66, 53 + dy).lineBetween(97, 52 + dy / 2, 110, 50 + dy);
  },
  boot(g) {
    // an old rain boot, with a small crab waving out of the top
    for (const side of [-1, 1]) {
      const x = 46 + side * 25;
      g.lineStyle(5, OUTLINE, 1).lineBetween(46 + side * 12, 26, x, 18);
      g.lineStyle(3, 0xe8543f, 1).lineBetween(46 + side * 12, 26, x, 18);
      g.fillStyle(0xe8543f, 1).fillCircle(x, 13, 7);
      g.lineStyle(2, OUTLINE, 1).strokeCircle(x, 13, 7);
      g.fillStyle(OUTLINE, 1).fillTriangle(x - 3, 4, x + 3, 4, x, 13); // the pinch of the claw
    }
    g.fillStyle(0xe8543f, 1).fillEllipse(46, 29, 34, 22);
    g.lineStyle(2.5, OUTLINE, 1).strokeEllipse(46, 29, 34, 22);
    for (const x of [40, 52]) {
      g.fillStyle(WHITE, 1).fillCircle(x, 18, 5);
      g.lineStyle(1.5, OUTLINE, 1).strokeCircle(x, 18, 5);
      g.fillStyle(OUTLINE, 1).fillCircle(x + 1, 18, 2.4);
    }
    g.lineStyle(2, OUTLINE, 1).beginPath().arc(46, 25, 5, 0.3, Math.PI - 0.3).strokePath();
    shape(g, [[28, 34], [66, 34], [66, 56], [88, 60], [98, 70], [98, 80], [28, 80]], 0x4aa39a);
    g.fillStyle(0x347d78, 1).fillRect(29, 74, 68, 5);
    g.fillStyle(GOLD, 1).fillRect(29, 38, 36, 5);
  },
};

/** The sign World puts on the bank, with a blue bucket at its foot. */
function sign(g: G): void {
  g.fillStyle(0x6b4420, 1).fillRect(34, 40, 9, 54);
  g.lineStyle(2, OUTLINE, 1).strokeRect(34, 40, 9, 54);
  g.fillStyle(0xc48a4a, 1).fillRoundedRect(4, 8, 70, 38, 5);
  g.lineStyle(3, OUTLINE, 1).strokeRoundedRect(4, 8, 70, 38, 5);
  g.lineStyle(2, 0xa06c34, 1).lineBetween(8, 21, 70, 21).lineBetween(8, 34, 70, 34);
  shape(g, [[26, 27], [14, 18], [14, 36]], 0x9ad4f5, 2);
  g.fillStyle(0x9ad4f5, 1).fillEllipse(42, 27, 36, 20);
  g.lineStyle(2, OUTLINE, 1).strokeEllipse(42, 27, 36, 20);
  g.fillStyle(OUTLINE, 1).fillCircle(52, 24, 2.5);
  shape(g, [[56, 70], [90, 70], [85, 94], [61, 94]], 0x4f9be8, 2);
  g.fillStyle(0xa8dcf5, 1).fillEllipse(73, 70, 34, 9);
  g.lineStyle(2, OUTLINE, 1).strokeEllipse(73, 70, 34, 9);
}

/**
 * Draw every fish and the sign once, into textures: generateTexture() takes a snapshot of the
 * drawing, and from then on it is an ordinary picture that both the map and the minigame can use.
 */
export function makeFishTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists(FISHING_SIGN)) return;
  const snap = (key: string, w: number, h: number, draw: (g: G) => void) => {
    const g = scene.make.graphics({}, false);
    draw(g);
    g.generateTexture(key, w, h);
    g.destroy();
  };
  for (const { id } of FISH) snap(fishKey(id), FISH_W, FISH_H, DRAW[id]);
  snap(FISHING_SIGN, SIGN_W, SIGN_H, sign);
}
