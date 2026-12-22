/**
 * The lost-pet scenarios, as data. Each one says which pet is lost, what the three clues are and
 * where they lie, where the pet hides, which pet (if any) leads the way at the end, and the HUD
 * goal lines. The dialogue for each lives in content/dialogue/find_<id>.ink, with the same knot
 * names in every file. To add a scenario: add an entry to SCENARIOS, write its .ink file, and
 * register the file in src/dialogue/stories.ts (tests check that all three line up).
 *
 * Places are Spots: a map marker or a prop (barn, playset, library box), plus an offset in tiles.
 * The World scene turns a Spot into a tile on open, reachable ground (see grid.ts), so a clue
 * never lands on a fence or inside a building even if the map changes.
 *
 * Plain TypeScript (no Phaser): tested in tests/unit/scenarios.test.ts.
 */
import type { Stage } from './quest';

export type PetId = 'lilly' | 'stormy' | 'cubby';

/** How each pet is drawn. `name` is its key in content/family.json. */
export interface PetLook {
  name: 'dog' | 'cat' | 'cat2';
  sprite: string;
  kind: 'dog' | 'cat';
  /** Frame for hiding or sitting still, and the looping animation when happy or resting. */
  restFrame: number;
  restAnim: string;
}

export const PETS: Record<PetId, PetLook> = {
  lilly: { name: 'dog', sprite: 'lilly', kind: 'dog', restFrame: 12, restAnim: 'lilly-wag' },
  stormy: { name: 'cat', sprite: 'stormy', kind: 'cat', restFrame: 0, restAnim: 'stormy-sit' },
  cubby: { name: 'cat2', sprite: 'cubby', kind: 'cat', restFrame: 0, restAnim: 'cubby-sit' },
};

export const PET_IDS: readonly PetId[] = ['lilly', 'stormy', 'cubby'];

export interface Spot {
  /** A marker in the map's markers layer ... */
  marker?: string;
  /** ... or a prop drawn from tiles named `<prop>_<row>_<col>`: the spot is just below its middle. */
  prop?: string;
  /** Offset in tiles. */
  dx?: number;
  dy?: number;
}

export interface Clue {
  /** Frame in sprites/items.png (drawn by tools/art/make_placeholder_art.py). */
  icon: number;
  spot: Spot;
}

/**
 * A near miss (near-miss.ts): the twins spot the lost pet and it dashes off. `knot` is what is said,
 * in find_<id>.ink. The first clue the twins follow (their choice) has none: it starts with the second. In a clue stage the pet sits on that stage's clue and leaves it behind; while a
 * pet leads the way (find_pet) it turns up part of the way along that walk (`along`, 0 to 1), or at `spot`.
 */
export interface Sighting {
  stage: 'find_clue1' | 'find_clue2' | 'find_clue3' | 'find_pet';
  knot: string;
  along?: number;
  spot?: Spot;
  /** Where the pet runs off to from a clue, when the friend to ask next is too close by to run past. */
  away?: Spot;
}

export interface Scenario {
  id: PetId;
  /** The lost pet. */
  pet: PetId;
  clues: [Clue, Clue, Clue];
  /** Where the lost pet is hiding. */
  hide: Spot;
  /** A pet that walks the twins to the hiding place, from `from` to `to`. */
  guide?: { pet: PetId; from: Spot; to: Spot };
  /** Near misses, in story order. */
  sightings: Sighting[];
  /** Goal lines that differ from the defaults in quest.ts. {pet} and {guide} are filled in. */
  goals: Partial<Record<Stage, string>>;
}

/** Where the pets that are not lost wait: at home, near the front door. */
export const HOME_SPOTS: Record<PetId, Spot> = {
  lilly: { marker: 'home_door', dx: 1, dy: 2 },
  stormy: { marker: 'home_door', dx: -4, dy: 1 },
  cubby: { marker: 'cubby' },
};

export const SCENARIOS: readonly Scenario[] = [
  {
    // Lilly slipped out the back gate after a squirrel: collar tag, muddy paw prints, her tennis
    // ball, then Stormy leads the way to the bushes by the creek.
    id: 'lilly',
    pet: 'lilly',
    clues: [
      { icon: 0, spot: { marker: 'clue_tag' } },
      { icon: 1, spot: { marker: 'clue_prints' } },
      { icon: 2, spot: { marker: 'clue_ball' } },
    ],
    hide: { marker: 'lilly_spot' },
    guide: { pet: 'stormy', from: { marker: 'friend3', dx: 1 }, to: { marker: 'stormy' } },
    sightings: [
      { stage: 'find_clue1', knot: 'seen_clue1' },
      { stage: 'find_clue2', knot: 'seen_clue2' },
      { stage: 'find_clue3', knot: 'seen_clue3', away: { marker: 'archery' } },
      { stage: 'find_pet', knot: 'seen_pet1', spot: { marker: 'archery', dx: 2, dy: 1 } },
    ],
    goals: { find_clue2: 'Find the muddy spot', find_clue3: "Look for {pet}'s ball", find_pet: 'Follow {guide}!' },
  },
  {
    // Stormy chased a butterfly to the goats: her collar bell by the library box, tiny paw prints,
    // gray fur on the goat fence, then Lilly sniffs the way to the warm hay by the barn.
    id: 'stormy',
    pet: 'stormy',
    clues: [
      { icon: 4, spot: { prop: 'library' } },
      { icon: 5, spot: { marker: 'clue_prints' } },
      { icon: 6, spot: { marker: 'pasture', dx: 5, dy: -2 } },
    ],
    hide: { prop: 'barn' },
    guide: { pet: 'lilly', from: { marker: 'home_door', dx: 1, dy: 2 }, to: { prop: 'barn', dx: 2 } },
    sightings: [
      { stage: 'find_clue1', knot: 'seen_clue1' },
      { stage: 'find_clue2', knot: 'seen_clue2' },
      { stage: 'find_clue3', knot: 'seen_clue3' },
      { stage: 'find_pet', knot: 'seen_pet1', along: 0.7 },
    ],
    goals: {
      find_clue1: 'Look for clues by the library box',
      find_clue2: 'Look for tiny paw prints',
      find_clue3: 'Check the goat fence',
      find_pet: 'Follow {guide}!',
    },
  },
  {
    // Cubby wandered off for a sunny nap: her toy mouse, a feather toy, a yarn ball, then Stormy
    // leads the way to the playground, where Cubby is asleep under the curly slide.
    id: 'cubby',
    pet: 'cubby',
    clues: [
      { icon: 7, spot: { marker: 'clue_tag' } },
      { icon: 8, spot: { marker: 'clue_prints' } },
      { icon: 9, spot: { marker: 'clue_ball' } },
    ],
    hide: { prop: 'playset' },
    guide: { pet: 'stormy', from: { marker: 'friend3', dx: 1 }, to: { prop: 'playset', dx: 2 } },
    // the longest walk of the three stories, so Cubby turns up twice along it
    sightings: [
      { stage: 'find_clue1', knot: 'seen_clue1' },
      { stage: 'find_clue2', knot: 'seen_clue2' },
      { stage: 'find_clue3', knot: 'seen_clue3', away: { marker: 'home_door', dy: 3 } },
      { stage: 'find_pet', knot: 'seen_pet1', along: 0.3 },
      { stage: 'find_pet', knot: 'seen_pet2', along: 0.65 },
    ],
    goals: {
      find_clue1: "Look for {pet}'s toy mouse",
      find_clue2: 'Look for a feather',
      find_clue3: 'Look for a ball of yarn',
      find_pet: 'Follow {guide}!',
    },
  },
];

export function scenarioById(id: string): Scenario {
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0]!;
}

/** The goal line for a stage in a scenario, before names are filled in. */
export function goalFor(s: Scenario, stage: Stage, fallback: string): string {
  return s.goals[stage] ?? fallback;
}

/** Title-screen label, e.g. "Scenario 2 of 3: Stormy is lost". */
export function scenarioLabel(s: Scenario, petName: string): string {
  return `Scenario ${SCENARIOS.indexOf(s) + 1} of ${SCENARIOS.length}: ${petName} is lost`;
}

// ---------------------------------------------------------------- choosing and remembering

/** Minimal storage interface so tests can pass a fake instead of window.localStorage. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const LAST_KEY = 'twin-adventure.last-scenario';

/** The scenario the title screen offers first: the one after the last one played (Lilly the first time). */
export function defaultScenario(store: KeyValueStore | null): Scenario {
  let last: string | null = null;
  try {
    last = store?.getItem(LAST_KEY) ?? null;
  } catch {
    last = null;
  }
  const i = SCENARIOS.findIndex((s) => s.id === last);
  return SCENARIOS[i < 0 ? 0 : (i + 1) % SCENARIOS.length]!;
}

/** Remember that this scenario was started, so next time the title screen offers the next one. */
export function rememberScenario(store: KeyValueStore | null, s: Scenario): void {
  try {
    store?.setItem(LAST_KEY, s.id);
  } catch {
    // private browsing: the rotation just starts over next visit
  }
}

/** The next or previous scenario in the list, wrapping around (arrow keys on the title screen). */
export function stepScenario(s: Scenario, by: number): Scenario {
  const n = SCENARIOS.length;
  return SCENARIOS[(((SCENARIOS.indexOf(s) + by) % n) + n) % n]!;
}

// ---------------------------------------------------------------- the one being played
// Shared state, like input-state.ts: the title screen sets it, World, HUD and End read it.
let current: Scenario = SCENARIOS[0]!;

export function setScenario(s: Scenario): void {
  current = s;
}

export function scenario(): Scenario {
  return current;
}

// ---------------------------------------------------------------- places
export interface TilePos {
  x: number;
  y: number;
}

/** Tiles of each prop on the map, from tile names like `barn_2_3` (prop name, row, column). */
export function propTiles(cells: Iterable<{ name: string; x: number; y: number }>): Map<string, TilePos[]> {
  const out = new Map<string, TilePos[]>();
  for (const c of cells) {
    const m = /^(.+)_\d+_\d+$/.exec(c.name);
    if (!m) continue;
    const list = out.get(m[1]!) ?? [];
    list.push({ x: c.x, y: c.y });
    out.set(m[1]!, list);
  }
  return out;
}

/** The tile a Spot means, before it is moved onto open ground; undefined if its marker or prop isn't on this map. */
export function spotTile(spot: Spot, markers: Map<string, TilePos>, props: Map<string, TilePos[]>): TilePos | undefined {
  let base: TilePos | undefined;
  if (spot.marker) base = markers.get(spot.marker);
  else if (spot.prop) {
    const cells = props.get(spot.prop);
    if (cells?.length) {
      const xs = cells.map((c) => c.x);
      base = { x: Math.floor((Math.min(...xs) + Math.max(...xs)) / 2), y: Math.max(...cells.map((c) => c.y)) + 1 };
    }
  }
  return base && { x: base.x + (spot.dx ?? 0), y: base.y + (spot.dy ?? 0) };
}
