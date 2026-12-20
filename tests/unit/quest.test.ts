import { describe, expect, it } from 'vitest';
import { Quest, fillNames } from '../../src/services/quest';

const walkthrough = [
  { type: 'talked', who: 'parent' },
  { type: 'picked', item: 'clue_tag' },
  { type: 'talked', who: 'friend1' },
  { type: 'picked', item: 'clue_prints' },
  { type: 'talked', who: 'friend2' },
  { type: 'picked', item: 'clue_ball' },
  { type: 'talked', who: 'friend3' },
  { type: 'found_lilly' },
  { type: 'reached', marker: 'home_door' },
] as const;

describe('Find Lilly quest', () => {
  it('starts by sending the twins to the parent', () => {
    const q = new Quest();
    expect(q.stage).toBe('intro');
    expect(q.info.target).toBe('parent');
  });

  it('can be finished by following the clues in order', () => {
    const q = new Quest();
    const stages = walkthrough.map((e) => q.handle(e));
    expect(stages).toEqual([
      'find_tag', 'ask_friend1', 'find_prints', 'ask_friend2', 'find_ball', 'ask_friend3', 'find_lilly', 'go_home', 'done',
    ]);
    expect([...q.clues]).toEqual(['clue_tag', 'clue_prints', 'clue_ball']);
  });

  it('points somewhere new after each of the 3 clues (R19.5)', () => {
    const q = new Quest();
    const targets: string[] = [];
    for (const e of walkthrough) {
      const before = q.info.target;
      q.handle(e);
      if (e.type === 'picked') {
        expect(q.info.target).not.toBe(before);
        targets.push(q.info.target);
      }
    }
    expect(targets).toEqual(['friend1', 'friend2', 'friend3']);
  });

  it('ignores clues and talks that come out of order', () => {
    const q = new Quest();
    expect(q.handle({ type: 'picked', item: 'clue_ball' })).toBeNull();
    expect(q.handle({ type: 'talked', who: 'friend2' })).toBeNull();
    expect(q.stage).toBe('intro');
    q.handle({ type: 'talked', who: 'parent' });
    expect(q.canPick('clue_tag')).toBe(true);
    expect(q.canPick('clue_prints')).toBe(false);
  });

  it('only finishes when Lilly has been found and the twins are home', () => {
    const q = new Quest('find_lilly');
    expect(q.handle({ type: 'reached', marker: 'home_door' })).toBeNull();
    q.handle({ type: 'found_lilly' });
    expect(q.handle({ type: 'reached', marker: 'home_door' })).toBe('done');
  });

  it('fills names into goal lines', () => {
    expect(fillNames('Ask {friend1}', { friend1: 'Marge' })).toBe('Ask Marge');
    expect(fillNames('Ask {nobody}', {})).toBe('Ask {nobody}');
  });
});
