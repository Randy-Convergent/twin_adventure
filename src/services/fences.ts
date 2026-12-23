/**
 * Fence shapes. A fence picture fills its whole 64 x 64 tile (the boards stand up from the ground
 * in the 3/4 view), but only the strip where the boards meet the grass should stop the twins. So a
 * twin can walk right up to a fence from the front, and walk along behind it with the boards
 * hiding their legs, the way the picture suggests. Plain TypeScript (no Phaser), tested in
 * tests/unit/fences.test.ts.
 *
 *  - Face-on fences ("fence", "tall_fence", "wire_fence", and the "gate" across the screen) block a
 *    thin strip at the foot of the boards.
 *  - Edge-on fences running up and down the screen ("fence_v", ..., "gate_v") block a narrow strip
 *    down the middle of the tile, around the boards' top edge and posts.
 *  - Corners and T pieces ("fence_j<mask>") block the foot strip on the sides that have fence and
 *    the edge-on strip above and/or below (mask: 1 left, 2 right, 4 above, 8 below).
 *  - The little library is a box on a post, so it works the same way: only the foot of its post
 *    blocks, and a twin right behind it is hidden by the box.
 */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The blocking strip at the foot of a face-on fence, in pixels down a 64 px tile. */
export const FOOT_TOP = 48;
export const FOOT_BOTTOM = 58;
/** The blocking strip of an edge-on fence, in pixels across a 64 px tile (posts are 24 to 39). */
export const SIDE_LEFT = 24;
export const SIDE_RIGHT = 40;

const BASES = ['fence', 'tall_fence', 'wire_fence'];
const FACE = new Set([...BASES, 'gate']);
const SIDE = new Set([...BASES.map((b) => `${b}_v`), 'gate_v']);
/** The little library's bottom tile (its post), and the tile above it (the box of books). */
export const LIBRARY_POST = 'library_1_0';
export const LIBRARY_BOX = 'library_0_0';
const JOINT = /^(fence|tall_fence|wire_fence)_j(\d+)$/;

/** True for a fence drawn face-on (boards standing up toward the viewer), corners included. */
export function isFaceOn(name: string): boolean {
  return FACE.has(name) || JOINT.test(name);
}

/** True for any fence or gate tile (face-on, edge-on or a corner). */
export function isFence(name: string): boolean {
  return FACE.has(name) || SIDE.has(name) || JOINT.test(name);
}

/** True for a tile that stands up from the ground and blocks only at its foot: a fence, a gate or the little library's post. */
export function isThin(name: string): boolean {
  return isFence(name) || name === LIBRARY_POST;
}

/** The parts of a thin tile (see isThin) that block walking, in pixels inside the tile; undefined for any other tile. */
export function fenceShape(name: string, tile = 64): Box[] | undefined {
  const k = tile / 64;
  const foot = (x0: number, x1: number): Box => ({ x: x0 * k, y: FOOT_TOP * k, w: (x1 - x0) * k, h: (FOOT_BOTTOM - FOOT_TOP) * k });
  const side = (y0: number, y1: number): Box => ({ x: SIDE_LEFT * k, y: y0 * k, w: (SIDE_RIGHT - SIDE_LEFT) * k, h: (y1 - y0) * k });
  // down to the tile's bottom edge, so no gap is left between the post and the barricade in front of it
  if (name === LIBRARY_POST) return [{ x: 16 * k, y: FOOT_TOP * k, w: 32 * k, h: (64 - FOOT_TOP) * k }];
  if (FACE.has(name)) return [foot(0, 64)];
  if (SIDE.has(name)) return [side(0, 64)];
  const m = JOINT.exec(name);
  if (!m) return undefined;
  const mask = Number(m[2]);
  const boxes = [foot(mask & 1 ? 0 : SIDE_LEFT, mask & 2 ? 64 : SIDE_RIGHT)];
  if (mask & 4) boxes.push(side(0, FOOT_TOP));
  if (mask & 8) boxes.push(side(FOOT_BOTTOM, 64));
  return boxes;
}

/**
 * Draw depth for a face-on fence tile whose top-left corner is at pixel y `top`: the line where its
 * boards meet the ground. Characters use the y of their feet as depth, so anyone whose feet are
 * behind the fence's foot draws under it, and anyone in front draws over it.
 */
export function fenceDepth(top: number, tile = 64): number {
  return top + (FOOT_BOTTOM * tile) / 64;
}

/** Joins boxes that touch edge to edge into longer ones, so a run of fence is one smooth wall. */
export function mergeBoxes(boxes: readonly Box[]): Box[] {
  const join = (list: Box[], across: boolean): Box[] => {
    const sorted = [...list].sort((a, b) => (across ? a.y - b.y || a.h - b.h || a.x - b.x : a.x - b.x || a.w - b.w || a.y - b.y));
    const out: Box[] = [];
    for (const b of sorted) {
      const last = out[out.length - 1];
      if (last && across && last.y === b.y && last.h === b.h && last.x + last.w === b.x) last.w += b.w;
      else if (last && !across && last.x === b.x && last.w === b.w && last.y + last.h === b.y) last.h += b.h;
      else out.push({ ...b });
    }
    return out;
  };
  return join(join([...boxes], true), false);
}

/** Do two boxes overlap (touching edges don't count)? */
export function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
