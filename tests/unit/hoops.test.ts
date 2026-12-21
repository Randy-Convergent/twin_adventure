import { describe, expect, it } from 'vitest';
import {
  HoopsGame, PERIOD_MIN, PERIOD_START, SHOTS_PER_TURN, TARGET, WINDOW, baskets, courtArea, hoopsKey, isBasket, judge, meterAt,
  onCourt, periodFor, roundMessage, shootingOrder,
} from '../../src/services/hoops';

describe('power meter', () => {
  it('goes from 0 up to 1 and back down once per period', () => {
    expect(meterAt(0, 1000)).toBe(0);
    expect(meterAt(250, 1000)).toBeCloseTo(0.5);
    expect(meterAt(500, 1000)).toBeCloseTo(1);
    expect(meterAt(750, 1000)).toBeCloseTo(0.5);
    expect(meterAt(1000, 1000)).toBeCloseTo(0);
    expect(meterAt(1250, 1000)).toBeCloseTo(0.5);
  });

  it('stays between 0 and 1', () => {
    for (let ms = -3000; ms < 5000; ms += 37) {
      const p = meterAt(ms, 1300);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(1);
    }
  });

  it('speeds up with a streak, but never too fast', () => {
    expect(periodFor(0)).toBe(PERIOD_START);
    expect(periodFor(1)).toBeLessThan(periodFor(0));
    expect(periodFor(100)).toBe(PERIOD_MIN);
    expect(periodFor(-2)).toBe(PERIOD_START);
  });
});

describe('judging a shot', () => {
  it('swishes on the target and rolls in just off it', () => {
    expect(judge(TARGET)).toBe('swish');
    expect(judge(TARGET + WINDOW.swish)).toBe('swish');
    expect(judge(TARGET - (WINDOW.swish + WINDOW.rimIn) / 2)).toBe('rim-in');
    expect(judge(TARGET + (WINDOW.rimIn + WINDOW.rimOut) / 2)).toBe('rim-out');
  });

  it('falls short when too soft and goes long when too hard', () => {
    expect(judge(0)).toBe('short');
    expect(judge(1)).toBe('long');
  });

  it('counts swishes and rim-ins as baskets', () => {
    expect(isBasket('swish')).toBe(true);
    expect(isBasket('rim-in')).toBe(true);
    for (const r of ['rim-out', 'short', 'long'] as const) expect(isBasket(r)).toBe(false);
  });

  it('gives a 9-year-old a fair chance: the making zone is about a quarter of the meter', () => {
    let made = 0;
    for (let i = 0; i <= 1000; i++) if (isBasket(judge(i / 1000))) made++;
    expect(made / 1001).toBeGreaterThan(0.2);
    expect(made / 1001).toBeLessThan(0.3);
  });
});

describe('a round', () => {
  it('gives one player five shots, then ends', () => {
    const g = new HoopsGame([0]);
    for (let i = 0; i < SHOTS_PER_TURN; i++) {
      expect(g.phase).toBe('aim');
      expect(g.shoot(i % 2 ? TARGET : 0)).toBeDefined();
      expect(g.phase).toBe('flying');
      g.landed();
    }
    expect(g.phase).toBe('over');
    expect(g.scores).toEqual([2]);
    expect(g.shots).toEqual([['short', 'swish', 'short', 'swish', 'short']]);
  });

  it("ignores a shot while the ball is in the air or after the round", () => {
    const g = new HoopsGame([1]);
    g.shoot(TARGET);
    expect(g.shoot(TARGET)).toBeUndefined();
    expect(g.shotsLeft).toBe(SHOTS_PER_TURN - 1);
    while (g.phase !== 'over') {
      g.landed();
      g.shoot(TARGET);
    }
    expect(g.shoot(TARGET)).toBeUndefined();
    expect(g.scores).toEqual([SHOTS_PER_TURN]);
  });

  it('takes turns with two players, and the streak restarts for the second', () => {
    const g = new HoopsGame([1, 0]);
    expect(g.shooter).toBe(1);
    for (let i = 0; i < SHOTS_PER_TURN; i++) {
      g.shoot(TARGET);
      g.landed();
    }
    expect(g.phase).toBe('aim');
    expect(g.shooter).toBe(0);
    expect(g.streak).toBe(0);
    expect(g.period).toBe(PERIOD_START);
    for (let i = 0; i < SHOTS_PER_TURN; i++) {
      g.shoot(i === 0 ? TARGET : 0);
      g.landed();
    }
    expect(g.phase).toBe('over');
    expect(g.scores).toEqual([SHOTS_PER_TURN, 1]);
    expect(g.leaders).toEqual([0]);
  });

  it('speeds the meter up during a streak and resets it on a miss', () => {
    const g = new HoopsGame([0]);
    g.shoot(TARGET);
    g.landed();
    g.shoot(TARGET);
    g.landed();
    expect(g.streak).toBe(2);
    expect(g.period).toBeLessThan(PERIOD_START);
    g.shoot(0);
    g.landed();
    expect(g.streak).toBe(0);
    expect(g.period).toBe(PERIOD_START);
  });

  it('starts over with Play again', () => {
    const g = new HoopsGame([0, 1]);
    g.shoot(TARGET);
    g.landed();
    g.again();
    expect(g).toMatchObject({ phase: 'aim', turn: 0, shotsLeft: SHOTS_PER_TURN, streak: 0, scores: [0, 0], shots: [[], []] });
  });

  it('shoots in the order of who pressed first', () => {
    expect(shootingOrder(1, 2)).toEqual([1, 0]);
    expect(shootingOrder(0, 2)).toEqual([0, 1]);
    expect(shootingOrder(1, 1)).toEqual([1]);
  });
});

describe('round messages', () => {
  const play = (shooters: number[], made: number[]) => {
    const g = new HoopsGame(shooters);
    for (const m of made) for (let i = 0; i < SHOTS_PER_TURN; i++) {
      g.shoot(i < m ? TARGET : 0);
      g.landed();
    }
    return g;
  };

  it('names the winner, or calls a tie a tie', () => {
    expect(roundMessage(play([0, 1], [3, 4]), ['Amelia', 'Madison'])).toBe('Madison wins this round! Great game!');
    expect(roundMessage(play([0, 1], [2, 2]), ['Amelia', 'Madison'])).toMatch(/tie/);
  });

  it('cheers a single player on, whatever the score', () => {
    expect(roundMessage(play([0], [3]), ['Amelia'])).toBe('Amelia made 3 out of 5!');
    expect(roundMessage(play([0], [5]), ['Amelia'])).toMatch(/Perfect/);
    expect(roundMessage(play([0], [0]), ['Amelia'])).toMatch(/Nice try/);
  });

  it('counts baskets in words', () => {
    expect(baskets(1)).toBe('1 basket');
    expect(baskets(0)).toBe('0 baskets');
  });
});

describe('keys', () => {
  it('shoots with Space, Enter, E or / and leaves with Esc', () => {
    for (const k of [' ', 'Enter', 'e', '/']) expect(hoopsKey(k)).toBe('shoot');
    expect(hoopsKey('Escape')).toBe('quit');
    expect(hoopsKey('x')).toBeUndefined();
  });
});

describe('the court on the map', () => {
  const cells: { x: number; y: number }[] = [];
  for (let y = 53; y <= 58; y++) for (let x = 86; x <= 91; x++) cells.push({ x, y });

  it('finds the court and its hoop at the middle of the top edge', () => {
    expect(courtArea(cells)).toEqual({ left: 86, top: 53, right: 91, bottom: 58, hoop: { x: 89, y: 53 } });
    expect(courtArea([])).toBeUndefined();
    expect(courtArea(undefined)).toBeUndefined();
  });

  it('counts a twin as on the court everywhere but the bottom row', () => {
    const c = courtArea(cells)!;
    expect(onCourt(c, 89 * 64 + 10, 55 * 64 + 10, 64)).toBe(true);
    expect(onCourt(c, 86 * 64, 53 * 64, 64)).toBe(true);
    expect(onCourt(c, 89 * 64, 58 * 64 + 10, 64)).toBe(false); // where friends stand
    expect(onCourt(c, 85 * 64 + 63, 55 * 64, 64)).toBe(false);
  });
});
