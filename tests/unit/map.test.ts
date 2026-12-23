import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FISHING_SPOT } from '../../src/services/fishing';
import { DECK_H, DECK_SPOT, DECK_W, SUBJECT_DEFS, findSubjects, reachable as canPhotograph } from '../../src/services/drone';
import { birthdayParty } from '../../src/services/birthday';
import { christmasParty } from '../../src/services/christmas';
import { KEY_QUEST } from '../../src/services/quests';
import { sidewalks, startTiles } from '../../src/services/strollers';

// The generated map must keep every story spot on a walkable tile that the twins can reach
// from the front door (the map builder places them; this catches a bad hand edit in Tiled).
const map = JSON.parse(readFileSync('public/assets/maps/neighborhood.tmj', 'utf8'));
const W: number = map.width;
const H: number = map.height;
// tile names in tileset order (written by tools/art/make_placeholder_art.py): a tile's number is its index + 1
const TILE_NAMES: string[] = JSON.parse(readFileSync('tools/art/tile_names.json', 'utf8'));
const gid = (name: string): number => TILE_NAMES.indexOf(name) + map.tilesets[0].firstgid;
const cell = (i: number): [number, number] => [i % W, Math.floor(i / W)];
const layer = (name: string): number[] => map.layers.find((l: { name: string }) => l.name === name).data;
const collides = new Set<number>(
  map.tilesets[0].tiles
    .filter((t: { properties?: { name: string; value: boolean }[] }) => t.properties?.some((p) => p.name === 'collides' && p.value))
    .map((t: { id: number }) => t.id + map.tilesets[0].firstgid),
);
const blocked = (x: number, y: number) =>
  collides.has(layer('ground')[y * W + x]!) || collides.has(layer('solid')[y * W + x]!);
const markers: Record<string, [number, number]> = Object.fromEntries(
  map.layers
    .find((l: { name: string }) => l.name === 'markers')
    .objects.filter((o: { type: string }) => o.type !== 'area') // areas (pasture, playground) are tested on their own
    .map((o: { name: string; x: number; y: number }) => [o.name, [Math.floor(o.x / map.tilewidth), Math.floor(o.y / map.tileheight)]]),
);

const PARTY_SPOT = birthdayParty.spot;

describe('neighborhood map', () => {
  it('has every story marker', () => {
    for (const m of ['spawn', 'home_door', 'parent', 'parent2', 'clue_tag', 'friend1', 'clue_prints', 'friend2',
      'clue_ball', 'friend3', 'stormy', 'cubby', 'lilly_spot', 'archery', 'trampoline']) expect(markers[m], m).toBeDefined();
  });

  it('starts the twins on their own front door step', () => {
    expect(markers.spawn).toEqual(markers.home_door);
    const [x, y] = markers.spawn!;
    expect(blocked(x, y), 'the start is open ground').toBe(false);
    // the tile right behind them is the bottom row of the family's own house (home_<row>_<column>)
    const behind = TILE_NAMES[layer('solid')[(y - 1) * W + x]! - map.tilesets[0].firstgid];
    expect(behind, 'the house behind the start').toMatch(/^home_\d+_\d+$/);
  });

  it('has the creek right beside the fishing sign, and open bank to stand on', () => {
    const [mx, my] = markers[FISHING_SPOT.marker!]!;
    const [x, y] = [mx + FISHING_SPOT.dx!, my + FISHING_SPOT.dy!];
    expect(blocked(x, y), 'the sign stands on open ground').toBe(false);
    expect([1, 2].some((dx) => layer('ground')[y * W + x + dx] === gid('water')), 'water within two tiles').toBe(true);
    expect(blocked(x - 1, y) && blocked(x, y + 1), 'room to stand').toBe(false);
  });

  it('shows the muddy clue spot even when the tile ground is hidden under painted ground', () => {
    const [x, y] = markers.clue_prints!;
    const ground = map.layers.find((l: { name: string }) => l.name === 'ground');
    const shown = ground.visible === false ? layer('decor') : layer('ground');
    expect(shown[y * W + x], 'mud tile at the clue').toBe(layer('ground')[y * W + x]);
  });

  it('has open lawn for the back deck, right behind the house', () => {
    const [x, y] = [markers.home_door![0] + (DECK_SPOT.dx ?? 0), markers.home_door![1] + (DECK_SPOT.dy ?? 0)];
    const reach = (DECK_W / 64 - 1) / 2;
    for (let dy = 0; dy < DECK_H / 64; dy++) {
      for (let dx = -reach; dx <= reach; dx++) expect(blocked(x + dx, y - dy), `deck at ${x + dx},${y - dy}`).toBe(false);
    }
    expect(TILE_NAMES[layer('solid')[(y + 1) * W + x]! - map.tilesets[0].firstgid]).toMatch(/^home_/);
  });

  it('has open lawn for the birthday table, clear of the back deck and the yard gate, where the twins can walk up to it', () => {
    const [x, y] = [markers.home_door![0] + (PARTY_SPOT.dx ?? 0), markers.home_door![1] + (PARTY_SPOT.dy ?? 0)];
    const gates = new Set([gid('gate'), gid('gate_v')]);
    // the table is a little under three tiles wide
    for (let dx = -1; dx <= 1; dx++) {
      expect(blocked(x + dx, y), `table at ${x + dx},${y}`).toBe(false);
      expect(blocked(x + dx, y + 1), `in front of it at ${x + dx},${y + 1}`).toBe(false);
      expect(gates.has(layer('decor')[(y - 1) * W + x + dx]!), 'a gate behind the table').toBe(false);
    }
    const deckBack = markers.home_door![1] + (DECK_SPOT.dy ?? 0) - (DECK_H / 64 - 1);
    expect(y + 1).toBeLessThan(deckBack);
    expect(reachable().has((y + 1) * W + x)).toBe(true);
  });

  it('has open grass for the Christmas tree, with room to walk up to it from the sidewalk', () => {
    const { dx, dy } = christmasParty.spot;
    const [x, y] = [markers.home_door![0] + dx!, markers.home_door![1] + dy!];
    // the tree is three tiles wide, with its trunk in the middle one
    for (let i = -1; i <= 1; i++) {
      expect(blocked(x + i, y), `tree at ${x + i},${y}`).toBe(false);
      expect(blocked(x + i, y + 1), `in front of it at ${x + i},${y + 1}`).toBe(false);
    }
    expect(layer('ground')[y * W + x]).not.toBe(gid('road'));
    expect(reachable().has((y + 1) * W + x)).toBe(true);
  });

  it('has everything on the drone\'s list, where the drone can get it in the middle of a picture', () => {
    const cells = ['ground', 'solid', 'above'].flatMap((l) => layer(l).flatMap((t, i) => (t ? [{ name: TILE_NAMES[t - map.tilesets[0].firstgid]!, x: cell(i)[0], y: cell(i)[1] }] : [])));
    const objects: { name: string; type: string; x: number; y: number; width: number; height: number }[] = map.layers.find((l: { name: string }) => l.name === 'markers').objects;
    const found = findSubjects(cells, new Map(objects.map((o) => [o.name, o])), new Map(objects.filter((o) => o.type === 'area').map((o) => [o.name, o])));
    expect(found.map((s) => s.id)).toEqual(SUBJECT_DEFS.map((d) => d.id));
    const size = { width: W * 64, height: H * 64 };
    // the view from a wide desktop window and from an iPad (half of it, in world pixels)
    for (const half of [{ x: 1600, y: 720 }, { x: 1280, y: 960 }]) {
      for (const s of found) expect(canPhotograph(s, size, half), s.id).toBe(true);
    }
  });

  it('keeps the goats and horses in a fenced pasture with a gate', () => {
    const objects: { name: string; type: string; x: number; y: number; width: number; height: number; properties?: { name: string; value: number }[] }[] =
      map.layers.find((l: { name: string }) => l.name === 'markers').objects;
    const pasture = objects.find((o) => o.type === 'area' && o.name === 'pasture')!;
    expect(pasture).toBeDefined();
    const count = (k: string) => pasture.properties?.find((p) => p.name === k)?.value ?? 0;
    expect(count('goat')).toBeGreaterThan(0);
    expect(count('horse')).toBe(2);
    const x0 = pasture.x / map.tilewidth - 1;
    const y0 = pasture.y / map.tileheight - 1;
    const x1 = x0 + pasture.width / map.tilewidth + 1;
    const y1 = y0 + pasture.height / map.tileheight + 1;
    let gates = 0;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (x !== x0 && x !== x1 && y !== y0 && y !== y1) continue; // only the fence ring
        if (layer('solid')[y * W + x] && !blocked(x, y)) gates++; // a farm gate: drawn, but you can walk through
        else expect(blocked(x, y), `fence at ${x},${y}`).toBe(true);
      }
    }
    expect(gates).toBeGreaterThan(0);
  });

  it('hangs the pasture gate right beside the fence corner by the home, clear of the little library', () => {
    const solid = layer('solid');
    const pasture = map.layers
      .find((l: { name: string }) => l.name === 'markers')
      .objects.find((o: { type: string; name: string }) => o.type === 'area' && o.name === 'pasture');
    // the pasture's top right corner post: the area is the inside of the fence
    const cx = (pasture.x + pasture.width) / map.tilewidth;
    const cy = pasture.y / map.tileheight - 1;
    expect(TILE_NAMES[solid[cy * W + cx]! - map.tilesets[0].firstgid], 'corner post').toMatch(/^wire_fence_j/);
    expect(solid[(cy + 1) * W + cx], 'gate under the corner post').toBe(gid('farm_gate'));
    expect(solid[(cy + 2) * W + cx], 'fence carries on below the gate').toBe(gid('wire_fence_v'));
    const library = solid.indexOf(gid('library_1_0'));
    expect(cy + 1, 'gate not level with the library').not.toBe(Math.floor(library / W));
    // both sides can be reached from the front door
    const seen = reachable(() => false);
    expect(seen.has((cy + 1) * W + cx - 1) && seen.has((cy + 1) * W + cx + 1)).toBe(true);
  });

  it('runs the electric pasture fence from beside the home out to the tree line', () => {
    // The wire fence beside the house keeps going straight back past the yard, all the way to the
    // trees by the creek (the satellite view): one long run of wire fence posts.
    // the run goes up and down the screen, so it is drawn with the edge-on wire fence tile, with
    // face-on pieces where the pasture's cross fences meet it
    const wire = new Set(TILE_NAMES.filter((n) => n === 'wire_fence' || n.startsWith('wire_fence_')).map(gid));
    const [hx, hy] = markers.home_door!;
    let best = { len: 0, x: 0, bottom: 0 };
    for (let x = 0; x < W; x++) {
      let run = 0;
      for (let y = 0; y < H; y++) {
        run = wire.has(layer('solid')[y * W + x]!) ? run + 1 : 0;
        if (run > best.len) best = { len: run, x, bottom: y };
      }
    }
    expect(best.len).toBeGreaterThanOrEqual(30);
    expect(Math.abs(best.x - hx)).toBeLessThanOrEqual(6); // it starts beside the home
    expect(Math.abs(best.bottom - hy)).toBeLessThanOrEqual(6);
  });

  it('leaves nobody stuck after a jump over the electric fence: all the open ground beside it can be walked to', () => {
    const wire = new Set(TILE_NAMES.filter((n) => n === 'wire_fence' || n.startsWith('wire_fence_')).map(gid));
    const seen = reachable();
    let beside = 0;
    layer('solid').forEach((g, i) => {
      if (!wire.has(g)) return;
      const [x, y] = cell(i);
      // two tiles out on every side: as far as a jump and its glide come down
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (x + dx < 0 || x + dx >= W || y + dy < 0 || y + dy >= H || blocked(x + dx, y + dy)) continue;
          beside++;
          expect(seen.has((y + dy) * W + x + dx), `walk to ${x + dx},${y + dy}`).toBe(true);
        }
      }
    });
    expect(beside).toBeGreaterThan(100);
  });

  it('gives the home the same side yard as the neighbor: house, gate, fence, grass, path, grass, fence, gate, house', () => {
    const [hx, hy] = markers.home_door!;
    const name = (l: string, x: number, y: number) => TILE_NAMES[layer(l)[y * W + x]! - map.tilesets[0].firstgid] ?? '';
    const isFence = (x: number, y: number) => name('solid', x, y).startsWith('fence');
    let edge = hx; // the house's right wall, along the row just above the door step
    while (name('solid', edge + 1, hy - 1).startsWith('home_')) edge++;
    let back = hy - 1; // the open row behind the house
    while (blocked(hx, back)) back--;
    // the fence stands one tile out from the wall and turns in to meet it with a gate
    const gate = [...Array(6).keys()].map((i) => hy - 1 - i).find((y) => name('ground', edge + 1, y) === 'gate')!;
    expect(gate, 'a gate against the house wall').toBeDefined();
    expect(name('solid', edge, gate)).toMatch(/^home_/);
    for (let y = back - 3; y < gate; y++) {
      const row = `row ${y}`;
      expect(blocked(edge + 1, y), `side yard in ${row}`).toBe(false);
      expect(isFence(edge + 2, y), `our fence in ${row}`).toBe(true);
      let next = edge + 3;
      while (!blocked(next, y)) next++;
      expect(isFence(next, y), `the neighbor's fence in ${row}`).toBe(true);
      const between = [...Array(next - edge - 3).keys()].map((i) => name('ground', edge + 3 + i, y));
      expect(between, `the path in ${row}`).toEqual(['path_slope', 'path_slope']);
      expect(blocked(next + 1, y), `the neighbor's side yard in ${row}`).toBe(false);
    }
    // on foot (no jumping): through the gate into the backyard, and up the path to the court
    const seen = reachable();
    expect(seen.has(gate * W + edge + 1) && seen.has((gate - 1) * W + edge + 1) && seen.has(back * W + hx)).toBe(true);
    // the bikes stand clear of the gate, on the grass beside the driveway
    const [bx, by] = markers.bikes!;
    expect(by).toBeGreaterThan(gate + 1);
    for (const y of [by, by + 1]) expect(name('ground', bx, y)).toMatch(/^grass/);
  });

  it('runs the wooden fence down the left of the home yard too, with no gate, and the electric fence just outside it', () => {
    const [hx, hy] = markers.home_door!;
    const name = (l: string, x: number, y: number) => TILE_NAMES[layer(l)[y * W + x]! - map.tilesets[0].firstgid] ?? '';
    let edge = hx; // the house's left wall
    while (name('solid', edge - 1, hy - 1).startsWith('home_')) edge--;
    let top = hy - 1; // the back fence, at the left end of the yard
    while (!name('solid', edge, top).startsWith('fence')) top--;
    expect(name('solid', edge - 1, top), 'the back corner post').toBe('fence_j10');
    let y = top + 1;
    for (; name('solid', edge - 1, y) === 'fence_v'; y++) {
      expect(name('solid', edge - 2, y), `the electric fence beside it in row ${y}`).toBe('wire_fence_v');
    }
    // it ends at a post whose boards reach the house wall
    expect(name('solid', edge - 1, y)).toBe('fence_j6');
    expect(name('solid', edge, y)).toMatch(/^home_/);
    for (let gy = top; gy <= y; gy++) {
      expect(name('ground', edge - 1, gy), 'no gate on the left').not.toMatch(/gate/);
      expect(name('solid', edge - 2, gy), 'no gate in the wire').not.toBe('farm_gate');
    }
    // the open field behind the electric fence is still a walk from the front door, without a jump
    expect(reachable().has(y * W + edge - 3)).toBe(true);
    expect(reachable().has((top - 3) * W + edge - 3)).toBe(true);
  });

  it('has the little playground: a playset on bark chips that the twins can walk to', () => {
    const objects: { name: string; type: string; x: number; y: number; width: number; height: number; properties?: unknown[] }[] =
      map.layers.find((l: { name: string }) => l.name === 'markers').objects;
    const play = objects.find((o) => o.type === 'area' && o.name === 'playground')!;
    expect(play).toBeDefined();
    expect(play.properties ?? []).toEqual([]); // no animals in the playground
    const x0 = play.x / map.tilewidth, y0 = play.y / map.tileheight;
    const x1 = x0 + play.width / map.tilewidth, y1 = y0 + play.height / map.tileheight;
    const seen = reachable();
    let open = 0, things = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        if (blocked(x, y)) things++; // the playset and the picnic table
        else if (seen.has(y * W + x)) open++;
      }
    }
    expect(things).toBeGreaterThan(0);
    expect(open).toBeGreaterThan(4);
  });

  it('has the archery target in the big field, on open field the twins can walk all around', () => {
    // the World scene stands the target on the archery marker; Action near it starts the archery game
    const [x, y] = markers.archery!;
    expect(layer('ground')[y * W + x], 'the target stands in the field').toBe(gid('field'));
    const seen = reachable();
    for (const [dx, dy] of [[0, 1], [0, 2], [-1, 1], [1, 1], [-1, 0], [1, 0]] as const) {
      expect(blocked(x + dx, y + dy), `open beside the target ${dx},${dy}`).toBe(false);
      expect(seen.has((y + dy) * W + x + dx), `reachable beside the target ${dx},${dy}`).toBe(true);
    }
  });

  it('has the trampoline on open lawn in a fenced backyard, reached through a yard gate', () => {
    // the World scene lays the trampoline's mat (about 2.5 x 1.5 tiles) around the marker tile
    const [x, y] = markers.trampoline!;
    const seen = reachable();
    for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-1, 1], [1, 1], [-1, -1], [1, -1]] as const) {
      expect(blocked(x + dx, y + dy), `open under the trampoline ${dx},${dy}`).toBe(false);
      expect(seen.has((y + dy) * W + x + dx), `reachable at the trampoline ${dx},${dy}`).toBe(true);
    }
    // with the yard gates shut, the trampoline can't be reached from the front door: it's in a backyard
    const gates = new Set([gid('gate'), gid('gate_v')]);
    const shut = reachable((i) => gates.has(layer('decor')[i]!));
    expect(shut.has(y * W + x), 'behind a fence').toBe(false);
  });

  it('has the basketball court, with open court the twins can walk onto to shoot hoops', () => {
    // the World scene finds the court by its picture tiles (court_<row>_<col>) and starts the game on it
    const pic = new Set(TILE_NAMES.filter((n) => /^court_\d+_\d+$/.test(n)).map(gid));
    const cells = layer('ground').flatMap((g, i) => (pic.has(g) ? [cell(i)] : []));
    expect(cells.length).toBe(pic.size); // the whole picture, once
    const xs = cells.map(([x]) => x), ys = cells.map(([, y]) => y);
    const seen = reachable();
    let open = 0;
    for (let y = Math.min(...ys); y < Math.max(...ys); y++) { // the bottom row doesn't start the game
      for (let x = Math.min(...xs); x <= Math.max(...xs); x++) if (!blocked(x, y) && seen.has(y * W + x)) open++;
    }
    expect(open).toBeGreaterThan(8);
  });

  it('draws the church (not a house) with its rectory and parking lot', () => {
    expect(TILE_NAMES.length).toBe(map.tilesets[0].tilecount); // the names file matches the tileset
    const solid = new Set(layer('solid'));
    const above = new Set(layer('above'));
    const pic = (key: string) => TILE_NAMES.filter((n) => n.startsWith(`${key}_`)).map(gid);
    for (const g of [...pic('church'), ...pic('rectory')]) expect(solid.has(g) || above.has(g), `${TILE_NAMES[g - 1]}`).toBe(true);
    const lot = new Set([gid('parking'), gid('parking_stripe')]);
    expect(layer('ground').filter((g) => lot.has(g)).length).toBeGreaterThan(100);
  });

  it('has parked cars in driveways, along curbs and in the church lot', () => {
    const names = layer('solid').map((g) => (g ? TILE_NAMES[g - 1]! : ''));
    const front = names.filter((n) => /^carf_\w+_1_0$/.test(n)).length; // one per car: its bottom-left tile
    const side = names.filter((n) => /^cars_\w+_1_0$/.test(n)).length;
    expect(front).toBeGreaterThanOrEqual(30);
    expect(side).toBeGreaterThanOrEqual(20);
    // a car's bottom row blocks, its top row (roof) is drawn over the twins so they can walk behind it
    expect(blocked(...cell(names.indexOf(names.find((n) => /^carf_\w+_1_0$/.test(n))!)))).toBe(true);
    const ground = layer('ground');
    const onLot = names.filter((n, i) => /^carf_\w+_1_0$/.test(n) && [gid('parking'), gid('parking_stripe')].includes(ground[i]!)).length;
    expect(onLot).toBeGreaterThan(0);
  });

  it('parks curb cars snug against the curb, not out in the lane', () => {
    // Seen from above at an angle, a car parked at the top curb of a street has its far side on the
    // curb, so its roof row hangs over the sidewalk and only its body row is on the road. The road
    // tiles below it stay open for driving.
    const solid = layer('solid');
    const ground = layer('ground');
    const road = new Set([gid('road'), gid('road_line')]);
    let curbCars = 0;
    for (let i = 0; i < solid.length; i++) {
      const n = solid[i] ? TILE_NAMES[solid[i]! - 1]! : '';
      if (!/^cars_\w+_1_0$/.test(n) || !road.has(ground[i]!)) continue; // a side-on car's body, on a street
      curbCars++;
      const x = i % W, y = Math.floor(i / W);
      expect(ground[(y - 1) * W + x], `car at ${x},${y}: its roof should be over the sidewalk`).toBe(gid('sidewalk'));
      for (let c = 0; c < 3; c++) expect(road.has(ground[(y + 1) * W + x + c]!) && !solid[(y + 1) * W + x + c], `lane beside the car at ${x},${y}`).toBe(true);
    }
    expect(curbCars).toBeGreaterThan(5);
  });

  it('can reach every story spot on foot from the front door', () => {
    const seen = reachable();
    for (const [name, [x, y]] of Object.entries(markers)) {
      expect(seen.has(y * W + x), `${name} at ${x},${y}`).toBe(true);
    }
  });

  it('hides the mystery key\'s box where the twins can walk, next to the horses\' field', () => {
    const { marker, dx = 0, dy = 0 } = KEY_QUEST.items![0]!.spot as { marker: string; dx?: number; dy?: number };
    const area = map.layers.find((l: { name: string }) => l.name === 'markers').objects.find((o: { name: string }) => o.name === marker);
    const x = Math.floor(area.x / map.tilewidth) + dx, y = Math.floor(area.y / map.tileheight) + dy;
    expect(reachable().has(y * W + x), `${x},${y}`).toBe(true);
    expect(blocked(x, y - 1) || blocked(x, y + 1) || blocked(x + 1, y)).toBe(false); // in the open, easy to see
  });

  it('has a little free library the twins can walk up to', () => {
    // the World scene opens the bookshelf from within about 1.5 tiles of the foot of the box, so
    // a tile beside it or in front of it must be open ground you can walk to from the front door
    const solid = layer('solid');
    const i = solid.indexOf(gid('library_1_0'));
    expect(i, 'library box on the solid layer').toBeGreaterThanOrEqual(0);
    const [x, y] = cell(i);
    const seen = reachable();
    const beside = [[x - 1, y], [x + 1, y], [x, y + 1]].filter(([nx, ny]) => seen.has(ny! * W + nx!));
    expect(beside.length, 'a reachable tile next to the library').toBeGreaterThan(0);
  });

  it('puts every clue on open ground, away from fences, gates and walls', () => {
    const gates = new Set([gid('gate'), gid('gate_v')]);
    const ground = layer('ground');
    for (const name of ['clue_tag', 'clue_prints', 'clue_ball']) {
      const [x, y] = markers[name]!;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          expect(blocked(nx, ny), `${name}: blocked tile at ${nx},${ny}`).toBe(false);
          expect(gates.has(ground[ny * W + nx]!), `${name}: gate at ${nx},${ny}`).toBe(false);
        }
      }
    }
  });
});

/** Every tile you can walk to from the home's front door. */
function reachable(alsoBlocked: (i: number) => boolean = () => false): Set<number> {
  const [sx, sy] = markers.home_door!;
  const seen = new Set([sy * W + sx]);
  const queue = [[sx, sy]];
  while (queue.length) {
    const [x, y] = queue.shift()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x! + dx!, ny = y! + dy!;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen.has(ny * W + nx) || blocked(nx, ny) || alsoBlocked(ny * W + nx)) continue;
      seen.add(ny * W + nx);
      queue.push([nx, ny]);
    }
  }
  return seen;
}

describe('cemetery', () => {
  it('has rows of headstones, some with flowers, inside a hedge', () => {
    const solid = layer('solid');
    const count = (name: string) => solid.filter((g) => g === gid(name)).length;
    expect(count('headstone')).toBeGreaterThan(20);
    expect(count('headstone_flowers')).toBeGreaterThan(5);
    // every stone stands on open lawn with room to walk around it
    const ground = layer('ground');
    for (const [i] of solid.map((g, i) => [i, g] as const).filter(([, g]) => g === gid('headstone') || g === gid('headstone_flowers'))) {
      expect(ground[i], `stone at ${cell(i)}`).toBe(gid('grass'));
      const [x, y] = cell(i);
      expect(blocked(x, y - 1) && blocked(x, y + 1), `stone at ${x},${y} walled in`).toBe(false);
    }
  });
});

describe('roundabout', () => {
  it('has a bark island with trees, ringed by road on every side', () => {
    const ground = layer('ground');
    const solid = layer('solid');
    const isRoad = (x: number, y: number) => ['road', 'road_line'].map(gid).includes(ground[y * W + x]!);
    const hubs = solid
      .map((g, i) => [g, i] as const)
      .filter(([g, i]) => g === gid('tree_trunk') && ground[i] === gid('bark'))
      .map(([, i]) => cell(i))
      .filter(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => {
        for (let k = 1; k <= 8; k++) if (isRoad(x + dx * k, y + dy * k)) return true;
        return false;
      }));
    expect(hubs.length).toBeGreaterThan(0);
  });
});

describe('houses and yards', () => {
  // the decor layer holds door steps and yard gates (and the court floor): you must be able to
  // walk to every one of them, so no house door or gate is boxed in by fences or another house
  it('can walk to every door step and gate', () => {
    const decor: number[] = map.layers.find((l: { name: string }) => l.name === 'decor').data;
    const seen = reachable();
    const spots = decor.map((g, i) => [g, i] as const).filter(([g]) => g !== 0 && !collides.has(g));
    expect(spots.length).toBeGreaterThan(10);
    for (const [, i] of spots) expect(seen.has(i), `step or gate at ${i % W},${Math.floor(i / W)}`).toBe(true);
  });
});

describe('placeholder map', () => {
  // without hand-placed spots, each friend waits at a neighbor's front door step
  it('puts each friend at a neighbor door step', () => {
    const pm = JSON.parse(readFileSync('public/assets/maps/placeholder.tmj', 'utf8'));
    const PORCH = 19; // tile id of "porch" (tools/art/tile_names.py BASE order + 1)
    const g: number[] = pm.layers.find((l: { name: string }) => l.name === 'ground').data;
    const objs = pm.layers.find((l: { name: string }) => l.name === 'markers').objects;
    for (const f of ['friend1', 'friend2', 'friend3']) {
      const o = objs.find((m: { name: string }) => m.name === f);
      const [x, y] = [Math.floor(o.x / pm.tilewidth), Math.floor(o.y / pm.tileheight)];
      expect(g[y * pm.width + x], `${f} at ${x},${y}`).toBe(PORCH);
    }
  });
});

describe('fence directions', () => {
  // a fence running up and down the screen is seen edge-on, and one running across is seen face-on
  const FACE = ['fence', 'tall_fence', 'wire_fence', 'gate'];
  const SIDE = ['fence_v', 'tall_fence_v', 'wire_fence_v', 'gate_v'];
  const JOINTS = TILE_NAMES.filter((n) => /_j\d+$/.test(n));
  const fenceTiles = new Set([...FACE, ...SIDE, ...JOINTS, 'farm_gate'].map(gid));
  const tileAt = (x: number, y: number): number[] =>
    x < 0 || y < 0 || x >= W || y >= H ? [] : ['ground', 'decor', 'solid'].map((l) => layer(l)?.[y * W + x] ?? 0);
  const isFence = (x: number, y: number) => tileAt(x, y).some((g) => fenceTiles.has(g));

  it('draws runs going up and down edge-on, and runs going across face-on', () => {
    let side = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const here = tileAt(x, y);
        const across = isFence(x - 1, y) || isFence(x + 1, y);
        const along = isFence(x, y - 1) || isFence(x, y + 1);
        if (FACE.some((n) => here.includes(gid(n)))) expect(along && !across, `face-on fence in an up-down run at ${x},${y}`).toBe(false);
        if (SIDE.some((n) => here.includes(gid(n)))) {
          side++;
          // a gate in a one-tile gap between two houses hangs between their walls
          const walls = here.includes(gid('gate_v')) && blocked(x, y - 1) && blocked(x, y + 1);
          expect(along || walls, `edge-on fence with no fence above or below at ${x},${y}`).toBe(true);
        }
      }
    }
    expect(side).toBeGreaterThan(50);
  });

  it('meets an edge-on run at a corner post, never with a plain face-on panel', () => {
    // (the home's own fence turns in to meet the house wall)
    const isHome = (x: number, y: number) => (TILE_NAMES[solidAt(x, y) - map.tilesets[0].firstgid] ?? '').startsWith('home_');
    // where a fence going up and down meets one going across (a corner or a T), the face-on tile
    // is a joint tile: "<fence>_j<mask>", 1 = fence left, 2 = right, 4 = above, 8 = below
    const plainFace = new Set(['fence', 'tall_fence', 'wire_fence'].map(gid));
    const edgeOn = new Set(['fence_v', 'tall_fence_v', 'wire_fence_v'].map(gid));
    const solidAt = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : layer('solid')[y * W + x]!);
    let joints = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const t = solidAt(x, y);
        if (plainFace.has(t)) {
          expect(edgeOn.has(solidAt(x, y - 1)) || edgeOn.has(solidAt(x, y + 1)), `plain face-on fence touching an edge-on run at ${x},${y}`).toBe(false);
        }
        const m = /_j(\d+)$/.exec(TILE_NAMES[t - map.tilesets[0].firstgid] ?? '');
        if (!t || !m) continue;
        joints++;
        const mask = Number(m[1]);
        expect(mask & 12, `joint with nothing above or below at ${x},${y}`).not.toBe(0);
        if (mask & 1) expect(isFence(x - 1, y) || isHome(x - 1, y), `joint at ${x},${y} expects a fence to the left`).toBe(true);
        if (mask & 2) expect(isFence(x + 1, y) || isHome(x + 1, y), `joint at ${x},${y} expects a fence to the right`).toBe(true);
        if (mask & 4) expect(isFence(x, y - 1), `joint at ${x},${y} expects a fence above`).toBe(true);
        if (mask & 8) expect(isFence(x, y + 1), `joint at ${x},${y} expects a fence below`).toBe(true);
      }
    }
    expect(joints).toBeGreaterThan(20);
  });

  it('never runs an edge-on fence straight into a gate (a gate has no middle post to meet)', () => {
    const edgeOn = new Set(['fence_v', 'tall_fence_v', 'wire_fence_v'].map(gid));
    const gate = gid('gate');
    const solidAt = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : layer('solid')[y * W + x]!);
    let gates = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!tileAt(x, y).includes(gate)) continue;
        gates++;
        expect(edgeOn.has(solidAt(x, y - 1)) || edgeOn.has(solidAt(x, y + 1)), `edge-on fence into the gate at ${x},${y}`).toBe(false);
      }
    }
    expect(gates).toBeGreaterThan(5);
  });

  it('hangs every gate between two posts, opening onto open ground on both sides', () => {
    for (const file of ['neighborhood', 'placeholder']) {
      const m = JSON.parse(readFileSync(`public/assets/maps/${file}.tmj`, 'utf8'));
      const mw: number = m.width;
      const mh: number = m.height;
      const data = (name: string): number[] => m.layers.find((l: { name: string }) => l.name === name).data;
      const [g, s] = [data('ground'), data('solid')];
      const gates = new Set([gid('gate'), gid('gate_v')]);
      const inMap = (x: number, y: number) => x >= 0 && y >= 0 && x < mw && y < mh;
      const isGate = (x: number, y: number) => inMap(x, y) && gates.has(g[y * mw + x]!);
      // a post: a fence, a wall or another gate leaf beside it (a double gate)
      const post = (x: number, y: number) => inMap(x, y) && (isGate(x, y) || collides.has(s[y * mw + x]!));
      const open = (x: number, y: number) => inMap(x, y) && !isGate(x, y) && !collides.has(s[y * mw + x]!) && !collides.has(g[y * mw + x]!);
      let n = 0;
      for (let y = 0; y < mh; y++) {
        for (let x = 0; x < mw; x++) {
          if (!isGate(x, y)) continue;
          n++;
          const across = g[y * mw + x] === gid('gate'); // across the screen: posts left and right
          const ok = across
            ? post(x - 1, y) && post(x + 1, y) && open(x, y - 1) && open(x, y + 1)
            : post(x, y - 1) && post(x, y + 1) && open(x - 1, y) && open(x + 1, y);
          expect(ok, `${file}: gate at ${x},${y}`).toBe(true);
        }
      }
      expect(n, file).toBeGreaterThan(5);
    }
  });

  it('leaves a side yard between a house and its own side fence, closed by a gate', () => {
    // The old builder ran a lone side fence right along the house wall, with its gate in line,
    // opening onto the wall. Now most gates stand in a short fence from the wall out to the side
    // fence: a gate whose one post is a house wall.
    const wall = (x: number, y: number) => {
      const t = layer('solid')[y * W + x]!;
      return collides.has(t) && !TILE_NAMES[t - map.tilesets[0].firstgid]!.includes('fence');
    };
    let besideWall = 0;
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const t = layer('ground')[y * W + x]!;
        if (t === gid('gate') && (wall(x - 1, y) || wall(x + 1, y))) besideWall++;
        if (t === gid('gate_v') && (wall(x, y - 1) || wall(x, y + 1))) besideWall++;
      }
    }
    expect(besideWall).toBeGreaterThan(30);
  });

  it('keeps edge-on fences solid and edge-on gates walkable', () => {
    for (const n of ['fence_v', 'tall_fence_v', 'wire_fence_v', ...JOINTS]) expect(collides.has(gid(n)), n).toBe(true);
    expect(collides.has(gid('gate_v'))).toBe(false);
  });
});

describe('sidewalks for the walking neighbors', () => {
  const sidewalk = gid('sidewalk');
  const path = { width: W, height: H, onPath: (x: number, y: number) => layer('ground')[y * W + x] === sidewalk && !blocked(x, y) };
  const [hx, hy] = markers.spawn!;

  it('has three stretches of sidewalk long enough for a walk, the first two close to home', () => {
    const near = sidewalks(path, { x: hx, y: hy }, 40).slice(0, 3);
    expect(near).toHaveLength(3);
    expect(near[0]!.distance, 'tiles from the front door').toBeLessThan(15);
    expect(near[1]!.distance, 'tiles from the front door').toBeLessThan(40);
  });

  it('starts each neighbor on the sidewalk', () => {
    const starts = startTiles(path, { x: hx, y: hy }, 3);
    expect(starts).toHaveLength(3);
    for (const t of starts) expect(path.onPath(t.x, t.y)).toBe(true);
  });
});
