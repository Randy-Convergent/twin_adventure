import { describe, expect, it } from 'vitest';
import { DIFFICULTIES } from '../../src/services/difficulty';
import {
  BATH_MS, BLANKET, CHASERS, COLS, EVERYONE, GardenGame, GardenPicks, HUGS, HUG_MS, MOM_START, READY_MS, ROWS, THEMES, WAYS,
  gardenKey, makeGarden, roundMessage, spot, stepsFrom, wayOf, type Cell, type GardenEvent, type Way, type Who,
} from '../../src/services/garden';

const ways = Object.keys(WAYS) as Way[];
const at = (c: Cell) => c.y * COLS + c.x;
const beside = (c: Cell, w: Way): Cell => ({ x: c.x + WAYS[w].x, y: c.y + WAYS[w].y });

/** A game past its "3, 2, 1", with everyone the game plays standing still on the blanket. */
function playing(roles: Who[], seed = 1): GardenGame {
  const g = new GardenGame(roles, seed);
  g.step(READY_MS + 1);
  expect(g.phase).toBe('playing');
  for (const c of g.chasers) c.rest = 1e9;
  return g;
}
/** Put a chaser out in the garden, standing still on this cell. */
function put(g: GardenGame, i: number, cell: Cell): void {
  Object.assign(g.chasers[i]!, { mode: 'chasing', cell: { ...cell }, way: undefined, along: 0, rest: 1e9 });
}
function run(g: GardenGame, ms: number): GardenEvent[] {
  const all: GardenEvent[] = [];
  for (let t = 0; t < ms; t += 16) all.push(...g.step(16));
  return all;
}

describe('the garden', () => {
  it('can always be picked clean, has no dead ends, and is the same on both sides', () => {
    for (let seed = 0; seed < 300; seed++) {
      const g = makeGarden(seed);
      const steps = stepsFrom(g, [MOM_START]);
      const things = [...g.berries, ...g.buckets];
      for (const c of things) expect(steps[at(c)], `seed ${seed}`).toBeLessThan(Infinity);
      expect(g.buckets.length).toBe(4);
      expect(new Set(things.map(at)).size).toBe(68);
      for (let y = 0; y < ROWS; y++) {
        expect([...g.ground[y]!].reverse()).toEqual(g.ground[y]);
        for (let x = 0; x < COLS; x++) {
          if (g.ground[y]![x] !== 'path') continue;
          const out = ways.filter((w) => g.ground[beside({ x, y }, w).y]?.[beside({ x, y }, w).x] === 'path');
          expect(out.length, `seed ${seed}: ${x},${y}`).toBeGreaterThan(1);
        }
      }
      // the blanket is only reached from above, through the gates
      for (let x = BLANKET.left; x <= BLANKET.right; x++) {
        expect(g.ground[BLANKET.y]![x]).toBe('blanket');
        expect(g.ground[BLANKET.y - 1]![x]).toBe('gate');
        expect(g.ground[BLANKET.y - 2]![x]).toBe('path');
        expect(g.ground[BLANKET.y + 1]![x]).toBe('hedge');
      }
      for (const x of [BLANKET.left - 1, BLANKET.right + 1]) expect(g.ground[BLANKET.y]![x]).toBe('hedge');
    }
  });

  it('is a new one for every seed, and the same one for the same seed', () => {
    expect(makeGarden(5)).toEqual(makeGarden(5));
    expect(makeGarden(5).ground).not.toEqual(makeGarden(6).ground);
  });
});

describe('running', () => {
  it('counts 3, 2, 1, and someone steered early is off at once', () => {
    const g = new GardenGame(['mom'], 1);
    expect(g.count).toBe(3);
    g.steer(0, 'left'); // the lane Mom starts in is always open to both sides
    expect(run(g, READY_MS - 50).map((e) => e.kind)).toEqual(['count', 'count']);
    expect(spot(g.mom)).toEqual(MOM_START);
    run(g, 250);
    expect(spot(g.mom).x).toBeLessThan(MOM_START.x);
  });

  it('keeps going until a hedge stops her, picking berries on the way', () => {
    const g = playing(['mom']);
    g.steer(0, 'right');
    const events = run(g, 4000);
    const next = beside(g.mom.cell, 'right');
    expect(g.garden.ground[next.y]![next.x]).toBe('hedge');
    expect(g.mom.along).toBe(0);
    expect(g.total - g.left).toBeGreaterThan(0);
    expect(events.filter((e) => e.kind === 'berry').length).toBe(g.total - g.left);
  });

  it('turns around between two cells, and a turn into a hedge never stops her', () => {
    const g = playing(['mom']);
    g.steer(0, 'right');
    run(g, 100);
    const { x } = spot(g.mom);
    g.steer(0, 'left');
    run(g, 50);
    expect(spot(g.mom).x).toBeLessThan(x);
    g.steer(0, 'down'); // the bottom row: always hedge below
    run(g, 300);
    expect(g.mom.cell.x).toBeLessThan(MOM_START.x);
  });

  it('keeps everyone off the hedges, and Mom off the blanket, whatever is pressed', () => {
    for (const roles of [['mom', 'friend1'], ['twin1', 'twin2'], []] as Who[][]) {
      const g = new GardenGame(roles, 3);
      for (let i = 0; i < 900; i++) {
        if (g.phase === 'over') g.again(i);
        g.steer(i % 2, ways[(i * 7) % 4]!);
        g.step(48);
        expect(g.garden.ground[g.mom.cell.y]![g.mom.cell.x]).toBe('path');
        for (const c of g.chasers) expect(g.garden.ground[c.cell.y]![c.cell.x]).not.toBe('hedge');
      }
    }
  });
});

describe('holding a direction', () => {
  it('sends a player off again after a group hug, but never undoes a newer turn', () => {
    const g = playing(['mom'], 5);
    g.steer(0, 'left');
    g.hold(0, 'right');
    expect(g.mom.want).toBe('left');
    put(g, 0, g.mom.cell);
    expect(run(g, 16)).toContainEqual({ kind: 'hug', who: 'twin1' });
    g.hold(0, 'right'); // not during the hug itself
    run(g, HUG_MS);
    expect(g.phase).toBe('ready');
    expect(g.mom.want).toBeUndefined();
    g.hold(0, 'right');
    run(g, READY_MS + 200);
    expect(g.mom.way).toBe('right');
  });
});

describe('the chasers', () => {
  it('are all five there, whoever the players are, and the friends leave the blanket one after another', () => {
    for (const roles of [['mom'], ['twin1'], ['friend3', 'mom']] as Who[][]) {
      const g = new GardenGame(roles, 4);
      expect(g.chasers.map((c) => c.who)).toEqual([...CHASERS]);
      expect([g.mom, ...g.chasers].filter((r) => r.player !== undefined).map((r) => r.who).sort()).toEqual([...roles].sort());
      run(g, READY_MS + 1500);
      expect(g.chasers.filter((c) => c.player === undefined && c.mode === 'chasing').length).toBe(1);
    }
  });

  it('hug Mom, then everyone goes back to their places and the picked berries stay picked', () => {
    const g = playing(['mom']);
    g.steer(0, 'right');
    run(g, 700);
    const left = g.left;
    expect(left).toBeLessThan(g.total);
    put(g, 2, g.mom.cell);
    expect(run(g, 16)).toContainEqual({ kind: 'hug', who: 'friend1' });
    expect(g.phase).toBe('hug');
    expect(g.hugs).toBe(1);
    run(g, HUG_MS + 32);
    expect(g.phase).toBe('ready');
    expect(g.mom.cell).toEqual(MOM_START);
    expect(g.chasers.every((c) => c.cell.y === BLANKET.y)).toBe(true);
    expect(g.left).toBe(left);
  });

  it('win with the third hug; the next garden is harder only if that was the players', () => {
    for (const [roles, level] of [[['twin1'], 2], [['twin1', 'friend2'], 2], [['mom'], 1], [['mom', 'twin1'], 1]] as [Who[], number][]) {
      const g = playing(roles);
      g.hugs = HUGS - 1;
      put(g, 4, g.mom.cell);
      const events = run(g, HUG_MS + 64);
      expect(events).toContainEqual({ kind: 'over', won: false });
      expect(g.playersWon).toBe(level === 2);
      expect(roundMessage(g, 'Mom')).toMatch(/^3 big hugs! Mom shares her \d+ berr(y|ies) with everyone!$/);
      g.again(2);
      expect(g.level, roles.join()).toBe(level);
      expect(g.hugs).toBe(0);
      expect(g.left).toBe(g.total);
    }
  });

  it('get bubbles at bath time instead of a hug, and dry off on the blanket', () => {
    const g = playing(['mom', 'twin2']);
    g.mom.cell = { ...g.garden.buckets[0]! };
    put(g, 3, g.garden.berries[g.garden.berries.length - 1]!);
    expect(g.step(16)).toContainEqual({ kind: 'bath', cell: g.garden.buckets[0] });
    put(g, 0, g.mom.cell); // a friend the game plays
    put(g, 1, g.mom.cell); // and player 2
    const events = g.step(16);
    expect(events).toContainEqual({ kind: 'bubbles', who: 'twin1' });
    expect(events).toContainEqual({ kind: 'bubbles', who: 'twin2' });
    expect(g.hugs).toBe(0);
    expect(g.bubbled).toBe(2);
    for (const i of [0, 1]) g.chasers[i]!.rest = 0;
    expect(g.chasers[1]!).toMatchObject({ mode: 'home', bubbly: true });
    run(g, BATH_MS - 1000);
    // the player is back in the game already; the friend waits until the soap is gone
    expect(g.chasers[1]!).toMatchObject({ mode: 'chasing', bubbly: false });
    expect(g.chasers[0]!).toMatchObject({ mode: 'waiting', bubbly: true });
    expect(run(g, 1100).map((e) => e.kind)).toContain('bath-over');
    expect(g.chasers[0]!.bubbly).toBe(false);
  });
});

describe('the kinds of garden', () => {
  const ids = (g: GardenGame, rounds: number, momWins: boolean) => Array.from({ length: rounds }, (_, i) => {
    const id = g.theme.id;
    Object.assign(g, { phase: 'over', momWon: momWins });
    g.again(i);
    return id;
  });

  it('change with every garden the players win, and come around again', () => {
    expect(ids(new GardenGame(['mom'], 1), 5, true)).toEqual(['strawberry', 'pumpkin', 'snow', 'night', 'strawberry']);
    expect(ids(new GardenGame(['mom'], 1), 3, false)).toEqual(['strawberry', 'strawberry', 'strawberry']);
  });

  it('change every round when the players are on different sides', () => {
    expect(ids(new GardenGame(['mom', 'twin2'], 1), 4, false)).toEqual(['strawberry', 'pumpkin', 'snow', 'night']);
  });

  it('are counted for the best score: only the ones won, and none when the players are on different sides', () => {
    const g = new GardenGame(['twin1', 'twin2'], 1);
    Object.assign(g, { phase: 'over', momWon: false });
    expect(g.gardensWon).toBe(1);
    g.again(1);
    Object.assign(g, { phase: 'over', momWon: true });
    expect(g.gardensWon).toBe(1);
    expect(new GardenGame(['mom', 'twin2'], 1).gardensWon).toBeUndefined();
  });

  it('have their own words at the end', () => {
    const g = new GardenGame(['mom'], 1);
    const ends = THEMES.map(() => {
      Object.assign(g, { phase: 'over', momWon: true });
      const words = roundMessage(g, 'Mom');
      g.again(1);
      return words;
    });
    expect(ends).toEqual([
      'Mom picked every berry! She made strawberry shortcake for everyone!',
      'Mom picked every pumpkin! She made pumpkin pie for everyone!',
      'Mom found every candy cane! She made hot cocoa for everyone!',
      'Mom caught every firefly! Then she let them all fly free!',
    ]);
  });
});

describe('Mom', () => {
  it('has won when every berry is picked', () => {
    const g = playing(['mom']);
    for (let t = 0; t < 240_000 && g.phase === 'playing'; t += 33) {
      const steps = stepsFrom(g.garden, g.garden.berries.filter((b) => g.hasBerry(b)));
      const w = ways.find((x) => steps[at(beside(g.mom.cell, x))]! < steps[at(g.mom.cell)]!);
      if (w) g.steer(0, w);
      g.step(33);
    }
    expect(g.phase).toBe('over');
    expect(g.momWon).toBe(true);
    expect(g.playersWon).toBe(true);
    expect(roundMessage(g, 'Mom')).toBe('Mom picked every berry! She made strawberry shortcake for everyone!');
  });

  it('can be caught when the game plays her, but not always, and a round is never long', () => {
    let won = 0;
    for (let seed = 0; seed < 12; seed++) {
      const g = new GardenGame([], seed);
      let t = 0;
      for (; g.phase !== 'over'; t += 33) g.step(33);
      expect(t, `seed ${seed}`).toBeLessThan(240_000);
      if (g.momWon) won += 1;
    }
    expect(won).toBeGreaterThan(0);
    expect(won).toBeLessThan(12);
  });
});

describe('easy, medium and hard', () => {
  /** How a simple player does in the first garden, over many: how often she wins, and the berries nobody picked. A twin runs straight at Mom, and Mom goes for the nearest berry with nobody near it. */
  const played = (role: Who, d: (typeof DIFFICULTIES)[number]) => {
    let won = 0;
    let left = 0;
    for (let seed = 0; seed < 8; seed++) {
      const g = new GardenGame([role], seed, d);
      for (let t = 0; g.phase !== 'over'; t += 33) {
        if (g.phase === 'playing' && t % (role === 'mom' ? 132 : 264) === 0) {
          const me = role === 'mom' ? g.mom : g.chasers.find((c) => c.player === 0)!;
          const steps = stepsFrom(g.garden, role === 'mom' ? g.garden.berries.filter((b) => g.hasBerry(b)) : [g.mom.cell]);
          const near = role === 'mom' ? g.chasers.filter((c) => c.mode === 'chasing').map((c) => stepsFrom(g.garden, [c.cell])) : [];
          const cost = (w: Way) => {
            const n = at(beside(me.cell, w));
            return (steps[n] ?? Infinity) + near.reduce((sum, s) => sum + Math.max(0, 7 - (s[n] ?? 7)) ** 2 * 2, 0);
          };
          const best = ways.reduce((a, b) => (cost(b) < cost(a) ? b : a));
          if (cost(best) < Infinity) g.steer(0, best);
        }
        g.step(33);
      }
      if (g.playersWon) won++;
      left += g.garden.berries.filter((b) => g.hasBerry(b)).length;
    }
    return { won, left };
  };

  it('the same player wins more on easy than on hard as a twin', () => {
    expect(played('twin1', 'easy').won).toBeGreaterThan(played('twin1', 'hard').won);
  });

  it('the same player picks more on easy than on hard as Mom', () => {
    expect(played('mom', 'easy').left).toBeLessThan(played('mom', 'hard').left);
  });

  it('change nothing when there is a player on each side, so it stays fair', () => {
    const play = (d: (typeof DIFFICULTIES)[number]) => {
      const g = new GardenGame(['mom', 'twin1'], 4, d);
      run(g, 20_000);
      return JSON.stringify([g.mom, g.chasers, g.hugs]);
    };
    expect(play('easy')).toBe(play('medium'));
    expect(play('hard')).toBe(play('medium'));
  });

  it('start over at the first garden when the next one is on another', () => {
    const g = playing(['twin1']);
    g.level = 3;
    g.again(2, 'hard');
    expect([g.difficulty, g.level]).toEqual(['hard', 1]);
  });
});

describe('picking who to be', () => {
  it('starts each player on her own twin, or on who she was last time', () => {
    expect(new GardenPicks(2, []).at).toEqual(['twin1', 'twin2']);
    expect(new GardenPicks(1, ['friend3']).at).toEqual(['friend3']);
  });

  it('lets anyone be Mom, but only one: the first to pick her', () => {
    const p = new GardenPicks(2, []);
    p.move(0, -1);
    p.move(1, -1);
    p.move(1, -1);
    expect(p.at).toEqual(['mom', 'mom']);
    expect(p.pick(1)).toBe(true);
    expect(p.takenBy('mom')).toBe(1);
    expect(p.at[0]).not.toBe('mom'); // her marker moved on
    expect(p.pick(0, 'mom')).toBe(false);
    expect(p.done).toBe(false);
    expect(p.next).toBe(0);
    p.move(1, 1); // already picked: nothing moves
    expect(p.at[1]).toBe('mom');
    expect(p.pick(0, 'friend1')).toBe(true);
    expect(p.done).toBe(true);
    expect(p.picked).toEqual(['friend1', 'mom']);
  });

  it('goes around everyone, and never lands on someone taken', () => {
    const p = new GardenPicks(2, []);
    p.pick(1, 'friend1');
    const seen = new Set<Who>();
    for (let i = 0; i < 12; i++) {
      seen.add(p.at[0]!);
      p.move(0, 1);
    }
    expect([...seen].sort()).toEqual(EVERYONE.filter((w) => w !== 'friend1').sort());
  });
});

describe('steering', () => {
  it('gives one player every key and splits the keyboard for two', () => {
    expect(gardenKey({ key: 'a', code: 'KeyA' }, 1)).toEqual({ player: 0, do: 'left' });
    expect(gardenKey({ key: 'ArrowUp', code: 'ArrowUp' }, 1)).toEqual({ player: 0, do: 'up' });
    expect(gardenKey({ key: ' ', code: 'Space' }, 1)).toEqual({ player: 0, do: 'pick' });
    expect(gardenKey({ key: 's', code: 'KeyS' }, 2)).toEqual({ player: 0, do: 'down' });
    expect(gardenKey({ key: 'ArrowRight', code: 'ArrowRight' }, 2)).toEqual({ player: 1, do: 'right' });
    expect(gardenKey({ key: 'Enter', code: 'Enter' }, 2)).toEqual({ player: 1, do: 'pick' });
    expect(gardenKey({ key: 'Escape', code: 'Escape' }, 2)).toBe('quit');
    expect(gardenKey({ key: 'x', code: 'KeyX' }, 1)).toBeUndefined();
  });

  it('reads a stick or a swipe by its longer side', () => {
    expect(wayOf(0.2, 0.3, 0.5)).toBeUndefined();
    expect(wayOf(-0.9, 0.3, 0.5)).toBe('left');
    expect(wayOf(4, 20, 14)).toBe('down');
    expect(wayOf(4, -20, 14)).toBe('up');
  });
});
