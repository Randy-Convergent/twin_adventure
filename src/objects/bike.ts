import * as Phaser from 'phaser';
import { bikeKey, type BikeView } from '../services/bikes';

/** Bike pictures are this big; the rider stands at the bottom middle (origin 0.5, 1), like a person. */
export const BIKE_W = 96;
export const BIKE_H = 64;

const TIRE = 0x2a2a30;
const SPOKE = 0xc9ccd4;
const METAL = 0x8d929c;
const SEAT = 0x3a2a24;

/**
 * Draws each bike's three pictures once, into textures (Graphics.generateTexture), so a bike is an
 * ordinary sprite afterwards. The people are not redrawn: the bike sprite sits in front of the
 * rider's legs, with its seat and handlebars where the drawn hips and hands already are, so the
 * walking animation reads as pedaling.
 */
export function makeBikeTextures(scene: Phaser.Scene, colors: readonly number[]): void {
  colors.forEach((color, bike) => {
    const draw = (view: BikeView, paint: (g: Phaser.GameObjects.Graphics) => void) => {
      const key = bikeKey(bike, view);
      if (scene.textures.exists(key)) return;
      const g = scene.make.graphics({}, false);
      paint(g);
      g.generateTexture(key, BIKE_W, BIKE_H);
      g.destroy();
    };
    draw('side', (g) => side(g, color));
    draw('front', (g) => end(g, color, true));
    draw('back', (g) => end(g, color, false));
  });
}

/**
 * Side view facing right. The ground is the bottom edge; wheels 30 px across, 46 px apart. The
 * seat is where a rider's hips are, once lifted by RIDE_LIFT, and the grips where the hands are.
 */
function side(g: Phaser.GameObjects.Graphics, color: number): void {
  const gy = BIKE_H - 1;
  const r = 15;
  const rear = { x: 25, y: gy - r };
  const front = { x: 71, y: gy - r };
  const crank = { x: 47, y: gy - r + 1 };
  const seat = { x: 43, y: 25 };
  const head = { x: 63, y: 28 };
  for (const w of [rear, front]) wheel(g, w.x, w.y, r);
  // frame: chain stay, seat stay, seat tube, top tube, down tube, fork
  g.lineStyle(4, color, 1);
  g.lineBetween(rear.x, rear.y, crank.x, crank.y);
  g.lineBetween(rear.x, rear.y, seat.x + 1, seat.y + 4);
  g.lineBetween(crank.x, crank.y, seat.x, seat.y + 2);
  g.lineBetween(seat.x + 1, seat.y + 5, head.x, head.y + 4);
  g.lineBetween(crank.x, crank.y, head.x, head.y + 6);
  g.lineStyle(3, METAL, 1).lineBetween(head.x, head.y + 2, front.x, front.y);
  // chain ring and pedal
  g.fillStyle(METAL, 1).fillCircle(crank.x, crank.y, 4);
  g.lineStyle(2, TIRE, 1).lineBetween(crank.x, crank.y, crank.x + 4, crank.y + 7);
  g.fillStyle(TIRE, 1).fillRect(crank.x + 1, crank.y + 7, 8, 3);
  // seat and handlebars (where a rider's hips and hands are)
  g.fillStyle(SEAT, 1).fillRoundedRect(seat.x - 7, seat.y - 2, 14, 5, 2);
  g.lineStyle(3, METAL, 1).lineBetween(head.x, head.y, head.x - 3, head.y - 5);
  g.fillStyle(SEAT, 1).fillRoundedRect(head.x - 8, head.y - 7, 9, 4, 2);
  // a little basket on the front, in the bike's color
  g.fillStyle(color, 1).fillRoundedRect(head.x + 1, head.y - 4, 13, 9, 2);
  g.lineStyle(1, 0xffffff, 0.6).lineBetween(head.x + 3, head.y, head.x + 12, head.y);
}

function wheel(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number): void {
  g.lineStyle(1, SPOKE, 1);
  for (let a = 0; a < 6; a++) {
    const t = (a * Math.PI) / 6;
    g.lineBetween(x - Math.cos(t) * (r - 2), y - Math.sin(t) * (r - 2), x + Math.cos(t) * (r - 2), y + Math.sin(t) * (r - 2));
  }
  g.lineStyle(4, TIRE, 1).strokeCircle(x, y, r - 1);
  g.fillStyle(METAL, 1).fillCircle(x, y, 2);
}

/** Seen from the front (facing the camera) or the back: one wheel, edge on, and the handlebars. */
function end(g: Phaser.GameObjects.Graphics, color: number, front: boolean): void {
  const cx = BIKE_W / 2;
  const gy = BIKE_H;
  const barY = 27;
  // the wheel nearest the camera, seen edge on
  g.fillStyle(TIRE, 1).fillRoundedRect(cx - 4, gy - 28, 8, 28, 4);
  g.fillStyle(SPOKE, 1).fillRect(cx - 1, gy - 26, 2, 24);
  if (front) {
    // fork up to the handlebars, a basket on the front, and grips where the rider's hands are
    g.lineStyle(3, METAL, 1).lineBetween(cx - 4, gy - 14, cx - 4, barY + 2).lineBetween(cx + 4, gy - 14, cx + 4, barY + 2);
    g.fillStyle(color, 1).fillRoundedRect(cx - 9, barY + 4, 18, 11, 3);
    g.lineStyle(1, 0xffffff, 0.6).lineBetween(cx - 7, barY + 9, cx + 7, barY + 9);
    g.fillStyle(0xfff3b0, 1).fillCircle(cx, barY + 1, 3); // headlight
  } else {
    // fender in the bike's color with a red reflector
    g.fillStyle(color, 1).fillRoundedRect(cx - 6, gy - 33, 12, 12, 4);
    g.fillStyle(0xd83a3a, 1).fillRect(cx - 3, gy - 30, 6, 4);
  }
  g.lineStyle(3, METAL, 1).lineBetween(cx - 17, barY, cx + 17, barY);
  g.fillStyle(SEAT, 1).fillRoundedRect(cx - 22, barY - 2, 7, 5, 2).fillRoundedRect(cx + 15, barY - 2, 7, 5, 2);
}
