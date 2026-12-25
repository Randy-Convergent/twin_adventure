import * as Phaser from 'phaser';
import { FONT } from '../config';
import { addMuteButton } from '../audio/mute-button';
import { afterParty, credits, isPlaceholder, letterPages, named, PartyShow, preview, type PartyDef, type PartyEvent, type Phase } from '../services/party';
import { currentParty } from '../services/parties';
import { birthdayLook } from '../objects/birthday-look';
import { christmasLook } from '../objects/christmas-look';
import { addStanding } from '../objects/standing';
import { PARTY_COLORS, type PartyLook, type PartyProps } from '../objects/party-look';
import { bus } from '../services/event-bus';
import { faceFor, family } from '../services/family';
import { readPads } from '../services/pads';
import { KEYS, PAD, PadReader, keyButton, playerCount } from '../services/players';
import { startNight } from '../services/daylight';
import { setAllLooks } from '../services/looks';
import { latestSave, setResume } from '../services/save';
import { storage } from '../services/storage';
import { onNewSize, smoothStretch, useUiCamera, viewSize } from '../ui/view';

const PANEL = 0x1d1b2e;
const CREAM = 0xf4e9c8;
const GOLD = '#ffd166';
/** What each party looks like, by its id. */
const LOOKS: Record<string, PartyLook> = { party: birthdayLook, christmas: christmasLook };
/** How fast the credits roll (points a second), and how much faster while a finger or key is held. */
const ROLL = 34;
const ROLL_FAST = 5;

/** Who stands where around the middle (points from the middle). Another guest is one more line here. */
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
 * A party ending: everyone together, a song, something for the twins to do, then a letter and the
 * credits. Which party it is comes from services/parties.ts, the order of things and what a press
 * does from services/party.ts, every word from the party's file in content/, and the scenery from
 * its look (objects/birthday-look.ts, objects/christmas-look.ts).
 *
 * Phaser ideas used here:
 *  - It is a scene of its own, like EndScene: World stops while it runs, and starts again from its
 *    save afterwards.
 *  - The party is drawn once and stays. The letter and the credits are Containers (groups of
 *    objects) laid over it, so taking them away is one destroy().
 *  - Confetti is a particle emitter: one tiny picture that Phaser copies, tints and drops, far
 *    cheaper than a sprite for each piece.
 *  - The credits are one tall Container moved up a little every frame.
 *  - When the phone or iPad is turned, everything has a new place. scene.restart() runs create()
 *    again, and the show itself (what has happened, in PartyShow) is kept, so the party is drawn as
 *    far along as it was.
 */
export class PartyScene extends Phaser.Scene {
  private party!: PartyDef;
  private look!: PartyLook;
  private props!: PartyProps;
  private show!: PartyShow;
  private previewing = false;
  private pages: string[] = [];
  private pads = [new PadReader(), new PadReader()];
  /** Fingers and keys down now: holding one rolls the credits faster. */
  private held = new Set<string>();
  private twins: Phaser.GameObjects.Sprite[] = [];
  private people: Phaser.GameObjects.Sprite[] = [];
  private confetti!: Phaser.GameObjects.Particles.ParticleEmitter;
  private banner!: Phaser.GameObjects.Text;
  private words!: Phaser.GameObjects.Text;
  private prompt!: Phaser.GameObjects.Text;
  private overlay?: Phaser.GameObjects.Container;
  /** Shows once the credits can be skipped; its label is inside it. */
  private skipButton?: Phaser.GameObjects.Container;
  private roll?: { box: Phaser.GameObjects.Container; start: number; end: number };
  /** The show going on, while the scene is drawn again for a new screen size: `rolled` is how much of the credits has gone by (0 to 1). */
  private again?: { show: PartyShow; rolled: number };
  /** True while drawing again: nothing hops, bursts or fades in a second time. */
  private still = false;

  constructor() {
    super('party');
  }

  create(): void {
    bus.emit('update-safe', false); // a new version must not reload the page in the middle of the party
    useUiCamera(this);
    smoothStretch(this);
    this.party = currentParty();
    this.look = LOOKS[this.party.id]!;
    this.previewing = preview(this.party) !== undefined;
    this.pages = letterPages(this.previewing, this.party.content);
    const again = this.again;
    this.again = undefined;
    this.show = again?.show ?? new PartyShow(this.party.each, this.pages.length, this.party.song);
    this.pads = [new PadReader(), new PadReader()];
    this.held.clear();
    this.twins = [];
    this.people = [];
    this.overlay = undefined;
    this.roll = undefined;
    this.skipButton = undefined;

    this.look.scenery(this, this.floor);
    this.drawPeople();
    this.props = this.look.props(this, this.floor, this.party.each);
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

    if (!again) this.cameras.main.fadeIn(500);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.includes(mute)) return;
      if (this.skipButton?.visible && over.includes(this.skipButton)) {
        this.skip();
        return;
      }
      this.held.add(`finger${p.id}`);
      this.press(p.x < this.scale.width / 2 ? 0 : 1); // a tap is for the twin on that side
    });
    const lift = (p: Phaser.Input.Pointer) => this.held.delete(`finger${p.id}`);
    this.input.on('pointerup', lift);
    this.input.on('pointerupoutside', lift);
    this.input.keyboard?.addCapture('SPACE,TAB,ESC');
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      if (e.code === 'Escape' && !e.repeat) this.skip();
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

    onNewSize(this, () => {
      if (this.phase === 'over') return; // already fading out to the neighborhood
      const r = this.roll;
      this.again = { show: this.show, rolled: r ? (r.start - r.box.y) / (r.start - r.end) : 0 };
      this.scene.restart();
    });

    if (again) this.pickUp(again.rolled);
    else {
      this.enter('surprise');
      bus.emit('party', { kind: 'phase', phase: 'surprise' } satisfies PartyEvent);
    }
  }

  /** Draw the show as far along as it was, after the screen changed size. The song just plays on. */
  private pickUp(rolled: number): void {
    this.still = true;
    const { phase, left, each, line } = this.show;
    if (phase !== 'surprise') this.banner.setText(named(this.party.content.banner));
    left.forEach((n, twin) => { for (let i = 0; i < each - n; i++) this.props.did(twin, i, true); });
    if (left[0] + left[1] === 0 && phase !== 'cheer') this.props.cheer?.();
    this.enter(phase);
    if (phase === 'song') this.sing(line);
    if (this.roll) this.roll.box.y -= rolled * (this.roll.start - this.roll.end);
    this.still = false;
  }

  update(_time: number, delta: number): void {
    this.happened(this.show.step(delta));
    this.readPads();
    if (this.show.canSkip) this.skipButton?.setVisible(true);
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
    const two = playerCount() === 2;
    const mine = readPads(playerCount());
    this.pads.forEach((r, i) => {
      r.read(mine[i]);
      const a = `pad${i}`;
      if (!mine[i]?.buttons[PAD.a]?.pressed) this.held.delete(a);
      if (r.pressed.has(PAD.a)) this.held.add(a);
      if (this.show.canSkip && (r.pressed.has(PAD.b) || r.pressed.has(PAD.start))) this.skip();
      else if (r.pressed.has(PAD.a) || r.pressed.has(PAD.b) || r.pressed.has(PAD.start)) this.press(two ? i : undefined);
    });
  }

  private press(twin?: number): void {
    this.happened(this.show.press(twin));
  }

  /** Skip the rest of the credits. Either twin can. */
  private skip(): void {
    this.happened(this.show.skipCredits());
  }

  // ------------------------------------------------------------------ the show
  private happened(events: PartyEvent[]): void {
    for (const e of events) {
      bus.emit('party', e);
      if (e.kind === 'phase') this.enter(e.phase);
      else if (e.kind === 'line') this.sing(e.line);
      else if (e.kind === 'did') this.props.did(e.twin, e.n);
      else this.drawLetter(e.page);
    }
  }

  private enter(phase: Phase): void {
    const say = (words: string, prompt: string) => {
      this.words.setText(words);
      this.prompt.setText(prompt);
    };
    const { says, content } = this.party;
    switch (phase) {
      case 'surprise':
        this.banner.setText(says.hello).setScale(0.2);
        this.tweens.add({ targets: this.banner, scale: 1.3, duration: 600, ease: 'Back.Out' });
        say('', says.begin);
        this.burst(60);
        this.hop(this.people, 2);
        break;
      case 'song':
        this.tweens.killTweensOf(this.banner);
        this.banner.setScale(1).setText(named(content.banner));
        say('', '');
        if (!this.still) this.sing(0);
        break;
      case 'wish':
        say(says.wish, playerCount() === 2 ? says.tapTwo : says.tap);
        break;
      case 'cheer':
        say(says.cheer, '');
        this.props.cheer?.();
        this.burst(120);
        this.hop([...this.people, ...this.twins], 5);
        break;
      case 'letter':
        say('', '');
        this.drawLetter(this.show.page);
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
    this.words.setText(`♪ ${named(this.party.song.lines[line]!.text)} ♪`).setScale(0.9);
    this.tweens.add({ targets: this.words, scale: 1, duration: 250, ease: 'Back.Out' });
    this.hop(this.people.filter((_, i) => i % 2 === line % 2), 1);
  }

  /** Back to the neighborhood, with the party quest done (or to the title, when a preview came straight here). */
  private leave(): void {
    const save = afterParty(latestSave(), this.party.id);
    this.cameras.main.fadeOut(700);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      if (save) setResume(save);
      if (save && this.party.snowyNight) {
        // the surprise after the Christmas card; a preview shows it too, but doesn't save it
        const store = this.previewing ? null : storage();
        setAllLooks(store, true);
        startNight(store);
      }
      this.scene.start(save ? 'world' : 'title');
    });
  }

  private hop(who: Phaser.GameObjects.Sprite[], times: number): void {
    if (this.still) return;
    who.forEach((s, i) => {
      const y = s.getData('y') as number;
      this.tweens.killTweensOf(s);
      s.setY(y);
      this.tweens.add({ targets: s, y: y - 14, duration: 170, delay: (i % 4) * 60, yoyo: true, repeat: times - 1, ease: 'Quad.Out' });
    });
  }

  private burst(n: number): void {
    if (this.still) return;
    const { width } = viewSize(this);
    for (const x of [0.2, 0.5, 0.8]) this.confetti.explode(Math.round(n / 3), width * x, 30);
  }

  // ------------------------------------------------------------------ the party
  /** The y of the ground the guests stand on. */
  private get floor(): number {
    return viewSize(this).height * 0.62;
  }

  private drawPeople(): void {
    const mid = viewSize(this).width / 2;
    const stand = (sprite: string, x: number, y: number, scale: number) => {
      this.add.ellipse(mid + x, y - 1, 40 * scale, 9 * scale, 0x000000, 0.25);
      return addStanding(this, mid + x, y, sprite, scale).setOrigin(0.5, 1).setData('y', y);
    };
    this.people = GUESTS.map((g) => stand(g.who.sprite, g.x, this.floor + 16, 1));
    const { x, dy } = this.look.twins;
    this.twins = family.twins.map((t, i) => stand(t.sprite, i ? x : -x, this.floor + dy, 1.05));
    for (const p of PETS) stand(p.sprite, p.x, this.floor + 52, p.scale).play(p.anim).setDepth(6);
  }

  private drawConfetti(): void {
    if (!this.textures.exists('confetti')) {
      const g = this.make.graphics({}, false);
      g.fillStyle(0xffffff, 1).fillRect(0, 0, 6, 4).generateTexture('confetti', 6, 4);
      g.destroy();
    }
    this.confetti = this.add.particles(0, 0, 'confetti', {
      emitting: false, lifespan: 3600, speedX: { min: -150, max: 150 }, speedY: { min: -60, max: 90 }, gravityY: 70,
      rotate: { start: 0, end: 540 }, tint: PARTY_COLORS, alpha: { start: 1, end: 0.2 },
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

  private fadeIn(layer: Phaser.GameObjects.Container, ms: number): void {
    if (this.still) return;
    layer.setAlpha(0);
    this.tweens.add({ targets: layer, alpha: 1, duration: ms });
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
    const portrait = `portrait-${faceFor(named(this.party.content.letter.from))?.portrait}`;
    const face = this.textures.exists(portrait);
    if (face) add(this.add.rectangle(left + 62, top + 66, 90, 90, 0xf2dfb4).setStrokeStyle(2, 0xd9a441), this.add.image(left + 62, top + 66, portrait).setDisplaySize(86, 86));
    const x = left + (face ? 122 : 24);
    add(this.add.text(x, top + 20, named(this.party.content.letter.title), { fontFamily: FONT, fontSize: '20px', color: '#a8641c', fontStyle: 'bold' }));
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
    this.fadeIn(layer, page ? 150 : 500);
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
    for (const [i, c] of credits(this.previewing, this.party.content).entries()) {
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
    layer.add(this.add.text(width - 14, height - 66, 'Hold to go faster', { fontFamily: FONT, fontSize: '12px', color: '#a9a7c4' }).setOrigin(1, 1));
    this.skipButton = this.add.container(width - 58, height - 34, [
      this.add.rectangle(0, 0, 88, 44, PANEL, 0.9).setStrokeStyle(2, CREAM),
      this.add.text(0, 0, 'Skip', { fontFamily: FONT, fontSize: '18px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5),
    ]).setSize(88, 44).setInteractive({ useHandCursor: true }).setVisible(false);
    layer.add(this.skipButton);
    this.fadeIn(layer, 700);
    this.roll = { box, start: height, end: -y };
  }

  private drawEnd(): void {
    this.roll = undefined;
    this.skipButton = undefined;
    this.overlay?.destroy();
    this.overlay = undefined;
    this.banner.setText(named(this.party.content.theEnd));
    this.words.setText(named(this.party.content.keepPlaying));
    this.prompt.setText('Tap to keep exploring');
    this.burst(90);
    this.hop([...this.people, ...this.twins], 3);
  }
}
