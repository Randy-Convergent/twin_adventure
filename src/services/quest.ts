/**
 * The "Find Lilly" quest as a small state machine. It is plain TypeScript with no Phaser in it,
 * so it is easy to test (tests/unit/quest.test.ts) and later to move onto the full quest system
 * (task 1.1 / 5.2 in the spec).
 *
 * Each stage names the map marker the player should head to next and the line shown in the
 * HUD. The World scene sends events in; the quest answers with what changed.
 */

export type Stage =
  | 'intro'
  | 'find_tag'
  | 'ask_friend1'
  | 'find_prints'
  | 'ask_friend2'
  | 'find_ball'
  | 'ask_friend3'
  | 'find_lilly'
  | 'go_home'
  | 'done';

export type QuestEvent =
  | { type: 'talked'; who: string }
  | { type: 'picked'; item: 'clue_tag' | 'clue_prints' | 'clue_ball' }
  | { type: 'found_lilly' }
  | { type: 'reached'; marker: string };

export interface StageInfo {
  /** Marker in the map's "markers" layer that the guide arrow points at. */
  target: string;
  /** Short goal line for the HUD. */
  goal: string;
}

export const STAGES: Record<Stage, StageInfo> = {
  intro: { target: 'parent', goal: 'Talk to {parents}' },
  find_tag: { target: 'clue_tag', goal: 'Look for clues near home' },
  ask_friend1: { target: 'friend1', goal: 'Ask {friend1} if she saw {dog}' },
  find_prints: { target: 'clue_prints', goal: 'Find the muddy spot' },
  ask_friend2: { target: 'friend2', goal: 'Ask {friend2} for help' },
  find_ball: { target: 'clue_ball', goal: "Look for {dog}'s ball" },
  ask_friend3: { target: 'friend3', goal: 'Ask {friend3} for help' },
  find_lilly: { target: 'lilly_spot', goal: 'Follow {cat}!' },
  go_home: { target: 'home_door', goal: 'Take {dog} home' },
  done: { target: 'home_door', goal: '{dog} is home!' },
};

/** Clues in the order they unlock, with the stage that makes each one collectable. */
export const CLUE_STAGE: Record<'clue_tag' | 'clue_prints' | 'clue_ball', Stage> = {
  clue_tag: 'find_tag',
  clue_prints: 'find_prints',
  clue_ball: 'find_ball',
};

export class Quest {
  stage: Stage;
  readonly clues = new Set<string>();

  constructor(stage: Stage = 'intro') {
    this.stage = stage;
  }

  get info(): StageInfo {
    return STAGES[this.stage];
  }

  /** True if this clue can be picked up now (it sparkles only then). */
  canPick(item: keyof typeof CLUE_STAGE): boolean {
    return this.stage === CLUE_STAGE[item] && !this.clues.has(item);
  }

  /** Apply an event. Returns the new stage if it changed, otherwise null. */
  handle(e: QuestEvent): Stage | null {
    const next = this.next(e);
    if (!next || next === this.stage) return null;
    if (e.type === 'picked') this.clues.add(e.item);
    this.stage = next;
    return next;
  }

  private next(e: QuestEvent): Stage | null {
    switch (this.stage) {
      case 'intro':
        return e.type === 'talked' && e.who === 'parent' ? 'find_tag' : null;
      case 'find_tag':
        return e.type === 'picked' && e.item === 'clue_tag' ? 'ask_friend1' : null;
      case 'ask_friend1':
        return e.type === 'talked' && e.who === 'friend1' ? 'find_prints' : null;
      case 'find_prints':
        return e.type === 'picked' && e.item === 'clue_prints' ? 'ask_friend2' : null;
      case 'ask_friend2':
        return e.type === 'talked' && e.who === 'friend2' ? 'find_ball' : null;
      case 'find_ball':
        return e.type === 'picked' && e.item === 'clue_ball' ? 'ask_friend3' : null;
      case 'ask_friend3':
        return e.type === 'talked' && e.who === 'friend3' ? 'find_lilly' : null;
      case 'find_lilly':
        return e.type === 'found_lilly' ? 'go_home' : null;
      case 'go_home':
        return e.type === 'reached' && e.marker === 'home_door' ? 'done' : null;
      case 'done':
        return null;
    }
  }
}

/** Fill {placeholders} in a goal line with names from content/family.json. */
export function fillNames(text: string, names: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => names[k] ?? m);
}
