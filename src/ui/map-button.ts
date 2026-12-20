import * as Phaser from 'phaser';
import { bus } from '../services/event-bus';

const SIZE = 36;

/**
 * A round button with a folded-map icon. It only sends 'map-toggle' on the event bus; the World
 * scene opens and closes the map. Same size and style as the sound button.
 */
export function addMapButton(scene: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Container {
  const bg = scene.add.circle(0, 0, SIZE / 2, 0x1d1b2e, 0.8).setStrokeStyle(2, 0xf4e9c8);
  const icon = scene.add.graphics();
  // three panels of a folded paper map, with a red "you are here" dot
  icon.fillStyle(0xf4e9c8, 1).fillRect(-10, -7, 6, 14).fillRect(4, -7, 6, 14);
  icon.fillStyle(0xd9c79a, 1).fillRect(-4, -8, 8, 14);
  icon.lineStyle(1.5, 0x1d1b2e, 1).strokeRect(-10, -8, 20, 15);
  icon.fillStyle(0xff6b6b, 1).fillCircle(1, -2, 2.5);
  const button = scene.add.container(x, y, [bg, icon]).setDepth(200).setSize(SIZE + 8, SIZE + 8)
    .setInteractive({ useHandCursor: true });
  button.on('pointerdown', () => {
    bus.emit('map-toggle');
    scene.tweens.add({ targets: button, scale: { from: 0.85, to: 1 }, duration: 120 });
  });
  return button;
}
