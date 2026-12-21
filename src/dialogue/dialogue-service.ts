import { Story } from 'inkjs';
import { QUEST_STORY, STORIES } from './stories';
import { scenario } from '../services/scenarios';
import { parseTags } from './tags';

export interface Line {
  speaker: string;
  text: string;
  /** A picture to show while this line is up (`# show: drawing`). */
  show?: string;
}

export interface Step {
  line?: Line;
  choices?: string[];
  done: boolean;
}

/**
 * Thin wrapper over inkjs: start a knot, then pull lines and answer choices one at a time.
 * Each lost-pet scenario has its own .ink file; this plays the one for the scenario being played.
 * The side quests share one more file (content/dialogue/quests.ink): knots named `q_...` come
 * from it.
 */
export class DialogueService {
  private readonly scenarioStory: Story;
  private readonly questStory: Story;
  private story: Story;

  constructor(json: string = STORIES[scenario().id], quests: string = QUEST_STORY) {
    this.scenarioStory = new Story(json);
    this.questStory = new Story(quests);
    this.story = this.scenarioStory;
  }

  private storyFor(knot: string): Story {
    return knot.startsWith('q_') ? this.questStory : this.scenarioStory;
  }

  setVars(vars: Record<string, string>): void {
    for (const story of [this.scenarioStory, this.questStory]) {
      for (const [k, v] of Object.entries(vars)) {
        // only variables the .ink file declares; others are ignored
        if (story.variablesState.GetVariableWithName(k) !== null) story.variablesState.$(k, v);
      }
    }
  }

  hasKnot(knot: string): boolean {
    return this.storyFor(knot).KnotContainerWithName(knot) !== null;
  }

  /**
   * What the last conversation decided, for the game to act on: the story's `outcome` variable,
   * which a choice sets (Dad's golf invite sets "range" or "course"). Empty when there is none.
   */
  outcome(): string {
    if (this.story.variablesState.GetVariableWithName('outcome') === null) return '';
    const v: unknown = this.story.variablesState.$('outcome');
    return typeof v === 'string' ? v : '';
  }

  start(knot: string): void {
    this.story = this.storyFor(knot);
    this.story.ChoosePathString(knot);
  }

  next(): Step {
    while (this.story.canContinue) {
      const text = (this.story.Continue() ?? '').trim();
      if (!text) continue;
      const { speaker, show } = parseTags(this.story.currentTags);
      return { line: show ? { speaker, text, show } : { speaker, text }, done: false };
    }
    if (this.story.currentChoices.length) {
      return { choices: this.story.currentChoices.map((c) => c.text), done: false };
    }
    return { done: true };
  }

  choose(i: number): void {
    this.story.ChooseChoiceIndex(i);
  }
}
