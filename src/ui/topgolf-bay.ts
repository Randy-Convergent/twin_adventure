import * as Phaser from 'phaser';
import { FONT } from '../config';
import type { RoundScore } from '../services/bests';
import { difficultyOf } from '../services/difficulty';
import { bus } from '../services/event-bus';
import { family } from '../services/family';
import type { Point } from '../services/golf';
import {
  AIM_SPEED, AIM_STEP, BALLS_PER_SET, FIELD_END, FIELD_TOP, MAX_CARRY, RINGS, SETS, STRAIGHT, TARGETS, TopgolfGame, aimAt, ballWords, crossed,
  infoFor, land, makeCamera, perfectRound, points, powerAt, powerFor, roundMessage, sizeOf, steer, targetSpot, topgolfKey, windWords, type Ball,
  type Camera, type TopgolfInput,
} from '../services/topgolf';
import { RoundKeeper, showBest } from './best-score';
import { ChoiceButtons } from './choice-buttons';
import { viewSize } from './view';

const BTN = 0x3f7ac8;
const BTN_IDLE = 0x2a2d4a;
const GOLD = 0xffd166;
const PANEL = 0x1d1b2e;
const CREAM = 0xf4e9c8;
/** Buttons are 44 points tall, the touch size Apple recommends. */
const BTN_H = 44;
/** The walking sheets: frame 9 is standing with their back to us, frame 0 facing us. */
const FACING_UP = 9;
const FACING_DOWN = 0;
/** The bay's floor starts this far up from the bottom (points); taps above it aim. */
const FLOOR = 62;

/** What a moment at Topgolf sounds like (the audio director listens for 'topgolf-shot'). */
export type TopgolfSound = 'hit' | 'target' | 'bullseye' | 'miss';

/**
 * The night out at Topgolf on screen: the bay upstairs, the dark field with its glowing targets,
 * and a scoreboard. The rules, and the camera's perspective, are in services/topgolf.ts.
 *
 * Phaser ideas used here (the same build as the archery range, ui/archery-range.ts):
 *  - Everything sits in one Container at a high depth in the HUD scene, built when the game opens
 *    and destroyed when it closes. A full-screen interactive rectangle at the back takes taps: while
 *    aiming, a tap or a drag on the field turns the aim there; while the meter runs, a tap anywhere swings.
 *  - The field is flat Graphics made to look deep: every corner goes through camera.toScreen(), and a
 *    round target is a ring of points sent through it, so it comes out as a squashed circle.
 *  - Things that never change are drawn once. The gold target, the aim line and the lights that run
 *    around a target after a hit each have a small Graphics of their own that is cleared and redrawn.
 *  - The ball flies with a "counter" tween (Phaser counts 0 to 1 and calls onUpdate each frame): the
 *    camera gives its place and size on the field, and an arc lifts it above its shadow.
 */
export class TopgolfBay {
  private root?: Phaser.GameObjects.Container;
  private game?: TopgolfGame;
  private names: string[] = [];
  private clock = 0;
  /** Runs all the time, for the lights. */
  private glow = 0;
  /** -1, 0 or 1 while Left or Right is held. */
  private turning = 0;
  private aim = STRAIGHT;
  private camera!: Camera;
  private floorY = 0;
  private gold!: Phaser.GameObjects.Graphics;
  private flash!: Phaser.GameObjects.Graphics;
  private aimLine!: Phaser.GameObjects.Graphics;
  private trail!: Phaser.GameObjects.Graphics;
  private marks!: Phaser.GameObjects.Container;
  private ball!: Phaser.GameObjects.Arc;
  private shadow!: Phaser.GameObjects.Ellipse;
  private golfer!: Phaser.GameObjects.Sprite;
  private club!: Phaser.GameObjects.Graphics;
  private dad?: Phaser.GameObjects.Sprite;
  private buddy?: Phaser.GameObjects.Sprite;
  private board!: Phaser.GameObjects.Container;
  private status!: Phaser.GameObjects.Text;
  private info!: Phaser.GameObjects.Text;
  private wind!: Phaser.GameObjects.Text;
  private word!: Phaser.GameObjects.Text;
  private meter!: { left: number; width: number; y: number };
  private zones!: Phaser.GameObjects.Graphics;
  private marker!: Phaser.GameObjects.Triangle;
  private swingButton!: Phaser.GameObjects.Container;
  private swingLabel!: Phaser.GameObjects.Text;
  private steerButtons: Phaser.GameObjects.Container[] = [];
  private endPanel?: Phaser.GameObjects.Container;
  /** The end panel's buttons, while it is up: the HUD scene sends keys and controllers to them. */
  choices?: ChoiceButtons;
  private readonly best = new RoundKeeper('topgolf');
  private flight?: Phaser.Tweens.Tween;
  private lights?: Phaser.Tweens.Tween;

  constructor(
    private readonly scene: Phaser.Scene,
    /** Called once the game closes, so the scene can hand the world back. */
    private readonly onClose: () => void,
    /** 'Level' on the end panel: pick how hard it is, then play again. */
    private readonly pickLevel: () => void,
  ) {
    scene.input.keyboard?.on('keyup', (e: KeyboardEvent) => {
      const i = topgolfKey(e.key);
      if ((i === 'left' && this.turning < 0) || (i === 'right' && this.turning > 0)) this.turning = 0;
    });
  }

  get isOpen(): boolean {
    return !!this.root;
  }

  /** Open with these twins (0 or 1) hitting, in this order. */
  open(players: number[]): void {
    if (this.root) return;
    this.game = new TopgolfGame(players, difficultyOf('topgolf'));
    this.names = players.map((i) => family.twins[i]!.name);
    this.turning = 0;
    this.draw();
    this.startBall();
  }

  private scores(): RoundScore[] {
    const g = this.game!;
    return g.players.map((who, i) => ({ who, score: g.scores[i] }));
  }

  close(): void {
    if (!this.root) return;
    this.best.reset(this.game!.roundOver ? this.scores() : undefined);
    this.flight?.stop();
    this.lights?.stop();
    this.flight = this.lights = undefined;
    // stop every tween on the bay's pictures first: a tween that finishes after its picture is gone
    // would touch a destroyed object
    this.scene.tweens.killTweensOf([...this.root.getAll(), ...this.marks.getAll()]);
    this.root.destroy();
    this.root = undefined;
    this.endPanel = undefined;
    this.choices = undefined;
    this.game = undefined;
    this.dad = this.buddy = undefined;
    this.turning = 0;
    this.onClose();
  }

  /** Keyboard control while open. Returns true when the key was used. */
  key(e: KeyboardEvent): boolean {
    const i = topgolfKey(e.key);
    if (!this.root || !i) return false;
    if (e.repeat) return true; // holding a key doesn't keep the aim and swing at once
    this.press(i);
    if (i === 'left' || i === 'right') this.turning = i === 'left' ? -1 : 1; // held: tick() goes on turning, until keyup
    return true;
  }

  /** Held steering from a controller's d-pad or stick (-1, 0 or 1), every frame. */
  hold(dir: number): void {
    if (this.root) this.turning = Math.sign(dir);
  }

  /** A press from a key, a controller button or the screen. Shoot keeps the aim, then swings, and means "Play again" once a round is over. */
  press(i: TopgolfInput): void {
    const g = this.game;
    if (!this.root || !g) return;
    if (i === 'quit') this.close();
    else if (i === 'left' || i === 'right') this.turn(i === 'left' ? -AIM_STEP : AIM_STEP);
    else if (g.phase === 'over') this.playAgain();
    else if (g.phase === 'aim') this.keepAim();
    else if (g.phase === 'power') this.swing();
  }

  /** Every frame from the HUD scene: the lights, the aim while Left or Right is held, and the power meter. */
  tick(deltaMs: number): void {
    const g = this.game;
    if (!this.root || !g) return;
    this.glow += deltaMs;
    this.drawGold();
    if (g.phase === 'aim' && this.turning) this.turn((this.turning * AIM_SPEED * deltaMs) / 1000);
    else if (g.phase === 'power') {
      this.clock += deltaMs;
      this.marker.x = this.meter.left + powerAt(this.clock, g.difficulty) * this.meter.width;
    }
  }

  // ------------------------------------------------------------------ play
  private startBall(): void {
    const g = this.game!;
    this.clock = 0;
    this.marker.x = this.meter.left;
    const who = g.player;
    if (this.scene.textures.exists(family.twins[who]!.sprite)) this.golfer.setTexture(family.twins[who]!.sprite, FACING_UP);
    const other = family.twins[1 - who];
    if (this.buddy && other && this.scene.textures.exists(other.sprite)) this.buddy.setTexture(other.sprite, FACING_DOWN);
    const at = this.camera.toScreen({ x: 0, y: 0 });
    this.ball.setPosition(at.x, at.y).setScale(1).setAlpha(1).setVisible(true);
    this.shadow.setPosition(at.x, at.y + 2).setScale(1).setVisible(true);
    this.club.setAngle(0);
    this.showControls(true);
    this.wind.setText(windWords(g.wind));
    this.drawBoard();
    this.drawAim();
  }

  private turn(by: number): void {
    if (this.game?.phase !== 'aim') return;
    this.aim = steer(this.aim, by);
    this.drawAim();
  }

  private keepAim(): void {
    this.game!.lockAim(this.aim);
    this.clock = 0;
    this.turning = 0;
    this.swingLabel.setText('Swing!');
    this.steerButtons.forEach((b) => b.setVisible(false));
    this.status.setText('Stop the arrow at the right color!');
  }

  private swing(): void {
    const g = this.game!;
    const b = g.swing(powerAt(this.clock, g.difficulty))!;
    this.showControls(false);
    this.aimLine.clear();
    this.scene.tweens.add({ targets: this.club, angle: { from: 70, to: -110 }, duration: 170, ease: 'Quad.In' });
    this.scene.tweens.add({ targets: this.golfer, angle: { from: 5, to: -4 }, duration: 170, yoyo: true, onComplete: () => this.golfer.setAngle(0) });
    bus.emit('topgolf-shot', 'hit' satisfies TopgolfSound);
    this.fly(b, () => this.afterBall(b));
  }

  private afterBall(b: Ball): void {
    const g = this.game!;
    bus.emit('topgolf-shot', (b.ring === 0 ? 'bullseye' : b.points ? 'target' : 'miss') satisfies TopgolfSound);
    this.word.setText(ballWords(b)).setColor(b.gold || b.ring === 0 ? '#ffd166' : '#ffffff').setAlpha(1).setScale(0.6);
    this.scene.tweens.add({ targets: this.word, scale: 1, duration: 260, ease: 'Back.Out' });
    if (b.target !== undefined) this.runLights(b.target);
    if (b.ring === 0) {
      for (const who of [this.dad, this.buddy]) if (who) this.scene.tweens.add({ targets: who, y: who.y - 14, duration: 140, yoyo: true, repeat: 1, ease: 'Quad.Out' });
    }
    this.drawBoard();
    this.scene.time.delayedCall(b.points ? 1150 : 900, () => {
      if (!this.root || this.game !== g) return;
      this.word.setAlpha(0);
      const newTurn = g.turnEnding;
      const set = g.set;
      g.landed();
      if (g.phase === 'over') return this.showEnd();
      if (newTurn) {
        this.marks.removeAll(true); // a clear field for the next five
        this.aim = STRAIGHT;
      }
      this.startBall();
      if (g.set !== set) this.say('Last five! Gold is worth double!');
    });
  }

  /** Words that fade by themselves while the game goes on. */
  private say(text: string): void {
    this.word.setText(text).setColor('#ffd166').setAlpha(1).setScale(0.6);
    this.scene.tweens.add({ targets: this.word, scale: 1, duration: 260, ease: 'Back.Out' });
    this.scene.tweens.add({ targets: this.word, alpha: 0, delay: 1700, duration: 300 });
  }

  private playAgain(): void {
    this.best.reset();
    this.game!.again(difficultyOf('topgolf'));
    this.endPanel?.destroy();
    this.endPanel = undefined;
    this.choices = undefined;
    this.marks.removeAll(true);
    this.aim = STRAIGHT;
    this.turning = 0;
    this.drawTargets(); // another level has other sizes
    this.startBall();
  }

  private showEnd(): void {
    const g = this.game!;
    bus.emit('topgolf-over');
    this.showControls(false);
    this.scene.tweens.killTweensOf(this.word);
    this.word.setAlpha(0);
    this.ball.setVisible(false);
    this.shadow.setVisible(false);
    this.aimLine.clear();
    const s = this.scene;
    const { width, height } = viewSize(s);
    const panel = s.add.container(width / 2, height / 2 - 10);
    // it takes taps itself, so one beside its buttons does nothing to the field behind it
    panel.add(s.add.rectangle(0, 0, 400, 150, PANEL, 0.95).setStrokeStyle(3, CREAM).setInteractive());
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
    showBest(s, panel, { game: 'topgolf', bests: this.best.keep(this.scores()), height: 150, won: perfectRound(g) });
    this.endPanel = panel;
    this.root!.add(panel);
  }

  /** The buttons and the line at the top are put away while a ball flies and when a round is over. */
  private showControls(on: boolean): void {
    for (const o of [this.swingButton, this.status, this.info, this.wind, ...this.steerButtons]) o.setVisible(on);
    if (!on) return;
    const g = this.game!;
    const two = g.players.length > 1;
    this.swingLabel.setText('Aim it!');
    this.status.setText(`${two ? `${this.names[g.turn]}'s turn · ` : ''}${g.gold === undefined ? 'Pick a target!' : 'Go for the gold!'}`);
  }

  // ------------------------------------------------------------------ the ball's flight
  private fly(b: Ball, done: () => void): void {
    // the ball starts straight along the aim and the wind bends it on the way, a little more all the time
    const { aim, wind } = this.game!;
    const power = -b.landed.y / (MAX_CARRY * Math.sin(-aim));
    const lift = 10 + 34 * power; // yards, at the top of its arc
    const trail: Point[] = [];
    this.flight = this.scene.tweens.addCounter({
      from: 0, to: 1, duration: 350 + 1050 * power, ease: 'Sine.Out',
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 0;
        const p = land(aim, power * t, wind * t);
        const ground = this.camera.toScreen(p);
        const big = Math.max(0.5, this.camera.scaleAt(p.y) / this.camera.scaleAt(0));
        const at = { x: ground.x, y: ground.y - lift * 4 * t * (1 - t) * this.camera.scaleAt(p.y) * 0.8 };
        this.shadow.setPosition(ground.x, ground.y + 1).setScale(big);
        this.ball.setPosition(at.x, at.y).setScale(big);
        trail.push(at);
        this.trail.clear();
        trail.slice(-14).forEach((q, i, all) => {
          if (i) this.trail.lineStyle(3 * big, 0xffffff, (0.5 * i) / all.length).lineBetween(all[i - 1]!.x, all[i - 1]!.y, q.x, q.y);
        });
      },
      onComplete: () => {
        this.trail.clear();
        this.shadow.setVisible(false);
        const to = this.camera.toScreen(b.landed);
        if (b.target === undefined) this.marks.add(this.scene.add.circle(to.x, to.y, 2, 0xffffff, 0.8));
        else {
          // the targets are bowls: the ball rolls down to the hole in the middle
          const hole = this.camera.toScreen(targetSpot(b.target));
          this.scene.tweens.add({ targets: this.ball, x: hole.x, y: hole.y, scale: 0.2, alpha: 0, duration: 420, ease: 'Quad.In' });
        }
        done();
      },
    });
  }

  /** After a hit, rings of light run out from the middle of the target. */
  private runLights(i: number): void {
    this.lights?.stop();
    const t = TARGETS[i]!;
    this.lights = this.scene.tweens.addCounter({
      from: 0, to: 1, duration: 1000,
      onUpdate: (tw) => {
        const at = tw.getValue() ?? 0;
        this.flash.clear();
        for (let k = 0; k < 3; k++) {
          const share = (at * 2 + k / 3) % 1;
          this.flash.lineStyle(3, k % 2 ? 0xffffff : t.color, (1 - at) * 0.95).strokePoints(this.circle(i, share * 1.25), true, true);
        }
      },
      onComplete: () => this.flash.clear(),
    });
  }

  // ------------------------------------------------------------------ drawing the field
  /** A target's outline at this share of its size, seen from the bay. */
  private circle(i: number, share: number): Phaser.Math.Vector2[] {
    const c = targetSpot(i);
    const r = sizeOf(i, this.game!.difficulty) * share;
    return Array.from({ length: 40 }, (_, k) => {
      const a = (k / 40) * Math.PI * 2;
      const p = this.camera.toScreen({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r });
      return new Phaser.Math.Vector2(p.x, p.y);
    });
  }

  private targets!: Phaser.GameObjects.Container;

  /** The five targets with their glow and rings, and a little sign with what each is worth. */
  private drawTargets(): void {
    const s = this.scene;
    this.targets.removeAll(true);
    const g = s.add.graphics();
    this.targets.add(g);
    TARGETS.forEach((t, i) => {
      for (const [share, alpha] of [[1.5, 0.06], [1.32, 0.08], [1.16, 0.12]] as const) g.fillStyle(t.color, alpha).fillPoints(this.circle(i, share), true);
      [...RINGS].reverse().forEach((ring, k) => {
        g.fillStyle(0x0d1626, 1).fillPoints(this.circle(i, ring.reach), true);
        g.fillStyle(t.color, [0.35, 0.6, 1][k]!).fillPoints(this.circle(i, ring.reach), true);
        g.lineStyle(1.5, k === 2 ? 0xffffff : t.color, 1).strokePoints(this.circle(i, ring.reach), true, true);
      });
    });
    TARGETS.forEach((t, i) => {
      const c = targetSpot(i);
      const top = this.camera.toScreen({ x: c.x, y: c.y - sizeOf(i, this.game!.difficulty) });
      this.targets.add(s.add.rectangle(top.x, top.y - 9, 20, 14, 0x0d1626, 0.9).setStrokeStyle(1.5, t.color));
      this.targets.add(s.add.text(top.x, top.y - 9, `${t.points}`, { fontFamily: FONT, fontSize: '11px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5));
    });
  }

  /** The gold target's bright, beating rim, and its "x2". Redrawn every frame. */
  private drawGold(): void {
    const g = this.game!;
    this.gold.clear();
    const i = g.phase === 'over' ? undefined : g.phase === 'flying' ? this.flyingGold : (this.flyingGold = g.gold);
    this.goldSign.setVisible(i !== undefined);
    if (i === undefined) return;
    const beat = 0.5 + 0.5 * Math.sin(this.glow / 160);
    this.gold.fillStyle(GOLD, 0.35 + 0.3 * beat).fillPoints(this.circle(i, 1), true);
    this.gold.lineStyle(3 + 2 * beat, GOLD, 1).strokePoints(this.circle(i, 1.08), true, true);
    const c = targetSpot(i);
    const edge = this.camera.toScreen({ x: c.x + sizeOf(i, g.difficulty) * 1.1, y: c.y });
    this.goldSign.setPosition(edge.x + 4, edge.y);
  }
  private flyingGold?: number;
  private goldSign!: Phaser.GameObjects.Text;

  /** Dots from the mat along the aim, what it points at, and the meter's colors. */
  private drawAim(): void {
    const g = this.game!;
    this.aimLine.clear();
    for (let d = 14; d <= MAX_CARRY; d += 7) {
      const p = this.camera.toScreen(land(this.aim, d / MAX_CARRY));
      const big = this.camera.scaleAt(-d) / this.camera.scaleAt(0);
      this.aimLine.fillStyle(0xffffff, 0.9).fillCircle(p.x, p.y, 0.7 + 1.8 * big);
    }
    const over = crossed(this.aim, g.difficulty);
    const pick = g.gold !== undefined && over.includes(g.gold) ? g.gold : over[over.length - 1];
    this.info.setText(pick === undefined ? '' : infoFor(pick, pick === g.gold)).setVisible(pick !== undefined);
    // each target's color on the meter, at the power that reaches it; taller for the ones the line goes over
    const m = this.meter;
    this.zones.clear();
    TARGETS.forEach((t, i) => {
      const half = (sizeOf(i, g.difficulty) / MAX_CARRY) * m.width;
      const x = m.left + powerFor(i) * m.width;
      const on = over.includes(i);
      const h = on ? 16 : 8;
      const color = i === g.gold ? GOLD : t.color;
      this.zones.fillStyle(color, on ? 0.6 : 0.3).fillRect(x - half, m.y - h / 2, half * 2, h);
      this.zones.fillStyle(color, on ? 1 : 0.6).fillRect(x - half * RINGS[0].reach, m.y - h / 2, half * 2 * RINGS[0].reach, h);
    });
  }

  private draw(): void {
    const s = this.scene;
    const { width, height } = viewSize(s);
    const cx = width / 2;
    this.camera = makeCamera(width, height);
    this.floorY = height - FLOOR;
    const back = s.add.rectangle(0, 0, width, height, 0x0a1022).setOrigin(0, 0).setInteractive();
    const point = (p: Phaser.Input.Pointer) => {
      // the HUD's camera is zoomed: worldX and worldY are the pointer's place in the camera's own points
      if (this.game?.phase !== 'aim' || p.worldY > this.floorY || p.worldY < FIELD_TOP) return;
      this.aim = aimAt(this.camera.toField({ x: p.worldX, y: p.worldY }));
      this.drawAim();
    };
    back.on('pointerdown', (p: Phaser.Input.Pointer) => (this.game?.phase === 'power' ? this.press('shoot') : point(p)));
    back.on('pointermove', (p: Phaser.Input.Pointer) => p.isDown && point(p));
    this.root = s.add.container(0, 0, [back]).setDepth(300);

    this.drawNight(width);
    this.targets = s.add.container(0, 0);
    this.add(this.targets);
    this.drawTargets();
    this.gold = this.graphics();
    this.goldSign = s.add.text(0, 0, 'x2', { fontFamily: FONT, fontSize: '15px', color: '#ffd166', fontStyle: 'bold' }).setOrigin(0, 0.5).setStroke('#000000', 4).setVisible(false);
    this.add(this.goldSign);
    this.flash = this.graphics();
    this.marks = s.add.container(0, 0);
    this.add(this.marks);
    this.drawBay(width, height);
    this.aimLine = this.graphics();
    this.drawPeople(cx, height);
    this.trail = this.graphics();
    this.shadow = s.add.ellipse(0, 0, 9, 4, 0x000000, 0.4);
    this.add(this.shadow);
    this.ball = s.add.circle(0, 0, 4, 0xffffff).setStrokeStyle(1, 0x333333);
    this.add(this.ball);

    // words: the line at the top, what the aim points at, the wind, and what the last ball did
    const label = (y: number, color: string) => {
      const t = s.add.text(cx + 40, y, '', {
        fontFamily: FONT, fontSize: '13px', color, fontStyle: 'bold', align: 'center', backgroundColor: '#1d1b2ecc', padding: { x: 8, y: 3 },
      }).setOrigin(0.5);
      this.add(t);
      return t;
    };
    this.status = label(20, '#ffffff');
    this.info = label(44, '#ffd166');
    this.wind = s.add.text(width - 14, 66, '', { fontFamily: FONT, fontSize: '14px', color: '#9fe3ff', fontStyle: 'bold' }).setOrigin(1, 0.5).setStroke('#000000', 4);
    this.add(this.wind);
    this.word = s.add.text(cx, this.floorY - 62, '', { fontFamily: FONT, fontSize: '22px', color: '#ffd166', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000000', 5).setAlpha(0);

    this.board = s.add.container(10, 10);
    this.add(this.board);
    this.drawMeter(width, height);
    this.drawButtons(width, height);
    this.add(this.word);
  }

  /** The sky, the trees, the net at the far end, and the dark field with a stripe every 25 yards. */
  private drawNight(width: number): void {
    const s = this.scene;
    const g = this.graphics();
    const far = this.camera.toScreen({ x: 0, y: -FIELD_END }).y;
    g.fillGradientStyle(0x0a1030, 0x0a1030, 0x3a2f63, 0x3a2f63, 1).fillRect(0, 0, width, far);
    for (let k = 0; k < 46; k++) g.fillStyle(0xffffff, 0.35 + ((k * 37) % 60) / 100).fillRect((k * 197) % width, 4 + ((k * 53) % 46), k % 5 ? 1.5 : 2, k % 5 ? 1.5 : 2);
    g.fillStyle(0xfff3c4, 1).fillCircle(width - 130, 26, 9);
    g.fillStyle(0x131a33, 1);
    for (let x = -10; x < width; x += 17) g.fillTriangle(x, far, x + 13, far - 14 - ((x * 7) % 9 + 9) % 9, x + 26, far);
    // the net, on tall poles
    g.lineStyle(1, 0xffffff, 0.1);
    for (let x = 0; x < width; x += 8) g.lineBetween(x, 34, x, far);
    for (let y = 34; y < far; y += 8) g.lineBetween(0, y, width, y);
    g.lineStyle(3, 0x7d86a8, 1);
    for (let k = 0; k <= 8; k++) g.lineBetween((k * width) / 8, 30, (k * width) / 8, far + 2);
    // the field, in stripes that get thinner with distance
    for (let d = FIELD_END; d > -40; d -= 20) {
      const top = this.camera.toScreen({ x: 0, y: -d }).y;
      const bottom = d <= -20 ? this.floorY : this.camera.toScreen({ x: 0, y: Math.min(40, 20 - d) }).y;
      g.fillStyle((d / 20) % 2 ? 0x17402f : 0x1b4a36, 1).fillRect(0, top, width, Math.max(1, bottom - top));
    }
    for (const yards of [50, 100, 150, 200]) {
      const y = this.camera.toScreen({ x: 0, y: -yards }).y;
      g.lineStyle(1, 0xffffff, 0.22).lineBetween(0, y, width, y);
      this.add(s.add.text(width - 6, y, `${yards}`, { fontFamily: FONT, fontSize: '10px', color: '#cfe8ff' }).setOrigin(1, 1).setAlpha(0.8));
    }
  }

  /** The bay upstairs: its floor with a strip of light along the edge, the mat, a sofa and a table with snacks, and lamps on a string. */
  private drawBay(width: number, height: number): void {
    const g = this.graphics();
    const cx = width / 2;
    const y = this.floorY;
    g.fillStyle(0x2b2f45, 1).fillRect(0, y, width, FLOOR);
    g.fillStyle(0x353a55, 1).fillRect(0, y, width, 8);
    g.fillStyle(0x59d3ff, 0.25).fillRect(0, y - 5, width, 5);
    g.fillStyle(0x59d3ff, 1).fillRect(0, y - 1, width, 2);
    // the mat
    g.fillStyle(0x2f8f4e, 1).fillPoints([[-78, height - 6], [-64, y + 12], [44, y + 12], [58, height - 6]].map(([x, yy]) => new Phaser.Math.Vector2(cx + x!, yy!)), true);
    g.lineStyle(2, 0xffffff, 0.5).lineBetween(cx + 22, y + 16, cx + 32, height - 10);
    // lamps on a string across the top of the bay
    g.lineStyle(1.5, 0x10142a, 1);
    const lamp = (x: number) => 62 + 9 * Math.sin((x / 80) * Math.PI) ** 2;
    for (let x = 0; x < width; x += 8) g.lineBetween(x, lamp(x), x + 8, lamp(x + 8));
    for (let x = 20; x < width; x += 40) {
      g.fillStyle(0xffe08a, 0.2).fillCircle(x, lamp(x) + 4, 7);
      g.fillStyle(0xffe9ad, 1).fillCircle(x, lamp(x) + 4, 3);
    }
  }

  /** The golfer on the mat with her back to us, and Dad and the other twin watching (their drawn art, as it is). */
  private drawPeople(cx: number, height: number): void {
    const s = this.scene;
    const { textures } = s;
    if (textures.exists(family.parent.sprite)) {
      this.dad = s.add.sprite(cx - 172, height - 12, family.parent.sprite, FACING_DOWN).setOrigin(0.5, 1).setScale(0.78);
      this.add(this.dad);
    }
    const other = family.twins[1]!;
    if (textures.exists(other.sprite)) {
      this.buddy = s.add.sprite(cx - 126, height - 8, other.sprite, FACING_DOWN).setOrigin(0.5, 1).setScale(0.68);
      this.add(this.buddy);
    }
    this.golfer = s.add.sprite(cx - 26, height - 12, family.twins[0]!.sprite, FACING_UP).setOrigin(0.5, 1).setScale(0.78);
    this.club = s.add.graphics({ x: cx - 14, y: height - 40 });
    this.club.lineStyle(2.5, 0xd6dbe8, 1).lineBetween(0, 0, 11, 17);
    this.club.fillStyle(0x8f97b0, 1).fillRoundedRect(8, 15, 8, 4, 1);
    this.add(this.club);
    this.add(this.golfer);
  }

  private drawMeter(width: number, height: number): void {
    const s = this.scene;
    const w = 176;
    this.meter = { left: width - w - 14, width: w, y: height - 74 };
    const m = this.meter;
    this.add(s.add.rectangle(m.left - 6, m.y + 1, w + 12, 40, PANEL, 0.92).setOrigin(0, 0.5).setStrokeStyle(2, CREAM));
    this.add(s.add.rectangle(m.left, m.y, w, 10, 0x0d1020).setOrigin(0, 0.5));
    this.zones = this.graphics();
    this.marker = s.add.triangle(m.left, m.y - 12, -6, -5, 6, -5, 0, 5, 0xffffff).setOrigin(0, 0).setStrokeStyle(2, 0x000000);
    this.add(this.marker);
    this.add(s.add.text(m.left, m.y + 9, 'Power', { fontFamily: FONT, fontSize: '9px', color: '#cfe8ff' }));
  }

  private drawButtons(width: number, height: number): void {
    const y = height - 27;
    const arrow = (x: number, label: string, dir: number) => {
      const b = this.button(x, y, 48, label, () => {
        this.turn(dir * AIM_STEP);
        this.turning = dir;
      });
      b.on('pointerup', () => (this.turning = 0));
      b.on('pointerout', () => (this.turning = 0));
      this.add(b);
      return b;
    };
    this.steerButtons = [arrow(32, '◀', -1), arrow(88, '▶', 1)];
    this.swingButton = this.button(width - 102, y, 176, 'Aim it!', () => this.press('shoot'), true);
    this.swingLabel = this.swingButton.getAt(1) as Phaser.GameObjects.Text;
    this.add(this.swingButton);
    this.add(this.button(width - 48, 28, 80, 'Done', () => this.press('quit')));
  }

  /** The scoreboard: each twin's name and points, and a box for each of these five balls. */
  private drawBoard(): void {
    const g = this.game!;
    const s = this.scene;
    this.board.removeAll(true);
    this.board.add(s.add.rectangle(0, 0, 214, 14 + g.players.length * 22, PANEL, 0.9).setOrigin(0, 0).setStrokeStyle(2, CREAM));
    this.names.forEach((n, i) => {
      const y = 18 + i * 22;
      const on = i === g.turn && g.phase !== 'over';
      this.board.add(s.add.text(8, y, `${n} ${g.scores[i]}`, { fontFamily: FONT, fontSize: '13px', color: on ? '#ffd166' : '#ffffff', fontStyle: 'bold' }).setOrigin(0, 0.5));
      for (let k = 0; k < BALLS_PER_SET; k++) {
        const b = g.balls[i]![g.set * BALLS_PER_SET + k];
        const x = 114 + k * 21;
        const color = !b ? 0x33354f : b.gold ? GOLD : b.target === undefined ? 0x777a88 : TARGETS[b.target]!.color;
        this.board.add(s.add.rectangle(x, y, 19, 17, color).setStrokeStyle(1.5, b ? 0xffffff : g.set === SETS - 1 ? GOLD : 0x55587a));
        if (b) this.board.add(s.add.text(x, y, `${b.points}`, { fontFamily: FONT, fontSize: '11px', color: '#1d1b2e', fontStyle: 'bold' }).setOrigin(0.5));
      }
    });
  }

  // ------------------------------------------------------------------ helpers
  private add(o: Phaser.GameObjects.GameObject): void {
    this.root?.add(o);
  }

  private graphics(): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    this.add(g);
    return g;
  }

  private button(x: number, y: number, w: number, label: string, run: () => void, primary = false): Phaser.GameObjects.Container {
    const bg = this.scene.add.rectangle(0, 0, w, BTN_H, primary ? BTN : BTN_IDLE).setStrokeStyle(3, primary ? GOLD : 0xffffff);
    const t = this.scene.add.text(0, 0, label, { fontFamily: FONT, fontSize: '16px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
    const box = this.scene.add.container(x, y, [bg, t]).setSize(w, BTN_H).setInteractive({ useHandCursor: true });
    box.on('pointerdown', run);
    return box;
  }
}
