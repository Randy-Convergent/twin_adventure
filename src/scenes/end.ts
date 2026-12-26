import * as Phaser from 'phaser';
import { bus } from '../services/event-bus';
import { FONT } from '../config';
import { family, petName } from '../services/family';
import { PETS, scenario } from '../services/scenarios';
import { addMuteButton } from '../audio/mute-button';
import { MUTE_KEY } from '../services/audio-plan';
import { itemKey, makeQuestItemTextures } from '../objects/quest-items';
import { addStanding } from '../objects/standing';
import { onNewSize, smoothStretch, useUiCamera, viewSize } from '../ui/view';
import { latestSave, loadSave, setResume } from '../services/save';
import { storage } from '../services/storage';
import { PAD, PadReader, playerCount } from '../services/players';
import { readPads } from '../services/pads';

/**
 * The lost pet is home: the intro quest is done. A tap goes back into the neighborhood, now free
 * to explore, picking up the save World just wrote (services/save.ts).
 */
export class EndScene extends Phaser.Scene {
  constructor() {
    super('end');
  }

  private pads = [new PadReader(), new PadReader()];
  /** Goes on to the neighborhood, once the words have had a moment to be read. */
  private goOn?: () => void;

  create(): void {
    this.pads = [new PadReader(), new PadReader()];
    this.goOn = undefined;
    bus.emit('update-safe', true); // see services/update-gate.ts
    useUiCamera(this);
    smoothStretch(this);
    const { width, height } = viewSize(this);
    this.cameras.main.setBackgroundColor('#1d1b2e');
    this.cameras.main.fadeIn(800);
    addStanding(this, width / 2 - 50, height / 2 - 40, 'twin1');
    addStanding(this, width / 2 + 50, height / 2 - 40, 'twin2');
    // the pet that was lost sits between the twins, and the one that showed the way beside them
    const sc = scenario();
    const lost = PETS[sc.pet];
    this.add.sprite(width / 2, height / 2 - 20, lost.sprite, lost.restFrame).setScale(lost.kind === 'dog' ? 1 : 0.85).play(lost.restAnim);
    if (sc.guide) {
      const g = PETS[sc.guide.pet];
      this.add.sprite(width / 2 + 100, height / 2 - 16, g.sprite, g.restFrame).setScale(0.75).play(g.restAnim);
    }
    this.add.text(width / 2, 50, `${petName(sc.pet)} is home!`, { fontFamily: FONT, fontSize: '30px', color: '#ffd166', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000000', 6);
    const line = this.add.text(width / 2, height - 90, family.endLine, {
      fontFamily: FONT, fontSize: '24px', color: '#ffffff', fontStyle: 'bold', align: 'center', wordWrap: { width: width - 60 },
    }).setOrigin(0.5).setStroke('#000000', 5).setAlpha(0);
    this.tweens.add({ targets: line, alpha: 1, delay: 1200, duration: 1000 });
    // something shiny drops in front of the pet: the start of the mystery key quest
    makeQuestItemTextures(this, ['old_key']);
    const key = this.add.image(width / 2 + 4, height / 2 - 60, itemKey('old_key')).setAlpha(0);
    this.tweens.add({ targets: key, alpha: 1, delay: 2000, duration: 200 });
    this.tweens.add({ targets: key, y: height / 2 + 34, delay: 2000, duration: 700, ease: 'Bounce.Out' });
    const tease = this.add.text(width / 2, height - 60, `But what did ${petName(sc.pet)} bring home?`, {
      fontFamily: FONT, fontSize: '18px', color: '#ffd166', fontStyle: 'bold',
    }).setOrigin(0.5).setStroke('#000000', 5).setAlpha(0);
    this.tweens.add({ targets: tease, alpha: 1, delay: 2600, duration: 500 });
    const again = this.add.text(width / 2, height - 30, 'Tap to keep exploring', { fontFamily: FONT, fontSize: '16px', color: '#cccccc' })
      .setOrigin(0.5).setAlpha(0);
    this.tweens.add({ targets: again, alpha: 1, delay: 3000, duration: 600 });
    const mute = addMuteButton(this, 28, height - 28);
    let left = false;
    onNewSize(this, () => { if (!left) this.scene.restart(); });
    this.time.delayedCall(3000, () => {
      const again = () => {
        if (left) return;
        left = true;
        setResume(latestSave() ?? loadSave(storage())); // the save World just wrote, even if the browser refused to store it
        this.scene.start('world');
      };
      this.goOn = again;
      this.input.on('pointerdown', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
        if (!over.includes(mute)) again();
      });
      this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
        if (e.key.toLowerCase() !== MUTE_KEY) again();
      });
    });
  }

  update(): void {
    const pads = readPads(playerCount());
    this.pads.forEach((r, i) => {
      r.read(pads[i]);
      if ([PAD.a, PAD.b, PAD.start].some((b) => r.pressed.has(b))) this.goOn?.();
    });
  }
}
