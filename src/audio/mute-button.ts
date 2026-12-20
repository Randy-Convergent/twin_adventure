import * as Phaser from 'phaser';
import { bus } from '../services/event-bus';

/** Size of the tap area in game pixels. The game is scaled up on the iPad, so this is more than
 * the 44-point minimum Apple recommends. */
const SIZE = 36;

/**
 * A round speaker button that turns all sound on and off. It only sends 'mute-toggle' on the
 * event bus; the AudioDirector does the muting. The icon follows the Sound Manager's 'mute'
 * event, so every copy of the button (title, HUD, end) always shows the same state.
 *
 * Returns the container so a scene can ignore taps that land on it.
 */
export function addMuteButton(scene: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Container {
  const bg = scene.add.circle(0, 0, SIZE / 2, 0x1d1b2e, 0.8).setStrokeStyle(2, 0xf4e9c8);
  const icon = scene.add.graphics();
  const button = scene.add.container(x, y, [bg, icon]).setDepth(200).setSize(SIZE + 8, SIZE + 8)
    .setInteractive({ useHandCursor: true });

  const draw = () => {
    const muted = scene.sound.mute;
    icon.clear();
    // speaker: a small box and a cone
    icon.fillStyle(0xffffff, 1);
    icon.fillRect(-9, -4, 5, 8);
    icon.fillTriangle(-5, 0, 2, -9, 2, 9);
    icon.lineStyle(2, muted ? 0xff6b6b : 0xffffff, 1);
    if (muted) {
      // a red cross where the sound waves would be
      icon.lineBetween(5, -5, 12, 5);
      icon.lineBetween(12, -5, 5, 5);
    } else {
      icon.beginPath();
      icon.arc(3, 0, 5, -0.9, 0.9);
      icon.strokePath();
      icon.beginPath();
      icon.arc(3, 0, 10, -0.9, 0.9);
      icon.strokePath();
    }
  };
  draw();

  button.on('pointerdown', () => {
    bus.emit('mute-toggle');
    scene.tweens.add({ targets: button, scale: { from: 0.85, to: 1 }, duration: 120 });
  });
  scene.sound.on(Phaser.Sound.Events.GLOBAL_MUTE, draw);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.sound.off(Phaser.Sound.Events.GLOBAL_MUTE, draw));
  return button;
}
