import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Compiler } from 'inkjs/full';
import type { Story } from 'inkjs';
import house from '../../content/house.json';
import family from '../../content/family.json';
import {
  FRONT_DOOR, HOUSE_FLOORS, HOUSE_PETS, HOUSE_SIZE, HOUSE_THINGS, INSIDE, atFrontDoor, canStand, floorAt, houseBlocks, lookedAt, walkInHouse,
  type HouseNow, type HousePet,
} from '../../src/services/house';
import { DialogueService } from '../../src/dialogue/dialogue-service';
import { PET_IDS } from '../../src/services/scenarios';
import { worldVars } from '../../src/services/small-talk';

const ALL: HouseNow = { season: true, pets: PET_IDS };
const PLAIN: HouseNow = { season: false, pets: [] };
const DIRS = ['up', 'down', 'left', 'right'] as const;

/** Every spot (on a grid of 8 px) a twin can walk to from the front door. */
function walkable(now: HouseNow): { x: number; y: number }[] {
  const blocks = houseBlocks(now);
  const seen = new Set<string>();
  const todo = [{ ...INSIDE }];
  for (let p = todo.pop(); p; p = todo.pop()) {
    const key = `${p.x},${p.y}`;
    if (seen.has(key) || !canStand(p.x, p.y, blocks)) continue;
    seen.add(key);
    for (const [dx, dy] of [[8, 0], [-8, 0], [0, 8], [0, -8]] as const) todo.push({ x: p.x + dx, y: p.y + dy });
  }
  return [...seen].map((k) => k.split(',').map(Number)).map(([x, y]) => ({ x: x!, y: y! }));
}
const looks = [...house.things, ...house.blocks].flatMap((t) => ('look' in t && t.look ? [t.look] : []));

describe('walking around the house', () => {
  const spots = walkable(ALL);

  it('the twins can walk from the front door into every room', () => {
    for (const f of HOUSE_FLOORS.filter((r) => r.id !== 'stairs')) {
      expect(spots.some((p) => p.x > f.x && p.x < f.x + f.w && p.y > f.y && p.y < f.y + f.h), f.id).toBe(true);
    }
  });

  it('everything there is to look at can be reached, and so can every pet', () => {
    const seen = new Set(spots.flatMap((p) => DIRS.map((d) => lookedAt(p, d, ALL))));
    for (const look of looks) expect(seen, look).toContain(look);
    for (const id of PET_IDS) expect(seen, id).toContain(HOUSE_PETS[id].look);
  });

  it('nobody can climb the stairs yet, or walk out of the house', () => {
    const stairs = HOUSE_FLOORS.find((f) => f.id === 'stairs')!;
    for (const p of spots) {
      expect(p.x > stairs.x + stairs.w - 60 || p.y <= stairs.y || p.y > stairs.y + stairs.h).toBe(true);
      expect(HOUSE_FLOORS.some((f) => p.x >= f.x && p.x <= f.x + f.w && p.y >= f.y && p.y <= f.y + f.h)).toBe(true);
    }
  });

  it('a wall stops a twin, but she slides along it, and a long slow frame never carries her through', () => {
    const blocks = houseBlocks(PLAIN);
    const at = walkInHouse(INSIDE, 1000, -30, blocks);
    expect(at.x).toBeLessThan(13 * 64);
    expect(at.y).toBeCloseTo(INSIDE.y - 30);
  });

  it('starts inside the front door, not already on the way out, and walking down goes out', () => {
    expect(canStand(INSIDE.x, INSIDE.y, houseBlocks(ALL))).toBe(true);
    expect(canStand(INSIDE.x - 28, INSIDE.y, houseBlocks(ALL)) && canStand(INSIDE.x + 28, INSIDE.y, houseBlocks(ALL))).toBe(true);
    expect(atFrontDoor(INSIDE)).toBe(false);
    expect(atFrontDoor(walkInHouse(INSIDE, 0, 200, houseBlocks(ALL)))).toBe(true);
    expect(atFrontDoor({ x: FRONT_DOOR.x - 90, y: FRONT_DOOR.y })).toBe(false);
  });

  it('carpet is quiet and wood is not', () => {
    expect(floorAt(INSIDE.x, INSIDE.y)).toBe('wood');
    expect(floorAt(4 * 64, 6 * 64)).toBe('carpet');
  });
});

describe('what is in the house', () => {
  it('the tree, the elf and the stockings are out only with the Christmas lights', () => {
    const tree = HOUSE_THINGS.find((t) => t.id === 'tree')!;
    const beside = { x: tree.foot!.x + tree.foot!.w + 20, y: tree.y };
    expect(lookedAt(beside, 'left', ALL)).toBe('house_tree');
    expect(lookedAt(beside, 'left', PLAIN)).toBeUndefined();
    expect(canStand(tree.x, tree.y - 4, houseBlocks(PLAIN))).toBe(true);
    expect(canStand(tree.x, tree.y - 4, houseBlocks(ALL))).toBe(false);
  });

  it('the pet that is lost is not at home', () => {
    const { x, y } = HOUSE_PETS.lilly;
    const beside = { x: x - 40, y };
    expect(lookedAt(beside, 'right', { season: false, pets: ['stormy', 'cubby'] as HousePet[] })).toBeUndefined();
    expect(lookedAt(beside, 'right', { season: false, pets: ['lilly'] as HousePet[] })).toBe('house_lilly');
  });

  it('every thing has a picture, and everything fits inside the house', () => {
    const { frames } = JSON.parse(readFileSync('public/assets/house/things.json', 'utf8')) as { frames: Record<string, { frame: { w: number; h: number } }> };
    for (const t of HOUSE_THINGS) {
      const f = frames[t.id]?.frame;
      expect(f, t.id).toBeDefined();
      expect(t.x - f!.w / 2 >= 0 && t.y - f!.h >= 0 && t.x + f!.w / 2 <= HOUSE_SIZE.width && t.y <= HOUSE_SIZE.height, t.id).toBe(true);
    }
    for (const extra of ['fire1', 'fire2', 'tree_glow']) expect(frames[extra], extra).toBeDefined();
  });
});

describe('content/dialogue/house.ink', () => {
  const compiler = new Compiler(readFileSync('content/dialogue/house.ink', 'utf8'));
  const story: Story = compiler.Compile();
  const knots = ['house_map', ...looks, ...PET_IDS.map((id) => HOUSE_PETS[id].look)];
  const names = [...family.twins.map((t) => t.name), family.dog, family.cat, family.cat2];

  it('compiles, and has words for everything in every kind of weather', () => {
    expect(compiler.errors).toEqual([]);
    expect(compiler.warnings).toEqual([]);
    for (const knot of new Set(knots)) {
      expect(story.KnotContainerWithName(knot), knot).not.toBeNull();
      for (const night of [false, true]) for (const snow of [false, true]) for (const lights of [false, true]) {
        for (const [k, v] of Object.entries(worldVars({ night, snow, lights }))) story.variablesState.$(k, v);
        for (let n = 0; n < 4; n++) {
          story.ChoosePathString(knot);
          let lines = 0;
          while (story.canContinue) {
            const text = story.Continue()!.trim();
            if (!text) continue;
            lines++;
            expect(text.length, text).toBeLessThan(110);
            const who = (story.currentTags ?? []).find((t) => t.startsWith('speaker:'))?.slice(8).trim();
            expect(names, `${knot}: ${text}`).toContain(who);
          }
          expect(lines, knot).toBeGreaterThan(0);
        }
      }
    }
  });

  it('is what the game plays for a house_ knot', () => {
    const d = new DialogueService();
    expect(d.hasKnot('house_sofa')).toBe(true);
    d.setVars({ leader: 'Madison', other: 'Amelia' });
    d.start('house_garage');
    expect(d.next().line?.speaker).toBe('Madison');
  });
});
