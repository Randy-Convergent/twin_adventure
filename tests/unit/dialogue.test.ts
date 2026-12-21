import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Compiler } from 'inkjs/full';
import { Story } from 'inkjs';

const src = readFileSync('content/dialogue/find_lilly.ink', 'utf8');

function play(story: Story, knot: string, vars: Record<string, string> = {}) {
  for (const [k, v] of Object.entries(vars)) story.variablesState.$(k, v);
  story.ChoosePathString(knot);
  const lines: { speaker: string; text: string }[] = [];
  for (let guard = 0; guard < 50; guard++) {
    while (story.canContinue) {
      const text = story.Continue()!.trim();
      const tag = (story.currentTags ?? []).find((t) => t.startsWith('speaker:'));
      if (text) lines.push({ speaker: tag?.slice(8).trim() ?? '', text });
    }
    if (!story.currentChoices.length) break;
    story.ChooseChoiceIndex(0);
  }
  return lines;
}

describe('find_lilly.ink', () => {
  const compiler = new Compiler(src);
  const story = compiler.Compile();

  it('compiles without errors or warnings', () => {
    expect(compiler.errors).toEqual([]);
    expect(compiler.warnings).toEqual([]);
  });

  it('has a knot for every character and clue the game uses', () => {
    for (const k of ['intro', 'parent', 'parent2', 'friend1', 'friend2', 'friend3', 'stormy', 'cubby', 'clue_tag', 'clue_prints', 'clue_ball', 'reunion', 'home_end']) {
      expect(story.KnotContainerWithName(k), k).not.toBeNull();
    }
  });

  it('uses the names from the game, with a speaker on every line', () => {
    const lines = play(story, 'intro', { leader: 'Amelia', other: 'Madison', parent_name: 'Dad', parent2_name: 'Mom' });
    expect(lines[0]).toEqual({ speaker: 'Mom', text: 'Amelia! Madison! Come quick!' });
    expect(lines[1].speaker).toBe('Dad');
    expect(lines.every((l) => l.speaker)).toBe(true);
  });

  it('every knot gives each line a speaker', () => {
    for (const k of ['parent', 'parent2', 'friend1', 'friend2', 'friend3', 'stormy', 'cubby', 'clue_tag', 'clue_ball', 'reunion', 'home_end']) {
      for (const stage of ['find_tag', 'go_home']) {
        for (const l of play(story, k, { stage })) expect(l.speaker, `${k}: ${l.text}`).not.toBe('');
      }
    }
  });

  it('friends give the clue only at the right stage', () => {
    const helpful = play(story, 'friend1', { stage: 'ask_friend1' }).map((l) => l.text).join(' ');
    expect(helpful).toMatch(/squirrel/);
    const chat = play(story, 'friend1', { stage: 'find_ball' });
    expect(chat).toHaveLength(1);
  });

  it('never calls the twins "detectives" (the parent asked for that)', () => {
    expect(src.toLowerCase()).not.toContain('detective');
  });
});
