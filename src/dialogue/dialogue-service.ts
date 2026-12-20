import { Story } from 'inkjs';
import storyJson from '../../content/dialogue/find_lilly.ink';

export interface Line {
  speaker: string;
  text: string;
}

export interface Step {
  line?: Line;
  choices?: string[];
  done: boolean;
}

/** Thin wrapper over inkjs: start a knot, then pull lines and answer choices one at a time. */
export class DialogueService {
  private story = new Story(storyJson);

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
      return { line: { speaker: this.speaker(), text }, done: false };
    }
    if (this.story.currentChoices.length) {
      return { choices: this.story.currentChoices.map((c) => c.text), done: false };
    }
    return { done: true };
  }

  choose(i: number): void {
    this.story.ChooseChoiceIndex(i);
  }

  private speaker(): string {
    for (const t of this.story.currentTags ?? []) {
      const m = /^speaker:\s*(.+)$/.exec(t.trim());
      if (m) return m[1];
    }
    return '';
  }
}
