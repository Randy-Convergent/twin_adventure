import * as Phaser from 'phaser';
import tileNames from '../../tools/art/tile_names.json';
import { FONT } from '../config';
import { PERSON } from '../objects/character';
import type { RoundScore } from '../services/bests';
import { difficultyOf } from '../services/difficulty';
import { bus } from '../services/event-bus';
import { family } from '../services/family';
import {
  HOPS, HOP_MS, HOT_MS, LEVELS, LavaGame, ROWS, isSteady, lavaKey, result, roundMessage, stickDir, tireAt,
  type HopDir, type LavaEvent, type LavaSpot, type Runner,
} from '../services/lava';
import { RoundKeeper, showBest } from './best-score';
import { ChoiceButtons } from './choice-buttons';
import { viewSize } from './view';

const LAVA = 0xe8481c;
const LAVA_DARK = 0xc2330f;
const LAVA_LIGHT = 0xff8a2a;
const LAVA_GLOW = 0xffc64a;
const WOOD = 0x9a6a3c;
const WOOD_DARK = 0x6b4524;
const WOOD_TOP = 0xd8b27a;
const BARK = 0x7a5438;
const BARK_DARK = 0x4a3222;
const BARK_LIGHT = 0xa87a52;
const TIRE = 0x3a3d4a;
const TIRE_LIGHT = 0x6a6f80;
const OUTLINE = 0x1d1b2e;
const BTN = 0x3f7ac8;
const BTN_IDLE = 0x2a2d4a;
const GOLD = 0xffd166;
const PANEL = 0x1d1b2e;
const CREAM = 0xf4e9c8;
/** Buttons are 44 points tall, the touch size Apple recommends. */
const BTN_H = 44;
/** The lava's picture: one square that repeats in every direction. */
const LAVA_TILE = 'lava-tile';
const LAVA_SIZE = 256;
/** Tables stand this high over the lava (points, before the lane's scale): a twin's feet are on top. */
const TOP: Record<LavaSpot['kind'], number> = { table: 17, slide: 4, post: 10, bark: 5, tire: 5 };

/** What a lane needs to draw itself: where it is, how big things are, and its moving pictures. */
interface Lane {
  twin: number;
  top: number;
  height: number;
  /** How far apart the columns and rows are (points), and how much bigger than half size things are drawn. */
  gapX: number;
  gapY: number;
  k: number;
  lava: Phaser.GameObjects.TileSprite;
  world: Phaser.GameObjects.Container;
  spots: Map<LavaSpot, Phaser.GameObjects.Container>;
  rings: Phaser.GameObjects.Ellipse[];
  shadow: Phaser.GameObjects.Ellipse;
  sprite: Phaser.GameObjects.Sprite;
  dot: Phaser.GameObjects.Arc;
  word: Phaser.GameObjects.Text;
  help: Phaser.GameObjects.Text;
}

/**
 * The floor is lava on screen: one lane of lava per twin (two lanes, one above the other, when two
 * race), with tables, posts, bark chips and tires to hop on. The rules are in services/lava.ts.
 *
 * Phaser ideas used here (the same build as the bird chase, ui/bird-chase.ts):
 *  - Everything sits in one Container at a high depth in the HUD scene, built when the game opens
 *    and destroyed when it closes. A full-screen interactive rectangle at the back takes taps: the
 *    tap's height says whose lane it is in, so two twins can share one iPad.
 *  - The lava is a TileSprite: one small picture, drawn once in code, that repeats to fill any
 *    rectangle. Moving its tilePosition makes the lava flow without moving the rectangle.
 *  - Each lane's spots live in a Container whose x moves so the twin stays near the left edge.
 *  - Nothing here uses physics. Every frame the pictures are put where the rules say they are; a
 *    hop is a straight line between two spots plus a sine curve for the height.
 */
export class LavaHop {
  private root?: Phaser.GameObjects.Container;
  private game?: LavaGame;
  private lanes: Lane[] = [];
  private left = 0;
  private right = 0;
  private clock = 0;
  private timeText!: Phaser.GameObjects.Text;
  private timeBar!: Phaser.GameObjects.Rectangle;
  private round!: Phaser.GameObjects.Text;
  private big!: Phaser.GameObjects.Text;
  private endPanel?: Phaser.GameObjects.Container;
  /** The end panel's buttons, while it is up: the HUD scene sends keys and controllers to them. */
  choices?: ChoiceButtons;
  private readonly best = new RoundKeeper('lava');
  /** Which way each controller's stick was pushed last frame, so one push is one hop. */
  private sticks: (HopDir | undefined)[] = [];
  /** The clock when the end panel came up. */
  private endedAt = 0;
  private wait?: Phaser.Time.TimerEvent;
  private readonly barWidth = 170;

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

  /** Open with these twins (0 or 1). With two, the first twin always has the top lane, whoever pressed Action. */
  open(twins: number[]): void {
    if (this.root) return;
    this.game = new LavaGame([...twins].sort(), newSeed(), difficultyOf('lava'));
    this.draw();
    this.startRound();
  }

  /** Is the last turn over (even if its end panel isn't up yet)? */
  private get roundOver(): boolean {
    const g = this.game!;
    return g.phase === 'over';
  }

  private scores(): RoundScore[] {
    const g = this.game!;
    return g.runners.map((r) => ({ who: r.twin, score: r.finishedAt }));
  }

  close(): void {
    if (!this.root) return;
    this.best.reset(this.roundOver ? this.scores() : undefined);
    this.wait?.remove();
    this.wait = undefined;
    // stop every tween on the game's pictures first: a tween that finishes after its picture is
    // gone would touch a destroyed object
    this.stopTweens(this.root);
    this.root.destroy();
    this.root = undefined;
    this.endPanel = undefined;
    this.choices = undefined;
    this.lanes = [];
    this.game = undefined;
    this.onClose();
  }

  /** Keyboard control while open. Returns true when the key was used. */
  key(e: KeyboardEvent): boolean {
    const g = this.game;
    if (!this.root || !g) return false;
    const p = lavaKey(e, this.lanes.length === 2 ? 2 : 1);
    if (!p) return false;
    if (p === 'quit') this.close();
    else if (!e.repeat) this.hop(this.lanes[p.player]!.twin, p.dir); // holding a key down is one hop, not many
    return true;
  }

  /** A press on the end panel's buttons, or a controller's B: leave, or play again once a round is over. */
  press(i: 'shoot' | 'quit'): void {
    if (!this.root) return;
    if (i === 'quit') this.close();
    else if (this.endPanel && this.clock > this.endedAt + 500) this.playAgain(); // (a last hop isn't also "Next round")
  }

  /** Every frame, for each controller (`n`) with the player it belongs to: a push of the stick or d-pad, or A, is one hop. */
  pad(n: number, player: number, x: number, y: number, a: boolean): void {
    const lane = this.lanes[player];
    if (!this.root || !lane) return;
    const dir = stickDir(x, y);
    const pushed = dir !== undefined && this.sticks[n] === undefined;
    this.sticks[n] = dir;
    if (a) this.hop(lane.twin, 0);
    else if (pushed) this.hop(lane.twin, dir);
  }

  /** Every frame from the HUD scene. */
  tick(deltaMs: number): void {
    const g = this.game;
    if (!this.root || !g) return;
    this.clock += deltaMs;
    for (const e of g.step(deltaMs)) {
      this.happened(e);
      if (!this.root) return;
    }
    this.place();
  }

  // ------------------------------------------------------------------ play
  private hop(twin: number, dir: HopDir): void {
    this.game?.hop(twin, dir);
  }

  /** A tap: the lane it is in says who hops, to the nearest spot they can reach. */
  private tap(x: number, y: number): void {
    const g = this.game;
    if (!g || g.phase !== 'playing') return;
    const lane = this.lanes.find((l) => y >= l.top && y < l.top + l.height);
    if (!lane) return;
    const r = g.runner(lane.twin)!;
    const near = (s: LavaSpot) => Phaser.Math.Distance.Between(x, y, lane.world.x + (r.col + 1) * lane.gapX, this.rowY(lane, s.row));
    const to = g.options(lane.twin).sort((a, b) => near(a) - near(b))[0];
    if (r.hop) g.hop(lane.twin, 0); // almost there: keep it for the landing
    else if (to) g.hopTo(lane.twin, to);
  }

  private startRound(): void {
    const g = this.game!;
    this.sticks = [0, 0]; // a stick still pushed from walking here isn't a hop
    this.round.setText(`Round ${g.level}`);
    for (const lane of this.lanes) {
      this.buildCourse(lane);
      lane.help.setVisible(true);
      lane.word.setAlpha(0);
    }
    this.say(this.big, String(g.count), 700);
    this.place();
  }

  /** Something happened on the course: words, a sound, and a little animation. */
  private happened(e: LavaEvent): void {
    bus.emit('lava', e);
    if (e.kind === 'count') this.say(this.big, String(e.n), 700);
    else if (e.kind === 'go') {
      this.say(this.big, 'The floor is lava!', 900);
      for (const l of this.lanes) this.scene.tweens.add({ targets: l.help, alpha: 0, delay: 3500, duration: 400 });
    } else if (e.kind === 'over') this.finish();
    else if (e.kind === 'hot') {
      const lane = this.laneOf(e.twin);
      this.say(lane.word, 'Hot, hot, hot!', 900);
      this.steam(lane, this.game!.runner(e.twin)!);
    } else if (e.kind === 'finish') this.say(this.laneOf(e.twin).word, 'Made it!', 60_000, '#ffd166');
  }

  private laneOf(twin: number): Lane {
    return this.lanes.find((l) => l.twin === twin)!;
  }

  /** Where a row's spots stand (the lava line), from the top of the screen. */
  private rowY(lane: Lane, row: number): number {
    const below = lane.k > 1 ? 34 : 18;
    return lane.top + lane.height - below - (ROWS - 1 - row) * lane.gapY;
  }

  /** Put the twins, the spots and the scrolling lava where the rules say they are. */
  private place(): void {
    const g = this.game!;
    for (const lane of this.lanes) {
      const r = g.runner(lane.twin)!;
      const at = this.feet(lane, r);
      lane.world.x = this.left + (lane.k > 1 ? 120 : 130) - at.x;
      lane.lava.tilePositionX = (this.left - lane.world.x) * 2 + this.clock * 0.012;
      lane.lava.tilePositionY = Math.sin(this.clock / 1400) * 14;
      lane.sprite.setPosition(at.x, at.y - at.up).setAngle(r.hot ? Math.sin(this.clock / 45) * 8 : 0);
      lane.shadow.setPosition(at.x, at.y).setScale(Math.max(0.4, 1 - at.up / (90 * lane.k))).setVisible(!!(r.hop || r.hot));
      this.pose(lane, r);
      this.placeSpots(lane, r);
      lane.dot.x = lane.dot.getData('from') + (at.x / (HOPS * lane.gapX)) * lane.dot.getData('width');
    }
    const s = g.timeLeft / 1000;
    this.timeText.setText(String(Math.ceil(s))).setColor(s <= 10 ? '#ff9b6b' : '#ffffff');
    this.timeBar.setSize(Math.max(1, this.barWidth * (g.timeLeft / g.timeLimit)), 10).setFillStyle(s <= 10 ? LAVA_LIGHT : GOLD);
  }

  /** Where a twin's feet are: standing, partway through a hop, or bouncing back from the lava. `up` is the height of the hop. */
  private feet(lane: Lane, r: Runner): { x: number; y: number; up: number } {
    const spotAt = (col: number, s: LavaSpot) => ({ x: col * lane.gapX, y: this.rowY(lane, s.row) - TOP[s.kind] * lane.k });
    const here = spotAt(r.col, r.spot);
    if (r.hop) {
      const to = spotAt(r.col + 1, r.hop.to);
      const t = Math.min(1, r.hop.t / HOP_MS);
      return { x: here.x + (to.x - here.x) * t, y: here.y + (to.y - here.y) * t, up: Math.sin(Math.PI * t) * 24 * lane.k };
    }
    if (r.hot) {
      const from = spotAt(r.hot.fromCol, r.hot.from);
      const t = Math.min(1, r.hot.t / HOT_MS);
      return { x: from.x + (here.x - from.x) * t, y: from.y + (here.y - from.y) * t, up: Math.abs(Math.sin(Math.PI * t * 2)) * 30 * lane.k * (1 - t / 2) };
    }
    const cheer = r.finishedAt !== undefined ? Math.abs(Math.sin(this.clock / 170)) * 12 * lane.k : 0;
    return { ...here, up: cheer };
  }

  /** The twins are their own drawn walking sheets: a step in the air, standing to look ahead, and facing us at the slide. */
  private pose(lane: Lane, r: Runner): void {
    const step = PERSON.walk.right;
    if (r.hop) lane.sprite.setFrame(step[r.col % 2 ? 0 : 2]!);
    else if (r.hot) lane.sprite.setFrame(PERSON.walk.left[Math.floor(this.clock / 90) % 4]!);
    else lane.sprite.setFrame(r.finishedAt !== undefined ? PERSON.idle.down : PERSON.idle.right);
  }

  private placeSpots(lane: Lane, r: Runner): void {
    const g = this.game!;
    const on = r.hop || r.hot ? undefined : r.spot;
    for (const [s, pic] of lane.spots) {
      const x0 = pic.getData('x') as number;
      const y0 = this.rowY(lane, s.row);
      if (s.kind === 'tire') {
        const t = tireAt(s, g.now);
        const shake = t === 'wobble' ? Math.sin(this.clock / 32) * 2 * lane.k : 0;
        const bob = Math.sin(this.clock / 260 + s.phase) * 1.2 * lane.k;
        pic.setPosition(x0 + shake, y0 + bob);
        const tire = pic.getAt(1) as Phaser.GameObjects.Graphics;
        const under = t === 'down';
        tire.setAlpha(Phaser.Math.Linear(tire.alpha, under ? 0 : 1, 0.3)).setScale(Phaser.Math.Linear(tire.scale, under ? 0.6 : 1, 0.3));
      } else if (s.kind === 'bark') {
        const stood = s === on ? r.stoodMs : 0;
        const { bark } = LEVELS[this.game!.difficulty];
        const shake = stood > bark / 2 ? Math.sin(this.clock / 32) * 2 * lane.k : 0;
        const chips = pic.getAt(1) as Phaser.GameObjects.Graphics;
        pic.setPosition(x0 + shake, y0);
        chips.setScale(1 - 0.45 * Math.min(1, stood / bark)); // it shrinks as it sinks
        if (r.hot && r.hot.from === s) chips.setScale(Math.min(1, r.hot.t / HOT_MS));
      }
    }
    // soft rings around the spots the twin can hop to (faint while a tire is under)
    const options = r.hop || r.hot || g.phase === 'over' ? [] : g.options(lane.twin);
    lane.rings.forEach((ring, i) => {
      const s = options[i];
      ring.setVisible(!!s);
      if (!s) return;
      const under = s.kind === 'tire' && tireAt(s, g.now) === 'down';
      ring.setPosition((r.col + 1) * lane.gapX, this.rowY(lane, s.row)).setAlpha(under ? 0.2 : 0.6 + 0.35 * Math.sin(this.clock / 180));
    });
  }

  /** Little puffs of steam where it was hot. */
  private steam(lane: Lane, r: Runner): void {
    if (!r.hot) return;
    const x = r.hot.fromCol * lane.gapX;
    const y = this.rowY(lane, r.hot.from.row);
    for (let i = 0; i < 5; i++) {
      const puff = this.scene.add.circle(x + (i - 2) * 9 * lane.k, y, (5 + (i % 3) * 2) * lane.k, 0xffffff, 0.8);
      lane.world.add(puff);
      this.scene.tweens.add({ targets: puff, y: y - (34 + i * 7) * lane.k, alpha: 0, scale: 1.8, duration: 800, delay: i * 60, onComplete: () => puff.destroy() });
    }
  }

  /** The round is over: a moment to look, then the end panel. */
  private finish(): void {
    const g = this.game!;
    if (!g.madeIt) this.say(this.big, 'The lava cooled down!', 1300);
    this.wait = this.scene.time.delayedCall(1500, () => {
      this.wait = undefined;
      if (this.root && this.game === g) this.showEnd();
    });
  }

  private playAgain(): void {
    this.best.reset();
    this.stopTweens(this.endPanel!);
    this.endPanel!.destroy();
    this.endPanel = undefined;
    this.choices = undefined;
    this.game!.again(newSeed(), difficultyOf('lava'));
    this.startRound();
  }

  private showEnd(): void {
    const g = this.game!;
    const s = this.scene;
    bus.emit('lava-over');
    this.endedAt = this.clock;
    const { width, height } = viewSize(s);
    const names = family.twins.map((t) => t.name);
    const panel = s.add.container(width / 2, height / 2);
    panel.add(s.add.rectangle(0, 0, 400, 150, PANEL, 0.95).setStrokeStyle(3, CREAM));
    panel.add(s.add.text(0, -46, roundMessage(g, names), {
      fontFamily: FONT, fontSize: '17px', color: '#ffd166', fontStyle: 'bold', align: 'center', wordWrap: { width: 370 },
    }).setOrigin(0.5).setStroke('#000000', 3));
    panel.add(s.add.text(0, -8, g.runners.map((r) => `${names[r.twin]}: ${result(r)}`).join('   ·   '), {
      fontFamily: FONT, fontSize: '14px', color: '#ffffff', align: 'center',
    }).setOrigin(0.5));
    this.choices = new ChoiceButtons(s, panel, 42, 116, [
      { label: g.madeIt ? 'Next round' : 'Try again', run: () => this.press('shoot') },
      { label: 'Level', run: this.pickLevel },
      { label: 'Done', run: () => this.press('quit') },
    ]);
    showBest(s, panel, {
      game: 'lava', bests: this.best.keep(this.scores()), height: 150,
      won: g.madeIt,
    });
    this.endPanel = panel;
    this.root!.add(panel);
  }

  private say(t: Phaser.GameObjects.Text, words: string, hold: number, color = '#ffffff'): void {
    this.scene.tweens.killTweensOf(t);
    t.setText(words).setColor(color).setAlpha(1).setScale(0.6);
    this.scene.tweens.add({ targets: t, scale: 1, duration: 200, ease: 'Back.Out' });
    this.scene.tweens.add({ targets: t, alpha: 0, delay: hold, duration: 250 });
  }

  /** Stop the tweens on a Container and everything inside it. */
  private stopTweens(box: Phaser.GameObjects.Container): void {
    for (const o of box.getAll()) {
      this.scene.tweens.killTweensOf(o);
      if (o instanceof Phaser.GameObjects.Container) this.stopTweens(o);
    }
  }

  // ------------------------------------------------------------------ drawing
  private draw(): void {
    const s = this.scene;
    makeLavaTexture(s);
    const { width, height } = viewSize(s);
    const shade = s.add.rectangle(0, 0, width, height, PANEL, 1).setOrigin(0, 0).setInteractive();
    shade.on('pointerdown', (p: Phaser.Input.Pointer) => this.tap(p.worldX, p.worldY));
    this.root = s.add.container(0, 0, [shade]).setDepth(300);
    const fw = Math.min(width - 16, 600);
    this.left = (width - fw) / 2;
    this.right = this.left + fw;
    const top = 58;
    const bottom = height - 8;
    const twins = this.game!.twins;
    const gap = 6;
    const h = (bottom - top - gap * (twins.length - 1)) / twins.length;
    this.lanes = twins.map((twin, i) => this.drawLane(twin, top + i * (h + gap), h, twins.length === 1));

    // curtains over the lanes beyond the frame, and a frame around each lane
    this.root.add(s.add.rectangle(0, 0, this.left, height, PANEL).setOrigin(0, 0));
    this.root.add(s.add.rectangle(this.right, 0, width - this.right, height, PANEL).setOrigin(0, 0));
    for (const l of this.lanes) {
      this.root.add(s.add.rectangle(width / 2, l.top + h / 2, fw, h).setStrokeStyle(4, CREAM));
      this.root.add([l.word, l.help]);
    }

    // the top bar: the round, Ellie's stopwatch and Done
    this.round = s.add.text(this.left + 4, 30, '', { fontFamily: FONT, fontSize: '16px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0, 0.5);
    const cx = width / 2;
    const watch = s.add.graphics({ x: cx - 106, y: 31 });
    watch.fillStyle(GOLD, 1).fillRect(-3, -19, 6, 6).fillCircle(0, 0, 14);
    watch.fillStyle(0xffffff, 1).fillCircle(0, 0, 10);
    watch.lineStyle(2, OUTLINE, 1).lineBetween(0, 0, 0, -7).lineBetween(0, 0, 5, 2);
    this.timeText = s.add.text(cx - 82, 30, '', { fontFamily: FONT, fontSize: '20px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0, 0.5);
    const bar = s.add.rectangle(cx - 46, 30, this.barWidth, 10, BTN_IDLE).setOrigin(0, 0.5).setStrokeStyle(2, CREAM);
    this.timeBar = s.add.rectangle(cx - 46, 30, this.barWidth, 10, GOLD).setOrigin(0, 0.5);
    this.root.add([this.round, watch, this.timeText, bar, this.timeBar, this.button(this.right - 40, 30, 80, 'Done', () => this.press('quit'))]);

    this.big = s.add.text(cx, height / 2 + 20, '', { fontFamily: FONT, fontSize: '34px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000000', 7).setAlpha(0);
    this.root.add(this.big);
  }

  private drawLane(twin: number, top: number, height: number, alone: boolean): Lane {
    const s = this.scene;
    const k = alone ? 1.5 : 1;
    const w = this.right - this.left;
    // the picture is drawn at half size, so it stays sharp under the HUD's 2x zoom
    const lava = s.add.tileSprite(this.left, top, w, height, LAVA_TILE).setOrigin(0, 0).setTileScale(0.5);
    const world = s.add.container(0, 0);
    const t = family.twins[twin]!;
    const sprite = s.add.sprite(0, 0, t.sprite, PERSON.idle.right).setOrigin(0.5, 0.97).setScale(0.5 * k);
    const shadow = s.add.ellipse(0, 0, 24 * k, 7 * k, 0x000000, 0.35);
    const rings = [0, 1, 2].map(() => s.add.ellipse(0, 0, 58 * k, 26 * k).setStrokeStyle(2.5, 0xffffff));
    this.root!.add([lava, world]);

    // the name, and how far along: a line with a dot
    const tag = s.add.container(this.left + 6, top + 6);
    tag.add(s.add.rectangle(0, 0, 84, 32, PANEL, 0.8).setOrigin(0, 0));
    tag.add(s.add.text(42, 10, t.name, { fontFamily: FONT, fontSize: '12px', color: '#ffd166', fontStyle: 'bold' }).setOrigin(0.5));
    tag.add(s.add.rectangle(8, 24, 68, 3, 0xffffff, 0.8).setOrigin(0, 0.5));
    const dot = s.add.circle(8, 24, 5, BTN).setStrokeStyle(2, 0xffffff).setData({ from: 8, width: 68 });
    tag.add(dot);
    this.root!.add(tag);

    const how = alone ? 'Tap a ring to hop, or use the arrow keys'
      : twin === 0 ? 'Tap up here to hop, or use W, D and S' : 'Tap down here to hop, or use the arrow keys';
    const help = s.add.text(this.right - 10, top + height - 8, how, {
      fontFamily: FONT, fontSize: '13px', color: '#ffffff', fontStyle: 'bold', backgroundColor: '#1d1b2ecc', padding: { x: 8, y: 4 },
    }).setOrigin(1, 1);
    const word = s.add.text(this.left + w / 2 + 30, top + 20 * k, '', { fontFamily: FONT, fontSize: '20px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000000', 5).setAlpha(0);
    return { twin, top, height, gapX: alone ? 112 : 88, gapY: alone ? 86 : 42, k, lava, world, spots: new Map(), rings, shadow, sprite, dot, word, help };
  }

  /** Put this round's course in a lane, far rows first so nearer ones overlap them. */
  private buildCourse(lane: Lane): void {
    const { world, rings, shadow, sprite } = lane;
    lane.help.setAlpha(1);
    this.stopTweens(world);
    world.remove([...rings, shadow, sprite]); // these stay; the spots are new
    world.removeAll(true);
    lane.spots.clear();
    const all = this.game!.course.flatMap((spots, col) => spots.map((s) => ({ s, col }))).sort((a, b) => a.s.row - b.s.row);
    for (const { s, col } of all) {
      const pic = this.spotPicture(s, col, lane.k).setPosition(col * lane.gapX, this.rowY(lane, s.row)).setData('x', col * lane.gapX);
      world.add(pic);
      lane.spots.set(s, pic);
    }
    world.add([...rings, shadow, sprite]);
  }

  /** One spot, standing at (0, 0): a glow in the lava, then the thing itself. */
  private spotPicture(s: LavaSpot, col: number, k: number): Phaser.GameObjects.Container {
    const glow = this.scene.add.ellipse(0, 2 * k, (s.kind === 'table' ? 76 : s.kind === 'slide' ? 108 : 52) * k, 18 * k, LAVA_GLOW, 0.55);
    const box = this.scene.add.container(0, 0, [glow]);
    if (s.kind === 'table') box.add(this.prop('picnic', 1, 2, k));
    else if (s.kind === 'slide') box.add(this.prop('playset', 3, 3, k));
    else {
      const g = this.scene.add.graphics();
      if (s.kind === 'post') post(g, k);
      else if (s.kind === 'bark') barkChips(g, k, col * 7 + s.row);
      else tire(g, k);
      box.add(g);
    }
    if (isSteady(s.kind)) glow.setAlpha(0.8);
    return box;
  }

  /** The playground's own picture from the map's tiles ("picnic", "playset"), put together tile by tile. */
  private prop(name: string, rows: number, cols: number, k: number): Phaser.GameObjects.Container {
    const box = this.scene.add.container(0, 0).setScale(k / 2);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const frame = tileNames.indexOf(`${name}_${r}_${c}`);
        if (frame >= 0) box.add(this.scene.add.image((c - cols / 2) * 64, (r - rows) * 64 + 8, 'tilesheet', frame).setOrigin(0, 0));
      }
    }
    return box;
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

/** A round wooden post, cut flat on top. */
function post(g: Phaser.GameObjects.Graphics, k: number): void {
  g.fillStyle(WOOD, 1).fillRect(-17 * k, -10 * k, 34 * k, 12 * k).fillEllipse(0, 2 * k, 34 * k, 14 * k);
  g.lineStyle(2, WOOD_DARK, 1).lineBetween(-17 * k, -10 * k, -17 * k, 2 * k).lineBetween(17 * k, -10 * k, 17 * k, 2 * k);
  g.lineBetween(-7 * k, -3 * k, -7 * k, 7 * k).lineBetween(6 * k, -3 * k, 6 * k, 7 * k);
  g.fillStyle(WOOD_TOP, 1).fillEllipse(0, -10 * k, 34 * k, 14 * k);
  g.lineStyle(2, WOOD_DARK, 1).strokeEllipse(0, -10 * k, 34 * k, 14 * k);
  g.lineStyle(1.5, WOOD, 1).strokeEllipse(0, -10 * k, 20 * k, 8 * k).strokeEllipse(0, -10 * k, 8 * k, 3 * k);
}

/** A heap of bark chips. `n` picks how the chips lie, so no two heaps look the same. */
function barkChips(g: Phaser.GameObjects.Graphics, k: number, n: number): void {
  g.fillStyle(BARK_DARK, 1).fillEllipse(0, 0, 48 * k, 20 * k);
  g.fillStyle(BARK, 1).fillEllipse(0, -3 * k, 44 * k, 17 * k);
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4 + n;
    const r = Math.sqrt((i + 0.5) / 16);
    const x = Math.cos(a) * r * 19 * k;
    const y = -3 * k + Math.sin(a) * r * 6.5 * k;
    const lean = ((i + n) % 3) - 1;
    g.lineStyle(3 * k, i % 3 ? BARK_LIGHT : BARK_DARK, 1).lineBetween(x - 3.5 * k, y - lean * 1.5 * k, x + 3.5 * k, y + lean * 1.5 * k);
  }
}

/** An old tire lying flat, with the lava showing through the middle. */
function tire(g: Phaser.GameObjects.Graphics, k: number): void {
  g.fillStyle(OUTLINE, 1).fillEllipse(0, 1 * k, 50 * k, 23 * k);
  g.fillStyle(TIRE, 1).fillEllipse(0, -2 * k, 48 * k, 20 * k);
  g.lineStyle(2 * k, TIRE_LIGHT, 1).strokeEllipse(0, -3 * k, 40 * k, 15 * k);
  g.fillStyle(LAVA_DARK, 1).fillEllipse(0, -2 * k, 22 * k, 8 * k);
  g.lineStyle(1.5, OUTLINE, 1).strokeEllipse(0, -2 * k, 22 * k, 8 * k);
}

/**
 * The lava, drawn once into a texture that repeats without a seam: every blob is drawn again a
 * whole tile over on each side, so whatever sticks out on one edge comes back in on the other.
 */
function makeLavaTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(LAVA_TILE)) return;
  const g = scene.make.graphics({}, false);
  g.fillStyle(LAVA, 1).fillRect(0, 0, LAVA_SIZE, LAVA_SIZE);
  const blob = (x: number, y: number, w: number, h: number, color: number, alpha: number) => {
    g.fillStyle(color, alpha);
    for (const dx of [-LAVA_SIZE, 0, LAVA_SIZE]) for (const dy of [-LAVA_SIZE, 0, LAVA_SIZE]) g.fillEllipse(x + dx, y + dy, w, h);
  };
  for (const [x, y, w, h] of [[40, 30, 110, 34], [170, 70, 130, 40], [80, 130, 120, 36], [220, 180, 110, 34], [110, 225, 130, 30]] as const) {
    blob(x, y + 5, w, h, LAVA_DARK, 0.7);
    blob(x, y, w - 14, h - 12, LAVA_LIGHT, 0.55);
    blob(x - w / 6, y - 3, w / 3, 7, LAVA_GLOW, 0.8);
  }
  for (const [x, y, d] of [[130, 20, 12], [20, 90, 10], [235, 125, 14], [150, 165, 9], [30, 185, 13], [200, 235, 10]] as const) {
    blob(x, y, d, d * 0.7, LAVA_GLOW, 0.9);
    blob(x, y + 1, d * 0.5, d * 0.35, LAVA_LIGHT, 1);
  }
  g.generateTexture(LAVA_TILE, LAVA_SIZE, LAVA_SIZE);
  g.destroy();
}
