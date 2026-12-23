import { beforeEach, describe, expect, it } from 'vitest';
import * as archery from '../../src/services/archery';
import * as bird from '../../src/services/bird-chase';
import {
  DIFFICULTIES, DIFFICULTY_KEY, LEVELED_GAMES, LEVEL_CARD_KEY, asksLevel, difficultyOf, isLeveled, levelWords, loadDifficulties, setDifficulty,
} from '../../src/services/difficulty';
import * as fishing from '../../src/services/fishing';
import * as hoops from '../../src/services/hoops';
import * as horses from '../../src/services/horse-ride';
import * as pancakes from '../../src/services/pancakes';
import { MINIGAMES } from '../../src/services/quests';
import { KEY_PREFIX } from '../../src/services/save';

class Store {
  readonly data = new Map<string, string>();
  getItem = (k: string) => this.data.get(k) ?? null;
  setItem = (k: string, v: string) => void this.data.set(k, v);
}
const SEEDS = Array.from({ length: 25 }, (_, i) => i + 1);

beforeEach(() => loadDifficulties(null));

describe('picking how hard a game is', () => {
  it('is medium until somebody picks, and each game remembers its own', () => {
    const s = new Store();
    for (const g of LEVELED_GAMES) expect(difficultyOf(g)).toBe('medium');
    setDifficulty(s, 'hoops', 'hard');
    setDifficulty(s, 'bird', 'easy');
    loadDifficulties(null);
    expect(difficultyOf('hoops')).toBe('medium');
    loadDifficulties(s);
    expect([difficultyOf('hoops'), difficultyOf('bird'), difficultyOf('archery')]).toEqual(['hard', 'easy', 'medium']);
    expect(DIFFICULTY_KEY.startsWith(KEY_PREFIX)).toBe(true); // so it goes in the save file, and a fresh start erases it
  });

  it('is medium when what is stored makes no sense, and still works when nothing can be stored', () => {
    for (const bad of ['', 'null', '[1]', '{"hoops":"super","golf":"easy"}', '{"hoops":3}']) {
      const s = new Store();
      s.setItem(DIFFICULTY_KEY, bad);
      loadDifficulties(s);
      expect([difficultyOf('hoops'), difficultyOf('golf')], bad).toEqual(['medium', 'medium']);
    }
    setDifficulty({ getItem: () => null, setItem: () => { throw new Error('full'); } }, 'hoops', 'easy');
    expect(difficultyOf('hoops')).toBe('easy');
  });

  it('asks before a game unless the browser tests turned that off, also when nothing can be read', () => {
    const s = new Store();
    expect([asksLevel(s), asksLevel(null)]).toEqual([true, true]);
    s.setItem(LEVEL_CARD_KEY, 'off');
    expect(asksLevel(s)).toBe(false);
    expect(asksLevel({ getItem: () => { throw new Error('no'); }, setItem: () => undefined })).toBe(true);
  });

  it('has a short line for every level, and leaves golf and the library alone', () => {
    for (const g of LEVELED_GAMES) {
      expect(MINIGAMES).toContain(g);
      for (const d of DIFFICULTIES) expect(levelWords(g)[d].length, `${g} ${d}`).toBeLessThanOrEqual(44);
    }
    for (const g of ['golf', 'library', 'trampoline', 'bikes', 'toString']) expect(isLeveled(g), g).toBe(false);
  });
});

describe('basketball and archery', () => {
  it('easy basketball has more green and a slower arrow, hard has less and a quicker one', () => {
    const [easy, medium, hard] = DIFFICULTIES.map((d) => hoops.LEVELS[d]);
    expect(medium!.window).toBe(hoops.WINDOW);
    for (const k of ['swish', 'rimIn', 'rimOut'] as const) {
      expect(easy!.window[k]).toBeGreaterThan(medium!.window[k]);
      expect(hard!.window[k]).toBeLessThan(medium!.window[k]);
    }
    for (const streak of [0, 2, 4]) {
      expect(hoops.periodFor(streak, 'easy')).toBeGreaterThan(hoops.periodFor(streak));
      expect(hoops.periodFor(streak, 'hard')).toBeLessThan(hoops.periodFor(streak));
    }
    // the colors stay on the meter from every spot
    for (const d of DIFFICULTIES) for (const s of hoops.SPOTS) {
      expect(s.target + hoops.LEVELS[d].window.rimOut).toBeLessThanOrEqual(1);
      expect(s.target - hoops.LEVELS[d].window.rimOut).toBeGreaterThanOrEqual(0);
    }
  });

  it('the same shot can go in on easy and miss on hard, and the next round can be on another level', () => {
    const p = hoops.SPOTS[0]!.target + 0.09;
    expect(new hoops.HoopsGame([0], 'easy').shoot(p)).toBe('swish');
    expect(new hoops.HoopsGame([0]).shoot(p)).toBe('rim-in');
    const g = new hoops.HoopsGame([0], 'hard');
    expect(g.shoot(p)).toBe('rim-out');
    g.again('easy');
    expect(g.shoot(p)).toBe('swish');
    g.again();
    expect(g.difficulty).toBe('easy');
  });

  it('the archery sight goes slower and stays closer on easy, and medium is as it was', () => {
    const [easy, medium, hard] = DIFFICULTIES.map((d) => new archery.ArcheryGame([0], d));
    expect(medium!.sight(700, 0.3)).toEqual(archery.sightAt(700, 0.3));
    expect(easy!.speed).toBeLessThan(medium!.speed);
    expect(hard!.speed).toBeGreaterThan(medium!.speed);
    const reach = (g: archery.ArcheryGame) => Math.max(...Array.from({ length: 400 }, (_, i) => Math.abs(g.sight(i * 40, 0).x)));
    expect(reach(easy!)).toBeLessThan(reach(medium!));
    expect(reach(hard!)).toBeGreaterThan(reach(medium!));
    // every level's sight crosses the gold
    for (const g of [easy!, medium!, hard!]) {
      expect(Array.from({ length: 1000 }, (_, i) => archery.pointsAt(g.sight(i * 20, 0.2)))).toContain(10);
    }
  });
});

describe('every level can be played perfectly', () => {
  it.each(DIFFICULTIES)('the horse ride on %s: every apple, and no bumps', (d) => {
    for (const seed of SEEDS) {
      const g = new horses.RideGame([0], seed, d);
      const half = (horses.LEVELS[d].speed * horses.HOP_MS) / 2000;
      while (g.phase === 'riding') {
        // hop so the top of the hop is over the next log or hanging apple
        if (g.trail.some((t, i) => t.kind !== 'apple' && !g.done.has(i) && t.x > g.x && t.x - g.x <= half)) g.hop();
        for (const e of g.step(10)) expect(e.kind, `seed ${seed}`).not.toBe('bump');
      }
      expect(g.scores[0], `seed ${seed}`).toBe(horses.applesOn(g.trail));
    }
  });

  it.each(DIFFICULTIES)('the bird chase on %s: through every opening, as either one', (d) => {
    for (const role of ['cubby', 'bird'] as const) for (const seed of SEEDS) {
      const g = new bird.ChaseGame([0], role, seed, d);
      while (g.phase === 'flying') {
        // flap when falling below the way through, but not so near a cloud that the flap bumps it
        const way = Math.min(bird.pathAt(g.sky.gates, g.x), bird.pathAt(g.sky.gates, g.x + 45));
        if (g.y < way - 14) g.flap();
        g.step(16);
      }
      expect(g.bumps, `${role}, seed ${seed}`).toBe(0);
      expect(g.scores[0], `${role}, seed ${seed}`).toBeGreaterThan(g.sky.stars.length * 0.6);
    }
  });

  it.each(DIFFICULTIES)('the pancake stack on %s: up to the tallest goal', (d) => {
    const g = new pancakes.PancakeGame([0], 1, d);
    expect(g.goal).toBe(pancakes.LEVELS[d].goal);
    for (let round = 0; round < 8; round++) {
      while (g.phase !== 'ending') {
        const below = g.tower.at(-1)?.x ?? 0;
        if (g.phase === 'sliding' && Math.abs(g.next.x - below - g.swayAt(g.tower.length)) < 8) g.drop();
        g.step(8);
      }
      expect(g.result, `round ${round}`).toBe('goal');
      g.finish();
      g.again(round + 2);
    }
    expect(g.goal).toBe(pancakes.GOAL_MAX);
  });
});

describe('what the levels change', () => {
  it('the bird chase: slower with more room on easy, and the openings fit in the sky', () => {
    const [easy, medium, hard] = DIFFICULTIES.map((d) => bird.LEVELS[d]);
    expect(easy!.speed).toBeLessThan(medium!.speed);
    expect(hard!.speed).toBeGreaterThan(medium!.speed);
    expect(easy!.gapHalf).toBeGreaterThan(medium!.gapHalf);
    expect(hard!.gapHalf).toBeLessThan(medium!.gapHalf);
    for (const l of [easy!, medium!, hard!]) {
      expect(l.low - l.gapHalf).toBeGreaterThan(10); // room for a pillow
      expect(l.high + l.gapHalf).toBeLessThan(bird.SKY_HEIGHT - 10); // and a cloud
    }
    expect(bird.makeSky(3)).toEqual(new bird.ChaseGame([0], 'bird', 3).sky);
  });

  it('fishing: the same fish, slower or quicker', () => {
    const [easy, medium, hard] = DIFFICULTIES.map((d) => new fishing.FishingGame([0], 5, d).creek);
    expect(medium).toEqual(fishing.makeCreek(5));
    medium!.forEach((fish, i) => {
      expect(easy![i]!.speed).toBeLessThan(fish.speed);
      expect(hard![i]!.speed).toBeGreaterThan(fish.speed);
      expect(easy![i]!.kinds).toEqual(fish.kinds);
    });
  });

  it('pancakes: a new level starts at its own first goal with its own batter, and has its own tallest tower', () => {
    const g = new pancakes.PancakeGame([0], 1);
    g.goal = 14;
    g.again(2);
    expect(g.goal).toBe(14);
    g.again(3, 'easy');
    expect([g.goal, g.spares]).toEqual([pancakes.LEVELS.easy.goal, pancakes.LEVELS.easy.spares]);
    const s = new Store();
    s.setItem(pancakes.TALLEST_KEY, '12'); // from before there were levels
    pancakes.saveTallest(s, 6, 'easy');
    expect(DIFFICULTIES.map((d) => pancakes.loadTallest(s, d))).toEqual([6, 12, 0]);
  });
});
