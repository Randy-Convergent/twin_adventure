import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, type Difficulty } from '../../src/services/difficulty';
import {
  BUMPS, CatTreeGame, COUNT_MS, H, HOP, ROOMS, ROWS, RUN, SAFE_MS, TALL, TOP_ROW, TOYS, TREAT_MS, W, WINDUP_MS, roomFor, shelfAt, speedUp, steerOf, throwMs, touches, toysFor, treeFor, treeKey, treeMessage,
  type Climber, type Shelf, type Toy, type TreeEvent,
} from '../../src/services/cat-tree';

const LEVELS = [1, 2, 3, 4, 5, 6];
const FRAME = 1000 / 60;

/** A game that is past its countdown. */
function playing(players: 1 | 2 = 1, level = 1, seed = 3): CatTreeGame {
  const g = new CatTreeGame(players, seed, level);
  for (let i = 0; g.phase === 'count' && i < 1000; i++) g.step(FRAME);
  expect(g.phase).toBe('playing');
  return g;
}
/** Play for a while, holding the controls. */
function run(g: CatTreeGame, ms: number): TreeEvent[] {
  const out: TreeEvent[] = [];
  for (let t = 0; t < ms; t += FRAME) out.push(...g.step(FRAME));
  return out;
}
/** Nothing gets thrown. */
const quiet = (g: CatTreeGame) => {
  g.next = 1e9;
  g.toys = [];
  g.bells = [];
  return g;
};
const put = (g: CatTreeGame, x: number, row: number, player = 0): Climber => Object.assign(g.climbers[player]!, { x, y: ROWS[row]!, row, mood: 'stand' as const, vy: 0, safe: 0, tumble: 0 });
const toy = (kind: Toy['kind'], x: number, row: number): Toy => ({ id: 99, kind, x, y: ROWS[row]! - TOYS[kind].size, row, dir: 1, vy: 0, gone: 0, time: 0, shelf: undefined });

describe('the trees', () => {
  it('have every shelf inside the room, and every post between two shelves', () => {
    for (const level of LEVELS) {
      const t = treeFor(level);
      for (const s of t.shelves) {
        expect(s.left).toBeGreaterThanOrEqual(0);
        expect(s.right).toBeLessThanOrEqual(W);
        expect(s.right - s.left).toBeGreaterThan(60);
      }
      for (const p of t.posts) {
        expect(shelfAt(t, p.row, p.x), `tree ${level}: the bottom of the post at ${p.x}, row ${p.row}`).toBeDefined();
        expect(shelfAt(t, p.row + 1, p.x), `tree ${level}: the top of the post at ${p.x}, row ${p.row}`).toBeDefined();
      }
      for (const s of [...t.treats, ...t.bells]) expect(shelfAt(t, s.row, s.x)).toBeDefined();
      expect(shelfAt(t, TOP_ROW, t.stormy)).toBeDefined();
      expect(ROWS[0]).toBeLessThan(H);
    }
  });

  it('have a way up from the floor to Stormy, to every bell and to every treat', () => {
    for (const level of LEVELS) {
      const t = treeFor(level);
      const seen = new Set([shelfAt(t, 0, W / 2)!]);
      for (let grew = true; grew;) {
        grew = false;
        for (const p of t.posts) {
          const from = shelfAt(t, p.row, p.x)!;
          const to = shelfAt(t, p.row + 1, p.x)!;
          if (seen.has(from) && !seen.has(to)) {
            seen.add(to);
            grew = true;
          }
        }
      }
      expect(seen.has(shelfAt(t, TOP_ROW, t.stormy)!), `tree ${level}`).toBe(true);
      for (const s of [...t.treats, ...t.bells]) expect(seen.has(shelfAt(t, s.row, s.x)!), `tree ${level}, row ${s.row}`).toBe(true);
    }
  });

  it('change: other shelves, another room, more toys, and faster, but never too fast', () => {
    expect(treeFor(2)).not.toEqual(treeFor(1));
    expect(treeFor(4)).not.toEqual(treeFor(1));
    expect(treeFor(7)).toEqual(treeFor(1));
    expect(new Set([1, 2, 3, 4].map(roomFor)).size).toBe(ROOMS.length);
    expect(toysFor(1)).toEqual(['yarn']);
    expect(toysFor(2)).toEqual(['yarn', 'ball']);
    expect(toysFor(3)).toEqual(['yarn', 'ball', 'mouse']);
    expect(throwMs(2)).toBeLessThan(throwMs(1));
    expect(throwMs(50)).toBe(throwMs(51));
    expect(speedUp(50)).toBe(speedUp(51));
  });

  it('let every toy find its own way down and out of the room', () => {
    for (const level of LEVELS) {
      for (const kind of toysFor(9)) {
        const g = playing(1, level);
        put(g, W / 2, TOP_ROW).mood = 'top'; // out of the way
        g.next = 0;
        g.holding = kind;
        run(g, FRAME * 2);
        expect(g.toys).toHaveLength(1);
        g.next = 1e9;
        const rows = new Set<number>();
        for (let t = 0; t < 45_000 && g.toys.length; t += FRAME) {
          g.step(FRAME);
          for (const x of g.toys) if (x.shelf) rows.add(x.row);
        }
        expect(g.toys, `a ${kind} on tree ${level}`).toHaveLength(0);
        expect([...rows].sort(), `a ${kind} on tree ${level}`).toEqual([0, 1, 2, 3, 4]);
      }
    }
  });
});

describe('climbing', () => {
  it('counts 3, 2, 1, go, and nobody moves before that', () => {
    const g = new CatTreeGame(1);
    g.steer(0, 1, 0);
    const x = g.climbers[0]!.x;
    const seen = run(g, COUNT_MS * 3 - 50);
    expect(seen).toEqual([{ kind: 'count', n: 3 }, { kind: 'count', n: 2 }, { kind: 'count', n: 1 }]);
    expect(g.climbers[0]!.x).toBe(x);
    expect(run(g, 100)).toContainEqual({ kind: 'go' });
    // a stick held since before the start works at once
    run(g, 200);
    expect(g.climbers[0]!.x).toBeGreaterThan(x);
  });

  it('goes up a post, and down again, but only next to one', () => {
    const g = quiet(playing());
    const post = g.tree.posts.find((p) => p.row === 0)!;
    const c = put(g, post.x + 40, 0);
    g.steer(0, 0, -1);
    run(g, 300);
    expect(c.mood).toBe('stand');
    put(g, post.x + 6, 0);
    run(g, 300);
    expect(c).toMatchObject({ mood: 'climb', x: post.x });
    run(g, 1000);
    expect(c).toMatchObject({ mood: 'stand', row: 1, y: ROWS[1] });
    g.steer(0, 0, 1);
    run(g, 1500);
    expect(c).toMatchObject({ mood: 'stand', row: 0, y: ROWS[0] });
  });

  it('jumps and lands where she was, higher than a toy but lower than the next shelf', () => {
    const g = quiet(playing());
    const c = put(g, 100, 1);
    g.jump(0);
    let top: number = ROWS[1];
    for (let i = 0; i < 60; i++) {
      g.step(FRAME);
      top = Math.min(top, c.y);
    }
    const height = ROWS[1] - top;
    expect(height).toBeGreaterThan(TOYS.yarn.size * 2 + 6);
    expect(height).toBeLessThan(ROWS[1] - ROWS[2]);
    expect(c).toMatchObject({ mood: 'stand', y: ROWS[1] });
  });

  it('walks off the end of a shelf and lands on the one below, unhurt', () => {
    const g = quiet(playing());
    const c = put(g, 160, 2);
    g.steer(0, 1, 0);
    const seen = run(g, 900);
    expect(c.row).toBe(1);
    expect(c.y).toBe(ROWS[1]);
    expect(seen.some((e) => e.kind === 'bump')).toBe(false);
  });

  it('stays in the room', () => {
    const g = quiet(playing());
    const c = put(g, 20, 0);
    g.steer(0, -1, 0);
    run(g, 2000);
    expect(c.x).toBe(8);
  });
});

describe('toys', () => {
  it('bump a climber into a silly tumble to the shelf below, once, and then she is safe for a moment', () => {
    const g = quiet(playing());
    const c = put(g, 100, 3);
    g.toys = [toy('yarn', 100, 3), toy('yarn', 101, 3)];
    const seen = run(g, 100);
    expect(seen.filter((e) => e.kind === 'bump')).toHaveLength(1);
    expect(c.mood).toBe('tumble');
    expect(g.bumpsLeft).toBe(BUMPS[1] - 1);
    g.toys = [];
    run(g, 1000);
    expect(c).toMatchObject({ mood: 'stand', row: 2, y: ROWS[2] });
    expect(c.safe).toBeGreaterThan(0);
    g.toys = [toy('yarn', c.x, 2)];
    expect(run(g, 50).some((e) => e.kind === 'bump')).toBe(false);
    g.toys = [];
    run(g, SAFE_MS);
    g.toys = [toy('yarn', c.x, 2)];
    expect(run(g, 50).some((e) => e.kind === 'bump')).toBe(true);
  });

  it('knock her off a post to the shelf the post stands on', () => {
    const g = quiet(playing());
    const post = g.tree.posts.find((p) => p.row === 1)!;
    const c = Object.assign(put(g, post.x, 1), { mood: 'climb' as const, post, y: ROWS[1] - 25 });
    g.toys = [toy('yarn', post.x, 1)];
    g.toys[0]!.y = c.y - 5;
    run(g, 50);
    expect(c.mood).toBe('tumble');
    run(g, 1200);
    expect(c).toMatchObject({ row: 1, y: ROWS[1] });
  });

  it('only sit her down on the floor', () => {
    const g = quiet(playing());
    const c = put(g, 100, 0);
    g.toys = [toy('yarn', 100, 0)];
    run(g, 1200);
    expect(c).toMatchObject({ mood: 'stand', row: 0, y: ROWS[0] });
    expect(g.bumps).toBe(1);
  });

  it('can be hopped over: the yarn and the mouse from the ground', () => {
    for (const kind of ['yarn', 'mouse'] as const) {
      const g = quiet(playing(1, 9)); // as fast as they get
      const c = put(g, 196, 0);
      g.toys = [toy(kind, 120, 0)];
      const reach = TOYS[kind].speed * speedUp(9) * 0.31; // so it passes under the top of the jump
      let bumped = false;
      let jumped = false;
      for (let i = 0; i < 240; i++) {
        const t = g.toys[0];
        if (t?.shelf && !jumped && c.x - t.x < reach) {
          g.jump(0);
          jumped = true;
        }
        bumped ||= g.step(FRAME).some((e) => e.kind === 'bump');
      }
      expect(jumped, kind).toBe(true);
      expect(bumped, kind).toBe(false);
    }
  });

  it('a bouncy ball goes right over her at the top of its hop, but not when it is low', () => {
    const c = { x: 50, y: ROWS[0], mood: 'stand' as const };
    const high = ROWS[0] - TOYS.ball.size - HOP;
    expect(touches(c, { kind: 'ball', x: 50, y: high })).toBe(false);
    expect(touches(c, { kind: 'ball', x: 50, y: ROWS[0] - TOYS.ball.size })).toBe(true);
    expect(HOP).toBeGreaterThan(TALL);
  });

  it('come after Stormy has wiggled, on time, and stop while she eats a treat', () => {
    const g = playing();
    put(g, 196, 0);
    while (!g.windup) g.step(FRAME);
    expect(g.toys).toHaveLength(0);
    expect(run(g, WINDUP_MS + 50)).toContainEqual({ kind: 'throw', toy: 'yarn' });
    g.toys = [];
    const treat = g.treats[0]!;
    const c = put(g, treat.x, treat.row);
    const seen = run(g, 50);
    expect(seen).toContainEqual({ kind: 'treat', spot: treat });
    expect(g.treats).toHaveLength(0);
    c.safe = 1e9;
    expect(run(g, TREAT_MS - 100).some((e) => e.kind === 'throw')).toBe(false);
    expect(run(g, 6000).some((e) => e.kind === 'throw')).toBe(true);
  });
});

describe('the bells', () => {
  it('open the way to Stormy: the last rope is there once every bell is found, by either climber', () => {
    const g = playing(2);
    g.next = 1e9;
    const post = g.tree.posts.find((p) => p.row === TOP_ROW - 1)!;
    const c = put(g, post.x, TOP_ROW - 1);
    g.steer(0, 0, -1);
    run(g, 500);
    expect(c.mood).toBe('stand');
    g.steer(0, 0, 0);
    g.tree.bells.forEach((spot, i) => {
      put(g, spot.x, spot.row, i % 2);
      expect(run(g, 50)).toContainEqual({ kind: 'bell', spot, left: g.tree.bells.length - 1 - i });
    });
    put(g, post.x, TOP_ROW - 1);
    g.steer(0, 0, -1);
    run(g, 500);
    expect(c.mood).toBe('climb');
    // and they are all back on the next tree
    g.again();
    expect(g.bells).toHaveLength(g.tree.bells.length);
  });
});

describe('the end of a tree', () => {
  /** One climb of the last post, from the shelf under Stormy. */
  const goUp = (g: CatTreeGame, player: number) => {
    const post = g.tree.posts.find((p) => p.row === TOP_ROW - 1)!;
    put(g, post.x, TOP_ROW - 1, player);
    g.steer(player, 0, -1);
    return run(g, 1200);
  };

  it('is petting Stormy, and the next tree is a new one', () => {
    const g = quiet(playing());
    expect(goUp(g, 0)).toEqual([{ kind: 'top', player: 0 }, { kind: 'over', won: true }]);
    expect(g).toMatchObject({ phase: 'over', won: true, streak: 1 });
    g.again();
    expect(g).toMatchObject({ phase: 'count', level: 2, streak: 1, bumps: 0, room: roomFor(2) });
    expect(g.tree).toEqual(treeFor(2));
    expect(g.climbers[0]).toMatchObject({ row: 0, mood: 'stand' });
  });

  it('comes when both are at the top, and one up there makes Stormy throw less', () => {
    const g = quiet(playing(2));
    expect(goUp(g, 1)).toEqual([{ kind: 'top', player: 1 }]);
    expect(g.phase).toBe('playing');
    g.next = 0;
    g.step(FRAME);
    expect(g.next).toBeGreaterThan(throwMs(1) * 1.4);
    quiet(g);
    // nothing bumps the one who is petting Stormy
    g.toys = [toy('yarn', g.climbers[1]!.x, TOP_ROW)];
    expect(run(g, 50)).toEqual([]);
    quiet(g);
    expect(goUp(g, 0)).toEqual([{ kind: 'top', player: 0 }, { kind: 'over', won: true }]);
  });

  it('is a win for Stormy after too many bumps: the same tree again, and the row starts over', () => {
    const g = quiet(playing());
    goUp(g, 0);
    g.again();
    while (g.phase === 'count') g.step(FRAME);
    quiet(g);
    let seen: TreeEvent[] = [];
    for (let i = 0; i < BUMPS[1]; i++) {
      expect(g.phase).toBe('playing');
      put(g, 100, 0);
      g.toys = [toy('yarn', 100, 0)];
      seen = run(g, 50);
    }
    expect(seen).toContainEqual({ kind: 'over', won: false });
    expect(g.streak).toBe(1); // still there for the best score
    g.again();
    expect(g).toMatchObject({ level: 2, streak: 0, bumps: 0, phase: 'count' });
  });

  it('two climbers share more bumps than one has', () => {
    expect(BUMPS[2]).toBeGreaterThan(BUMPS[1]);
    expect(BUMPS[2]).toBeLessThan(BUMPS[1] * 2);
  });

  it('has something nice to say, whoever wins', () => {
    expect(treeMessage({ won: true, bumps: 2, players: 1 }, 'Stormy')).toBe('You made it to the top! Stormy purrs and purrs.');
    expect(treeMessage({ won: true, bumps: 2, players: 2 }, 'Stormy')).toContain('both');
    expect(treeMessage({ won: true, bumps: 0, players: 1 }, 'Stormy')).toContain('Not one bump');
    expect(treeMessage({ won: false, bumps: 5, players: 1 }, 'Stormy')).toContain('Stormy wins');
  });
});

/**
 * A simple player: she takes the shortest way up, hops over what comes close, and waits under a post
 * while something rolls near its top. She reacts late and only looks around now and then, like a person.
 */
function bot(g: CatTreeGame, player: number, slow: number): () => void {
  let nextLook = 0;
  let clock = 0;
  return () => {
    clock += FRAME;
    const c = g.climbers[player]!;
    if (clock < nextLook || c.mood === 'top') return;
    nextLook = clock + slow;
    const to = route(g, c);
    if (!to) return;
    const near = g.toys.filter((t) => Math.abs(t.y + TOYS[t.kind].size - c.y) < 48 && Math.abs(t.x - c.x) < 34 && (t.x - c.x) * t.dir <= 6);
    const busy = g.toys.some((t) => Math.abs(t.y - ROWS[to.way === 'up' ? c.row + 1 : c.row - 1]!) < 40 && Math.abs(t.x - to.x) < 60);
    if (c.mood === 'climb') return;
    if (near.length && c.mood === 'stand') g.jump(player);
    const dx = to.x - c.x;
    if (to.way === 'along' || Math.abs(dx) > 7) g.steer(player, dx, 0);
    else g.steer(player, 0, busy ? 0 : to.way === 'up' ? -1 : 1);
  };
}
/** The next post on the shortest way to a bell (or to Stormy, once they are all found), and which way along it. Both ends of a shelf are ways down too. */
function route(g: CatTreeGame, c: Climber): { x: number; row: number; way: 'up' | 'down' | 'along' } | undefined {
  if (c.mood === 'climb') return { ...c.post!, way: c.post!.row >= c.row ? 'up' : 'down' };
  const t = g.tree;
  const here = shelfAt(t, c.row, c.x, 4);
  const other = g.climbers.find((o) => o !== c);
  const goal = (s: Shelf) => (g.bells.length ? g.bells.filter((b) => shelfAt(t, b.row, b.x) === s) : s.row === TOP_ROW ? [{ x: t.stormy, row: TOP_ROW }] : []);
  const queue: { at: Shelf; first?: ReturnType<typeof route> }[] = here ? [{ at: here }] : [];
  const seen = new Set<Shelf | undefined>([here]);
  for (const q of queue) {
    // with two climbing, each starts with the bells on her own side
    const found = goal(q.at).sort((a, b) => Math.abs(a.x - c.x) - Math.abs(b.x - c.x));
    if (found.length && !(other && g.bells.length > 1 && !q.first && Math.abs(found[0]!.x - other.x) < 10)) return q.first ?? { ...found[0]!, way: 'along' };
    for (const p of [...g.posts].sort((a, b) => Math.abs(a.x - c.x) - Math.abs(b.x - c.x))) {
      for (const way of ['up', 'down'] as const) {
        const from = shelfAt(t, way === 'up' ? p.row : p.row + 1, p.x);
        const to = shelfAt(t, way === 'up' ? p.row + 1 : p.row, p.x)!;
        if (from !== q.at || seen.has(to)) continue;
        seen.add(to);
        queue.push({ at: to, first: q.first ?? { ...p, way } });
      }
    }
  }
  return undefined;
}

describe('is the climb fair?', () => {
  const play = (players: 1 | 2, level: number, seed: number, d: Difficulty = 'medium') => {
    const g = playing(players, level, seed);
    g.difficulty = d;
    const bots = g.climbers.map((_, i) => bot(g, i, 150));
    let ms = 0;
    for (; g.phase === 'playing' && ms < 180_000; ms += FRAME) {
      for (const b of bots) b();
      g.step(FRAME);
    }
    return { won: g.won, bumps: g.bumps, seconds: ms / 1000 };
  };

  it('the first tree can be climbed on every level, with fewer bumps on easy than on hard', () => {
    const games = (d: Difficulty) => Array.from({ length: 8 }, (_, seed) => play(1, 1, seed + 1, d));
    for (const d of DIFFICULTIES) expect(games(d).filter((g) => g.won).length, d).toBeGreaterThanOrEqual(6);
    const bumps = (d: Difficulty) => games(d).reduce((sum, g) => sum + g.bumps, 0);
    expect(bumps('easy')).toBeLessThan(bumps('hard'));
  });

  it('a simple player gets to the top of the first trees most of the time, alone or as a pair', () => {
    for (const players of [1, 2] as const) {
      for (const level of [1, 2, 3]) {
        const games = Array.from({ length: 8 }, (_, seed) => play(players, level, seed + 1));
        expect(games.filter((g) => g.won).length, `${players} on tree ${level}: ${JSON.stringify(games)}`).toBeGreaterThanOrEqual(6);
      }
    }
  });
});

describe('easy, medium and hard', () => {
  it('change the bumps, and another one starts over at the first tree', () => {
    const bumps = (d: Difficulty) => [1, 2].map((n) => new CatTreeGame(n as 1 | 2, 1, 1, d).maxBumps);
    for (const i of [0, 1]) {
      expect(bumps('easy')[i]).toBeGreaterThan(bumps('medium')[i]!);
      expect(bumps('hard')[i]).toBeLessThan(bumps('medium')[i]!);
    }
    const g = playing(1, 4);
    g.streak = 3;
    g.again('hard');
    expect([g.difficulty, g.level, g.streak, g.bumpsLeft]).toEqual(['hard', 1, 0, g.maxBumps]);
  });
});

describe('controls', () => {
  it('reads the keyboard, split in two for two players', () => {
    const key = (code: string, key = '') => ({ code, key });
    expect(treeKey(key('ArrowUp'), 1)).toEqual({ player: 0, do: 'up' });
    expect(treeKey(key('Space', ' '), 1)).toEqual({ player: 0, do: 'jump' });
    expect(treeKey(key('KeyE', 'e'), 1)).toEqual({ player: 0, do: 'jump' });
    expect(treeKey(key('KeyW', 'w'), 2)).toEqual({ player: 0, do: 'up' });
    expect(treeKey(key('ArrowLeft'), 2)).toEqual({ player: 1, do: 'left' });
    expect(treeKey(key('Enter', 'Enter'), 2)).toEqual({ player: 1, do: 'jump' });
    expect(treeKey(key('Escape', 'Escape'), 1)).toBe('quit');
    expect(treeKey(key('KeyZ', 'z'), 1)).toBeUndefined();
  });

  it('turns a stick or a thumb into a way to go, and ignores a small slant', () => {
    expect(steerOf(0.1, 0.2, 0.35)).toEqual({ x: 0, y: 0 });
    expect(steerOf(1, 0.4, 0.35)).toEqual({ x: 1, y: 0 });
    expect(steerOf(-0.8, -0.8, 0.35)).toEqual({ x: -1, y: -1 });
    expect(steerOf(0, 0.9, 0.35)).toEqual({ x: 0, y: 1 });
  });

  it('runs a whole shelf in a few seconds', () => {
    expect(W / RUN).toBeLessThan(6);
  });
});
