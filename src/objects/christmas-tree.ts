import * as Phaser from 'phaser';

const INK = 0x1d1b2e;
export const BULBS = [0xff6b6b, 0xffd166, 0x8fc7ff, 0xf7a8c4, 0xa9e5cb] as const;

/** The tree's three layers of branches, from the bottom: how high each starts and ends and how wide it is (parts of the tree's size). */
const LAYERS = [{ y: 0.1, top: 0.55, w: 1 }, { y: 0.36, top: 0.77, w: 0.78 }, { y: 0.6, top: 0.96, w: 0.54 }] as const;

/** Half the tree's width at height v (0 at the ground, 1 at the tip). */
function reach(v: number): number {
  return Math.max(...LAYERS.map((l) => (v < l.y || v > l.top ? 0 : (l.w / 2) * (1 - (v - l.y) / (l.top - l.y)))));
}

/** A fir with snow on its branches: `x`, `foot` is the bottom of its trunk. */
export function drawTree(g: Phaser.GameObjects.Graphics, x: number, foot: number, w: number, h: number, line: number): void {
  g.fillStyle(INK, 1).fillRect(x - w * 0.07 - line, foot - h * 0.14, w * 0.14 + line * 2, h * 0.14);
  g.fillStyle(0x7a4a2b, 1).fillRect(x - w * 0.07, foot - h * 0.14, w * 0.14, h * 0.14 - line);
  LAYERS.forEach((l, i) => {
    const base = foot - l.y * h;
    const top = foot - l.top * h;
    const half = (l.w * w) / 2;
    g.fillStyle(INK, 1).fillTriangle(x - half - line * 1.6, base + line, x + half + line * 1.6, base + line, x, top - line * 2);
    g.fillStyle([0x2a7048, 0x2f7d50, 0x358a59][i]!, 1).fillTriangle(x - half, base, x + half, base, x, top);
    g.fillStyle(0x000000, 0.13).fillTriangle(x, base, x + half, base, x, top); // the side away from the light
    // snow along the edge of the branches
    const n = Math.round(half / (h * 0.045));
    g.fillStyle(0xffffff, 1);
    for (let k = 0; k < n; k++) {
      const left = x - half + (k * 2 * half) / n;
      g.fillTriangle(left, base, left + (2 * half) / n, base, left + half / n, base - h * 0.04);
    }
  });
}

/** Where the bulbs go: `each` on the left side, then the same mirrored, from the bottom up. */
export function bulbSpots(x: number, foot: number, w: number, h: number, each: number): { x: number; y: number }[][] {
  return [-1, 1].map((side) => Array.from({ length: each }, (_, k) => {
    const v = 0.17 + (0.62 * k) / Math.max(1, each - 1);
    return { x: x + side * w * reach(v) * (k % 2 ? 0.32 : 0.74), y: foot - v * h };
  }));
}

/** The points of a five-pointed star. */
export function star(x: number, y: number, r: number): Phaser.Math.Vector2[] {
  return Array.from({ length: 10 }, (_, i) => {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const len = i % 2 ? r * 0.45 : r;
    return new Phaser.Math.Vector2(x + Math.cos(a) * len, y + Math.sin(a) * len);
  });
}

/** A wrapped present standing on `foot`. */
export function drawPresent(g: Phaser.GameObjects.Graphics, x: number, foot: number, w: number, h: number, paper: number, ribbon: number, line: number): void {
  g.fillStyle(INK, 1).fillRect(x - w / 2 - line, foot - h - line, w + line * 2, h + line * 2);
  g.fillStyle(paper, 1).fillRect(x - w / 2, foot - h, w, h);
  g.fillStyle(ribbon, 1).fillRect(x - w * 0.09, foot - h, w * 0.18, h).fillRect(x - w / 2, foot - h * 0.6, w, h * 0.16);
  g.fillEllipse(x - w * 0.15, foot - h - line, w * 0.3, h * 0.2).fillEllipse(x + w * 0.15, foot - h - line, w * 0.3, h * 0.2);
}

export const TREE_W = 192;
export const TREE_H = 256;

/** Only the light of the tree in the street: its bulbs and its star, for after dark (Night.addGlow). */
export function makeTreeGlow(scene: Phaser.Scene): string {
  const key = 'christmas-tree-glow';
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({}, false);
  const [x, foot, w, h] = [TREE_W / 2, TREE_H - 6, 168, 236]; // as in makeTree
  const shine = (color: number, px: number, py: number, r: number) => {
    for (const [size, a] of [[3.4, 0.07], [2.4, 0.12], [1.6, 0.2]] as const) g.fillStyle(color, a).fillCircle(px, py, r * size);
  };
  bulbSpots(x, foot, w, h, 8).flat().forEach((b, i) => {
    const color = BULBS[i % BULBS.length]!;
    shine(color, b.x, b.y, 6);
    g.fillStyle(color, 0.8).fillCircle(b.x, b.y, 5);
  });
  const tip = foot - h * 0.97;
  shine(0xffd166, x, tip, 6); // no wider than the room above the star
  g.fillStyle(0xffd166, 0.8).fillPoints(star(x, tip, 15), true);
  g.generateTexture(key, TREE_W, TREE_H);
  g.destroy();
  return key;
}

/** Draws the tree in the street once into a texture: dark until the twins have turned its lights on. */
export function makeTree(scene: Phaser.Scene, lit: boolean): string {
  const key = lit ? 'christmas-tree-lit' : 'christmas-tree';
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({}, false);
  const [x, foot, w, h] = [TREE_W / 2, TREE_H - 6, 168, 236];
  drawTree(g, x, foot, w, h, 3);
  bulbSpots(x, foot, w, h, 8).flat().forEach((b, i) => {
    const color = BULBS[i % BULBS.length]!;
    if (lit) g.fillStyle(color, 0.35).fillCircle(b.x, b.y, 11);
    g.fillStyle(INK, 1).fillCircle(b.x, b.y, 7);
    g.fillStyle(lit ? color : 0x6d7480, 1).fillCircle(b.x, b.y, 5);
  });
  const tip = foot - h * 0.97;
  g.fillStyle(INK, 1).fillPoints(star(x, tip, 20), true);
  g.fillStyle(lit ? 0xffd166 : 0xb9a56a, 1).fillPoints(star(x, tip, 15), true);
  drawPresent(g, 36, foot, 34, 28, 0xe4574c, 0xfff3d6, 3);
  drawPresent(g, 156, foot, 30, 34, 0x5b8def, 0xffd166, 3);
  g.generateTexture(key, TREE_W, TREE_H);
  g.destroy();
  return key;
}
