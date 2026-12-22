import type * as Phaser from 'phaser';
import tileNames from '../../tools/art/tile_names.json';
import { TILE } from '../config';
import { bus } from '../services/event-bus';
import { StepCounter, creekLevel, surfaceOf } from '../services/footsteps';

/** How often to measure the distance to the creek (ms). */
const CREEK_EVERY = 200;

/** One twin's feet this frame: where they touch the ground, and whether they are walking on it. */
export interface Feet {
  x: number;
  y: number;
  walking: boolean;
}

/**
 * Listens to the ground for World: it looks up the tile under each twin and says "footstep" on the
 * event bus when a foot lands, and "creek-near" when the twins get closer to the water or further
 * away. It plays nothing itself; the audio director does (src/audio/audio-director.ts).
 */
export class OutdoorSounds {
  private steps = [new StepCounter(), new StepCounter()];
  private wait = 0;
  private level = 0;

  constructor(
    private readonly ground: Phaser.Tilemaps.TilemapLayer | Phaser.Tilemaps.TilemapGPULayer,
    private readonly firstGid: number,
  ) {}

  update(dtMs: number, feet: Feet[]): void {
    feet.forEach((f, i) => {
      if (this.steps[i]?.update(f.x, f.y, f.walking)) bus.emit('footstep', surfaceOf(this.tileAt(Math.floor(f.x / TILE), Math.floor((f.y - 4) / TILE))));
    });
    this.wait -= dtMs;
    if (this.wait > 0) return;
    this.wait = CREEK_EVERY;
    const water = (x: number, y: number): boolean => this.tileAt(x, y) === 'water';
    const level = Math.max(...feet.map((f) => creekLevel(f.x / TILE, f.y / TILE, water)));
    if (Math.abs(level - this.level) < 0.02 && !(level === 0 && this.level > 0)) return;
    this.level = level;
    bus.emit('creek-near', level);
  }

  private tileAt(x: number, y: number): string {
    const t = this.ground.getTileAt(x, y);
    return t ? tileNames[t.index - this.firstGid] ?? '' : '';
  }
}
