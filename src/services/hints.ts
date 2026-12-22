/**
 * Hints for when the twins are stuck. Plain TypeScript with no Phaser in it (tests/unit/hints.test.ts).
 *
 * When a quest step goes on for a while with no progress, someone in the family or a friend calls
 * on the walkie-talkie with a hint. The HUD shows it on a small card (ui/hint-card.ts) that never
 * stops the game. The first hint is a nudge; the next ones say exactly where to go and what to do.
 *
 * What people say is in the dialogue files: a knot named `stuck` in each find_<pet>.ink, with a
 * line per story stage, and `q_<quest>_stuck` in quests.ink, with a line per step of that quest.
 * Every quest needs one (a test checks it). The lines never mention the yellow arrow, because the
 * Settings page can turn it off.
 */
import type { QuestLog } from './quest-log';
import { INTRO_QUEST } from './save';

/** What the twins may be stuck on: the knot with its hints, and the variables the knot reads. */
export interface HintTopic {
  /** Changes whenever there is progress, which starts the wait again. */
  key: string;
  knot: string;
  vars: Record<string, string>;
  /** How long to wait before each hint (ms); the last wait repeats. */
  waits: readonly number[];
}

/** On a quest step: a nudge after two minutes, a clear hint a minute and a half later, then only now and then. */
export const STEP_WAITS: readonly number[] = [120_000, 90_000, 300_000];
/** Free to explore with no quest going: only an occasional idea of who to visit. */
export const EXPLORE_WAITS: readonly number[] = [300_000];

/** The knot for when no quest is going but someone has one to offer. */
export const EXPLORE_KNOT = 'q_explore_stuck';

/**
 * What a hint should be about now: the quest the HUD is following, or, with no quest going, a
 * person who has one to offer. Nothing at the very start (the parents speak first) or once every
 * quest is done.
 */
export function hintTopic(log: QuestLog): HintTopic | undefined {
  const quest = log.tracked();
  const step = quest && log.step(quest.id);
  if (quest && step) {
    if (quest.id === INTRO_QUEST && step.id === 'intro') return undefined;
    return {
      key: `${quest.id}.${step.id}.${log.count(quest.id)?.have ?? 0}`,
      knot: quest.id === INTRO_QUEST ? 'stuck' : `q_${quest.id}_stuck`,
      vars: { step: step.id },
      waits: STEP_WAITS,
    };
  }
  const offer = log.quests.find((d) => d.giver && log.state(d.id) === 'available');
  return offer && { key: `offer.${offer.id}`, knot: EXPLORE_KNOT, vars: { giver: offer.giver! }, waits: EXPLORE_WAITS };
}

/** Coming this much closer to the goal (px) counts as progress: a long walk isn't being stuck. */
export const CLOSER = 640;

/** Counts the time since the last progress and says when a hint is due. */
export class HintClock {
  private key?: string;
  private waited = 0;
  private given = 0;
  private closest = Infinity;

  /**
   * One frame of play. `distance` is how far the goal is (px), if it has a place. Returns 1 when
   * the first hint on this topic is due, 2 for the second and so on, otherwise 0. Don't call it
   * while the twins are busy (talking, in a minigame, looking at the map): that time doesn't count.
   */
  update(dtMs: number, topic: HintTopic | undefined, distance?: number): number {
    if (topic?.key !== this.key) {
      this.key = topic?.key;
      this.given = 0;
      this.waited = 0;
      this.closest = distance ?? Infinity;
    }
    if (!topic) return 0;
    if (distance !== undefined) {
      if (this.closest === Infinity) this.closest = distance;
      else if (distance <= this.closest - CLOSER) {
        this.closest = distance;
        this.waited = 0;
      }
    }
    this.waited += dtMs;
    if (this.waited < topic.waits[Math.min(this.given, topic.waits.length - 1)]!) return 0;
    this.waited = 0;
    this.given += 1;
    return this.given;
  }

  /** The twins found something else fun to do (a minigame, a book): wait the full time again. */
  rest(): void {
    this.waited = 0;
  }
}

/** How long a hint stays up (ms): plenty of time for a 2nd or 3rd grader to look up and read it. */
export function hintTime(text: string): number {
  return 5000 + 90 * text.length;
}
