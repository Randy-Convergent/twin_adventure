/**
 * Every quest in the game, as data for the quest log (quest-log.ts).
 *
 * The main quest is the lost-pet intro (quest.ts): the scenario picked on the title screen decides
 * its goal lines. Once the pet is home the neighborhood is free to explore, and side quests unlock
 * after it (`after: [INTRO_QUEST]`). Each minigame comes with a quest that introduces it, and the
 * minigame stays locked until that quest is done (see CLAUDE.md).
 *
 * Plain TypeScript: tested in tests/unit/quests.test.ts.
 */
import type { QuestDef } from './quest-log';
import { introQuest } from './quest';
import type { Scenario } from './scenarios';

/** Every quest, for this scenario: the intro first. */
export function allQuests(s: Scenario): QuestDef[] {
  return [introQuest(s.goals)];
}
