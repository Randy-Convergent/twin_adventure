import { describe, expect, it } from 'vitest';
import { INTRO_QUEST, ORDER, Quest, introQuest } from '../../src/services/quest';
import { allQuests } from '../../src/services/quests';
import { SCENARIOS } from '../../src/services/scenarios';

describe('the quests', () => {
  it('starts with the lost-pet story as the main quest, in every scenario', () => {
    for (const s of SCENARIOS) {
      const qs = allQuests(s);
      expect(qs[0]!.id).toBe(INTRO_QUEST);
      expect(qs[0]!.kind).toBe('main');
      // its steps are the story's stages, and the scenario's own goal lines are used
      expect(qs[0]!.steps.map((st) => st.id)).toEqual(ORDER.filter((st) => st !== 'done'));
      for (const [stage, goal] of Object.entries(s.goals)) expect(qs[0]!.steps.find((st) => st.id === stage)?.goal).toBe(goal);
      expect(new Set(qs.map((q) => q.id)).size, 'quest ids are unique').toBe(qs.length);
    }
  });

  it('saves and picks up the story through the quest log', () => {
    const q = new Quest({}, [introQuest()]);
    q.handle({ type: 'talked', who: 'parent' });
    q.handle({ type: 'picked', item: 'clue1' });
    const saved = q.log.toSave();
    expect(saved[INTRO_QUEST]).toEqual({ state: 'active', step: 'ask_friend1', count: 0 });
    const again = new Quest(saved);
    expect(again.stage).toBe('ask_friend1');
    expect([...again.clues]).toEqual(['clue1']);
  });

  it('ends with the story done, and stays done after a reload', () => {
    const q = new Quest('go_home');
    expect(q.handle({ type: 'reached', marker: 'home_door' })).toBe('done');
    expect(new Quest(q.log.toSave()).stage).toBe('done');
  });
});
