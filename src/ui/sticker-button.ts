import * as Phaser from 'phaser';

const SIZE = 36;

/** A round button with a gold star on a little book, the same size and style as the menu button. The HUD opens the sticker book. */
export function addStickerButton(scene: Phaser.Scene, onTap: () => void): Phaser.GameObjects.Container {
  const bg = scene.add.circle(0, 0, SIZE / 2, 0x1d1b2e, 0.8).setStrokeStyle(2, 0xf4e9c8);
  const icon = scene.add.graphics();
  icon.fillStyle(0xb8763a, 1).fillRoundedRect(-9, -11, 18, 22, 2);
  icon.fillStyle(0xfff6df, 1).fillRect(-6, -9, 13, 18);
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 2.6 : 6;
    return new Phaser.Math.Vector2(0.5 + Math.cos(a) * r, Math.sin(a) * r);
  });
  icon.fillStyle(0xe0862e, 1).fillPoints(pts, true);
  const button = scene.add.container(0, 0, [bg, icon]).setDepth(200).setSize(SIZE + 8, SIZE + 8)
    .setInteractive({ useHandCursor: true });
  button.on('pointerdown', () => {
    onTap();
    scene.tweens.add({ targets: button, scale: { from: 0.85, to: 1 }, duration: 120 });
  });
  return button;
}
