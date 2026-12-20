import * as Phaser from 'phaser';
import { bus } from '../services/event-bus';
import { FONT } from '../config';
import { family } from '../services/family';
import { castLayout, castMembers } from '../services/cast';
import { addMuteButton } from '../audio/mute-button';
import { MUTE_KEY } from '../services/audio-plan';
import { useUiCamera, viewSize } from '../ui/view';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('title');
  }

  create(): void {
    bus.emit('update-safe', true); // see services/update-gate.ts
    useUiCamera(this);
    const { width, height } = viewSize(this);
    this.cameras.main.setBackgroundColor('#6abe30');
    // a strip of grass tiles and some flowers for a little scenery
    for (let x = 0; x < width; x += 32) {
      for (let y = 0; y < height; y += 32) this.add.image(x + 16, y + 16, 'tilesheet', (x * 7 + y * 3) % 5 === 0 ? 1 : 0).setScale(0.5);
    }
    this.add.rectangle(width / 2, 92, width - 80, 110, 0x1d1b2e, 0.85).setStrokeStyle(3, 0xf4e9c8);
    this.add.text(width / 2, 70, family.title, { fontFamily: FONT, fontSize: '40px', color: '#ffd166', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000000', 6);
    this.add.text(width / 2, 118, family.subtitle, { fontFamily: FONT, fontSize: '26px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000000', 5);

    // the whole cast in a line, each with a name tag under their feet
    const feet = height - 76;
    const cast = castMembers();
    castLayout(cast.length, width).forEach((x, i) => {
      const m = cast[i]!;
      const s = this.add.sprite(x, m.pet ? feet + 4 : feet, m.sprite, m.frame).setOrigin(0.5, 1).setScale(m.pet ? 0.7 : 0.75);
      if (m.anim) s.play(m.anim);
      this.add.text(x, feet + 8, m.name, { fontFamily: FONT, fontSize: '13px', color: '#ffffff', fontStyle: 'bold' })
        .setOrigin(0.5, 0).setStroke('#000000', 4);
    });

    const prompt = this.add.text(width / 2, height - 36, 'Tap to start', { fontFamily: FONT, fontSize: '22px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000000', 5);
    this.tweens.add({ targets: prompt, alpha: 0.3, duration: 700, yoyo: true, repeat: -1 });
    this.add.text(width - 6, height - 4, `v${__APP_VERSION__}`, { fontFamily: FONT, fontSize: '10px', color: '#ffffff' }).setOrigin(1, 1);

    const mute = addMuteButton(this, 28, height - 28);
    let started = false;
    const go = () => {
      if (started) return;
      started = true;
      this.scene.start('world');
    };
    // a tap on the sound button should not start the game
    this.input.on('pointerdown', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (!over.includes(mute)) go();
    });
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== MUTE_KEY) go();
    });
  }
}
