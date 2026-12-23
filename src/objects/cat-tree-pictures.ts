import * as Phaser from 'phaser';
import type { ToyKind } from '../services/cat-tree';

/** The cat tree pictures, drawn at twice their size on screen. */
export const TOY_PICTURES: Record<ToyKind, string> = { yarn: 'cat-tree-yarn', ball: 'cat-tree-ball', mouse: 'cat-tree-mouse' };
export const BELL = 'cat-tree-bell';
export const FISH = 'cat-tree-fish';
export const PAW = 'cat-tree-paw';
/** The small cat tree in the front yard, drawn at its size in the world. */
export const YARD_TREE = 'cat-tree-yard';

const OUTLINE = 0x1d1b2e;
/** The tree itself is gray plush, with posts of tan rope. */
export const PLUSH = { top: 0xb4b8c4, side: 0x8d92a1, under: 0x6b7080 };
export const ROPE = { light: 0xe3c08a, dark: 0xb98d52, edge: 0x8a6536 };

type G = Phaser.GameObjects.Graphics;
const points = (...p: [number, number][]) => p.map(([x, y]) => new Phaser.Math.Vector2(x, y));

/** Draws them once, into textures, so each is an ordinary image afterwards. */
function draw(scene: Phaser.Scene, key: string, w: number, h: number, paint: (g: G) => void): void {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({}, false);
  paint(g);
  g.generateTexture(key, w, h);
  g.destroy();
}

export function makeCatTreeTextures(scene: Phaser.Scene): void {
  draw(scene, TOY_PICTURES.yarn, 36, 36, (g) => {
    g.fillStyle(OUTLINE, 1).fillCircle(18, 18, 17);
    g.fillStyle(0xe8618c, 1).fillCircle(18, 18, 15);
    g.lineStyle(2, 0xb93d68, 1);
    for (const dx of [-8, 0, 8]) g.beginPath().arc(18 + dx - 14, 18, 18, -0.7, 0.7).strokePath();
    g.lineStyle(2, 0xffa9c4, 1).beginPath().arc(18, 30, 18, Math.PI + 0.8, -0.8).strokePath();
    g.beginPath().arc(18, 37, 18, Math.PI + 0.8, -0.8).strokePath();
  });
  draw(scene, TOY_PICTURES.ball, 32, 32, (g) => {
    g.fillStyle(OUTLINE, 1).fillCircle(16, 16, 15);
    g.fillStyle(0x3fb8a0, 1).fillCircle(16, 16, 13);
    g.fillStyle(0xffd166, 1).slice(16, 16, 13, 0, Math.PI / 2).fillPath().slice(16, 16, 13, Math.PI, Math.PI * 1.5).fillPath();
    g.fillStyle(0xffffff, 1).fillCircle(16, 16, 4).fillCircle(11, 9, 2.5);
  });
  draw(scene, TOY_PICTURES.mouse, 44, 28, (g) => {
    // a wind-up mouse running to the right, with its key on top
    g.lineStyle(3, OUTLINE, 1).beginPath().arc(4, 14, 7, 0, Math.PI / 2 + 0.6).strokePath();
    g.lineStyle(3, 0xd9a93a, 1).lineBetween(17, 9, 17, 4).strokeCircle(13, 4, 2.5).strokeCircle(21, 4, 2.5);
    g.fillStyle(OUTLINE, 1).fillEllipse(23, 18, 34, 20);
    g.fillStyle(0x7f9bd8, 1).fillEllipse(23, 18, 30, 16);
    g.fillStyle(OUTLINE, 1).fillCircle(29, 10, 5).fillCircle(39, 18, 2.5).fillCircle(33, 16, 1.8).fillCircle(15, 25, 3).fillCircle(30, 25, 3);
    g.fillStyle(0xffb3cc, 1).fillCircle(29, 10, 3);
  });
  draw(scene, BELL, 28, 30, (g) => {
    g.fillStyle(OUTLINE, 1).fillRoundedRect(8, 0, 12, 9, 3).fillCircle(14, 17, 12.5);
    g.fillStyle(0xd84a4a, 1).fillRoundedRect(10, 2, 8, 6, 2);
    g.fillStyle(0xffc93c, 1).fillCircle(14, 17, 10.5);
    g.fillStyle(0xfff0b8, 1).fillCircle(10, 13, 3);
    g.lineStyle(2, 0x9a6a14, 1).lineBetween(4, 18, 24, 18).lineBetween(14, 21, 14, 27);
    g.fillStyle(0x9a6a14, 1).fillCircle(14, 21, 2.5);
  });
  draw(scene, FISH, 38, 24, (g) => {
    // a crunchy fish-shaped treat
    g.fillStyle(OUTLINE, 1).fillEllipse(23, 12, 30, 20).fillPoints(points([12, 12], [0, 2], [0, 22]), true);
    g.fillStyle(0xf0a04b, 1).fillEllipse(23, 12, 26, 16).fillPoints(points([13, 12], [2, 5], [2, 19]), true);
    g.lineStyle(2, 0xb96f22, 1).beginPath().arc(20, 12, 8, -0.9, 0.9).strokePath();
    g.fillStyle(OUTLINE, 1).fillCircle(31, 10, 1.8);
  });
  draw(scene, PAW, 22, 22, (g) => {
    g.fillStyle(0xffffff, 1).fillEllipse(11, 15, 12, 10);
    for (const [x, y] of [[4, 9], [8.5, 5], [13.5, 5], [18, 9]] as const) g.fillCircle(x, y, 2.6);
  });
}

/** A rope post between two heights, `wide` across, with its middle at x. */
export function drawRope(g: G, x: number, top: number, bottom: number, wide: number): void {
  g.fillStyle(ROPE.edge, 1).fillRect(x - wide / 2 - 1, top, wide + 2, bottom - top);
  g.fillStyle(ROPE.light, 1).fillRect(x - wide / 2, top, wide, bottom - top);
  g.lineStyle(wide / 7, ROPE.dark, 1);
  const turn = wide * 0.42;
  for (let y = top + 1; y + turn * 0.6 < bottom; y += turn) g.lineBetween(x - wide / 2, y + turn * 0.5, x + wide / 2, y);
}

/** A plush shelf: its fuzzy top is at y. */
export function drawPlush(g: G, left: number, right: number, y: number, thick: number): void {
  g.fillStyle(PLUSH.under, 1).fillRoundedRect(left, y, right - left, thick, thick * 0.45);
  g.fillStyle(PLUSH.side, 1).fillRoundedRect(left, y, right - left, thick * 0.78, thick * 0.4);
  g.fillStyle(PLUSH.top, 1).fillRoundedRect(left, y, right - left, thick * 0.4, thick * 0.2);
  // tufts of plush along the edge
  g.fillStyle(PLUSH.top, 1);
  for (let x = left + thick; x < right - thick * 0.6; x += thick * 1.3) g.fillCircle(x, y + thick * 0.4, thick * 0.17);
}

/** The small tree by the front door, once Stormy has hers. */
export function makeYardTree(scene: Phaser.Scene): void {
  draw(scene, YARD_TREE, 92, 148, (g) => {
    drawRope(g, 30, 14, 138, 13);
    drawRope(g, 64, 58, 138, 13);
    drawPlush(g, 6, 56, 8, 13);
    drawPlush(g, 40, 90, 52, 13);
    drawPlush(g, 4, 48, 90, 13);
    drawPlush(g, 2, 90, 130, 17);
    g.lineStyle(2, 0xe8618c, 1).lineBetween(82, 64, 82, 82);
    g.fillStyle(OUTLINE, 1).fillCircle(82, 86, 7);
    g.fillStyle(0xe8618c, 1).fillCircle(82, 86, 5.5);
  });
}
