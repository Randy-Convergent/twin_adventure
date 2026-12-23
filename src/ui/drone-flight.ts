import * as Phaser from 'phaser';
import { FONT } from '../config';
import {
  DroneGame, FINDER_H, FINDER_W, HIGH_ZOOM, LEVELS, LOW_MS, wallMessage, type DroneEvent, type FlightMap, type Point, type Subject,
} from '../services/drone';
import { teamOf, type RoundScore } from '../services/bests';
import { difficultyOf } from '../services/difficulty';
import { bus } from '../services/event-bus';
import { family, nameVars } from '../services/family';
import { hoopsKey } from '../services/hoops';
import { KEYS, keyAxes } from '../services/players';
import { fillNames } from '../services/quest';
import { RoundKeeper, showBest } from './best-score';
import { ChoiceButtons } from './choice-buttons';
import { viewSize } from './view';

const PANEL = 0x1d1b2e;
const CREAM = 0xf4e9c8;
const GOLD = 0xffd166;
const BTN_IDLE = 0x2a2d4a;
const ORANGE = 0xff8a2a;
const GREEN = 0x7ee0a1;
/** Buttons are 44 points tall, the touch size Apple recommends. */
const BTN_H = 44;
/** A finger this far (points) from the middle of the screen flies at top speed; closer is slower. */
const FULL_TILT = 110;
/** One photo at a time (ms). */
const SHUTTER_MS = 350;
const ROW_H = 32;

/** One line of the list on the left. */
interface Row {
  subject: Subject;
  name: Phaser.GameObjects.Text;
  stars: Phaser.GameObjects.Text;
}

/**
 * The drone's viewfinder: the list, the battery, the shutter button and, at the end, the photo wall.
 * The rules are in services/drone.ts.
 *
 * Phaser ideas used here:
 *  - The neighborhood on screen is not a picture made for this game. It is the World scene itself,
 *    still running underneath. Every frame this screen sends 'drone-view' (where, and how far
 *    zoomed out) over the event bus, and World points its camera there. So the horses graze and the
 *    neighbors walk while the drone looks down on them.
 *  - A photo is a real one: renderer.snapshotArea() copies a rectangle of the canvas into an image
 *    as soon as the frame is drawn. The viewfinder hides for that one frame so it isn't in the
 *    picture. The image becomes a texture, and the photo wall shows it like any other picture.
 *  - Those textures live in the game-wide TextureManager, so they are removed when the game closes.
 */
export class DroneFlight {
  private root?: Phaser.GameObjects.Container;
  private game?: DroneGame;
  private clock = 0;
  private rows: Row[] = [];
  private frame!: Phaser.GameObjects.Graphics;
  private arrow!: Phaser.GameObjects.Triangle;
  private flash!: Phaser.GameObjects.Rectangle;
  private battery!: Phaser.GameObjects.Rectangle;
  private message!: Phaser.GameObjects.Text;
  private crew!: Phaser.GameObjects.Text;
  private help!: Phaser.GameObjects.Text;
  private shutter!: Phaser.GameObjects.Container;
  private list!: Phaser.GameObjects.Container;
  private wall?: Phaser.GameObjects.Container;
  /** The end panel's buttons, while it is up: the HUD scene sends keys and controllers to them. */
  choices?: ChoiceButtons;
  private readonly best = new RoundKeeper('drone');
  private wait?: Phaser.Time.TimerEvent;
  /** The rest of the HUD, hidden while the drone is up (the world shows through this screen). */
  private hidden: Phaser.GameObjects.GameObject[] = [];
  private readonly held = new Set<string>();
  /** The finger (or mouse) that is steering, and each controller's stick. */
  private finger?: { p: Phaser.Input.Pointer; since: number };
  private sticks: Point[] = [];
  private snappedAt = -SHUTTER_MS;
  private endedAt = 0;
  /** Goes up with each flight, so a photo that is still being saved can't land in the next one. */
  private flight = 0;
  /** The texture of the best photo of each subject. */
  private prints = new Map<string, string>();
  private printed = 0;
  private readonly barWidth = 150;

  constructor(
    private readonly scene: Phaser.Scene,
    /** Called once the game closes, so the scene can hand the controls back. */
    private readonly onClose: () => void,
    /** 'Level' on the end panel: pick how hard it is, then play again. */
    private readonly pickLevel: () => void,
  ) {
    const release = (e: KeyboardEvent) => void this.held.delete(e.code);
    const releaseAll = () => this.held.clear(); // a key let go in another window sends no keyup here
    scene.input.keyboard?.on('keyup', release);
    scene.game.events.on(Phaser.Core.Events.BLUR, releaseAll);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.game.events.off(Phaser.Core.Events.BLUR, releaseAll));
  }

  get isOpen(): boolean {
    return !!this.root;
  }

  /** Open with these twins (0 or 1), the first one flying first. */
  open(twins: number[], map: FlightMap): void {
    if (this.root) return;
    this.game = new DroneGame(twins, map, this.halfView(), Math.floor(Math.random() * 1_000_000), difficultyOf('drone'));
    this.held.clear();
    this.hidden = this.scene.children.list.filter((o) => (o as unknown as { visible?: boolean }).visible);
    for (const o of this.hidden) (o as unknown as Phaser.GameObjects.Components.Visible).setVisible(false);
    this.draw();
    this.startFlight();
    this.scene.scale.on(Phaser.Scale.Events.RESIZE, this.relayout, this);
  }

  /** Is the last turn over (even if its end panel isn't up yet)? */
  private get roundOver(): boolean {
    const g = this.game!;
    return g.phase === 'over';
  }

  private scores(): RoundScore[] {
    const g = this.game!;
    return [{ who: teamOf(g.twins), score: g.stars }];
  }

  close(): void {
    if (!this.root) return;
    this.best.reset(this.roundOver ? this.scores() : undefined);
    this.scene.scale.off(Phaser.Scale.Events.RESIZE, this.relayout, this);
    this.erase();
    this.clearPrints();
    this.game = undefined;
    this.finger = undefined;
    this.sticks = [];
    for (const o of this.hidden) if (o.scene) (o as unknown as Phaser.GameObjects.Components.Visible).setVisible(true);
    this.hidden = [];
    this.onClose();
  }

  /** Keyboard control while open. Returns true when the key was used. */
  key(e: KeyboardEvent): boolean {
    if (!this.root) return false;
    const p = hoopsKey(e.key);
    if (p) {
      if (!e.repeat) this.press(p);
      return true;
    }
    this.held.add(e.code);
    return true;
  }

  /** Snap (or fly again, at the photo wall), or leave: from a key, a button or a controller. */
  press(i: 'shoot' | 'quit'): void {
    if (!this.root) return;
    if (i === 'quit') this.close();
    else if (this.wall) {
      if (this.clock > this.endedAt + 600) this.flyAgain(); // (a last snap isn't also "Fly again")
    } else this.snap();
  }

  /** Every frame, for each controller: its stick or d-pad flies the drone. */
  pad(n: number, x: number, y: number): void {
    this.sticks[n] = { x, y };
  }

  /** Every frame from the HUD scene. */
  tick(deltaMs: number): void {
    const g = this.game;
    if (!this.root || !g) return;
    this.clock += deltaMs;
    for (const e of g.step(deltaMs, this.steer())) this.happened(e);
    this.sendView();
    this.place();
  }

  // ------------------------------------------------------------------ flying
  private steer(): Point {
    const k = keyAxes(KEYS.one, this.held); // the arrows and WASD, whoever flies
    if (k.x || k.y) return k;
    const stick = this.sticks.find((s) => s && (s.x || s.y));
    if (stick) return stick;
    const f = this.finger?.p;
    // Phaser uses the same Pointer again for the next touch, so check that this is still the touch that
    // began on the sky: a tap on Snap must not pull the drone toward the button
    if (!f?.isDown || f.downTime !== this.finger!.since) return { x: 0, y: 0 };
    const { width, height } = viewSize(this.scene);
    const at = f.positionToCamera(this.scene.cameras.main) as Phaser.Math.Vector2;
    const d = { x: (at.x - width / 2) / FULL_TILT, y: (at.y - height / 2) / FULL_TILT };
    const len = Math.max(1, Math.hypot(d.x, d.y));
    return { x: d.x / len, y: d.y / len };
  }

  /** Half of what the screen shows at cruising height, in world pixels. */
  private halfView(): Point {
    const { width, height } = this.scene.scale;
    return { x: width / 2 / HIGH_ZOOM, y: height / 2 / HIGH_ZOOM };
  }

  private sendView(): void {
    const g = this.game!;
    const up = Phaser.Math.Easing.Sine.InOut(g.height);
    bus.emit('drone-view', g.pos.x, g.pos.y, 1 + (HIGH_ZOOM - 1) * up);
  }

  private snap(): void {
    const g = this.game!;
    if (this.clock < this.snappedAt + SHUTTER_MS) return;
    const e = g.snap();
    if (!e) return;
    this.snappedAt = this.clock;
    this.takePicture(e.kind === 'photo' && e.result !== 'same' ? e.subject : undefined);
    this.happened(e);
  }

  /** Copy what is inside the viewfinder into a texture (for `subject`), then flash. */
  private takePicture(subject?: Subject): void {
    const s = this.scene;
    const root = this.root!;
    if (subject) {
      const flight = this.flight;
      const { width, height } = s.scale;
      const zoom = s.cameras.main.zoom;
      const [w, h] = [FINDER_W * zoom, FINDER_H * zoom];
      root.setVisible(false);
      s.game.renderer.snapshotArea(Math.round((width - w) / 2), Math.round((height - h) / 2), w, h, (image) => {
        if (!this.root || flight !== this.flight || !(image instanceof HTMLImageElement)) return;
        const key = `drone-photo-${++this.printed}`;
        const old = this.prints.get(subject.id);
        s.textures.addImage(key, image);
        this.prints.set(subject.id, key);
        if (old) s.textures.remove(old);
      });
    }
    s.game.events.once(Phaser.Core.Events.POST_RENDER, () => {
      if (this.root !== root) return;
      root.setVisible(true);
      s.tweens.killTweensOf(this.flash);
      this.flash.setAlpha(0.9);
      s.tweens.add({ targets: this.flash, alpha: 0, duration: 320 });
    });
  }

  private happened(e: DroneEvent): void {
    bus.emit('drone', e);
    if (e.kind === 'takeoff') this.say('Up, up and away!', 1500);
    else if (e.kind === 'photo') {
      const best = e.stars === 3 ? 'Perfect photo!' : e.stars === 2 ? 'Great photo!' : 'Got it!';
      this.say(e.result === 'new' ? best : e.result === 'better' ? 'Even better!' : 'You have that one. Try the middle!', 1400, '#ffd166');
      this.showList();
    } else if (e.kind === 'miss') this.say(e.near ? 'So close! Put it in the box.' : "Pretty! But it's not on the list.", 1600);
    else if (e.kind === 'low') this.say('Low battery! Almost time to fly home.', 2400, '#ffb27a');
    else {
      this.say('Flying home!', 1300);
      this.wait = this.scene.time.delayedCall(1300, () => {
        this.wait = undefined;
        if (this.root) this.showWall();
      });
    }
  }

  private startFlight(): void {
    this.flight += 1;
    this.sticks = [];
    this.help.setAlpha(1);
    this.scene.tweens.add({ targets: this.help, alpha: 0, delay: 9000, duration: 500 });
    this.buildList();
    this.showList();
    this.sendView();
    this.place();
  }

  private flyAgain(): void {
    this.best.reset();
    this.erase();
    this.clearPrints();
    this.game!.again(difficultyOf('drone'));
    this.draw();
    this.startFlight();
  }

  /** The screen changed shape (an iPad turned over, a window resized): lay everything out again. */
  private relayout(): void {
    if (!this.root) return;
    const wall = !!this.wall;
    const ending = !!this.wait;
    this.erase();
    this.game!.resize(this.halfView());
    this.draw();
    this.buildList();
    this.showList();
    this.help.setAlpha(0);
    if (wall || ending) this.showWall();
    this.sendView();
    this.place();
  }

  // ------------------------------------------------------------------ drawing
  /** The brackets, the pointer, the battery and the list, where the rules say they are. */
  private place(): void {
    const g = this.game!;
    const { width, height } = viewSize(this.scene);
    const flying = g.phase === 'flying';
    const got = flying && !g.complete ? g.inFinder() : undefined;
    const need = got && !g.photos.has(got.subject.id);
    this.brackets(width / 2, height / 2, need ? GOLD : 0xffffff);
    for (const r of this.rows) {
      const here = need && got.subject === r.subject;
      r.name.setColor(here ? '#ffd166' : g.photos.has(r.subject.id) ? '#7ee0a1' : '#ffffff');
    }
    this.shutter.setScale(need ? 1 + 0.05 * Math.sin(this.clock / 110) : 1).setAlpha(flying ? 1 : 0.5);

    const a = g.pointer();
    this.arrow.setVisible(a !== undefined);
    if (a !== undefined) {
      // just outside the viewfinder's edge, on the side to fly to
      const [hw, hh] = [FINDER_W / 2 + 20, FINDER_H / 2 + 20];
      const reach = Math.min(hw / Math.max(0.001, Math.abs(Math.cos(a))), hh / Math.max(0.001, Math.abs(Math.sin(a)))) + Math.sin(this.clock / 180) * 3;
      this.arrow.setPosition(width / 2 + Math.cos(a) * reach, height / 2 + Math.sin(a) * reach).setRotation(a);
    }
    const low = g.battery <= LOW_MS;
    this.battery.setSize(Math.max(1, (this.barWidth * g.battery) / LEVELS[g.difficulty].battery), 12).setFillStyle(low ? ORANGE : GREEN);
    if (g.twins.length === 2) {
      const names = family.twins.map((t) => t.name);
      this.crew.setText(`${names[g.crew.pilot]} flies  ·  ${names[g.crew.photographer]} snaps`);
    }
  }

  /** The viewfinder's four corners, with a dark edge so they show on any ground. */
  private brackets(cx: number, cy: number, color: number): void {
    const f = this.frame.clear();
    const [hw, hh, arm] = [FINDER_W / 2, FINDER_H / 2, 26];
    for (const [w, c] of [[8, PANEL], [4, color]] as const) {
      f.lineStyle(w, c, 1);
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const [x, y] = [cx + sx * hw, cy + sy * hh];
          f.beginPath().moveTo(x - sx * arm, y).lineTo(x, y).lineTo(x, y - sy * arm).strokePath();
        }
      }
    }
    f.lineStyle(2, color, 0.9).lineBetween(cx - 7, cy, cx + 7, cy).lineBetween(cx, cy - 7, cx, cy + 7);
  }

  private draw(): void {
    const s = this.scene;
    const { width, height } = viewSize(s);
    const [cx, cy] = [width / 2, height / 2];
    // see-through, but it takes the taps: hold a finger anywhere and the drone flies that way
    const sky = s.add.rectangle(0, 0, width, height, PANEL, 0.001).setOrigin(0, 0).setInteractive();
    sky.on('pointerdown', (p: Phaser.Input.Pointer) => { this.finger = { p, since: p.downTime }; });
    this.root = s.add.container(0, 0, [sky]).setDepth(300);

    this.flash = s.add.rectangle(cx, cy, FINDER_W, FINDER_H, 0xffffff).setAlpha(0);
    this.frame = s.add.graphics();
    this.arrow = s.add.triangle(0, 0, -10, -12, 14, 0, -10, 12, GOLD).setOrigin(0, 0).setStrokeStyle(3, PANEL).setVisible(false);
    this.root.add([this.flash, this.frame, this.arrow]);

    // the battery, top middle
    const bar = this.barWidth;
    const pill = s.add.rectangle(cx, 24, bar + 44, 28, PANEL, 0.85).setStrokeStyle(2, CREAM);
    const shell = s.add.rectangle(cx - bar / 2, 24, bar, 12, BTN_IDLE).setOrigin(0, 0.5).setStrokeStyle(2, CREAM);
    const nub = s.add.rectangle(cx + bar / 2 + 4, 24, 5, 7, CREAM);
    this.battery = s.add.rectangle(cx - bar / 2, 24, bar, 12, GREEN).setOrigin(0, 0.5);
    this.root.add([pill, shell, nub, this.battery, this.button(width - 52, 30, 84, 'Done', () => this.press('quit'))]);

    // the shutter: a big round button under the right thumb
    const ring = s.add.circle(0, 0, 38, PANEL, 0.85).setStrokeStyle(4, 0xffffff);
    const dot = s.add.circle(0, 0, 29, 0xe2342b).setStrokeStyle(2, 0xffffff);
    const word = s.add.text(0, 0, 'Snap', { fontFamily: FONT, fontSize: '16px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
    this.shutter = s.add.container(width - 88, cy + 50, [ring, dot, word]).setSize(84, 84).setInteractive({ useHandCursor: true });
    this.shutter.on('pointerdown', () => this.press('shoot'));
    this.root.add(this.shutter);

    this.list = s.add.container(8, cy - (24 + 5 * ROW_H) / 2);
    this.root.add(this.list);

    const label = (y: number, size: number) => s.add.text(cx, y, '', { fontFamily: FONT, fontSize: `${size}px`, color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
    this.message = label(cy - FINDER_H / 2 - 20, 20).setStroke('#000000', 6).setAlpha(0);
    this.crew = label(cy + FINDER_H / 2 + 22, 17).setStroke('#000000', 6);
    this.help = label(cy + FINDER_H / 2 + 50, 13).setText('Hold where you want to fly, or use the arrow keys. Tap Snap or press Space!')
      .setBackgroundColor('#1d1b2ecc').setPadding(8, 4, 8, 4);
    this.root.add([this.message, this.crew, this.help]);
  }

  private buildList(): void {
    const s = this.scene;
    const g = this.game!;
    this.list.removeAll(true);
    this.list.add(s.add.rectangle(0, 0, 172, 28 + g.list.length * ROW_H, PANEL, 0.85).setOrigin(0, 0).setStrokeStyle(2, CREAM));
    this.list.add(s.add.text(86, 14, 'Photo list', { fontFamily: FONT, fontSize: '14px', color: '#ffd166', fontStyle: 'bold' }).setOrigin(0.5));
    this.rows = g.list.map((subject, i) => {
      const y = 26 + i * ROW_H;
      const name = s.add.text(10, y, label(subject), { fontFamily: FONT, fontSize: '14px', color: '#ffffff', fontStyle: 'bold' });
      const stars = s.add.text(10, y + 16, '', { fontFamily: FONT, fontSize: '11px', color: '#ffd166' });
      this.list.add([name, stars]);
      return { subject, name, stars };
    });
  }

  private showList(): void {
    for (const r of this.rows) r.stars.setText(starRow(this.game!.photos.get(r.subject.id) ?? 0));
  }

  /** The end of a flight: every photo on the wall, each on a white card with its name and stars. */
  private showWall(): void {
    const s = this.scene;
    const g = this.game!;
    bus.emit('drone-over');
    this.endedAt = this.clock;
    this.finger = undefined;
    const { width, height } = viewSize(s);
    const wall = s.add.container(width / 2, height / 2);
    // it covers the whole screen, so nothing behind it can be tapped
    wall.add(s.add.rectangle(0, 0, width, height, PANEL, 0.75).setInteractive());
    wall.add(s.add.rectangle(0, 0, 620, 270, 0x8a5a3a).setStrokeStyle(4, CREAM));
    wall.add(s.add.text(0, -110, wallMessage(g), { fontFamily: FONT, fontSize: '20px', color: '#ffd166', fontStyle: 'bold' }).setOrigin(0.5).setStroke('#000000', 5));
    g.list.forEach((subject, i) => {
      const x = (i - (g.list.length - 1) / 2) * 121;
      wall.add(this.card(x, -14, subject));
    });
    this.choices = new ChoiceButtons(s, wall, 102, 150, [
      { label: 'Fly again', run: () => this.press('shoot') },
      { label: 'Level', run: this.pickLevel },
      { label: 'Done', run: () => this.press('quit') },
    ]);
    // the wall is drawn again when the screen changes shape: the flight counts (and is cheered for) once
    const fresh = !this.best.kept;
    const bests = this.best.keep(this.scores());
    showBest(s, wall, {
      game: 'drone', bests: fresh ? bests : bests.map((b) => ({ ...b, beat: false })), height: 270,
      won: fresh && g.complete, behind: 2,
    });
    this.wall = wall;
    this.root!.add(wall);
  }

  private card(x: number, y: number, subject: Subject): Phaser.GameObjects.Container {
    const s = this.scene;
    const stars = this.game!.photos.get(subject.id) ?? 0;
    const key = this.prints.get(subject.id);
    const box = s.add.container(x, y);
    box.add(s.add.rectangle(2, 3, 114, 136, 0x000000, 0.3));
    box.add(s.add.rectangle(0, 0, 114, 136, stars ? 0xffffff : 0xd8cdb8));
    if (key && s.textures.exists(key)) box.add(s.add.image(0, -28, key).setDisplaySize(104, 72));
    else {
      box.add(s.add.rectangle(0, -28, 104, 72, 0x9a8f7c));
      box.add(s.add.text(0, -28, '?', { fontFamily: FONT, fontSize: '34px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5));
    }
    box.add(s.add.text(0, 30, label(subject), {
      fontFamily: FONT, fontSize: '12px', color: '#1d1b2e', fontStyle: 'bold', align: 'center', wordWrap: { width: 106 },
    }).setOrigin(0.5));
    box.add(s.add.text(0, 55, stars ? starRow(stars) : 'Next time!', { fontFamily: FONT, fontSize: '13px', color: '#b06a00', fontStyle: 'bold' }).setOrigin(0.5));
    return box;
  }

  private say(words: string, hold: number, color = '#ffffff'): void {
    const t = this.message;
    this.scene.tweens.killTweensOf(t);
    t.setText(words).setColor(color).setAlpha(1).setScale(0.7);
    this.scene.tweens.add({ targets: t, scale: 1, duration: 200, ease: 'Back.Out' });
    this.scene.tweens.add({ targets: t, alpha: 0, delay: hold, duration: 250 });
  }

  /** Take the screen's pictures down (stopping their tweens first, so none touches a destroyed one). */
  private erase(): void {
    this.wait?.remove();
    this.wait = undefined;
    this.scene.tweens.killTweensOf([this.flash, this.message, this.help]);
    this.root!.destroy();
    this.root = undefined;
    this.wall = undefined;
    this.choices = undefined;
    this.rows = [];
  }

  private clearPrints(): void {
    for (const key of this.prints.values()) this.scene.textures.remove(key);
    this.prints.clear();
  }

  private button(x: number, y: number, w: number, words: string, run: () => void): Phaser.GameObjects.Container {
    const bg = this.scene.add.rectangle(0, 0, w, BTN_H, BTN_IDLE).setStrokeStyle(3, 0xffffff);
    const t = this.scene.add.text(0, 0, words, { fontFamily: FONT, fontSize: '16px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
    const box = this.scene.add.container(x, y, [bg, t]).setSize(w, BTN_H).setInteractive({ useHandCursor: true });
    box.on('pointerdown', run);
    return box;
  }
}

function label(s: Subject): string {
  return fillNames(s.name, nameVars(0));
}

function starRow(n: number): string {
  return '★'.repeat(n) + '☆'.repeat(3 - n);
}
