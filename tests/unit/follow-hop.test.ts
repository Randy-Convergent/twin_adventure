import { describe, expect, it } from 'vitest';
import { Trail, type Pt } from '../../src/objects/trail';
import { FollowHop } from '../../src/services/follow-hop';

const GAP = 14;
/** Feet anywhere from 200 to 230 px along are on the fence. */
const over = (p: Pt): boolean => p.x > 200 && p.x < 230;

/** The leader walks along x through the given stops (standing `wait` ms at each); returns the follower's every frame. */
function walk(stops: number[], fps: number, gap = GAP, wait = 1500) {
  const trail = new Trail(200);
  let lead = 0;
  trail.reset({ x: 0, y: 0 }, { x: -100, y: 0 });
  const hop = new FollowHop();
  let at: Pt = trail.at(gap);
  const frames: { x: number; h: number; lead: number }[] = [];
  const dt = 1000 / fps;
  const frame = () => {
    trail.push({ x: lead, y: 0 }, 4);
    const s = hop.step(trail, gap, at, over, dt);
    at = { x: s.x, y: s.y };
    frames.push({ x: s.x, h: s.h, lead });
  };
  for (const stop of stops) {
    while (lead !== stop) {
      lead = stop > lead ? Math.min(stop, lead + 240 / fps) : Math.max(stop, lead - 240 / fps);
      frame();
    }
    for (let t = 0; t < wait; t += dt) frame();
  }
  return { frames, hop };
}
const takeoffs = (frames: { h: number }[]) => frames.filter((f, i) => f.h > 0 && !frames[i - 1]?.h).length;

describe('FollowHop', () => {
  for (const fps of [120, 60, 30, 12]) {
    it(`is in the air all the way over the fence, there and back, at ${fps} frames a second`, () => {
      const { frames, hop } = walk([400, 0], fps);
      const above = frames.filter((f) => over({ x: f.x, y: 0 }));
      expect(above.length).toBeGreaterThan(0);
      for (const f of above) expect(f.h, `at ${f.x}`).toBeGreaterThan(5);
      expect(takeoffs(frames)).toBe(2);
      expect(hop.airborne).toBe(false);
    });
  }

  it('works for the pet too, twice as far back', () => {
    const { frames } = walk([500], 60, GAP * 2);
    expect(frames.filter((f) => over({ x: f.x, y: 0 })).every((f) => f.h > 5)).toBe(true);
    expect(takeoffs(frames)).toBe(1);
  });

  it('never ends up standing on the fence, wherever the leader stops', () => {
    for (let stop = 232; stop <= 320; stop += 4) {
      const { frames, hop } = walk([stop], 60);
      const last = frames.at(-1)!;
      expect(over({ x: last.x, y: 0 }), `leader stopped at ${stop}, follower at ${last.x}`).toBe(false);
      expect(last.h).toBe(0);
      expect(hop.airborne).toBe(false);
      expect(last.lead - last.x, 'room between them').toBeGreaterThanOrEqual(19);
      // and once the leader walks on, she is over it, off the ground the whole way
      const on = walk([stop, 500], 60).frames;
      expect(on.at(-1)!.x).toBeGreaterThan(430);
      for (const f of on.filter((f) => over({ x: f.x, y: 0 }))) expect(f.h, `stop ${stop}, at ${f.x}`).toBeGreaterThan(0);
    }
  });

  it('stays on the ground where there is nothing to hop, and does not hop on the spot', () => {
    expect(takeoffs(walk([120, 0, 150], 60).frames)).toBe(0);
    const { frames } = walk([225 + 40], 60, GAP, 5000);
    expect(takeoffs(frames)).toBeLessThanOrEqual(1);
  });
});
