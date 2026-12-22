import * as Phaser from 'phaser';
import { FONT } from '../config';
import { addMuteButton } from '../audio/mute-button';
import { afterParty, birthday, credits, isPlaceholder, letterPages, named, PartyShow, preview, SONG, type PartyEvent, type Phase } from '../services/birthday';
import { bus } from '../services/event-bus';
import { faceFor, family } from '../services/family';
import { KEYS, PAD, PadReader, connectedPads, keyButton, padsForTwo, playerCount } from '../services/players';
import { latestSave, setResume } from '../services/save';
import { useUiCamera, viewSize } from '../ui/view';

const PANEL = 0x1d1b2e;
const CREAM = 0xf4e9c8;
const GOLD = '#ffd166';
/** Pink for the first twin and mint for the second, like their bike helmets. */
const CAKES = [{ icing: 0xf7a8c4, cake: 0xe9789f }, { icing: 0xa9e5cb, cake: 0x66bd9b }] as const;
const CONFETTI = [0xffd166, 0xf7a8c4, 0xa9e5cb, 0x8fc7ff, 0xc9a6ff, 0xffffff];
/** Where each twin and her cake are, from the middle of the screen. */
const TWIN_X = 46;
/** How fast the credits roll (points a second), and how much faster while a finger or key is held. */
const ROLL = 34;
const ROLL_FAST = 5;

/** Who stands where around the table (points from the middle). Another guest is one more line here. */
const GUESTS = [
  { who: family.friend2, x: -262 },
  { who: family.friend1, x: -204 },
  { who: family.parent2, x: -142 },
  { who: family.parent, x: 142 },
  { who: family.friend3, x: 204 },
] as const;
const PETS = [
  { sprite: 'stormy', anim: 'stormy-sit', x: -176, scale: 0.7 },
  { sprite: 'cubby', anim: 'cubby-sit', x: 176, scale: 0.7 },
  { sprite: 'lilly', anim: 'lilly-wag', x: 262, scale: 0.9 },
] as const;

/**
 * The birthday ending: a surprise party in the backyard, then a letter and the credits. The order
 * of things and what a press does are in services/birthday.ts, and every word is in
 * content/birthday.json.
 *
 * Phaser ideas used here:
 *  - It is a scene of its own, like EndScene: World stops while it runs, and starts again from its
 *    save afterwards.
 *  - The party is drawn once and stays. The letter and the credits are Containers (groups of
 *    objects) laid over it, so taking them away is one destroy().
 *  - Confetti is a particle emitter: one tiny picture that Phaser copies, tints and drops, far
 *    cheaper than a sprite for each piece.
 *  - The credits are one tall Container moved up a little every frame.
 */
export class PartyScene extends Phaser.Scene {
  private show!: PartyShow;
  private previewing = false;
  private pages: string[] = [];
  private pads = [new PadReader(), new PadReader()];
  /** Fingers and keys down now: holding one rolls the credits faster. */
  private held = new Set<string>();
  private flames: Phaser.GameObjects.Ellipse[][] = [];
  private twins: Phaser.GameObjects.Sprite[] = [];
  private people: Phaser.GameObjects.Sprite[] = [];
  private confetti!: Phaser.GameObjects.Particles.ParticleEmitter;
  private banner!: Phaser.GameObjects.Text;
  private words!: Phaser.GameObjects.Text;
  private prompt!: Phaser.GameObjects.Text;
  private overlay?: Phaser.GameObjects.Container;
  private roll?: { box: Phaser.GameObjects.Container; end: number };

  constructor() {
    super('party');
  }

  create(): void {
    bus.emit('update-safe', false); // a new version must not reload the page in the middle of the party
    useUiCamera(this);
    this.previewing = preview() !== undefined;
    this.pages = letterPages(this.previewing);
    this.show = new PartyShow(birthday.candles, this.pages.length);
    this.pads = [new PadReader(), new PadReader()];
    this.held.clear();
    this.flames = [];
    this.twins = [];
    this.people = [];
    this.overlay = undefined;
    this.roll = undefined;

    this.drawYard();
    this.drawPeople();
    this.drawTable();
    this.drawConfetti();
    const { width, height } = viewSize(this);
    const text = (y: number, size: number, color: string) => this.add.text(width / 2, y, '', {
      fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: 'bold', align: 'center', wordWrap: { width: width - 40 },
    }).setOrigin(0.5).setStroke('#1d1b2e', 6).setDepth(20);
    this.banner = text(62, 30, GOLD);
    this.words = text(height - 50, 22, '#ffffff');
    this.prompt = text(height - 18, 15, '#ffffff');
    this.tweens.add({ targets: this.prompt, alpha: 0.45, duration: 700, yoyo: true, repeat: -1 });
    const mute = addMuteButton(this, 28, height - 28);

    this.cameras.main.fadeIn(500);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.includes(mute)) return;
      this.held.add(`finger${p.id}`);
      this.press(p.x < this.scale.width / 2 ? 0 : 1); // a tap is for the cake on that side
    });
    const lift = (p: Phaser.Input.Pointer) => this.held.delete(`finger${p.id}`);
    this.input.on('pointerup', lift);
    this.input.on('pointerupoutside', lift);
    this.input.keyboard?.addCapture('SPACE,TAB');
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      const pressed = (l: Parameters<typeof keyButton>[0]) => ['action', 'jump'].includes(keyButton(l, e.code) ?? '');
      const twin = playerCount() === 1 ? undefined : pressed(KEYS.p1) ? 0 : pressed(KEYS.p2) ? 1 : undefined;
      if (e.repeat || (twin === undefined && !pressed(KEYS.one))) return;
      this.held.add(e.code);
      this.press(twin);
    });
    this.input.keyboard?.on('keyup', (e: KeyboardEvent) => this.held.delete(e.code));
    const letGo = () => this.held.clear(); // a key let go while the game is in the background sends no keyup
    this.game.events.on(Phaser.Core.Events.BLUR, letGo);
    this.events.once('shutdown', () => this.game.events.off(Phaser.Core.Events.BLUR, letGo));

    this.enter('surprise');
    bus.emit('party', { kind: 'phase', phase: 'surprise' } satisfies PartyEvent);
  }

  update(_time: number, delta: number): void {
    this.happened(this.show.step(delta));
    this.readPads();
    const r = this.roll;
    if (r) {
      r.box.y -= (ROLL * (this.held.size ? ROLL_FAST : 1) * delta) / 1000;
      if (r.box.y <= r.end) {
        this.roll = undefined;
        this.happened(this.show.creditsDone());
      }
    }
  }

  /** Used by the e2e test. */
  get phase(): Phase {
    return this.show.phase;
  }

  // ------------------------------------------------------------------ input
  private readPads(): void {
    const pads = connectedPads(navigator.getGamepads?.() ?? []);
    const two = playerCount() === 2;
    const mine = two ? padsForTwo(pads) : [pads[0], pads[1]];
    this.pads.forEach((r, i) => {
      r.read(mine[i]);
      const a = `pad${i}`;
      if (!mine[i]?.buttons[PAD.a]?.pressed) this.held.delete(a);
      if (r.pressed.has(PAD.a)) this.held.add(a);
      if (r.pressed.has(PAD.a) || r.pressed.has(PAD.b) || r.pressed.has(PAD.start)) this.press(two ? i : undefined);
    });
  }

  private press(twin?: number): void {
    this.happened(this.show.press(twin));
  }

  // ------------------------------------------------------------------ the show
  private happened(events: PartyEvent[]): void {
    for (const e of events) {
      bus.emit('party', e);
      if (e.kind === 'phase') this.enter(e.phase);
      else if (e.kind === 'line') this.sing(e.line);
      else if (e.kind === 'blow') this.blowOut(e.twin, e.candle);
      else this.drawLetter(e.page);
    }
  }

  private enter(phase: Phase): void {
    const say = (words: string, prompt: string) => {
      this.words.setText(words);
      this.prompt.setText(prompt);
    };
    switch (phase) {
      case 'surprise':
        this.banner.setText('SURPRISE!').setScale(0.2);
        this.tweens.add({ targets: this.banner, scale: 1.3, duration: 600, ease: 'Back.Out' });
        say('', 'Tap to start the party');
        this.burst(60);
        this.hop(this.people, 2);
        break;
      case 'song':
        this.tweens.killTweensOf(this.banner);
        this.banner.setScale(1).setText(named(birthday.banner));
        say('', '');
        this.sing(0);
        break;
      case 'wish':
        say('Make a wish!', playerCount() === 2 ? 'Press your button to blow out your candles' : 'Tap to blow out the candles');
        break;
      case 'cheer':
        say('Hooray!', '');
        this.burst(120);
        this.hop([...this.people, ...this.twins], 5);
        break;
      case 'letter':
        say('', '');
        this.drawLetter(0);
        break;
      case 'credits':
        say('', '');
        this.drawCredits();
        break;
      case 'end':
        this.drawEnd();
        break;
      case 'over':
        this.leave();
    }
  }

  private sing(line: number): void {
    this.words.setText(`♪ ${named(SONG[line]!.text)} ♪`).setScale(0.9);
    this.tweens.add({ targets: this.words, scale: 1, duration: 250, ease: 'Back.Out' });
    this.hop(this.people.filter((_, i) => i % 2 === line % 2), 1);
  }

  private blowOut(twin: number, candle: number): void {
    const f = this.flames[twin]?.[candle];
    if (!f) return;
    this.tweens.killTweensOf(f);
    f.setVisible(false);
    const smoke = this.add.circle(f.x, f.y, 3, 0xffffff, 0.6).setDepth(12);
    this.tweens.add({ targets: smoke, y: f.y - 26, x: f.x + 6, scale: 2, alpha: 0, duration: 700, onComplete: () => smoke.destroy() });
  }

  /** Back to the neighborhood, with the party quest done (or to the title, when a preview came straight here). */
  private leave(): void {
    const save = afterParty(latestSave());
    this.cameras.main.fadeOut(700);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      if (save) setResume(save);
      this.scene.start(save ? 'world' : 'title');
    });
  }

  private hop(who: Phaser.GameObjects.Sprite[], times: number): void {
    who.forEach((s, i) => {
      const y = s.getData('y') as number;
      this.tweens.killTweensOf(s);
      s.setY(y);
      this.tweens.add({ targets: s, y: y - 14, duration: 170, delay: (i % 4) * 60, yoyo: true, repeat: times - 1, ease: 'Quad.Out' });
    });
  }

  private burst(n: number): void {
    const { width } = viewSize(this);
    for (const x of [0.2, 0.5, 0.8]) this.confetti.explode(Math.round(n / 3), width * x, 30);
  }

  // ------------------------------------------------------------------ the party
  /** The y of the ground the guests stand on. */
  private get floor(): number {
    return viewSize(this).height * 0.62;
  }

  private drawYard(): void {
    const { width, height } = viewSize(this);
    const g = this.add.graphics();
    const horizon = this.floor - 62;
    // an evening sky, a few stars
    g.fillGradientStyle(0x2b2a5c, 0x2b2a5c, 0xf29e7a, 0xf29e7a, 1).fillRect(0, 0, width, horizon);
    g.fillStyle(0xffffff, 0.8);
    for (let i = 0; i < 26; i++) g.fillRect((i * 97 + 31) % width, (i * 41 + 13) % (horizon * 0.5), 1.5, 1.5);
    // the cedar fence and the lawn
    for (let x = 0; x < width; x += 14) {
      g.fillStyle((x / 14) % 2 ? 0xa8683f : 0xb5744a, 1).fillRect(x, horizon - 34, 13, 48);
      g.fillStyle(0x8a5230, 1).fillRect(x + 13, horizon - 34, 1, 48);
    }
    g.fillStyle(0x8a5230, 1).fillRect(0, horizon - 28, width, 3).fillRect(0, horizon + 2, width, 3);
    g.fillGradientStyle(0x4f9450, 0x4f9450, 0x3c7a45, 0x3c7a45, 1).fillRect(0, horizon + 12, width, height - horizon);
    // string lights along the top of the yard
    const dip = (x: number) => 104 + 20 * Math.sin(((x % 160) / 160) * Math.PI);
    g.lineStyle(1.5, PANEL, 1).beginPath().moveTo(0, dip(0));
    for (let x = 4; x <= width; x += 4) g.lineTo(x, dip(x));
    g.strokePath();
    for (let x = 14, i = 0; x < width; x += 22, i++) {
      const c = CONFETTI[i % 5]!;
      const glow = this.add.circle(x, dip(x) + 6, 8, c, 0.3);
      this.add.circle(x, dip(x) + 6, 3.5, c);
      this.tweens.add({ targets: glow, alpha: 0.4, scale: 0.7, duration: 900, delay: (i % 4) * 220, yoyo: true, repeat: -1 });
    }
    // balloons tied to the table's ends
    [-1, 1].forEach((side) => [0, 1, 2].forEach((i) => {
      const x = width / 2 + side * (104 + i * 13);
      const y = this.floor - 82 - (i % 2) * 20;
      const b = this.add.container(0, 0, [
        this.add.graphics().lineStyle(1, 0xffffff, 0.7).lineBetween(x, y + 14, width / 2 + side * 98, this.floor + 14),
        this.add.ellipse(x, y, 22, 27, CONFETTI[(i + (side > 0 ? 3 : 0)) % 5]!).setStrokeStyle(1.5, PANEL),
        this.add.ellipse(x - 4, y - 6, 5, 8, 0xffffff, 0.6),
      ]);
      this.tweens.add({ targets: b, y: -4, duration: 1300 + i * 200, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    }));
  }

  private drawPeople(): void {
    const mid = viewSize(this).width / 2;
    const stand = (sprite: string, x: number, y: number, scale: number) => {
      this.add.ellipse(mid + x, y - 1, 40 * scale, 9 * scale, 0x000000, 0.25);
      return this.add.sprite(mid + x, y, sprite, 0).setOrigin(0.5, 1).setScale(scale).setData('y', y);
    };
    this.people = GUESTS.map((g) => stand(g.who.sprite, g.x, this.floor + 16, 1));
    // the twins stand behind the table, each at her own cake
    // (set back a little, so their faces show over the candles)
    this.twins = family.twins.map((t, i) => stand(t.sprite, i ? TWIN_X : -TWIN_X, this.floor - 8, 1.05));
    for (const p of PETS) stand(p.sprite, p.x, this.floor + 52, p.scale).play(p.anim).setDepth(6);
  }

  private drawTable(): void {
    const mid = viewSize(this).width / 2;
    const top = this.floor + 2;
    const g = this.add.graphics().setDepth(5);
    g.fillStyle(0x000000, 0.2).fillEllipse(mid, top + 50, 220, 14);
    g.fillStyle(0xffffff, 1).fillRoundedRect(mid - 100, top, 200, 14, 4);
    g.fillStyle(0x8fc7ff, 1).fillRect(mid - 98, top + 12, 196, 36);
    g.fillStyle(0xffffff, 1);
    for (let x = -98; x < 98; x += 14) g.fillTriangle(mid + x, top + 12, mid + x + 14, top + 12, mid + x + 7, top + 22);
    this.flames = CAKES.map((c, i) => {
      const x = mid + (i ? TWIN_X : -TWIN_X);
      const w = 76;
      g.fillStyle(CREAM, 1).fillEllipse(x, top + 6, w + 12, 9);
      g.fillStyle(c.cake, 1).fillRoundedRect(x - w / 2, top - 20, w, 26, 4);
      g.fillStyle(c.icing, 1).fillRoundedRect(x - w / 2, top - 24, w, 12, 5);
      for (let k = 0; k < 6; k++) g.fillCircle(x - w / 2 + 8 + k * 12, top - 12, 4);
      const n = birthday.candles;
      const gap = Math.min(10, (w - 12) / Math.max(1, n - 1));
      return Array.from({ length: n }, (_, k) => {
        const cx = x + (k - (n - 1) / 2) * gap;
        g.fillStyle(CONFETTI[k % 5]!, 1).fillRect(cx - 1.5, top - 35, 3, 12);
        const f = this.add.ellipse(cx, top - 39, 4.5, 8, 0xffc640).setStrokeStyle(1, 0xff8a3c).setDepth(11);
        this.tweens.add({ targets: f, scaleY: 0.75, scaleX: 1.15, duration: 180 + (k % 3) * 50, yoyo: true, repeat: -1 });
        return f;
      });
    });
  }

  private drawConfetti(): void {
    if (!this.textures.exists('confetti')) {
      const g = this.make.graphics({}, false);
      g.fillStyle(0xffffff, 1).fillRect(0, 0, 6, 4).generateTexture('confetti', 6, 4);
      g.destroy();
    }
    this.confetti = this.add.particles(0, 0, 'confetti', {
      emitting: false, lifespan: 3600, speedX: { min: -150, max: 150 }, speedY: { min: -60, max: 90 }, gravityY: 70,
      rotate: { start: 0, end: 540 }, tint: CONFETTI, alpha: { start: 1, end: 0.2 },
    }).setDepth(15);
  }

  // ------------------------------------------------------------------ the letter, the credits, the end
  /** A new layer over the party, in place of the last one. */
  private layer(shade: number, alpha: number): Phaser.GameObjects.Container {
    this.overlay?.destroy();
    const { width, height } = viewSize(this);
    this.overlay = this.add.container(0, 0, [this.add.rectangle(0, 0, width, height, shade, alpha).setOrigin(0)]).setDepth(30);
    return this.overlay;
  }

  private drawLetter(page: number): void {
    const { width, height } = viewSize(this);
    const w = Math.min(560, width - 60);
    const h = Math.min(300, height - 50);
    const left = (width - w) / 2;
    const top = (height - h) / 2;
    const layer = this.layer(PANEL, 0.6);
    const add = (...o: Phaser.GameObjects.GameObject[]) => layer.add(o);
    add(this.add.rectangle(width / 2, height / 2, w, h, 0xfffaf0).setStrokeStyle(4, 0xd9a441));
    const portrait = `portrait-${faceFor(named(birthday.letter.from))?.portrait}`;
    const face = this.textures.exists(portrait);
    if (face) add(this.add.rectangle(left + 62, top + 66, 90, 90, 0xf2dfb4).setStrokeStyle(2, 0xd9a441), this.add.image(left + 62, top + 66, portrait).setDisplaySize(86, 86));
    const x = left + (face ? 122 : 24);
    add(this.add.text(x, top + 20, named(birthday.letter.title), { fontFamily: FONT, fontSize: '20px', color: '#a8641c', fontStyle: 'bold' }));
    const words = this.pages[page]!;
    const body = this.add.text(x, top + 54, words, {
      fontFamily: FONT, fontSize: '19px', color: isPlaceholder(words) ? '#c0392b' : '#33304a', lineSpacing: 5, wordWrap: { width: left + w - 24 - x },
    });
    // a long page gets smaller letters rather than running off the paper
    for (let size = 18; body.height > h - 90 && size >= 12; size--) body.setFontSize(size);
    add(body);
    const last = page === this.pages.length - 1;
    add(this.add.text(left + w - 20, top + h - 16, `${this.pages.length > 1 ? `${page + 1} of ${this.pages.length}   ` : ''}${last ? 'Tap to go on' : 'Tap for the next page'}`, {
      fontFamily: FONT, fontSize: '13px', color: '#7a6a52', fontStyle: 'bold',
    }).setOrigin(1, 1));
    layer.setAlpha(0);
    this.tweens.add({ targets: layer, alpha: 1, duration: page ? 150 : 500 });
  }

  private drawCredits(): void {
    const { width, height } = viewSize(this);
    const layer = this.layer(0x17152b, 1);
    for (let i = 0; i < 40; i++) layer.add(this.add.rectangle((i * 113 + 17) % width, (i * 67 + 29) % height, 2, 2, 0xffffff, 0.2 + (i % 4) * 0.15));
    const box = this.add.container(width / 2, height);
    let y = 20;
    const line = (words: string, size: number, color: string, gap: number) => {
      const t = this.add.text(0, y, words, {
        fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: 'bold', align: 'center', wordWrap: { width: width - 100 },
      }).setOrigin(0.5, 0);
      box.add(t);
      y += t.height + gap;
    };
    line(family.title, 38, GOLD, 40);
    for (const [i, c] of credits(this.previewing).entries()) {
      line(c.heading, i ? 18 : 24, '#8fc7ff', 10);
      if (c.cast.length) {
        const size = i ? 84 : 128; // the stars of the show get the biggest pictures
        const gap = size + (i ? 34 : 50);
        c.cast.forEach((p, k) => {
          const x = (k - (c.cast.length - 1) / 2) * gap;
          const key = `portrait-${p.portrait}`;
          box.add(this.add.rectangle(x, y + size / 2, size + 6, size + 6, 0x3b3d63).setStrokeStyle(3, i ? CREAM : 0xffd166));
          if (this.textures.exists(key)) box.add(this.add.image(x, y + size / 2, key).setDisplaySize(size, size));
          box.add(this.add.text(x, y + size + 8, p.name, { fontFamily: FONT, fontSize: i ? '18px' : '26px', color: i ? '#ffffff' : GOLD, fontStyle: 'bold' }).setOrigin(0.5, 0));
        });
        y += size + (i ? 36 : 46);
      }
      for (const l of c.lines) line(l, 18, isPlaceholder(l) ? '#ff8f80' : '#ffffff', 4);
      y += 34;
    }
    layer.add(box);
    layer.add(this.add.text(width - 14, height - 10, 'Hold to go faster', { fontFamily: FONT, fontSize: '12px', color: '#a9a7c4' }).setOrigin(1, 1));
    layer.setAlpha(0);
    this.tweens.add({ targets: layer, alpha: 1, duration: 700 });
    this.roll = { box, end: -y };
  }

  private drawEnd(): void {
    this.overlay?.destroy();
    this.overlay = undefined;
    this.banner.setText(named(birthday.theEnd));
    this.words.setText(named(birthday.keepPlaying));
    this.prompt.setText('Tap to keep exploring');
    this.burst(90);
    this.hop([...this.people, ...this.twins], 3);
  }
}
