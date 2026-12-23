import * as Phaser from 'phaser';
import { FONT } from '../config';
import type { RoundScore } from '../services/bests';
import { difficultyOf } from '../services/difficulty';
import { bus } from '../services/event-bus';
import { family } from '../services/family';
import {
  HIGH_APPLE, HOP_MS, RideGame, TRAIL_LENGTH, apples, applesOn, ridingHorses, rideKey, rideWords, roundMessage, type HorseKey, type RideEvent, type RideInput,
} from '../services/horse-ride';
import { RoundKeeper, showBest } from './best-score';
import { ChoiceButtons } from './choice-buttons';
import { viewSize } from './view';

const SKY = 0x9fd3f0;
const TREES = 0x2f6b3a;
const TREES_FAR = 0x4f8a55;
const GRASS = 0x6aa84f;
const DIRT = 0xb08a5a;
const WOOD = 0x8a5a2b;
const WOOD_END = 0xd8b27a;
const APPLE = 0xe2342b;
const LEAF = 0x3e9a3a;
const BTN = 0x3f7ac8;
const BTN_IDLE = 0x2a2d4a;
const GOLD = 0xffd166;
const PANEL = 0x1d1b2e;
/** Buttons are 44 points tall, the touch size Apple recommends. */
const BTN_H = 44;
/** The twins' walking sheets: frame 6 is standing facing right. */
const FACING_RIGHT = 6;
/** The horse sheets: 5 frames a row, row 1 faces right; frame 1 of a row has the legs stretched out. */
const HORSE_RIGHT = 5;
/** The horse is drawn a little smaller than its 128-point sheet, so the trail ahead shows. */
const HORSE_SCALE = 0.8;
/** Where the saddle sits on the horse's sheet frame (from the frame's bottom-middle, in sheet pixels). */
const SADDLE = { x: 0, y: -80 };
/** How much of the twin shows above the saddle (sheet pixels from the top: head and body). */
const RIDER_CROP = 58;
/** The hanging apples are drawn this high over the grass (points), where the rider's head reaches at the top of a hop. */
const HIGH_Y = 150;

/**
 * The horse ride on screen: a side view of the trail through the pasture, the twin's horse
 * trotting along with them in the saddle, logs and apples, and a scoreboard. The rules are in
 * services/horse-ride.ts.
 *
 * Phaser ideas used here (the same build as the archery range, ui/archery-range.ts):
 *  - Everything sits in one Container at a high depth in the HUD scene, built when the ride opens
 *    and destroyed when it closes. A full-screen interactive rectangle at the back takes taps: a
 *    tap anywhere hops, so the iPad needs no special button (there is a big Hop button too).
 *  - The horse stays in one place on screen and the trail scrolls past it: the logs and apples
 *    live in one Container ("trail") whose x is moved every frame to minus the horse's distance.
 *    The trees far away live in another Container that moves at a third of the speed, which
 *    makes them look farther off (parallax).
 *  - The horse is the same spritesheet as in the pasture, playing its walk animation sped up
 *    (anims.timeScale) so it trots. The twin is their walking sheet's "facing right" frame with
 *    setCrop() keeping only the top part, so they look like they are sitting in the saddle.
 *  - The game rules move on in tick(delta), which the HUD scene calls every frame.
 */
export class RidingTrail {
  private root?: Phaser.GameObjects.Container;
  private game?: RideGame;
  private names: string[] = [];
  /** The horse for each turn (spritesheet keys): the one that was saddled first. */
  private horses: HorseKey[] = [];
  private groundY = 0;
  private horseX = 0;
  private trail!: Phaser.GameObjects.Container;
  private far!: Phaser.GameObjects.Container;
  private items: Phaser.GameObjects.Container[] = [];
  private horse!: Phaser.GameObjects.Sprite;
  private rider!: Phaser.GameObjects.Sprite;
  private saddle!: Phaser.GameObjects.Graphics;
  private shadow!: Phaser.GameObjects.Ellipse;
  private progress!: Phaser.GameObjects.Container;
  private progressDot!: Phaser.GameObjects.Arc;
  private progressWidth = 0;
  private status!: Phaser.GameObjects.Text;
  private board!: Phaser.GameObjects.Container;
  private word!: Phaser.GameObjects.Text;
  private hopButton!: Phaser.GameObjects.Container;
  private endPanel?: Phaser.GameObjects.Container;
  /** The end panel's buttons, while it is up: the HUD scene sends keys and controllers to them. */
  choices?: ChoiceButtons;
  private readonly best = new RoundKeeper('horses');
  private wait?: Phaser.Time.TimerEvent;

  constructor(
    private readonly scene: Phaser.Scene,
    /** Called once the ride closes, so the scene can hand the game back. */
    private readonly onClose: () => void,
    /** 'Level' on the end panel: pick how hard it is, then play again. */
    private readonly pickLevel: () => void,
  ) {}

  get isOpen(): boolean {
    return !!this.root;
  }

  /**
   * Open with these twins (0 or 1) riding, in this order. The first rides the horse they saddled
   * (`horse`); with two players the other twin rides the other horse.
   */
  open(riders: number[], horse: HorseKey = 'horse'): void {
    if (this.root) return;
    this.horses = ridingHorses(horse, riders.length);
    this.game = new RideGame(riders, Math.floor(Math.random() * 1_000_000), difficultyOf('horses'));
    this.names = riders.map((i) => family.twins[i]!.name);
    this.draw();
    this.startRider();
  }

  /** Is the last turn over (even if its end panel isn't up yet)? */
  private get roundOver(): boolean {
    const g = this.game!;
    return g.phase === 'over' || (g.phase === 'finished' && g.turn === g.riders.length - 1);
  }

  private scores(): RoundScore[] {
    const g = this.game!;
    return g.riders.map((who, i) => ({ who, score: g.scores[i] }));
  }

  close(): void {
    if (!this.root) return;
    this.best.reset(this.roundOver ? this.scores() : undefined);
    this.wait?.remove();
    this.wait = undefined;
    // stop every tween on the ride's pictures first: a tween that finishes after its picture is
    // gone would touch a destroyed object
    this.scene.tweens.killTweensOf([...this.root.getAll(), ...this.trail.getAll()]);
    this.root.destroy();
    this.root = undefined;
    this.endPanel = undefined;
    this.choices = undefined;
    this.items = [];
    this.game = undefined;
    this.onClose();
  }

  /** Keyboard control while open. Returns true when the key was used. */
  key(e: KeyboardEvent): boolean {
    const i = rideKey(e.key);
    if (!this.root || !i) return false;
    if (!(e.repeat && i !== 'quit')) this.press(i); // holding a key down is one hop, not many
    return true;
  }

  /** A press from a key, a controller button or the screen. Hop also means "Play again" once a round is over. */
  press(i: RideInput): void {
    const g = this.game;
    if (!this.root || !g) return;
    if (i === 'quit') this.close();
    else if (g.phase === 'over') this.playAgain();
    else if (g.hop()) bus.emit('horse-ride', { kind: 'hop' } satisfies RideEvent);
  }

  /** Every frame from the HUD scene: the horse trots on. */
  tick(deltaMs: number): void {
    const g = this.game;
    if (!this.root || !g || g.phase !== 'riding') return;
    for (const e of g.step(deltaMs)) this.happened(e);
    this.place();
  }

  // ------------------------------------------------------------------ play
  private startRider(): void {
    const g = this.game!;
    const twin = family.twins[g.rider]!;
    const horse = this.horses[g.turn]!;
    this.horse.setTexture(horse, HORSE_RIGHT);
    this.horse.anims.play(`${horse}-walk-right`, true);
    this.horse.anims.timeScale = 2.4;
    this.rider.setTexture(twin.sprite, FACING_RIGHT).setCrop(0, 0, 64, RIDER_CROP);
    this.buildTrail();
    const two = g.riders.length > 1;
    this.status.setVisible(true).setText(`${two ? `${this.names[g.turn]}'s turn · ` : ''}tap or press Action to hop!`);
    this.hopButton.setVisible(true);
    this.say(two ? `${this.names[g.turn]}'s turn!` : 'Giddy up!');
    this.drawBoard();
    this.place();
  }

  /** Something happened on the trail: words, a sound, and a little animation. */
  private happened(e: RideEvent): void {
    bus.emit('horse-ride', e);
    if (e.kind === 'apple') {
      const a = this.items[e.item];
      if (a) this.scene.tweens.add({ targets: a, y: a.y - 30, alpha: 0, scale: 1.6, duration: 260, ease: 'Quad.Out' });
      this.drawBoard();
    } else if (e.kind === 'bump') {
      this.horse.anims.stop();
      this.horse.setFrame(HORSE_RIGHT);
      // the horse stops at the log, then steps over it: a slow little hop when it is time to go on
      this.scene.tweens.add({ targets: this.horse, angle: -4, duration: 180, yoyo: true });
    } else if (e.kind === 'finish') {
      this.finish();
    }
    const w = rideWords(e);
    if (w && e.kind !== 'finish') this.say(w, e.kind === 'apple' ? '#ffd166' : '#ffffff');
  }

  /** Put the horse, the rider and the scrolling trail where the rules say they are. */
  private place(): void {
    const g = this.game!;
    this.trail.x = this.horseX - g.x;
    this.far.x = this.horseX - g.x / 3;
    let lift = g.height;
    if (g.stopped) {
      // standing at a bumped log; at the end of the wait it steps up and over
      const left = g.bumpMs;
      lift = left < 400 ? Math.sin(((400 - left) / 400) * Math.PI) * 18 : 0;
    } else if (!this.horse.anims.isPlaying && g.phase === 'riding') {
      this.horse.anims.play(`${this.horses[g.turn]}-walk-right`, true);
    }
    const hopping = g.height > 0;
    if (hopping) this.horse.anims.pause();
    else if (this.horse.anims.isPaused) this.horse.anims.resume();
    if (hopping) this.horse.setFrame(HORSE_RIGHT + 1);
    const y = this.groundY - lift;
    this.horse.setPosition(this.horseX, y).setAngle(hopping ? -6 * Math.cos((Math.PI * g.hopMs) / HOP_MS) : this.horse.angle);
    const bob = !hopping && !g.stopped && this.horse.anims.currentFrame?.index === 2 ? -2 : 0;
    this.saddle.setPosition(this.horseX + SADDLE.x * HORSE_SCALE, y + SADDLE.y * HORSE_SCALE + bob);
    this.rider.setPosition(this.horseX + SADDLE.x * HORSE_SCALE, y + SADDLE.y * HORSE_SCALE + 6 + bob);
    this.shadow.setScale(1 - lift / 160);
    this.progressDot.x = (g.x / TRAIL_LENGTH) * this.progressWidth;
  }

  private finish(): void {
    const g = this.game!;
    this.hopButton.setVisible(false);
    this.status.setText('').setVisible(false);
    this.horse.anims.stop();
    this.horse.setFrame(HORSE_RIGHT).setAngle(0);
    this.say(`Great ride!  ${apples(g.scores[g.turn]!)}`, '#ffd166');
    this.scene.tweens.add({ targets: this.rider, y: this.rider.y - 12, duration: 150, yoyo: true, repeat: 1 });
    this.wait = this.scene.time.delayedCall(1800, () => {
      this.wait = undefined;
      if (!this.root || this.game !== g) return;
      g.next();
      if (g.phase === 'over') this.showEnd();
      else this.startRider();
    });
  }

  private playAgain(): void {
    this.best.reset();
    this.game!.again(Math.floor(Math.random() * 1_000_000), difficultyOf('horses'));
    this.endPanel?.destroy();
    this.endPanel = undefined;
    this.choices = undefined;
    this.startRider();
  }

  private showEnd(): void {
    const g = this.game!;
    bus.emit('horse-ride-over');
    this.status.setText('').setVisible(false);
    this.hopButton.setVisible(false);
    this.word.setAlpha(0);
    const { width, height } = viewSize(this.scene);
    const s = this.scene;
    const panel = s.add.container(width / 2, height / 2 - 10);
    panel.add(s.add.rectangle(0, 0, 400, 150, PANEL, 0.95).setStrokeStyle(3, 0xf4e9c8));
    panel.add(s.add.text(0, -48, roundMessage(g, this.names), {
      fontFamily: FONT, fontSize: '17px', color: '#ffd166', fontStyle: 'bold', align: 'center', wordWrap: { width: 370 },
    }).setOrigin(0.5).setStroke('#000000', 3));
    panel.add(s.add.text(0, -10, this.names.map((n, i) => `${n}: ${apples(g.scores[i]!)}`).join('   ·   '), {
      fontFamily: FONT, fontSize: '14px', color: '#ffffff', align: 'center',
    }).setOrigin(0.5));
    this.choices = new ChoiceButtons(s, panel, 40, 116, [
      { label: 'Ride again', run: () => this.press('shoot') },
      { label: 'Level', run: this.pickLevel },
      { label: 'Done', run: () => this.press('quit') },
    ]);
    showBest(s, panel, {
      game: 'horses', bests: this.best.keep(this.scores()), height: 150,
      won: g.scores.includes(applesOn(g.trail)),
    });
    this.endPanel = panel;
    this.root!.add(panel);
    this.drawBoard();
  }

  private say(text: string, color = '#ffffff'): void {
    this.scene.tweens.killTweensOf(this.word);
    this.word.setText(text).setColor(color).setAlpha(1).setScale(0.6);
    this.scene.tweens.add({ targets: this.word, scale: 1, duration: 220, ease: 'Back.Out' });
    this.scene.tweens.add({ targets: this.word, alpha: 0, delay: 1100, duration: 300 });
  }

  // ------------------------------------------------------------------ drawing
  private draw(): void {
    const s = this.scene;
    const { width, height } = viewSize(s);
    const cx = width / 2;
    const shade = s.add.rectangle(0, 0, width, height, 0x000000, 0.6).setOrigin(0, 0).setInteractive();
    shade.on('pointerdown', () => {
      if (this.game && this.game.phase === 'riding') this.press('shoot');
    });
    this.root = s.add.container(0, 0, [shade]).setDepth(300);
    const fw = Math.min(width - 16, 600);
    const left = cx - fw / 2;
    const right = cx + fw / 2;
    const top = 6;
    const bottom = height - 6;
    this.groundY = height - 64;
    this.horseX = left + 150;

    // sky, then the far tree line (scrolls slowly), then the grass and the dirt trail
    this.add(s.add.rectangle(cx, top, fw, height - 12, SKY).setOrigin(0.5, 0));
    this.far = s.add.container(0, 0);
    const trees = s.add.graphics();
    const horizon = Math.min(this.groundY - 40, Math.round(height * 0.45));
    const span = TRAIL_LENGTH / 3 + fw + 200;
    trees.fillStyle(TREES_FAR, 1);
    for (let x = -200; x < span; x += 26) trees.fillTriangle(x - 6, horizon, x + 13, horizon - 44 - ((x * 7) % 17), x + 32, horizon);
    trees.fillStyle(TREES, 1);
    for (let x = -190; x < span; x += 34) trees.fillTriangle(x - 4, horizon, x + 15, horizon - 26 - ((x * 5) % 11), x + 34, horizon);
    this.far.add(trees);
    this.add(this.far);
    this.add(s.add.rectangle(cx, horizon, fw, bottom - horizon, GRASS).setOrigin(0.5, 0));
    this.add(s.add.rectangle(cx, this.groundY - 6, fw, 18, DIRT).setOrigin(0.5, 0));

    // the trail's logs and apples (built per rider in buildTrail)
    this.trail = s.add.container(0, 0);
    this.add(this.trail);

    // the horse with its saddle, and the twin riding
    this.shadow = s.add.ellipse(this.horseX, this.groundY + 2, 84, 12, 0x000000, 0.25);
    this.add(this.shadow);
    this.horse = s.add.sprite(this.horseX, this.groundY, 'horse', HORSE_RIGHT).setOrigin(0.5, 1).setScale(HORSE_SCALE);
    this.add(this.horse);
    this.rider = s.add.sprite(this.horseX, this.groundY, family.twins[0]!.sprite, FACING_RIGHT).setOrigin(0.5, 1).setScale(HORSE_SCALE);
    // origin 0.5, 1 is the bottom of the whole frame, so lift the cropped sprite by what was cut off
    this.rider.setOrigin(0.5, RIDER_CROP / 96);
    this.add(this.rider);
    this.saddle = s.add.graphics();
    this.saddle.fillStyle(0x6b3a1e, 1).fillRoundedRect(-18, -4, 36, 10, 4);
    this.saddle.fillStyle(0xc0392b, 1).fillRect(-14, 4, 28, 8);
    this.saddle.fillStyle(0x3b2412, 1).fillRect(-2, 6, 3, 16);
    this.add(this.saddle);

    // curtains over the trail beyond the frame, so logs and apples outside it don't show
    if (left > 0) this.add(s.add.rectangle(0, 0, left, height, PANEL).setOrigin(0, 0));
    if (right < width) this.add(s.add.rectangle(right, 0, width - right, height, PANEL).setOrigin(0, 0));
    this.add(s.add.rectangle(cx, height / 2, fw, height - 12).setStrokeStyle(6, 0xf4e9c8));

    // how far along the trail: a line from the start to the finish flag with a dot for the horse
    this.progressWidth = 180;
    this.progress = s.add.container(cx - this.progressWidth / 2 + 40, 22);
    this.progress.add(s.add.rectangle(0, 0, this.progressWidth, 4, 0xffffff, 0.8).setOrigin(0, 0.5));
    this.progress.add(s.add.text(this.progressWidth + 6, 0, 'Finish', { fontFamily: FONT, fontSize: '11px', color: '#1d1b2e', fontStyle: 'bold' }).setOrigin(0, 0.5));
    this.progressDot = s.add.circle(0, 0, 6, 0x8a4b2a).setStrokeStyle(2, 0xffffff);
    this.progress.add(this.progressDot);
    this.add(this.progress);

    this.status = s.add.text(cx, height - 18, '', {
      fontFamily: FONT, fontSize: '13px', color: '#ffffff', fontStyle: 'bold', align: 'center', backgroundColor: '#1d1b2ecc',
      padding: { x: 8, y: 4 },
    }).setOrigin(0.5);
    this.add(this.status);
    this.word = s.add.text(cx + 40, 74, '', { fontFamily: FONT, fontSize: '22px', color: '#ffd166', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000000', 5).setAlpha(0);
    this.add(this.word);

    this.board = s.add.container(left + 14, 14);
    this.add(this.board);
    this.hopButton = this.button(right - 64, height - 40, 104, 'Hop!', () => this.press('shoot'), true);
    this.add(this.hopButton);
    this.add(this.button(right - 50, 30, 80, 'Done', () => this.press('quit')));
  }

  /** Lay the logs, the apples and the finish flag along the trail for the rider about to go. */
  private buildTrail(): void {
    const s = this.scene;
    const g = this.game!;
    this.scene.tweens.killTweensOf(this.trail.getAll());
    this.trail.removeAll(true);
    this.items = g.trail.map((item) => {
      const c = s.add.container(item.x, this.groundY);
      if (item.kind === 'log') {
        const gr = s.add.graphics();
        gr.fillStyle(WOOD, 1).fillRoundedRect(-14, -18, 28, 18, 6);
        gr.fillStyle(WOOD_END, 1).fillEllipse(10, -9, 8, 16);
        gr.lineStyle(1.5, 0x5a3a1a, 1).strokeEllipse(10, -9, 4, 9);
        c.add(gr);
      } else if (item.kind === 'apple') {
        c.add(this.apple(0, -6));
      } else {
        // an apple hanging from a low branch of an apple tree beside the trail
        const gr = s.add.graphics();
        const y = -HIGH_Y - (HIGH_APPLE - 58);
        gr.fillStyle(WOOD, 1).fillRect(-50, y - 50, 12, -y + 36);
        gr.fillStyle(LEAF, 1).fillCircle(-44, y - 70, 30).fillCircle(-70, y - 50, 20);
        gr.lineStyle(4, WOOD, 1).lineBetween(-40, y - 46, 30, y - 40);
        gr.lineStyle(1.5, 0x3b2412, 1).lineBetween(0, y - 42, 0, y - 6);
        gr.fillStyle(LEAF, 1).fillEllipse(-26, y - 50, 26, 14).fillEllipse(16, y - 46, 24, 12);
        c.add(gr);
        c.add(this.apple(0, y));
      }
      this.trail.add(c);
      return c;
    });
    // the finish: two posts with a banner
    const f = s.add.graphics({ x: TRAIL_LENGTH + 60, y: this.groundY });
    f.fillStyle(0xf4f1e8, 1).fillRect(-40, -150, 6, 150).fillRect(34, -150, 6, 150);
    for (let k = 0; k < 8; k++) f.fillStyle(k % 2 ? 0x2b2b33 : 0xffffff, 1).fillRect(-34 + k * 8.5, -150, 8.5, 20);
    this.trail.add(f);
    this.trail.x = this.horseX;
  }

  private apple(x: number, y: number): Phaser.GameObjects.Graphics {
    const a = this.scene.add.graphics({ x, y });
    a.fillStyle(APPLE, 1).fillCircle(0, 0, 7);
    a.fillStyle(0xffffff, 0.5).fillCircle(-2.5, -2.5, 2);
    a.lineStyle(2, 0x5a3a1a, 1).lineBetween(0, -6, 1, -10);
    a.fillStyle(LEAF, 1).fillEllipse(4, -9, 6, 3);
    return a;
  }

  /** The scoreboard: each rider's name and apples, and the clean jumps. */
  private drawBoard(): void {
    const g = this.game!;
    const s = this.scene;
    this.board.removeAll(true);
    const w = 150;
    const h = 14 + g.riders.length * 24;
    this.board.add(s.add.rectangle(0, 0, w, h, PANEL, 0.85).setOrigin(0, 0).setStrokeStyle(2, 0xf4e9c8));
    this.names.forEach((n, i) => {
      const y = 19 + i * 24;
      const on = i === g.turn && g.phase !== 'over';
      this.board.add(s.add.text(8, y, n, { fontFamily: FONT, fontSize: '13px', color: on ? '#ffd166' : '#ffffff', fontStyle: 'bold' }).setOrigin(0, 0.5));
      this.board.add(this.apple(100, y + 1));
      this.board.add(s.add.text(112, y, String(g.scores[i]), { fontFamily: FONT, fontSize: '13px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0, 0.5));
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
