import * as Phaser from 'phaser';
import { TILE } from '../config';
import { bus } from '../services/event-bus';
import { footprint, type Pt, type Rect, type StreetMap } from '../services/streets';
import { MAX_CARS, Traffic, hits, type Car } from '../services/traffic';

/** The driving cars' pictures (tools/art/make_cars.py): a row for each color, a column for each view. */
export const CARS = { key: 'cars', frameWidth: 192, frameHeight: 128 } as const;
const CAR_COLORS = 5;
const COLUMNS = 5;
const FRONT = 3;
const BACK = 4;
/** The wheels' pictures repeat after a fifth of a turn: this many px of road for each picture. */
const PX_PER_WHEEL_FRAME = 7;
/** Where the tires touch the ground, from the top of a picture, and from the middle of the footprint. */
const GROUND_ROW = 122;
const GROUND_BELOW = 24;
/** A twin this deep (px) inside a car was put there (a teleport): the car lets them walk out. */
const DEEP = 10;

interface Shown {
  id: number;
  sprite: Phaser.GameObjects.Sprite;
  /** An invisible box on the ground that the twins bump into, like a parked car. */
  box: Phaser.GameObjects.Zone;
  bubble: Phaser.GameObjects.Text;
}

/**
 * Cars driving the streets. All the rules (where they go, stopping for people) are plain TypeScript
 * in services/traffic.ts; this draws them.
 *
 * Phaser ideas used here: the pictures come from one spritesheet, so changing the view or turning the
 * wheels is only a change of frame. The box the twins bump into is a Zone (an object with a place and
 * a size but no picture) with an "immovable" Arcade body: a collider pushes the twin away from it and
 * never the other way round. There are only ever MAX_CARS of each, made once and used again and again.
 */
export class Cars {
  readonly traffic: Traffic;
  private shown: Shown[] = [];

  constructor(private scene: Phaser.Scene, map: StreetMap, private twins: readonly Phaser.GameObjects.Sprite[], bubbleDepth: number, rand: () => number = Math.random) {
    this.traffic = new Traffic(map, rand, CAR_COLORS);
    for (let i = 0; i < MAX_CARS; i++) {
      const sprite = scene.add.sprite(0, 0, CARS.key, 0).setOrigin(0.5, GROUND_ROW / CARS.frameHeight).setVisible(false);
      const box = scene.add.zone(0, 0, 8, 8);
      scene.physics.add.existing(box);
      const body = box.body as Phaser.Physics.Arcade.Body;
      body.setImmovable(true).enable = false;
      for (const t of twins) scene.physics.add.collider(t, box);
      const bubble = scene.add.text(0, 0, 'Beep beep!', { fontFamily: 'sans-serif', fontSize: '26px', color: '#ffffff', fontStyle: 'bold' })
        .setOrigin(0.5).setStroke('#000', 7).setVisible(false).setDepth(bubbleDepth);
      this.shown.push({ id: -1, sprite, box, bubble });
    }
  }

  /**
   * One frame. `people` is where everyone stands (their feet); `quiet` holds the beeps back while the
   * twins talk or play; with `open` false (the family bike ride) the streets are empty.
   */
  update(dtMs: number, view: Rect, people: readonly Pt[], quiet: boolean, open: boolean): void {
    const beeping = open ? this.traffic.update(dtMs, view, people) : [];
    if (!open) this.traffic.clear();
    const cars = this.traffic.cars;
    // put away the pictures of cars that are gone, then give every new car a free one
    for (const s of this.shown) if (s.id >= 0 && !cars.some((c) => c.id === s.id)) this.putAway(s);
    for (const c of cars) {
      const s = this.shown.find((o) => o.id === c.id) ?? this.shown.find((o) => o.id < 0);
      if (!s) continue;
      if (s.id !== c.id) {
        s.id = c.id;
        this.scene.tweens.killTweensOf(s.sprite);
        s.sprite.setAlpha(1).setVisible(true);
      }
      this.show(s, c);
      if (beeping.includes(c) && !quiet) this.beep(s);
    }
  }

  private show(s: Shown, c: Car): void {
    const { x, y, dir } = c.pose;
    const side = dir === 'left' || dir === 'right';
    const view = side ? Math.floor(c.driven / PX_PER_WHEEL_FRAME) % 3 : dir === 'down' ? FRONT : BACK;
    s.sprite.setFrame(c.color * COLUMNS + view).setFlipX(dir === 'right').setPosition(x, y + GROUND_BELOW).setDepth(y + GROUND_BELOW);
    s.bubble.setPosition(x, y - 100);
    const f = footprint(c.pose, dir);
    const body = s.box.body as Phaser.Physics.Arcade.Body;
    if (body.width !== f.w || body.height !== f.h) body.setSize(f.w, f.h);
    body.reset(x, y);
    // solid like a parked car, unless a twin was dropped inside it
    const inner = { x: f.x + DEEP, y: f.y + DEEP, w: f.w - 2 * DEEP, h: f.h - 2 * DEEP };
    body.enable = !this.twins.some((t) => {
      // worked out from the picture: right after body.reset() (which moves the twin behind every
      // frame) the body's own x and y leave its offset out until the next physics step
      const b = t.body as Phaser.Physics.Arcade.Body;
      return hits(inner, { x: t.x - t.displayOriginX + b.offset.x, y: t.y - t.displayOriginY + b.offset.y, w: b.width, h: b.height });
    });
  }

  private beep(s: Shown): void {
    bus.emit('car-beep');
    s.bubble.setVisible(true);
    this.scene.time.delayedCall(1100, () => s.bubble.setVisible(false));
  }

  private putAway(s: Shown): void {
    s.id = -1;
    s.bubble.setVisible(false);
    (s.box.body as Phaser.Physics.Arcade.Body).enable = false;
    // (only seen when the family bike ride clears the streets: other cars leave out of sight)
    this.scene.tweens.add({ targets: s.sprite, alpha: 0, duration: 300, onComplete: () => s.sprite.setVisible(false) });
  }
}

/** The streets as the cars see them, from the map's layers. `isRoad` and `isSolid` answer for one tile. */
export function streetMap(width: number, height: number, isRoad: (x: number, y: number) => boolean, isSolid: (x: number, y: number) => boolean): StreetMap {
  return { width, height, tile: TILE, solid: isSolid, road: (x, y) => isRoad(x, y) && !isSolid(x, y) };
}
