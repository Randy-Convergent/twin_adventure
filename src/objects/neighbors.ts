import * as Phaser from 'phaser';
import { TILE } from '../config';
import { Character, DOG, PERSON, type Dir } from './character';
import { Trail } from './trail';
import {
  DOG_WALKER, JOGGER, MAIL_CARRIER, greetStroller, occupies, position, spawnStroller, stepStroller,
  type PathMap, type StrollerKind, type StrollerState,
} from '../services/strollers';
import type { Tile } from '../services/grid';

/**
 * The walking neighbors, nearest sidewalk first. `key` is both the sprite and the dialogue knot.
 * The dog walker has Biscuit along on a leash.
 */
export const WALKERS: readonly { key: string; kind: StrollerKind; rate: number; dog?: boolean }[] = [
  { key: 'dog_walker', kind: DOG_WALKER, rate: 6, dog: true },
  { key: 'mail_carrier', kind: MAIL_CARRIER, rate: 7 },
  { key: 'jogger', kind: JOGGER, rate: 12 },
];
/** The dog walker's dog: Lilly's drawn sheet recolored (tools/art/neighbor_dog.py), drawn a little smaller. */
export const NEIGHBOR_DOG = 'neighbor_dog';
const DOG_SCALE = 0.85;
/** Feet sit this far below the middle of their tile, like the friends standing on their markers. */
const FEET = 24;
/** How long (ms) a neighbor stands still after a chat before walking on. */
const LINGER_MS = 1500;

interface Walker {
  key: string;
  kind: StrollerKind;
  state: StrollerState;
  sprite: Phaser.GameObjects.Sprite;
  dog?: { ch: Character; trail: Trail; leash: Phaser.GameObjects.Graphics };
}

/**
 * Neighbors who walk the sidewalks: a jogger, the mail carrier and someone walking their dog.
 * The walking rules (stay on the sidewalk, wait for whoever is in the way, stop to chat) are plain
 * TypeScript in services/strollers.ts; this draws them. Like the goats and horses they have no
 * physics body: they step aside for the twins instead, so nobody can get stuck behind one.
 */
export class Neighbors {
  private walkers: Walker[] = [];
  /** The neighbor a twin is talking to: they stay put until the conversation ends (release). */
  private held?: number;

  constructor(scene: Phaser.Scene, private map: PathMap, starts: Tile[], private rand: () => number = Math.random) {
    starts.forEach((tile, i) => {
      const w = WALKERS[i];
      if (!w) return;
      const state = spawnStroller(tile, rand);
      const p = toWorld(position(state));
      const sprite = scene.add.sprite(p.x, p.y, w.key, PERSON.idle[state.facing]).setOrigin(0.5, 1);
      const walker: Walker = { key: w.key, kind: w.kind, state, sprite };
      if (w.dog) {
        const dog = scene.add.sprite(p.x, p.y, NEIGHBOR_DOG, DOG.idle.down).setOrigin(0.5, 1).setScale(DOG_SCALE);
        const trail = new Trail(40);
        trail.reset({ x: p.x, y: p.y });
        walker.dog = { ch: new Character(dog, NEIGHBOR_DOG, DOG), trail, leash: scene.add.graphics() };
      }
      this.walkers.push(walker);
      this.show(walker, false);
    });
  }

  /** Walk everyone on by dt ms. `taken(x, y)` says whether a twin or a friend stands on a tile. */
  update(dtMs: number, taken: (x: number, y: number) => boolean): void {
    const dt = Math.min(dtMs, 100);
    this.walkers.forEach((w, i) => {
      const others = this.walkers.filter((_, j) => j !== i).flatMap((o) => occupies(o.state));
      const blocked = (x: number, y: number) => taken(x, y) || others.some((t) => t.x === x && t.y === y);
      if (i === this.held) return; // in a conversation: standing still, facing the twin
      const before = position(w.state);
      w.state = stepStroller(w.state, this.map, w.kind, dt, this.rand, blocked);
      const after = position(w.state);
      this.show(w, after.x !== before.x || after.y !== before.y);
    });
  }

  /** The closest neighbor whose feet are within r pixels of (x, y), with their dialogue knot. */
  nearest(x: number, y: number, r: number): { knot: string; index: number; x: number; y: number } | undefined {
    let best: { knot: string; index: number; x: number; y: number } | undefined;
    let bestD = r;
    this.walkers.forEach((w, index) => {
      const d = Math.hypot(w.sprite.x - x, w.sprite.y - y);
      if (d <= bestD) {
        bestD = d;
        best = { knot: w.key, index, x: w.sprite.x, y: w.sprite.y };
      }
    });
    return best;
  }

  /**
   * A twin (feet at x, y in pixels) talks to neighbor `index`: they stop, face the twin and stay
   * put for the whole conversation, until release().
   */
  greet(index: number, x: number, y: number): void {
    const w = this.walkers[index];
    if (!w) return;
    w.state = greetStroller(w.state, x / TILE - 0.5, (y - FEET) / TILE - 0.5, LINGER_MS);
    this.held = index;
    this.show(w, false);
  }

  /** The conversation ended: the neighbor lingers a moment, then walks on. */
  release(): void {
    const w = this.held === undefined ? undefined : this.walkers[this.held];
    this.held = undefined;
    if (w) w.state = { ...w.state, wait: LINGER_MS };
  }

  /** Tiles the neighbors take up (so a map teleport or a friend never lands on one). */
  tiles(): Tile[] {
    return this.walkers.flatMap((w) => occupies(w.state));
  }

  private show(w: Walker, moving: boolean): void {
    const p = toWorld(position(w.state));
    w.sprite.setPosition(p.x, p.y).setDepth(p.y);
    if (moving) w.sprite.anims.play(`${w.key}-walk-${w.state.facing}`, true);
    else {
      w.sprite.anims.stop();
      w.sprite.setFrame(PERSON.idle[w.state.facing]);
    }
    if (w.dog) this.walkDog(w, p, moving);
  }

  /** Biscuit trots along the walker's trail a little behind, on a leash, and sits when they stop. */
  private walkDog(w: Walker, p: { x: number; y: number }, moving: boolean): void {
    const { ch, trail, leash } = w.dog!;
    trail.push(p, 3);
    const spot = trail.at(14);
    const s = ch.sprite;
    const dx = spot.x - s.x;
    const dy = spot.y - s.y;
    s.setPosition(spot.x, spot.y).setDepth(spot.y);
    if (moving && (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01)) ch.animate(dx, dy);
    else if (!moving) {
      s.anims.stop();
      s.setFrame(DOG.idle.down); // sits
    }
    // the leash: from the walker's hand to the dog's collar
    const hand = handOffset(w.state.facing);
    leash.clear().lineStyle(2, 0xd23c3c, 1);
    leash.lineBetween(p.x + hand, p.y - 40, s.x, s.y - 30 * DOG_SCALE);
    leash.setDepth(Math.max(p.y, s.y) + 1);
  }
}

function toWorld(t: { x: number; y: number }): { x: number; y: number } {
  return { x: (t.x + 0.5) * TILE, y: (t.y + 0.5) * TILE + FEET };
}

function handOffset(facing: Dir): number {
  return facing === 'left' ? -6 : facing === 'right' ? 6 : 18;
}
