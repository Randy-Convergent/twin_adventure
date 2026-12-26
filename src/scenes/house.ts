import * as Phaser from 'phaser';
import { FOLLOW_GAP, WALK_SPEED } from '../config';
import { CAT, Character, DOG, PERSON } from '../objects/character';
import { Controls } from '../objects/controls';
import { Trail } from '../objects/trail';
import { bus } from '../services/event-bus';
import { family, nameVars } from '../services/family';
import { isNight, passTime, type Sky } from '../services/daylight';
import { StepCounter } from '../services/footsteps';
import {
  FRONT_DOOR, HOUSE_PETS, HOUSE_SIZE, HOUSE_THINGS, HOUSE_WINDOWS, INSIDE, atFrontDoor, canStand, floorAt, houseBlocks, lookedAt, walkInHouse,
  type HouseNow, type HousePet,
} from '../services/house';
import { Jump, JUMP_HEIGHT } from '../services/jump';
import { lookOn } from '../services/looks';
import { leash, type PlayerCount, type PlayerInput } from '../services/players';
import { PETS } from '../services/scenarios';
import { worldVars } from '../services/small-talk';

/** What World tells the house when the twins walk in. */
export interface HouseVisit {
  leader: number;
  players: PlayerCount;
  /** The pets that are in (not the one the twins are still looking for). */
  pets: HousePet[];
}

const DAY_SKY = 0x9fd4f2;
const NIGHT_SKY = 0x16203f;
/** Behind everything: the sky, then the falling snow, seen through the rooms picture's windows. */
const DEPTH = { sky: -4, snow: -3, rooms: -2, flat: -1, shade: 5000, glow: 5001, hint: 5002 } as const;
/** The camera may show this much dark around the house, so the goal line and the buttons never cover the corners of a room. */
const MARGIN = { left: 170, top: 120, right: 110 } as const;
/** How far apart the trail's points are (px), as in World when walking. */
const TRAIL_STEP = WALK_SPEED / 60;

/**
 * The inside of the family's house. World starts it when a twin walks in at the front door, and
 * goes to sleep; it wakes up when this scene says the twins went out again ('house-leave').
 *
 * Phaser ideas used here:
 *  - A sleeping scene keeps everything it had but is neither updated nor drawn. So the neighborhood
 *    is just as the twins left it, and only one of the two costs any work.
 *  - An atlas is one picture with many small ones on it, and a list of where each is. `add.image(x,
 *    y, 'house-things', 'sofa')` draws the frame called "sofa".
 *  - There is no physics here. The twins move by the plain rules in services/house.ts.
 */
export class HouseScene extends Phaser.Scene {
  private visit!: HouseVisit;
  private twins: Character[] = [];
  /** Where each twin's feet are on the floor (her picture is higher while she jumps). */
  private feet: { x: number; y: number }[] = [];
  private jumps: Jump[] = [];
  private shadows: Phaser.GameObjects.Ellipse[] = [];
  private steps: StepCounter[] = [];
  private leader = 0;
  private trail = new Trail(200);
  private controls!: Controls;
  private talking = false;
  private dialogueEndFrame = -1;
  private leaving = false;
  private now: HouseNow = { season: false, pets: [] };
  private blocks: ReturnType<typeof houseBlocks> = [];
  private seasonThings: Phaser.GameObjects.Image[] = [];
  private treeGlow?: Phaser.GameObjects.Image;
  private fire!: Phaser.GameObjects.Image;
  private skies: Phaser.GameObjects.Rectangle[] = [];
  private flakes: { dot: Phaser.GameObjects.Rectangle; of: (typeof HOUSE_WINDOWS)[number]; speed: number }[] = [];
  private shade!: Phaser.GameObjects.Rectangle;
  private dark = false;
  private hint!: Phaser.GameObjects.Text;
  private doorHint!: Phaser.GameObjects.Text;
  private camTarget!: Phaser.GameObjects.Zone;

  constructor() {
    super('house');
  }

  create(visit: HouseVisit): void {
    this.visit = visit;
    this.leader = visit.leader;
    this.talking = false;
    this.leaving = false;
    this.dialogueEndFrame = -1;

    // ---- the rooms, with the sky behind their windows
    this.skies = HOUSE_WINDOWS.map((w) => this.add.rectangle(w.x, w.y, w.w, w.h, DAY_SKY).setOrigin(0).setDepth(DEPTH.sky));
    this.flakes = HOUSE_WINDOWS.flatMap((of) => Array.from({ length: Math.round((of.w * of.h) / 700) }, () => ({
      of, speed: Phaser.Math.Between(18, 40), dot: this.add.rectangle(of.x + Math.random() * of.w, of.y + Math.random() * of.h, 3, 3, 0xffffff).setDepth(DEPTH.snow),
    })));
    this.add.image(0, 0, 'house-rooms').setOrigin(0).setDepth(DEPTH.rooms);

    // ---- furniture: whoever's feet are lower on the screen is drawn in front
    this.seasonThings = [];
    for (const t of HOUSE_THINGS) {
      const image = this.add.image(t.x, t.y, 'house-things', t.id).setOrigin(0.5, 1).setDepth(t.flat ? DEPTH.flat : t.y);
      if (t.season) this.seasonThings.push(image);
      if (t.id === 'fireplace') this.fire = this.add.image(t.x, t.y, 'house-things', 'fire1').setOrigin(0.5, 1).setDepth(t.y + 0.1);
      if (t.id === 'tree') {
        this.treeGlow = this.add.image(t.x, t.y, 'house-things', 'tree_glow').setOrigin(0.5, 1).setDepth(DEPTH.glow).setBlendMode(Phaser.BlendModes.ADD);
        this.tweens.add({ targets: this.treeGlow, alpha: { from: 0.35, to: 1 }, duration: 900, yoyo: true, repeat: -1 });
      }
    }
    // in the evening the lamps make everything a little warmer
    this.shade = this.add.rectangle(-MARGIN.left, -MARGIN.top, HOUSE_SIZE.width + MARGIN.left + MARGIN.right, HOUSE_SIZE.height + MARGIN.top, 0xffffff).setOrigin(0).setDepth(DEPTH.shade).setBlendMode(Phaser.BlendModes.MULTIPLY);

    // ---- the pets that are in
    for (const id of visit.pets) {
      const { x, y, up } = HOUSE_PETS[id];
      const look = PETS[id];
      const sprite = this.add.sprite(x, y - up, look.sprite, look.restFrame).setOrigin(0.5, 1).setDepth(y + (up ? 1 : 0));
      new Character(sprite, look.sprite, look.kind === 'dog' ? DOG : CAT);
      sprite.anims.play(look.restAnim);
    }

    // ---- the twins, just inside the front door
    this.feet = [0, 1].map((i) => ({ x: INSIDE.x + (visit.players === 2 ? (i ? 28 : -28) : 0), y: INSIDE.y }));
    this.twins = family.twins.map((t, i) => {
      const twin = new Character(this.add.sprite(this.feet[i]!.x, this.feet[i]!.y, t.sprite, 0).setOrigin(0.5, 1), t.sprite, PERSON);
      twin.face('up');
      return twin;
    });
    this.trail = new Trail(200);
    this.trail.reset(this.feet[this.leader]!, { x: INSIDE.x - 120, y: INSIDE.y });
    if (visit.players === 1) this.feet[1 - this.leader] = { ...this.trail.at(FOLLOW_GAP) }; // beside her, not in the same spot
    this.jumps = [new Jump(), new Jump()];
    this.steps = [new StepCounter(), new StepCounter()];
    this.shadows = [0, 1].map(() => this.add.ellipse(0, 0, 40, 12, 0x000000, 0.3).setVisible(false));

    const mark = (text: string) => this.add.text(0, 0, text, { fontFamily: 'sans-serif', fontSize: '32px', color: '#ffd166', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000', 8).setDepth(DEPTH.hint).setVisible(false);
    this.hint = mark('!');
    this.doorHint = mark('▼').setPosition(FRONT_DOOR.x, FRONT_DOOR.y - 14);
    this.tweens.add({ targets: this.doorHint, y: FRONT_DOOR.y - 4, duration: 400, yoyo: true, repeat: -1 });

    this.dressUp();
    this.showSky(passTime(0));

    // ---- camera
    const cam = this.cameras.main;
    cam.setBounds(-MARGIN.left, -MARGIN.top, HOUSE_SIZE.width + MARGIN.left + MARGIN.right, HOUSE_SIZE.height + MARGIN.top).setBackgroundColor('#2b2630').setRoundPixels(true);
    this.camTarget = this.add.zone(0, 0, 1, 1);
    this.aimCamera();
    cam.startFollow(this.camTarget, true, 0.15, 0.15);
    cam.centerOn(this.camTarget.x, this.camTarget.y);
    cam.fadeIn(250);

    // ---- input and events
    this.controls = new Controls(this, visit.players, () => this.talking || this.leaving || this.game.loop.frame === this.dialogueEndFrame);
    // the map is of the neighborhood
    const onMap = () => this.say('house_map');
    this.input.keyboard?.on('keydown-M', onMap);
    const onEnd = () => {
      this.talking = false;
      this.dialogueEndFrame = this.game.loop.frame; // the press that closed it does nothing else
    };
    const onMenu = (open: boolean) => {
      this.controls.clear();
      this.controls.settle();
      if (open) this.scene.pause();
      else this.scene.resume();
    };
    const onLook = () => {
      this.dressUp();
      this.showSky(passTime(0));
    };
    bus.on('map-toggle', onMap);
    bus.on('dialogue-end', onEnd);
    bus.on('menu-open', onMenu);
    bus.on('look-changed', onLook);
    this.events.once('shutdown', () => {
      bus.off('map-toggle', onMap);
      bus.off('dialogue-end', onEnd);
      bus.off('menu-open', onMenu);
      bus.off('look-changed', onLook);
    });
  }

  update(time: number, dtMs: number): void {
    this.showSky(passTime(dtMs));
    this.fire.setFrame(Math.floor(time / 220) % 2 ? 'fire1' : 'fire2');
    for (const { dot, of, speed } of this.flakes) {
      dot.y += (speed * dtMs) / 1000;
      if (dot.y > of.y + of.h - 3) dot.y = of.y;
    }

    const inputs = this.controls.read(this.talking || this.leaving);
    if (inputs.some((p) => p.map)) this.say('house_map');
    if (this.visit.players === 1) {
      if (inputs[0]!.swap) this.swap();
      this.drive(this.leader, inputs[0]!, dtMs);
      this.trail.push(this.feet[this.leader]!, TRAIL_STEP);
      this.follow(1 - this.leader, dtMs);
    } else inputs.forEach((p, i) => this.drive(i, p, dtMs));
    this.twins.forEach((_, i) => this.draw(i, dtMs));
    this.aimCamera();
    this.showHints();

    const steering = this.visit.players === 2 ? [0, 1] : [this.leader];
    const out = steering.find((i) => inputs[i === this.leader && this.visit.players === 1 ? 0 : i]!.y > 0.5 && atFrontDoor(this.feet[i]!));
    if (out !== undefined && !this.talking && !this.leaving) this.leave(out);
  }

  /** Moves twin i for one frame from a player's input. */
  private drive(i: number, input: PlayerInput, dtMs: number): void {
    const len = Math.max(1, Math.hypot(input.x, input.y));
    let v = { x: input.x / len, y: input.y / len };
    const at = this.feet[i]!;
    if (this.visit.players === 2) {
      const view = this.cameras.main.worldView;
      v = leash(at, this.feet[1 - i]!, v, { x: view.width - 160, y: view.height - 200 });
    }
    if (input.jump && this.jumps[i]!.start()) bus.emit('jumped');
    const step = (WALK_SPEED * Math.min(dtMs, 100)) / 1000;
    this.feet[i] = walkInHouse(at, v.x * step, v.y * step, this.blocks);
    this.twins[i]!.animate(v.x, v.y);
    if (input.action) this.look(i);
  }

  /** The twin behind walks where the leader walked. */
  private follow(i: number, dtMs: number): void {
    const to = this.trail.at(FOLLOW_GAP);
    const at = this.feet[i]!;
    const k = Math.min(1, dtMs / 60);
    const dx = to.x - at.x;
    const dy = to.y - at.y;
    this.feet[i] = { x: at.x + dx * k, y: at.y + dy * k };
    this.twins[i]!.animate(Math.abs(dx) > 1 ? dx : 0, Math.abs(dy) > 1 ? dy : 0);
  }

  private draw(i: number, dtMs: number): void {
    const { x, y } = this.feet[i]!;
    const h = this.jumps[i]!.update(dtMs);
    this.twins[i]!.sprite.setPosition(x, y - h).setDepth(y - (i === this.leader ? 0 : 0.5));
    this.shadows[i]!.setVisible(h > 0).setPosition(x, y - 4).setScale(1 - (0.4 * h) / JUMP_HEIGHT).setDepth(y - 1);
    const steered = this.visit.players === 2 || i === this.leader;
    if (this.steps[i]!.update(x, y, steered && !h && !this.talking) && floorAt(x, y) === 'wood') bus.emit('footstep', 'hard');
  }

  private aimCamera(): void {
    const [a, b] = this.feet as [{ x: number; y: number }, { x: number; y: number }];
    const at = this.visit.players === 2 ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : this.feet[this.leader]!;
    this.camTarget.setPosition(at.x, at.y - 48);
  }

  /** "!" over whatever Action would look at, and an arrow at the front door. */
  private showHints(): void {
    const steering = this.visit.players === 2 ? [this.leader, 1 - this.leader] : [this.leader];
    const i = this.talking || this.leaving ? undefined : steering.find((n) => lookedAt(this.feet[n]!, this.twins[n]!.dir, this.now));
    this.hint.setVisible(i !== undefined);
    if (i !== undefined) {
      const s = this.twins[i]!.sprite;
      this.hint.setPosition(s.x, s.y - 112 - 5 * Math.abs(Math.sin(this.time.now / 250)));
    }
    this.doorHint.setVisible(!this.leaving && this.feet.some((f) => Math.hypot(f.x - FRONT_DOOR.x, f.y - FRONT_DOOR.y) < 150));
  }

  /** The Action button for twin i: say something about what she faces. */
  private look(i: number): void {
    const knot = lookedAt(this.feet[i]!, this.twins[i]!.dir, this.now);
    if (!knot) return;
    this.lead(i);
    this.say(knot);
  }

  /** With two players: twin i is the one doing things now (the HUD shows her name and face for what she says). */
  private lead(i: number): void {
    if (this.visit.players === 1 || i === this.leader) return;
    this.leader = i;
    bus.emit('leader-changed', i);
  }

  private say(knot: string): void {
    if (this.talking || this.leaving) return;
    this.talking = true;
    for (const t of this.twins) t.animate(0, 0);
    bus.emit('dialogue-start', knot, { ...nameVars(this.leader), ...worldVars({ night: this.dark, snow: lookOn('snow'), lights: lookOn('lights') }) });
  }

  private swap(): void {
    if (this.talking || this.leaving) return;
    for (const j of this.jumps) j.land();
    const old = this.leader;
    this.leader = 1 - old;
    this.feet[this.leader] = { ...this.feet[old]! };
    this.twins[this.leader]!.face(this.twins[old]!.dir);
    bus.emit('leader-changed', this.leader);
  }

  /** The Christmas things come out and go away with the lights (the Settings page can switch them). */
  private dressUp(): void {
    this.now = { season: lookOn('lights'), pets: this.visit.pets };
    this.blocks = houseBlocks(this.now);
    for (const t of this.seasonThings) t.setVisible(this.now.season);
    this.treeGlow?.setVisible(this.now.season);
    for (const f of this.flakes) f.dot.setVisible(lookOn('snow'));
    // nobody ends up inside the tree when it comes back: whoever stood there steps out to the open floor
    this.feet.forEach((f, i) => {
      if (canStand(f.x, f.y, this.blocks)) return;
      this.feet[i] = { ...INSIDE };
      this.trail.reset(INSIDE);
    });
  }

  private showSky(sky: Sky): void {
    this.dark = isNight(sky);
    const mix = Phaser.Display.Color.Interpolate.ColorWithColor(Phaser.Display.Color.ValueToColor(DAY_SKY), Phaser.Display.Color.ValueToColor(NIGHT_SKY), 100, sky.dark * 100);
    for (const s of this.skies) s.setFillStyle(Phaser.Display.Color.GetColor(mix.r, mix.g, mix.b));
    this.shade.setVisible(sky.dark > 0).setFillStyle(Phaser.Display.Color.GetColor(255 - 8 * sky.dark, 255 - 20 * sky.dark, 255 - 40 * sky.dark));
  }

  /** Out through the front door, twin i first. World wakes up where the twins went in. */
  private leave(i: number): void {
    this.leaving = true;
    this.lead(i);
    this.cameras.main.fadeOut(250);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      bus.emit('house-leave', this.leader);
      this.scene.stop();
    });
  }

  /** Used by the Playwright tests: put the leader somewhere (in tiles). */
  debugStand(x: number, y: number, dir: 'up' | 'down' | 'left' | 'right'): void {
    this.feet[this.leader] = { x: x * 64, y: y * 64 };
    this.trail.reset(this.feet[this.leader]!);
    this.twins[this.leader]!.face(dir);
  }
}
