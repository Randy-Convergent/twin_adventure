/**
 * The lost-pet quest as a small state machine. It is plain TypeScript with no Phaser in it, so it
 * is easy to test (tests/unit/quest.test.ts).
 *
 * Every scenario (Lilly, Stormy or Cubby is lost: see scenarios.ts) has the same shape: talk to
 * the parents, then three times find a clue and ask a friend, then find the pet and take it home.
 * The scenario decides what the clues are, where they lie and where the pet hides; this file only
 * knows the order. The World scene sends events in; the quest answers with what changed.
 */

export type Stage =
  | 'intro'
  | 'find_clue1'
  | 'ask_friend1'
  | 'find_clue2'
  | 'ask_friend2'
  | 'find_clue3'
  | 'ask_friend3'
  | 'find_pet'
  | 'go_home'
  | 'done';

export type ClueSlot = 'clue1' | 'clue2' | 'clue3';
export const CLUE_SLOTS: readonly ClueSlot[] = ['clue1', 'clue2', 'clue3'];

export type QuestEvent =
  | { type: 'talked'; who: string }
  | { type: 'picked'; item: ClueSlot }
  | { type: 'found_pet' }
  | { type: 'reached'; marker: string };

export interface StageInfo {
  /**
   * Where the guide arrow points: a marker in the map's "markers" layer, a clue slot (the World
   * scene knows where this scenario put it), or "pet" (the lost pet, or the pet leading the way).
   */
  target: string;
  /** Short goal line for the HUD; a scenario can replace it (see Scenario.goals). */
  goal: string;
}

export const STAGES: Record<Stage, StageInfo> = {
  intro: { target: 'parent', goal: 'Talk to {parents}' },
  find_clue1: { target: 'clue1', goal: 'Look for clues near home' },
  ask_friend1: { target: 'friend1', goal: 'Ask {friend1} if she saw {pet}' },
  find_clue2: { target: 'clue2', goal: 'Look for another clue' },
  ask_friend2: { target: 'friend2', goal: 'Ask {friend2} for help' },
  find_clue3: { target: 'clue3', goal: 'Look for one more clue' },
  ask_friend3: { target: 'friend3', goal: 'Ask {friend3} for help' },
  find_pet: { target: 'pet', goal: 'Find {pet}!' },
  go_home: { target: 'home_door', goal: 'Take {pet} home' },
  done: { target: 'home_door', goal: '{pet} is home!' },
};

/** The stage that makes each clue collectable. */
export const CLUE_STAGE: Record<ClueSlot, Stage> = {
  clue1: 'find_clue1',
  clue2: 'find_clue2',
  clue3: 'find_clue3',
};

/** Every stage, in story order. */
export const ORDER: readonly Stage[] = [
  'intro', 'find_clue1', 'ask_friend1', 'find_clue2', 'ask_friend2', 'find_clue3', 'ask_friend3', 'find_pet', 'go_home', 'done',
];

export class Quest {
  stage: Stage;
  readonly clues = new Set<ClueSlot>();

  /** Start at a stage (a saved game picks up where it was): the clues of earlier stages count as found. */
  constructor(stage: Stage = 'intro') {
    this.stage = stage;
    for (const c of CLUE_SLOTS) if (ORDER.indexOf(CLUE_STAGE[c]) < ORDER.indexOf(stage)) this.clues.add(c);
  }

  get info(): StageInfo {
    return STAGES[this.stage];
  }

  /** True if this clue can be picked up now (it sparkles only then). */
  canPick(item: ClueSlot): boolean {
    return this.stage === CLUE_STAGE[item] && !this.clues.has(item);
  }

  /** Apply an event. Returns the new stage if it changed, otherwise null. */
  handle(e: QuestEvent): Stage | null {
    if (!this.advances(e)) return null;
    if (e.type === 'picked') this.clues.add(e.item);
    this.stage = ORDER[ORDER.indexOf(this.stage) + 1]!;
    return this.stage;
  }

  private advances(e: QuestEvent): boolean {
    const s = this.stage;
    if (s === 'intro') return e.type === 'talked' && e.who === 'parent';
    if (s.startsWith('find_clue')) return e.type === 'picked' && CLUE_STAGE[e.item] === s;
    if (s.startsWith('ask_friend')) return e.type === 'talked' && e.who === s.slice(4);
    if (s === 'find_pet') return e.type === 'found_pet';
    if (s === 'go_home') return e.type === 'reached' && e.marker === 'home_door';
    return false;
  }
}

/** Fill {placeholders} in a goal line with names from content/family.json. */
export function fillNames(text: string, names: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => names[k] ?? m);
}
