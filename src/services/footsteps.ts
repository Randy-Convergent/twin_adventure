/**
 * Footsteps and the creek: what a twin walks on, when each foot lands, and how loud the water is.
 *
 * Plain TypeScript with no Phaser in it, so the rules can be tested. World's OutdoorSounds helper
 * (src/objects/outdoor-sounds.ts) feeds in where the twins are and sends the results to the audio
 * director on the event bus.
 */

/** What is underfoot: soft grass, hard ground (roads, sidewalks, courts, porches), or crunchy dirt and bark chips. */
export type Surface = 'grass' | 'hard' | 'dirt';

const HARD = new Set(['road', 'road_line', 'sidewalk', 'driveway', 'porch', 'path_slope', 'play_path', 'parking', 'parking_stripe']);
const DIRT = new Set(['trail', 'mud', 'sand', 'bark', 'creek_bank']);

/** The surface of a ground tile, by its name in the tile list. Anything not listed is grass. */
export function surfaceOf(tile: string): Surface {
  if (HARD.has(tile) || tile === 'court' || tile.startsWith('court_')) return 'hard';
  return DIRT.has(tile) ? 'dirt' : 'grass';
}

/** Pixels walked between footfalls. The walk animation puts a foot down every 1/4 second, and the twins walk 240 px a second. */
export const STRIDE = 60;
/** A move longer than this in one frame is a teleport or a swap, not a step. */
const JUMP_CUT = 80;

/** Counts one twin's steps from where their feet are each frame. */
export class StepCounter {
  private last?: { x: number; y: number };
  private walked = 0;

  /**
   * The feet are at (x, y); `walking` is false in the air, on a bike or when nobody steers this
   * twin. True on the frame a foot lands. It measures real movement, so walking into a wall is silent.
   */
  update(x: number, y: number, walking: boolean): boolean {
    const d = this.last ? Math.hypot(x - this.last.x, y - this.last.y) : 0;
    this.last = { x, y };
    if (!walking || d > JUMP_CUT) {
      this.walked = 0;
      return false;
    }
    if (d < 0.01) {
      this.walked = STRIDE / 2; // standing: the first step of the next walk comes quickly
      return false;
    }
    this.walked += d;
    if (this.walked < STRIDE) return false;
    this.walked %= STRIDE;
    return true;
  }
}

/** The creek can be heard from this many tiles away. */
export const CREEK_REACH = 7;

/** How loud the creek is at tile position (x, y), from 0 (too far) to 1 (right beside the water). */
export function creekLevel(x: number, y: number, isWater: (tx: number, ty: number) => boolean): number {
  let nearest = Infinity;
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  for (let ty = cy - CREEK_REACH; ty <= cy + CREEK_REACH; ty++) {
    for (let tx = cx - CREEK_REACH; tx <= cx + CREEK_REACH; tx++) {
      if (isWater(tx, ty)) nearest = Math.min(nearest, Math.hypot(tx + 0.5 - x, ty + 0.5 - y));
    }
  }
  // the bank keeps the twins about one tile from the water's middle: full volume there
  return Math.min(1, Math.max(0, (CREEK_REACH - nearest) / (CREEK_REACH - 1)));
}
