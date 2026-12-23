import * as Phaser from 'phaser';
import { FONT } from '../config';
import type { RoundScore } from '../services/bests';
import { difficultyOf } from '../services/difficulty';
import { bus } from '../services/event-bus';
import { family } from '../services/family';
import {
  HoopsGame, LEVELS, PERFECT, SHOT_WORDS, SHOTS_PER_TURN, SPOTS, hoopsKey, isBasket, meterAt, points, roundMessage, type HoopsInput,
  type ShotResult,
} from '../services/hoops';
import { RoundKeeper, showBest } from './best-score';
import { ChoiceButtons } from './choice-buttons';
import { viewSize } from './view';

const ASPHALT = 0x7a7e82;
const CURB = 0xb0aea8;
const LINE = 0xeeeee8;
const ORANGE = 0xe2782a;
const BTN = 0x3f7ac8;
const BTN_IDLE = 0x2a2d4a;
const GOLD = 0xffd166;
/** The gold ball's color, and how far down the screen the rim is (SPOTS are measured from it). */
const GOLD_BALL = 0xffc93c;
const HOOP_Y = 72;
/** Buttons are 44 points tall, the touch size Apple recommends. */
const BTN_H = 44;
/** The twins' walking sheets: frame 9 is standing with their back to us (facing the hoop). */
const FACING_UP = 9;

interface Point {
  x: number;
  y: number;
}

/**
 * The basketball game on screen: a half court seen from behind the shooter, a power meter, and a
 * scoreboard. The rules are in services/hoops.ts.
 *
 * Phaser ideas used here:
 *  - Everything sits in one Container at a high depth in the HUD scene, built when the game opens
 *    and destroyed when it closes. A full-screen interactive rectangle at the back takes taps:
 *    a tap anywhere shoots, so the iPad needs no special button (there is a big Shoot button too).
 *  - The meter moves in update(): the HUD scene calls tick(delta) every frame with the
 *    milliseconds since the last one, and the marker's place comes from services/hoops meterAt().
 *  - The ball flies along an arc made with a "counter" tween: Phaser counts from 0 to 1 over the
 *    flight time and calls onUpdate each frame, and the ball's x and y are worked out from that
 *    number (a straight line plus a hump: 4 t (1 - t) is 0 at both ends and 1 in the middle).
 */
export class HoopsCourt {
  private root?: Phaser.GameObjects.Container;
  private game?: HoopsGame;
  private names: string[] = [];
  private clock = 0;
  private ball!: Phaser.GameObjects.Arc;
  private ballStart!: Point;
  /** The five spots painted on the court, and the green on the meter: both change from shot to shot. */
  private floor!: Phaser.GameObjects.Graphics;
  private zones!: Phaser.GameObjects.Graphics;
  private rim!: Point;
  private net!: Phaser.GameObjects.Graphics;
  private shooter!: Phaser.GameObjects.Sprite;
  private friend?: Phaser.GameObjects.Sprite;
  private marker!: Phaser.GameObjects.Triangle;
  private meter!: { left: number; width: number; y: number };
  private status!: Phaser.GameObjects.Text;
  private board!: Phaser.GameObjects.Container;
  private word!: Phaser.GameObjects.Text;
  private shootButton!: Phaser.GameObjects.Container;
  private endPanel?: Phaser.GameObjects.Container;
  /** The end panel's buttons, while it is up: the HUD scene sends keys and controllers to them. */
  choices?: ChoiceButtons;
  private readonly best = new RoundKeeper('hoops');
  private flight?: Phaser.Tweens.Tween;

  constructor(
    private readonly scene: Phaser.Scene,
    /** Called once the court closes, so the scene can hand the game back. */
    private readonly onClose: () => void,
    /** 'Level' on the end panel: pick how hard it is, then play again. */
    private readonly pickLevel: () => void,
  ) {}

  get isOpen(): boolean {
    return !!this.root;
  }

  /** Open with these twins (0 or 1) shooting, in this order. */
  open(shooters: number[]): void {
    if (this.root) return;
    this.game = new HoopsGame(shooters, difficultyOf('hoops'));
    this.names = shooters.map((i) => family.twins[i]!.name);
    this.draw();
    this.startShot();
  }

  /** Is the last turn over (even if its end panel isn't up yet)? */
  private get roundOver(): boolean {
    const g = this.game!;
    return g.phase === 'over' || (g.phase === 'flying' && !g.shotsLeft && g.turn === g.shooters.length - 1);
  }

  private scores(): RoundScore[] {
    const g = this.game!;
    return g.shooters.map((who, i) => ({ who, score: g.scores[i] }));
  }

  close(): void {
    if (!this.root) return;
    this.best.reset(this.roundOver ? this.scores() : undefined);
    this.flight?.stop();
    this.flight = undefined;
    // stop every tween on the court's pictures (the shooter's hop, the friend's cheer, the net, the
    // words) first: a tween that finishes after its sprite is gone would touch a destroyed object
    this.scene.tweens.killTweensOf(this.root.getAll());
    this.root.destroy();
    this.root = undefined;
    this.endPanel = undefined;
    this.choices = undefined;
    this.game = undefined;
    this.onClose();
  }

  /** Keyboard control while open. Returns true when the key was used. */
  key(e: KeyboardEvent): boolean {
    const i = hoopsKey(e.key);
    if (!this.root || !i) return false;
    if (!(e.repeat && i !== 'quit')) this.press(i); // holding a key down is one shot, not many
    return true;
  }

  /** A press from a key, a controller button or the screen. Shoot also means "Play again" once a round is over. */
  press(i: HoopsInput): void {
    const g = this.game;
    if (!this.root || !g) return;
    if (i === 'quit') this.close();
    else if (g.phase === 'over') this.playAgain();
    else this.shoot();
  }

  /** Every frame from the HUD scene: move the meter. */
  tick(deltaMs: number): void {
    const g = this.game;
    if (!this.root || !g || g.phase !== 'aim') return;
    this.clock += deltaMs;
    this.marker.x = this.meter.left + meterAt(this.clock, g.period) * this.meter.width;
  }

  // ------------------------------------------------------------------ play
  private startShot(): void {
    const g = this.game!;
    this.clock = 0;
    this.marker.x = this.meter.left;
    this.toSpot();
    const who = g.shooter;
    this.shooter.setTexture(family.twins[who]!.sprite, FACING_UP);
    const two = g.shooters.length > 1;
    this.status.setVisible(true).setText(`${two ? `${this.names[g.turn]}'s turn!\n` : ''}${SPOTS[g.spot]!.points > 1 ? 'Gold ball: 2 points!' : 'Stop the arrow in the green!'}`);
    this.shootButton.setVisible(true);
    this.drawBoard();
  }

  /** Stand the shooter on the next spot, with the ball in hand and the green where that spot needs it. */
  private toSpot(): void {
    const g = this.game!;
    const cx = this.rim.x;
    const spot = SPOTS[g.spot]!;
    const gold = spot.points > 1;
    const x = cx + spot.x;
    const y = HOOP_Y + spot.y;
    const size = Phaser.Math.Linear(0.8, 1, (spot.y - SPOTS[0]!.y) / (SPOTS[SPOTS.length - 1]!.y - SPOTS[0]!.y)); // smaller far from us
    this.scene.tweens.killTweensOf(this.shooter);
    this.shooter.setPosition(x, y).setScale(size);
    this.ballStart = { x: x + 18 * size, y: y - 78 * size };
    this.ball.setPosition(this.ballStart.x, this.ballStart.y).setScale(size).setVisible(true)
      .setFillStyle(gold ? GOLD_BALL : ORANGE).setStrokeStyle(2, gold ? 0xffffff : 0x783c14);

    this.floor.clear();
    SPOTS.forEach((s, i) => {
      const on = i === g.spot;
      const color = s.points > 1 ? GOLD : LINE;
      this.floor.fillStyle(color, on ? 0.55 : 0.12).fillEllipse(cx + s.x, HOOP_Y + s.y, 60, 20);
      this.floor.lineStyle(on ? 3 : 2, color, on ? 1 : 0.5).strokeEllipse(cx + s.x, HOOP_Y + s.y, 60, 20);
    });

    const m = this.meter;
    const { window } = LEVELS[g.difficulty];
    this.zones.clear();
    for (const [half, color] of [[window.rimOut, 0xd9a43a], [window.rimIn, 0x4b9a3c], [window.swish, 0x6fd35a]] as const) {
      this.zones.fillStyle(color, 1).fillRect(m.left + (spot.target - half) * m.width, m.y - 7, half * 2 * m.width, 14);
    }
  }

  private shoot(): void {
    const g = this.game!;
    const p = (this.marker.x - this.meter.left) / this.meter.width;
    const r = g.shoot(p);
    if (!r) return;
    this.shootButton.setVisible(false);
    this.status.setText('').setVisible(false); // an empty label would still show its dark background
    this.shooter.setFrame(FACING_UP + 1); // a little hop as the ball leaves the hands
    this.scene.tweens.add({ targets: this.shooter, y: this.shooter.y - 10, duration: 120, yoyo: true,
      onComplete: () => this.shooter.active && this.shooter.setFrame(FACING_UP) });
    this.fly(r, () => this.afterShot(r));
  }

  private afterShot(r: ShotResult): void {
    const g = this.game!;
    bus.emit('hoops-shot', r);
    const gold = isBasket(r) && g.shotsLeft === 0;
    this.word.setText(gold ? 'Gold ball! +2' : SHOT_WORDS[r]).setColor(isBasket(r) ? '#ffd166' : '#ffffff').setAlpha(1).setScale(0.6);
    this.scene.tweens.add({ targets: this.word, scale: 1, duration: 260, ease: 'Back.Out' });
    if (isBasket(r) && this.friend) {
      // the friend at the court cheers: a happy jump
      this.scene.tweens.add({ targets: this.friend, y: this.friend.y - 18, duration: 140, yoyo: true, repeat: 1, ease: 'Quad.Out' });
    }
    this.drawBoard();
    this.scene.time.delayedCall(900, () => {
      if (!this.root || this.game !== g) return;
      this.word.setAlpha(0);
      g.landed();
      if (g.phase === 'over') this.showEnd();
      else this.startShot();
    });
  }

  private playAgain(): void {
    this.best.reset();
    this.game!.again(difficultyOf('hoops'));
    this.endPanel?.destroy();
    this.endPanel = undefined;
    this.choices = undefined;
    this.startShot();
  }

  private showEnd(): void {
    const g = this.game!;
    bus.emit('hoops-over');
    this.ball.setVisible(false);
    this.status.setText('').setVisible(false); // an empty label would still show its dark background
    this.shootButton.setVisible(false);
    const { width, height } = viewSize(this.scene);
    const s = this.scene;
    const panel = s.add.container(width / 2, height / 2 - 20);
    panel.add(s.add.rectangle(0, 0, 400, 150, 0x1d1b2e, 0.95).setStrokeStyle(3, 0xf4e9c8));
    panel.add(s.add.text(0, -48, roundMessage(g, this.names), {
      fontFamily: FONT, fontSize: '17px', color: '#ffd166', fontStyle: 'bold', align: 'center', wordWrap: { width: 370 },
    }).setOrigin(0.5).setStroke('#000000', 3));
    panel.add(s.add.text(0, -10, this.names.map((n, i) => `${n}: ${points(g.scores[i]!)}`).join('   ·   '), {
      fontFamily: FONT, fontSize: '14px', color: '#ffffff', align: 'center',
    }).setOrigin(0.5));
    this.choices = new ChoiceButtons(s, panel, 40, 116, [
      { label: 'Play again', run: () => this.press('shoot') },
      { label: 'Level', run: this.pickLevel },
      { label: 'Done', run: () => this.press('quit') },
    ]);
    showBest(s, panel, {
      game: 'hoops', bests: this.best.keep(this.scores()), height: 150,
      won: g.scores.includes(PERFECT),
    });
    this.endPanel = panel;
    this.root!.add(panel);
  }

  // ------------------------------------------------------------------ the ball's flight
  /** The ball's path for each kind of shot: hops from point to point, each an arc. */
  private fly(r: ShotResult, done: () => void): void {
    const { x: rx, y: ry } = this.rim;
    const side = Math.random() < 0.5 ? -1 : 1;
    const hops: { to: Point; h: number; ms: number; net?: boolean }[] =
      r === 'swish' ? [{ to: { x: rx, y: ry }, h: 130, ms: 700 }, { to: { x: rx, y: ry + 26 }, h: 0, ms: 200, net: true }]
      : r === 'rim-in' ? [{ to: { x: rx + side * 12, y: ry - 3 }, h: 130, ms: 700 }, { to: { x: rx - side * 4, y: ry - 2 }, h: 18, ms: 240 },
        { to: { x: rx, y: ry + 26 }, h: 0, ms: 200, net: true }]
      : r === 'rim-out' ? [{ to: { x: rx + side * 14, y: ry - 3 }, h: 130, ms: 700 }, { to: { x: rx + side * 80, y: ry + 120 }, h: 30, ms: 480 }]
      : r === 'short' ? [{ to: { x: rx, y: ry + 50 }, h: 90, ms: 650 }, { to: { x: rx + side * 24, y: ry + 150 }, h: 24, ms: 420 }]
      : [{ to: { x: rx + side * 6, y: ry - 30 }, h: 150, ms: 720 }, { to: { x: rx - side * 40, y: ry + 140 }, h: 16, ms: 480 }];
    const step = (k: number) => {
      const hop = hops[k];
      if (!hop || !this.root) {
        if (this.root) done();
        return;
      }
      const from = { x: this.ball.x, y: this.ball.y };
      const s0 = this.ball.scale;
      const s1 = hop.to.y < ry + 40 ? 0.75 : 0.9; // smaller near the hoop: it is further away
      this.flight = this.scene.tweens.addCounter({
        from: 0, to: 1, duration: hop.ms, ease: 'Linear',
        onUpdate: (tw) => {
          const t = tw.getValue() ?? 0;
          this.ball.setPosition(from.x + (hop.to.x - from.x) * t, from.y + (hop.to.y - from.y) * t - hop.h * 4 * t * (1 - t));
          this.ball.setScale(s0 + (s1 - s0) * t);
        },
        onComplete: () => {
          if (hop.net) this.scene.tweens.add({ targets: this.net, scaleY: 1.25, duration: 90, yoyo: true });
          step(k + 1);
        },
      });
    };
    step(0);
  }

  // ------------------------------------------------------------------ drawing
  private draw(): void {
    const s = this.scene;
    const { width, height } = viewSize(s);
    const cx = width / 2;
    const shade = s.add.rectangle(0, 0, width, height, 0x000000, 0.6).setOrigin(0, 0).setInteractive();
    shade.on('pointerdown', () => {
      if (this.game && this.game.phase === 'aim') this.press('shoot');
    });
    this.root = s.add.container(0, 0, [shade]).setDepth(300);
    const cw = Math.min(width - 16, 600);
    const left = cx - cw / 2;
    const right = cx + cw / 2;

    // the half court: asphalt, curb, the key and its circle, the three-point arc
    this.add(s.add.rectangle(cx, height / 2, cw, height - 12, ASPHALT).setStrokeStyle(6, CURB));
    const g = s.add.graphics();
    g.lineStyle(3, LINE, 1);
    g.strokeRect(cx - 52, 64, 104, 150);
    g.beginPath();
    g.arc(cx, 214, 52, 0, Math.PI, false);
    g.strokePath();
    g.beginPath();
    g.arc(cx, 64, 170, 0.15, Math.PI - 0.15, false);
    g.strokePath();
    this.add(g);

    this.floor = s.add.graphics();
    this.add(this.floor);

    // backboard, rim and net
    this.add(s.add.rectangle(cx, 46, 8, 30, 0x3c3e44));
    this.add(s.add.rectangle(cx, 36, 104, 56, 0xffffff).setStrokeStyle(3, 0x3c3e44));
    this.add(s.add.rectangle(cx, 46, 34, 24).setStrokeStyle(3, 0xdc4632));
    this.rim = { x: cx, y: HOOP_Y };
    this.ball = s.add.circle(cx, height / 2, 9, ORANGE).setStrokeStyle(2, 0x783c14);
    this.add(this.ball);
    this.net = s.add.graphics({ x: cx, y: this.rim.y });
    this.net.lineStyle(1.5, 0xf2f2f2, 1);
    for (let x = -14; x <= 14; x += 7) this.net.lineBetween(x, 2, x * 0.6, 22);
    this.net.lineBetween(-12, 12, 12, 12);
    this.add(this.net);
    this.add(s.add.ellipse(this.rim.x, this.rim.y, 36, 10).setStrokeStyle(3, 0xec6e28));

    // the shooter (back to us, facing the hoop) and the friend who hangs out at the court
    this.shooter = s.add.sprite(cx, height - 40, family.twins[0]!.sprite, FACING_UP).setOrigin(0.5, 1);
    this.add(this.shooter);
    this.root.bringToTop(this.ball);
    const pal = family.friend3.sprite;
    this.friend = s.textures.exists(pal) ? s.add.sprite(right - 64, height - 110, pal, 0).setOrigin(0.5, 1) : undefined;
    if (this.friend) {
      this.add(this.friend);
      this.add(s.add.text(this.friend.x, this.friend.y + 4, family.friend3.name, {
        fontFamily: FONT, fontSize: '11px', color: '#ffffff', fontStyle: 'bold',
      }).setOrigin(0.5, 0).setStroke('#000000', 3));
    }

    // the power meter along the bottom: green is a basket, gold is "so close" (toSpot draws them)
    const mw = 220;
    this.meter = { left: cx - 130 - mw / 2, width: mw, y: height - 30 };
    const m = this.meter;
    this.add(s.add.rectangle(m.left - 4, m.y, mw + 8, 22, 0x1d1b2e).setOrigin(0, 0.5).setStrokeStyle(2, 0xffffff));
    this.add(s.add.rectangle(m.left, m.y, mw, 14, 0x4a4d6a).setOrigin(0, 0.5));
    this.zones = s.add.graphics();
    this.add(this.zones);
    this.add(s.add.text(m.left - 10, m.y, 'Power', { fontFamily: FONT, fontSize: '12px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(1, 0.5).setStroke('#000000', 3));
    this.marker = s.add.triangle(m.left, m.y - 15, -7, -6, 7, -6, 0, 6, 0xffffff).setStrokeStyle(2, 0x000000);
    this.add(this.marker);

    // words: whose turn, and what the last shot did
    this.status = s.add.text(m.left + mw / 2, height - 54, '', {
      fontFamily: FONT, fontSize: '14px', color: '#ffffff', fontStyle: 'bold', align: 'center', backgroundColor: '#1d1b2ecc',
      padding: { x: 8, y: 4 },
    }).setOrigin(0.5, 1);
    this.add(this.status);
    this.word = s.add.text(cx, 128, '', { fontFamily: FONT, fontSize: '26px', color: '#ffd166', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000000', 5).setAlpha(0);
    this.add(this.word);

    this.board = s.add.container(left + 14, 14);
    this.add(this.board);
    this.shootButton = this.button(right - 64, height - 40, 104, 'Shoot!', () => this.press('shoot'), true);
    this.add(this.shootButton);
    this.add(this.button(right - 50, 30, 80, 'Done', () => this.press('quit')));
  }

  /** The scoreboard: each shooter's name, points, and a dot per shot (orange in, grey out, dim still to come; the last is the gold ball). */
  private drawBoard(): void {
    const g = this.game!;
    const s = this.scene;
    this.board.removeAll(true);
    const w = 196;
    const h = 14 + g.shooters.length * 24;
    this.board.add(s.add.rectangle(0, 0, w, h, 0x1d1b2e, 0.85).setOrigin(0, 0).setStrokeStyle(2, 0xf4e9c8));
    this.names.forEach((n, i) => {
      const y = 19 + i * 24;
      const on = i === g.turn && g.phase !== 'over';
      this.board.add(s.add.text(8, y, `${n} ${g.scores[i]}`, {
        fontFamily: FONT, fontSize: '13px', color: on ? '#ffd166' : '#ffffff', fontStyle: 'bold',
      }).setOrigin(0, 0.5));
      for (let k = 0; k < SHOTS_PER_TURN; k++) {
        const r = g.shots[i]![k];
        const gold = SPOTS[k]!.points > 1;
        const dot = s.add.circle(108 + k * 18, y, 6, r ? (isBasket(r) ? (gold ? GOLD_BALL : ORANGE) : 0x777a88) : 0x33354f);
        dot.setStrokeStyle(gold ? 2 : 1.5, gold ? GOLD : r ? 0xffffff : 0x55587a);
        this.board.add(dot);
      }
    });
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
