import * as Phaser from 'phaser';

const SIZE = 36;

/**
 * A round button with three bars (the usual "menu" icon). Same size and style as the sound and
 * map buttons. Tapping it calls onTap; the HUD opens the pause menu.
 */
export function addMenuButton(scene: Phaser.Scene, x: number, y: number, onTap: () => void): Phaser.GameObjects.Container {
  const bg = scene.add.circle(0, 0, SIZE / 2, 0x1d1b2e, 0.8).setStrokeStyle(2, 0xf4e9c8);
  const icon = scene.add.graphics();
  icon.fillStyle(0xffffff, 1);
  for (const y of [-6, 0, 6]) icon.fillRoundedRect(-9, y - 1.5, 18, 3, 1.5);
  const button = scene.add.container(x, y, [bg, icon]).setDepth(200).setSize(SIZE + 8, SIZE + 8)
    .setInteractive({ useHandCursor: true });
  button.on('pointerdown', () => {
    onTap();
    scene.tweens.add({ targets: button, scale: { from: 0.85, to: 1 }, duration: 120 });
  });
  return button;
}
