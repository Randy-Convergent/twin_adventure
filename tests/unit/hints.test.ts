import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Compiler } from 'inkjs/full';
import type { Story } from 'inkjs';
import { faceFor, family, nameVars } from '../../src/services/family';
import { CLOSER, EXPLORE_KNOT, EXPLORE_WAITS, HintClock, STEP_WAITS, hintTime, hintTopic, type HintTopic } from '../../src/services/hints';
import { INTRO_QUEST, ORDER, STAGES } from '../../src/services/quest';
import { QuestLog } from '../../src/services/quest-log';
import { KEY_QUEST, SIDE_QUESTS, allQuests } from '../../src/services/quests';
import { SCENARIOS, setScenario } from '../../src/services/scenarios';

const [FIRST, SECOND, LATER] = STEP_WAITS as [number, number, number];
const topic = (key: string): HintTopic => ({ key, knot: 'stuck', vars: {}, waits: STEP_WAITS });

describe('the hint clock', () => {
  it('gives a nudge, then a clear hint, then one now and then', () => {
    const c = new HintClock();
    const t = topic('a');
    expect(c.update(FIRST - 1, t)).toBe(0);
    expect(c.update(1, t)).toBe(1);
    expect(c.update(SECOND - 1, t)).toBe(0);
    expect(c.update(1, t)).toBe(2);
    expect(c.update(LATER - 1, t)).toBe(0);
    expect(c.update(1, t)).toBe(3);
    expect(c.update(LATER, t)).toBe(4);
  });

  it('starts over after progress', () => {
    const c = new HintClock();
    c.update(FIRST, topic('a'));
    expect(c.update(FIRST - 1, topic('b'))).toBe(0);
    expect(c.update(1, topic('b'))).toBe(1);
  });

  it('waits again after a minigame, and still remembers the hints it gave', () => {
    const c = new HintClock();
    const t = topic('a');
    c.update(FIRST, t);
    c.update(SECOND - 1, t);
    c.rest();
    expect(c.update(SECOND - 1, t)).toBe(0);
    expect(c.update(1, t)).toBe(2);
  });

  it('a long walk toward the goal is not being stuck, but wandering back and forth is', () => {
    const c = new HintClock();
    const t = topic('a');
    c.update(FIRST - 1, t, 5000);
    expect(c.update(1, t, 5000 - CLOSER)).toBe(0);
    // away and back to where they had already been: no progress
    c.update(FIRST - 2, t, 9000);
    expect(c.update(1, t, 5000 - CLOSER)).toBe(1);
  });

  it('says nothing without a topic', () => {
    const c = new HintClock();
    expect(c.update(FIRST * 10, undefined)).toBe(0);
  });
});

describe('what a hint is about', () => {
  const log = (saved = {}) => new QuestLog(allQuests(SCENARIOS[0]!), saved);
  const done = { [INTRO_QUEST]: { state: 'done' as const } };

  it('is the story first, but not before the parents have spoken', () => {
    const l = log();
    expect(hintTopic(l)).toBeUndefined();
    l.handle({ type: 'talked', who: 'parent' });
    const a = hintTopic(l)!;
    expect(a).toMatchObject({ knot: 'stuck', vars: { step: 'find_clue1' }, waits: STEP_WAITS });
    l.handle({ type: 'picked', item: 'clue1' });
    expect(hintTopic(l)!.key).not.toBe(a.key);
  });

  it('is the side quest being followed', () => {
    const l = log(done);
    l.start('hoops');
    l.start('library');
    expect(hintTopic(l)).toMatchObject({ knot: `q_${l.tracked()!.id}_stuck` });
    l.follow('hoops');
    expect(hintTopic(l)).toMatchObject({ knot: 'q_hoops_stuck', vars: { step: 'find_ball' } });
  });

  it('is someone with a quest to offer when none is going, and nothing once all are done', () => {
    const l = log(done);
    expect(hintTopic(l)).toMatchObject({ knot: 'q_key_stuck', vars: { step: 'look' } }); // the pet's key comes first
    l.complete(KEY_QUEST.id);
    expect(hintTopic(l)).toMatchObject({ knot: EXPLORE_KNOT, waits: EXPLORE_WAITS });
    for (const q of SIDE_QUESTS) l.complete(q.id);
    expect(hintTopic(l)).toBeUndefined();
  });
});

describe('what people say in a hint', () => {
  const load = (file: string) => new Compiler(readFileSync(`content/dialogue/${file}.ink`, 'utf8')).Compile();

  /** The hint a knot gives, checked the way the HUD shows it: one line that fits the card. */
  function hint(story: Story, knot: string, vars: Record<string, string>, target: string | undefined): string {
    const at = `${knot} ${JSON.stringify(vars)}`;
    expect(story.KnotContainerWithName(knot), at).not.toBeNull();
    for (const [k, v] of Object.entries({ ...nameVars(0), ...vars })) {
      if (story.variablesState.GetVariableWithName(k) !== null) story.variablesState.$(k, v);
    }
    story.ChoosePathString(knot);
    const lines: string[] = [];
    let speaker = '';
    while (story.canContinue) {
      const text = story.Continue()!.trim();
      if (!text) continue;
      lines.push(text);
      speaker = (story.currentTags ?? []).find((t) => t.startsWith('speaker:'))?.slice(8).trim() ?? '';
    }
    expect(lines, at).toHaveLength(1);
    expect(lines[0]!.length, `${at}: short enough for the card`).toBeLessThanOrEqual(95);
    // a family member or a friend calls, never the twins, and never the person the twins should go to
    expect(faceFor(speaker)?.portrait, `${at}: ${speaker}`).toBeTruthy();
    expect(family.twins.map((t) => t.name), at).not.toContain(speaker);
    const person = { parent: family.parent, parent2: family.parent2, friend1: family.friend1, friend2: family.friend2, friend3: family.friend3 }[target ?? ''];
    expect(speaker, at).not.toBe(person?.name);
    expect(lines[0]!.toLowerCase(), at).not.toMatch(/arrow points|yellow arrow|detective/);
    return lines[0]!;
  }

  for (const sc of SCENARIOS) {
    it(`covers every stage of the ${sc.id} story, with a clearer second hint`, () => {
      setScenario(sc);
      const story = load(`find_${sc.id}`);
      for (const stage of ORDER.filter((s) => s !== 'intro' && s !== 'done')) {
        const [a, b] = ['1', '2'].map((n) => hint(story, 'stuck', { stage, hint: n }, STAGES[stage].target));
        expect(a, stage).not.toBe(b);
      }
      setScenario(SCENARIOS[0]!);
    });
  }

  it('covers every step of every side quest, with a clearer second hint', () => {
    const story = load('quests');
    for (const q of [...SIDE_QUESTS, KEY_QUEST]) {
      for (const st of q.steps) {
        const [a, b] = ['1', '2'].map((n) => hint(story, `q_${q.id}_stuck`, { stage: 'done', step: st.id, hint: n }, st.target));
        expect(a, `${q.id}.${st.id}`).not.toBe(b);
      }
    }
  });

  it('names whoever has a quest to offer', () => {
    const story = load('quests');
    for (const giver of new Set(SIDE_QUESTS.map((q) => q.giver!))) {
      const who = family[giver as 'parent'].name;
      expect(hint(story, EXPLORE_KNOT, { stage: 'done', giver, hint: '1' }, giver)).toContain(who);
    }
  });

  it('stays up long enough to read', () => {
    expect(hintTime('Go say hi!')).toBeGreaterThan(5000);
    expect(hintTime('x'.repeat(95))).toBeGreaterThan(12_000);
  });
});
