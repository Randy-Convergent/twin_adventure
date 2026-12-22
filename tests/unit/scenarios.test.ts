import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import family from '../../content/family.json';
import { SEEN_REACH, alongPath } from '../../src/services/near-miss';
import { questItems } from '../../src/services/quests';
import { findPath, isClear, nearestSpot, reachable, type Grid } from '../../src/services/grid';
import {
  HOME_SPOTS, PETS, SCENARIOS, defaultScenario, propTiles, rememberScenario, scenarioById, scenarioLabel, spotTile, stepScenario,
  type KeyValueStore, type Spot, type TilePos,
} from '../../src/services/scenarios';

class MemoryStore implements KeyValueStore {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
}

describe('lost-pet scenarios', () => {
  it('has Lilly, Stormy and Cubby, each with its own pet, clues and dialogue file', () => {
    expect(SCENARIOS.map((s) => s.pet)).toEqual(['lilly', 'stormy', 'cubby']);
    const icons = SCENARIOS.flatMap((s) => s.clues.map((c) => c.icon));
    expect(new Set(icons).size, 'every clue has its own icon').toBe(icons.length);
    for (const s of SCENARIOS) {
      expect(existsSync(`content/dialogue/find_${s.id}.ink`), s.id).toBe(true);
      expect(s.guide?.pet, `${s.id}: the guide is another pet`).not.toBe(s.pet);
    }
    expect(readFileSync('src/dialogue/stories.ts', 'utf8')).toMatch(/lilly.*stormy.*cubby/s);
  });

  it('offers the next pet each time, starting with Lilly, and remembers it on the device', () => {
    const store = new MemoryStore();
    expect(defaultScenario(store).id).toBe('lilly');
    rememberScenario(store, scenarioById('lilly'));
    expect(defaultScenario(store).id).toBe('stormy');
    rememberScenario(store, scenarioById('cubby'));
    expect(defaultScenario(store).id).toBe('lilly'); // wraps around
    expect(defaultScenario(null).id).toBe('lilly');
    const broken: KeyValueStore = { getItem: () => { throw new Error('private mode'); }, setItem: () => { throw new Error('private mode'); } };
    expect(defaultScenario(broken).id).toBe('lilly');
    expect(() => rememberScenario(broken, SCENARIOS[1]!)).not.toThrow();
  });

  it('steps through the list both ways, wrapping around', () => {
    expect(stepScenario(SCENARIOS[0]!, -1).id).toBe('cubby');
    expect(stepScenario(SCENARIOS[2]!, 1).id).toBe('lilly');
  });

  it('labels the title screen with the scenario number', () => {
    expect(scenarioLabel(scenarioById('stormy'), 'Stormy')).toBe('Scenario 2 of 3: Stormy is lost');
  });

  it('finds the middle of a prop and the tile below it', () => {
    const props = propTiles([
      { name: 'barn_0_0', x: 10, y: 4 }, { name: 'barn_0_4', x: 14, y: 4 }, { name: 'barn_3_2', x: 12, y: 7 }, { name: 'grass', x: 0, y: 0 },
    ]);
    expect(spotTile({ prop: 'barn' }, new Map(), props)).toEqual({ x: 12, y: 8 });
    expect(spotTile({ prop: 'barn', dx: 2 }, new Map(), props)).toEqual({ x: 14, y: 8 });
    expect(spotTile({ marker: 'home', dy: -1 }, new Map([['home', { x: 3, y: 3 }]]), props)).toEqual({ x: 3, y: 2 });
    expect(spotTile({ prop: 'castle' }, new Map(), props)).toBeUndefined();
  });
});

// ------------------------------------------------------------------ on the real map
const map = JSON.parse(readFileSync('public/assets/maps/neighborhood.tmj', 'utf8'));
const W: number = map.width;
const TILE_NAMES: string[] = JSON.parse(readFileSync('tools/art/tile_names.json', 'utf8'));
const first: number = map.tilesets[0].firstgid;
const layer = (name: string): number[] => map.layers.find((l: { name: string }) => l.name === name).data;
const collides = new Set<number>(
  map.tilesets[0].tiles
    .filter((t: { properties?: { name: string; value: boolean }[] }) => t.properties?.some((p) => p.name === 'collides' && p.value))
    .map((t: { id: number }) => t.id + first),
);
const gates = new Set([TILE_NAMES.indexOf('gate') + first, TILE_NAMES.indexOf('gate_v') + first]);
const walk: Grid = {
  width: W, height: map.height,
  open: (x, y) => !collides.has(layer('ground')[y * W + x]!) && !collides.has(layer('solid')[y * W + x]!),
};
const clearGrid: Grid = { ...walk, open: (x, y) => walk.open(x, y) && !gates.has(layer('ground')[y * W + x]!) };
const markers = new Map<string, TilePos>(
  map.layers.find((l: { name: string }) => l.name === 'markers').objects
    .map((o: { name: string; x: number; y: number }) => [o.name, { x: Math.floor(o.x / 64), y: Math.floor(o.y / 64) }]),
);
const cells = ['ground', 'solid', 'above'].flatMap((l) =>
  layer(l).flatMap((g, i) => (g ? [{ name: TILE_NAMES[g - first]!, x: i % W, y: Math.floor(i / W) }] : [])));
const props = propTiles(cells);
const ok = reachable(walk, markers.get('spawn')!);
// the same steps the World scene takes (placeSpots)
const place = (spot: Spot, clear: boolean): TilePos => {
  const want = spotTile(spot, markers, props);
  expect(want, JSON.stringify(spot)).toBeDefined();
  return nearestSpot(clear ? clearGrid : walk, want!, ok, clear)!;
};
const dist = (a: TilePos, b: TilePos) => Math.hypot(a.x - b.x, a.y - b.y);

describe('scenario places on the neighborhood map', () => {
  for (const sc of SCENARIOS) {
    it(`${sc.id}: every clue lies on open lawn the twins can reach, close to where it was meant to be`, () => {
      for (const c of sc.clues) {
        const t = place(c.spot, true);
        expect(isClear(clearGrid, t.x, t.y), `${JSON.stringify(c.spot)} at ${t.x},${t.y}`).toBe(true);
        expect(dist(t, spotTile(c.spot, markers, props)!), JSON.stringify(c.spot)).toBeLessThan(6);
      }
    });

    it(`${sc.id}: the hiding place is reachable, and the guide can walk there`, () => {
      const hide = place(sc.hide, false);
      expect(ok.has(hide.y * W + hide.x)).toBe(true);
      expect(dist(hide, spotTile(sc.hide, markers, props)!)).toBeLessThan(4);
      if (sc.guide) {
        const path = findPath(walk, place(sc.guide.from, false), place(sc.guide.to, false));
        expect(path.length).toBeGreaterThan(1);
        expect(dist(path[path.length - 1]!, hide)).toBeLessThan(6);
      }
    });
  }

  for (const sc of SCENARIOS) {
    it(`${sc.id}: the guide leads the twins past every near miss, one after the other, before the hiding place`, () => {
      const path = findPath(walk, place(sc.guide!.from, false), place(sc.guide!.to, false));
      const hide = place(sc.hide, false);
      let from = 0;
      const seen = sc.sightings.filter((s) => s.stage === 'find_pet');
      expect(seen.length).toBeGreaterThan(0);
      for (const s of seen) {
        const at = s.spot ? place(s.spot, true) : alongPath(path, s.along!)!;
        const near = path.findIndex((t, i) => i >= from && dist(t, at) * 64 < SEEN_REACH);
        expect(near, s.knot).toBeGreaterThan(from); // on the way, and after the one before
        expect(dist(at, hide), `${s.knot} is not the hiding place`).toBeGreaterThan(6);
        from = near;
      }
    });

    it(`${sc.id}: a pet that runs off from a clue gets out of sight`, () => {
      for (const s of sc.sightings.filter((x) => x.stage !== 'find_pet')) {
        const n = Number(s.stage.slice(-1));
        const clue = place(sc.clues[n - 1]!.spot, true);
        const to = s.away ? place(s.away, true) : markers.get(`friend${n}`)!;
        const d = [Math.abs(to.x - clue.x), Math.abs(to.y - clue.y)] as const;
        expect(d[0] > 13 || d[1] > 9, `${s.knot}: ${d.join(',')}`).toBe(true); // half the view is 10 x 5.6 tiles
      }
    });
  }

  it('the pets at home wait near the front door', () => {
    for (const id of Object.keys(HOME_SPOTS) as (keyof typeof HOME_SPOTS)[]) {
      expect(dist(place(HOME_SPOTS[id], false), markers.get('home_door')!), id).toBeLessThan(6);
    }
  });

  it('puts the hiding places where the story says: Stormy by the barn, Cubby at the playset', () => {
    expect(dist(place(scenarioById('stormy').hide, false), spotTile({ prop: 'barn' }, markers, props)!)).toBeLessThan(2);
    expect(dist(place(scenarioById('cubby').hide, false), spotTile({ prop: 'playset' }, markers, props)!)).toBeLessThan(2);
  });

  it('names every pet in content/family.json', () => {
    for (const p of Object.values(PETS)) expect(family[p.name]).toBeTruthy();
  });
});

describe('side quest items on the neighborhood map', () => {
  it('every quest item lies on open ground the twins can reach, close to where it was meant to be', () => {
    for (const { quest, item } of questItems()) {
      const t = place(item.spot, true);
      expect(isClear(clearGrid, t.x, t.y), `${quest}/${item.id} at ${t.x},${t.y}`).toBe(true);
      expect(dist(t, spotTile(item.spot, markers, props)!), `${quest}/${item.id}`).toBeLessThan(6);
    }
  });

  it('no quest item hides under a roof or a treetop (the apple once lay behind the barn)', () => {
    for (const { quest, item } of questItems()) {
      const t = place(item.spot, true);
      expect(layer('above')[t.y * W + t.x], `${quest}/${item.id} at ${t.x},${t.y}`).toBe(0);
    }
  });
});
