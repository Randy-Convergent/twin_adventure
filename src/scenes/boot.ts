import * as Phaser from 'phaser';
import { family, portraitKeys } from '../services/family';
import { groundKey, paintedGround } from '../services/painted-ground';
import { CAT, DOG, PERSON, makeAnims } from '../objects/character';
import { useUiCamera, viewSize } from '../ui/view';
import { AudioDirector } from '../audio/audio-director';
import { AUDIO_KEYS, AUDIO_TIMEOUT_MS, AudioSettings } from '../services/audio-plan';

/** Loads every asset once and builds the animations, then shows the title. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  preload(): void {
    useUiCamera(this);
    const { width, height } = viewSize(this);
    const bar = this.add.rectangle(width / 2 - 100, height / 2, 0, 8, 0xffd166).setOrigin(0, 0.5);
    this.add.rectangle(width / 2, height / 2, 204, 12).setStrokeStyle(2, 0xffffff);
    this.load.on('progress', (p: number) => (bar.width = 200 * p));

    this.load.setPath('assets/');
    this.load.image('tiles', 'tilesets/neighborhood.png');
    this.load.spritesheet('tilesheet', 'tilesets/neighborhood.png', { frameWidth: 64, frameHeight: 64 });
    this.load.tilemapTiledJSON('map', `maps/${family.map}.tmj`);
    // once the map is in, queue its painted ground pictures (smooth roads, creek and trails)
    this.load.once('filecomplete-tilemapJSON-map', (_key: string, _type: string, data: { properties?: unknown }) => {
      paintedGround(data?.properties)?.chunks.forEach((c, i) => this.load.image(groundKey(i), `maps/${c.file}`));
    });
    for (const key of ['twin1', 'twin2', 'parent', 'parent2', 'friend1', 'friend2', 'friend3']) {
      this.load.spritesheet(key, `sprites/${key}.png`, { frameWidth: 64, frameHeight: 96 });
    }
    this.load.spritesheet('lilly', 'sprites/lilly.png', { frameWidth: 64, frameHeight: 64 });
    this.load.spritesheet('stormy', 'sprites/stormy.png', { frameWidth: 64, frameHeight: 64 });
    this.load.spritesheet('items', 'sprites/items.png', { frameWidth: 64, frameHeight: 64 });
    // dialogue portraits made from family photos (tools/photo_pipeline/make_portraits.py)
    for (const k of portraitKeys()) this.load.image(`portrait-${k}`, `portraits/${k}.png`);
    // Sound is optional: a file that fails or takes too long is skipped (the AudioDirector
    // plays only what loaded), so a network problem can never stop the game from starting.
    for (const key of AUDIO_KEYS) this.load.audio(key, `audio/${key}.mp3`, undefined, { responseType: 'arraybuffer', timeout: AUDIO_TIMEOUT_MS });
  }

  create(): void {
    for (const key of ['twin1', 'twin2', 'parent', 'parent2', 'friend1', 'friend2', 'friend3']) makeAnims(this, key, PERSON);
    makeAnims(this, 'lilly', DOG, 10);
    makeAnims(this, 'stormy', CAT, 8);
    this.anims.create({ key: 'lilly-wag', frames: [13, 14].map((frame) => ({ key: 'lilly', frame })), frameRate: 6, repeat: -1 });
    this.anims.create({ key: 'stormy-sit', frames: [0, 0, 0, 0, 1].map((frame) => ({ key: 'stormy', frame })), frameRate: 3, repeat: -1 });
    new AudioDirector(this.game, new AudioSettings(storage())).start();
    this.scene.start('title');
  }
}

/** localStorage, or null where the browser refuses it (some private-browsing modes). */
function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
