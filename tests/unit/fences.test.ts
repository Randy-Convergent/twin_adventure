import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FOOT_BOTTOM, FOOT_TOP, SIDE_LEFT, SIDE_RIGHT, fenceDepth, fenceShape, isFaceOn, isFence, isThin, LIBRARY_POST, mergeBoxes, overlaps, type Box } from '../../src/services/fences';

const TILE_NAMES: string[] = JSON.parse(readFileSync('tools/art/tile_names.json', 'utf8'));
// the twins' feet: the physics body is 32 x 20 at the bottom of a 96 px tall sprite
const FEET_W = 32;
const FEET_H = 20;
const feetAt = (cx: number, bottom: number): Box => ({ x: cx - FEET_W / 2, y: bottom - FEET_H, w: FEET_W, h: FEET_H });
const hits = (name: string, feet: Box): boolean => (fenceShape(name) ?? []).some((b) => overlaps(b, feet));

describe('fence shapes', () => {
  it('knows every fence and gate tile in the tile list, and nothing else', () => {
    for (const name of TILE_NAMES) {
      const fence = /(^|_)(fence|gate)(_|$)/.test(name) && name !== 'farm_gate';
      expect(isFence(name), name).toBe(fence);
      expect(isThin(name), name).toBe(fence || name === LIBRARY_POST);
      expect(fenceShape(name) !== undefined, name).toBe(isThin(name));
    }
  });

  it("blocks the little library only at the foot of its post, so a twin can stand right behind it", () => {
    expect(hits(LIBRARY_POST, feetAt(32, FOOT_TOP))).toBe(false); // close behind
    expect(FOOT_TOP).toBeLessThan(fenceDepth(0)); // and there the box is drawn over them
    expect(hits(LIBRARY_POST, feetAt(32, FOOT_TOP + 1))).toBe(true); // but not through the post
    expect(hits(LIBRARY_POST, feetAt(0, 60))).toBe(false); // nor blocked beside it
    expect(hits(LIBRARY_POST, feetAt(64, 60))).toBe(false);
    expect(hits(LIBRARY_POST, feetAt(32, 64 + FEET_H - 1))).toBe(true); // the post reaches the tile's bottom edge
  });

  it('blocks a face-on fence only along the foot of its boards', () => {
    expect(fenceShape('fence')).toEqual([{ x: 0, y: FOOT_TOP, w: 64, h: FOOT_BOTTOM - FOOT_TOP }]);
    // behind the fence: feet can reach the foot strip, so the boards hide the legs
    expect(hits('fence', feetAt(32, FOOT_TOP))).toBe(false);
    expect(hits('fence', feetAt(32, FOOT_TOP + 1))).toBe(true);
    // in front: feet come right up to the boards
    expect(hits('fence', feetAt(32, FOOT_BOTTOM + FEET_H))).toBe(false);
    // the old whole-tile block stopped a twin walking behind with feet anywhere in the tile
    expect(hits('fence', feetAt(32, 30))).toBe(false);
  });

  it('blocks an edge-on fence only along its narrow strip', () => {
    expect(fenceShape('fence_v')).toEqual([{ x: SIDE_LEFT, y: 0, w: SIDE_RIGHT - SIDE_LEFT, h: 64 }]);
    expect(hits('fence_v', feetAt(SIDE_LEFT - FEET_W / 2, 40))).toBe(false); // walking down its left side
    expect(hits('fence_v', feetAt(SIDE_RIGHT + FEET_W / 2, 40))).toBe(false); // and its right side
    expect(hits('fence_v', feetAt(32, 40))).toBe(true);
  });

  it('gives gates the same shape as the fence they stand in', () => {
    expect(fenceShape('gate')).toEqual(fenceShape('fence'));
    expect(fenceShape('gate_v')).toEqual(fenceShape('fence_v'));
  });

  it('blocks a corner on the sides that have fence, and the edge-on run above and below', () => {
    // fence to the right and below (a top-left corner)
    expect(fenceShape('fence_j10')).toEqual([
      { x: SIDE_LEFT, y: FOOT_TOP, w: 64 - SIDE_LEFT, h: FOOT_BOTTOM - FOOT_TOP },
      { x: SIDE_LEFT, y: FOOT_BOTTOM, w: SIDE_RIGHT - SIDE_LEFT, h: 64 - FOOT_BOTTOM },
    ]);
    expect(hits('fence_j10', feetAt(8, FOOT_BOTTOM))).toBe(false); // open grass left of the corner post
    // fence to the left and above (a bottom-right corner)
    expect(fenceShape('fence_j5')).toEqual([
      { x: 0, y: FOOT_TOP, w: SIDE_RIGHT, h: FOOT_BOTTOM - FOOT_TOP },
      { x: SIDE_LEFT, y: 0, w: SIDE_RIGHT - SIDE_LEFT, h: FOOT_TOP },
    ]);
    expect(isFaceOn('fence_j5')).toBe(true);
    expect(isFaceOn('fence_v')).toBe(false);
  });

  it('scales with the tile size', () => {
    expect(fenceShape('fence', 32)).toEqual([{ x: 0, y: FOOT_TOP / 2, w: 32, h: (FOOT_BOTTOM - FOOT_TOP) / 2 }]);
  });

  it('draws a twin behind a fence under it and a twin in front over it', () => {
    const top = 640;
    const d = fenceDepth(top);
    // characters' depth is the y of their feet; feet blocked from behind stop at the strip's top
    expect(top + FOOT_TOP).toBeLessThan(d);
    // and from the front, the body's top stops at the strip's bottom, so the feet are below it
    expect(top + FOOT_BOTTOM + FEET_H).toBeGreaterThan(d);
  });
});

describe('merging fence boxes', () => {
  it('joins a straight run into one wall and a corner into two', () => {
    const tile = (name: string, tx: number, ty: number): Box[] =>
      fenceShape(name)!.map((b) => ({ ...b, x: b.x + tx * 64, y: b.y + ty * 64 }));
    const run = [...tile('fence', 0, 0), ...tile('fence', 1, 0), ...tile('fence', 2, 0)];
    expect(mergeBoxes(run)).toEqual([{ x: 0, y: FOOT_TOP, w: 192, h: FOOT_BOTTOM - FOOT_TOP }]);
    // a top-left corner with fence running right and down
    const corner = [...tile('fence_j10', 0, 0), ...tile('fence', 1, 0), ...tile('fence_v', 0, 1), ...tile('fence_v', 0, 2)];
    expect(mergeBoxes(corner)).toHaveLength(2);
    expect(mergeBoxes(corner)).toEqual(expect.arrayContaining([
      { x: SIDE_LEFT, y: FOOT_TOP, w: 128 - SIDE_LEFT, h: FOOT_BOTTOM - FOOT_TOP },
      { x: SIDE_LEFT, y: FOOT_BOTTOM, w: SIDE_RIGHT - SIDE_LEFT, h: 192 - FOOT_BOTTOM },
    ]));
  });

  it('keeps every fence tile of the real map covered after merging', () => {
    const map = JSON.parse(readFileSync('public/assets/maps/neighborhood.tmj', 'utf8'));
    const first: number = map.tilesets[0].firstgid;
    const solid: number[] = map.layers.find((l: { name: string }) => l.name === 'solid').data;
    const boxes: Box[] = [];
    solid.forEach((gid, i) => {
      const shape = gid ? fenceShape(TILE_NAMES[gid - first]!) : undefined;
      for (const b of shape ?? []) boxes.push({ ...b, x: b.x + (i % map.width) * 64, y: b.y + Math.floor(i / map.width) * 64 });
    });
    expect(boxes.length).toBeGreaterThan(100);
    const merged = mergeBoxes(boxes);
    expect(merged.length).toBeLessThan(boxes.length / 2);
    const area = (list: Box[]) => list.reduce((s, b) => s + b.w * b.h, 0);
    expect(area(merged)).toBe(area(boxes));
    for (const b of boxes) expect(merged.some((m) => b.x >= m.x && b.y >= m.y && b.x + b.w <= m.x + m.w && b.y + b.h <= m.y + m.h)).toBe(true);
  });
});
