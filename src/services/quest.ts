/**
 * The lost-pet story, the game's intro quest. It is plain TypeScript with no Phaser in it, so it
 * is easy to test (tests/unit/quest.test.ts). The quest log (quest-log.ts) runs it along with any
 * side quests; this file knows the story's stages.
 *
 * Every scenario (Lilly, Stormy or Cubby is lost: see scenarios.ts) has the same shape: talk to
 * the parents, then three times find a clue and ask a friend, then find the pet and take it home.
 * The scenario decides what the clues are, where they lie and where the pet hides; this file only
 * knows the order. The World scene sends events in; the quest answers with what changed.
 */

import { QuestLog, type EventMatch, type QuestDef, type QuestEvent as QuestLogEvent } from './quest-log';
import { INTRO_QUEST, type SavedQuest } from './save';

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

/** Events the World scene sends (see quest-log.ts for the general shape). */
export type QuestEvent = QuestLogEvent;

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

/** The intro quest's id (the lost-pet story) in the quest log and in saves. */
export { INTRO_QUEST };

/** What finishes each stage of the lost-pet story. */
const INTRO_WHEN: Record<Exclude<Stage, 'done'>, EventMatch> = {
  intro: { type: 'talked', who: 'parent' },
  find_clue1: { type: 'picked', item: 'clue1' },
  ask_friend1: { type: 'talked', who: 'friend1' },
  find_clue2: { type: 'picked', item: 'clue2' },
  ask_friend2: { type: 'talked', who: 'friend2' },
  find_clue3: { type: 'picked', item: 'clue3' },
  ask_friend3: { type: 'talked', who: 'friend3' },
  find_pet: { type: 'found_pet' },
  go_home: { type: 'reached', marker: 'home_door' },
};

/**
 * The lost-pet story as a quest for the quest log: one step per stage, named after the stage.
 * A scenario can give its own goal lines (Scenario.goals).
 */
export function introQuest(goals: Partial<Record<Stage, string>> = {}): QuestDef {
  return {
    id: INTRO_QUEST,
    title: '{pet} is lost!',
    kind: 'main',
    steps: ORDER.filter((st): st is Exclude<Stage, 'done'> => st !== 'done').map((st) => ({
      id: st, goal: goals[st] ?? STAGES[st].goal, target: STAGES[st].target, when: INTRO_WHEN[st],
    })),
  };
}

/**
 * The game's quests: the lost-pet story first, then whatever side quests are given. It wraps the
 * QuestLog (quest-log.ts) and keeps the story's view of it: the current stage, and the clues found.
 */
export class Quest {
  readonly log: QuestLog;

  /** Start at a stage, or from a save's quests (a saved game picks up where it was). */
  constructor(start: Stage | Record<string, SavedQuest> = {}, quests: readonly QuestDef[] = [introQuest()]) {
    const saved = typeof start === 'string' ? { [INTRO_QUEST]: start === 'done' ? { state: 'done' as const } : { state: 'active' as const, step: start } } : start;
    this.log = new QuestLog(quests, saved);
  }

  /** The story's stage: the intro quest's step, or 'done' once it is finished. */
  get stage(): Stage {
    if (this.log.state(INTRO_QUEST) === 'done') return 'done';
    return (this.log.step(INTRO_QUEST)?.id as Stage | undefined) ?? 'intro';
  }

  get info(): StageInfo {
    return STAGES[this.stage];
  }

  /** The clues found so far: those of the stages already passed. */
  get clues(): Set<ClueSlot> {
    const at = ORDER.indexOf(this.stage);
    return new Set(CLUE_SLOTS.filter((c) => ORDER.indexOf(CLUE_STAGE[c]) < at));
  }

  /** True if this clue can be picked up now (it sparkles only then). */
  canPick(item: ClueSlot): boolean {
    return this.stage === CLUE_STAGE[item];
  }

  /** Apply an event to every quest. Returns the story's new stage if it changed, otherwise null. */
  handle(e: QuestEvent): Stage | null {
    const before = this.stage;
    this.log.handle(e);
    return this.stage === before ? null : this.stage;
  }
}

/** Fill {placeholders} in a goal line with names from content/family.json. */
export function fillNames(text: string, names: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => names[k] ?? m);
}
