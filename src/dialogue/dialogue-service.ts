import { Story } from 'inkjs';
import { HOUSE_STORY, QUEST_STORY, SMALL_TALK_STORY, STORIES } from './stories';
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
 * from it. Small talk about the night, the snow and the Christmas lights (`talk_...`) has its own
 * file too (small_talk.ink), and so do the things inside the house (`house_...`, house.ink).
 */
export class DialogueService {
  private readonly scenarioStory: Story;
  private readonly questStory: Story;
  private readonly smallTalkStory: Story;
  private readonly houseStory: Story;
  private story: Story;
  /** The knot to go on with after the small talk that opened the conversation. */
  private then?: string;

  constructor(json: string = STORIES[scenario().id], quests: string = QUEST_STORY, smallTalk: string = SMALL_TALK_STORY, house: string = HOUSE_STORY) {
    this.scenarioStory = new Story(json);
    this.questStory = new Story(quests);
    this.smallTalkStory = new Story(smallTalk);
    this.houseStory = new Story(house);
    this.story = this.scenarioStory;
  }

  private storyFor(knot: string): Story {
    if (knot.startsWith('talk_')) return this.smallTalkStory;
    if (knot.startsWith('house_')) return this.houseStory;
    return knot.startsWith('q_') ? this.questStory : this.scenarioStory;
  }

  setVars(vars: Record<string, string>): void {
    for (const story of [this.scenarioStory, this.questStory, this.smallTalkStory, this.houseStory]) {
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
   * which a choice sets (Dad's golf invite sets "course" or "topgolf"). Empty when there is none.
   */
  outcome(): string {
    if (this.story.variablesState.GetVariableWithName('outcome') === null) return '';
    const v: unknown = this.story.variablesState.$('outcome');
    return typeof v === 'string' ? v : '';
  }

  /** Start a conversation, after the lines of `opener` when there is one. */
  start(knot: string, opener?: string): void {
    this.then = undefined;
    if (opener && this.hasKnot(opener)) {
      this.start(opener);
      this.then = knot;
      return;
    }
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
    if (this.then) {
      this.start(this.then);
      return this.next();
    }
    return { done: true };
  }

  choose(i: number): void {
    this.story.ChooseChoiceIndex(i);
  }
}
