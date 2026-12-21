import * as Phaser from 'phaser';
import { type Dir, facingFor } from '../services/facing';

export type { Dir };

/** Frame layout of a spritesheet: where each direction's walk cycle starts. */
export interface SheetLayout {
  walk: Record<Dir, number[]>;
  idle: Record<Dir, number>;
  /** The sheet only has side-on walks: keep walking left or right even when moving up or down. */
  sideOnly?: boolean;
}

export const PERSON: SheetLayout = {
  walk: { down: [1, 0, 2, 0], left: [4, 3, 5, 3], right: [7, 6, 8, 6], up: [10, 9, 11, 9] },
  idle: { down: 0, left: 3, right: 6, up: 9 },
};
export const DOG: SheetLayout = {
  walk: { left: [1, 0, 2, 0], right: [4, 3, 5, 3], down: [7, 6, 8, 6], up: [10, 9, 11, 9] },
  idle: { left: 0, right: 3, down: 12, up: 9 },
};
export const CAT: SheetLayout = {
  walk: { left: [4, 3, 5, 3], right: [7, 6, 8, 6], down: [0, 1], up: [0, 1] },
  idle: { left: 3, right: 6, down: 0, up: 0 },
  sideOnly: true,
};

export function makeAnims(scene: Phaser.Scene, key: string, layout: SheetLayout, rate = 8): void {
  for (const dir of ['down', 'left', 'right', 'up'] as Dir[]) {
    const k = `${key}-walk-${dir}`;
    if (scene.anims.exists(k)) continue;
    scene.anims.create({
      key: k,
      frames: layout.walk[dir].map((frame) => ({ key, frame })),
      frameRate: rate,
      repeat: -1,
    });
  }
}

/** A sprite that knows how to face and animate from a velocity. */
export class Character {
  dir: Dir = 'down';

  constructor(
    readonly sprite: Phaser.GameObjects.Sprite,
    readonly key: string,
    readonly layout: SheetLayout,
  ) {
    sprite.setFrame(layout.idle.down);
  }

  /** Update the animation from a movement vector (pixels per frame or per second; only direction matters). */
  animate(dx: number, dy: number): void {
    const moving = Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01;
    if (moving) {
      this.dir = facingFor(dx, dy, this.dir, this.layout.sideOnly);
      this.sprite.anims.play(`${this.key}-walk-${this.dir}`, true);
    } else {
      this.sprite.anims.stop();
      this.sprite.setFrame(this.layout.idle[this.dir]);
    }
  }

  face(dir: Dir): void {
    this.dir = dir;
    this.animate(0, 0);
  }

  faceToward(x: number, y: number): void {
    const dx = x - this.sprite.x;
    const dy = y - this.sprite.y;
    this.face(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down');
  }
}
