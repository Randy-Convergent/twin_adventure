import { describe, expect, it } from 'vitest';
import { DIFFICULTIES } from '../../src/services/difficulty';
import {
  AIM_MAX, BALLS_PER_SET, BALLS_PER_TWIN, LEVELS, MAX_CARRY, RINGS, SETS, STRAIGHT, TARGETS, TopgolfGame, aimAt, ballWords, crossed, flightAt, infoFor,
  land, makeCamera, makePlan, perfectRound, powerAt, powerFor, ringOf, roundMessage, scoreAt, steer, targetSpot, windWords,
} from '../../src/services/topgolf';

const NAMES = ['Amelia', 'Madison'];
/** The same "random" numbers every time. */
const dice = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const MISS = 0.02;

/** Hit one ball straight at target i (with no wind). */
function hitTarget(g: TopgolfGame, i: number): void {
  g.lockAim(aimAt(targetSpot(i)));
  g.swing(powerFor(i));
  g.landed();
}

function miss(g: TopgolfGame): void {
  g.lockAim(STRAIGHT);
  g.swing(MISS);
  g.landed();
}

describe('the targets', () => {
  it('are worth more the farther away they are', () => {
    TARGETS.slice(1).forEach((t, i) => {
      expect(powerFor(i + 1)).toBeGreaterThan(powerFor(i));
      expect(t.points).toBeGreaterThan(TARGETS[i]!.points);
    });
  });

  it('never touch each other, even at their biggest, and can all be reached', () => {
    TARGETS.forEach((a, i) => {
      expect(powerFor(i), a.name).toBeLessThan(1);
      expect(Math.abs(aimAt(targetSpot(i)) - STRAIGHT), a.name).toBeLessThan(AIM_MAX);
      TARGETS.slice(i + 1).forEach((b, k) => {
        const [p, q] = [targetSpot(i), targetSpot(i + 1 + k)];
        expect(Math.hypot(p.x - q.x, p.y - q.y), `${a.name} and ${b.name}`).toBeGreaterThan((a.r + b.r) * LEVELS.easy.size);
      });
    });
  });

  it('score one, two or three times their points, more toward the middle', () => {
    TARGETS.forEach((t, i) => {
      const at = targetSpot(i);
      const edge = (share: number) => ({ x: at.x + t.r * share, y: at.y });
      expect(scoreAt(at).points).toBe(t.points * 3);
      expect(scoreAt(edge(RINGS[1]!.reach - 0.01)).points).toBe(t.points * 2);
      expect(scoreAt(edge(0.99)).points).toBe(t.points);
      expect(scoreAt(edge(1.01))).toEqual({ points: 0 });
    });
    expect(ringOf(0)).toBe(0);
    expect(ringOf(2)).toBe(-1);
  });

  it('count double when they are gold', () => {
    expect(scoreAt(targetSpot(4), 'medium', 4)).toEqual({ target: 4, ring: 0, points: 30, gold: true });
    expect(scoreAt(targetSpot(4), 'medium', 1)).toMatchObject({ points: 15, gold: false });
  });
});

describe('aiming and swinging', () => {
  it('a ball flies as far as its power, along the aim', () => {
    expect(land(STRAIGHT, 1).y).toBeCloseTo(-MAX_CARRY);
    expect(land(STRAIGHT, 0.5).x).toBeCloseTo(0);
    expect(land(STRAIGHT, 9).y).toBeCloseTo(-MAX_CARRY); // never past full power
    TARGETS.forEach((_, i) => expect(scoreAt(land(aimAt(targetSpot(i)), powerFor(i))).ring, TARGETS[i]!.name).toBe(0));
  });

  it('wind pushes a ball sideways, and a long ball more', () => {
    expect(land(STRAIGHT, 1, 8).x).toBeCloseTo((8 * MAX_CARRY) / 100);
    expect(land(STRAIGHT, 0.5, 8).x).toBeCloseTo((4 * MAX_CARRY) / 100);
    expect(land(STRAIGHT, 1, -8).x).toBeLessThan(0);
  });

  it('the aim stays on the field', () => {
    expect(steer(STRAIGHT, 9)).toBeCloseTo(STRAIGHT + AIM_MAX);
    expect(steer(STRAIGHT, -9)).toBeCloseTo(STRAIGHT - AIM_MAX);
    expect(steer(STRAIGHT, 0.1)).toBeCloseTo(STRAIGHT + 0.1);
    expect(aimAt({ x: 500, y: -1 })).toBeCloseTo(STRAIGHT + AIM_MAX); // a tap at the very edge
    expect(aimAt({ x: 0, y: 5 })).toBeCloseTo(STRAIGHT); // or behind the mat
  });

  it('knows which targets the line goes over', () => {
    TARGETS.forEach((_, i) => expect(crossed(aimAt(targetSpot(i)))).toContain(i));
    expect(crossed(STRAIGHT + AIM_MAX)).toEqual([]);
  });

  it('the meter fills and empties', () => {
    expect(powerAt(0)).toBe(0);
    expect(powerAt(LEVELS.medium.period / 2)).toBeCloseTo(1);
    expect(powerAt(LEVELS.hard.period / 2, 'hard')).toBeCloseTo(1);
  });
});

describe('the levels', () => {
  it('get smaller targets and a quicker meter, and only hard has wind', () => {
    const [easy, medium, hard] = DIFFICULTIES.map((d) => LEVELS[d]);
    expect(easy!.size).toBeGreaterThan(medium!.size);
    expect(medium!.size).toBeGreaterThan(hard!.size);
    expect(easy!.period).toBeGreaterThan(medium!.period);
    expect(medium!.period).toBeGreaterThan(hard!.period);
    expect(makePlan('easy', dice()).wind.every((w) => w === 0)).toBe(true);
    expect(makePlan('medium', dice()).wind.every((w) => w === 0)).toBe(true);
    expect(makePlan('hard', dice()).wind.every((w) => w !== 0)).toBe(true);
  });

  it('every target can still be hit in the middle in the strongest wind', () => {
    for (let seed = 1; seed < 40; seed++) {
      for (const wind of makePlan('hard', dice(seed)).wind) {
        TARGETS.forEach((t, i) => {
          let best = Infinity;
          for (let a = -AIM_MAX; a <= AIM_MAX; a += 0.005) {
            for (let p = 0; p <= 1; p += 0.01) {
              const at = land(STRAIGHT + a, p, wind);
              best = Math.min(best, Math.hypot(at.x - targetSpot(i).x, at.y - targetSpot(i).y));
            }
          }
          expect(best, `${t.name}, wind ${wind}`).toBeLessThan(t.r * LEVELS.hard.size * RINGS[0]!.reach);
        });
        if (seed > 3) break; // a few whole rounds, then one ball each: enough, and quick
      }
    }
  });
});

describe('a round', () => {
  it('every ball flies to the place it scored, whatever the wind is for the next one', () => {
    const g = new TopgolfGame([0, 1], 'hard', dice(7));
    let changes = 0;
    while (g.phase !== 'over') {
      const { wind } = g;
      g.lockAim(STRAIGHT + 0.2);
      const b = g.swing(0.8)!;
      if (g.wind !== wind) changes++;
      expect(b.wind).toBe(wind);
      expect(flightAt(b, 1)).toEqual(b.landed);
      expect(flightAt(b, 0).x).toBeCloseTo(0);
      g.landed();
    }
    expect(changes).toBeGreaterThan(0); // the wind really did change between balls
  });

  it('lights up a gold target for each ball of the last set, never the same twice running', () => {
    for (let seed = 1; seed < 50; seed++) {
      const { gold } = makePlan('medium', dice(seed));
      expect(gold).toHaveLength(BALLS_PER_TWIN);
      expect(gold.slice(0, BALLS_PER_SET).every((g) => g === undefined)).toBe(true);
      const last = gold.slice(-BALLS_PER_SET);
      expect(last.every((g) => g !== undefined && TARGETS[g])).toBe(true);
      last.slice(1).forEach((g, i) => expect(g).not.toBe(last[i]));
    }
  });

  it('the twins take turns, five balls at a time, with the same gold targets', () => {
    const g = new TopgolfGame([1, 0], 'medium', dice());
    const seen: [number, number, number | undefined][] = [];
    while (g.phase !== 'over') {
      seen.push([g.player, g.ball, g.gold]);
      miss(g);
    }
    expect(seen).toHaveLength(2 * BALLS_PER_TWIN);
    expect(seen.filter((_, i) => i % BALLS_PER_SET === 0).map(([p]) => p)).toEqual(Array.from({ length: SETS }, () => [1, 0]).flat());
    const golds = (p: number) => seen.filter(([who]) => who === p).map(([, ball, gold]) => [ball, gold]);
    expect(golds(0)).toEqual(golds(1));
  });

  it('adds up the points, and the most points wins', () => {
    const g = new TopgolfGame([0, 1], 'medium', dice());
    for (let i = 0; i < BALLS_PER_SET; i++) hitTarget(g, 4);
    expect(g.scores).toEqual([75, 0]);
    expect(g.player).toBe(1);
    while (g.phase !== 'over') miss(g);
    expect(roundMessage(g, NAMES)).toBe('Amelia wins with 75 points!');
    g.again('easy');
    expect(g).toMatchObject({ phase: 'aim', scores: [0, 0], turn: 0, set: 0, difficulty: 'easy', ballsLeft: BALLS_PER_SET });
    while (g.phase !== 'over') miss(g);
    expect(roundMessage(g, NAMES)).toMatch(/tie/);
  });

  it('only swings when it is time to', () => {
    const g = new TopgolfGame([0], 'medium', dice());
    expect(g.swing(0.5)).toBeUndefined();
    expect(g.lockAim(STRAIGHT)).toBe(true);
    expect(g.lockAim(STRAIGHT)).toBe(false);
    expect(g.swing(0.5)).toBeDefined();
    expect(g.swing(0.5)).toBeUndefined();
    g.landed();
    g.landed();
    expect(g).toMatchObject({ phase: 'aim', ballsLeft: BALLS_PER_SET - 1 });
    expect(() => new TopgolfGame([])).toThrow();
  });

  it('is over as soon as the last ball is hit, so leaving early still keeps the score', () => {
    const g = new TopgolfGame([0], 'medium', dice());
    for (let i = 1; i < BALLS_PER_TWIN; i++) miss(g);
    expect(g.roundOver).toBe(false);
    g.lockAim(STRAIGHT);
    g.swing(MISS);
    expect(g.roundOver).toBe(true);
    g.landed();
    expect(g.phase).toBe('over');
  });

  it('cheers for every ball on a target, and is kind about none', () => {
    const g = new TopgolfGame([0], 'medium', dice());
    while (g.phase !== 'over') hitTarget(g, 0);
    expect(perfectRound(g)).toBe(true);
    expect(roundMessage(g, NAMES)).toBe('Every ball hit a target! Wow, Amelia!');
    g.again('medium');
    while (g.phase !== 'over') miss(g);
    expect(perfectRound(g)).toBe(false);
    expect(roundMessage(g, NAMES)).toBe('Great swinging, Amelia! Try the red one first. It is close.');
  });
});

describe('the words', () => {
  it('say what a ball did', () => {
    const g = new TopgolfGame([0], 'medium', dice());
    const say = (aim: number, power: number) => {
      g.lockAim(aim);
      const words = ballWords(g.swing(power)!);
      g.landed();
      return words;
    };
    expect(say(aimAt(targetSpot(2)), powerFor(2))).toBe('Bullseye!  +9');
    expect(say(STRAIGHT, MISS)).toBe('Just a little one!');
    expect(say(STRAIGHT, 1)).toBe('215 yards! All the way to the net!');
    expect(say(STRAIGHT, 0.5)).toBe('108 yards! So close!');
  });

  it('say what a target is worth, and which way the wind blows', () => {
    expect(infoFor(4)).toBe('Purple: 5, 10 or 15 points');
    expect(infoFor(0, true)).toBe('Gold: 2, 4 or 6 points!');
    expect(windWords(0)).toBe('');
    expect(windWords(3)).toBe('Wind ▶');
    expect(windWords(-9)).toBe('◀◀◀ Wind');
  });
});

describe('the view from the bay', () => {
  const cam = makeCamera(640, 360);

  it('turns a tap back into the same place on the field', () => {
    for (const p of [{ x: 0, y: -50 }, { x: 40, y: -160 }, { x: -30, y: -200 }]) {
      const s = cam.toScreen(p);
      const back = cam.toField(s);
      expect(back.x).toBeCloseTo(p.x);
      expect(back.y).toBeCloseTo(p.y);
    }
  });

  it('shows every target whole, on small and wide screens, and far things smaller', () => {
    for (const [w, h] of [[640, 360], [560, 420], [780, 360]] as const) {
      const c = makeCamera(w, h);
      TARGETS.forEach((t, i) => {
        const at = targetSpot(i);
        const r = t.r * LEVELS.easy.size;
        expect(c.toScreen({ x: at.x - r, y: at.y }).x, t.name).toBeGreaterThan(0);
        expect(c.toScreen({ x: at.x + r, y: at.y }).x, t.name).toBeLessThan(w);
        expect(c.toScreen({ x: at.x, y: at.y + r }).y, t.name).toBeLessThan(h - 95); // clear of the buttons and the golfer
      });
      expect(c.scaleAt(-190)).toBeLessThan(c.scaleAt(-45));
    }
  });
});
