import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { HOLD_MS, Jump, LOW_TILES, MAX_CARRY_MS } from '../../src/services/jump';

describe('Jump', () => {
  it('rises to its peak halfway through and lands at the end', () => {
    const j = new Jump(400, 30);
    expect(j.update(16)).toBe(0); // on the ground until started
    expect(j.start()).toBe(true);
    expect(j.update(100)).toBeCloseTo(22.5);
    expect(j.update(100)).toBeCloseTo(30);
    expect(j.update(100)).toBeCloseTo(22.5);
    expect(j.airborne).toBe(true);
    expect(j.update(100)).toBe(0);
    expect(j.airborne).toBe(false);
  });

  it('cannot jump again in mid-air', () => {
    const j = new Jump(400, 30);
    j.start();
    j.update(50);
    expect(j.start()).toBe(false);
    j.update(400);
    expect(j.start()).toBe(true);
  });

  it('lands at once when asked', () => {
    const j = new Jump();
    j.start();
    j.update(100);
    j.land();
    expect(j.airborne).toBe(false);
    expect(j.update(16)).toBe(0);
  });

  it('glides on just off the ground instead of landing on a fence', () => {
    const j = new Jump(400, 30);
    j.start();
    j.update(390);
    const h = j.update(20, true); // would land now, but it's over a fence
    expect(j.airborne).toBe(true);
    expect(j.carrying).toBe(true);
    expect(h).toBeGreaterThan(0);
    expect(h).toBeCloseTo(4 * 30 * ((400 - HOLD_MS) / 400) * (HOLD_MS / 400));
    expect(j.update(16, false)).toBeGreaterThan(0); // finishes the last bit of the arc once clear
    j.update(100, false);
    expect(j.airborne).toBe(false);
    expect(j.carrying).toBe(false);
  });

  it('gives up gliding after MAX_CARRY_MS at any frame rate, so nobody floats forever', () => {
    for (const frame of [8, 16, 33]) {
      const j = new Jump(400, 30);
      j.start();
      let t = 0;
      let glide = 0;
      while (j.airborne && t < 10_000) {
        j.update(frame, true);
        t += frame;
        if (j.carrying) glide += frame;
      }
      expect(j.airborne, `${frame} ms frames`).toBe(false);
      expect(glide, `${frame} ms frames`).toBeLessThanOrEqual(MAX_CARRY_MS + frame);
      expect(t, `${frame} ms frames`).toBeLessThanOrEqual(400 + MAX_CARRY_MS + HOLD_MS + 2 * frame);
    }
  });

  it('starts every jump with a fresh glide allowance', () => {
    const j = new Jump(400, 30);
    j.start();
    j.update(400, true);
    j.land();
    j.start();
    expect(j.carrying).toBe(false);
  });

  it('only clears low things, and every one of them is a real, solid tile', () => {
    const names = JSON.parse(readFileSync('tools/art/tile_names.json', 'utf8')) as string[];
    for (const n of LOW_TILES) expect(names, n).toContain(n);
    for (const corner of ['fence_j10', 'fence_j15', 'tall_fence_j6']) expect(LOW_TILES.has(corner), corner).toBe(true);
    for (const wire of ['wire_fence', 'wire_fence_v', 'wire_fence_j10']) expect(LOW_TILES.has(wire), wire).toBe(true); // the electric fence
    for (const tall of ['roof', 'water', 'tree_trunk', 'headstone']) expect(LOW_TILES.has(tall), tall).toBe(false);
  });
});
