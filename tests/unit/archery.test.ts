import { describe, expect, it } from 'vitest';
import {
  ARROWS_PER_TURN, ArcheryGame, MAX_SPEEDUP, PERFECT, RINGS, SWAY, archeryKey, arrowWords, atTarget, points, pointsAt, ringAt,
  roundMessage, shootingOrder, sightAt, speedFor,
} from '../../src/services/archery';

const middle = { x: 0, y: 0 };
const off = { x: 1.05, y: 0 };

describe('archery target', () => {
  it('scores 10, 8, 6, 4 and 2 from the bullseye out, and 0 off the target', () => {
    expect(pointsAt(middle)).toBe(10);
    expect(pointsAt({ x: 0.2, y: 0 })).toBe(10); // a line counts for the inner ring
    expect(pointsAt({ x: 0, y: -0.3 })).toBe(8);
    expect(pointsAt({ x: 0.35, y: 0.35 })).toBe(6); // 0.49 from the middle
    expect(pointsAt({ x: -0.7, y: 0 })).toBe(4);
    expect(pointsAt({ x: 0, y: 0.95 })).toBe(2);
    expect(pointsAt(off)).toBe(0);
    expect(ringAt(off)).toBe(-1);
    expect(RINGS.map((r) => r.points)).toEqual([10, 8, 6, 4, 2]);
    expect(PERFECT).toBe(50);
  });

  it('has friendly words for every arrow', () => {
    expect(arrowWords(10)).toBe('Bullseye!');
    expect(arrowWords(0)).toBe('Just missed!');
    for (const r of RINGS) expect(arrowWords(r.points)).toMatch(/!$/);
  });
});

describe('the sight', () => {
  it('drifts in a loop that reaches the middle and just past the edge, never further', () => {
    let near = Infinity;
    let far = 0;
    for (let ms = 0; ms < 20_000; ms += 10) {
      const p = sightAt(ms, 0.3);
      const d = Math.hypot(p.x, p.y);
      near = Math.min(near, d);
      far = Math.max(far, d);
      expect(Math.abs(p.x)).toBeLessThanOrEqual(SWAY + 1e-9);
      expect(Math.abs(p.y)).toBeLessThanOrEqual(SWAY + 1e-9);
    }
    expect(near).toBeLessThan(0.2); // a bullseye is possible
    expect(far).toBeGreaterThan(1); // and so is a miss
  });

  it('starts each arrow somewhere else in the loop', () => {
    expect(sightAt(0, 0)).not.toEqual(sightAt(0, 0.5));
  });

  it('speeds up a little with each bullseye in a row, to a limit', () => {
    expect(speedFor(0)).toBe(1);
    expect(speedFor(1)).toBeGreaterThan(1);
    expect(speedFor(100)).toBe(1 + MAX_SPEEDUP);
    expect(sightAt(500, 0, 2)).toEqual(sightAt(1000, 0, 1));
  });
});

describe('ArcheryGame', () => {
  it('gives one twin five arrows, then ends the round', () => {
    const g = new ArcheryGame([1]);
    expect(g.shooter).toBe(1);
    for (let k = 0; k < ARROWS_PER_TURN; k++) {
      expect(g.phase).toBe('aim');
      expect(g.shoot(middle)?.points).toBe(10);
      expect(g.shoot(middle)).toBeUndefined(); // one arrow at a time
      expect(g.turnEnding).toBe(k === ARROWS_PER_TURN - 1);
      g.landed();
    }
    expect(g.phase).toBe('over');
    expect(g.scores).toEqual([50]);
    expect(roundMessage(g, ['Amelia'])).toBe('Five bullseyes! Amazing, Amelia!');
  });

  it('takes turns with two players and names the winner', () => {
    const g = new ArcheryGame(shootingOrder(1, 2));
    expect(g.shooters).toEqual([1, 0]);
    for (let k = 0; k < ARROWS_PER_TURN; k++) {
      g.shoot({ x: 0.5, y: 0 }); // 6 each
      g.landed();
    }
    expect(g.turn).toBe(1);
    expect(g.shooter).toBe(0);
    expect(g.arrowsLeft).toBe(ARROWS_PER_TURN);
    for (let k = 0; k < ARROWS_PER_TURN; k++) {
      g.shoot(k === 0 ? off : middle);
      g.landed();
    }
    expect(g.phase).toBe('over');
    expect(g.scores).toEqual([30, 40]);
    expect(g.arrows[1]!.map((a) => a.points)).toEqual([0, 10, 10, 10, 10]);
    expect(g.leaders).toEqual([1]);
    expect(roundMessage(g, ['Madison', 'Amelia'])).toBe('Amelia wins this round! Great game!');
  });

  it('calls a tie a tie, and play again starts fresh', () => {
    const g = new ArcheryGame([0, 1]);
    for (let k = 0; k < ARROWS_PER_TURN * 2; k++) {
      g.shoot(off);
      g.landed();
    }
    expect(roundMessage(g, ['Amelia', 'Madison'])).toBe("It's a tie! Great shooting, both of you!");
    g.again();
    expect(g).toMatchObject({ phase: 'aim', turn: 0, arrowsLeft: ARROWS_PER_TURN, streak: 0, scores: [0, 0], arrows: [[], []] });
  });

  it('speeds the sight up after bullseyes in a row and resets on anything else or a new turn', () => {
    const g = new ArcheryGame([0, 1]);
    g.shoot(middle);
    g.landed();
    g.shoot(middle);
    g.landed();
    expect(g.streak).toBe(2);
    expect(g.speed).toBeGreaterThan(1);
    g.shoot({ x: 0.3, y: 0 });
    g.landed();
    expect(g.streak).toBe(0);
    g.shoot(middle);
    g.landed();
    g.shoot(middle);
    g.landed(); // turn over
    expect(g.turn).toBe(1);
    expect(g.streak).toBe(0);
  });

  it('says a friendly line for one twin', () => {
    const g = new ArcheryGame([0]);
    for (let k = 0; k < ARROWS_PER_TURN; k++) {
      g.shoot(k ? off : { x: 0, y: 0.5 });
      g.landed();
    }
    expect(roundMessage(g, ['Madison'])).toBe('Madison scored 6 points!');
    expect(points(1)).toBe('1 point');
    g.again();
    for (let k = 0; k < ARROWS_PER_TURN; k++) {
      g.shoot(off);
      g.landed();
    }
    expect(roundMessage(g, ['Madison'])).toBe('Nice try, Madison! Play again?');
  });
});

describe('controls and the target stand', () => {
  it('uses the same keys as the other games', () => {
    expect(archeryKey(' ')).toBe('shoot');
    expect(archeryKey('Enter')).toBe('shoot');
    expect(archeryKey('Escape')).toBe('quit');
    expect(archeryKey('x')).toBeUndefined();
  });

  it('starts only near the target stand', () => {
    expect(atTarget(100, 100, 100, 180)).toBe(true);
    expect(atTarget(100, 100, 400, 100)).toBe(false);
  });
});
