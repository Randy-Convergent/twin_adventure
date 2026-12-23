import * as Phaser from 'phaser';
import { FONT } from '../config';
import { PERSON } from '../objects/character';
import { SNOWBALL, SNOW_HAT, makeSnowTextures, snowWall } from '../objects/snow-fort';
import { teamOf, type RoundScore } from '../services/bests';
import { difficultyOf } from '../services/difficulty';
import { bus } from '../services/event-bus';
import { family } from '../services/family';
import { lookOn } from '../services/looks';
import {
  FRIENDS, LOB_AFTER_MS, ROUND_MS, SPOTS, SnowballGame, rise, roundMessage, snowballKey, stickMove,
  type Ball, type Friend, type SnowballEvent, type SnowballMove, type Thrower,
} from '../services/snowball';
import { RoundKeeper, showBest } from './best-score';
import { ChoiceButtons } from './choice-buttons';
import { viewSize } from './view';

const SKY_TOP = 0x8fb8e6;
const SKY_LOW = 0xdcebfa;
const HILL = 0xe9f2fc;
const HILL_EDGE = 0xb9cfe9;
const GROUND = 0xf3f8ff;
const GROUND_DIP = 0xd9e6f6;
const FIR = 0x2f6b4f;
const FIR_DARK = 0x24543f;
const BTN = 0x3f7ac8;
const BTN_IDLE = 0x2a2d4a;
const GOLD = 0xffd166;
const PANEL = 0x1d1b2e;
const CREAM = 0xf4e9c8;
const ORANGE = 0xff8a2a;
/** Each twin's own color, on her aim ring and her Duck button. */
const TWIN_COLORS = [0xd9468f, 0x1f9e8f];
/** Buttons are 44 points tall, the touch size Apple recommends. */
const BTN_H = 44;
/** The walls across the yard (points), and how far the people behind them come up. */
const WALL_W = 92;
const WALL_H = 40;
const FRIEND_SCALE = 0.95;
const FRIEND_UP = 60;
const TWIN_SCALE = 1;
/** Taps above this height (from the bottom of the screen) are throws; below it they are ducks. */
const NEAR = 128;

/** A person's picture and their snowy hat. */
interface Look {
  sprite: Phaser.GameObjects.Sprite;
  hat: Phaser.GameObjects.Image;
}

/** Someone across the yard, with the snowball they are about to throw. */
interface FriendLook extends Look {
  ball: Phaser.GameObjects.Image;
}

/** One of the twins at the front: where she stands and what goes with her. */
interface TwinLook extends Look {
  x: number;
  aim: Phaser.GameObjects.Ellipse;
  alert: Phaser.GameObjects.Text;
}

/**
 * The snowball fight on screen: a snowy yard with five snow walls across it, family and friends
 * popping up behind them, and the twins at the front with their backs to us. The rules are in
 * services/snowball.ts.
 *
 * Phaser ideas used here (the same build as the other minigames):
 *  - Everything sits in one Container at a high depth in the HUD scene, built when the game opens
 *    and destroyed when it closes. A full-screen interactive rectangle at the back takes taps:
 *    a tap across the yard throws there, and a tap on a twin ducks.
 *  - Popping up from behind a wall needs no mask. sprite.setCrop() draws only part of a picture, so
 *    each person is drawn just down to the top of their wall, and moves up as more of them shows.
 *  - A flying snowball is a straight line on the ground plus a sine curve for its height. Making it
 *    grow as it comes toward us is all the 3D there is.
 *  - Nothing here uses physics. Every frame the pictures are put where the rules say they are.
 */
export class SnowballFight {
  private root?: Phaser.GameObjects.Container;
  private game?: SnowballGame;
  private left = 0;
  private right = 0;
  private bottom = 0;
  private clock = 0;
  private friends = new Map<Friend, FriendLook>();
  private twins = new Map<number, TwinLook>();
  private balls: Phaser.GameObjects.Image[] = [];
  /** The snowballs and puffs of snow, in front of everything in the yard. */
  private air!: Phaser.GameObjects.Container;
  private hats!: Phaser.GameObjects.Text;
  private timeBar!: Phaser.GameObjects.Rectangle;
  private readonly barWidth = 170;
  private help!: Phaser.GameObjects.Text;
  private big!: Phaser.GameObjects.Text;
  private word!: Phaser.GameObjects.Text;
  private endPanel?: Phaser.GameObjects.Container;
  /** The end panel's buttons, while it is up: the HUD scene sends keys and controllers to them. */
  choices?: ChoiceButtons;
  private readonly best = new RoundKeeper('snowball');
  /** Which way each controller's stick was pushed last frame, so one push is one move. */
  private sticks: (SnowballMove | undefined)[] = [];
  /** The rings that show the aim appear with the first key or controller press: a finger needs none. */
  private showAim = false;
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

  /** Open with these twins (0 or 1). With two, the first twin always stands on the left, whoever pressed Action. */
  open(twins: number[]): void {
    if (this.root) return;
    this.game = new SnowballGame([...twins].sort(), newSeed(), difficultyOf('snowball'));
    this.showAim = !this.scene.sys.game.device.input.touch;
    this.clock = 0;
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
    return [{ who: teamOf(g.twins), score: g.hats }];
  }

  close(): void {
    if (!this.root) return;
    this.best.reset(this.roundOver ? this.scores() : undefined);
    this.wait?.remove();
    this.wait = undefined;
    // stop every tween on the game's pictures first: a tween that finishes after its picture is
    // gone would touch a destroyed object
    this.scene.tweens.killTweensOf([...this.root.getAll(), ...this.air.getAll()]);
    this.root.destroy();
    this.root = undefined;
    this.endPanel = undefined;
    this.choices = undefined;
    this.friends.clear();
    this.twins.clear();
    this.balls = [];
    this.game = undefined;
    this.onClose();
  }

  /** Keyboard control while open. Returns true when the key was used. */
  key(e: KeyboardEvent): boolean {
    const g = this.game;
    if (!this.root || !g) return false;
    const p = snowballKey(e, g.twins.length === 2 ? 2 : 1);
    if (!p) return false;
    if (p === 'quit') this.close();
    else if (!e.repeat) this.move(g.throwers[p.player]!.twin, p.do);
    return true;
  }

  /** The end panel's buttons, or a controller's B: leave, or play again once a round is over. */
  press(i: 'shoot' | 'quit'): void {
    if (!this.root) return;
    if (i === 'quit') this.close();
    else if (this.endPanel) this.playAgain();
  }

  /** Every frame, for each controller (`n`) with the player it belongs to: a push left or right aims, down ducks, A throws. */
  pad(n: number, player: number, x: number, y: number, a: boolean): void {
    const t = this.game?.throwers[player];
    if (!this.root || !t) return;
    const way = stickMove(x, y);
    const pushed = way !== undefined && this.sticks[n] === undefined;
    this.sticks[n] = way;
    if (pushed) this.move(t.twin, way);
    if (a) this.move(t.twin, 'throw');
  }

  /** Every frame from the HUD scene. */
  tick(deltaMs: number): void {
    const g = this.game;
    if (!this.root || !g) return;
    this.clock += deltaMs;
    for (const e of g.step(deltaMs)) this.happened(e);
    this.place();
  }

  // ------------------------------------------------------------------ play
  private move(twin: number, what: SnowballMove): void {
    const g = this.game!;
    this.showAim = true;
    if (what === 'throw') g.throwAt(twin);
    else if (what === 'duck') g.duck(twin);
    else g.aim(twin, what === 'left' ? -1 : 1);
  }

  /** A tap: across the yard it throws at the nearest wall, on a twin (or the snow around her) it ducks. */
  private tap(x: number, y: number): void {
    const g = this.game!;
    if (g.phase !== 'playing') return;
    this.showAim = false;
    const side = x < (this.left + this.right) / 2 ? 0 : 1;
    if (y > this.bottom - NEAR) {
      g.duck((g.throwers[side] ?? g.throwers[0]!).twin);
      return;
    }
    const spots = Array.from({ length: SPOTS }, (_, i) => i);
    const spot = spots.reduce((best, i) => (Math.abs(this.wall(i).x - x) < Math.abs(this.wall(best).x - x) ? i : best), 0);
    g.throwAt(g.tapThrower(side), spot);
  }

  private startRound(): void {
    const g = this.game!;
    this.sticks = ['duck', 'duck']; // a stick still pushed from walking here isn't a move until it is let go
    const touch = this.scene.sys.game.device.input.touch;
    const how = g.twins.length > 1
      ? touch ? 'Tap a friend on your side to throw. Tap yourself to duck!' : 'Aim: A D or ← →    Throw: E or Enter    Duck: S or ↓'
      : touch ? 'Tap a friend to throw a snowball. Tap yourself to duck!' : 'Aim: ← →    Throw: Space    Duck: ↓';
    this.help.setText(how).setVisible(true).setAlpha(1);
    this.say(this.big, String(g.count), 600);
    this.place();
  }

  /** Something happened: words, a sound, and a little animation. */
  private happened(e: SnowballEvent): void {
    const g = this.game!;
    bus.emit('snowball', e);
    switch (e.kind) {
      case 'count':
        this.say(this.big, String(e.n), 600);
        break;
      case 'go':
        this.say(this.big, `${g.goal} snowy hats${g.twins.length > 1 ? ' together' : ''}!`, 1100);
        this.scene.tweens.add({ targets: this.help, alpha: 0, delay: 6000, duration: 500 });
        break;
      case 'hat': {
        const at = this.wall(e.spot);
        this.burst(at.x, at.y - WALL_H - 44, 9);
        this.say(this.word, HAT_WORDS[g.hats % HAT_WORDS.length]!, 700, '#ffd166');
        break;
      }
      case 'miss': {
        const at = this.wall(e.spot);
        this.burst(at.x, at.y - WALL_H + 4, 5);
        break;
      }
      case 'dodge': {
        const t = this.twins.get(e.twin)!;
        this.burst(t.x, this.bottom - 14, 5);
        this.say(this.word, 'Whoosh! Good duck!', 700);
        break;
      }
      case 'splat': {
        const t = this.twins.get(e.twin)!;
        this.burst(t.x, this.bottom - 92, 9);
        this.say(this.word, `Hee hee! ${family.twins[e.twin]!.name} has a snowy hat!`, 1100);
        break;
      }
      case 'over':
        this.finish();
    }
  }

  /** Where a wall across the yard stands: the middle of its foot. Every other one is a little closer. */
  private wall(spot: number): { x: number; y: number } {
    const w = this.right - this.left;
    return { x: this.left + (w * (spot + 0.5)) / SPOTS, y: this.bottom - (spot % 2 ? 144 : 168) };
  }

  /** Put everyone and every snowball where the rules say they are. */
  private place(): void {
    const g = this.game!;
    const cheer = g.phase === 'over' && g.won;
    for (const [who, look] of this.friends) {
      const p = g.up.find((x) => x.who === who);
      const spot = p?.spot ?? FRIENDS.indexOf(who);
      const shown = cheer ? 1 : p ? rise(p) : 0;
      const at = this.wall(spot);
      const top = at.y - WALL_H + 6; // the wall's bumpy edge
      const hop = cheer ? Math.abs(Math.sin(this.clock / 170 + spot)) * 8 : 0;
      const up = FRIEND_UP * shown + hop;
      const giggle = p?.snowy !== undefined || cheer;
      const s = look.sprite.setVisible(up > 1);
      // drawn from the head down to the wall: the rest of the picture is cropped away
      s.setPosition(at.x, top - up).setAngle(giggle ? Math.sin(this.clock / 55) * 4 : 0);
      s.setCrop(0, 0, s.frame.width, (up + 4) / FRIEND_SCALE);
      // someone about to throw leans back and forth with a snowball in the air
      if (p && p.target !== undefined && p.snowy === undefined && !giggle) s.x += Math.sin(this.clock / 90) * 2;
      look.hat.setVisible(giggle && up > 1).setPosition(s.x, s.y + 10 * FRIEND_SCALE).setAngle(s.angle);
      look.ball.setVisible(!!p && p.target !== undefined && p.snowy === undefined && p.t < LOB_AFTER_MS && shown > 0.5)
        .setPosition(at.x + 25, top - up + 14);
    }
    for (const t of g.throwers) this.placeTwin(t, cheer);
    g.balls.forEach((b, i) => {
      const pic = (this.balls[i] ??= this.newBall());
      const at = this.ballAt(b);
      pic.setVisible(true).setPosition(at.x, at.y).setScale(at.scale).setAngle(b.t * 0.5);
    });
    this.balls.slice(g.balls.length).forEach((pic) => pic.setVisible(false));

    this.hats.setText(`Snowy hats: ${g.hats} of ${g.goal}`);
    this.timeBar.setSize(Math.max(1, this.barWidth * (g.timeLeft / ROUND_MS)), 10).setFillStyle(g.timeLeft < 10_000 ? ORANGE : GOLD);
  }

  private placeTwin(t: Thrower, cheer: boolean): void {
    const g = this.game!;
    const look = this.twins.get(t.twin)!;
    const down = t.ducking > 0;
    const giggling = t.giggling > 0;
    const thrown = g.balls.find((b) => 'twin' in b.from && b.from.twin === t.twin);
    const hop = cheer ? Math.abs(Math.sin(this.clock / 160 + t.twin)) * 12 : thrown ? Math.sin(Math.PI * Math.min(1, thrown.t / 200)) * 8 : 0;
    // she turns to face us to giggle and to cheer
    look.sprite.setFrame(giggling || cheer ? PERSON.idle.down : PERSON.idle.up)
      .setPosition(look.x, this.bottom - 4 - hop).setScale(TWIN_SCALE, down ? TWIN_SCALE * 0.62 : TWIN_SCALE)
      .setAngle(giggling ? Math.sin(this.clock / 55) * 5 : 0);
    look.hat.setVisible(giggling).setPosition(look.x, this.bottom - 83).setAngle(look.sprite.angle);
    look.alert.setVisible(!down && !giggling && g.incoming(t.twin)).setScale(1 + 0.12 * Math.sin(this.clock / 70));
    const at = this.wall(t.aim);
    const both = g.throwers.length > 1 && g.throwers.every((x) => x.aim === t.aim);
    look.aim.setVisible(this.showAim && g.phase !== 'over').setPosition(at.x, at.y - 20).setScale(both && t.twin ? 1.16 : 1);
  }

  /** Where a snowball is: along a line from one side of the yard to the other, in an arc, bigger as it comes closer. */
  private ballAt(b: Ball): { x: number; y: number; scale: number } {
    const end = (e: Ball['to'], landing: boolean) => {
      if ('spot' in e) {
        const at = this.wall(e.spot);
        return { x: at.x + (landing ? 0 : 25), y: at.y - WALL_H - 34, scale: 0.42 };
      }
      return { x: this.twins.get(e.twin)!.x, y: this.bottom - 84, scale: 'spot' in b.from ? 1.05 : 0.6 };
    };
    const from = end(b.from, false);
    const to = end(b.to, true);
    const t = Math.min(1, b.t / b.flight);
    const mix = (p: number, q: number) => p + (q - p) * t;
    const high = 'twin' in b.from ? 22 : 54;
    return { x: mix(from.x, to.x), y: mix(from.y, to.y) - Math.sin(Math.PI * t) * high, scale: mix(from.scale, to.scale) };
  }

  private newBall(): Phaser.GameObjects.Image {
    const pic = this.scene.add.image(0, 0, SNOWBALL);
    this.air.add(pic);
    return pic;
  }

  /** A soft puff of snow. */
  private burst(x: number, y: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const puff = this.scene.add.circle(x, y, 3 + (i % 3) * 2, 0xffffff, 0.95).setStrokeStyle(1, HILL_EDGE);
      this.air.add(puff);
      this.scene.tweens.add({
        targets: puff, x: x + Math.cos(a) * 30, y: y + Math.sin(a) * 18 + 12, alpha: 0, scale: 1.5, duration: 480, ease: 'Quad.Out', onComplete: () => puff.destroy(),
      });
    }
  }

  /** The round is over: a moment to cheer (or catch your breath), then the end panel. */
  private finish(): void {
    const g = this.game!;
    this.help.setVisible(false);
    this.say(this.big, g.won ? 'Hot cocoa time!' : "Time's up!", 1500, g.won ? '#ffd166' : '#ffffff');
    this.wait = this.scene.time.delayedCall(1900, () => {
      this.wait = undefined;
      if (this.root && this.game === g) this.showEnd();
    });
  }

  private playAgain(): void {
    if (!lookOn('snow')) return this.close(); // it melted while the panel was up
    this.best.reset();
    this.endPanel!.destroy();
    this.endPanel = undefined;
    this.choices = undefined;
    this.game!.again(newSeed(), difficultyOf('snowball'));
    this.scene.tweens.killTweensOf(this.help);
    this.startRound();
  }

  private showEnd(): void {
    const g = this.game!;
    const s = this.scene;
    bus.emit('snowball-over');
    // the snow can go in the middle of a round (the calendar's last snowy day ends): the round is
    // played out, but there is no next one
    const snow = lookOn('snow');
    const { width, height } = viewSize(s);
    const panel = s.add.container(width / 2, height / 2);
    panel.add(s.add.rectangle(0, 0, 420, 150, PANEL, 0.95).setStrokeStyle(3, CREAM));
    panel.add(s.add.text(0, -46, roundMessage(g, snow), {
      fontFamily: FONT, fontSize: '17px', color: '#ffd166', fontStyle: 'bold', align: 'center', wordWrap: { width: g.won ? 310 : 390 },
    }).setOrigin(0.5).setStroke('#000000', 3));
    if (g.won) for (const x of [-180, 180]) panel.add(cocoa(s, x, -44));
    panel.add(s.add.text(0, -8, `Good ducks: ${g.dodged}   ·   Snowy hats on you: ${g.splats}`, {
      fontFamily: FONT, fontSize: '14px', color: '#ffffff',
    }).setOrigin(0.5));
    this.choices = new ChoiceButtons(s, panel, 42, 120, [
      ...(snow ? [{ label: g.won ? 'Next round' : 'Play again', run: () => this.press('shoot') }, { label: 'Level', run: this.pickLevel }] : []),
      { label: 'Done', run: () => this.press('quit') },
    ]);
    showBest(s, panel, {
      game: 'snowball', bests: this.best.keep(this.scores()), height: 150,
      won: g.won,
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

  // ------------------------------------------------------------------ drawing
  private draw(): void {
    const s = this.scene;
    makeSnowTextures(s);
    const { width, height } = viewSize(s);
    const fw = Math.min(width - 16, 600);
    this.left = (width - fw) / 2;
    this.right = this.left + fw;
    this.bottom = height - 8;
    const top = 54;
    const cx = width / 2;
    const shade = s.add.rectangle(0, 0, width, height, PANEL, 1).setOrigin(0, 0).setInteractive();
    shade.on('pointerdown', (p: Phaser.Input.Pointer) => this.tap(p.worldX, p.worldY));
    this.root = s.add.container(0, 0, [shade]).setDepth(300);
    this.root.add(this.yard(top));

    // people behind their walls, the far row first so the near walls overlap it
    for (const who of FRIENDS) {
      const sprite = s.add.sprite(0, 0, family[who].sprite, PERSON.idle.down).setOrigin(0.5, 0).setScale(FRIEND_SCALE).setVisible(false);
      const hat = s.add.image(0, 0, SNOW_HAT).setOrigin(0.5, 0.75).setScale(0.62).setVisible(false);
      const ball = s.add.image(0, 0, SNOWBALL).setScale(0.42).setVisible(false);
      this.friends.set(who, { sprite, hat, ball });
      this.root.add([sprite, hat, ball]);
    }
    const walls = s.add.graphics();
    for (const i of [0, 2, 4, 1, 3]) {
      const { x, y } = this.wall(i);
      walls.fillStyle(GROUND_DIP, 1).fillEllipse(x, y, WALL_W + 18, 12);
      snowWall(walls, x - WALL_W / 2, y - WALL_H, WALL_W, WALL_H);
    }
    this.root.add(walls);

    // the twins at the front, each behind her own low wall
    const { throwers } = this.game!;
    const alone = throwers.length === 1;
    const front = s.add.graphics();
    this.root.add(front);
    throwers.forEach((t, i) => {
      const x = alone ? cx : cx + (i ? 1 : -1) * fw * 0.22;
      snowWall(front, x - 66, this.bottom - 64, 132, 34);
      const aim = s.add.ellipse(0, 0, WALL_W + 14, WALL_H + 16).setStrokeStyle(4, TWIN_COLORS[t.twin]!).setVisible(false);
      const sprite = s.add.sprite(x, 0, family.twins[t.twin]!.sprite, PERSON.idle.up).setOrigin(0.5, 1);
      const hat = s.add.image(x, 0, SNOW_HAT).setOrigin(0.5, 0.75).setScale(0.68).setVisible(false);
      const alert = s.add.text(x, this.bottom - 118, 'Duck!', { fontFamily: FONT, fontSize: '18px', color: '#ffffff', fontStyle: 'bold' })
        .setOrigin(0.5).setStroke('#c2330f', 6).setVisible(false);
      this.twins.set(t.twin, { x, sprite, hat, aim, alert });
      this.root!.add([aim, sprite, hat]);
      const bx = alone ? this.right - 60 : i ? this.right - 54 : this.left + 54;
      this.root!.add(this.button(bx, this.bottom - 32, 88, 'Duck!', () => {
        this.game?.duck(t.twin);
      }, TWIN_COLORS[t.twin]!));
    });

    this.air = s.add.container(0, 0);
    this.root.add(this.air);
    this.root.add([...this.twins.values()].map((t) => t.alert));

    // curtains beyond the frame, and the frame
    if (this.left > 0) {
      this.root.add(s.add.rectangle(0, 0, this.left, height, PANEL).setOrigin(0, 0));
      this.root.add(s.add.rectangle(this.right, 0, width - this.right, height, PANEL).setOrigin(0, 0));
    }
    this.root.add(s.add.rectangle(0, 0, width, top, PANEL).setOrigin(0, 0));
    this.root.add(s.add.rectangle(cx, (top + this.bottom) / 2, fw, this.bottom - top).setStrokeStyle(4, CREAM));

    // the top bar: the hats, the time and Done
    this.hats = s.add.text(this.left + 4, 28, '', { fontFamily: FONT, fontSize: '16px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0, 0.5);
    const bar = s.add.rectangle(cx - 40, 28, this.barWidth, 10, BTN_IDLE).setOrigin(0, 0.5).setStrokeStyle(2, CREAM);
    this.timeBar = s.add.rectangle(cx - 40, 28, this.barWidth, 10, GOLD).setOrigin(0, 0.5);
    this.root.add([this.hats, bar, this.timeBar, this.button(this.right - 40, 28, 80, 'Done', () => this.press('quit'))]);

    this.help = s.add.text(cx, top + 16, '', {
      fontFamily: FONT, fontSize: '13px', color: '#ffffff', fontStyle: 'bold', align: 'center', backgroundColor: '#1d1b2ecc', padding: { x: 8, y: 4 },
    }).setOrigin(0.5);
    this.word = s.add.text(cx, this.bottom - 112, '', { fontFamily: FONT, fontSize: '19px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#1d3f73', 6).setAlpha(0);
    this.big = s.add.text(cx, top + 62, '', { fontFamily: FONT, fontSize: '34px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#1d3f73', 8).setAlpha(0);
    this.root.add([this.help, this.word, this.big]);
  }

  /** The snowy yard: a pale sky, white hills, fir trees with snow on them, and dips in the snow. */
  private yard(top: number): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    const w = this.right - this.left;
    const ground = this.bottom - 226;
    g.fillGradientStyle(SKY_TOP, SKY_TOP, SKY_LOW, SKY_LOW, 1).fillRect(this.left, top, w, ground - top + 40);
    for (let i = 0; i < 5; i++) {
      const x = this.left + (w * (i + 0.5)) / 5;
      g.fillStyle(HILL_EDGE, 1).fillEllipse(x, ground + 8, w / 3.4, 62);
      g.fillStyle(HILL, 1).fillEllipse(x, ground + 11, w / 3.4, 62);
    }
    for (let i = 0; i < 12; i++) {
      const x = this.left + 22 + (i * (w - 44)) / 11;
      const h = 40 + ((i * 7) % 5) * 5;
      const y = ground + 10 + (i % 2) * 4;
      for (const [k, half] of [[0, 15], [0.3, 12], [0.58, 8]] as const) {
        g.fillStyle(k ? FIR : FIR_DARK, 1).fillTriangle(x - half, y - h * k, x + half, y - h * k, x, y - h * k - h * 0.45);
        g.fillStyle(0xffffff, 1).fillTriangle(x - half * 0.45, y - h * k - h * 0.25, x + half * 0.45, y - h * k - h * 0.25, x, y - h * k - h * 0.47);
      }
    }
    g.fillStyle(GROUND, 1).fillRect(this.left, ground + 12, w, this.bottom - ground - 12);
    g.fillStyle(GROUND_DIP, 0.8);
    for (let i = 0; i < 16; i++) g.fillEllipse(this.left + 24 + ((i * 131) % (w - 48)), ground + 34 + ((i * 47) % 170), 34 + (i % 3) * 14, 5);
    return g;
  }

  private button(x: number, y: number, w: number, label: string, run: () => void, color = BTN): Phaser.GameObjects.Container {
    const bg = this.scene.add.rectangle(0, 0, w, BTN_H, color).setStrokeStyle(3, 0xffffff);
    const t = this.scene.add.text(0, 0, label, { fontFamily: FONT, fontSize: '16px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
    const box = this.scene.add.container(x, y, [bg, t]).setSize(w, BTN_H).setInteractive({ useHandCursor: true });
    box.on('pointerdown', run);
    return box;
  }
}

const HAT_WORDS = ['Snowy hat!', 'Poof!', 'Hee hee!', 'Nice throw!', 'Fluffy!'];

/** A mug of hot cocoa with a marshmallow. */
function cocoa(scene: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  g.lineStyle(4, 0xe2342b, 1).strokeCircle(13, 2, 7);
  g.fillStyle(0xe2342b, 1).fillRoundedRect(-13, -9, 26, 24, { tl: 2, tr: 2, bl: 7, br: 7 });
  g.fillStyle(0x6b3f22, 1).fillEllipse(0, -9, 26, 8);
  g.fillStyle(0xffffff, 1).fillRoundedRect(-5, -13, 9, 6, 2);
  g.lineStyle(2, 0xffffff, 0.6).lineBetween(-6, -18, -4, -24).lineBetween(5, -18, 7, -24);
  return g;
}

function newSeed(): number {
  return Math.floor(Math.random() * 1_000_000);
}
