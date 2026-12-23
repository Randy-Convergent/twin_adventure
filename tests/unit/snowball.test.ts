import { describe, expect, it } from 'vitest';
import { DIFFICULTIES } from '../../src/services/difficulty';
import {
  COUNT_MS, DUCK_MS, FRIENDS, GIGGLE_MS, LEVELS, LOB_AFTER_MS, LOB_MS, PACK_MS, QUIET_MS, ROUND_MS, SPOTS, SnowballGame, THROW_MS, TWIN_GIGGLE_MS,
  goalFor, rise, roundMessage, snowballKey, stickMove, upFor, type SnowballEvent,
} from '../../src/services/snowball';

const STEP = 50;
/** Move a game on, and collect what happens. `each` runs before every step. */
function run(g: SnowballGame, ms: number, each: () => void = () => undefined): SnowballEvent[] {
  const out: SnowballEvent[] = [];
  for (let t = 0; t < ms && g.phase !== 'over'; t += STEP) {
    each();
    out.push(...g.step(STEP));
  }
  return out;
}
/** A game past its "3, 2, 1". */
function playing(twins: number[] = [0], seed = 7): SnowballGame {
  const g = new SnowballGame(twins, seed);
  run(g, COUNT_MS * 3);
  expect(g.phase).toBe('playing');
  return g;
}
/** Nobody across the yard, and nobody coming, so a test can put people where it wants them. */
function empty(g: SnowballGame): SnowballGame {
  g.up = [];
  (g as unknown as { gaps: number[] }).gaps = [];
  return g;
}
const kinds = (es: SnowballEvent[]) => es.map((e) => e.kind);
const code = (code: string, key = code) => ({ code, key });

describe('throwing', () => {
  it('counts down 3, 2, 1 first, and nobody can throw until then', () => {
    const g = new SnowballGame([0], 1);
    g.throwAt(0, 1);
    expect(g.balls).toEqual([]);
    expect(kinds(run(g, COUNT_MS * 3))).toEqual(['count', 'count', 'go']);
  });

  it('a snowball that lands on someone who is up gives them a snowy hat; they giggle, then sink down', () => {
    const g = empty(playing());
    g.up = [{ who: 'parent', spot: 1, t: 300, stay: 2500, target: 0 }];
    g.throwAt(0, 1);
    const es = run(g, THROW_MS + STEP);
    expect(es).toContainEqual({ kind: 'hat', twin: 0, spot: 1, who: 'parent' });
    expect(g.hats).toBe(1);
    // someone giggling doesn't throw, and a second snowball gives no second hat
    g.throwAt(0, 1);
    const more = run(g, GIGGLE_MS + STEP);
    expect(kinds(more)).not.toContain('lob');
    expect(g.hats).toBe(1);
    expect(g.up.some((p) => p.who === 'parent')).toBe(false);
  });

  it('a snowball at an empty wall is just a puff', () => {
    const g = empty(playing());
    g.throwAt(0, 4);
    expect(kinds(run(g, THROW_MS + STEP))).toEqual(['throw', 'miss']);
    expect(g.hats).toBe(0);
  });

  it('packs a new snowball between throws, and keeps a throw asked for a moment too soon', () => {
    const g = empty(playing());
    g.throwAt(0, 0);
    g.throwAt(0, 3);
    expect(g.balls).toHaveLength(1);
    const es = run(g, PACK_MS + STEP);
    expect(es).toContainEqual({ kind: 'throw', twin: 0, spot: 3 });
  });

  it('aims from wall to wall and stops at the ends', () => {
    const g = playing();
    for (let i = 0; i < 9; i++) g.aim(0, 1);
    expect(g.thrower(0)!.aim).toBe(SPOTS - 1);
    for (let i = 0; i < 9; i++) g.aim(0, -1);
    expect(g.thrower(0)!.aim).toBe(0);
  });

  it('a tap throws for the twin on that side, or her sister while she is busy', () => {
    const g = playing([0, 1]);
    expect([g.tapThrower(0), g.tapThrower(1)]).toEqual([0, 1]);
    g.thrower(0)!.giggling = 500;
    expect(g.tapThrower(0)).toBe(1);
    g.thrower(1)!.packing = 100;
    expect(g.tapThrower(0)).toBe(0);
    expect(playing([1]).tapThrower(0)).toBe(1); // one player: whoever is in front, on both sides
    expect(playing([1]).tapThrower(1)).toBe(1);
  });
});

describe('snowballs that come back', () => {
  const lobbed = () => {
    const g = empty(playing());
    g.up = [{ who: 'friend1', spot: 2, t: LOB_AFTER_MS - 10, stay: 2500, target: 0 }];
    expect(kinds(g.step(STEP))).toEqual(['lob']);
    expect(g.incoming(0)).toBe(true);
    return g;
  };

  it('a twin who ducks in time stays dry', () => {
    const g = lobbed();
    const es = run(g, LOB_MS + STEP, () => {
      if (g.balls[0] && g.balls[0].t > LOB_MS - DUCK_MS / 2 && !g.thrower(0)!.ducking) g.duck(0);
    });
    expect(kinds(es)).toEqual(['dodge']);
    expect([g.dodged, g.splats]).toEqual([1, 0]);
  });

  it('otherwise she gets a snowy hat and giggles for a moment: no hats are lost, and then she can throw again', () => {
    const g = lobbed();
    g.hats = 3;
    expect(kinds(run(g, LOB_MS + STEP))).toEqual(['splat']);
    expect(g.hats).toBe(3);
    g.throwAt(0, 2);
    g.duck(0);
    expect(g.balls).toEqual([]);
    run(g, TWIN_GIGGLE_MS + STEP);
    g.throwAt(0, 2);
    expect(g.balls).toHaveLength(1);
  });

  it('there is always time to duck, and never two snowballs at one twin at once', () => {
    expect(LOB_MS).toBeGreaterThan(DUCK_MS);
    for (let seed = 0; seed < 20; seed++) {
      const g = new SnowballGame([0, 1], seed);
      g.level = 5;
      run(g, ROUND_MS + 5000, () => {
        for (const twin of [0, 1]) expect(g.balls.filter((b) => 'twin' in b.to && b.to.twin === twin).length).toBeLessThan(2);
      });
    }
  });

  it('nobody throws in the first seconds of the first round', () => {
    for (let seed = 0; seed < 20; seed++) expect(kinds(run(playing([0], seed), QUIET_MS))).not.toContain('lob');
  });
});

describe('a round', () => {
  /** Plays like a child: looks for someone who is up, and throws at them after a moment, every `every` ms. */
  function play(g: SnowballGame, every: number): void {
    let wait = every;
    run(g, ROUND_MS + 5000, () => {
      wait -= STEP;
      const p = g.up.find((x) => x.snowy === undefined && x.t > 600 && x.t < x.stay - THROW_MS);
      if (wait > 0 || !p) return;
      wait = every;
      for (const t of g.throwers) g.throwAt(t.twin, p.spot);
    });
  }

  it('can be won at every level by someone who never ducks, slowly at first and a little quicker later on', () => {
    for (let level = 1; level <= 6; level++) {
      for (let seed = 0; seed < 10; seed++) {
        const g = new SnowballGame([0], seed);
        g.level = level;
        play(g, level < 3 ? 2000 : 1300);
        expect(g.won, `level ${level}, seed ${seed}: ${g.hats} of ${g.goal}`).toBe(true);
      }
    }
  });

  it.each([['easy', 2800], ['medium', 2000], ['hard', 1300]] as const)('on %s, the first round can be won with a throw every %i ms', (d, every) => {
    for (let seed = 0; seed < 10; seed++) {
      const g = new SnowballGame([0], seed, d);
      play(g, every);
      expect(g.won, `seed ${seed}: ${g.hats} of ${g.goal}`).toBe(true);
    }
  });

  it('is slower with fewer hats on easy and quicker on hard, and another difficulty starts at its first round', () => {
    for (let level = 1; level < 12; level++) {
      expect(upFor(level, 'easy')).toBeGreaterThan(upFor(level));
      expect(upFor(level, 'hard')).toBeLessThan(upFor(level));
      expect(goalFor(level, 1, 'easy')).toBeLessThan(goalFor(level, 1));
      for (const d of DIFFICULTIES) expect(Number.isInteger(goalFor(level, 2, d))).toBe(true);
    }
    expect(LEVELS.hard.lob).toBeGreaterThan(DUCK_MS); // time to see one coming and duck
    const g = playing();
    g.level = 3;
    g.again(2, 'easy');
    expect([g.difficulty, g.level, g.goal]).toEqual(['easy', 1, goalFor(1, 1, 'easy')]);
  });

  it('ends when the time is up, and "Play again" is the same round; a win makes the next one a little harder', () => {
    const g = playing();
    expect(kinds(run(g, ROUND_MS + 1000))).toContain('over');
    expect([g.phase, g.won, g.level]).toEqual(['over', false, 1]);
    expect(roundMessage(g)).toBe('What a fun fight! 0 snowy hats. Can you make 8?');
    expect(roundMessage(g, false)).toBe('What a fun fight! 0 snowy hats.\nThe snow has melted now.'); // nothing to try again
    g.again(3);
    expect([g.phase, g.level, g.hats, g.timeLeft]).toEqual(['count', 1, 0, ROUND_MS]);
    play(g, 700);
    expect(g.won).toBe(true);
    expect(roundMessage(g)).toContain('hot cocoa');
    g.again(4);
    expect([g.level, g.goal]).toEqual([2, 10]);
  });

  it('asks for whole hats, more with two twins, and people never pop up too quickly to catch', () => {
    for (let level = 1; level < 20; level++) {
      expect(Number.isInteger(goalFor(level, 2))).toBe(true);
      expect(goalFor(level, 2)).toBeGreaterThan(goalFor(level, 1));
      expect(goalFor(level, 1)).toBeLessThanOrEqual(14);
      expect(upFor(level)).toBeGreaterThanOrEqual(2000);
    }
  });

  it('everyone is in only one place, and every wall hides one person at most', () => {
    const g = playing([0, 1], 11);
    const seen = new Set<string>();
    run(g, ROUND_MS, () => {
      expect(new Set(g.up.map((p) => p.who)).size).toBe(g.up.length);
      expect(new Set(g.up.map((p) => p.spot)).size).toBe(g.up.length);
      for (const p of g.up) {
        seen.add(p.who);
        expect(rise(p)).toBeGreaterThanOrEqual(0);
        expect(rise(p)).toBeLessThanOrEqual(1);
      }
    });
    expect(seen.size).toBe(FRIENDS.length); // nobody is left out
  });
});

describe('keys and controllers', () => {
  it('one player can use every key; two split the keyboard', () => {
    expect(snowballKey(code('ArrowLeft'), 1)).toEqual({ player: 0, do: 'left' });
    expect(snowballKey(code('KeyD', 'd'), 1)).toEqual({ player: 0, do: 'right' });
    expect(snowballKey(code('Space', ' '), 1)).toEqual({ player: 0, do: 'throw' });
    expect(snowballKey(code('ArrowDown'), 1)).toEqual({ player: 0, do: 'duck' });
    expect(snowballKey(code('KeyE', 'e'), 2)).toEqual({ player: 0, do: 'throw' });
    expect(snowballKey(code('KeyS', 's'), 2)).toEqual({ player: 0, do: 'duck' });
    expect(snowballKey(code('Enter'), 2)).toEqual({ player: 1, do: 'throw' });
    expect(snowballKey(code('ArrowRight'), 2)).toEqual({ player: 1, do: 'right' });
    expect(snowballKey(code('Escape'), 2)).toBe('quit');
    expect(snowballKey(code('KeyK', 'k'), 1)).toBeUndefined();
  });

  it('a stick aims left and right, and ducks when pulled down', () => {
    expect([stickMove(-1, 0), stickMove(0.8, 0.1), stickMove(0, 1), stickMove(0, -1), stickMove(0.2, 0.2)])
      .toEqual(['left', 'right', 'duck', undefined, undefined]);
  });
});
