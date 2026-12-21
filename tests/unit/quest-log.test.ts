import { describe, expect, it } from 'vitest';
import { QuestLog, matches, type QuestDef } from '../../src/services/quest-log';

const intro: QuestDef = {
  id: 'intro', title: 'Intro', kind: 'main',
  steps: [
    { id: 'talk', goal: 'Talk to Mom', when: { type: 'talked', who: 'parent' } },
    { id: 'home', goal: 'Go home', when: { type: 'reached', marker: 'home_door' } },
  ],
};
const hoops: QuestDef = {
  id: 'hoops', title: 'Hoops', kind: 'side', giver: 'friend3', after: ['intro'],
  steps: [
    { id: 'shoot', goal: 'Make 3 baskets', when: { type: 'played', game: 'hoops', score: { min: 3 } } },
    { id: 'tell', goal: 'Tell Olivia', when: { type: 'talked', who: 'friend3' } },
  ],
};
const reader: QuestDef = {
  id: 'reader', title: 'Reader', kind: 'side', after: ['intro'],
  steps: [{ id: 'read', goal: 'Read 2 books', when: { type: 'read' }, times: 2 }],
};
const all = [intro, hoops, reader];

describe('quest log', () => {
  it('matches events by type, exact fields and minimums', () => {
    const m = { type: 'played', game: 'hoops', score: { min: 3 } } as const;
    expect(matches(m, { type: 'played', game: 'hoops', score: 3 })).toBe(true);
    expect(matches(m, { type: 'played', game: 'hoops', score: 2 })).toBe(false);
    expect(matches(m, { type: 'played', game: 'archery', score: 9 })).toBe(false);
    expect(matches(m, { type: 'played', game: 'hoops' })).toBe(false);
    expect(matches({ type: 'read' }, { type: 'read', book: 'x' })).toBe(true);
  });

  it('starts the intro at once and keeps side quests locked until it is done', () => {
    const log = new QuestLog(all);
    expect(log.state('intro')).toBe('active');
    expect(log.step('intro')?.id).toBe('talk');
    expect(log.state('hoops')).toBe('locked');
    expect(log.tracked()?.id).toBe('intro');
    expect(log.handle({ type: 'talked', who: 'friend3' })).toEqual([]);
    log.handle({ type: 'talked', who: 'parent' });
    const changes = log.handle({ type: 'reached', marker: 'home_door' });
    expect(changes).toEqual([{ quest: 'intro', kind: 'done' }, { quest: 'reader', kind: 'started' }]);
    // a quest with a giver waits for that person; one without starts by itself
    expect(log.state('hoops')).toBe('available');
    expect(log.offeredBy('friend3')?.id).toBe('hoops');
    expect(log.offeredBy('friend1')).toBeUndefined();
    expect(log.tracked()?.id).toBe('reader');
  });

  it('runs a side quest from its giver to the end, counting events where a step needs several', () => {
    const log = new QuestLog(all, { intro: { state: 'done' } });
    expect(log.start('hoops')).toBe(true);
    expect(log.start('hoops')).toBe(false);
    expect(log.handle({ type: 'played', game: 'hoops', score: 1 })).toEqual([]);
    expect(log.handle({ type: 'played', game: 'hoops', score: 4 })).toEqual([{ quest: 'hoops', kind: 'step' }]);
    expect(log.handle({ type: 'talked', who: 'friend3' })).toEqual([{ quest: 'hoops', kind: 'done' }]);
    expect(log.handle({ type: 'read' })).toEqual([{ quest: 'reader', kind: 'count' }]);
    expect(log.count('reader')).toEqual({ have: 1, need: 2 });
    expect(log.handle({ type: 'read' })).toEqual([{ quest: 'reader', kind: 'done' }]);
    expect(log.tracked()).toBeUndefined();
  });

  it('saves and restores, and copes with quest data that changed since', () => {
    const log = new QuestLog(all, { intro: { state: 'done' } });
    log.handle({ type: 'read' });
    const saved = log.toSave();
    expect(saved).toEqual({ intro: { state: 'done' }, hoops: { state: 'available' }, reader: { state: 'active', step: 'read', count: 1 } });
    expect(new QuestLog(all, saved).count('reader')).toEqual({ have: 1, need: 2 });
    // a renamed step goes back to the quest's first step; a count past the need is dropped
    const odd = new QuestLog(all, { intro: { state: 'active', step: 'gone' }, reader: { state: 'active', step: 'read', count: 9 }, ghost: { state: 'done' } });
    expect(odd.step('intro')?.id).toBe('talk');
    expect(odd.count('reader')).toEqual({ have: 0, need: 2 });
    expect(odd.state('ghost')).toBeUndefined();
  });

  it('refuses quest data with repeated ids or no steps', () => {
    expect(() => new QuestLog([intro, intro])).toThrow(/twice/);
    expect(() => new QuestLog([{ ...intro, steps: [] }])).toThrow(/no steps/);
  });
});

describe('following a quest', () => {
  const side = (id: string): QuestDef => ({ id, title: id, kind: 'side', steps: [{ id: 's', goal: id, when: { type: 'never' } }] });

  it('follows the chosen side quest, the next one on request, and never over the main quest', () => {
    const log = new QuestLog([side('a'), side('b'), side('c')]);
    expect(log.tracked()?.id).toBe('a');
    expect(log.followNext()?.id).toBe('b');
    expect(log.tracked()?.id).toBe('b');
    expect(log.followNext()?.id).toBe('c');
    expect(log.followNext()?.id).toBe('a'); // wraps around
    expect(log.follow('c')).toBe(true);
    expect(log.followed).toBe('c');
    expect(log.follow('nope')).toBe(false);
    // a finished quest isn't followed any more: the goal line moves on
    log.complete('c');
    expect(log.tracked()?.id).toBe('a');
    // the main quest always comes first
    const withMain = new QuestLog([intro, side('a'), side('b')]);
    withMain.follow('b');
    expect(withMain.tracked()?.id).toBe('intro');
  });
});
