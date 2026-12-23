import * as Phaser from 'phaser';
import { FONT } from '../config';
import type { RoundScore } from '../services/bests';
import { difficultyOf } from '../services/difficulty';
import { bus } from '../services/event-bus';
import { family } from '../services/family';
import {
  ARROWS_PER_TURN, ArcheryGame, PERFECT, RINGS, archeryKey, arrowWords, points, roundMessage, type ArcheryInput, type Arrow,
  type Point,
} from '../services/archery';
import { RoundKeeper, showBest } from './best-score';
import { ChoiceButtons } from './choice-buttons';
import { viewSize } from './view';

const SKY = 0x9fd3f0;
const TREES = 0x2f6b3a;
const GRASS = 0x6aa84f;
const GRASS_FAR = 0x5b9a44;
const WOOD = 0x8a5a2b;
const BTN = 0x3f7ac8;
const BTN_IDLE = 0x2a2d4a;
const GOLD = 0xffd166;
const CUP = 0xff7a2e;
/** Buttons are 44 points tall, the touch size Apple recommends. */
const BTN_H = 44;
/** The twins' walking sheets: frame 9 is standing with their back to us, frame 0 facing us. */
const FACING_UP = 9;
const FACING_DOWN = 0;
/** The target's radius on screen (points). */
const R = 66;

/**
 * The archery game on screen: the big field with a target on a wooden stand, the archer seen from
 * behind, a drifting sight and a scoreboard. The rules are in services/archery.ts.
 *
 * Phaser ideas used here (the same build as the basketball court, ui/hoops-court.ts):
 *  - Everything sits in one Container at a high depth in the HUD scene, built when the game opens
 *    and destroyed when it closes. A full-screen interactive rectangle at the back takes taps: a
 *    tap anywhere shoots, so the iPad needs no special button (there is a big Shoot button too).
 *  - The sight moves in update(): the HUD scene calls tick(delta) every frame with the
 *    milliseconds since the last one, and the sight's place comes from the game's own sight().
 *  - The arrow flies with a "counter" tween (Phaser counts 0 to 1 over the flight and calls
 *    onUpdate each frame). The arrow is redrawn each frame as a line that shrinks as it goes, so it
 *    looks like it is flying away from us into the field.
 *  - Stuck arrows are Graphics in their own Container, so a new turn clears them with one call.
 */
export class ArcheryRange {
  private root?: Phaser.GameObjects.Container;
  private game?: ArcheryGame;
  private names: string[] = [];
  private clock = 0;
  private phase = 0;
  private center!: Point;
  private target!: Phaser.GameObjects.Container;
  private sight!: Phaser.GameObjects.Container;
  private stuck!: Phaser.GameObjects.Container;
  private flyer!: Phaser.GameObjects.Graphics;
  private archer!: Phaser.GameObjects.Sprite;
  private bow!: Phaser.GameObjects.Graphics;
  private buddy?: Phaser.GameObjects.Sprite;
  private buddyName?: Phaser.GameObjects.Text;
  private status!: Phaser.GameObjects.Text;
  private board!: Phaser.GameObjects.Container;
  private word!: Phaser.GameObjects.Text;
  private shootButton!: Phaser.GameObjects.Container;
  private endPanel?: Phaser.GameObjects.Container;
  /** The end panel's buttons, while it is up: the HUD scene sends keys and controllers to them. */
  choices?: ChoiceButtons;
  private readonly best = new RoundKeeper('archery');
  private flight?: Phaser.Tweens.Tween;

  constructor(
    private readonly scene: Phaser.Scene,
    /** Called once the range closes, so the scene can hand the game back. */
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
    this.game = new ArcheryGame(shooters, difficultyOf('archery'));
    this.names = shooters.map((i) => family.twins[i]!.name);
    this.draw();
    this.startArrow();
  }

  /** Is the last turn over (even if its end panel isn't up yet)? */
  private get roundOver(): boolean {
    const g = this.game!;
    return g.phase === 'over' || (g.phase === 'flying' && !g.arrowsLeft && g.turn === g.shooters.length - 1);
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
    // stop every tween on the range's pictures first: a tween that finishes after its picture is
    // gone would touch a destroyed object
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
    const i = archeryKey(e.key);
    if (!this.root || !i) return false;
    if (!(e.repeat && i !== 'quit')) this.press(i); // holding a key down is one shot, not many
    return true;
  }

  /** A press from a key, a controller button or the screen. Shoot also means "Play again" once a round is over. */
  press(i: ArcheryInput): void {
    const g = this.game;
    if (!this.root || !g) return;
    if (i === 'quit') this.close();
    else if (g.phase === 'over') this.playAgain();
    else this.shoot();
  }

  /** Every frame from the HUD scene: move the sight. */
  tick(deltaMs: number): void {
    const g = this.game;
    if (!this.root || !g || g.phase !== 'aim') return;
    this.clock += deltaMs;
    const p = g.sight(this.clock, this.phase);
    this.sight.setPosition(this.center.x + p.x * R, this.center.y + p.y * R);
  }

  /** Where the sight points now, in target radii. */
  private aim(): Point {
    return { x: (this.sight.x - this.center.x) / R, y: (this.sight.y - this.center.y) / R };
  }

  // ------------------------------------------------------------------ play
  private startArrow(): void {
    const g = this.game!;
    this.clock = 0;
    this.phase = Math.random();
    const p = g.sight(0, this.phase);
    this.sight.setPosition(this.center.x + p.x * R, this.center.y + p.y * R).setVisible(true);
    const who = g.shooter;
    this.archer.setTexture(family.twins[who]!.sprite, FACING_UP);
    // the other twin waits at the side and cheers
    const other = family.twins[1 - who];
    if (this.buddy && other && this.scene.textures.exists(other.sprite)) {
      this.buddy.setTexture(other.sprite, FACING_DOWN);
      this.buddyName?.setText(other.name);
    }
    const two = g.shooters.length > 1;
    const left = g.arrowsLeft;
    this.status.setVisible(true).setText(`${two ? `${this.names[g.turn]}'s turn · ` : ''}${left} ${left === 1 ? 'arrow' : 'arrows'} left · aim for the gold!`);
    this.shootButton.setVisible(true);
    this.drawBoard();
  }

  private shoot(): void {
    const g = this.game!;
    const a = g.shoot(this.aim());
    if (!a) return;
    this.shootButton.setVisible(false);
    this.sight.setVisible(false);
    this.status.setText('').setVisible(false); // an empty label would still show its dark background
    // the bow string snaps: a quick nudge of the archer
    this.scene.tweens.add({ targets: this.archer, y: this.archer.y + 4, duration: 70, yoyo: true });
    this.fly(a, () => this.afterArrow(a));
  }

  private afterArrow(a: Arrow): void {
    const g = this.game!;
    bus.emit('archery-shot', a.points);
    this.word.setText(a.points ? `${arrowWords(a.points)}  +${a.points}` : arrowWords(0))
      .setColor(a.points === 10 ? '#ffd166' : '#ffffff').setAlpha(1).setScale(0.6);
    this.scene.tweens.add({ targets: this.word, scale: 1, duration: 260, ease: 'Back.Out' });
    if (a.points) this.scene.tweens.add({ targets: this.target, scaleX: 1.04, scaleY: 0.97, duration: 80, yoyo: true });
    if (a.points === 10 && this.buddy) {
      // the other twin cheers: a happy jump
      this.scene.tweens.add({ targets: this.buddy, y: this.buddy.y - 18, duration: 140, yoyo: true, repeat: 1, ease: 'Quad.Out' });
    }
    this.drawBoard();
    this.scene.time.delayedCall(1000, () => {
      if (!this.root || this.game !== g) return;
      this.word.setAlpha(0);
      const newTurn = g.turnEnding && g.turn + 1 < g.shooters.length;
      g.landed();
      if (g.phase === 'over') this.showEnd();
      else {
        if (newTurn) this.stuck.removeAll(true); // a fresh target for the next twin
        this.startArrow();
      }
    });
  }

  private playAgain(): void {
    this.best.reset();
    this.game!.again(difficultyOf('archery'));
    this.endPanel?.destroy();
    this.endPanel = undefined;
    this.choices = undefined;
    this.stuck.removeAll(true);
    this.startArrow();
  }

  private showEnd(): void {
    const g = this.game!;
    bus.emit('archery-over');
    this.sight.setVisible(false);
    this.status.setText('').setVisible(false);
    this.shootButton.setVisible(false);
    const { width, height } = viewSize(this.scene);
    const s = this.scene;
    const panel = s.add.container(width / 2, height / 2 - 10);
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
      game: 'archery', bests: this.best.keep(this.scores()), height: 150,
      won: g.scores.includes(PERFECT),
    });
    this.endPanel = panel;
    this.root!.add(panel);
  }

  // ------------------------------------------------------------------ the arrow's flight
  /** The arrow flies from the bow to where the sight was, getting smaller as it goes, then sticks. */
  private fly(a: Arrow, done: () => void): void {
    const from = { x: this.archer.x + 6, y: this.archer.y - 62 };
    const hit = { x: this.center.x + a.at.x * R, y: this.center.y + a.at.y * R };
    // a miss sails past the target and drops into the grass behind it
    const to = a.points ? hit : { x: hit.x + (hit.x - this.center.x) * 0.25, y: Math.max(hit.y, this.center.y + R + 26) };
    this.flight = this.scene.tweens.addCounter({
      from: 0, to: 1, duration: 380, ease: 'Quad.Out',
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 0;
        const x = from.x + (to.x - from.x) * t;
        const y = from.y + (to.y - from.y) * t - 30 * 4 * t * (1 - t); // a small arc
        const len = 34 - 24 * t; // shorter as it flies away
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const d = Math.hypot(dx, dy) || 1;
        const f = this.flyer.clear();
        f.lineStyle(3, 0xf2e6c9, 1).lineBetween(x, y, x - (dx / d) * len, y - (dy / d) * len);
        f.fillStyle(CUP, 1).fillCircle(x, y, 4 - 2 * t);
      },
      onComplete: () => {
        this.flyer.clear();
        this.stick(to, a.points > 0);
        done();
      },
    });
  }

  /** Leave an arrow where it landed: on the target its suction cup sticks; a miss lies in the grass. */
  private stick(p: Point, onTarget: boolean): void {
    const g = this.scene.add.graphics({ x: p.x, y: p.y });
    if (onTarget) {
      // seen from behind: the shaft points back at us, the fletching nearest
      g.lineStyle(3, 0xf2e6c9, 1).lineBetween(0, 0, 7, 12);
      g.fillStyle(0x7fd1ff, 1).fillTriangle(5, 10, 11, 9, 9, 15);
      g.fillStyle(CUP, 1).fillCircle(0, 0, 4).lineStyle(1.5, 0x7a3410, 1).strokeCircle(0, 0, 4);
    } else {
      g.lineStyle(3, 0xf2e6c9, 1).lineBetween(-10, 2, 10, -2);
      g.fillStyle(CUP, 1).fillCircle(11, -2, 3);
      g.fillStyle(0x7fd1ff, 1).fillTriangle(-12, 0, -8, -4, -8, 4);
    }
    this.stuck.add(g);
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
    const fw = Math.min(width - 16, 600);
    const left = cx - fw / 2;
    const right = cx + fw / 2;
    const top = 6;
    const horizon = 96;

    // the field: sky, the tree line by the creek, grass getting brighter toward us
    this.add(s.add.rectangle(cx, top, fw, horizon - top, SKY).setOrigin(0.5, 0));
    const trees = s.add.graphics();
    trees.fillStyle(TREES, 1);
    for (let x = left; x < right; x += 22) trees.fillTriangle(x - 4, horizon, x + 11, horizon - 34 - ((x * 7) % 13), x + 26, horizon);
    trees.fillRect(left, horizon - 6, fw, 6);
    this.add(trees);
    this.add(s.add.rectangle(cx, horizon, fw, 40, GRASS_FAR).setOrigin(0.5, 0));
    this.add(s.add.rectangle(cx, horizon + 40, fw, height - 6 - horizon - 40, GRASS).setOrigin(0.5, 0));
    this.add(s.add.rectangle(cx, height / 2, fw, height - 12).setStrokeStyle(6, 0xf4e9c8));
    // a straw line on the grass: the shooting line the archer stands behind
    this.add(s.add.rectangle(cx, height - 34, fw - 40, 4, 0xf4e9c8, 0.8));

    // the target on its wooden stand
    this.center = { x: cx, y: horizon + 46 };
    const stand = s.add.graphics();
    stand.lineStyle(6, WOOD, 1);
    stand.lineBetween(cx - 40, this.center.y + R + 30, cx - 22, this.center.y - R + 10);
    stand.lineBetween(cx + 40, this.center.y + R + 30, cx + 22, this.center.y - R + 10);
    stand.lineBetween(cx, this.center.y + R + 34, cx, this.center.y);
    this.add(stand);
    this.target = s.add.container(this.center.x, this.center.y);
    for (const ring of [...RINGS].reverse()) {
      this.target.add(s.add.circle(0, 0, ring.reach * R, ring.color).setStrokeStyle(1.5, ring.name === 'black' ? 0x6b6b75 : 0x2b2b33));
    }
    this.target.add(s.add.circle(0, 0, 2, 0x2b2b33));
    this.add(this.target);
    this.stuck = s.add.container(0, 0);
    this.add(this.stuck);

    // the archer (back to us, facing the target) holding a little recurve bow, and the other twin
    this.archer = s.add.sprite(cx - 70, height - 30, family.twins[0]!.sprite, FACING_UP).setOrigin(0.5, 1);
    this.add(this.archer);
    this.bow = s.add.graphics({ x: this.archer.x + 18, y: this.archer.y - 58 });
    this.bow.lineStyle(3, 0x3b6fd0, 1);
    this.bow.beginPath();
    this.bow.arc(-18, 0, 26, -0.9, 0.9, false);
    this.bow.strokePath();
    this.bow.lineStyle(1, 0xffffff, 0.9).lineBetween(-18 + 26 * Math.cos(-0.9), 26 * Math.sin(-0.9), -18 + 26 * Math.cos(0.9), 26 * Math.sin(0.9));
    this.add(this.bow);
    this.root.bringToTop(this.archer);
    this.root.bringToTop(this.bow);
    const other = family.twins[1]!;
    if (s.textures.exists(other.sprite)) {
      this.buddy = s.add.sprite(right - 70, height - 104, other.sprite, FACING_DOWN).setOrigin(0.5, 1);
      this.add(this.buddy);
      this.buddyName = s.add.text(this.buddy.x, this.buddy.y + 4, other.name, {
        fontFamily: FONT, fontSize: '11px', color: '#ffffff', fontStyle: 'bold',
      }).setOrigin(0.5, 0).setStroke('#000000', 3);
      this.add(this.buddyName);
    }

    // the sight: a ring with a cross, drawn over the target
    const sg = s.add.graphics();
    sg.lineStyle(3, 0x000000, 0.7).strokeCircle(0, 0, 10);
    sg.lineStyle(2, 0xffffff, 1).strokeCircle(0, 0, 10);
    sg.lineBetween(-16, 0, -5, 0).lineBetween(5, 0, 16, 0).lineBetween(0, -16, 0, -5).lineBetween(0, 5, 0, 16);
    this.sight = s.add.container(this.center.x, this.center.y, [sg]);
    this.add(this.sight);
    this.flyer = s.add.graphics();
    this.add(this.flyer);

    // words: whose turn (along the bottom, under the archer's feet, clear of the target and the
    // sight's whole loop), and what the last arrow did
    this.status = s.add.text(cx - 30, height - 18, '', {
      fontFamily: FONT, fontSize: '13px', color: '#ffffff', fontStyle: 'bold', align: 'center', backgroundColor: '#1d1b2ecc',
      padding: { x: 8, y: 4 },
    }).setOrigin(0.5);
    this.add(this.status);
    this.word = s.add.text(cx, this.center.y + R + 52, '', { fontFamily: FONT, fontSize: '24px', color: '#ffd166', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000000', 5).setAlpha(0);
    this.add(this.word);

    this.board = s.add.container(left + 14, 14);
    this.add(this.board);
    this.shootButton = this.button(right - 64, height - 40, 104, 'Shoot!', () => this.press('shoot'), true);
    this.add(this.shootButton);
    this.add(this.button(right - 50, 30, 80, 'Done', () => this.press('quit')));
  }

  /** The scoreboard: each archer's name and points, and a box per arrow with what it scored. */
  private drawBoard(): void {
    const g = this.game!;
    const s = this.scene;
    this.board.removeAll(true);
    const w = 206;
    const h = 14 + g.shooters.length * 26;
    this.board.add(s.add.rectangle(0, 0, w, h, 0x1d1b2e, 0.85).setOrigin(0, 0).setStrokeStyle(2, 0xf4e9c8));
    this.names.forEach((n, i) => {
      const y = 20 + i * 26;
      const on = i === g.turn && g.phase !== 'over';
      this.board.add(s.add.text(8, y, `${n} ${g.scores[i]}`, {
        fontFamily: FONT, fontSize: '13px', color: on ? '#ffd166' : '#ffffff', fontStyle: 'bold',
      }).setOrigin(0, 0.5));
      for (let k = 0; k < ARROWS_PER_TURN; k++) {
        const a = g.arrows[i]![k];
        const x = 108 + k * 19;
        const color = a ? (a.points ? RINGS.find((r) => r.points === a.points)!.color : 0x777a88) : 0x33354f;
        this.board.add(s.add.rectangle(x, y, 17, 17, color).setStrokeStyle(1.5, a ? 0xffffff : 0x55587a));
        if (a) {
          const dark = a.points === 10 || a.points === 2;
          this.board.add(s.add.text(x, y, String(a.points), {
            fontFamily: FONT, fontSize: '10px', color: dark ? '#1d1b2e' : '#ffffff', fontStyle: 'bold',
          }).setOrigin(0.5));
        }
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
