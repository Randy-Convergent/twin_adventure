import * as Phaser from 'phaser';
import { FONT } from '../config';
import { BELL, FISH, PAW, TOY_PICTURES, drawPlush, drawRope, makeCatTreeTextures } from '../objects/cat-tree-pictures';
import { PERSON } from '../objects/character';
import { teamOf, type RoundScore } from '../services/bests';
import {
  CatTreeGame, H, ROWS, TOP_ROW, TOYS, TUMBLE_MS, W, WINDUP_MS, steerOf, treeKey, treeMessage,
  type Climber, type Room, type Spot, type Toy, type TreeEvent,
} from '../services/cat-tree';
import { difficultyOf } from '../services/difficulty';
import { bus } from '../services/event-bus';
import { family } from '../services/family';
import { RoundKeeper, showBest } from './best-score';
import { ChoiceButtons } from './choice-buttons';
import { viewSize } from './view';

/** The strip above the tree: what to do, the bells, the bumps left and Done. */
const TOP = 47;
/** The colors of each room: the wall and its stripes, the window's sky, and the floor. */
const COLORS: Record<Room, { wall: number; stripe: number; sky: number; frame: number; floor: number; board: number }> = {
  sunny: { wall: 0xf3dcb0, stripe: 0xecd09c, sky: 0x9bdcff, frame: 0xffffff, floor: 0xb5814f, board: 0x96683c },
  rainy: { wall: 0xa9c0c9, stripe: 0x9cb4be, sky: 0x74889e, frame: 0xe8eef2, floor: 0x7d6a5c, board: 0x67564a },
  bedtime: { wall: 0x3b3a6b, stripe: 0x353460, sky: 0x141a3c, frame: 0x6f6da8, floor: 0x4a3a5e, board: 0x3c2e4e },
  clouds: { wall: 0xb9a5ea, stripe: 0xc6b4f0, sky: 0xffd9ec, frame: 0xffffff, floor: 0xf4f0ff, board: 0xd9d0f2 },
};
const SHELF_H = 9;
const POST_W = 13;
const BTN_IDLE = 0x2a2d4a;
const GOLD = 0xffd166;
const PANEL = 0x1d1b2e;
const CREAM = 0xf4e9c8;
/** Each player's own color: the arrow over her twin, and her buttons. */
const PLAYER_COLORS = [0xd9468f, 0x1f9e8f];
/** Buttons are 44 points tall, the touch size Apple recommends. */
const BTN_H = 44;
/** From one paw to the next in the top bar (points). */
const PAW_GAP = 13;
const PAW_GAP_MANY = 11;
/** Half size is one picture pixel per screen pixel, so the characters stay sharp. */
const PEOPLE_SCALE = 0.5;
/** From a climber's feet up to the middle of her picture. */
const MIDDLE = 23;
/** The thumb pad and the Jump button (points). */
const STICK_R = 50;
const JUMP_R = 42;
/** A thumb this far (points) from the middle of the pad steers. */
const THUMB = 11;
/** How far from Stormy a twin stands to pet her. */
const PET_AT = 34;

interface Look {
  sprite: Phaser.GameObjects.Sprite;
  arrow: Phaser.GameObjects.Triangle;
  stars: Phaser.GameObjects.Text;
}

/** A thumb pad on the screen, and whose it is. */
interface Stick {
  player: number;
  x: number;
  y: number;
  knob: Phaser.GameObjects.Arc;
}
/** A finger on the screen: whose it is, and the pad it steers with (without one it only jumped). */
interface Finger {
  player: number;
  stick?: Stick;
  x: number;
  y: number;
}
interface Way { x: number; y: number }

/**
 * Stormy's cat tree on screen: the tree seen from the side, with Stormy at the top. The rules are in
 * services/cat-tree.ts.
 *
 * Phaser ideas used here (the same build as the other minigames):
 *  - Everything sits in one Container at a high depth in the HUD scene, built when the game opens
 *    and destroyed when it closes. The room and the tree are one Graphics each, drawn once a tree.
 *  - There is no physics engine at work. Every frame each picture is moved to where the rules say.
 *  - The last ropes hang rolled up until the bells are found: a Graphics squashed flat with scaleY 0,
 *    which a tween then stretches to 1, so the rope seems to unroll.
 *  - Two thumbs at once: every finger is its own Pointer with an id. A finger that lands on a pad
 *    steers until it is lifted; any other finger is a jump. Letting go is watched on the whole scene,
 *    because a finger may be lifted over a button.
 */
export class CatTree {
  private root?: Phaser.GameObjects.Container;
  private game?: CatTreeGame;
  private players: 1 | 2 = 1;
  /** Which twins are playing (0 or 1). */
  private twins: number[] = [];
  private x0 = 0;
  private y0 = 0;
  private clock = 0;
  private roomArt!: Phaser.GameObjects.Graphics;
  private treeArt!: Phaser.GameObjects.Graphics;
  private ropes: Phaser.GameObjects.Graphics[] = [];
  private things!: Phaser.GameObjects.Container;
  private bells: { spot: Spot; pic: Phaser.GameObjects.Image }[] = [];
  private treats: { spot: Spot; pic: Phaser.GameObjects.Image }[] = [];
  private toys = new Map<number, Phaser.GameObjects.Image>();
  private people!: Phaser.GameObjects.Container;
  private looks: Look[] = [];
  private stormy!: Phaser.GameObjects.Sprite;
  private held!: Phaser.GameObjects.Image;
  private snack!: Phaser.GameObjects.Image;
  private help!: Phaser.GameObjects.Text;
  private bellCount!: Phaser.GameObjects.Text;
  private bell!: Phaser.GameObjects.Image;
  private paws: Phaser.GameObjects.Image[] = [];
  private big!: Phaser.GameObjects.Text;
  private endPanel?: Phaser.GameObjects.Container;
  /** The end panel's buttons, while it is up: the HUD scene sends keys and controllers to them. */
  choices?: ChoiceButtons;
  private readonly best = new RoundKeeper('cattree');
  /** The direction keys held down now, the newest last. */
  private keys = new Map<string, { player: number; do: 'left' | 'right' | 'up' | 'down' }>();
  /** The way each controller's stick is pushed, and whose it is. */
  private pads: (Way & { player: number })[] = [];
  private sticks: Stick[] = [];
  private fingers = new Map<number, Finger>();
  private wait?: Phaser.Time.TimerEvent;

  constructor(
    private readonly scene: Phaser.Scene,
    /** Called once the game closes, so the scene can hand the controls back. */
    private readonly onClose: () => void,
    /** 'Level' on the end panel: pick how hard it is, then play again. */
    private readonly pickLevel: () => void,
  ) {
    scene.input.keyboard?.on('keyup', (e: KeyboardEvent) => this.keys.delete(e.code));
    scene.input.on(Phaser.Input.Events.POINTER_MOVE, (p: Phaser.Input.Pointer) => this.moved(p));
    scene.input.on(Phaser.Input.Events.POINTER_UP, (p: Phaser.Input.Pointer) => this.fingers.delete(p.id));
    const letGo = () => this.keys.clear(); // a key let go in another window sends no keyup here
    scene.game.events.on(Phaser.Core.Events.BLUR, letGo);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.game.events.off(Phaser.Core.Events.BLUR, letGo));
  }

  get isOpen(): boolean {
    return !!this.root;
  }

  /** Open with these twins (0 or 1) playing. With two, player 1 is always the first twin. */
  open(twins: number[]): void {
    if (this.root) return;
    this.players = twins.length === 2 ? 2 : 1;
    this.twins = this.players === 2 ? [0, 1] : twins;
    this.game = new CatTreeGame(this.players, Math.floor(Math.random() * 1_000_000), 1, difficultyOf('cattree'));
    this.clock = 0;
    this.draw();
    this.build();
  }

  /** The trees climbed one after another, for the best score: the players' together. */
  private scores(): RoundScore[] {
    return [{ who: teamOf(this.twins), score: this.game!.streak }];
  }

  close(): void {
    if (!this.root) return;
    this.best.reset(this.game!.streak ? this.scores() : undefined);
    this.wait?.remove();
    this.wait = undefined;
    // stop every tween on the game's pictures first: a tween that finishes after its picture is
    // gone would touch a destroyed object
    this.scene.tweens.killTweensOf([...this.root.getAll(), ...this.things.getAll(), ...this.people.getAll()]);
    this.root.destroy();
    this.root = undefined;
    this.endPanel = undefined;
    this.choices = undefined;
    this.bells = [];
    this.treats = [];
    this.ropes = [];
    this.looks = [];
    this.paws = [];
    this.toys.clear();
    this.sticks = [];
    this.pads = [];
    this.fingers.clear();
    this.keys.clear();
    this.game = undefined;
    this.onClose();
  }

  /** Keyboard control while open. Returns true when the key was used. */
  key(e: KeyboardEvent): boolean {
    if (!this.root) return false;
    const k = treeKey(e, this.players);
    if (!k) return false;
    if (k === 'quit') this.close();
    else if (e.repeat) return true;
    else if (k.do === 'jump') this.game!.jump(k.player);
    else {
      this.keys.delete(e.code);
      this.keys.set(e.code, { player: k.player, do: k.do });
    }
    return true;
  }

  /** The end panel's buttons, or a controller's B: leave, or go on once a tree is over. */
  press(i: 'shoot' | 'quit'): void {
    if (!this.root) return;
    if (i === 'quit') this.close();
    else if (this.endPanel) this.next();
  }

  /** Every frame, for each controller (`n`) with the player it belongs to: the stick runs and climbs, A jumps. */
  pad(n: number, player: number, x: number, y: number, a: boolean): void {
    if (!this.root) return;
    this.pads[n] = { player, ...steerOf(x, y, 0.4) };
    if (a) this.game!.jump(player);
  }

  /** Every frame from the HUD scene. */
  tick(deltaMs: number): void {
    const g = this.game;
    if (!this.root || !g) return;
    this.clock += deltaMs;
    // a finger the browser took away (a swipe from the edge of the iPad) is let go too
    for (const id of this.fingers.keys()) if (!this.scene.input.manager.pointers.find((p) => p.id === id)?.isDown) this.fingers.delete(id);
    for (let i = 0; i < this.players; i++) {
      const { x, y } = this.steering(i);
      g.steer(i, x, y);
    }
    for (const e of g.step(deltaMs)) this.happened(e);
    if (this.root) this.place(deltaMs);
  }

  /** Which way a player steers now: her keys, or else her controller, or else her thumb. */
  private steering(player: number): Way {
    const way = { x: 0, y: 0 };
    for (const k of this.keys.values()) {
      if (k.player !== player) continue;
      if (k.do === 'left' || k.do === 'right') way.x = k.do === 'left' ? -1 : 1;
      else way.y = k.do === 'up' ? -1 : 1;
    }
    if (way.x || way.y) return way;
    const pad = this.pads.find((p) => p?.player === player && (p.x || p.y));
    if (pad) return pad;
    for (const f of this.fingers.values()) if (f.player === player && f.stick) return steerOf(f.x - f.stick.x, f.y - f.stick.y, THUMB);
    return way;
  }

  // ------------------------------------------------------------------ fingers
  private down(p: Phaser.Input.Pointer): void {
    if (this.endPanel) return;
    const x = p.worldX;
    const y = p.worldY;
    const player = this.players === 2 && x > this.x0 + W / 2 ? 1 : 0;
    const stick = this.sticks.find((s) => s.player === player && Math.hypot(x - s.x, y - s.y) < STICK_R + 14);
    this.fingers.set(p.id, { player, stick, x, y });
    if (!stick) this.game?.jump(player);
  }

  private moved(p: Phaser.Input.Pointer): void {
    const f = this.fingers.get(p.id);
    if (f) Object.assign(f, { x: p.worldX, y: p.worldY });
  }

  // ------------------------------------------------------------------ play
  /** A new tree: the room, the shelves, the ropes, the bells and the treats. */
  private build(): void {
    const g = this.game!;
    const s = this.scene;
    this.drawRoom();
    this.drawTree();
    this.drawCounts();
    s.tweens.killTweensOf(this.things.getAll());
    this.things.removeAll(true);
    this.toys.clear();
    this.ropes = g.tree.posts.filter((p) => p.row === TOP_ROW - 1).map((p) => {
      const rope = s.add.graphics({ x: this.x0 + p.x, y: this.y0 + ROWS[TOP_ROW] + SHELF_H });
      drawRope(rope, 0, 0, ROWS[TOP_ROW - 1]! - ROWS[TOP_ROW] - SHELF_H, POST_W);
      this.things.add(rope.setScale(1, 0));
      return rope;
    });
    const put = (spot: Spot, key: string) => {
      const pic = s.add.image(this.x0 + spot.x, this.y0 + ROWS[spot.row]! - 13, key).setScale(0.62);
      this.things.add(pic);
      return { spot, pic };
    };
    this.bells = g.bells.map((b) => put(b, BELL));
    this.treats = g.treats.map((t) => put(t, FISH));
    this.held.setVisible(false);
    this.say(`Tree ${g.level}`, 500);
    const touch = s.sys.game.device.input.touch;
    const how = touch ? 'Slide your thumb to run and climb. Tap Jump to hop!'
      : this.players === 2 ? `${this.name(0)}: W A S D and Space.  ${this.name(1)}: arrows and Enter.` : 'Run and climb with the arrow keys. Jump with Space.';
    this.help.setText(`Find the bells, then climb up to ${family.cat}!\n${how}`);
    this.place(0);
    this.refresh();
  }

  private name(player: number): string {
    return family.twins[this.twins[player]!]!.name;
  }

  /** Something happened: words, a sound, and a little animation. */
  private happened(e: TreeEvent): void {
    const s = this.scene;
    bus.emit('cat-tree', e);
    switch (e.kind) {
      case 'count':
        if (e.n < 3) this.say(String(e.n), 400);
        break;
      case 'go':
        this.say('Climb!', 600);
        break;
      case 'throw':
        s.tweens.add({ targets: this.stormy, scaleY: { from: 0.88, to: 1 }, duration: 220, ease: 'Back.Out' });
        break;
      case 'bump': {
        this.say(e.toy === 'yarn' ? 'Boing!' : e.toy === 'ball' ? 'Bonk!' : 'Squeak!', 500, '#ffd9e8');
        const pic = s.add.image(this.x0 + e.x, this.y0 + e.y, TOY_PICTURES[e.toy]).setScale(0.5);
        this.things.add(pic);
        s.tweens.add({ targets: pic, y: pic.y - 34, angle: 400, alpha: 0, duration: 500, ease: 'Quad.Out', onComplete: () => pic.destroy() });
        break;
      }
      case 'bell': {
        this.takeOff(this.bells.find((b) => b.spot === e.spot)!.pic);
        if (!e.left) {
          this.say('The rope is down! Go up!', 1100, '#ffd166');
          s.tweens.add({ targets: this.ropes, scaleY: 1, duration: 600, ease: 'Bounce.Out' });
        }
        break;
      }
      case 'treat':
        this.takeOff(this.treats.find((t) => t.spot === e.spot)!.pic);
        this.say(`Yum! ${family.cat} stops to eat.`, 1000, '#ffe0b0');
        break;
      case 'top':
        this.hearts();
        if (this.players === 2 && this.game!.phase === 'playing') this.say(`${this.name(e.player)} made it! Come on, ${this.name(1 - e.player)}!`, 1200, '#ffb3cc');
        break;
      case 'over':
        this.finish();
        break;
      case 'jump':
        break;
    }
    this.refresh();
  }

  /** A bell or a treat that was picked up floats away. */
  private takeOff(pic: Phaser.GameObjects.Image): void {
    this.scene.tweens.add({ targets: pic, y: pic.y - 16, scale: 1, alpha: 0, duration: 300, onComplete: () => pic.setVisible(false) });
  }

  private hearts(): void {
    for (let i = 0; i < 5; i++) {
      const h = this.scene.add.text(this.stormy.x + (i - 2) * 15, this.stormy.y - 34, '♥', { fontFamily: FONT, fontSize: '18px', color: '#ff6f9f' }).setOrigin(0.5).setStroke('#ffffff', 3);
      this.things.add(h);
      this.scene.tweens.add({ targets: h, y: h.y - 26 - (i % 3) * 8, alpha: 0, delay: 100 + i * 80, duration: 1000, onComplete: () => h.destroy() });
    }
  }

  /** The bells found so far, and a paw for each bump this level allows, clear of the Done button. */
  private drawCounts(): void {
    const s = this.scene;
    const n = this.game!.maxBumps;
    const gap = n > 9 ? PAW_GAP_MANY : PAW_GAP; // a long row must not reach the words on the left
    const x = Math.min(this.x0 + W - 68, viewSize(s).width - 92 - (n - 1) * gap);
    this.bell.setX(x - 56);
    this.bellCount.setX(x - 42);
    this.paws.forEach((p) => p.destroy());
    this.paws = Array.from({ length: n }, (_, i) => s.add.image(x + i * gap, this.bell.y, PAW).setScale(0.52));
    this.root!.add(this.paws);
  }

  private refresh(): void {
    const g = this.game!;
    this.bellCount.setText(`${g.tree.bells.length - g.bells.length}/${g.tree.bells.length}`);
    this.paws.forEach((p, i) => p.setTint(i < g.bumpsLeft ? 0xffd166 : 0x4a4d6b));
  }

  /** Put everyone and everything where the rules say they are. */
  private place(deltaMs: number): void {
    const g = this.game!;
    g.climbers.forEach((c, i) => this.placeClimber(c, this.looks[i]!, deltaMs));

    const here = new Set(g.toys.map((t) => t.id));
    for (const [id, pic] of this.toys) {
      if (here.has(id)) continue;
      pic.destroy();
      this.toys.delete(id);
    }
    for (const t of g.toys) this.placeToy(t);

    // Stormy wiggles, with the toy rolling to the edge of her perch, before each throw
    const sx = this.x0 + g.tree.stormy;
    const sy = this.y0 + ROWS[TOP_ROW] + 6;
    const lost = g.phase === 'over' && !g.won;
    this.stormy.setPosition(sx, sy - (lost ? Math.abs(Math.sin(this.clock / 130)) * 9 : 0)).setAngle(g.windup ? Math.sin(this.clock / 35) * 4 : lost ? Math.sin(this.clock / 130) * 8 : 0);
    this.held.setVisible(g.windup);
    if (g.windup) {
      const { size } = TOYS[g.holding];
      const x = Phaser.Math.Linear(g.tree.stormy + g.side * 16, g.edge(g.side), 1 - g.next / WINDUP_MS);
      this.held.setTexture(TOY_PICTURES[g.holding]).setPosition(this.x0 + x, this.y0 + ROWS[TOP_ROW] - size).setFlipX(g.holding === 'mouse' && g.side < 0)
        .setAngle(g.holding === 'mouse' ? 0 : (x / size) * 57);
    }
    this.snack.setVisible(g.eating > 0 && g.phase === 'playing').setPosition(sx + 22, sy - 11 + Math.sin(this.clock / 90) * 1.5);

    for (const { spot, pic } of [...this.bells, ...this.treats]) pic.setAngle(Math.sin(this.clock / 260 + spot.x) * 9);
    for (const st of this.sticks) {
      const { x, y } = this.steering(st.player);
      const far = x && y ? 17 : 24;
      st.knob.setPosition(st.x + x * far, st.y + y * far);
    }
  }

  private placeClimber(c: Climber, look: Look, deltaMs: number): void {
    const g = this.game!;
    const { sprite, arrow, stars } = look;
    let x = this.x0 + c.x;
    let y = this.y0 + c.y - MIDDLE;
    let frame = PERSON.idle.down;
    if (c.mood === 'top') {
      // over to Stormy's side, to pet her
      const side = this.players === 1 ? (c.x < g.tree.stormy ? -1 : 1) : c.player ? 1 : -1;
      const goal = this.x0 + g.tree.stormy + side * PET_AT;
      const step = 0.09 * deltaMs;
      x = Math.abs(goal - sprite.x) <= step ? goal : sprite.x + Math.sign(goal - sprite.x) * step;
      const there = x === goal;
      frame = there ? PERSON.idle[side < 0 ? 'right' : 'left'] : this.walk(goal > x ? 'right' : 'left');
      if (there && g.phase === 'over') y -= Math.abs(Math.sin(this.clock / 150 + c.player)) * 5;
    } else if (c.mood === 'climb') frame = c.moving ? this.walk('up') : PERSON.idle.up;
    else if (c.mood === 'air') frame = PERSON.walk[c.facing][0]!;
    else if (c.mood === 'stand') frame = c.moving ? this.walk(c.facing) : c.wantX ? PERSON.idle[c.facing] : PERSON.idle.down;
    const tumbling = c.mood === 'tumble' && c.tumble > 0;
    // head over heels, then a moment sitting with stars
    const turn = tumbling ? Math.min(1, (1 - c.tumble / TUMBLE_MS) * 1.7) : 0;
    sprite.setPosition(x, y).setFrame(frame).setAngle(turn < 1 ? turn * 360 * (c.facing === 'left' ? -1 : 1) : 0)
      .setAlpha(c.safe > 0 && Math.floor(this.clock / 110) % 2 ? 0.55 : 1);
    stars.setVisible(tumbling && turn >= 1).setPosition(x + Math.sin(this.clock / 90) * 4, y - 26);
    arrow.setVisible(c.mood !== 'top' && !tumbling).setPosition(x, y - 27 + Math.sin(this.clock / 180) * 2);
  }

  private walk(way: 'left' | 'right' | 'up'): number {
    const frames = PERSON.walk[way];
    return frames[Math.floor(this.clock / 110) % frames.length]!;
  }

  private placeToy(t: Toy): void {
    let pic = this.toys.get(t.id);
    if (!pic) {
      pic = this.scene.add.image(0, 0, TOY_PICTURES[t.kind]).setScale(0.5);
      this.toys.set(t.id, pic);
      this.things.add(pic);
    }
    pic.setPosition(this.x0 + t.x, this.y0 + t.y);
    if (t.kind === 'mouse') pic.setFlipX(t.dir < 0);
    else pic.setAngle((t.x / TOYS[t.kind].size) * 57);
  }

  /** The tree is over: a moment to cheer, then the end panel. */
  private finish(): void {
    const g = this.game!;
    this.wait = this.scene.time.delayedCall(g.won ? 1700 : 1300, () => {
      this.wait = undefined;
      if (this.root && this.game === g) this.showEnd();
    });
  }

  private next(): void {
    this.best.reset();
    this.endPanel?.destroy();
    this.endPanel = undefined;
    this.choices = undefined;
    this.wait?.remove();
    this.wait = undefined;
    this.fingers.clear();
    this.game!.again(difficultyOf('cattree'));
    this.build();
  }

  private showEnd(): void {
    const g = this.game!;
    const s = this.scene;
    bus.emit('cat-tree-over');
    const panel = s.add.container(this.x0 + W / 2, this.y0 + H / 2 + 14);
    panel.add(s.add.rectangle(0, 0, 400, 150, PANEL, 0.95).setStrokeStyle(3, CREAM));
    panel.add(s.add.text(0, -44, treeMessage(g, family.cat), {
      fontFamily: FONT, fontSize: '17px', color: '#ffd166', fontStyle: 'bold', align: 'center', wordWrap: { width: 350 },
    }).setOrigin(0.5).setStroke('#000000', 3));
    panel.add(s.add.text(0, -10, [`Tree ${g.level}`, `Bumps: ${g.bumps}`, `In a row: ${g.streak}`].join('   ·   '), { fontFamily: FONT, fontSize: '14px', color: '#ffffff' }).setOrigin(0.5));
    this.choices = new ChoiceButtons(s, panel, 38, 116, [
      { label: g.won ? 'Next tree' : 'Try again', run: () => this.press('shoot') },
      { label: 'Level', run: this.pickLevel },
      { label: 'Done', run: () => this.press('quit') },
    ]);
    showBest(s, panel, { game: 'cattree', bests: this.best.keep(this.scores()), height: 150, won: g.won });
    this.endPanel = panel;
    this.root!.add(panel);
  }

  private say(text: string, hold: number, color = '#ffffff'): void {
    this.scene.tweens.killTweensOf(this.big);
    this.big.setText(text).setColor(color).setAlpha(1).setScale(0.6);
    this.scene.tweens.add({ targets: this.big, scale: 1, duration: 200, ease: 'Back.Out' });
    this.scene.tweens.add({ targets: this.big, alpha: 0, delay: hold, duration: 250 });
  }

  // ------------------------------------------------------------------ drawing
  private draw(): void {
    const s = this.scene;
    makeCatTreeTextures(s);
    const { width, height } = viewSize(s);
    this.x0 = Math.round((width - W) / 2);
    this.y0 = Math.round((height - TOP - H) / 2) + TOP;
    const mid = this.y0 - TOP / 2;

    const shade = s.add.rectangle(0, 0, width, height, PANEL, 1).setOrigin(0, 0).setInteractive();
    shade.on('pointerdown', (p: Phaser.Input.Pointer) => this.down(p));
    this.roomArt = s.add.graphics();
    this.treeArt = s.add.graphics();
    this.things = s.add.container(0, 0);
    this.stormy = s.add.sprite(0, 0, 'stormy', 0).setOrigin(0.5, 1).play('stormy-sit');
    this.held = s.add.image(0, 0, TOY_PICTURES.yarn).setScale(0.5).setVisible(false);
    this.snack = s.add.image(0, 0, FISH).setScale(0.55).setVisible(false);
    this.people = s.add.container(0, 0);
    this.looks = this.twins.map((twin) => {
      const sprite = s.add.sprite(0, 0, family.twins[twin]!.sprite, PERSON.idle.down).setScale(PEOPLE_SCALE);
      const arrow = s.add.triangle(0, 0, 0, 0, 12, 0, 6, 8, PLAYER_COLORS[twin]!).setStrokeStyle(1.5, 0xffffff);
      const stars = s.add.text(0, 0, '★ ★ ★', { fontFamily: FONT, fontSize: '11px', color: '#ffd166' }).setOrigin(0.5).setStroke('#1d1b2e', 3).setVisible(false);
      this.people.add([sprite, arrow, stars]);
      return { sprite, arrow, stars };
    });
    this.root = s.add.container(0, 0, [shade, this.roomArt, this.treeArt, this.stormy, this.things, this.held, this.snack, this.people]).setDepth(300);

    this.help = s.add.text(10, mid, '', { fontFamily: FONT, fontSize: '13px', color: '#ffffff', fontStyle: 'bold', lineSpacing: 2 }).setOrigin(0, 0.5);
    this.bell = s.add.image(0, mid, BELL).setScale(0.7);
    this.bellCount = s.add.text(0, mid, '', { fontFamily: FONT, fontSize: '16px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0, 0.5);
    this.big = s.add.text(this.x0 + W / 2, this.y0 + 118, '', { fontFamily: FONT, fontSize: '26px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000000', 6).setAlpha(0);
    const bg = s.add.rectangle(0, 0, 70, BTN_H, BTN_IDLE).setStrokeStyle(3, 0xffffff);
    const t = s.add.text(0, 0, 'Done', { fontFamily: FONT, fontSize: '16px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
    const done = s.add.container(width - 40, mid, [bg, t]).setSize(70, BTN_H).setInteractive({ useHandCursor: true });
    done.on('pointerdown', () => this.press('quit'));
    this.root.add([this.help, this.bell, this.bellCount, done]);
    if (s.sys.game.device.input.touch) this.drawButtons(width, height);
    this.root.add(this.big);
  }

  /** On a touch screen, beside the tree: a thumb pad and Jump. Alone, one on each side; with two players, a pair on each side. */
  private drawButtons(width: number, height: number): void {
    const left = this.x0 / 2;
    const right = width - left;
    const low = height - STICK_R - 14;
    if (this.players === 1) {
      this.addStick(0, left, low);
      this.addJump(0, right, low);
      return;
    }
    for (const [player, x] of [[0, left], [1, right]] as const) {
      this.addStick(player, x, low);
      this.addJump(player, x, low - STICK_R - JUMP_R - 18);
    }
  }

  private addStick(player: number, x: number, y: number): void {
    const s = this.scene;
    const color = PLAYER_COLORS[this.twins[player]!]!;
    const base = s.add.circle(x, y, STICK_R, BTN_IDLE).setStrokeStyle(3, color);
    const ways = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy], i) =>
      s.add.triangle(x + dx! * 37, y + dy! * 37, 0, 10, 14, 10, 7, 0, CREAM).setAngle(i * 90));
    const knob = s.add.circle(x, y, 17, color).setStrokeStyle(2, 0xffffff);
    this.sticks.push({ player, x, y, knob });
    this.root!.add([base, ...ways, knob]);
  }

  /** (A finger anywhere off the pads is a jump, so this is only a picture.) */
  private addJump(player: number, x: number, y: number): void {
    const s = this.scene;
    const c = s.add.circle(x, y, JUMP_R, PLAYER_COLORS[this.twins[player]!]!).setStrokeStyle(3, 0xffffff);
    const t = s.add.text(x, y, 'Jump', { fontFamily: FONT, fontSize: '18px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
    this.root!.add([c, t]);
  }

  /** The room behind the tree: striped wallpaper, a big window and the floor. */
  private drawRoom(): void {
    const g = this.roomArt.clear();
    const { x0, y0 } = this;
    const { room } = this.game!;
    const c = COLORS[room];
    const floor = y0 + ROWS[0];
    g.fillStyle(c.wall, 1).fillRect(x0, y0, W, H);
    g.fillStyle(c.stripe, 1);
    for (let x = 0; x < W; x += 28) g.fillRect(x0 + x, y0, 14, ROWS[0]);
    // the window
    const wx = x0 + W / 2 - 84;
    const wy = y0 + 66;
    const ww = 168;
    const wh = 150;
    g.fillStyle(c.frame, 1).fillRoundedRect(wx - 6, wy - 6, ww + 12, wh + 12, 5);
    g.fillStyle(c.sky, 1).fillRect(wx, wy, ww, wh);
    const puff = (x: number, y: number, r: number) => g.fillCircle(x, y, r).fillCircle(x + r, y + r * 0.3, r * 0.75).fillCircle(x - r, y + r * 0.3, r * 0.7);
    if (room === 'sunny') {
      g.fillStyle(0xffe27a, 1).fillCircle(wx + 134, wy + 30, 15);
      g.fillStyle(0xffffff, 0.9);
      puff(wx + 44, wy + 34, 11);
      g.fillStyle(0x7cc576, 1).fillEllipse(wx + 52, wy + wh - 21, 100, 38).fillRect(wx, wy + wh - 20, ww, 20);
      for (const [x, color] of [[20, 0xe8618c], [58, 0xffd166], [98, 0xe8618c], [142, 0xffffff]] as const) g.fillStyle(color, 1).fillCircle(wx + x, wy + wh - 11, 4);
    } else if (room === 'rainy') {
      g.fillStyle(0x91a3b5, 1);
      puff(wx + 40, wy + 24, 17);
      puff(wx + 118, wy + 32, 19);
      g.fillStyle(0x5d8a68, 1).fillRect(wx, wy + wh - 18, ww, 18);
      g.lineStyle(1.5, 0xcfe4f7, 0.8);
      for (let i = 0; i < 34; i++) {
        const x = wx + 6 + ((i * 47) % (ww - 14));
        const y = wy + 50 + ((i * 29) % (wh - 66));
        g.lineBetween(x + 2, y, x, y + 7);
      }
    } else if (room === 'bedtime') {
      g.fillStyle(0xfff3c4, 1).fillCircle(wx + 124, wy + 36, 18);
      g.fillStyle(c.sky, 1).fillCircle(wx + 116, wy + 31, 16);
      g.fillStyle(0xffffff, 1);
      for (let i = 0; i < 20; i++) g.fillRect(wx + 6 + ((i * 53) % (ww - 14)), wy + 6 + ((i * 37) % (wh - 16)), i % 3 ? 1.5 : 2.5, i % 3 ? 1.5 : 2.5);
      // a string of little lights along the wall
      g.lineStyle(1, 0x8f8dc9, 1).lineBetween(x0, y0 + 5, x0 + W, y0 + 5);
      for (let x = 14, i = 0; x < W; x += 26, i++) g.fillStyle([0xffd166, 0xff9fc6, 0x8be0d0][i % 3]!, 1).fillCircle(x0 + x, y0 + 8, 2.6);
    } else {
      // a dream: the tree grows up through the clouds
      const bands = [0xff9fb0, 0xffc98a, 0xfff0a0, 0xa8e6b0, 0x9cc8ff];
      bands.forEach((color, i) => g.lineStyle(7, color, 0.85).beginPath().arc(wx + ww / 2, wy + wh, 74 - i * 7, Math.PI, 0).strokePath());
      g.fillStyle(0xffffff, 0.95);
      puff(wx + 24, wy + wh - 16, 17);
      puff(wx + ww - 26, wy + wh - 16, 17);
      g.fillStyle(0xffffff, 0.55);
      for (const [x, y] of [[34, 60], [352, 96], [40, 196], [356, 236], [70, 30]] as const) puff(x0 + x, y0 + y, 13);
    }
    g.fillStyle(c.frame, 1).fillRect(wx + ww / 2 - 2, wy, 4, wh).fillRect(wx, wy + wh / 2 - 2, ww, 4);
    // the floor
    g.fillStyle(c.floor, 1).fillRect(x0, floor, W, H - ROWS[0]);
    g.fillStyle(c.board, 1).fillRect(x0, floor, W, 2);
    g.lineStyle(2, GOLD, 0.6).strokeRect(x0, y0, W, H);
  }

  /** The gray tree: thin poles that only hold it up, the rope posts to climb, and the plush shelves. */
  private drawTree(): void {
    const g = this.treeArt.clear();
    const { x0, y0 } = this;
    const { tree } = this.game!;
    g.fillStyle(0x5c6070, 0.55);
    for (const s of tree.shelves) {
      if (!s.row) continue;
      for (const x of [s.left + 12, s.right - 12]) {
        // down to whatever is under it
        const under = [...tree.shelves].filter((u) => u.row < s.row && u.left <= x && u.right >= x).sort((a, b) => b.row - a.row)[0]!;
        g.fillRect(x0 + x - 2, y0 + ROWS[s.row]! + SHELF_H - 2, 4, ROWS[under.row]! - ROWS[s.row]! - SHELF_H + 2);
      }
    }
    for (const p of tree.posts) {
      if (p.row === TOP_ROW - 1) {
        // still rolled up under the perch
        g.fillStyle(0x8a6536, 1).fillCircle(x0 + p.x, y0 + ROWS[TOP_ROW] + SHELF_H + 3, 7);
        g.fillStyle(0xe3c08a, 1).fillCircle(x0 + p.x, y0 + ROWS[TOP_ROW] + SHELF_H + 3, 5.5);
        g.lineStyle(1.5, 0xb98d52, 1).strokeCircle(x0 + p.x, y0 + ROWS[TOP_ROW] + SHELF_H + 3, 3);
      } else drawRope(g, x0 + p.x, y0 + ROWS[p.row + 1]!, y0 + ROWS[p.row]!, POST_W);
    }
    for (const s of tree.shelves) if (s.row) drawPlush(g, x0 + s.left, x0 + s.right, y0 + ROWS[s.row]!, SHELF_H);
    // Stormy's own cushion
    g.fillStyle(0xe8618c, 1).fillRoundedRect(x0 + tree.stormy - 24, y0 + ROWS[TOP_ROW] - 2, 48, 5, 2.5);
  }
}
