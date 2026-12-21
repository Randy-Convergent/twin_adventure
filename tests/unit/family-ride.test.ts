import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Compiler } from 'inkjs/full';
import { PARENT_SCENES, RideLeader, canInvite, findRoundabouts, rideAbandoned, rideRoute, type Pt } from '../../src/services/family-ride';
import { SCENARIOS } from '../../src/services/scenarios';
import type { Grid } from '../../src/services/grid';

/** A little town: '#' is road, anything else isn't. */
function town(rows: string[]) {
  const road = (x: number, y: number) => rows[y]?.[x] === '#';
  const grid: Grid = { width: rows[0]!.length, height: rows.length, open: road };
  return { road, grid, w: rows[0]!.length, h: rows.length };
}

// a street from home (left) to a roundabout with a one-tile island (right)
const WITH_ROUNDABOUT = [
  '...........',
  '........###',
  '#########o#',
  '........###',
  '...........',
];

describe('findRoundabouts', () => {
  it('finds a small island ringed by road, with the ring in order around it', () => {
    const t = town(WITH_ROUNDABOUT);
    const found = findRoundabouts(t.w, t.h, t.road);
    expect(found).toHaveLength(1);
    expect(found[0]!.center).toEqual({ x: 9, y: 2 });
    expect(found[0]!.ring).toHaveLength(8);
    // consecutive ring tiles are neighbors (a ride around never jumps across the island)
    const ring = found[0]!.ring;
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length]!;
      expect(Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y))).toBe(1);
    });
  });

  it('ignores big or long blocks between streets and anything touching the edge of the map', () => {
    const long = town(['#######', '#.....#', '#######']);
    expect(findRoundabouts(long.w, long.h, long.road)).toEqual([]);
    const t = town(['#####', '#...#', '#...#', '#...#', '#####']);
    expect(findRoundabouts(t.w, t.h, t.road, 4)).toEqual([]);
    expect(findRoundabouts(t.w, t.h, t.road, 9)).toHaveLength(1);
    const edge = town(['.##', '..#', '###']);
    expect(findRoundabouts(edge.w, edge.h, edge.road)).toEqual([]);
  });
});

describe('rideRoute', () => {
  it('rides to the roundabout, once around it, and back to the start', () => {
    const t = town(WITH_ROUNDABOUT);
    const route = rideRoute(t.grid, findRoundabouts(t.w, t.h, t.road), { x: 0, y: 2 });
    expect(route[0]).toEqual({ x: 0, y: 2 });
    expect(route[route.length - 1]).toEqual({ x: 0, y: 2 });
    for (const p of route) expect(t.road(p.x, p.y)).toBe(true);
    // it goes all the way around: it passes the far side of the island
    expect(route.some((p) => p.x === 10)).toBe(true);
    expect(route.some((p) => p.y === 1) && route.some((p) => p.y === 3)).toBe(true);
  });

  it('with no roundabout, rides out along the street and back', () => {
    const t = town(['##########']);
    const route = rideRoute(t.grid, [], { x: 0, y: 0 }, 10);
    expect(route).toEqual([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 0, y: 0 }]);
  });

  it('is empty when the start is not on a road', () => {
    const t = town(WITH_ROUNDABOUT);
    expect(rideRoute(t.grid, [], { x: 0, y: 0 })).toEqual([]);
  });
});

describe('RideLeader', () => {
  const route: Pt[] = [{ x: 100, y: 0 }, { x: 100, y: 100 }];

  it('rides along the route while a twin is close, and turns corners', () => {
    const dad = new RideLeader(route, { x: 0, y: 0 }, 100, 1000);
    expect(dad.update(500, [{ x: 0, y: 0 }])).toEqual({ x: 50, y: 0 });
    dad.update(1000, [{ x: 0, y: 0 }]); // 50 more to the corner, then 50 down
    expect(dad.pos).toEqual({ x: 100, y: 50 });
    dad.update(1000, [{ x: 0, y: 0 }]);
    expect(dad.done).toBe(true);
    expect(dad.pos).toEqual({ x: 100, y: 100 });
    expect(dad.update(1000, [{ x: 0, y: 0 }])).toEqual({ x: 0, y: 0 });
  });

  it('waits while the twins are far behind', () => {
    const dad = new RideLeader(route, { x: 0, y: 0 }, 100, 50);
    expect(dad.update(500, [{ x: -200, y: 0 }])).toEqual({ x: 0, y: 0 });
    expect(dad.update(100, [{ x: -200, y: 0 }, { x: -10, y: 0 }])).toEqual({ x: 10, y: 0 }); // either twin counts
  });
});

describe('canInvite', () => {
  it('asks once per time on the bike, never on foot or during a ride', () => {
    expect(canInvite(true, false, false)).toBe(true);
    expect(canInvite(false, false, false)).toBe(false);
    expect(canInvite(true, true, false)).toBe(false);
    expect(canInvite(true, false, true)).toBe(false);
  });
});

describe('the real map', () => {
  it('has a ride from the street in front of home that goes around a roundabout', () => {
    const map = JSON.parse(readFileSync('public/assets/maps/neighborhood.tmj', 'utf8'));
    const names: string[] = JSON.parse(readFileSync('tools/art/tile_names.json', 'utf8'));
    const ground = map.layers.find((l: { name: string }) => l.name === 'ground').data as number[];
    const w: number = map.width;
    const h: number = map.height;
    const road = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && ['road', 'road_line'].includes(names[ground[y * w + x]! - 1] ?? '');
    const door = map.layers.find((l: { name: string }) => l.name === 'markers').objects.find((o: { name: string }) => o.name === 'home_door');
    const home = { x: Math.floor(door.x / 64), y: Math.floor(door.y / 64) };
    let start: Pt | undefined;
    for (let r = 0; r < 10 && !start; r++) if (road(home.x, home.y + r)) start = { x: home.x, y: home.y + r };
    expect(start).toBeDefined();
    const rings = findRoundabouts(w, h, road);
    expect(rings.length).toBeGreaterThan(0);
    const route = rideRoute({ width: w, height: h, open: road }, rings, start!);
    expect(route.length).toBeGreaterThan(4);
    expect(route.some((p) => rings.some((r) => r.ring.some((q) => q.x === p.x && q.y === p.y)))).toBe(true);
  });
});

describe('ending the ride early', () => {
  it('ends once nobody is on a bike (one twin still riding keeps it going)', () => {
    expect(rideAbandoned([false, false])).toBe(true);
    expect(rideAbandoned([true, false])).toBe(false);
    expect(rideAbandoned([true, true])).toBe(false);
  });

  it('brings the parents home for every scene where they speak, in every scenario', () => {
    for (const sc of SCENARIOS) {
      const story = new Compiler(readFileSync(`content/dialogue/find_${sc.id}.ink`, 'utf8')).Compile();
      const knots = [...(story.mainContentContainer.namedContent.keys() as Iterable<string>)];
      for (const knot of knots) {
        if (knot.startsWith('bike_ride') || PARENT_SCENES.has(knot)) continue;
        // a knot outside the list must not give Mom or Dad a line
        story.ResetState();
        story.ChoosePathString(knot);
        const speakers: string[] = [];
        for (let guard = 0; guard < 50; guard++) {
          while (story.canContinue) {
            story.Continue();
            const tag = (story.currentTags ?? []).find((t) => t.startsWith('speaker:'));
            if (tag) speakers.push(tag.slice(8).trim());
          }
          if (!story.currentChoices.length) break;
          story.ChooseChoiceIndex(0);
        }
        expect(speakers, `${sc.id}: ${knot}`).not.toContain('Dad');
        expect(speakers, `${sc.id}: ${knot}`).not.toContain('Mom');
      }
    }
  });
});
