import * as Phaser from 'phaser';
import { viewSize } from '../ui/view';
import { BULBS, bulbSpots, drawPresent, drawTree, star } from './christmas-tree';
import type { PartyLook, PartyProps } from './party-look';

const PANEL = 0x1d1b2e;
const TREE = { w: 118, h: 152 };

/** The street on a snowy night: a row of houses with their lights on, and snow coming down. */
function scenery(scene: Phaser.Scene, floor: number): void {
  const { width, height } = viewSize(scene);
  const g = scene.add.graphics();
  const horizon = floor - 40;
  g.fillGradientStyle(0x141a40, 0x141a40, 0x46568f, 0x46568f, 1).fillRect(0, 0, width, horizon + 12);
  g.fillStyle(0xffffff, 0.8);
  for (let i = 0; i < 40; i++) g.fillRect((i * 97 + 31) % width, (i * 41 + 13) % (horizon * 0.7), 1.5, 1.5);
  g.fillStyle(0xfff6d8, 0.15).fillCircle(width - 60, 25, 19).fillStyle(0xfff6d8, 1).fillCircle(width - 60, 25, 13);

  // the houses, standing in the snow; a string of lights follows each roof
  const walls = [0x6b5f7a, 0x55708a, 0x7a6257, 0x5d7466, 0x6a5a6e];
  const step = 134;
  const count = Math.ceil(width / step / 2) * 2 + 1;
  for (let i = 0; i < count; i++) {
    const x = width / 2 + (i - (count - 1) / 2) * step;
    const w = 104;
    const eave = horizon - 34 - (i % 2) * 6;
    const peak = eave - 34;
    g.fillStyle(walls[i % walls.length]!, 1).fillRect(x - w / 2, eave, w, horizon + 8 - eave);
    g.fillStyle(0xe9f1fb, 1).fillTriangle(x - w / 2 - 10, eave, x + w / 2 + 10, eave, x, peak); // a snowy roof
    g.fillStyle(walls[i % walls.length]!, 1).fillTriangle(x - w / 2 + 12, eave, x + w / 2 - 12, eave, x, peak + 14);
    for (const dx of [-32, 32]) {
      g.fillStyle(PANEL, 1).fillRect(x + dx - 9, eave + 8, 18, 18);
      g.fillStyle(0xffdf8a, 1).fillRect(x + dx - 7, eave + 10, 14, 14);
      g.fillStyle(PANEL, 1).fillRect(x + dx - 0.75, eave + 10, 1.5, 14);
    }
    g.fillStyle(0x8c3b3b, 1).fillRect(x - 8, eave + 12, 16, horizon + 8 - eave - 12);
    g.lineStyle(2.5, 0x4fae6a, 1).strokeCircle(x, eave + 21, 3.5); // a wreath on the door
    for (let k = 0; k <= 10; k++) {
      const u = Math.abs(k - 5) / 5;
      const bulb = scene.add.circle(x + (k - 5) * ((w / 2 + 8) / 5), peak + (eave - peak) * u + 3, 2, BULBS[k % BULBS.length]!);
      scene.tweens.add({ targets: bulb, alpha: 0.35, duration: 800, delay: (k % 4) * 200, yoyo: true, repeat: -1 });
    }
  }
  // snow on the ground, with a few soft drifts
  g.fillGradientStyle(0xdfe9f7, 0xdfe9f7, 0x9fb4d6, 0x9fb4d6, 1).fillRect(0, horizon + 8, width, height - horizon);
  g.fillStyle(0xdfe9f7, 1);
  for (let x = 0; x <= width + 60; x += 76) g.fillEllipse(x, horizon + 9, 110, 12);
  g.fillStyle(0xffffff, 0.35);
  for (let i = 0; i < 9; i++) g.fillEllipse((i * 163 + 60) % width, floor + 40 + ((i * 47) % Math.max(1, height - floor - 50)), 90, 7);

  if (!scene.textures.exists('snowflake')) {
    const f = scene.make.graphics({}, false);
    f.fillStyle(0xffffff, 1).fillCircle(4, 4, 4).generateTexture('snowflake', 8, 8);
    f.destroy();
  }
  const secs = height / 34;
  scene.add.particles(0, 0, 'snowflake', {
    x: { min: -20, max: width + 20 }, y: -8, lifespan: secs * 1000, speedY: { min: 34, max: 52 }, speedX: { min: -9, max: 9 },
    scale: { min: 0.2, max: 0.55 }, alpha: { min: 0.5, max: 0.95 }, frequency: 90, advance: secs * 1000, // it is already snowing when the scene opens
  }).setDepth(14);
}

/** The big tree with a string of dark bulbs on each twin's side, presents under it, and the star. */
function props(scene: Phaser.Scene, floor: number, lights: number): PartyProps {
  const x = viewSize(scene).width / 2;
  const foot = floor + 22;
  const g = scene.add.graphics().setDepth(5);
  g.fillStyle(0x1d2b52, 0.25).fillEllipse(x, foot - 1, 150, 14);
  drawTree(g, x, foot, TREE.w, TREE.h, 1.5);
  drawPresent(g, x - 36, foot + 9, 24, 19, 0xe4574c, 0xfff3d6, 1.5);
  drawPresent(g, x + 38, foot + 9, 20, 24, 0x5b8def, 0xffd166, 1.5);
  drawPresent(g, x + 14, foot + 14, 22, 14, 0xf7a8c4, 0xffffff, 1.5);
  const tip = foot - TREE.h * 0.97;
  // the star's points are measured from the middle of its own box, so it grows from there
  const topper = (r: number, color: number) => {
    const s = scene.add.graphics({ x, y: tip }).setDepth(8);
    return s.fillStyle(PANEL, 1).fillPoints(star(0, 0, r + 3), true).fillStyle(color, 1).fillPoints(star(0, 0, r), true);
  };
  const dark = topper(9, 0xb9a56a);
  const bulbs = bulbSpots(x, foot, TREE.w, TREE.h, lights).map((side, twin) => side.map((b, n) => {
    const color = BULBS[(n + twin * 2) % BULBS.length]!;
    const glow = scene.add.circle(b.x, b.y, 9, color, 0.45).setDepth(6).setVisible(false);
    return { color, glow, bulb: scene.add.circle(b.x, b.y, 3.6, 0x6d7480).setStrokeStyle(1.2, PANEL).setDepth(7) };
  }));
  return {
    did(twin, n) {
      const b = bulbs[twin]?.[n];
      if (!b) return;
      b.bulb.setFillStyle(b.color);
      b.glow.setVisible(true);
      scene.tweens.add({ targets: b.bulb, scale: 1.8, duration: 130, yoyo: true });
      scene.tweens.add({ targets: b.glow, alpha: 0.2, scale: 0.7, duration: 900, delay: (n % 4) * 200, yoyo: true, repeat: -1 });
    },
    cheer() {
      dark.destroy();
      const halo = scene.add.circle(x, tip, 24, 0xffe9a8, 0.4).setDepth(7);
      scene.tweens.add({ targets: halo, scale: 1.4, alpha: 0.15, duration: 1000, yoyo: true, repeat: -1 });
      const lit = topper(11, 0xffd166).setScale(0.2);
      scene.tweens.add({ targets: lit, scale: 1, duration: 700, ease: 'Back.Out' });
    },
  };
}

/** Christmas: a twin on each side of the tree. */
export const christmasLook: PartyLook = { twins: { x: 88, dy: 18 }, scenery, props };
