import { Story } from 'inkjs';
import { STORIES } from './stories';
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
 */
export class DialogueService {
  private story: Story;

  constructor(json: string = STORIES[scenario().id]) {
    this.story = new Story(json);
  }

  setVars(vars: Record<string, string>): void {
    for (const [k, v] of Object.entries(vars)) {
      // only variables the .ink file declares; others are ignored
      if (this.story.variablesState.GetVariableWithName(k) !== null) this.story.variablesState.$(k, v);
    }
  }

  hasKnot(knot: string): boolean {
    return this.story.KnotContainerWithName(knot) !== null;
  }

  start(knot: string): void {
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
