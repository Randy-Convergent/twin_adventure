import { describe, expect, it } from 'vitest';
import { clubFor, distance, lieAt, targetFor, type Hole, type Point } from '../../src/services/golf';
import { HOLES } from '../../src/services/golf-holes';
import { frameFor, type Frame } from '../../src/services/golf-view';

const ASPECT = 406 / 344;
const frame = (h: Hole, ball: Point) => {
  const club = clubFor(lieAt(h, ball), distance(ball, h.pin));
  return frameFor(h, ball, targetFor(h, ball), club.id, club.max, ASPECT);
};
const sees = (f: Frame, p: Point) => p.x >= f.x && p.x <= f.x + f.w && p.y >= f.y && p.y <= f.y + f.h;

describe('the golf camera', () => {
  it('always shows the ball and the spot being aimed at, clear of the words along the bottom', () => {
    for (const h of HOLES) {
      for (const ball of [h.tee, ...(h.route ?? []), { x: h.pin.x + 5, y: h.pin.y + 6 }, { x: 3, y: h.height / 2 }]) {
        const f = frame(h, ball);
        expect(f.w / f.h).toBeCloseTo(ASPECT);
        expect(sees(f, ball)).toBe(true);
        expect(sees(f, targetFor(h, ball))).toBe(true);
        expect(ball.y).toBeLessThan(f.y + f.h * 0.88);
      }
    }
  });

  it('comes in close for a putt', () => {
    const h = HOLES[0]!;
    const tee = frame(h, h.tee);
    const putt = frame(h, { x: h.pin.x, y: h.pin.y + 8 });
    expect(putt.h).toBeLessThan(45);
    expect(tee.h).toBeGreaterThan(putt.h * 3);
  });
});
