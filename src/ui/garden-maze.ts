import * as Phaser from 'phaser';
import { FONT } from '../config';
import { PERSON } from '../objects/character';
import { BUBBLES, SOAP, TREATS, makeGardenTextures } from '../objects/garden-pictures';
import { teamOf, type RoundScore } from '../services/bests';
import { difficultyOf } from '../services/difficulty';
import { bus } from '../services/event-bus';
import { faceFor, family } from '../services/family';
import {
  BATH_MS, BLANKET, CHASERS, COLS, EVERYONE, GardenGame, GardenPicks, HUGS, HUG_MS, ROWS, gardenKey, roundMessage, spot, wayOf,
  type Cell, type Chaser, type GardenEvent, type GardenTheme, type Runner, type Way, type Who,
} from '../services/garden';
import { RoundKeeper, showBest } from './best-score';
import { ChoiceButtons } from './choice-buttons';
import { viewSize } from './view';

/** One cell of the maze, in points. */
const CELL = 24;
const W = COLS * CELL;
const H = ROWS * CELL;
/** The strip above the maze: what to do, the hugs, the berries and Done. */
const TOP = 46;
/** The colors of each kind of garden: the ground, the paths and their specks, and the hedges with their leaves, front and what is dotted on them. */
interface Colors { grass: number; path: number; speck: number; hedge: number; leaves: number; front: number; dots?: number }
const COLORS: Record<GardenTheme['id'], Colors> = {
  strawberry: { grass: 0x9bd487, path: 0xecd9a8, speck: 0xd5bd84, hedge: 0x3f8f45, leaves: 0x58ad55, front: 0x2d6b38 },
  pumpkin: { grass: 0xb9b26a, path: 0xd9c094, speck: 0xb8895a, hedge: 0x9c4a2a, leaves: 0xc4682f, front: 0x6e3220, dots: 0xe8b04a },
  snow: { grass: 0xdcebf5, path: 0xdde9f4, speck: 0xb4cce0, hedge: 0x3b7a62, leaves: 0xf7fbff, front: 0x2a5a4a },
  night: { grass: 0x26395c, path: 0x4a5a86, speck: 0x6474a0, hedge: 0x16304a, leaves: 0x21455a, front: 0x0d1d33, dots: 0xa9b8f0 },
};
const CLOTH = 0xffffff;
const CLOTH_CHECK = 0xe8606a;
const PICKET = 0xf6efe0;
const BTN_IDLE = 0x2a2d4a;
const GOLD = 0xffd166;
const PANEL = 0x1d1b2e;
const CREAM = 0xf4e9c8;
const WATER = 0x7fc4ff;
/** Each player's own color: the ring under whoever they play, and their marker when they pick. */
const PLAYER_COLORS = [0xd9468f, 0x1f9e8f];
/** Buttons are 44 points tall, the touch size Apple recommends. */
const BTN_H = 44;
/** Half size is one picture pixel per screen pixel, so the characters stay sharp. */
const PEOPLE_SCALE = 0.5;
/** A finger that moves this far (points) is a swipe. */
const SWIPE = 14;
/** The cards to pick from. */
const CARD_W = 88;
const CARD_H = 122;
/** Where the chasers squeeze in around Mom for a hug (points). */
const HUG_SPOTS = [[-13, 2], [13, 2], [-22, -5], [22, -5], [0, -12]] as const;
/** How long the hug takes to gather (ms). */
const GATHER_MS = 300;

/** Someone's picture, with what goes along with them. */
interface Look {
  sprite: Phaser.GameObjects.Sprite;
  bubbles: Phaser.GameObjects.Image;
  /** Only for someone a player steers: the ring at their feet and the arrow over their head. */
  ring?: Phaser.GameObjects.Ellipse;
  arrow?: Phaser.GameObjects.Triangle;
}

/** A finger on the screen: where its swipe starts, and whose it is. */
interface Finger {
  x: number;
  y: number;
  player: number;
  swiped: boolean;
}

/**
 * Strawberry tag on screen: Mom's garden seen from above, with a row of cards first to pick who to
 * be. The rules are in services/garden.ts.
 *
 * Phaser ideas used here (the same build as the other minigames):
 *  - Everything sits in one Container at a high depth in the HUD scene, built when the game opens
 *    and destroyed when it closes. The maze is one Graphics, drawn once for each new garden.
 *  - There is no physics engine at work. The rules keep everyone on cells, and say how far along
 *    they are to the next one; every frame each picture is moved there.
 *  - people.sort('y') puts whoever stands lower on the screen in front, because a Container draws
 *    its children in order.
 *  - Swiping: a full-screen rectangle gets 'pointermove' for every finger. Each one is told apart by
 *    its pointer id, so two players can swipe at once, each on her own half of the screen.
 */
export class GardenMaze {
  private root?: Phaser.GameObjects.Container;
  private game?: GardenGame;
  private players = 1;
  /** Which twins are playing (0 or 1). */
  private twins: number[] = [];
  private roles: Who[] = [];
  private picks?: GardenPicks;
  private pickPanel?: Phaser.GameObjects.Container;
  private x0 = 0;
  private y0 = 0;
  private clock = 0;
  private hugging = 0;
  private ground!: Phaser.GameObjects.Graphics;
  private things!: Phaser.GameObjects.Container;
  private berries: { cell: Cell; pic: Phaser.GameObjects.Image }[] = [];
  private soap: { cell: Cell; pic: Phaser.GameObjects.Image }[] = [];
  private people!: Phaser.GameObjects.Container;
  private looks = new Map<Who, Look>();
  private bucket!: Phaser.GameObjects.Image;
  private help!: Phaser.GameObjects.Text;
  private bathBar!: Phaser.GameObjects.Rectangle;
  private count!: Phaser.GameObjects.Text;
  private countPic!: Phaser.GameObjects.Image;
  private hearts: Phaser.GameObjects.Text[] = [];
  private big!: Phaser.GameObjects.Text;
  private doneButton!: Phaser.GameObjects.Container;
  private endPanel?: Phaser.GameObjects.Container;
  /** The end panel's buttons, while it is up: the HUD scene sends keys and controllers to them. */
  choices?: ChoiceButtons;
  private readonly best = new RoundKeeper('garden');
  /** Which way each controller's stick was pushed last frame, so one push is one move along the cards. 'held': left over from before, until it is let go. */
  private sticks: (Way | 'held' | undefined)[] = [];
  /** The direction keys held down now, the newest last. */
  private keys = new Map<string, { player: number; way: Way }>();
  private fingers = new Map<number, Finger>();
  private wait?: Phaser.Time.TimerEvent;

  constructor(
    private readonly scene: Phaser.Scene,
    /** Called once the game closes, so the scene can hand the controls back. */
    private readonly onClose: () => void,
    /** 'Level' on the end panel: pick how hard it is, then play again. */
    private readonly pickLevel: () => void,
  ) {
    scene.input.keyboard?.on('keyup', (e: KeyboardEvent) => this.keys.delete(e.code));
    const letGo = () => this.keys.clear(); // a key let go in another window sends no keyup here
    scene.game.events.on(Phaser.Core.Events.BLUR, letGo);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.game.events.off(Phaser.Core.Events.BLUR, letGo));
  }

  get isOpen(): boolean {
    return !!this.root;
  }

  /** Open with these twins (0 or 1) playing. With two, player 1 is always the first twin. */
  open(twins: number[]): void {
    if (this.root) return;
    this.players = twins.length;
    this.twins = twins;
    // someone who played before starts on who they were last time
    if (this.roles.length !== this.players) this.roles = this.players === 1 ? [CHASERS[twins[0]!]!] : [CHASERS[0], CHASERS[1]];
    this.game = new GardenGame(this.roles, newSeed(), difficultyOf('garden'));
    this.clock = 0;
    this.draw();
    this.plant();
    this.choose();
  }

  /** The gardens won, for the best score: the players' together, and none when they are on different sides. */
  private scores(): RoundScore[] {
    return [{ who: teamOf(this.twins), score: this.game!.gardensWon }];
  }

  close(): void {
    if (!this.root) return;
    this.best.reset(this.game!.phase === 'over' ? this.scores() : undefined);
    this.wait?.remove();
    this.wait = undefined;
    // stop every tween on the game's pictures first: a tween that finishes after its picture is
    // gone would touch a destroyed object
    this.scene.tweens.killTweensOf([...this.root.getAll(), ...this.things.getAll()]);
    this.root.destroy();
    this.root = undefined;
    this.pickPanel = undefined;
    this.picks = undefined;
    this.endPanel = undefined;
    this.choices = undefined;
    this.berries = [];
    this.soap = [];
    this.looks.clear();
    this.fingers.clear();
    this.keys.clear();
    this.game = undefined;
    this.onClose();
  }

  /** Keyboard control while open. Returns true when the key was used. */
  key(e: KeyboardEvent): boolean {
    if (!this.root) return false;
    const k = gardenKey(e, this.players === 2 ? 2 : 1);
    if (!k) return false;
    if (k === 'quit') this.close();
    else if (!e.repeat) {
      if (k.do !== 'pick') {
        this.keys.delete(e.code);
        this.keys.set(e.code, { player: k.player, way: k.do });
      }
      this.input(k.player, k.do);
    }
    return true;
  }

  /** The end panel's buttons, or a controller's B: leave, or play again once a round is over. */
  press(i: 'shoot' | 'quit'): void {
    if (!this.root) return;
    if (i === 'quit') this.close();
    else if (this.endPanel) this.playAgain();
  }

  /** Every frame, for each controller (`n`) with the player it belongs to: the stick steers (or moves along the cards), A picks. */
  pad(n: number, player: number, x: number, y: number, a: boolean): void {
    if (!this.root) return;
    const way = wayOf(x, y, 0.5);
    if (way && this.sticks[n] === 'held') return a ? this.input(player, 'pick') : undefined;
    const pushed = way !== this.sticks[n];
    this.sticks[n] = way;
    if (way && pushed) this.input(player, way);
    else if (way && !this.picks) this.game!.hold(player, way);
    if (a) this.input(player, 'pick');
  }

  /** Every frame from the HUD scene. */
  tick(deltaMs: number): void {
    const g = this.game;
    if (!this.root || !g) return;
    this.clock += deltaMs;
    if (!this.picks) for (const k of [...this.keys.values()].reverse()) g.hold(k.player, k.way);
    if (!this.picks) for (const e of g.step(deltaMs)) this.happened(e);
    if (this.root) this.place(deltaMs);
  }

  private input(player: number, what: Way | 'pick'): void {
    const p = this.picks;
    if (!p) {
      if (what !== 'pick') this.game!.steer(player, what);
      return;
    }
    if (what === 'pick') this.pick(player);
    else if (what === 'left' || what === 'right') {
      p.move(player, what === 'left' ? -1 : 1);
      this.drawPicks();
    }
  }

  // ------------------------------------------------------------------ picking who to be
  private choose(): void {
    this.picks = new GardenPicks(this.players === 2 ? 2 : 1, this.roles);
    this.sticks = ['held', 'held'];
    this.help.setText('');
    this.doneButton.setVisible(true);
    this.drawPicks();
  }

  private pick(player: number, who?: Who): void {
    const p = this.picks!;
    if (!p.pick(player, who)) return;
    bus.emit('garden', { kind: 'count', n: 0 } satisfies GardenEvent);
    if (!p.done) return this.drawPicks();
    this.roles = p.picked.map((w) => w!);
    this.closePicks();
    this.game = new GardenGame(this.roles, newSeed(), difficultyOf('garden'));
    this.plant();
    this.startRound();
  }

  private closePicks(): void {
    this.pickPanel?.destroy();
    this.pickPanel = undefined;
    this.picks = undefined;
  }

  /** The cards, drawn again after every move (there are only six). */
  private drawPicks(): void {
    const s = this.scene;
    const p = this.picks!;
    this.pickPanel?.destroy();
    const two = this.players === 2;
    const panel = s.add.container(this.x0 + W / 2, this.y0 + H / 2);
    panel.add(s.add.rectangle(0, 0, W - 12, 226, PANEL, 0.95).setStrokeStyle(3, CREAM));
    const words = (y: number, text: string, size: number, color: string) => panel.add(s.add.text(0, y, text, {
      fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: 'bold', align: 'center',
    }).setOrigin(0.5));
    words(-92, two && p.next === 1 ? `Now ${twinName(1)}! Who do you want to be?` : 'Who do you want to be?', 18, '#ffd166');
    EVERYONE.forEach((who, i) => {
      const x = (i - (EVERYONE.length - 1) / 2) * (CARD_W + 7);
      const taken = p.takenBy(who);
      const here = p.at.flatMap((w, n) => (w === who && !p.picked[n] ? [n] : []));
      const color = taken !== undefined ? PLAYER_COLORS[taken]! : here.length ? PLAYER_COLORS[here[0]!]! : undefined;
      const bg = s.add.rectangle(0, 0, CARD_W, CARD_H, taken !== undefined ? color! : BTN_IDLE).setStrokeStyle(color === undefined ? 2 : 4, color ?? 0xffffff);
      const card = s.add.container(x, -10, [bg]).setSize(CARD_W, CARD_H).setInteractive({ useHandCursor: true });
      // both looking at the same card: the second one's color goes just inside the first
      if (here.length > 1) card.add(s.add.rectangle(0, 0, CARD_W - 9, CARD_H - 9).setStrokeStyle(4, PLAYER_COLORS[here[1]!]!));
      const face = faceFor(nameOf(who))?.portrait;
      card.add(face ? s.add.image(0, -14, `portrait-${face}`).setScale(0.375) : s.add.sprite(0, -14, spriteOf(who), PERSON.idle.down).setScale(0.8));
      card.add(s.add.text(0, 31, nameOf(who), { fontFamily: FONT, fontSize: '14px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5));
      const note = taken !== undefined ? (two ? `${twinName(taken)}!` : '') : who === 'mom' ? 'picks' : 'chases';
      card.add(s.add.text(0, 48, note, { fontFamily: FONT, fontSize: '12px', color: '#f4e9c8' }).setOrigin(0.5));
      card.on('pointerdown', () => {
        if (this.picks?.next !== undefined) this.pick(this.picks.next, who);
      });
      panel.add(card);
    });
    words(68, `${nameOf('mom')} picks strawberries. Everyone else tries to hug her!`, 14, '#ffffff');
    const touch = s.sys.game.device.input.touch;
    words(90, touch ? two ? `${twinName(p.next ?? 0)}, tap a card.` : 'Tap a card.'
      : two ? `${twinName(0)}: A D and E    ${twinName(1)}: ← → and Enter` : 'Pick with ← → and press Space', 13, '#c9cbe0');
    this.pickPanel = panel;
    this.root!.add(panel);
    this.root!.bringToTop(this.doneButton);
  }

  // ------------------------------------------------------------------ play
  private startRound(): void {
    const g = this.game!;
    this.sticks = []; // someone already pushing the way they want to run is off at once
    this.fingers.clear();
    const touch = this.scene.sys.game.device.input.touch;
    const how = touch ? this.players === 2 ? 'Swipe on your side of the screen.' : 'Swipe to run.' : this.players === 2 ? 'Run: W A S D or arrows.' : 'Run with the arrow keys.';
    const mom = nameOf('mom');
    const what = g.versus ? `${nameOf(g.roles.find((r) => r !== 'mom')!)}, hug ${mom} before the ${g.theme.many} are gone!`
      : g.mom.player !== undefined ? `${g.theme.gather} every ${g.theme.one}! Soap helps you chase them.` : `Hug ${mom} ${HUGS} times! Watch out for the soap.`;
    this.help.setText(`${what}\n${how}`);
    this.say(String(g.count), 600);
    this.refresh();
  }

  /** A new garden: the hedges, the berries and the buckets. */
  private plant(): void {
    const g = this.game!;
    const s = this.scene;
    this.drawGround();
    s.tweens.killTweensOf(this.things.getAll());
    this.things.removeAll(true);
    const put = (cell: Cell, key: string) => {
      const pic = s.add.image(this.px(cell.x), this.py(cell.y), key).setScale(0.5);
      this.things.add(pic);
      return { cell, pic };
    };
    this.berries = g.garden.berries.map((c) => put(c, TREATS[g.theme.id]));
    this.soap = g.garden.buckets.map((c) => put(c, SOAP));
    this.countPic.setTexture(TREATS[g.theme.id]);
    this.hugging = 0;

    for (const l of this.looks.values()) for (const o of [l.sprite, l.bubbles, l.ring, l.arrow]) o?.destroy();
    this.looks.clear();
    for (const r of [g.mom, ...g.chasers]) {
      const sprite = s.add.sprite(0, 0, spriteOf(r.who), PERSON.idle.down).setOrigin(0.5, 1).setScale(PEOPLE_SCALE);
      const bubbles = s.add.image(0, 0, BUBBLES).setOrigin(0.5, 1).setScale(PEOPLE_SCALE).setVisible(false);
      const look: Look = { sprite, bubbles };
      this.people.add([sprite, bubbles]);
      if (r.player !== undefined) {
        const color = PLAYER_COLORS[this.players === 1 ? Math.max(0, CHASERS.indexOf(r.who as Chaser['who'])) % 2 : r.player]!;
        look.ring = s.add.ellipse(0, 0, 25, 11, color, 0.55).setStrokeStyle(2, 0xffffff);
        look.arrow = s.add.triangle(0, 0, 0, 0, 14, 0, 7, 9, color).setStrokeStyle(1.5, 0xffffff);
        this.people.add([look.ring, look.arrow]);
      }
      this.looks.set(r.who, look);
    }
    this.place(0);
    this.refresh();
  }

  /** Something happened: words, a sound, and a little animation. */
  private happened(e: GardenEvent): void {
    const g = this.game!;
    bus.emit('garden', e);
    const s = this.scene;
    switch (e.kind) {
      case 'count':
        this.say(String(e.n), 600);
        break;
      case 'go':
        this.say(g.hugs ? 'Run again!' : 'Go!', 600);
        break;
      case 'berry': {
        const pic = this.berries.find((b) => at(b.cell, e.cell))!.pic;
        s.tweens.add({ targets: pic, scale: 0.9, alpha: 0, y: pic.y - 12, duration: 220, onComplete: () => pic.setVisible(false) });
        break;
      }
      case 'bath':
        this.soap.find((b) => at(b.cell, e.cell))!.pic.setVisible(false);
        this.say(g.mom.player === undefined ? 'Bath time! Run away!' : 'Bath time! Get them!', 1100, '#bfe6ff');
        break;
      case 'bath-over':
        break;
      case 'bubbles':
        this.say(`Splish splash, ${nameOf(e.who)}!`, 800, '#bfe6ff');
        break;
      case 'hug':
        this.hugging = 0;
        this.say(g.hugs === HUGS ? 'The biggest hug ever!' : 'Group hug!', HUG_MS - 300, '#ffb3cc');
        this.floatHearts();
        break;
      case 'over':
        this.finish();
    }
    this.refresh();
  }

  private px(x: number): number {
    return this.x0 + (x + 0.5) * CELL;
  }

  private py(y: number): number {
    return this.y0 + (y + 0.5) * CELL;
  }

  /** Put everyone where the rules say they are. */
  private place(deltaMs: number): void {
    const g = this.game!;
    const together = g.phase === 'hug' || (g.phase === 'over' && !g.momWon);
    if (together) this.hugging += deltaMs;
    const m = spot(g.mom);
    // keep the whole hug inside the garden
    const hug = { x: Phaser.Math.Clamp(this.px(m.x), this.x0 + 40, this.x0 + W - 40), y: this.py(m.y) + 9 };
    const pull = together ? Math.min(1, this.hugging / GATHER_MS) : 0;
    for (const r of [g.mom, ...g.chasers]) {
      const c = r === g.mom ? undefined : (r as Chaser);
      const p = spot(r);
      const [dx, dy] = c ? HUG_SPOTS[g.chasers.indexOf(c)]! : [0, 0];
      const x = Phaser.Math.Linear(this.px(p.x), hug.x + dx, pull);
      const y = Phaser.Math.Linear(this.py(p.y) + 9, hug.y + dy, pull);
      const look = this.looks.get(r.who)!;
      const cheer = together || g.phase === 'over';
      const hop = cheer ? Math.abs(Math.sin(this.clock / 150 + p.x)) * 4 : 0;
      const slipping = !!c && g.bath > 0 && c.mode === 'chasing';
      look.sprite.setPosition(x, y - hop).setFrame(cheer ? PERSON.idle.down : this.frame(r)).setAngle(slipping ? Math.sin(this.clock / 60) * 6 : 0);
      look.bubbles.setVisible(!!c?.bubbly && !together).setPosition(x, y + 0.2).setAngle(Math.sin(this.clock / 200) * 4);
      look.ring?.setPosition(x, y - 2);
      look.arrow?.setPosition(x, y - 50 + Math.sin(this.clock / 180) * 2);
    }
    const mom = this.looks.get('mom')!.sprite;
    this.bucket.setVisible(g.bath > 0 && g.phase === 'playing').setPosition(mom.x + 11, mom.y - 13);
    this.bathBar.setVisible(g.bath > 0 && g.phase === 'playing').setSize(Math.max(1, 200 * (g.bath / BATH_MS)), 4);
    // rings lie on the ground, arrows float over everyone, and the rest stand in front of whoever is behind them
    this.people.sort('y', (a: Phaser.GameObjects.Components.Transform, b: Phaser.GameObjects.Components.Transform) => this.order(a) - this.order(b));
    for (const { pic } of this.soap) pic.setAngle(Math.sin(this.clock / 250 + pic.x) * 6);
  }

  private order(o: Phaser.GameObjects.Components.Transform): number {
    if (o instanceof Phaser.GameObjects.Ellipse) return -1000;
    if (o instanceof Phaser.GameObjects.Triangle) return 10_000;
    return o === this.bucket ? this.looks.get('mom')!.sprite.y + 0.1 : o.y;
  }

  private frame(r: Runner): number {
    if (!r.way || this.game!.phase !== 'playing') return PERSON.idle[r.way ?? 'down'];
    const walk = PERSON.walk[r.way];
    return walk[Math.floor(this.clock / 110) % walk.length]!;
  }

  private floatHearts(): void {
    const { x, y } = this.looks.get('mom')!.sprite;
    for (let i = 0; i < 6; i++) {
      const h = this.scene.add.text(x + (i - 2.5) * 13, y - 40, '♥', { fontFamily: FONT, fontSize: '18px', color: '#ff6f9f' }).setOrigin(0.5).setStroke('#ffffff', 3);
      this.things.add(h);
      this.scene.tweens.add({ targets: h, y: h.y - 34 - (i % 3) * 8, alpha: 0, delay: 150 + i * 70, duration: 1000, onComplete: () => h.destroy() });
    }
    this.root!.bringToTop(this.big);
  }

  /** The berries left and the hugs so far. */
  private refresh(): void {
    const g = this.game!;
    this.count.setText(`${g.left}`);
    this.hearts.forEach((h, i) => h.setColor(i < g.hugs ? '#ff6f9f' : '#4a4d6b'));
  }

  /** The round is over: a moment to cheer, then the end panel. */
  private finish(): void {
    const g = this.game!;
    if (g.momWon) this.say(`Every ${g.theme.one} ${g.theme.gathered}!`, 1500, '#ffd166');
    this.wait = this.scene.time.delayedCall(g.momWon ? 1900 : 700, () => {
      this.wait = undefined;
      if (this.root && this.game === g) this.showEnd();
    });
  }

  private closeEnd(): void {
    this.endPanel?.destroy();
    this.endPanel = undefined;
    this.choices = undefined;
  }

  private playAgain(): void {
    this.best.reset();
    this.closeEnd();
    this.game!.again(newSeed(), difficultyOf('garden'));
    this.plant();
    this.startRound();
  }

  private showEnd(): void {
    const g = this.game!;
    const s = this.scene;
    this.closePicks();
    bus.emit('garden-over');
    const panel = s.add.container(this.x0 + W / 2, this.y0 + H / 2);
    panel.add(s.add.rectangle(0, 0, 490, 156, PANEL, 0.95).setStrokeStyle(3, CREAM));
    panel.add(s.add.text(0, -46, roundMessage(g, nameOf('mom')), {
      fontFamily: FONT, fontSize: '17px', color: '#ffd166', fontStyle: 'bold', align: 'center', wordWrap: { width: 410 },
    }).setOrigin(0.5).setStroke('#000000', 3));
    const facts = [`Hugs: ${g.hugs}`, `Baths: ${g.bubbled}`, ...(g.versus ? [] : [`Garden ${g.level}`])];
    panel.add(s.add.text(0, -8, facts.join('   ·   '), { fontFamily: FONT, fontSize: '14px', color: '#ffffff' }).setOrigin(0.5));
    this.choices = new ChoiceButtons(s, panel, 42, 106, [
      { label: g.playersWon ? 'Next garden' : 'Play again', run: () => this.press('shoot') },
      { label: 'Switch', run: () => this.switchRoles() },
      // with a player on each side the levels change nothing: the girls play each other
      ...(g.versus ? [] : [{ label: 'Level', run: this.pickLevel }]),
      { label: 'Done', run: () => this.press('quit') },
    ]);
    if (!g.versus) showBest(s, panel, { game: 'garden', bests: this.best.keep(this.scores()), height: 156, won: g.playersWon });
    this.endPanel = panel;
    this.root!.add(panel);
  }

  /** Back to the cards, to be someone else. */
  private switchRoles(): void {
    this.best.reset();
    this.closeEnd();
    this.choose();
  }

  private say(text: string, hold: number, color = '#ffffff'): void {
    this.scene.tweens.killTweensOf(this.big);
    this.big.setText(text).setColor(color).setAlpha(1).setScale(0.6);
    this.scene.tweens.add({ targets: this.big, scale: 1, duration: 200, ease: 'Back.Out' });
    this.scene.tweens.add({ targets: this.big, alpha: 0, delay: hold, duration: 250 });
  }

  // ------------------------------------------------------------------ fingers
  private down(p: Phaser.Input.Pointer): void {
    if (this.picks || this.endPanel) return;
    const player = this.players === 2 && p.worldX > this.x0 + W / 2 ? 1 : 0;
    this.fingers.set(p.id, { x: p.worldX, y: p.worldY, player, swiped: false });
  }

  /** A swipe steers as soon as it is long enough, and the finger can stay down and swipe on. */
  private moved(p: Phaser.Input.Pointer): void {
    const f = this.fingers.get(p.id);
    const way = f && wayOf(p.worldX - f.x, p.worldY - f.y, SWIPE);
    if (!f || !way) return;
    this.game?.steer(f.player, way);
    Object.assign(f, { x: p.worldX, y: p.worldY, swiped: true });
  }

  /** A tap (no swipe) steers toward where it was. */
  private up(p: Phaser.Input.Pointer): void {
    const f = this.fingers.get(p.id);
    this.fingers.delete(p.id);
    const g = this.game;
    if (!f || f.swiped || !g) return;
    const r = [g.mom, ...g.chasers].find((x) => x.player === f.player)!;
    const way = wayOf(f.x - this.px(spot(r).x), f.y - this.py(spot(r).y), 1);
    if (way) g.steer(f.player, way);
  }

  // ------------------------------------------------------------------ drawing
  private draw(): void {
    const s = this.scene;
    makeGardenTextures(s);
    const { width, height } = viewSize(s);
    this.x0 = Math.round((width - W) / 2);
    this.y0 = Math.round((height - TOP - H) / 2) + TOP;
    const right = this.x0 + W;
    const mid = this.y0 - TOP / 2;

    const shade = s.add.rectangle(0, 0, width, height, PANEL, 1).setOrigin(0, 0).setInteractive();
    shade.on('pointerdown', (p: Phaser.Input.Pointer) => this.down(p));
    shade.on('pointermove', (p: Phaser.Input.Pointer) => this.moved(p));
    shade.on('pointerup', (p: Phaser.Input.Pointer) => this.up(p));
    this.ground = s.add.graphics();
    this.things = s.add.container(0, 0);
    this.bucket = s.add.image(0, 0, SOAP).setScale(0.42).setVisible(false);
    this.people = s.add.container(0, 0, [this.bucket]);
    this.root = s.add.container(0, 0, [shade, this.ground, this.things, this.people]).setDepth(300);

    this.help = s.add.text(this.x0 + 4, mid, '', { fontFamily: FONT, fontSize: '13px', color: '#ffffff', fontStyle: 'bold', lineSpacing: 2 }).setOrigin(0, 0.5);
    this.bathBar = s.add.rectangle(this.x0 + 4, this.y0 - 3, 200, 4, WATER).setOrigin(0, 0.5).setVisible(false);
    this.hearts = Array.from({ length: HUGS }, (_, i) => s.add.text(right - 226 + i * 20, mid, '♥', { fontFamily: FONT, fontSize: '22px', color: '#4a4d6b' }).setOrigin(0.5));
    this.count = s.add.text(right - 134, mid, '', { fontFamily: FONT, fontSize: '17px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0, 0.5);
    this.countPic = s.add.image(right - 148, mid, TREATS.strawberry).setScale(0.7);
    this.big = s.add.text(this.x0 + W / 2, this.y0 + H / 2 + 26, '', { fontFamily: FONT, fontSize: '30px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000000', 6).setAlpha(0);
    const bg = s.add.rectangle(0, 0, 76, BTN_H, BTN_IDLE).setStrokeStyle(3, 0xffffff);
    const t = s.add.text(0, 0, 'Done', { fontFamily: FONT, fontSize: '16px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
    this.doneButton = s.add.container(right - 40, mid - 1, [bg, t]).setSize(76, BTN_H).setInteractive({ useHandCursor: true });
    this.doneButton.on('pointerdown', () => this.press('quit'));
    this.root.add([this.help, this.bathBar, ...this.hearts, this.countPic, this.count, this.big, this.doneButton]);
  }

  /** The garden from above, in its own colors: paths between hedges, and the blanket behind its low white gates. */
  private drawGround(): void {
    const g = this.ground.clear();
    const map = this.game!.garden.ground;
    const { x0, y0 } = this;
    const colors = COLORS[this.game!.theme.id];
    g.fillStyle(colors.grass, 1).fillRect(x0, y0, W, H);
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const left = x0 + x * CELL;
        const top = y0 + y * CELL;
        if (map[y]![x] === 'path') {
          g.fillStyle(colors.path, 1).fillRect(left, top, CELL, CELL);
          g.fillStyle(colors.speck, 1).fillRect(left + ((x * 7 + y * 3) % 17) + 2, top + ((x * 5 + y * 11) % 17) + 2, 2, 2);
        } else if (map[y]![x] === 'hedge') {
          g.fillStyle(colors.hedge, 1).fillRect(left, top, CELL, CELL);
          g.fillStyle(colors.leaves, 1).fillCircle(left + 7, top + 7, 5).fillCircle(left + 17, top + 9, 5).fillCircle(left + 11, top + 16, 5);
          if (colors.dots) g.fillStyle(colors.dots, 1).fillRect(left + ((x * 5 + y * 7) % 15) + 3, top + ((x * 11 + y * 3) % 13) + 3, 2, 2);
          // the hedge's front, where a path runs below it
          if (map[y + 1]?.[x] && map[y + 1]![x] !== 'hedge') g.fillStyle(colors.front, 1).fillRect(left, top + CELL - 6, CELL, 6);
        }
      }
    }
    // the picnic blanket
    const bx = x0 + BLANKET.left * CELL;
    const by = y0 + BLANKET.y * CELL - 6;
    const bw = (BLANKET.right - BLANKET.left + 1) * CELL;
    g.fillStyle(CLOTH, 1).fillRect(bx + 4, by, bw - 8, CELL + 4);
    g.fillStyle(CLOTH_CHECK, 0.6);
    for (let x = 0; x < bw - 8; x += 16) g.fillRect(bx + 4 + x, by, 8, CELL + 4);
    for (let y = 0; y < CELL + 4; y += 16) g.fillRect(bx + 4, by + y, bw - 8, 8);
    g.fillStyle(PICKET, 1).lineStyle(1, 0xc9b998, 1);
    for (let x = bx + 3; x < bx + bw - 4; x += 12) g.fillRect(x, by - CELL + 6, 5, 12).strokeRect(x, by - CELL + 6, 5, 12);
    g.lineStyle(2, GOLD, 0.6).strokeRect(x0, y0, W, H);
  }
}

const at = (a: Cell, b: Cell): boolean => a.x === b.x && a.y === b.y;

function person(who: Who): { name: string; sprite: string } {
  if (who === 'mom') return family.parent2;
  if (who === 'twin1' || who === 'twin2') return family.twins[who === 'twin1' ? 0 : 1];
  return family[who];
}
const nameOf = (who: Who): string => person(who).name;
const spriteOf = (who: Who): string => person(who).sprite;
const twinName = (i: number): string => family.twins[i]!.name;

function newSeed(): number {
  return Math.floor(Math.random() * 1_000_000);
}
