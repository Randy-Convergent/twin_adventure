import * as Phaser from 'phaser';
import { FONT } from '../config';
import { PANCAKE_SCALE, makePancakeTextures, pancakeKey } from '../objects/pancake-pictures';
import { difficultyOf, type Difficulty } from '../services/difficulty';
import { bus } from '../services/event-bus';
import { family } from '../services/family';
import { hoopsKey, type HoopsInput } from '../services/hoops';
import {
  HALF, PancakeGame, THICK, loadTallest, roundMessage, saveTallest,
  type Pancake, type PancakeEvent,
} from '../services/pancakes';
import { storage } from '../services/storage';
import { ChoiceButtons } from './choice-buttons';
import { viewSize } from './view';

const SKY_TOP = 0x9fd8f5;
const SKY_LOW = 0xe4f6fb;
const HILL = 0x9fd09a;
const TREES = 0x6fae74;
const LAWN = 0x86c97c;
const FENCE = 0xf6efe0;
const FENCE_EDGE = 0xc9b998;
const CLOTH = 0xffffff;
const CLOTH_CHECK = 0xe8606a;
const TABLE_EDGE = 0x8a5a32;
const PLATE = 0xf4f7fb;
const PLATE_EDGE = 0x8fa3bd;
const GRIDDLE = 0x3a3f4c;
const GRIDDLE_TOP = 0x565d6e;
const SYRUP = 0x9a4b12;
const BUTTER = 0xffe37a;
const BTN = 0x3f7ac8;
const BTN_IDLE = 0x2a2d4a;
const GOLD = 0xffd166;
const PANEL = 0x1d1b2e;
const CREAM = 0xf4e9c8;
const OUTLINE = '#1d1b2ecc';
/** Buttons are 44 points tall, the touch size Apple recommends. */
const BTN_H = 44;
/** People's sheets: frame 0 faces us, frame 3 stands facing left, frame 6 right. */
const FACING_DOWN = 0;
const FACING_LEFT = 3;
const FACING_RIGHT = 6;
/** Lilly sits facing us in the last row of her sheet. */
const DOG_SIT = 12;
const PEOPLE_SCALE = 1.1;
/** The table takes up this much of the bottom of the screen. */
const TABLE_H = 62;

/**
 * Mom's pancake stack on screen: a breakfast table on the lawn, with Mom at the griddle, the twins
 * cheering, and the tower swaying on its plate. The rules are in services/pancakes.ts.
 *
 * Phaser ideas used here (the same build as the other minigames):
 *  - Everything sits in one Container at a high depth in the HUD scene, built when the game opens
 *    and destroyed when it closes. A full-screen interactive rectangle at the back takes taps, so
 *    a tap anywhere drops the pancake.
 *  - There is no physics engine at work. The rules say where each pancake is, and every frame each
 *    picture is moved there; the higher ones are moved further by the sway, which bends the tower.
 *  - Only once a round is over do tweens take over: a tower that tips tumbles onto the table, each
 *    pancake with its own little arc and spin.
 *  - The game rules move on in tick(delta), which the HUD scene calls every frame.
 */
export class PancakeStack {
  private root?: Phaser.GameObjects.Container;
  private game?: PancakeGame;
  private names: string[] = [];
  /** The tallest tower on each level. */
  private readonly records: Partial<Record<Difficulty, number>> = {};
  private cx = 0;
  /** The height on screen the first pancake lies on. */
  private plateY = 0;
  /** The pancakes and what falls off them, in front of the table. */
  private food!: Phaser.GameObjects.Container;
  private stack: Phaser.GameObjects.Image[] = [];
  private nextPic!: Phaser.GameObjects.Image;
  private twins: Phaser.GameObjects.Sprite[] = [];
  private flag!: Phaser.GameObjects.Container;
  private spares!: Phaser.GameObjects.Container;
  private count!: Phaser.GameObjects.Text;
  private status!: Phaser.GameObjects.Text;
  private word!: Phaser.GameObjects.Text;
  private dropButton!: Phaser.GameObjects.Container;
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

  /** Open with these twins (0 or 1) taking turns, in this order. `dog`: Lilly is home, and hopes for a snack. */
  open(players: number[], dog = true): void {
    if (this.root) return;
    this.game = new PancakeGame(players, newSeed(), difficultyOf('pancakes'));
    this.names = players.map((i) => family.twins[i]!.name);
    this.draw(dog);
    this.startRound();
  }

  close(): void {
    if (!this.root) return;
    this.wait?.remove();
    this.wait = undefined;
    // stop every tween on the game's pictures first: a tween that finishes after its picture is
    // gone would touch a destroyed object
    this.scene.tweens.killTweensOf([...this.root.getAll(), ...this.food.getAll()]);
    this.root.destroy();
    this.root = undefined;
    this.endPanel = undefined;
    this.choices = undefined;
    this.stack = [];
    this.twins = [];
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

  /** A press from a key, a controller button or the screen: drop the pancake, or stack again once a round is over. */
  press(i: HoopsInput): void {
    const g = this.game;
    if (!this.root || !g) return;
    if (i === 'quit') this.close();
    else if (g.phase === 'over') this.playAgain();
    else for (const e of g.drop()) this.happened(e);
  }

  /** Every frame from the HUD scene: the next pancake slides or falls, and the tower sways. */
  tick(deltaMs: number): void {
    const g = this.game;
    if (!this.root || !g || g.phase === 'over') return;
    for (const e of g.step(deltaMs)) this.happened(e);
    this.place();
  }

  // ------------------------------------------------------------------ play
  private startRound(): void {
    const g = this.game!;
    this.scene.tweens.killTweensOf(this.food.getAll());
    this.food.removeAll(true);
    this.stack = [];
    this.nextPic = this.scene.add.image(0, 0, pancakeKey(g.next.kind)).setOrigin(0.5, 1).setScale(PANCAKE_SCALE);
    this.food.add(this.nextPic);
    this.flag.setY(this.plateY - g.goal * THICK);
    (this.flag.getByName('number') as Phaser.GameObjects.Text).setText(String(g.goal));
    this.dropButton.setVisible(true);
    this.tell('Tap or press Action to drop the pancake!');
    this.say(g.players.length > 1 ? `Stack ${g.goal} together!` : `Stack ${g.goal} pancakes!`);
    this.refresh();
    this.place();
  }

  /** Something happened: words, a sound, and a little animation. */
  private happened(e: PancakeEvent): void {
    const g = this.game!;
    bus.emit('pancakes', e);
    if (e.kind === 'drop') return;
    if (e.kind === 'land') {
      this.addToStack();
      this.say(e.perfect ? 'Perfect!' : g.advice ? 'Wobble, wobble!' : 'Nice!', e.perfect ? '#ffd166' : '#ffffff', 500);
    } else if (e.kind === 'flop') {
      this.flop(e.pancake, e.dir);
      this.say('Flop!');
    } else if (e.kind === 'topple') {
      this.addToStack();
      this.topple(e.dir);
    } else if (e.kind === 'goal') this.syrup();
    else this.say('No more batter!');

    if (e.kind === 'topple' || e.kind === 'goal' || e.kind === 'empty') this.finish(); // the round's last event
    else if (g.phase !== 'ending') {
      this.nextPic.setTexture(pancakeKey(g.next.kind));
      this.food.bringToTop(this.nextPic);
      const side = g.advice;
      this.tell(side ? `The tower is leaning! Put the next one a little to the ${side}.` : '');
    }
    this.refresh();
  }

  /** The pancake that just landed becomes part of the tower, with a little squish. */
  private addToStack(): void {
    const g = this.game!;
    const top = g.tower[g.tower.length - 1]!;
    const pic = this.scene.add.image(0, 0, pancakeKey(top.kind)).setOrigin(0.5, 1).setScale(PANCAKE_SCALE);
    this.food.add(pic);
    this.stack.push(pic);
    pic.setPosition(this.nextPic.x, this.plateY - (this.stack.length - 1) * THICK); // (a tower that tips at once tumbles from here)
    this.scene.tweens.add({ targets: pic, scaleX: { from: PANCAKE_SCALE * 1.08, to: PANCAKE_SCALE }, scaleY: { from: PANCAKE_SCALE * 0.75, to: PANCAKE_SCALE }, duration: 180 });
  }

  /** Put the tower and the next pancake where the rules say they are. */
  private place(): void {
    const g = this.game!;
    // (a tower that tipped is tumbling: its tweens move it now)
    if (g.result !== 'topple') {
      this.stack.forEach((pic, i) => pic.setPosition(this.cx + g.tower[i]!.x + g.swayAt(i), this.plateY - i * THICK));
    }
    this.nextPic.setVisible(g.phase === 'sliding' || g.phase === 'falling').setPosition(this.cx + g.next.x, this.plateY - g.nextY);
  }

  /** A pancake that missed bounces off onto the tablecloth and fades away. */
  private flop(p: Pancake, dir: 1 | -1): void {
    const g = this.game!;
    const y = this.plateY - g.tower.length * THICK;
    const pic = this.scene.add.image(this.cx + p.x, y, pancakeKey(p.kind)).setOrigin(0.5, 1).setScale(PANCAKE_SCALE);
    this.food.add(pic);
    this.tumble(pic, dir, 40, () => this.scene.tweens.add({ targets: pic, alpha: 0, delay: 500, duration: 400, onComplete: () => pic.destroy() }));
  }

  /** The tower tips over: the top goes furthest, and everything ends up in a pile on the table. */
  private topple(dir: 1 | -1): void {
    this.say('Whoooa! Splat!');
    this.stack.forEach((pic, i) => this.tumble(pic, dir, 14 + i * 13, undefined, (this.stack.length - i) * 35));
  }

  /** One pancake falls to the table in an arc, spinning, and lands flat. */
  private tumble(pic: Phaser.GameObjects.Image, dir: 1 | -1, far: number, done?: () => void, delay = 0): void {
    const s = this.scene;
    const x = Phaser.Math.Clamp(pic.x + dir * far, this.cx - 230, this.cx + 230);
    const y = this.plateY + 12 + ((far * 7) % 22);
    const duration = 420 + (y - pic.y) * 1.2;
    s.tweens.add({ targets: pic, x, duration, delay });
    s.tweens.add({ targets: pic, angle: dir * 360, duration, delay });
    s.tweens.add({ targets: pic, y, duration, delay, ease: 'Back.In', onComplete: done });
  }

  /** The goal is reached: butter on top, and syrup runs down the sides. */
  private syrup(): void {
    const g = this.game!;
    const s = this.scene;
    const top = g.tower[g.tower.length - 1]!;
    this.say('Syrup time!', '#ffd166', 1500);
    const y = this.plateY - g.tower.length * THICK;
    const pour = s.add.graphics({ x: this.cx + top.x, y });
    pour.fillStyle(SYRUP, 1).fillEllipse(0, 1, HALF * 1.6, 12);
    for (const [dx, long] of [[-30, 26], [-12, 40], [9, 22], [28, 34]] as const) pour.fillRoundedRect(dx - 4, 2, 8, long, 4);
    pour.fillStyle(0xffffff, 0.35).fillEllipse(-14, -1, 24, 3);
    pour.setScale(1, 0.05);
    const butter = s.add.rectangle(this.cx + top.x, y - 70, 18, 10, BUTTER).setStrokeStyle(1.5, 0xc79a2a);
    this.food.add([pour, butter]);
    s.tweens.add({ targets: pour, scaleY: 1, duration: 900, delay: 300, ease: 'Sine.Out' });
    s.tweens.add({ targets: butter, y: y - 5, duration: 500, delay: 150, ease: 'Bounce.Out' });
    for (const t of this.twins) s.tweens.add({ targets: t, y: t.y - 14, duration: 180, yoyo: true, repeat: 3, ease: 'Quad.Out' });
  }

  /** The tallest tower on this level: the record on the device, or the one since the page opened (where the browser can't save). */
  private get tallest(): number {
    const d = this.game!.difficulty;
    return Math.max(this.records[d] ?? 0, loadTallest(storage(), d));
  }

  /** A moment to look at the tower (or the pile), then the panel. */
  private finish(): void {
    const g = this.game!;
    this.dropButton.setVisible(false);
    this.tell('');
    if (g.tower.length > this.tallest && g.result !== 'topple') {
      this.records[g.difficulty] = g.tower.length;
      saveTallest(storage(), g.tower.length, g.difficulty);
    }
    this.wait = this.scene.time.delayedCall(g.result === 'empty' ? 1500 : 2100, () => {
      this.wait = undefined;
      if (!this.root || this.game !== g) return;
      g.finish();
      this.showEnd();
    });
  }

  private playAgain(): void {
    this.game!.again(newSeed(), difficultyOf('pancakes'));
    this.endPanel?.destroy();
    this.endPanel = undefined;
    this.choices = undefined;
    this.startRound();
  }

  private showEnd(): void {
    const g = this.game!;
    const s = this.scene;
    bus.emit('pancakes-over');
    s.tweens.killTweensOf(this.word);
    this.word.setAlpha(0);
    const { width, height } = viewSize(s);
    const panel = s.add.container(width / 2, height / 2 - 10);
    panel.add(s.add.rectangle(0, 0, 420, 150, PANEL, 0.95).setStrokeStyle(3, CREAM));
    panel.add(s.add.text(0, -46, roundMessage(g, this.names), {
      fontFamily: FONT, fontSize: '17px', color: '#ffd166', fontStyle: 'bold', align: 'center', wordWrap: { width: 390 },
    }).setOrigin(0.5).setStroke('#000000', 3));
    const facts = [`Perfect drops: ${g.perfects}`, ...(this.tallest ? [`Tallest tower: ${this.tallest}`] : [])];
    panel.add(s.add.text(0, -8, facts.join('   ·   '), { fontFamily: FONT, fontSize: '14px', color: '#ffffff' }).setOrigin(0.5));
    this.choices = new ChoiceButtons(s, panel, 42, 120, [
      { label: 'Stack again', run: () => this.press('shoot') },
      { label: 'Level', run: this.pickLevel },
      { label: 'Done', run: () => this.press('quit') },
    ]);
    this.endPanel = panel;
    this.add(panel);
  }

  private say(text: string, color = '#ffffff', hold = 1000): void {
    this.scene.tweens.killTweensOf(this.word);
    this.word.setText(text).setColor(color).setAlpha(1).setScale(0.6);
    this.scene.tweens.add({ targets: this.word, scale: 1, duration: 220, ease: 'Back.Out' });
    this.scene.tweens.add({ targets: this.word, alpha: 0, delay: hold, duration: 300 });
  }

  /** The line at the bottom: what to do. Nothing hides it. */
  private tell(text: string): void {
    this.status.setText(text).setVisible(!!text);
  }

  /** The count, the batter left, and whose turn it is (that twin stands a little taller). */
  private refresh(): void {
    const g = this.game!;
    const turn = g.players.length > 1 && g.phase !== 'ending' ? `   ${this.names[g.turn]}'s turn!` : '';
    this.count.setText(`${g.tower.length} of ${g.goal}${turn}`);
    if (this.spares.length !== g.rules.spares) { // the round starts, maybe on another level
      this.spares.removeAll(true);
      this.spares.add(Array.from({ length: g.rules.spares }, (_, i) => this.scene.add.image(i * 34, 0, pancakeKey('plain')).setScale(0.16)));
    }
    this.spares.getAll().forEach((c, i) => (c as Phaser.GameObjects.Image).setAlpha(i < g.spares ? 1 : 0.2));
    this.twins.forEach((t, i) => {
      const on = g.players.length > 1 && g.phase !== 'ending' && i === g.player;
      t.setScale(on ? PEOPLE_SCALE * 1.12 : PEOPLE_SCALE);
    });
  }

  // ------------------------------------------------------------------ drawing
  private draw(dog: boolean): void {
    const s = this.scene;
    makePancakeTextures(s);
    const { width, height } = viewSize(s);
    this.cx = width / 2;
    const cx = this.cx;
    const fw = Math.min(width - 16, 600);
    const left = cx - fw / 2;
    const right = cx + fw / 2;
    const top = 6;
    const bottom = height - 6;
    const table = bottom - TABLE_H;
    this.plateY = table + 12;

    const shade = s.add.rectangle(0, 0, width, height, 0x000000, 0.6).setOrigin(0, 0).setInteractive();
    shade.on('pointerdown', () => {
      if (this.game?.phase !== 'over') this.press('shoot'); // the panel at the end has its own buttons
    });
    this.root = s.add.container(0, 0, [shade]).setDepth(300);

    // a sunny morning: sky, hills, a row of trees, the lawn and a white fence
    const back = s.add.graphics();
    back.fillGradientStyle(SKY_TOP, SKY_TOP, SKY_LOW, SKY_LOW, 1).fillRect(left, top, fw, table - top);
    back.fillStyle(0xffffff, 0.9);
    for (const [x, y] of [[90, 78], [470, 66]] as const) back.fillEllipse(left + x, y, 70, 18).fillEllipse(left + x + 16, y - 9, 40, 20);
    back.fillStyle(HILL, 1);
    for (let x = left + 80; x < right; x += 146) back.fillEllipse(x, table - 60, 160, 60);
    back.fillStyle(TREES, 1);
    for (let x = left + 20; x < right - 10; x += 40) back.fillCircle(x, table - 66 - ((x * 7) % 9), 16);
    back.fillStyle(LAWN, 1).fillRect(left, table - 60, fw, 60);
    back.fillStyle(FENCE, 1).lineStyle(1, FENCE_EDGE, 1);
    for (const y of [table - 68, table - 52]) back.fillRect(left, y, fw, 5).strokeRect(left, y, fw, 5);
    for (let x = left + 6; x < right - 8; x += 22) back.fillRect(x, table - 78, 8, 36).strokeRect(x, table - 78, 8, 36);
    this.add(back);

    // Mom behind the table at the griddle, the twins at the other end, Lilly hoping for a snack
    const feet = table + 16;
    const person = (x: number, sprite: string, frame: number): Phaser.GameObjects.Sprite => {
      const p = s.add.sprite(x, feet, sprite, frame).setOrigin(0.5, 1).setScale(PEOPLE_SCALE);
      this.add(p);
      return p;
    };
    person(left + 44, family.parent2.sprite, FACING_RIGHT);
    this.twins = family.twins.map((t, i) => person(right - 82 + i * 50, t.sprite, i ? FACING_DOWN : FACING_LEFT));

    // the table with a checkered cloth, the griddle at Mom's end, and the plate
    const t = s.add.graphics();
    t.fillStyle(CLOTH, 1).fillRect(left, table, fw, bottom - table);
    t.fillStyle(CLOTH_CHECK, 0.55);
    for (let x = 0; x < fw; x += 24) t.fillRect(left + x, table, 12, bottom - table);
    for (let y = table; y < bottom; y += 24) t.fillRect(left, y, fw, Math.min(12, bottom - y));
    t.fillStyle(TABLE_EDGE, 1).fillRect(left, table - 3, fw, 4);
    t.fillStyle(GRIDDLE, 1).fillRoundedRect(left + 8, table + 4, 104, 20, 6);
    t.fillStyle(GRIDDLE_TOP, 1).fillEllipse(left + 60, table + 6, 100, 14);
    t.fillStyle(0xf3cf86, 1).fillEllipse(left + 40, table + 6, 32, 6).fillEllipse(left + 80, table + 7, 32, 6);
    t.fillStyle(PLATE_EDGE, 1).fillEllipse(cx, this.plateY, HALF * 2 + 44, 18);
    t.fillStyle(PLATE, 1).fillEllipse(cx, this.plateY - 2, HALF * 2 + 40, 15);
    this.add(t);
    if (dog) this.add(s.add.sprite(left + 142, bottom + 16, 'lilly', DOG_SIT).setOrigin(0.5, 1));

    // the goal: a dashed line across at the height to reach, with a little flag
    this.flag = s.add.container(cx, 0);
    const line = s.add.graphics().lineStyle(2, 0xffffff, 0.9);
    for (let x = -78; x < 78; x += 12) line.lineBetween(x, 0, x + 6, 0);
    this.flag.add([line, s.add.rectangle(98, 0, 32, 20, CLOTH_CHECK).setStrokeStyle(2, 0xffffff)]);
    this.flag.add(s.add.text(98, 0, '', { fontFamily: FONT, fontSize: '14px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5).setName('number'));
    this.add(this.flag);

    this.food = s.add.container(0, 0);
    this.add(this.food);

    // curtains beyond the frame, and the frame
    if (left > 0) this.add(s.add.rectangle(0, 0, left, height, PANEL).setOrigin(0, 0));
    if (right < width) this.add(s.add.rectangle(right, 0, width - right, height, PANEL).setOrigin(0, 0));
    if (dog) this.add(s.add.rectangle(left, bottom, fw, height - bottom, PANEL).setOrigin(0, 0));
    this.add(s.add.rectangle(cx, height / 2, fw, height - 12).setStrokeStyle(6, CREAM));

    this.count = s.add.text(left + 14, 14, '', {
      fontFamily: FONT, fontSize: '15px', color: '#ffffff', fontStyle: 'bold', backgroundColor: OUTLINE, padding: { x: 8, y: 5 },
    });
    this.add(this.count);
    // one little pancake for each miss there is batter for
    this.spares = s.add.container(left + 34, 58);
    this.add(this.spares);

    this.status = s.add.text(cx, height - 22, '', {
      fontFamily: FONT, fontSize: '13px', color: '#ffffff', fontStyle: 'bold', align: 'center', backgroundColor: OUTLINE, padding: { x: 8, y: 4 },
    }).setOrigin(0.5);
    this.add(this.status);
    this.word = s.add.text(cx, 36, '', { fontFamily: FONT, fontSize: '22px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000000', 5).setAlpha(0);
    this.add(this.word);
    this.dropButton = this.button(right - 64, height - 36, 104, 'Drop!', () => this.press('shoot'), true);
    this.add(this.dropButton);
    this.add(this.button(right - 52, 34, 80, 'Done', () => this.press('quit')));
  }

  private add(o: Phaser.GameObjects.GameObject): void {
    this.root?.add(o);
  }

  private button(x: number, y: number, w: number, label: string, run: () => void, primary = false): Phaser.GameObjects.Container {
    const bg = this.scene.add.rectangle(0, 0, w, BTN_H, primary ? BTN : BTN_IDLE).setStrokeStyle(3, primary ? GOLD : 0xffffff);
    const t = this.scene.add.text(0, 0, label, { fontFamily: FONT, fontSize: '16px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
    const box = this.scene.add.container(x, y, [bg, t]).setSize(w, BTN_H).setInteractive({ useHandCursor: true });
    box.on('pointerdown', run);
    return box;
  }
}

function newSeed(): number {
  return Math.floor(Math.random() * 1_000_000);
}
