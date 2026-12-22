import * as Phaser from 'phaser';
import { COLORS, FONT } from '../config';
import { faceFor } from '../services/family';
import { hintTime } from '../services/hints';
import { viewSize } from './view';

const WIDTH = 420;
const HEIGHT = 74;
/** Below the goal line and the twin's name. */
const TOP = 60;

/**
 * A hint from someone on the walkie-talkie: their portrait, name and one line, near the top of the
 * screen. Unlike the dialogue box it doesn't stop the game: the twins keep walking while it is up.
 * It goes away by itself after enough time to read it, or with a tap.
 *
 * It is a Phaser Container (a group of objects that move, fade and scale together), slid in and out
 * with tweens. The time left is counted in tick(), called from the HUD's update, so it can stand
 * still while the pause menu is open.
 */
export class HintCard {
  private card?: Phaser.GameObjects.Container;
  private left = 0;

  constructor(private readonly scene: Phaser.Scene) {}

  get isOpen(): boolean {
    return !!this.card;
  }

  show(speaker: string, text: string): void {
    this.card?.destroy();
    const s = this.scene;
    const bg = s.add.rectangle(0, 0, WIDTH, HEIGHT, COLORS.panel, 0.94).setStrokeStyle(3, 0x8fd3a8).setInteractive({ useHandCursor: true });
    bg.on('pointerdown', () => this.close());
    const parts: Phaser.GameObjects.GameObject[] = [bg];
    const portrait = faceFor(speaker)?.portrait;
    const key = `portrait-${portrait}`;
    const hasFace = !!portrait && s.textures.exists(key);
    if (hasFace) {
      const face = s.add.image(-WIDTH / 2 + 38, 0, key);
      parts.push(s.add.rectangle(face.x, 0, 62, 62, 0x3b3d63), face.setDisplaySize(60, 60));
    }
    const x = -WIDTH / 2 + (hasFace ? 78 : 12);
    parts.push(
      s.add.text(x, -HEIGHT / 2 + 6, `${speaker} on the walkie-talkie`, { fontFamily: FONT, fontSize: '12px', color: COLORS.speaker, fontStyle: 'bold' }),
      s.add.text(x, -HEIGHT / 2 + 24, text, { fontFamily: FONT, fontSize: '15px', color: COLORS.text, lineSpacing: 2, wordWrap: { width: WIDTH / 2 - x - 10 } }),
    );
    this.card = s.add.container(0, 0, parts).setDepth(90).setAlpha(0);
    this.layout();
    s.tweens.add({ targets: this.card, alpha: 1, y: { from: this.card.y - 30, to: this.card.y }, duration: 300, ease: 'Back.Out' });
    this.left = hintTime(text);
  }

  /** One frame: counts down the time the card stays up. */
  tick(dtMs: number): void {
    if (!this.card) return;
    this.left -= dtMs;
    if (this.left <= 0) this.close();
  }

  close(): void {
    const card = this.card;
    if (!card) return;
    this.card = undefined;
    this.scene.tweens.killTweensOf(card);
    this.scene.tweens.add({ targets: card, alpha: 0, duration: 200, onComplete: () => card.destroy() });
  }

  layout(): void {
    this.card?.setPosition(viewSize(this.scene).width / 2, TOP + HEIGHT / 2);
  }
}
