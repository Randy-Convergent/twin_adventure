import * as Phaser from 'phaser';
import { FONT } from '../config';
import { BIRD_DOWN, BIRD_UP, DREAM_WING, makeBluebirdTextures } from '../objects/bluebird';
import {
  ChaseGame, FLIGHT_LENGTH, GATE_HALF, SKY_HEIGHT, chaseKey, getawayWords, otherRole, pathAt, roundMessage, stars,
  type ChaseEvent, type ChaseInput, type ChaseRole,
} from '../services/bird-chase';
import type { RoundScore } from '../services/bests';
import { difficultyOf } from '../services/difficulty';
import { bus } from '../services/event-bus';
import { family } from '../services/family';
import { RoundKeeper, showBest } from './best-score';
import { ChoiceButtons } from './choice-buttons';
import { viewSize } from './view';

const SKY_TOP = 0x8f8fe0;
const SKY_LOW = 0xffd3e2;
const HILL_FAR = 0xb9b4ea;
const HILL = 0x9ad0a4;
const GRASS = 0x7cc27a;
const GRASS_EDGE = 0x5aa565;
const PILLOWS = [0xffb3c7, 0xa9d6ff, 0xfff0a8, 0xc9b6ff] as const;
const PILLOW_EDGE = 0x5b4a7a;
const CLOUD = 0xffffff;
const CLOUD_SHADE = 0xdfe3fa;
const STAR = 0xffd166;
const STAR_EDGE = 0xb8791a;
const BTN = 0x3f7ac8;
const BTN_IDLE = 0x2a2d4a;
const GOLD = 0xffd166;
const PANEL = 0x1d1b2e;
/** Buttons are 44 points tall, the touch size Apple recommends. */
const BTN_H = 44;
/** One pillow in a stack (points). */
const PILLOW_H = 20;
/** Cubby's sheet: 3 frames a row; row 2 walks right (6 standing, 7 and 8 mid-stride); frame 0 sits. */
const CUBBY_SIT = 0;
const CUBBY_LEAP = 7;
const CUBBY_SCALE = 0.9;
/** The bird pictures are drawn at twice their size on screen. */
const BIRD_SCALE = 0.5;
/** How long a wing beat shows (ms), and how often the one the game flies beats its wings. */
const BEAT_MS = 170;
const PARTNER_BEAT_MS = 420;

/**
 * Cubby and the bird on screen: a dreamy sky that scrolls by, pillow stacks and clouds, Cubby with
 * her dream wings and the little blue bird. The rules are in services/bird-chase.ts.
 *
 * Phaser ideas used here (the same build as the horse ride, ui/riding-trail.ts):
 *  - Everything sits in one Container at a high depth in the HUD scene, built when the game opens
 *    and destroyed when it closes. A full-screen interactive rectangle at the back takes taps, so
 *    a tap anywhere flaps.
 *  - The flyer stays at one place across the screen and the sky scrolls past: pillows, clouds and
 *    stars live in one Container whose x moves every frame. The hills move slower (parallax).
 *  - Cubby is her drawn walking sheet, unchanged, inside a small Container with a wing picture
 *    behind her and one in front. Moving or tilting the Container moves all three together.
 *  - A wing beat is only a scaleY that swings from 1 (up) to below 0 (flipped down) and back.
 *  - The game rules move on in tick(delta), which the HUD scene calls every frame.
 */
export class BirdChase {
  private root?: Phaser.GameObjects.Container;
  private game?: ChaseGame;
  private names: string[] = [];
  private groundY = 0;
  private left = 0;
  private right = 0;
  private sky!: Phaser.GameObjects.Container;
  private hills!: Phaser.GameObjects.Container;
  private starPics: Phaser.GameObjects.Graphics[] = [];
  private cubby!: Phaser.GameObjects.Container;
  private cat!: Phaser.GameObjects.Sprite;
  private wings: Phaser.GameObjects.Image[] = [];
  private bird!: Phaser.GameObjects.Image;
  private shadow!: Phaser.GameObjects.Ellipse;
  /** How far apart Cubby and the bird are drawn; it eases toward the game's `lead`. */
  private lead = 0;
  /** Milliseconds since each one's last flap (the wing beats). */
  private sinceFlap: Record<ChaseRole, number> = { cubby: 0, bird: 0 };
  private progressDot!: Phaser.GameObjects.Arc;
  private readonly progressWidth = 150;
  private status!: Phaser.GameObjects.Text;
  private board!: Phaser.GameObjects.Container;
  private word!: Phaser.GameObjects.Text;
  private flapButton!: Phaser.GameObjects.Container;
  private endPanel?: Phaser.GameObjects.Container;
  /** The end panel's buttons, while it is up: the HUD scene sends keys and controllers to them. */
  choices?: ChoiceButtons;
  private readonly best = new RoundKeeper('bird');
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

  /** Open with these twins (0 or 1) flying, in this order, as Cubby or as the bird. */
  open(players: number[], role: ChaseRole = 'cubby'): void {
    if (this.root) return;
    this.game = new ChaseGame(players, role, newSeed(), difficultyOf('bird'));
    this.names = players.map((i) => family.twins[i]!.name);
    this.draw();
    this.startTurn();
  }

  /** Is the last turn over (even if its end panel isn't up yet)? */
  private get roundOver(): boolean {
    const g = this.game!;
    return g.phase === 'over' || (g.phase === 'finished' && g.turn === g.players.length - 1);
  }

  private scores(): RoundScore[] {
    const g = this.game!;
    return g.players.map((who, i) => ({ who, score: g.scores[i] }));
  }

  close(): void {
    if (!this.root) return;
    this.best.reset(this.roundOver ? this.scores() : undefined);
    this.wait?.remove();
    this.wait = undefined;
    // stop every tween on the game's pictures first: a tween that finishes after its picture is
    // gone would touch a destroyed object
    this.scene.tweens.killTweensOf([...this.root.getAll(), ...this.sky.getAll()]);
    this.root.destroy();
    this.root = undefined;
    this.endPanel = undefined;
    this.choices = undefined;
    this.starPics = [];
    this.wings = [];
    this.game = undefined;
    this.onClose();
  }

  /** Keyboard control while open. Returns true when the key was used. */
  key(e: KeyboardEvent): boolean {
    const i = chaseKey(e.key);
    if (!this.root || !i) return false;
    if (!(e.repeat && i !== 'quit')) this.press(i); // holding a key down is one flap, not many
    return true;
  }

  /** A press from a key, a controller button or the screen. Flap also means "Play again" once a round is over. */
  press(i: ChaseInput): void {
    const g = this.game;
    if (!this.root || !g) return;
    if (i === 'quit') this.close();
    else if (g.phase === 'over') this.playAgain(i === 'switch' ? otherRole(g.role) : g.role);
    else if (i === 'shoot' && g.flap()) {
      this.sinceFlap[g.role] = 0;
      bus.emit('bird-chase', { kind: 'flap' } satisfies ChaseEvent);
    }
  }

  /** Every frame from the HUD scene: the flight goes on. */
  tick(deltaMs: number): void {
    const g = this.game;
    if (!this.root || !g) return;
    this.beatWings(deltaMs);
    if (g.phase !== 'flying') return;
    for (const e of g.step(deltaMs)) this.happened(e);
    if (g.phase !== 'flying') return; // the goodbye animation has taken over
    this.lead += (g.lead - this.lead) * Math.min(1, deltaMs / 500);
    this.place();
  }

  // ------------------------------------------------------------------ play
  private startTurn(): void {
    const g = this.game!;
    this.scene.tweens.killTweensOf([this.cubby, this.bird]);
    this.lead = g.lead;
    this.sinceFlap = { cubby: 0, bird: 0 };
    this.cat.anims.stop();
    this.cat.setFrame(CUBBY_LEAP);
    this.cubby.setAngle(0);
    this.bird.setAngle(0).setAlpha(1);
    for (const w of this.wings) w.setVisible(true);
    this.buildSky();
    const two = g.players.length > 1;
    this.status.setVisible(true).setText('Tap or press Action to flap!');
    this.flapButton.setVisible(true);
    const go = g.role === 'cubby' ? 'Follow that bird!' : 'Fly, little bird!';
    this.say(two ? `${this.names[g.turn]}'s turn!` : go);
    this.drawBoard();
    this.place();
  }

  /** Something happened in the sky: words, a sound, and a little animation. */
  private happened(e: ChaseEvent): void {
    bus.emit('bird-chase', e);
    if (e.kind === 'star') {
      const s = this.starPics[e.item];
      if (s) this.scene.tweens.add({ targets: s, y: s.y - 26, alpha: 0, scale: 1.7, duration: 260, ease: 'Quad.Out' });
      this.drawBoard();
    } else if (e.kind === 'bump') this.say('Boing! So soft!');
    else if (e.kind === 'finish') this.finish();
  }

  /** Put the flyers and the scrolling sky where the rules say they are. */
  private place(): void {
    const g = this.game!;
    const me = this.flyerX(g.role);
    this.sky.x = me - g.x;
    this.hills.x = this.left - g.x / 4;
    // the one the game flies follows the easy way through, with a little bob
    const partner = otherRole(g.role);
    const ahead = partner === 'bird' ? this.lead : -this.lead;
    const wave = (this.sinceFlap[partner] / PARTNER_BEAT_MS) * Math.PI * 2;
    const partnerY = pathAt(this.game!.sky.gates, Math.max(0, g.x + ahead)) + Math.sin(wave) * 5;
    const spot: Record<ChaseRole, { x: number; y: number }> = {
      [g.role]: { x: me, y: g.y },
      [partner]: { x: me + ahead, y: partnerY },
    } as Record<ChaseRole, { x: number; y: number }>;
    this.cubby.setPosition(spot.cubby.x, this.groundY - spot.cubby.y);
    this.bird.setPosition(spot.bird.x, this.groundY - spot.bird.y);
    const tilt = Phaser.Math.Clamp(-g.vy / 14, -14, 14);
    (g.role === 'cubby' ? this.cubby : this.bird).setAngle(g.grounded || g.bumpMs > 0 ? 0 : tilt);
    // on the grass Cubby runs, with the same walk as in the neighborhood
    if (g.role === 'cubby' && g.grounded) {
      this.cat.anims.play('cubby-walk-right', true);
      this.cat.anims.timeScale = 1.8;
    } else {
      this.cat.anims.stop();
      this.cat.setFrame(CUBBY_LEAP);
    }
    this.shadow.setPosition(me, this.groundY + 3).setScale(1 - g.y / (SKY_HEIGHT * 1.4));
    this.progressDot.x = (g.x / FLIGHT_LENGTH) * this.progressWidth;
  }

  /** Where the flyer stays on screen: Cubby at the left with the bird ahead, or the bird with room for Cubby behind. */
  private flyerX(role: ChaseRole): number {
    return this.left + (role === 'cubby' ? 130 : 300);
  }

  private beatWings(deltaMs: number): void {
    const g = this.game!;
    for (const r of ['cubby', 'bird'] as const) {
      this.sinceFlap[r] += deltaMs;
      // the one nobody steers keeps a steady beat (and both do while they say goodbye)
      if ((r !== g.role || g.phase !== 'flying') && this.sinceFlap[r] > PARTNER_BEAT_MS) this.sinceFlap[r] -= PARTNER_BEAT_MS;
    }
    this.bird.setTexture(this.sinceFlap.bird < BEAT_MS ? BIRD_DOWN : BIRD_UP);
    const t = Math.min(1, this.sinceFlap.cubby / (BEAT_MS * 1.6));
    const swing = 1 - 1.5 * Math.sin(Math.PI * t); // 1 is up, below 0 is flipped down
    this.wings.forEach((w) => w.setScale(BIRD_SCALE, BIRD_SCALE * (Math.abs(swing) < 0.12 ? 0.12 : swing)));
  }

  /** The end of a flight: the bird zooms off over the clouds, and Cubby glides down and sits. */
  private finish(): void {
    const g = this.game!;
    const s = this.scene;
    this.flapButton.setVisible(false);
    this.status.setText('').setVisible(false);
    this.shadow.setScale(0);
    this.say(getawayWords(g.role, family.cat2), '#ffd166', 1900);
    this.root!.bringToTop(this.bird); // it flies past in front of the words
    this.bird.setAngle(-20);
    s.tweens.add({ targets: this.bird, x: this.right - 30, y: 40, duration: 1300, ease: 'Sine.In' });
    s.tweens.add({ targets: this.bird, alpha: 0, delay: 1100, duration: 300 });
    this.cubby.setAngle(0);
    s.tweens.add({
      targets: this.cubby, y: this.groundY - 28, duration: 900, ease: 'Sine.InOut',
      onComplete: () => {
        for (const w of this.wings) w.setVisible(false);
        this.cat.setFrame(CUBBY_SIT);
      },
    });
    this.wait = s.time.delayedCall(2400, () => {
      this.wait = undefined;
      if (!this.root || this.game !== g) return;
      g.next();
      if (g.phase === 'over') this.showEnd();
      else this.startTurn();
    });
  }

  private playAgain(role: ChaseRole): void {
    this.best.reset();
    this.game!.again(newSeed(), role, difficultyOf('bird'));
    this.endPanel?.destroy();
    this.endPanel = undefined;
    this.choices = undefined;
    this.startTurn();
  }

  private showEnd(): void {
    const g = this.game!;
    bus.emit('bird-chase-over');
    this.scene.tweens.killTweensOf(this.word);
    this.word.setAlpha(0);
    const { width, height } = viewSize(this.scene);
    const s = this.scene;
    const panel = s.add.container(width / 2, height / 2 - 10);
    panel.add(s.add.rectangle(0, 0, 490, 150, PANEL, 0.95).setStrokeStyle(3, 0xf4e9c8));
    panel.add(s.add.text(0, -48, roundMessage(g, this.names), {
      fontFamily: FONT, fontSize: '17px', color: '#ffd166', fontStyle: 'bold', align: 'center', wordWrap: { width: 390 },
    }).setOrigin(0.5).setStroke('#000000', 3));
    panel.add(s.add.text(0, -10, this.names.map((n, i) => `${n}: ${stars(g.scores[i]!)}`).join('   ·   '), {
      fontFamily: FONT, fontSize: '14px', color: '#ffffff', align: 'center',
    }).setOrigin(0.5));
    this.choices = new ChoiceButtons(s, panel, 40, 106, [
      { label: 'Fly again', run: () => this.press('shoot') },
      { label: g.role === 'cubby' ? 'Be the bird' : `Be ${family.cat2}`, run: () => this.press('switch') },
      { label: 'Level', run: this.pickLevel },
      { label: 'Done', run: () => this.press('quit') },
    ]);
    showBest(s, panel, {
      game: 'bird', bests: this.best.keep(this.scores()), height: 150,
      won: g.scores.includes(g.sky.stars.length),
    });
    this.endPanel = panel;
    this.root!.add(panel);
    this.drawBoard();
  }

  private say(text: string, color = '#ffffff', hold = 1100): void {
    this.scene.tweens.killTweensOf(this.word);
    this.word.setText(text).setColor(color).setAlpha(1).setScale(0.6);
    this.scene.tweens.add({ targets: this.word, scale: 1, duration: 220, ease: 'Back.Out' });
    this.scene.tweens.add({ targets: this.word, alpha: 0, delay: hold, duration: 300 });
  }

  // ------------------------------------------------------------------ drawing
  private draw(): void {
    const s = this.scene;
    makeBluebirdTextures(s);
    const { width, height } = viewSize(s);
    const cx = width / 2;
    const shade = s.add.rectangle(0, 0, width, height, 0x000000, 0.6).setOrigin(0, 0).setInteractive();
    shade.on('pointerdown', () => {
      if (this.game?.phase === 'flying') this.press('shoot');
    });
    this.root = s.add.container(0, 0, [shade]).setDepth(300);
    const fw = Math.min(width - 16, 600);
    this.left = cx - fw / 2;
    this.right = cx + fw / 2;
    const top = 6;
    const bottom = height - 6;
    this.groundY = height - 64;

    // a sunset sky (a gradient: each corner of the rectangle has its own color), then soft hills
    const air = s.add.graphics();
    air.fillGradientStyle(SKY_TOP, SKY_TOP, SKY_LOW, SKY_LOW, 1).fillRect(this.left, top, fw, this.groundY - top);
    this.add(air);
    this.hills = s.add.container(this.left, 0);
    const h = s.add.graphics();
    for (let x = 0; x < FLIGHT_LENGTH / 4 + fw + 200; x += 170) {
      h.fillStyle(HILL_FAR, 1).fillEllipse(x + 60, this.groundY, 240, 130);
      h.fillStyle(HILL, 1).fillEllipse(x, this.groundY + 6, 220, 76);
    }
    this.hills.add(h);
    this.add(this.hills);

    // pillows, clouds and stars (built for each flight in buildSky), then the grass in front
    this.sky = s.add.container(0, 0);
    this.add(this.sky);
    this.add(s.add.rectangle(cx, this.groundY, fw, bottom - this.groundY, GRASS).setOrigin(0.5, 0));
    this.add(s.add.rectangle(cx, this.groundY, fw, 4, GRASS_EDGE).setOrigin(0.5, 0));

    this.shadow = s.add.ellipse(0, this.groundY + 3, 50, 8, 0x000000, 0.25);
    this.add(this.shadow);
    this.bird = s.add.image(0, 0, BIRD_UP).setScale(BIRD_SCALE);
    this.add(this.bird);
    // Cubby between her two wings: the far one a little behind and up, the near one on her shoulder
    this.cat = s.add.sprite(0, 0, 'cubby', CUBBY_LEAP).setScale(CUBBY_SCALE);
    const wing = (x: number, y: number) => s.add.image(x, y, DREAM_WING).setOrigin(0.8, 0.85).setScale(BIRD_SCALE);
    const far = wing(9, -5).setTint(0xd5dcf5);
    const near = wing(3, -1);
    this.wings = [far, near];
    this.cubby = s.add.container(0, 0, [far, this.cat, near]);
    this.add(this.cubby);

    // curtains over the sky beyond the frame, so pillows outside it don't show
    if (this.left > 0) this.add(s.add.rectangle(0, 0, this.left, height, PANEL).setOrigin(0, 0));
    if (this.right < width) this.add(s.add.rectangle(this.right, 0, width - this.right, height, PANEL).setOrigin(0, 0));
    this.add(s.add.rectangle(cx, height / 2, fw, height - 12).setStrokeStyle(6, 0xf4e9c8));

    // how far along the flight: a line with a dot
    const progress = s.add.container(cx - this.progressWidth / 2 + 60, 22);
    progress.add(s.add.rectangle(-12, 0, this.progressWidth + 24, 20, PANEL, 0.6).setOrigin(0, 0.5)); // so it shows over a white cloud too
    progress.add(s.add.rectangle(0, 0, this.progressWidth, 4, 0xffffff, 0.8).setOrigin(0, 0.5));
    this.progressDot = s.add.circle(0, 0, 6, 0x4f9be8).setStrokeStyle(2, 0xffffff);
    progress.add(this.progressDot);
    this.add(progress);

    this.status = s.add.text(cx, height - 26, '', {
      fontFamily: FONT, fontSize: '13px', color: '#ffffff', fontStyle: 'bold', align: 'center', backgroundColor: '#1d1b2ecc',
      padding: { x: 8, y: 4 },
    }).setOrigin(0.5);
    this.add(this.status);
    this.word = s.add.text(cx, 84, '', { fontFamily: FONT, fontSize: '22px', color: '#ffd166', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000000', 5).setAlpha(0);
    this.add(this.word);

    this.board = s.add.container(this.left + 14, 14);
    this.add(this.board);
    this.flapButton = this.button(this.right - 64, height - 34, 104, 'Flap!', () => this.press('shoot'), true);
    this.add(this.flapButton);
    this.add(this.button(this.right - 50, 34, 80, 'Done', () => this.press('quit')));
  }

  /** Stack the pillows, puff up the clouds and hang the stars for the flight about to start. */
  private buildSky(): void {
    const s = this.scene;
    const { gates, stars: starSpots } = this.game!.sky;
    const { gapHalf } = this.game!.rules;
    s.tweens.killTweensOf(this.sky.getAll());
    this.sky.removeAll(true);
    gates.forEach((gate, n) => {
      const g = s.add.graphics({ x: gate.x, y: this.groundY });
      // pillows from the grass up to the opening, squashed a little so they fill it exactly
      const high = gate.gap - gapHalf;
      const count = Math.max(1, Math.round(high / PILLOW_H));
      const ph = high / count;
      for (let k = 0; k < count; k++) {
        const wide = GATE_HALF * 2 + ((k + n) % 2 ? 0 : 6);
        g.fillStyle(PILLOWS[(k + n) % PILLOWS.length]!, 1).fillRoundedRect(-wide / 2, -(k + 1) * ph, wide, ph, ph / 2.2);
        g.lineStyle(1.5, PILLOW_EDGE, 1).strokeRoundedRect(-wide / 2, -(k + 1) * ph, wide, ph, ph / 2.2);
        g.fillStyle(0xffffff, 0.45).fillEllipse(-wide / 5, -(k + 0.72) * ph, wide / 3, ph / 5);
      }
      // a tower of cloud puffs from the opening up past the top of the screen
      const base = -(gate.gap + gapHalf);
      const topY = -this.groundY - 20;
      for (const [grow, color] of [[2, PILLOW_EDGE], [0, CLOUD]] as const) {
        g.fillStyle(color, 1);
        for (let y = base - 14; y > topY; y -= 17) {
          const lean = Math.round((base - y) / 17) % 2 ? 5 : -5;
          g.fillCircle(lean - 11, y, 14 + grow).fillCircle(lean + 11, y - 3, 14 + grow);
        }
      }
      g.fillStyle(CLOUD_SHADE, 1).fillEllipse(-8, base - 8, 20, 6).fillEllipse(10, base - 10, 14, 5);
      this.sky.add(g);
    });
    this.starPics = starSpots.map((at) => {
      const g = star(s, at.x, this.groundY - at.y);
      this.sky.add(g);
      return g;
    });
  }

  /** The scoreboard: each twin's name and stars, side by side. */
  private drawBoard(): void {
    const g = this.game!;
    const s = this.scene;
    this.board.removeAll(true);
    const each = 104;
    this.board.add(s.add.rectangle(0, 0, 8 + this.names.length * each, 34, PANEL, 0.85).setOrigin(0, 0).setStrokeStyle(2, 0xf4e9c8));
    this.names.forEach((n, i) => {
      const x = 8 + i * each;
      const on = i === g.turn && g.phase !== 'over';
      this.board.add(s.add.text(x, 17, n, { fontFamily: FONT, fontSize: '13px', color: on ? '#ffd166' : '#ffffff', fontStyle: 'bold' }).setOrigin(0, 0.5));
      this.board.add(star(s, x + 70, 17).setScale(0.75));
      this.board.add(s.add.text(x + 80, 17, String(g.scores[i]), { fontFamily: FONT, fontSize: '13px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0, 0.5));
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

function newSeed(): number {
  return Math.floor(Math.random() * 1_000_000);
}

function star(s: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Graphics {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 4.5 : 10;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    return new Phaser.Math.Vector2(Math.cos(a) * r, Math.sin(a) * r);
  });
  const g = s.add.graphics({ x, y });
  g.fillStyle(STAR, 1).fillPoints(pts, true);
  g.lineStyle(1.5, STAR_EDGE, 1).strokePoints(pts, true);
  return g;
}
