import * as Phaser from 'phaser';
import { FONT, UI_ZOOM } from '../config';
import { bus } from '../services/event-bus';
import { family } from '../services/family';
import {
  AIM_STEP, BALLS_PER_TURN, CLUBS, CourseGame, FLAGS, RangeGame, courseMessage, distance, flagAt, golfKey, powerAt, rangeMessage,
  rangeWords, scoreName, shotWords, turnAim, type GolfInput, type Point, type RangeBall, type Shot,
} from '../services/golf';
import { COURSE_NAME, HOLES } from '../services/golf-holes';
import { keepBest, keepRound, keptRound } from '../services/golf-round';
import { storage } from '../services/storage';
import { frameFor } from '../services/golf-view';
import { paintHole } from './golf-ground';
import { ChoiceButtons, type ChoiceButton } from './choice-buttons';
import { viewSize } from './view';

/** Which golf Dad takes the twins to. */
export type GolfMode = 'range' | 'course';

/** What a golf swing sounds like (the audio director listens for 'golf-shot'). */
export type GolfSound = 'hit' | 'holed' | 'flag' | 'splash';

const ROUGH = 0x4f8a3a;
const BTN = 0x3f7ac8;
const BTN_IDLE = 0x2a2d4a;
const GOLD = 0xffd166;
const PANEL = 0x1d1b2e;
/** Buttons are 44 points tall, the touch size Apple recommends. */
const BTN_H = 44;
/** The walking sheets: frame 0 is standing facing us. */
const FACING_DOWN = 0;
/** The range drawn as a hole: the mat at the bottom middle, the flags straight up from it (yards). */
const RANGE_W = 140;
const RANGE_H = 216;
const MAT = { x: RANGE_W / 2, y: RANGE_H - 10 };
/** The canvases the hole is painted on: the ground in view, and the little map of the whole hole. */
const GROUND_KEY = 'golf-ground';
const MAP_KEY = 'golf-map';
/** The course's logo (loaded in Boot), and its copies, one for each size it is shown at. */
const LOGO_KEY = 'golf-logo';
const BADGE_KEY = 'golf-badge-';
/** The little map's height in points. */
const MAP_H = 104;
/** How fast a held Left or Right turns the aim (radians a second). */
const TURN_SPEED = 0.9;

/**
 * Golf with Dad on screen: a hole (or the driving range) seen from above on the left, and on the
 * right the scoreboard, Dad and the golfer, the power meter and the buttons. Rules are in
 * services/golf.ts; the holes in services/golf-holes.ts.
 *
 * Phaser ideas used here (the same build as the archery range, ui/archery-range.ts):
 *  - Everything sits in one Container at a high depth in the HUD scene, built when the game opens
 *    and destroyed when it closes. A full-screen interactive rectangle at the back takes taps: a tap
 *    on the course keeps the aim, the next tap swings (the Swing button does the same).
 *  - The hole is painted on a CanvasTexture (a texture you draw on with the browser's own 2D canvas,
 *    see ui/golf-ground.ts) and shown as one Image. Before each swing it is painted again for the
 *    part of the hole in view (services/golf-view.ts), so the view moves up a long hole shot by shot
 *    and comes in close for a putt. A canvas also cuts off whatever is outside it, which a Graphics
 *    object does not.
 *  - The aim line and the power marker are redrawn every frame from tick(delta). A held Left or
 *    Right (the keys, the d-pad or the on-screen arrows) turns the aim smoothly.
 *  - The ball flies with a "counter" tween (0 to 1): it moves along the ground line while it is
 *    lifted on an arc and grows a little, and its shadow stays on the grass. Then a second tween
 *    rolls it to where it stops.
 *  - After each hole a scorecard comes up, a good place to stop. The round is kept after every swing
 *    (services/golf-round.ts), so Done never loses anything, and Dad asks next time whether to carry on.
 */
export class GolfCourse {
  private root?: Phaser.GameObjects.Container;
  private mode: GolfMode = 'course';
  private course?: CourseGame;
  private range?: RangeGame;
  private names: string[] = [];
  private clock = 0;
  /** -1, 0 or 1 while Left or Right is held (keys are tracked by keydown and keyup, buttons by touch). */
  private turning = 0;
  private aim = -Math.PI / 2;
  private view!: { x: number; y: number; w: number; h: number };
  private scale = 1;
  private origin = { x: 0, y: 0 };
  /** The ball is drawn a little bigger from close up. */
  private ballSize = 1;
  /** The little map of the whole hole, when only part of it is in view. */
  private map?: { x: number; y: number; scale: number };
  private ground!: Phaser.GameObjects.Container;
  private marks!: Phaser.GameObjects.Container;
  private aimLine!: Phaser.GameObjects.Graphics;
  private ball!: Phaser.GameObjects.Arc;
  private shadow!: Phaser.GameObjects.Ellipse;
  private golfer!: Phaser.GameObjects.Sprite;
  private dad?: Phaser.GameObjects.Sprite;
  private board!: Phaser.GameObjects.Container;
  private info!: Phaser.GameObjects.Text;
  private tip!: Phaser.GameObjects.Text;
  private status!: Phaser.GameObjects.Text;
  private word!: Phaser.GameObjects.Text;
  private meter!: { left: number; width: number; y: number };
  /** Marks on the power meter: the power that reaches the target (or each flag on the range). */
  private goals!: Phaser.GameObjects.Graphics;
  private marker!: Phaser.GameObjects.Triangle;
  private swingButton!: Phaser.GameObjects.Container;
  private swingLabel!: Phaser.GameObjects.Text;
  private steer: Phaser.GameObjects.Container[] = [];
  /** The card in front of the course: carry on?, the scorecard, or the end of a round. */
  private panel?: Phaser.GameObjects.Container;
  /** The card's buttons, while it is up: the HUD scene sends keys and controllers to them. */
  choices?: ChoiceButtons;
  private flight?: Phaser.Tweens.Tween;

  constructor(
    private readonly scene: Phaser.Scene,
    /** Called once golf closes, so the scene can hand the game back. */
    private readonly onClose: () => void,
  ) {
    scene.input.keyboard?.on('keyup', (e: KeyboardEvent) => {
      const i = golfKey(e.key);
      if ((i === 'left' && this.turning < 0) || (i === 'right' && this.turning > 0)) this.turning = 0;
    });
  }

  get isOpen(): boolean {
    return !!this.root;
  }

  /** The phase of whichever game is open (the e2e test reads it). */
  get phase(): string | undefined {
    return (this.course ?? this.range)?.phase;
  }

  /** Open with these twins (0 or 1) playing, in this order. */
  open(players: number[], mode: GolfMode = 'course'): void {
    if (this.root) return;
    this.mode = mode;
    const kept = mode === 'course' ? keptRound(storage(), players, HOLES) : undefined;
    this.course = mode === 'course' ? (kept ?? new CourseGame(players, HOLES)) : undefined;
    this.range = mode === 'range' ? new RangeGame(players) : undefined;
    this.names = (this.course?.players ?? players).map((i) => family.twins[i]!.name);
    this.turning = 0;
    this.draw();
    if (mode === 'range') this.drawRange();
    this.startSwing();
    if (kept) this.askCarryOn();
  }

  close(): void {
    if (!this.root) return;
    if (this.course) {
      const playing = this.course.phase !== 'over';
      this.course.landed(); // leaving while the ball is in the air: that swing still counts
      if (playing && this.course.phase === 'over') keepBest(storage(), this.course);
      this.keep();
    }
    this.flight?.stop();
    this.flight = undefined;
    // stop every tween on golf's pictures first: a tween that finishes after its picture is gone
    // would touch a destroyed object
    this.scene.tweens.killTweensOf(this.root.getAll());
    this.scene.tweens.killTweensOf([...this.ground.getAll(), ...this.marks.getAll()]);
    this.root.destroy();
    this.root = undefined;
    for (const key of [GROUND_KEY, MAP_KEY]) if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
    this.panel = undefined;
    this.choices = undefined;
    this.course = this.range = undefined;
    this.turning = 0;
    this.onClose();
  }

  /** Keyboard control while open. Returns true when the key was used. */
  key(e: KeyboardEvent): boolean {
    const i = golfKey(e.key);
    if (!this.root || !i) return false;
    if (i === 'left' || i === 'right') {
      // the first press turns a step; holding it turns smoothly (tick), until keyup
      if (!e.repeat) this.press(i);
      this.turning = i === 'left' ? -1 : 1;
      return true;
    }
    if (e.repeat) return true; // holding Space doesn't keep the aim and swing at once
    this.press(i);
    return true;
  }

  /** Held steering from a controller's d-pad or stick (-1, 0 or 1), every frame. */
  hold(dir: number): void {
    if (this.root) this.turning = Math.sign(dir);
  }

  /** A press from a key, a controller button or the screen. Shoot keeps the aim, then swings; while a card is up only quit works. */
  press(i: GolfInput): void {
    const g = this.course ?? this.range;
    if (!this.root || !g) return;
    if (i === 'quit') this.close();
    else if (this.panel) return;
    else if (i === 'left' || i === 'right') this.nudge(i === 'left' ? -1 : 1);
    else if (g.phase === 'aim') {
      g.lockAim(this.aim);
      this.clock = 0;
      this.turning = 0;
      this.swingLabel.setText('Swing!');
      this.steer.forEach((b) => b.setVisible(false));
      this.status.setText('Press again to swing!');
    } else if (g.phase === 'power') this.swing();
  }

  /** Every frame from the HUD scene: turn the aim while Left or Right is held, and run the power meter. */
  tick(deltaMs: number): void {
    const g = this.course ?? this.range;
    if (!this.root || !g) return;
    if (this.panel) return;
    if (g.phase === 'aim' && this.turning) {
      this.aim = turnAim(this.aim, (this.turning * TURN_SPEED * deltaMs) / 1000, g.baseAim);
      this.drawAim();
    } else if (g.phase === 'power') {
      this.clock += deltaMs;
      this.marker.x = this.meter.left + powerAt(this.clock) * this.meter.width;
      this.drawAim(powerAt(this.clock));
    }
  }

  private nudge(dir: number): void {
    const g = this.course ?? this.range;
    if (!g || g.phase !== 'aim' || this.panel) return;
    this.aim = turnAim(this.aim, dir * AIM_STEP, g.baseAim);
    this.drawAim();
  }

  // ------------------------------------------------------------------ play
  /** Ready for the next swing: on the course the view moves to where the ball is now. */
  private startSwing(): void {
    const g = this.course ?? this.range!;
    if (this.course) this.drawHole();
    this.aim = g.baseAim;
    this.clock = 0;
    this.marker.x = this.meter.left;
    const who = this.course ? this.course.player : this.range!.player;
    if (this.scene.textures.exists(family.twins[who]!.sprite)) this.golfer.setTexture(family.twins[who]!.sprite, FACING_DOWN);
    const at = this.ballPoint();
    this.ball.setPosition(at.x, at.y).setScale(this.ballSize).setVisible(true);
    this.shadow.setPosition(at.x, at.y + this.ballSize).setScale(this.ballSize).setVisible(true);
    this.swingLabel.setText('Aim it!');
    this.steer.forEach((b) => b.setVisible(true));
    const two = (this.course?.players ?? this.range!.players).length > 1;
    const name = this.names[this.course ? this.course.who : this.range!.turn];
    this.status.setVisible(true).setText(`${two ? `${name}'s turn · ` : ''}steer with ◀ ▶, then Aim it!`);
    this.swingButton.setVisible(true);
    this.drawInfo();
    this.drawBoard();
    this.drawGoals();
    this.drawAim();
  }

  private swing(): void {
    const power = powerAt(this.clock);
    this.swingButton.setVisible(false);
    this.status.setText('').setVisible(false); // an empty label would still show its dark background
    this.aimLine.clear();
    this.scene.tweens.add({ targets: this.golfer, angle: { from: -12, to: 10 }, duration: 160, yoyo: true });
    bus.emit('golf-shot', 'hit' satisfies GolfSound);
    if (this.course) {
      const g = this.course;
      const s = g.swing(power)!;
      this.flyShot(s, () => this.afterShot(s));
    } else {
      const g = this.range!;
      const b = g.swing(power)!;
      this.flyRange(b, () => this.afterRangeBall(b));
    }
  }

  private afterShot(s: Shot): void {
    const g = this.course!;
    const hole = g.current;
    let words = shotWords(s, hole, g.strokes);
    if (g.holeDone) {
      words = g.pickedUp ? 'Dad says: let\'s pick it up and go on!' : `${words}  ${scoreName(g.strokes, hole.par)}!`;
      bus.emit('golf-shot', (g.pickedUp ? 'hit' : 'holed') satisfies GolfSound);
      if (!g.pickedUp && this.dad) this.scene.tweens.add({ targets: this.dad, y: this.dad.y - 14, duration: 140, yoyo: true, repeat: 1 });
    } else if (s.penalty) bus.emit('golf-shot', 'splash' satisfies GolfSound);
    this.say(words, s.holed || s.gimme);
    this.drawBoard();
    this.drawInfo();
    this.scene.time.delayedCall(g.holeDone ? 1600 : 900, () => {
      if (!this.root || this.course !== g) return;
      this.word.setAlpha(0);
      const hole = g.hole;
      g.landed();
      this.keep();
      if (g.phase === 'over') this.showEnd();
      else {
        this.startSwing();
        if (g.hole !== hole) this.showCard(hole);
      }
    });
  }

  /** Save the round as it stands, so the twins can stop here and carry on another day. */
  private keep(): void {
    if (this.course) keepRound(storage(), this.course);
  }

  private afterRangeBall(b: RangeBall): void {
    const g = this.range!;
    if (b.points) bus.emit('golf-shot', 'flag' satisfies GolfSound);
    this.say(b.points ? `${rangeWords(b)}  +${b.points}` : rangeWords(b), b.points === 10);
    this.drawBoard();
    this.scene.time.delayedCall(900, () => {
      if (!this.root || this.range !== g) return;
      this.word.setAlpha(0);
      const newTurn = g.turnEnding && g.turn + 1 < g.players.length;
      g.landed();
      if (g.phase === 'over') this.showEnd();
      else {
        if (newTurn) this.marks.removeAll(true); // a clear range for the next twin
        this.startSwing();
      }
    });
  }

  private say(text: string, gold: boolean): void {
    this.word.setText(text).setColor(gold ? '#ffd166' : '#ffffff').setAlpha(1).setScale(0.6);
    this.scene.tweens.add({ targets: this.word, scale: 1, duration: 260, ease: 'Back.Out' });
  }

  private playAgain(): void {
    (this.course ?? this.range)!.again();
    this.keep();
    this.closePanel();
    this.marks.removeAll(true);
    this.startSwing();
  }

  // ------------------------------------------------------------------ cards in front of the course
  /** A round these twins stopped earlier: carry on, or start over? */
  private askCarryOn(): void {
    const g = this.course!;
    this.openPanel(`Welcome back! You stopped on hole ${g.hole + 1}.`, [
      { label: 'Carry on', run: () => this.closePanel() },
      { label: 'New round', run: () => this.playAgain() },
    ]);
  }

  /** Between holes: how everyone did, and a good moment to stop. */
  private showCard(hole: number): void {
    const g = this.course!;
    const par = HOLES[hole]!.par;
    const did = this.names.map((n, i) => `${n}: ${scoreName(g.cards[i]![hole]!, par)}`).join('   ·   ');
    this.openPanel(`Hole ${hole + 1} done!`, [
      { label: 'Next hole', run: () => this.closePanel() },
      { label: 'Stop for now', run: () => this.press('quit') },
    ], `${did}\nDad keeps your scorecard, so you can stop any time.`);
  }

  private showEnd(): void {
    bus.emit('golf-over');
    this.ball.setVisible(false);
    this.shadow.setVisible(false);
    this.aimLine.clear();
    const msg = this.course ? courseMessage(this.course, this.names) : rangeMessage(this.range!, this.names);
    let more = '';
    if (this.course) {
      const beat = keepBest(storage(), this.course);
      if (beat.length) more = `New best round for ${beat.map((i) => this.names[i]).join(' and ')}!`;
    } else more = this.names.map((n, i) => `${n}: ${this.range!.scores[i]} pts`).join('   ·   ');
    this.openPanel(msg, [
      { label: 'Play again', run: () => this.playAgain() },
      { label: 'Done', run: () => this.press('quit') },
    ], more);
  }

  /** A card with a heading, the scorecard (on the course), some words and two buttons. */
  private openPanel(title: string, buttons: ChoiceButton[], words = ''): void {
    this.closePanel();
    const s = this.scene;
    const { width, height } = viewSize(s);
    const w = 440;
    const rows = this.course ? this.names.length + 2 : 0;
    const h = 128 + rows * 20 + (words ? 18 * words.split('\n').length : 0);
    const box = s.add.container(width / 2, height / 2);
    // the card takes taps itself, so one beside its buttons does nothing to the course behind it
    box.add(s.add.rectangle(0, 0, w, h, PANEL, 0.97).setStrokeStyle(3, 0xf4e9c8).setInteractive());
    if (this.course) box.add(this.badge(-w / 2 + 8, -h / 2 + 8, 64)); // over the card's corner, like a sticker
    let y = -h / 2 + 26;
    box.add(s.add.text(0, y, title, {
      fontFamily: FONT, fontSize: '18px', color: '#ffd166', fontStyle: 'bold', align: 'center', wordWrap: { width: w - 24 },
    }).setOrigin(0.5).setStroke('#000000', 3));
    y += 26;
    if (this.course) {
      this.scorecard(box, y, w - 28);
      y += rows * 20 + 4;
    }
    if (words) {
      box.add(s.add.text(0, y, words, { fontFamily: FONT, fontSize: '13px', color: '#cfe8ff', align: 'center', lineSpacing: 3 }).setOrigin(0.5, 0));
    }
    this.choices = new ChoiceButtons(s, box, h / 2 - 34, 148, buttons);
    this.panel = box;
    this.root!.add(box);
    this.showControls(false);
  }

  private closePanel(): void {
    if (!this.panel) return;
    this.panel.destroy();
    this.panel = undefined;
    this.choices = undefined;
    this.showControls(true);
  }

  /** The steering and swing buttons and the words under the course are put away while a card is up. */
  private showControls(on: boolean): void {
    for (const o of [this.swingButton, this.status, ...this.steer]) o.setVisible(on);
  }

  /** Hole numbers, pars and each twin's strokes, with the totals at the end. Under par is green. */
  private scorecard(box: Phaser.GameObjects.Container, top: number, w: number): void {
    const g = this.course!;
    const names = 84;
    const col = (w - names) / (g.holes.length + 1);
    const cell = (row: number, i: number, text: string, color: string, bold = false) => box.add(this.scene.add.text(
      i < 0 ? -w / 2 + 4 : -w / 2 + names + (i + 0.5) * col, top + row * 20, text,
      { fontFamily: FONT, fontSize: '13px', color, fontStyle: bold ? 'bold' : 'normal' },
    ).setOrigin(i < 0 ? 0 : 0.5, 0.5));
    box.add(this.scene.add.rectangle(0, top, w, 20, 0x2f6b3a));
    const n = g.holes.length;
    cell(0, -1, 'Hole', '#ffffff', true);
    cell(1, -1, 'Par', '#cfe8ff');
    g.holes.forEach((h, i) => {
      cell(0, i, `${i + 1}`, '#ffffff', true);
      cell(1, i, `${h.par}`, '#cfe8ff');
    });
    cell(0, n, 'All', '#ffffff', true);
    cell(1, n, `${g.par}`, '#cfe8ff');
    this.names.forEach((name, k) => {
      cell(2 + k, -1, name, '#ffd166', true);
      g.cards[k]!.forEach((c, i) => cell(2 + k, i, c === undefined ? '·' : `${c}`, c !== undefined && c < g.holes[i]!.par ? '#9be37f' : '#ffffff', c !== undefined));
      cell(2 + k, n, `${g.totals[k]}`, '#ffd166', true);
    });
  }

  // ------------------------------------------------------------------ the ball's flight
  /** Yards on the hole (or the range, from the mat) to points on screen. */
  private toScreen(p: Point): Point {
    const q = this.course ? p : { x: MAT.x + p.x, y: MAT.y + p.y };
    return { x: this.origin.x + q.x * this.scale, y: this.origin.y + q.y * this.scale };
  }

  private ballPoint(): Point {
    return this.toScreen(this.course ? this.course.ball : { x: 0, y: 0 });
  }

  /** The ball flies from `a` to `b` on an arc (its shadow on the ground), then calls done. */
  private arc(a: Point, b: Point, height: number, done: () => void): void {
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    this.flight = this.scene.tweens.addCounter({
      from: 0, to: 1, duration: Math.max(250, Math.min(1100, dist * 7)), ease: 'Sine.InOut',
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 0;
        const x = a.x + (b.x - a.x) * t;
        const y = a.y + (b.y - a.y) * t;
        const lift = height * 4 * t * (1 - t);
        this.shadow.setPosition(x, y + this.ballSize);
        this.ball.setPosition(x, y - lift).setScale(this.ballSize * (1 + lift / 30));
      },
      onComplete: done,
    });
  }

  /** Roll the ball along the ground from where it is to `b`. */
  private roll(b: Point, done: () => void): void {
    const a = { x: this.ball.x, y: this.ball.y };
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d < 0.5) {
      done();
      return;
    }
    this.flight = this.scene.tweens.addCounter({
      from: 0, to: 1, duration: Math.min(900, 150 + d * 12), ease: 'Quad.Out',
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 0;
        const x = a.x + (b.x - a.x) * t;
        const y = a.y + (b.y - a.y) * t;
        this.ball.setPosition(x, y).setScale(this.ballSize);
        this.shadow.setPosition(x, y + this.ballSize);
      },
      onComplete: done,
    });
  }

  private flyShot(s: Shot, done: () => void): void {
    const game = this.course;
    const from = this.toScreen(s.from);
    const putt = s.club === 'putter';
    const land = this.toScreen(s.landed);
    const afterAir = () => {
      if (s.penalty) {
        const at = this.toScreen(s.hazardAt ?? s.landed);
        // roll to the water's edge, a splash, then Dad drops the ball on dry ground
        this.roll(at, () => {
          this.splash(at);
          this.ball.setVisible(false);
          this.shadow.setVisible(false);
          this.scene.time.delayedCall(500, () => {
            if (!this.root || this.course !== game) return; // golf closed (or reopened) during the splash
            const dry = this.toScreen(s.rest); // where Dad drops it
            this.ball.setPosition(dry.x, dry.y).setScale(this.ballSize).setVisible(true);
            this.shadow.setPosition(dry.x, dry.y + this.ballSize).setVisible(true);
            done();
          });
        });
        return;
      }
      const rest = this.toScreen(s.rest);
      this.roll(rest, () => {
        if (s.holed || s.gimme) this.scene.tweens.add({ targets: [this.ball, this.shadow], scale: 0.2, duration: 200 });
        done();
      });
    };
    if (putt) afterAir();
    else this.arc(from, land, 10 + 30 * Math.min(1, Math.hypot(land.x - from.x, land.y - from.y) / 120), afterAir);
  }

  private flyRange(b: RangeBall, done: () => void): void {
    const from = this.toScreen({ x: 0, y: 0 });
    const to = this.toScreen(b.landed);
    this.arc(from, to, 40, () => {
      // the ball stays where it came down, so the twins can see all five
      this.marks.add(this.scene.add.circle(to.x, to.y, 2.5, b.points ? GOLD : 0xffffff).setStrokeStyle(1, 0x000000, 0.6));
      done();
    });
  }

  private splash(at: Point): void {
    for (let k = 0; k < 2; k++) {
      const ring = this.scene.add.circle(at.x, at.y, 3).setStrokeStyle(1.5, 0xffffff, 1);
      this.marks.add(ring);
      this.scene.tweens.add({ targets: ring, scale: 3.5, alpha: 0, delay: k * 160, duration: 600, onComplete: () => ring.destroy() });
    }
  }

  // ------------------------------------------------------------------ drawing
  private draw(): void {
    const s = this.scene;
    const { width, height } = viewSize(s);
    const cx = width / 2;
    const shade = s.add.rectangle(0, 0, width, height, 0x000000, 0.6).setOrigin(0, 0).setInteractive();
    shade.on('pointerdown', () => {
      const g = this.course ?? this.range;
      if (g && !this.panel && (g.phase === 'aim' || g.phase === 'power')) this.press('shoot');
    });
    this.root = s.add.container(0, 0, [shade]).setDepth(300);
    const fw = Math.min(width - 16, 620);
    const left = cx - fw / 2;
    const right = cx + fw / 2;
    const panelW = 196;
    this.view = { x: left + 6, y: 8, w: fw - panelW - 18, h: height - 16 };
    this.add(s.add.rectangle(cx, height / 2, fw, height - 8, 0x24324a).setStrokeStyle(4, 0xf4e9c8));
    this.ground = s.add.container(0, 0);
    this.add(this.ground);
    this.marks = s.add.container(0, 0);
    this.add(this.marks);
    this.aimLine = s.add.graphics();
    this.add(this.aimLine);
    this.shadow = s.add.ellipse(0, 0, 6, 3, 0x000000, 0.35);
    this.add(this.shadow);
    this.ball = s.add.circle(0, 0, 2.5, 0xffffff).setStrokeStyle(1, 0x333333);
    this.add(this.ball);
    this.status = s.add.text(this.view.x + this.view.w / 2, height - 22, '', {
      fontFamily: FONT, fontSize: '13px', color: '#ffffff', fontStyle: 'bold', align: 'center', backgroundColor: '#1d1b2ecc',
      padding: { x: 8, y: 4 },
    }).setOrigin(0.5);
    this.add(this.status);
    this.word = s.add.text(this.view.x + this.view.w / 2, 40, '', {
      fontFamily: FONT, fontSize: '20px', color: '#ffd166', fontStyle: 'bold', align: 'center', wordWrap: { width: this.view.w - 10 },
    }).setOrigin(0.5).setStroke('#000000', 5).setAlpha(0);
    this.add(this.word);

    // the side panel: scoreboard, the hole, Dad and the golfer, the power meter and the buttons
    const px = right - panelW - 6;
    const pcx = px + panelW / 2;
    this.add(s.add.rectangle(px, 6, panelW, height - 12, PANEL, 0.9).setOrigin(0, 0).setStrokeStyle(2, 0xf4e9c8));
    this.add(this.button(right - 50, 32, 80, 'Done', () => this.press('quit')));
    const course = this.mode === 'course';
    if (course) this.add(this.badge(px + 20, 30, 30));
    this.add(s.add.text(px + (course ? 38 : 10), course ? 22 : 18, course ? COURSE_NAME : 'Driving range', {
      fontFamily: FONT, fontSize: '14px', color: '#ffd166', fontStyle: 'bold',
    }));
    this.board = s.add.container(px + 8, 60);
    this.add(this.board);
    this.info = s.add.text(px + 10, 103, '', { fontFamily: FONT, fontSize: '12px', color: '#ffffff', lineSpacing: 2, wordWrap: { width: panelW - 20 } });
    this.add(this.info);
    // Dad (his drawn sprite as it is) and the golfer, standing on a little patch of grass
    const by = height - 38; // the buttons along the bottom, the power meter above them, Dad and the golfer above that
    const feet = Math.max(200, height - 106);
    this.add(s.add.ellipse(pcx, feet, panelW - 40, 16, 0x4f8a3a));
    if (s.textures.exists(family.parent.sprite)) {
      this.dad = s.add.sprite(pcx + 40, feet + 4, family.parent.sprite, FACING_DOWN).setOrigin(0.5, 1).setScale(0.7);
      this.add(this.dad);
    }
    this.golfer = s.add.sprite(pcx - 30, feet + 4, family.twins[0]!.sprite, FACING_DOWN).setOrigin(0.5, 1).setScale(0.6);
    this.add(this.golfer);
    this.tip = s.add.text(px + 10, 153, '', { fontFamily: FONT, fontSize: '11px', color: '#cfe8ff', fontStyle: 'italic', wordWrap: { width: panelW - 20 } });
    this.add(this.tip);

    // the power meter: fills left to right, then empties
    const mw = panelW - 50;
    this.meter = { left: px + 36, width: mw, y: height - 80 };
    const m = this.meter;
    this.add(s.add.rectangle(m.left - 3, m.y, mw + 6, 16, 0x1d1b2e).setOrigin(0, 0.5).setStrokeStyle(2, 0xffffff));
    const bar = s.add.graphics();
    for (let k = 0; k < 20; k++) {
      const t = k / 20;
      bar.fillStyle(Phaser.Display.Color.GetColor(80 + 175 * t, 200 - 80 * t, 70), 1).fillRect(m.left + t * mw, m.y - 5, mw / 20 + 0.5, 10);
    }
    this.add(bar);
    this.add(s.add.text(m.left - 6, m.y, 'Pow', { fontFamily: FONT, fontSize: '11px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(1, 0.5));
    this.goals = s.add.graphics();
    this.add(this.goals);
    this.marker = s.add.triangle(m.left, m.y - 12, -6, -5, 6, -5, 0, 5, 0xffffff).setStrokeStyle(2, 0x000000);
    this.add(this.marker);

    // the buttons: steer left and right (held turns smoothly), and Aim it / Swing
    const steerButton = (x: number, label: string, dir: number) => {
      const b = this.button(x, by, 44, label, () => {
        this.nudge(dir);
        this.turning = dir;
      });
      b.on('pointerup', () => (this.turning = 0));
      b.on('pointerout', () => (this.turning = 0));
      this.steer.push(b);
      this.add(b);
    };
    this.steer = [];
    steerButton(px + 28, '◀', -1);
    steerButton(px + 76, '▶', 1);
    this.swingButton = this.button(px + panelW - 46, by, 80, 'Aim it!', () => this.press('shoot'), true);
    this.swingLabel = this.swingButton.getAt(1) as Phaser.GameObjects.Text;
    this.add(this.swingButton);
    // the course picture and the ball sit under the words and buttons
    this.root.bringToTop(this.word);
    this.root.bringToTop(this.status);
  }

  /** A canvas this many points big, with twice the pixels because the HUD's camera zooms in. Reused while golf is open. */
  private canvas(key: string, w: number, h: number): Phaser.Textures.CanvasTexture {
    const [pw, ph] = [Math.round(w * UI_ZOOM), Math.round(h * UI_ZOOM)];
    const old = this.scene.textures.exists(key) ? (this.scene.textures.get(key) as Phaser.Textures.CanvasTexture) : undefined;
    if (old?.width === pw && old.height === ph) return old;
    if (old) this.scene.textures.remove(key);
    return this.scene.textures.createCanvas(key, pw, ph)!;
  }

  /** The part of the hole this shot needs, filling the left side, and the little map of the whole hole beside it. */
  private drawHole(): void {
    const s = this.scene;
    const g = this.course!;
    const hole = g.current;
    this.ground.removeAll(true);
    this.marks.removeAll(true);
    const v = this.view;
    const f = frameFor(hole, g.ball, g.target, g.club.id, g.reach, v.w / v.h);
    this.scale = v.w / f.w;
    this.origin = { x: v.x - f.x * this.scale, y: v.y - f.y * this.scale };
    this.ballSize = Math.max(1, Math.min(2, this.scale / 4));
    const ground = this.canvas(GROUND_KEY, v.w, v.h);
    paintHole(ground.context, hole, f);
    ground.refresh(); // hand the new picture to the graphics card
    this.ground.add(s.add.image(v.x, v.y, GROUND_KEY).setOrigin(0, 0).setDisplaySize(v.w, v.h));
    if (g.hole === 0 && distance(g.ball, hole.tee) < 1) this.teeSign();
    this.map = undefined;
    if (f.h > hole.height * 0.85) return; // all of it is in view already
    const k = MAP_H / hole.height;
    const w = hole.width * k;
    const map = this.canvas(MAP_KEY, w, MAP_H);
    paintHole(map.context, hole, { x: 0, y: 0, w: hole.width, h: hole.height }, false);
    map.refresh();
    this.map = { x: v.x + 6, y: v.y + 6, scale: k };
    this.ground.add(s.add.image(this.map.x, this.map.y, MAP_KEY).setOrigin(0, 0).setDisplaySize(w, MAP_H));
    this.ground.add(s.add.rectangle(this.map.x, this.map.y, w, MAP_H).setOrigin(0, 0).setStrokeStyle(2, 0xf4e9c8));
    this.ground.add(s.add.circle(this.map.x + g.ball.x * k, this.map.y + g.ball.y * k, 3, 0xffffff).setStrokeStyle(1.5, 0x1d1b2e));
  }

  /**
   * The course's logo, `size` points across. The game draws pictures with hard pixels (pixelArt), which
   * would make a shrunken logo jagged, so the browser's canvas shrinks it smoothly to the size shown.
   */
  private badge(x: number, y: number, size: number): Phaser.GameObjects.Image {
    const key = `${BADGE_KEY}${size}`;
    if (!this.scene.textures.exists(key)) {
      const t = this.canvas(key, size, size);
      t.context.imageSmoothingQuality = 'high';
      t.context.drawImage(this.scene.textures.get(LOGO_KEY).getSourceImage() as HTMLImageElement, 0, 0, t.width, t.height);
      t.refresh();
    }
    return this.scene.add.image(x, y, key).setDisplaySize(size, size);
  }

  /** The wooden sign beside the first tee: the logo and the course's name. */
  private teeSign(): void {
    const s = this.scene;
    const tee = this.toScreen(this.course!.current.tee);
    const x = tee.x + 58;
    const y = tee.y - 8;
    const wood = s.add.graphics();
    wood.fillStyle(0x5a3a24, 1).fillRect(x - 28, y + 8, 5, 20).fillRect(x + 23, y + 8, 5, 20);
    wood.fillStyle(0x8a5a3c, 1).fillRoundedRect(x - 38, y - 8, 76, 22, 4);
    wood.lineStyle(2, 0xf4e9c8, 1).strokeRoundedRect(x - 38, y - 8, 76, 22, 4);
    this.ground.add(wood);
    this.ground.add(s.add.text(x, y + 3, COURSE_NAME, { fontFamily: FONT, fontSize: '13px', color: '#fff4d6', fontStyle: 'bold' }).setOrigin(0.5));
    this.ground.add(this.badge(x, y - 30, 48));
  }

  /** The driving range: stripes, a line every 50 yards, and the three flags on their round greens. */
  private drawRange(): void {
    const s = this.scene;
    const v = this.view;
    const k = (this.scale = Math.min(v.w / RANGE_W, v.h / RANGE_H));
    const o = (this.origin = { x: v.x + (v.w - RANGE_W * k) / 2, y: v.y + (v.h - RANGE_H * k) / 2 });
    this.ballSize = 1;
    this.map = undefined;
    const g = s.add.graphics();
    this.ground.add(g);
    g.fillStyle(ROUGH, 1).fillRect(o.x, o.y, RANGE_W * k, RANGE_H * k);
    for (let y = 0; y < RANGE_H; y += 12) g.fillStyle(0x6db34f, 1).fillRect(o.x, o.y + y * k, RANGE_W * k, 6 * k);
    for (let yd = 50; yd <= 200; yd += 50) {
      const y = o.y + (MAT.y - yd) * k;
      g.lineStyle(1, 0xffffff, 0.5).lineBetween(o.x, y, o.x + RANGE_W * k, y);
      this.ground.add(s.add.text(o.x + 3, y - 1, `${yd}`, { fontFamily: FONT, fontSize: '9px', color: '#ffffff' }).setOrigin(0, 1).setAlpha(0.8));
    }
    FLAGS.forEach((f, i) => {
      const c = this.toScreen(flagAt(i));
      g.fillStyle(0x9be37f, 1).fillCircle(c.x, c.y, f.r * k);
      g.lineStyle(1.5, f.color, 1).strokeCircle(c.x, c.y, f.r * k);
      g.lineStyle(1.5, 0xffffff, 1).lineBetween(c.x, c.y, c.x, c.y - 16);
      g.fillStyle(f.color, 1).fillTriangle(c.x, c.y - 16, c.x + 10, c.y - 12, c.x, c.y - 8);
      this.ground.add(s.add.text(c.x + f.r * k + 3, c.y, `${f.points}`, {
        fontFamily: FONT, fontSize: '10px', color: '#ffffff', fontStyle: 'bold',
      }).setOrigin(0, 0.5).setStroke('#000000', 3));
    });
    const mat = this.toScreen({ x: 0, y: 0 });
    g.fillStyle(0x3d6b35, 1).fillRect(mat.x - 9, mat.y - 6, 18, 12);
    g.lineStyle(1, 0xd9f0c8, 1).strokeRect(mat.x - 9, mat.y - 6, 18, 12);
  }

  /** Little flags standing on the power meter: swing when the marker is there and the ball gets to the target. */
  private drawGoals(): void {
    const m = this.meter;
    const g = this.goals.clear();
    const goals = this.course
      ? [{ power: this.course.targetPower, color: this.course.target === this.course.current.pin ? 0xe2483d : GOLD }]
      : FLAGS.map((f) => ({ power: f.distance / CLUBS.driver.max, color: f.color as number }));
    for (const { power, color } of goals) {
      const x = m.left + power * m.width;
      g.lineStyle(4, 0x1d1b2e, 1).lineBetween(x, m.y - 7, x, m.y + 9);
      g.lineStyle(2.5, 0xffffff, 1).lineBetween(x, m.y - 7, x, m.y + 15);
      g.fillStyle(color, 1).fillTriangle(x + 1, m.y + 8, x + 11, m.y + 12, x + 1, m.y + 16);
    }
  }

  /** The aim: a dotted line from the ball as far as a full swing goes, and (during the swing) where this much power lands. */
  private drawAim(power?: number): void {
    const g = this.course ?? this.range;
    if (!g || (g.phase !== 'aim' && g.phase !== 'power')) return;
    const reach = this.course ? this.course.reach : CLUBS.driver.max;
    const from = this.ballPoint();
    const dx = Math.cos(this.aim);
    const dy = Math.sin(this.aim);
    const len = reach * this.scale;
    const a = this.aimLine.clear();
    a.fillStyle(0xffffff, 0.9);
    for (let d = 6; d < len; d += 6) a.fillCircle(from.x + dx * d, from.y + dy * d, 1);
    a.lineStyle(1.5, 0xffffff, 0.9).strokeCircle(from.x + dx * len, from.y + dy * len, 4);
    if (this.course && this.course.target !== this.course.current.pin) {
      // the spot Dad would play to
      const spot = this.toScreen(this.course.target);
      a.lineStyle(2.5, GOLD, 1).strokeCircle(spot.x, spot.y, 9);
    }
    if (power !== undefined) {
      const d = len * power;
      a.fillStyle(GOLD, 1).fillCircle(from.x + dx * d, from.y + dy * d, 3.5);
    }
  }

  /** The hole's name, par, stroke and club (or the ball count on the range), and Dad's tip. */
  private drawInfo(): void {
    if (this.course) {
      const g = this.course;
      const h = g.current;
      this.info.setText(`Hole ${g.hole + 1} of ${g.holes.length}: ${h.name}\nPar ${h.par} · Stroke ${g.strokes + 1} · ${g.club.name}\n${Math.max(1, Math.round(distance(g.ball, h.pin)))} yards to the flag${h.hill ? `, ${h.hill}hill` : ''}`);
      const tip = g.club.id === 'putter' ? 'Time to putt! Swing when the arrow is over the little flag.'
        : g.lie === 'sand' ? 'Sand is soft, so give it a big swing!' : h.tip;
      this.tip.setText(`Dad: "${tip}"`);
    } else {
      const g = this.range!;
      this.info.setText(`Ball ${BALLS_PER_TURN - g.ballsLeft + 1} of ${BALLS_PER_TURN} · Driver\nLand on a flag's green!`);
      this.tip.setText('Dad: "The far blue flag is worth the most. Nice smooth swing!"');
    }
  }

  /** The scoreboard: each twin's name and strokes (or points), the one playing now in gold. */
  private drawBoard(): void {
    const s = this.scene;
    this.board.removeAll(true);
    const names = this.names;
    names.forEach((n, i) => {
      const on = this.course ? i === this.course.who && this.course.phase !== 'over' : i === this.range!.turn && this.range!.phase !== 'over';
      const score = this.course
        ? `${this.course.totals[i]}${on && this.course.strokes ? ` (${this.course.strokes} on this hole)` : ''}`
        : `${this.range!.scores[i]} pts`;
      this.board.add(s.add.text(0, i * 20, `${n}: ${score}`, {
        fontFamily: FONT, fontSize: '13px', color: on ? '#ffd166' : '#ffffff', fontStyle: 'bold',
      }));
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
