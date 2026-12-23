import * as Phaser from 'phaser';
import { FONT } from '../config';
import { fishKey, makeFishTextures } from '../objects/silly-fish';
import { difficultyOf } from '../services/difficulty';
import { bus } from '../services/event-bus';
import { family } from '../services/family';
import {
  CASTS, CREEK_DEPTH, CREEK_WIDTH, FISH, FishingGame, LINE_X, fishKind, loadFishBook, roundMessage, saveFishBook,
  type FishId, type FishingEvent,
} from '../services/fishing';
import { hoopsKey, type HoopsInput } from '../services/hoops';
import { storage } from '../services/storage';
import { ChoiceButtons } from './choice-buttons';
import { viewSize } from './view';

const SKY = 0xbfe6f7;
const HILL = 0x8cc48a;
const TREES = 0x5f9e6a;
const GRASS = 0x7cc27a;
const WATER_TOP = 0x6cc3d9;
const WATER_LOW = 0x23618f;
const BED = 0xc9ab74;
const PEBBLES = [0x9c8a6b, 0xb7b1a3, 0x8a96a0] as const;
const REED = 0x4f9a5b;
const WOOD = 0xb98148;
const WOOD_DARK = 0x7d5128;
const CRACKER = 0xf0c879;
const CRACKER_EDGE = 0x9a6a2a;
const BTN = 0x3f7ac8;
const BTN_IDLE = 0x2a2d4a;
const GOLD = 0xffd166;
const STAR_EDGE = 0xb8791a;
const PANEL = 0x1d1b2e;
const CREAM = 0xf4e9c8;
/** Buttons are 44 points tall, the touch size Apple recommends. */
const BTN_H = 44;
/** The twins' sheets: frame 6 stands facing right, frame 0 faces us. */
const FACING_RIGHT = 6;
const FACING_DOWN = 0;
const TWIN_SCALE = 0.8;
/** The fish pictures are drawn at twice their size on screen. */
const FISH_SCALE = 0.5;
/** Where the top of the water is on a 360-point-tall screen; a taller one (an iPad) gets more sky and more creek bed. */
const WATER_Y = 134;
/** How far above the water the pole's tip is, and where the caught fish says hello. */
const TIP_UP = 74;
const HELLO_UP = 50;

/**
 * Fishing at the creek on screen: a cutaway view, with a twin on a little dock above and the silly
 * fish swimming below. The rules are in services/fishing.ts.
 *
 * Phaser ideas used here (the same build as the other minigames):
 *  - Everything sits in one Container at a high depth in the HUD scene, built when the game opens
 *    and destroyed when it closes. A full-screen interactive rectangle at the back takes taps, so
 *    a tap anywhere is the button.
 *  - Each fish is one Image that stays for the whole game. Every frame it is moved to where the
 *    rules say its swimmer is, and given that swimmer's picture (setTexture), so a fish that swims
 *    out of sight can come back as another kind without making a new object.
 *  - The pole and the line are one Graphics, cleared and drawn again every frame.
 *  - The game rules move on in tick(delta), which the HUD scene calls every frame.
 */
export class FishingCreek {
  private root?: Phaser.GameObjects.Container;
  private game?: FishingGame;
  private names: string[] = [];
  private book = new Set<FishId>();
  private left = 0;
  private waterY = WATER_Y;
  private fishPics: Phaser.GameObjects.Image[] = [];
  private twin!: Phaser.GameObjects.Sprite;
  private buddy?: Phaser.GameObjects.Sprite;
  private line!: Phaser.GameObjects.Graphics;
  private cracker!: Phaser.GameObjects.Container;
  /** The fish holding on, saying hello, or jumping back in. */
  private held!: Phaser.GameObjects.Image;
  private card!: Phaser.GameObjects.Container;
  private crackers!: Phaser.GameObjects.Container;
  private status!: Phaser.GameObjects.Text;
  private board!: Phaser.GameObjects.Container;
  private word!: Phaser.GameObjects.Text;
  private dropButton!: Phaser.GameObjects.Container;
  private dropLabel!: Phaser.GameObjects.Text;
  private endPanel?: Phaser.GameObjects.Container;
  /** The end panel's buttons, while it is up: the HUD scene sends keys and controllers to them. */
  choices?: ChoiceButtons;
  private wait?: Phaser.Time.TimerEvent;

  constructor(
    private readonly scene: Phaser.Scene,
    /** Called once the game closes, so the scene can hand the controls back. */
    private readonly onClose: () => void,
    /** 'Level' on the end panel: pick how hard it is, then play again. */
    private readonly pickLevel: () => void,
  ) {}

  get isOpen(): boolean {
    return !!this.root;
  }

  /** Open with these twins (0 or 1) fishing, in this order. */
  open(players: number[]): void {
    if (this.root) return;
    this.game = new FishingGame(players, newSeed(), difficultyOf('fishing'));
    this.names = players.map((i) => family.twins[i]!.name);
    // the book on the device, plus anyone met since the page opened (where the browser can't save)
    this.book = new Set([...this.book, ...loadFishBook(storage())]);
    this.draw();
    this.startTurn();
  }

  close(): void {
    if (!this.root) return;
    this.wait?.remove();
    this.wait = undefined;
    // stop every tween on the game's pictures first: a tween that finishes after its picture is
    // gone would touch a destroyed object
    this.scene.tweens.killTweensOf(this.root.getAll());
    this.root.destroy();
    this.root = undefined;
    this.endPanel = undefined;
    this.choices = undefined;
    this.buddy = undefined;
    this.fishPics = [];
    this.game = undefined;
    this.onClose();
  }

  /** Keyboard control while open. Returns true when the key was used. */
  key(e: KeyboardEvent): boolean {
    const i = hoopsKey(e.key);
    if (!this.root || !i) return false;
    if (!(e.repeat && i !== 'quit')) this.press(i); // holding a key down is one press, not many
    return true;
  }

  /** A press from a key, a controller button or the screen: drop, pull up, say bye, or play again once a round is over. */
  press(i: HoopsInput): void {
    const g = this.game;
    if (!this.root || !g) return;
    if (i === 'quit') this.close();
    else if (g.phase === 'over') this.playAgain();
    else {
      for (const e of g.press()) this.happened(e);
      this.place();
    }
  }

  /** Every frame from the HUD scene: the fish swim, and the cracker moves. */
  tick(deltaMs: number): void {
    const g = this.game;
    if (!this.root || !g || g.phase === 'over') return;
    for (const e of g.step(deltaMs)) this.happened(e);
    this.place();
  }

  // ------------------------------------------------------------------ play
  private startTurn(): void {
    const g = this.game!;
    const who = family.twins[g.player]!;
    this.twin.setTexture(who.sprite, FACING_RIGHT);
    const other = family.twins[1 - g.player]!;
    this.buddy?.setTexture(other.sprite, FACING_DOWN);
    this.scene.tweens.killTweensOf(this.held);
    this.held.setVisible(false);
    this.card.setVisible(false);
    this.status.setVisible(true).setText('Wait for a gap. Deeper fish are worth more stars!');
    this.say(g.players.length > 1 ? `${this.names[g.turn]}'s turn!` : 'Here, fishy fishy!');
    this.drawBoard();
    this.place();
  }

  /** Something happened: words, a sound, and a little animation. */
  private happened(e: FishingEvent): void {
    bus.emit('fishing', e);
    if (e.kind === 'drop') {
      this.status.setVisible(false); // they have got the idea
      this.splash();
    } else if (e.kind === 'grab') {
      this.scene.tweens.killTweensOf(this.held); // the last fish may still be jumping back in
      this.held.setTexture(fishKey(e.fish)).setVisible(true).setAlpha(1).setAngle(-60).setScale(FISH_SCALE).setX(this.left + LINE_X);
      this.say('Got a nibble!');
    } else if (e.kind === 'hello') this.hello(e.fish);
    else if (e.kind === 'splash') this.goodbye();
    else if (e.kind === 'empty') this.say('Just a soggy cracker!');
    else this.finish();
  }

  /** The fish pops up by the dock and says something silly. */
  private hello(id: FishId): void {
    const s = this.scene;
    const kind = fishKind(id);
    const isNew = !this.book.has(id);
    if (isNew) {
      this.book.add(id);
      saveFishBook(storage(), this.book);
    }
    this.splash();
    s.tweens.killTweensOf([this.held, this.word]);
    this.word.setAlpha(0);
    this.held.setAngle(0).setY(this.waterY - HELLO_UP).setScale(FISH_SCALE);
    s.tweens.add({ targets: this.held, scale: 0.9, duration: 260, ease: 'Back.Out' });
    s.tweens.add({ targets: this.held, angle: { from: -6, to: 6 }, duration: 260, yoyo: true, repeat: -1, ease: 'Sine.InOut' });

    // who it is, what it says, and its stars
    this.card.removeAll(true);
    this.card.add(s.add.rectangle(0, 0, 250, 72, PANEL, 0.95).setStrokeStyle(3, CREAM));
    this.card.add(s.add.text(0, -21, isNew ? `New friend: ${kind.name}!` : `${kind.name}!`, {
      fontFamily: FONT, fontSize: '15px', color: '#ffd166', fontStyle: 'bold',
    }).setOrigin(0.5));
    this.card.add(s.add.text(0, 0, `"${kind.hello}"`, { fontFamily: FONT, fontSize: '14px', color: '#ffffff' }).setOrigin(0.5));
    for (let i = 0; i < kind.stars; i++) this.card.add(star(s, (i - (kind.stars - 1) / 2) * 24, 22));
    this.card.setVisible(true).setScale(0.7);
    s.tweens.killTweensOf(this.card);
    s.tweens.add({ targets: this.card, scale: 1, duration: 220, ease: 'Back.Out' });
    this.drawBoard();
  }

  /** The fish jumps back into the creek. */
  private goodbye(): void {
    const s = this.scene;
    this.card.setVisible(false);
    s.tweens.killTweensOf(this.held);
    s.tweens.add({ targets: this.held, x: this.left + LINE_X + 80, duration: 520 });
    s.tweens.add({ targets: this.held, angle: 80, scale: FISH_SCALE, duration: 520 });
    s.tweens.add({
      targets: this.held, y: { from: this.waterY - HELLO_UP - 14, to: this.waterY + 14 }, duration: 520, ease: 'Quad.In',
      onComplete: () => {
        this.held.setVisible(false);
        this.splash(this.left + LINE_X + 80);
      },
    });
  }

  /** Rings and drops where something meets the water. */
  private splash(x = this.left + LINE_X): void {
    if (!this.root) return;
    const s = this.scene;
    const ring = s.add.ellipse(x, this.waterY, 20, 6).setStrokeStyle(2, 0xffffff, 0.9);
    this.add(ring);
    s.tweens.add({ targets: ring, scale: 2.6, alpha: 0, duration: 520, onComplete: () => ring.destroy() });
    for (const dx of [-16, -7, 7, 16]) {
      const drop = s.add.circle(x + dx / 2, this.waterY - 2, 2.5, 0xd8f3ff);
      this.add(drop);
      s.tweens.add({ targets: drop, x: x + dx, duration: 380 });
      s.tweens.add({ targets: drop, y: this.waterY - 20 + Math.abs(dx) / 2, duration: 190, yoyo: true, ease: 'Quad.Out', onComplete: () => drop.destroy() });
    }
  }

  /** Put the fish, the line and the cracker where the rules say they are. */
  private place(): void {
    const g = this.game!;
    const seen = new Map(g.swimming.map((f) => [f.swimmer, f]));
    this.fishPics.forEach((pic, i) => {
      const swimmer = g.creek[i]!;
      const f = seen.get(swimmer);
      pic.setVisible(!!f);
      if (!f) return;
      pic.setTexture(fishKey(f.kind)).setFlipX(swimmer.dir < 0);
      pic.setPosition(this.left + f.x, this.waterY + swimmer.depth + Math.sin(g.clock / 420 + i) * 2);
    });

    const x = this.left + LINE_X;
    const inWater = g.phase === 'sinking' || g.phase === 'pulling' || g.phase === 'riding';
    const y = inWater ? this.waterY + g.depth : this.waterY - 14;
    this.cracker.setPosition(x, y).setVisible(inWater || g.phase === 'ready');
    if (g.phase === 'riding') this.held.setPosition(x, y + 8);

    // the pole bends a little while a fish holds on
    const hand = { x: this.twin.x + 14, y: this.twin.y - 30 };
    const tip = { x, y: this.waterY - TIP_UP + (g.phase === 'riding' ? 12 : 0) };
    const l = this.line.clear();
    l.lineStyle(4, WOOD_DARK, 1).beginPath();
    l.moveTo(hand.x - 10, hand.y + 6);
    l.lineTo((hand.x + tip.x) / 2, (hand.y + tip.y) / 2 - (g.phase === 'riding' ? 8 : 2));
    l.lineTo(tip.x, tip.y).strokePath();
    if (this.cracker.visible) l.lineStyle(1.5, 0xffffff, 0.9).lineBetween(tip.x, tip.y, x, y - 6);

    this.dropButton.setVisible(['ready', 'sinking', 'hello'].includes(g.phase));
    this.dropLabel.setText(g.phase === 'ready' ? 'Drop!' : g.phase === 'hello' ? 'Bye!' : 'Pull up!');
    this.crackers.getAll().forEach((c, i) => (c as Phaser.GameObjects.Container).setAlpha(i < g.casts ? 1 : 0.25));
  }

  /** This twin's casts are used up: the other one's turn, or the end of the round. */
  private finish(): void {
    const g = this.game!;
    this.wait = this.scene.time.delayedCall(1300, () => {
      this.wait = undefined;
      if (!this.root || this.game !== g) return;
      g.next();
      if (g.phase === 'over') this.showEnd();
      else this.startTurn();
    });
  }

  private playAgain(): void {
    this.game!.again(newSeed(), difficultyOf('fishing'));
    this.endPanel?.destroy();
    this.endPanel = undefined;
    this.choices = undefined;
    this.startTurn();
  }

  /** Who won, and the fish book: everyone met so far, with the rest as dark shapes to find. */
  private showEnd(): void {
    const g = this.game!;
    const s = this.scene;
    bus.emit('fishing-over');
    s.tweens.killTweensOf(this.word);
    this.word.setAlpha(0);
    this.status.setVisible(false);
    this.dropButton.setVisible(false);
    const { width, height } = viewSize(s);
    const panel = s.add.container(width / 2, height / 2 + 20);
    panel.add(s.add.rectangle(0, 0, 480, 216, PANEL, 0.96).setStrokeStyle(3, CREAM));
    panel.add(s.add.text(0, -84, roundMessage(g, this.names), {
      fontFamily: FONT, fontSize: '17px', color: '#ffd166', fontStyle: 'bold', align: 'center', wordWrap: { width: 450 },
    }).setOrigin(0.5).setStroke('#000000', 3));
    panel.add(s.add.text(0, -58, this.names.map((n, i) => `${n}: ${g.scores[i]} star${g.scores[i] === 1 ? '' : 's'}`).join('   ·   '), {
      fontFamily: FONT, fontSize: '14px', color: '#ffffff', align: 'center',
    }).setOrigin(0.5));
    panel.add(s.add.rectangle(0, 4, 452, 86, WATER_LOW).setStrokeStyle(2, WATER_TOP));
    const all = this.book.size === FISH.length;
    panel.add(s.add.text(0, -27, all ? 'Fish book: you met them all!' : `Fish book: ${this.book.size} of ${FISH.length} friends`, {
      fontFamily: FONT, fontSize: '13px', color: '#ffffff', fontStyle: 'bold',
    }).setOrigin(0.5));
    FISH.forEach((f, i) => {
      const pic = s.add.image((i - (FISH.length - 1) / 2) * 44, 12, fishKey(f.id)).setScale(0.36);
      if (!this.book.has(f.id)) pic.setTint(0x000000).setAlpha(0.45);
      panel.add(pic);
    });
    this.choices = new ChoiceButtons(s, panel, 78, 130, [
      { label: 'Fish again', run: () => this.press('shoot') },
      { label: 'Level', run: this.pickLevel },
      { label: 'Done', run: () => this.press('quit') },
    ]);
    this.endPanel = panel;
    this.add(panel);
    this.drawBoard();
  }

  private say(text: string): void {
    this.scene.tweens.killTweensOf(this.word);
    this.word.setText(text).setAlpha(1).setScale(0.6);
    this.scene.tweens.add({ targets: this.word, scale: 1, duration: 220, ease: 'Back.Out' });
    this.scene.tweens.add({ targets: this.word, alpha: 0, delay: 1100, duration: 300 });
  }

  // ------------------------------------------------------------------ drawing
  private draw(): void {
    const s = this.scene;
    makeFishTextures(s);
    const { width, height } = viewSize(s);
    const cx = width / 2;
    const shade = s.add.rectangle(0, 0, width, height, 0x000000, 0.6).setOrigin(0, 0).setInteractive();
    shade.on('pointerdown', () => {
      if (this.game?.phase !== 'over') this.press('shoot'); // the panel at the end has its own buttons
    });
    this.root = s.add.container(0, 0, [shade]).setDepth(300);
    this.left = cx - CREEK_WIDTH / 2;
    const right = cx + CREEK_WIDTH / 2;
    this.waterY = WATER_Y + Math.max(0, height - 360) * 0.6;
    const top = 6;
    const bottom = height - 6;
    const bed = this.waterY + CREEK_DEPTH + 6;

    // the far bank: sky, hills, trees and grass
    this.add(s.add.rectangle(cx, top, CREEK_WIDTH, this.waterY - top, SKY).setOrigin(0.5, 0));
    const back = s.add.graphics();
    back.fillStyle(HILL, 1);
    for (let x = this.left + 70; x < right; x += 150) back.fillEllipse(x, this.waterY - 16, 210, 76);
    back.fillStyle(TREES, 1);
    for (let x = this.left + 24; x < right - 10; x += 46) back.fillCircle(x, this.waterY - 34 - ((x * 7) % 9), 15).fillRect(x - 2, this.waterY - 30, 4, 18);
    back.fillStyle(GRASS, 1).fillRect(this.left, this.waterY - 18, CREEK_WIDTH, 18);
    this.add(back);

    // the water, lighter at the top, then the sandy bed with pebbles and reeds
    const water = s.add.graphics();
    water.fillGradientStyle(WATER_TOP, WATER_TOP, WATER_LOW, WATER_LOW, 1).fillRect(this.left, this.waterY, CREEK_WIDTH, bottom - this.waterY);
    water.fillStyle(0xffffff, 0.7).fillRect(this.left, this.waterY, CREEK_WIDTH, 2);
    water.fillStyle(BED, 1).fillRect(this.left, bed, CREEK_WIDTH, bottom - bed);
    for (let i = 0; i < 26; i++) water.fillStyle(PEBBLES[i % 3]!, 1).fillEllipse(this.left + 14 + i * 23, bed + 3 + ((i * 5) % 8), 12 + (i % 3) * 4, 7);
    water.lineStyle(4, REED, 0.8);
    for (const x of [16, 30, 48, 548, 566, 586]) water.lineBetween(this.left + x, bed + 4, this.left + x + ((x % 5) - 2) * 3, bed - 50 - (x % 7) * 6);
    this.add(water);

    this.fishPics = this.game!.creek.map(() => {
      const pic = s.add.image(0, 0, fishKey('giggle')).setScale(FISH_SCALE);
      this.add(pic);
      return pic;
    });

    // the dock, with the twin who is fishing and the one who cheers
    const dock = s.add.graphics();
    dock.fillStyle(WOOD_DARK, 1);
    for (const x of [150, 252]) dock.fillRect(this.left + x, this.waterY - 6, 8, 46);
    dock.fillStyle(WOOD, 1).fillRect(this.left, this.waterY - 14, 270, 11);
    dock.lineStyle(2, WOOD_DARK, 1).strokeRect(this.left, this.waterY - 14, 270, 11);
    for (let x = 30; x < 270; x += 30) dock.lineBetween(this.left + x, this.waterY - 14, this.left + x, this.waterY - 3);
    this.add(dock);
    const feet = this.waterY - 10;
    const other = family.twins[1]!;
    if (s.textures.exists(other.sprite)) {
      this.buddy = s.add.sprite(this.left + 150, feet, other.sprite, FACING_DOWN).setOrigin(0.5, 1).setScale(TWIN_SCALE);
      this.add(this.buddy);
    }
    this.twin = s.add.sprite(this.left + 224, feet, family.twins[0]!.sprite, FACING_RIGHT).setOrigin(0.5, 1).setScale(TWIN_SCALE);
    this.add(this.twin);

    this.line = s.add.graphics();
    this.add(this.line);
    this.held = s.add.image(0, 0, fishKey('giggle')).setScale(FISH_SCALE).setVisible(false);
    this.add(this.held);
    this.cracker = cracker(s, 0, 0);
    this.add(this.cracker);

    // curtains beyond the frame, so a fish swimming off the edge doesn't show there
    if (this.left > 0) this.add(s.add.rectangle(0, 0, this.left, height, PANEL).setOrigin(0, 0));
    if (right < width) this.add(s.add.rectangle(right, 0, width - right, height, PANEL).setOrigin(0, 0));
    this.add(s.add.rectangle(cx, height / 2, CREEK_WIDTH, height - 12).setStrokeStyle(6, CREAM));

    // one cracker for each cast left
    this.crackers = s.add.container(right - 210, 34, Array.from({ length: CASTS }, (_, i) => cracker(s, i * 20, 0)));
    this.add(this.crackers);

    this.status = s.add.text(cx, height - 26, '', {
      fontFamily: FONT, fontSize: '13px', color: '#ffffff', fontStyle: 'bold', align: 'center', backgroundColor: '#1d1b2ecc',
      padding: { x: 8, y: 4 },
    }).setOrigin(0.5);
    this.add(this.status);
    this.card = s.add.container(this.left + LINE_X, this.waterY + 42).setVisible(false);
    this.add(this.card);
    this.word = s.add.text(this.left + LINE_X, this.waterY + 34, '', { fontFamily: FONT, fontSize: '20px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000000', 5).setAlpha(0);
    this.add(this.word);
    this.board = s.add.container(this.left + 14, 14);
    this.add(this.board);
    const drop = this.button(right - 66, 90, 108, 'Drop!', () => this.press('shoot'), true);
    this.dropButton = drop.box;
    this.dropLabel = drop.label;
    this.add(this.dropButton);
    this.add(this.button(right - 52, 34, 80, 'Done', () => this.press('quit')).box);
  }

  /** The scoreboard: each twin's name and stars, side by side. */
  private drawBoard(): void {
    const g = this.game!;
    const s = this.scene;
    this.board.removeAll(true);
    const each = 104;
    this.board.add(s.add.rectangle(0, 0, 8 + this.names.length * each, 30, PANEL, 0.85).setOrigin(0, 0).setStrokeStyle(2, CREAM));
    this.names.forEach((n, i) => {
      const x = 8 + i * each;
      const on = i === g.turn && g.phase !== 'over';
      this.board.add(s.add.text(x, 15, n, { fontFamily: FONT, fontSize: '13px', color: on ? '#ffd166' : '#ffffff', fontStyle: 'bold' }).setOrigin(0, 0.5));
      this.board.add(star(s, x + 70, 15).setScale(0.75));
      this.board.add(s.add.text(x + 80, 15, String(g.scores[i]), { fontFamily: FONT, fontSize: '13px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0, 0.5));
    });
  }

  private add(o: Phaser.GameObjects.GameObject): void {
    this.root?.add(o);
  }

  private button(x: number, y: number, w: number, text: string, run: () => void, primary = false): { box: Phaser.GameObjects.Container; label: Phaser.GameObjects.Text } {
    const bg = this.scene.add.rectangle(0, 0, w, BTN_H, primary ? BTN : BTN_IDLE).setStrokeStyle(3, primary ? GOLD : 0xffffff);
    const label = this.scene.add.text(0, 0, text, { fontFamily: FONT, fontSize: '16px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
    const box = this.scene.add.container(x, y, [bg, label]).setSize(w, BTN_H).setInteractive({ useHandCursor: true });
    box.on('pointerdown', run);
    return { box, label };
  }
}

function newSeed(): number {
  return Math.floor(Math.random() * 1_000_000);
}

/** A square cracker with little holes. */
function cracker(s: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Container {
  const bg = s.add.rectangle(0, 0, 13, 13, CRACKER).setStrokeStyle(2, CRACKER_EDGE);
  const holes = [[-3, -3], [3, -3], [-3, 3], [3, 3]].map(([dx, dy]) => s.add.circle(dx!, dy!, 1, CRACKER_EDGE));
  return s.add.container(x, y, [bg, ...holes]);
}

function star(s: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Graphics {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 4.5 : 10;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    return new Phaser.Math.Vector2(Math.cos(a) * r, Math.sin(a) * r);
  });
  const g = s.add.graphics({ x, y });
  g.fillStyle(GOLD, 1).fillPoints(pts, true);
  g.lineStyle(1.5, STAR_EDGE, 1).strokePoints(pts, true);
  return g;
}
