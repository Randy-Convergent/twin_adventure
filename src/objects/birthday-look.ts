import * as Phaser from 'phaser';
import { viewSize } from '../ui/view';
import { PARTY_COLORS, type PartyLook, type PartyProps } from './party-look';

const PANEL = 0x1d1b2e;
const CREAM = 0xf4e9c8;
/** Pink for the first twin and mint for the second, like their bike helmets. */
const CAKES = [{ icing: 0xf7a8c4, cake: 0xe9789f }, { icing: 0xa9e5cb, cake: 0x66bd9b }] as const;
/** Where each cake is, from the middle of the screen. */
const TWIN_X = 46;

/** The backyard in the evening, with string lights and balloons. */
function scenery(scene: Phaser.Scene, floor: number): void {
  const { width, height } = viewSize(scene);
  const g = scene.add.graphics();
  const horizon = floor - 62;
  // an evening sky, a few stars
  g.fillGradientStyle(0x2b2a5c, 0x2b2a5c, 0xf29e7a, 0xf29e7a, 1).fillRect(0, 0, width, horizon);
  g.fillStyle(0xffffff, 0.8);
  for (let i = 0; i < 26; i++) g.fillRect((i * 97 + 31) % width, (i * 41 + 13) % (horizon * 0.5), 1.5, 1.5);
  // the cedar fence and the lawn
  for (let x = 0; x < width; x += 14) {
    g.fillStyle((x / 14) % 2 ? 0xa8683f : 0xb5744a, 1).fillRect(x, horizon - 34, 13, 48);
    g.fillStyle(0x8a5230, 1).fillRect(x + 13, horizon - 34, 1, 48);
  }
  g.fillStyle(0x8a5230, 1).fillRect(0, horizon - 28, width, 3).fillRect(0, horizon + 2, width, 3);
  g.fillGradientStyle(0x4f9450, 0x4f9450, 0x3c7a45, 0x3c7a45, 1).fillRect(0, horizon + 12, width, height - horizon);
  // string lights along the top of the yard
  const dip = (x: number) => 104 + 20 * Math.sin(((x % 160) / 160) * Math.PI);
  g.lineStyle(1.5, PANEL, 1).beginPath().moveTo(0, dip(0));
  for (let x = 4; x <= width; x += 4) g.lineTo(x, dip(x));
  g.strokePath();
  for (let x = 14, i = 0; x < width; x += 22, i++) {
    const c = PARTY_COLORS[i % 5]!;
    const glow = scene.add.circle(x, dip(x) + 6, 8, c, 0.3);
    scene.add.circle(x, dip(x) + 6, 3.5, c);
    scene.tweens.add({ targets: glow, alpha: 0.4, scale: 0.7, duration: 900, delay: (i % 4) * 220, yoyo: true, repeat: -1 });
  }
  // balloons tied to the table's ends
  [-1, 1].forEach((side) => [0, 1, 2].forEach((i) => {
    const x = width / 2 + side * (104 + i * 13);
    const y = floor - 82 - (i % 2) * 20;
    const b = scene.add.container(0, 0, [
      scene.add.graphics().lineStyle(1, 0xffffff, 0.7).lineBetween(x, y + 14, width / 2 + side * 98, floor + 14),
      scene.add.ellipse(x, y, 22, 27, PARTY_COLORS[(i + (side > 0 ? 3 : 0)) % 5]!).setStrokeStyle(1.5, PANEL),
      scene.add.ellipse(x - 4, y - 6, 5, 8, 0xffffff, 0.6),
    ]);
    scene.tweens.add({ targets: b, y: -4, duration: 1300 + i * 200, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
  }));
}

/** The table with a cake for each twin. */
function props(scene: Phaser.Scene, floor: number, candles: number): PartyProps {
  const mid = viewSize(scene).width / 2;
  const top = floor + 2;
  const g = scene.add.graphics().setDepth(5);
  g.fillStyle(0x000000, 0.2).fillEllipse(mid, top + 50, 220, 14);
  g.fillStyle(0xffffff, 1).fillRoundedRect(mid - 100, top, 200, 14, 4);
  g.fillStyle(0x8fc7ff, 1).fillRect(mid - 98, top + 12, 196, 36);
  g.fillStyle(0xffffff, 1);
  for (let x = -98; x < 98; x += 14) g.fillTriangle(mid + x, top + 12, mid + x + 14, top + 12, mid + x + 7, top + 22);
  const flames = CAKES.map((c, i) => {
    const x = mid + (i ? TWIN_X : -TWIN_X);
    const w = 76;
    g.fillStyle(CREAM, 1).fillEllipse(x, top + 6, w + 12, 9);
    g.fillStyle(c.cake, 1).fillRoundedRect(x - w / 2, top - 20, w, 26, 4);
    g.fillStyle(c.icing, 1).fillRoundedRect(x - w / 2, top - 24, w, 12, 5);
    for (let k = 0; k < 6; k++) g.fillCircle(x - w / 2 + 8 + k * 12, top - 12, 4);
    const n = candles;
    const gap = Math.min(10, (w - 12) / Math.max(1, n - 1));
    return Array.from({ length: n }, (_, k) => {
      const cx = x + (k - (n - 1) / 2) * gap;
      g.fillStyle(PARTY_COLORS[k % 5]!, 1).fillRect(cx - 1.5, top - 35, 3, 12);
      const f = scene.add.ellipse(cx, top - 39, 4.5, 8, 0xffc640).setStrokeStyle(1, 0xff8a3c).setDepth(11);
      scene.tweens.add({ targets: f, scaleY: 0.75, scaleX: 1.15, duration: 180 + (k % 3) * 50, yoyo: true, repeat: -1 });
      return f;
    });
  });
  return {
    did(twin, n, before) {
      const f = flames[twin]?.[n];
      if (!f) return;
      scene.tweens.killTweensOf(f);
      f.setVisible(false);
      if (before) return;
      const smoke = scene.add.circle(f.x, f.y, 3, 0xffffff, 0.6).setDepth(12);
      scene.tweens.add({ targets: smoke, y: f.y - 26, x: f.x + 6, scale: 2, alpha: 0, duration: 700, onComplete: () => smoke.destroy() });
    },
  };
}

/** The birthday: the twins stand behind the table, each at her own cake (set back a little, so their faces show over the candles). */
export const birthdayLook: PartyLook = { twins: { x: TWIN_X, dy: -8 }, scenery, props };
