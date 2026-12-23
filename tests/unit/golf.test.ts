import { describe, expect, it } from 'vitest';
import {
  AIM_MAX, BALLS_PER_TURN, CLUBS, CUP, CourseGame, FLAGS, GIMME, MAX_OVER, RangeGame, TOO_FAST, angleTo, clubAt, clubFor, distanceToPath,
  courseMessage, distance, flagAt, golfKey, hit, lieAt, powerAt, powerTo, rangeMessage, rangePoints, rangeShot, scoreName, shotWords,
  strokesFor, targetFor, turnAim, type Hole,
} from '../../src/services/golf';
import { HOLES } from '../../src/services/golf-holes';

/** A plain test hole: 100 yards wide, 200 tall, a creek across the middle and a green at the top. */
const TEST: Hole = {
  name: 'Test',
  par: 4,
  width: 100,
  height: 200,
  tee: { x: 50, y: 190 },
  pin: { x: 50, y: 20 },
  tip: '',
  areas: [
    { lie: 'fairway', x: 50, y: 120, rx: 20, ry: 60 },
    { lie: 'water', x: 50, y: 100, rx: 50, ry: 5, box: true },
    { lie: 'green', x: 50, y: 20, rx: 15, ry: 12 },
    { lie: 'sand', x: 50, y: 45, rx: 8, ry: 4 },
  ],
};
const UP = -Math.PI / 2;

/** A straight, level par 3 of 110 yards with a creek in front of the green. */
const SHORT: Hole = {
  name: 'Short', par: 3, width: 80, height: 150, tee: { x: 40, y: 136 }, pin: { x: 40, y: 26 }, tip: '',
  areas: [
    { lie: 'fairway', x: 40, y: 92, rx: 16, ry: 32 },
    { lie: 'tee', x: 40, y: 136, rx: 7, ry: 5, box: true },
    { lie: 'water', x: 40, y: 56, rx: 40, ry: 4, box: true },
    { lie: 'green', x: 40, y: 26, rx: 15, ry: 12 },
  ],
};

/** The power that carries the club `yards` (from a clean lie). */
const powerFor = (club: keyof typeof CLUBS, yards: number) => yards / CLUBS[club].max;

describe('golf ground', () => {
  it('reads the last area that covers a spot, rough elsewhere, out past the edge', () => {
    expect(lieAt(TEST, { x: 50, y: 150 })).toBe('fairway');
    expect(lieAt(TEST, { x: 50, y: 100 })).toBe('water'); // the creek covers the fairway
    expect(lieAt(TEST, { x: 50, y: 20 })).toBe('green');
    expect(lieAt(TEST, { x: 50, y: 45 })).toBe('sand');
    expect(lieAt(TEST, { x: 90, y: 150 })).toBe('rough');
    expect(lieAt(TEST, { x: -1, y: 150 })).toBe('out');
    expect(lieAt(TEST, { x: 50, y: 201 })).toBe('out');
  });

  it('the course has nine holes, par 36, each as long as its scorecard says', () => {
    expect(HOLES.map((h) => h.par)).toEqual([5, 4, 3, 5, 4, 3, 5, 3, 4]);
    for (const h of HOLES) {
      const line = [h.tee, ...(h.route ?? []), h.pin];
      const yards = line.slice(1).reduce((sum, p, i) => sum + distance(line[i]!, p), 0);
      expect(Math.abs(yards - h.yards!), h.name).toBeLessThan(h.yards! * 0.03);
    }
  });

  it('every course hole has its tee on the tee box, its flag on the green, and a par of 3 to 5', () => {
    for (const h of HOLES) {
      expect(lieAt(h, h.tee)).toBe('tee');
      expect(lieAt(h, h.pin)).toBe('green');
      expect(h.par).toBeGreaterThanOrEqual(3);
      expect(h.par).toBeLessThanOrEqual(5);
      expect(h.tip.length).toBeGreaterThan(10);
    }
  });
});

describe('clubs', () => {
  it('picks the putter on the green, then the wedge, the iron and the driver as the flag gets further', () => {
    expect(clubFor('green', 20).id).toBe('putter');
    expect(clubFor('fairway', 8).id).toBe('putter'); // just off the green
    expect(clubFor('rough', 8).id).toBe('wedge'); // not out of the long grass
    expect(clubFor('fairway', 40).id).toBe('wedge');
    expect(clubFor('fairway', 100).id).toBe('iron');
    expect(clubFor('tee', 110).id).toBe('iron'); // the par 3
    expect(clubFor('tee', 240).id).toBe('driver');
  });
});

describe('aim and power', () => {
  it('Left and Right turn the aim, never more than AIM_MAX from the flag', () => {
    expect(turnAim(UP, 0.1, UP)).toBeCloseTo(UP + 0.1);
    expect(turnAim(UP, -2, UP)).toBeCloseTo(UP - AIM_MAX);
    expect(turnAim(UP + 1.3, 0.5, UP)).toBeCloseTo(UP + AIM_MAX);
    // across the -PI / PI seam, the shortest way round
    expect(turnAim(Math.PI - 0.05, 0.1, Math.PI)).toBeCloseTo(Math.PI + 0.05);
  });

  it('the power meter goes from 0 to 1 and back', () => {
    expect(powerAt(0)).toBe(0);
    for (let ms = 0; ms < 5000; ms += 37) {
      expect(powerAt(ms)).toBeGreaterThanOrEqual(0);
      expect(powerAt(ms)).toBeLessThanOrEqual(1);
    }
  });

  it('angleTo points up the screen at a flag straight above', () => {
    expect(angleTo({ x: 0, y: 100 }, { x: 0, y: 0 })).toBeCloseTo(UP);
  });
});

describe('where to aim', () => {
  const BEND: Hole = { ...TEST, width: 200, height: 300, tee: { x: 40, y: 290 }, pin: { x: 160, y: 40 }, route: [{ x: 40, y: 110 }], areas: [
    { lie: 'fairway', path: [{ x: 40, y: 280 }, { x: 40, y: 110 }, { x: 160, y: 40 }], r: 18 },
    { lie: 'green', x: 160, y: 40, rx: 12, ry: 12 },
  ] };

  it('starts at the spot on the way, then at the flag once the spot is behind or the flag is close', () => {
    expect(targetFor(BEND, BEND.tee)).toEqual({ x: 40, y: 110 });
    expect(targetFor(BEND, { x: 42, y: 125 })).toEqual(BEND.pin); // nearly at the spot
    expect(targetFor(BEND, { x: 100, y: 80 })).toEqual(BEND.pin);
    expect(targetFor(TEST, TEST.tee)).toEqual(TEST.pin); // a straight hole has no spots
  });

  it('a fairway band covers the ground along its line, bend and all', () => {
    expect(lieAt(BEND, { x: 40, y: 200 })).toBe('fairway');
    expect(lieAt(BEND, { x: 100, y: 75 })).toBe('fairway');
    expect(lieAt(BEND, { x: 100, y: 200 })).toBe('rough'); // inside the bend
    expect(distanceToPath([{ x: 0, y: 0 }], { x: 3, y: 4 })).toBe(5);
  });

  it("the meter's mark is the power that gets there: onto the spot, onto the green, into the cup", () => {
    const tee = hit(BEND, BEND.tee, UP, powerTo(BEND, BEND.tee, BEND.route![0]!));
    expect(distance(tee.rest, BEND.route![0]!)).toBeLessThan(2);
    const from = { x: 50, y: 85 };
    expect(distance(hit(TEST, from, UP, powerTo(TEST, from, TEST.pin)).rest, TEST.pin)).toBeLessThan(1);
    // where a shot can drop, the mark is for that and not for the tap-in just short of it
    const near = { x: 50, y: 60 };
    expect(hit({ ...TEST, areas: TEST.areas.slice(0, 3) }, near, UP, powerTo({ ...TEST, areas: TEST.areas.slice(0, 3) }, near, TEST.pin)).holed).toBe(true);
    // a ball that has to come down in the long grass rolls less than on the green: the mark knows
    const creek = SHORT;
    expect(distance(hit(creek, creek.tee, UP, powerTo(creek, creek.tee, creek.pin)).rest, creek.pin)).toBeLessThan(2);
    const putt = { x: 50, y: 30 };
    expect(hit(TEST, putt, UP, powerTo(TEST, putt, TEST.pin)).holed).toBe(true);
    expect(powerTo(BEND, { x: 40, y: 290 }, { x: 40, y: 0 })).toBe(1); // out of reach: all of it
  });

  it('takes a bigger club out of the sand and the long grass when the ground eats the swing', () => {
    expect(clubFor('sand', 50).id).toBe('iron');
    expect(clubFor('rough', 50).id).toBe('iron');
    expect(clubFor('fairway', 50).id).toBe('wedge');
  });
});

describe('hills', () => {
  it('a ball flies shorter uphill and further downhill, and the club and the mark allow for it', () => {
    const from = { x: 50, y: 85 };
    const far = (hill?: 'up' | 'down') => distance(from, hit({ ...TEST, hill }, from, UP, 0.4).landed);
    expect(far('up')).toBeLessThan(far());
    expect(far('down')).toBeGreaterThan(far());
    for (const hill of ['up', 'down'] as const) {
      const h = { ...SHORT, hill };
      expect(hit(h, h.tee, UP, powerTo(h, h.tee, h.pin)).lie).toBe('green');
    }
    expect(clubAt({ ...TEST, hill: 'up' }, { x: 50, y: 70 }).id).toBe('iron'); // 50 yards plays like 57
    expect(clubAt(TEST, { x: 50, y: 70 }).id).toBe('wedge');
  });
});

/** A steady pretend random number, so the test plays the same rounds every time. */
function dice(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

describe('playing the nine holes', () => {
  it("Dad's way, hit on the mark, gets around in par or better with no splashes", () => {
    const g = new CourseGame([0], HOLES);
    while (g.phase !== 'over') {
      g.lockAim(g.baseAim);
      const s = g.swing(g.targetPower)!;
      expect(s.penalty, `${g.current.name}: ${JSON.stringify(s)}`).toBe(false);
      g.landed();
    }
    HOLES.forEach((h, i) => expect(g.cards[0]![i], h.name).toBeLessThanOrEqual(h.par));
  });

  it('a wobbly beginner still finishes most holes without being picked up', () => {
    const roll = dice(7);
    const over = HOLES.map(() => 0);
    let picked = 0;
    const rounds = 60;
    for (let n = 0; n < rounds; n++) {
      const g = new CourseGame([0], HOLES);
      while (g.phase !== 'over') {
        const i = g.hole;
        g.lockAim(g.baseAim + (roll() - 0.5) * 0.12);
        g.swing(g.targetPower + (roll() - 0.5) * 0.24);
        if (g.pickedUp) picked++;
        if (g.holeDone) over[i]! += g.strokes - HOLES[i]!.par;
        g.landed();
      }
    }
    expect(picked / (rounds * 9)).toBeLessThan(0.15);
    over.forEach((o, i) => expect(o / rounds, HOLES[i]!.name).toBeLessThan(2)); // no hole is far harder than its par
  });
});

describe('a shot', () => {
  it('flies along the aim as far as the power says, and rolls on a little', () => {
    const s = hit(TEST, TEST.tee, UP, powerFor('iron', 120)); // 170 yards from the flag: driver
    expect(s.club).toBe('driver');
    const t = hit(TEST, { x: 50, y: 140 }, UP, powerFor('iron', 60)); // 120 out: iron
    expect(t.club).toBe('iron');
    expect(t.landed.y).toBeCloseTo(80);
    expect(t.rest.y).toBeLessThan(t.landed.y); // rolled on toward the green
    expect(t.penalty).toBe(false);
    expect(strokesFor(t)).toBe(1);
  });

  it('a ball that lands in the creek costs a stroke and is dropped just short of it', () => {
    const s = hit(TEST, { x: 50, y: 140 }, UP, powerFor('iron', 40)); // lands at y = 100: the creek
    expect(s.penalty).toBe(true);
    expect(s.rest.x).toBeCloseTo(50);
    expect(s.rest.y).toBeGreaterThan(105); // on this side of the water
    expect(s.rest.y).toBeLessThan(113); // and most of the shot still counts
    expect(s.lie).toBe('fairway');
    expect(s.hazardAt?.y).toBeCloseTo(100);
    expect(strokesFor(s)).toBe(2);
    expect(shotWords(s, TEST, 2)).toMatch(/Splash/);
  });

  it('a ball hit off the side of the hole is out of bounds', () => {
    const s = hit(TEST, { x: 50, y: 150 }, 0, 1); // straight right, 130 yards
    expect(s.penalty).toBe(true);
    expect(shotWords(s, TEST, 2)).toMatch(/Out of bounds/);
    expect(lieAt(TEST, s.rest)).toBe('rough'); // dropped back inside, near where it went out
    expect(s.rest.x).toBeGreaterThan(90);
  });

  it('a rolling ball stops in a bunker', () => {
    const sand = hit(TEST, { x: 50, y: 110 }, UP, powerFor('iron', 63)); // lands at y = 47: in the sand
    expect(sand.club).toBe('iron');
    expect(sand.lie).toBe('sand');
    expect(sand.rest).toEqual(sand.landed); // no roll out of the sand
  });

  it('a good putt drops; too hard, too soft or off line does not', () => {
    const from = { x: 50, y: 30 }; // 10 yards below the cup, on the green
    const p = (yards: number) => yards / CLUBS.putter.max;
    expect(hit(TEST, from, UP, p(11)).holed).toBe(true);
    expect(hit(TEST, from, UP, p(10 + TOO_FAST - 0.5)).holed).toBe(true); // firm, but it drops
    expect(hit(TEST, from, UP, p(10 + TOO_FAST + 3)).holed).toBe(false); // races past
    expect(hit(TEST, from, UP, p(5)).holed).toBe(false); // short
    expect(hit(TEST, from, UP + 0.3, p(11)).holed).toBe(false); // off line
  });

  it('a ball that stops right next to the cup is tapped in for one more stroke', () => {
    const from = { x: 50, y: 30 };
    const s = hit(TEST, from, UP, (10 - GIMME + 0.5) / CLUBS.putter.max);
    expect(s.holed).toBe(false);
    expect(s.gimme).toBe(true);
    expect(s.rest).toEqual(TEST.pin);
    expect(strokesFor(s)).toBe(2);
    expect(CUP).toBeLessThan(GIMME);
  });

  it('a hole in one on the par 3 with the right aim and power', () => {
    const h = SHORT;
    const d = distance(h.tee, h.pin);
    const s = hit(h, h.tee, angleTo(h.tee, h.pin), d / CLUBS.iron.max);
    expect(s.club).toBe('iron');
    expect(s.holed).toBe(true);
    expect(shotWords(s, h, 1)).toBe('Hole in one!!');
  });

  it('a ball that lands short of the cup and rolls through it drops', () => {
    const s = hit(SHORT, { x: 40, y: 66 }, UP, 38 / CLUBS.wedge.max); // lands 2 yards short, rolls on
    expect(s.club).toBe('wedge');
    expect(s.holed).toBe(true);
    expect(s.gimme).toBe(false);
    expect(strokesFor(s)).toBe(1);
  });

  it('names scores against par', () => {
    expect(scoreName(1, 3)).toBe('Hole in one');
    expect(scoreName(3, 4)).toBe('Birdie');
    expect(scoreName(4, 4)).toBe('Par');
    expect(scoreName(5, 4)).toBe('Bogey');
    expect(scoreName(7, 4)).toBe('7 strokes');
  });
});

/** Play one swing: keep the aim, swing, let the ball stop. */
function swing(g: CourseGame, angle: number, power: number) {
  expect(g.lockAim(angle)).toBe(true);
  const s = g.swing(power);
  g.landed();
  return s!;
}

/** Hole the current hole in one (aim straight, the exact power for the iron to reach the cup). */
function aceFromTee(g: CourseGame) {
  const h = g.current;
  return swing(g, angleTo(g.ball, h.pin), distance(g.ball, h.pin) / g.club.max);
}

describe('a round on the course', () => {
  it('one player plays every hole and the round ends', () => {
    const g = new CourseGame([0], [SHORT, SHORT]);
    aceFromTee(g);
    expect(g.hole).toBe(1);
    expect(g.cards[0]).toEqual([1, undefined]);
    aceFromTee(g);
    expect(g.phase).toBe('over');
    expect(g.totals).toEqual([2]);
    expect(courseMessage(g, ['Amelia'])).toMatch(/Under par/);
  });

  it('nobody takes more than par + 3: Dad picks the ball up', () => {
    const g = new CourseGame([1], [SHORT]);
    for (let i = 0; i < 10 && g.phase !== 'over'; i++) swing(g, Math.PI / 2, 0.05); // little taps backward
    expect(g.phase).toBe('over');
    expect(g.cards[0]![0]).toBe(SHORT.par + MAX_OVER);
    expect(courseMessage(g, ['Madison'])).toMatch(/Madison finished in 6 strokes/);
  });

  it('with two players each plays the hole in turn, and they take turns teeing off first', () => {
    const g = new CourseGame([1, 0], [SHORT, SHORT]);
    expect(g.player).toBe(1);
    aceFromTee(g);
    expect(g.hole).toBe(0);
    expect(g.player).toBe(0);
    expect(g.ball).toEqual(SHORT.tee); // back on the tee for the other twin
    swing(g, Math.PI / 2, 0.05); // a little tap: still playing
    expect(g.player).toBe(0);
    while (g.hole === 0) swing(g, Math.PI / 2, 0.05);
    expect(g.player).toBe(0); // the twin who played second goes first on the next hole
    expect(g.cards).toEqual([[1, undefined], [6, undefined]]);
    aceFromTee(g);
    expect(g.player).toBe(1);
    aceFromTee(g);
    expect(g.phase).toBe('over');
    expect(g.totals).toEqual([2, 7]);
    expect(courseMessage(g, ['Madison', 'Amelia'])).toBe('Madison wins with 2 strokes! Great round!');
  });

  it('a tie is a tie, and Play again starts over', () => {
    const g = new CourseGame([0, 1], [SHORT]);
    aceFromTee(g);
    aceFromTee(g);
    expect(courseMessage(g, ['Amelia', 'Madison'])).toMatch(/tie/);
    g.again();
    expect(g.phase).toBe('aim');
    expect(g.totals).toEqual([0, 0]);
    expect(g.ball).toEqual(SHORT.tee);
  });

  it('only swings in the power phase, and only keeps an aim while aiming', () => {
    const g = new CourseGame([0], HOLES);
    expect(g.swing(0.5)).toBeUndefined();
    expect(g.lockAim(UP)).toBe(true);
    expect(g.lockAim(UP)).toBe(false);
    expect(g.swing(0.5)).toBeDefined();
    expect(g.swing(0.5)).toBeUndefined();
  });

  it('the full course is par 36', () => {
    expect(new CourseGame([0], HOLES).par).toBe(36);
  });
});

describe('the driving range', () => {
  it('scores the flag a ball lands on', () => {
    FLAGS.forEach((f, i) => expect(rangePoints(flagAt(i))).toBe(f.points));
    expect(rangePoints({ x: 30, y: -110 })).toBe(0);
    const b = rangeShot(UP, FLAGS[2].distance / CLUBS.driver.max);
    expect(b.points).toBe(10);
    expect(b.yards).toBe(160);
  });

  it('five balls a turn; with two players they take turns and the most points wins', () => {
    const g = new RangeGame([0, 1]);
    const go = (power: number) => {
      g.lockAim(UP);
      g.swing(power);
      g.landed();
    };
    for (let i = 0; i < BALLS_PER_TURN; i++) go(FLAGS[1].distance / CLUBS.driver.max);
    expect(g.turn).toBe(1);
    expect(g.scores).toEqual([30, 0]);
    for (let i = 0; i < BALLS_PER_TURN; i++) go(0.3);
    expect(g.phase).toBe('over');
    expect(g.longest).toEqual([110, 60]);
    expect(rangeMessage(g, ['Amelia', 'Madison'])).toBe('Amelia wins at the range! Great hitting!');
    g.again();
    expect(g.scores).toEqual([0, 0]);
  });
});

describe('golf keys', () => {
  it('swings, leaves and steers', () => {
    expect(golfKey(' ')).toBe('shoot');
    expect(golfKey('Escape')).toBe('quit');
    expect(golfKey('ArrowLeft')).toBe('left');
    expect(golfKey('d')).toBe('right');
    expect(golfKey('x')).toBeUndefined();
  });
});
