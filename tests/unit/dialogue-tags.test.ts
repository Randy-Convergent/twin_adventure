import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Compiler } from 'inkjs/full';
import { PICTURES, parseTags } from '../../src/dialogue/tags';

describe('dialogue line tags', () => {
  it('reads the speaker and a picture to show', () => {
    expect(parseTags(['speaker: Olivia', ' show: drawing '])).toEqual({ speaker: 'Olivia', show: 'drawing' });
    expect(parseTags(['speaker: Mom'])).toEqual({ speaker: 'Mom' });
    expect(parseTags(['mood: happy'])).toEqual({ speaker: '' });
    expect(parseTags(null)).toEqual({ speaker: '' });
  });

  it('every picture a line shows exists', () => {
    const src = ['lilly', 'stormy', 'cubby'].map((id) => readFileSync(`content/dialogue/find_${id}.ink`, 'utf8')).join('\n');
    const shown = [...src.matchAll(/#\s*show:\s*([\w-]+)/g)].map((m) => m[1]!);
    expect(shown.length).toBeGreaterThan(0);
    for (const k of shown) {
      expect(PICTURES as readonly string[], k).toContain(k);
      expect(existsSync(`public/assets/pictures/${k}.png`), k).toBe(true);
    }
  });

  it('Olivia shows her drawing right after she offers to', () => {
    const story = new Compiler(readFileSync('content/dialogue/find_lilly.ink', 'utf8')).Compile();
    story.variablesState.$('friend3_name', 'Olivia');
    story.variablesState.$('dog', 'Lilly');
    let seen = false;
    for (let visit = 0; visit < 6 && !seen; visit++) { // her chat lines are shuffled: each comes up within 3 visits
      story.ChoosePathString('friend3');
      const lines: { text: string; tags: ReturnType<typeof parseTags> }[] = [];
      while (story.canContinue) {
        const text = story.Continue()!.trim();
        if (text) lines.push({ text, tags: parseTags(story.currentTags) });
      }
      const i = lines.findIndex((l) => /drawing\?/.test(l.text));
      if (i < 0) continue;
      seen = true;
      expect(lines[i + 1]?.tags).toEqual({ speaker: 'Olivia', show: 'drawing' });
      expect(lines[i + 1]?.text).toMatch(/Lilly/);
    }
    expect(seen).toBe(true);
  });
});
