import * as Phaser from 'phaser';
import { GOAT, HORSE, greetGrazer, spawnGrazer, stepGrazer, type Area, type GrazerKind, type GrazerState } from '../services/grazing';

/** Spritesheets of the field animals: 5 frames a row (walk x3, graze x2), row 0 faces left, row 1 right. */
export const ANIMALS = [
  { key: 'goat', size: 64, kind: GOAT },
  { key: 'horse', size: 128, kind: HORSE },
  { key: 'horse2', size: 128, kind: HORSE },
] as const;

/** Make the walk and graze animations for each animal sheet (called once from the boot scene). */
export function makeAnimalAnims(scene: Phaser.Scene): void {
  for (const { key } of ANIMALS) {
    for (const [facing, row] of [['left', 0], ['right', 5]] as const) {
      if (!scene.anims.exists(`${key}-walk-${facing}`)) {
        scene.anims.create({ key: `${key}-walk-${facing}`, frames: [0, 1, 0, 2].map((f) => ({ key, frame: row + f })), frameRate: 6, repeat: -1 });
      }
      if (!scene.anims.exists(`${key}-graze-${facing}`)) {
        scene.anims.create({ key: `${key}-graze-${facing}`, frames: [3, 4].map((f) => ({ key, frame: row + f })), frameRate: 2, repeat: -1 });
      }
    }
  }
}

interface Animal {
  sprite: Phaser.GameObjects.Sprite;
  key: string;
  kind: GrazerKind;
  state: GrazerState;
}

/**
 * The goats and horses in the pasture by the dead end. They are decoration: they wander inside
 * the pasture (the rules are in services/grazing.ts) and don't block the twins. The twins can talk
 * to them over the fence (the goat and horse knots in the dialogue).
 */
export class Herd {
  private animals: Animal[] = [];

  constructor(scene: Phaser.Scene, readonly area: Area, goats: number, horses: number, private rand: () => number = Math.random) {
    const keys: string[] = [...Array<string>(goats).fill('goat'), ...Array.from({ length: horses }, (_, i) => (i % 2 ? 'horse2' : 'horse'))];
    for (const key of keys) {
      const kind = key === 'goat' ? GOAT : HORSE;
      const state = spawnGrazer(area, kind, rand);
      const sprite = scene.add.sprite(state.x, state.y, key, 3).setOrigin(0.5, 1);
      this.animals.push({ sprite, key, kind, state });
      this.show(this.animals[this.animals.length - 1]!);
    }
  }

  update(dtMs: number): void {
    for (const a of this.animals) {
      a.state = stepGrazer(a.state, this.area, a.kind, Math.min(dtMs, 100), this.rand);
      this.show(a);
    }
  }

  /** The closest animal whose feet are within r pixels of (x, y): 'goat' or 'horse', or undefined. */
  nearest(x: number, y: number, r: number): { kind: 'goat' | 'horse'; index: number } | undefined {
    let best: { kind: 'goat' | 'horse'; index: number } | undefined;
    let bestD = r;
    this.animals.forEach((a, index) => {
      const d = Math.hypot(a.state.x - x, a.state.y - y);
      if (d <= bestD) {
        bestD = d;
        best = { kind: a.key === 'goat' ? 'goat' : 'horse', index };
      }
    });
    return best;
  }

  /** The closest horse whose feet are within r pixels of (x, y), with its sheet key and where its feet are, or undefined. */
  nearestHorse(x: number, y: number, r: number): { index: number; key: string; x: number; y: number } | undefined {
    let best: { index: number; key: string; x: number; y: number } | undefined;
    let bestD = r;
    this.animals.forEach((a, index) => {
      if (a.kind !== HORSE) return;
      const d = Math.hypot(a.state.x - x, a.state.y - y);
      if (d <= bestD) {
        bestD = d;
        best = { index, key: a.key, x: a.state.x, y: a.state.y };
      }
    });
    return best;
  }

  /** The animal stops, looks at the twin at x and stays put for a while (it is being talked to). */
  greet(index: number, x: number, pauseMs = 6000): void {
    const a = this.animals[index];
    if (!a) return;
    a.state = greetGrazer(a.state, x, pauseMs);
    this.show(a);
  }

  private show(a: Animal): void {
    a.sprite.setPosition(a.state.x, a.state.y).setDepth(a.state.y);
    a.sprite.anims.play(`${a.key}-${a.state.mode}-${a.state.facing}`, true);
  }
}
