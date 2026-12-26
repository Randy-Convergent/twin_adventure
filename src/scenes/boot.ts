import * as Phaser from 'phaser';
import { loadDifficulties } from '../services/difficulty';
import { loadSettings } from '../services/settings';
import { loadLooks } from '../services/looks';
import { loadTimeOfDay } from '../services/daylight';
import { storage } from '../services/storage';
import { preview } from '../services/party';
import { PARTIES, setParty } from '../services/parties';
import { family, portraitKeys } from '../services/family';
import { CAT, DOG, PERSON, makeAnims } from '../objects/character';
import { PEOPLE, loadStanding, smoothStanding } from '../objects/standing';
import { NEIGHBOR_DOG, WALKERS } from '../objects/neighbors';
import { CARS } from '../objects/cars';
import { ANIMALS, makeAnimalAnims } from '../objects/herd';
import { useUiCamera, viewSize } from '../ui/view';
import { AudioDirector } from '../audio/audio-director';
import { AUDIO_KEYS, AUDIO_TIMEOUT_MS, AudioSettings } from '../services/audio-plan';
import { PICTURES } from '../dialogue/tags';
import { bookPictures } from '../services/library';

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
    for (const key of PEOPLE) {
      this.load.spritesheet(key, `sprites/${key}.png`, { frameWidth: 64, frameHeight: 96 });
    }
    loadStanding(this); // the same people, larger, for the title screen and the endings
    // the made-up neighbors who walk the sidewalks (objects/neighbors.ts) and the dog walker's dog
    for (const { key } of WALKERS) this.load.spritesheet(key, `sprites/${key}.png`, { frameWidth: 64, frameHeight: 96 });
    this.load.spritesheet(CARS.key, 'sprites/cars.png', { frameWidth: CARS.frameWidth, frameHeight: CARS.frameHeight }); // cars that drive by
    this.load.spritesheet(NEIGHBOR_DOG, `sprites/${NEIGHBOR_DOG}.png`, { frameWidth: 64, frameHeight: 64 });
    this.load.spritesheet('lilly', 'sprites/lilly.png', { frameWidth: 64, frameHeight: 64 });
    for (const cat of ['stormy', 'cubby']) this.load.spritesheet(cat, `sprites/${cat}.png`, { frameWidth: 64, frameHeight: 64 });
    this.load.spritesheet('items', 'sprites/items.png', { frameWidth: 64, frameHeight: 64 });
    for (const g of ['gate', 'gate_side']) this.load.spritesheet(g, `sprites/${g}.png`, { frameWidth: 64, frameHeight: 64 });
    for (const { key, size } of ANIMALS) this.load.spritesheet(key, `sprites/${key}.png`, { frameWidth: size, frameHeight: size });
    // the inside of the house (tools/art/house_inside.py)
    this.load.image('house-rooms', 'house/rooms.png');
    this.load.atlas('house-things', 'house/things.png', 'house/things.json');
    // dialogue portraits made from family photos (tools/photo_pipeline/make_portraits.py)
    for (const k of portraitKeys()) this.load.image(`portrait-${k}`, `portraits/${k}.png`);
    // pictures a friend shows during a dialogue line (`# show: drawing` in the .ink file)
    this.load.image('golf-logo', 'pictures/golf-logo.png'); // the golf course's own logo
    for (const k of PICTURES) this.load.image(`picture-${k}`, `pictures/${k}.png`);
    // pictures in the little library's books (tools/art/make_book_pictures.py)
    for (const k of bookPictures()) this.load.image(`book-${k}`, `pictures/books/${k}.png`);
    // Sound is optional: a file that fails or takes too long is skipped (the AudioDirector
    // plays only what loaded), so a network problem can never stop the game from starting.
    for (const key of AUDIO_KEYS) this.load.audio(key, `audio/${key}.mp3`, undefined, { responseType: 'arraybuffer', timeout: AUDIO_TIMEOUT_MS });
  }

  create(): void {
    smoothStanding(this);
    for (const key of PEOPLE) makeAnims(this, key, PERSON);
    makeAnims(this, 'lilly', DOG, 10);
    for (const { key, rate } of WALKERS) makeAnims(this, key, PERSON, rate);
    makeAnims(this, NEIGHBOR_DOG, DOG, 10);
    for (const cat of ['stormy', 'cubby']) makeAnims(this, cat, CAT, 8);
    makeAnimalAnims(this);
    for (const g of ['gate', 'gate_side']) {  // a yard gate swinging open, and shut (the same frames backward)
      this.anims.create({ key: `${g}-open`, frames: this.anims.generateFrameNumbers(g, { start: 0, end: 3 }), frameRate: 14 });
      this.anims.create({ key: `${g}-close`, frames: this.anims.generateFrameNumbers(g, { start: 3, end: 0 }), frameRate: 14 });
    }
    this.anims.create({ key: 'lilly-wag', frames: [13, 14].map((frame) => ({ key: 'lilly', frame })), frameRate: 6, repeat: -1 });
    for (const cat of ['stormy', 'cubby']) {
      this.anims.create({ key: `${cat}-sit`, frames: [0, 0, 0, 0, 1].map((frame) => ({ key: cat, frame })), frameRate: 3, repeat: -1 });
    }
    loadSettings(storage());
    loadDifficulties(storage());
    loadLooks(storage());
    loadTimeOfDay(storage());
    new AudioDirector(this.game, new AudioSettings(storage())).start();
    const party = PARTIES.find((p) => preview(p) === 'now');
    if (party) setParty(party);
    this.scene.start(party ? 'party' : 'title');
  }
}

