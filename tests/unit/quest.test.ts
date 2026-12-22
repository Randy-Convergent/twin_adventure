import { describe, expect, it } from 'vitest';
import { Quest, fillNames, introQuest, orderFor, ORDER } from '../../src/services/quest';

const walkthrough = [
  { type: 'talked', who: 'parent' },
  { type: 'picked', item: 'clue1' },
  { type: 'talked', who: 'friend1' },
  { type: 'picked', item: 'clue2' },
  { type: 'talked', who: 'friend2' },
  { type: 'picked', item: 'clue3' },
  { type: 'talked', who: 'friend3' },
  { type: 'found_pet' },
  { type: 'reached', marker: 'home_door' },
] as const;

describe('lost-pet quest', () => {
  it('starts by sending the twins to the parent', () => {
    const q = new Quest();
    expect(q.stage).toBe('intro');
    expect(q.info.target).toBe('parent');
  });

  it('can be finished by following the clues in order', () => {
    const q = new Quest();
    const stages = walkthrough.map((e) => q.handle(e));
    expect(stages).toEqual([
      'find_clue1', 'ask_friend1', 'find_clue2', 'ask_friend2', 'find_clue3', 'ask_friend3', 'find_pet', 'go_home', 'done',
    ]);
    expect([...q.clues]).toEqual(['clue1', 'clue2', 'clue3']);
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
    expect(q.handle({ type: 'picked', item: 'clue3' })).toBeNull();
    expect(q.handle({ type: 'talked', who: 'friend2' })).toBeNull();
    expect(q.stage).toBe('intro');
    q.handle({ type: 'talked', who: 'parent' });
    expect(q.canPick('clue1')).toBe(true);
    expect(q.canPick('clue2')).toBe(false);
  });

  it('lets the twins follow the clue up the street first', () => {
    const q = new Quest();
    q.choose('street', { find_clue2: 'Find the muddy spot' });
    const stages = [0, 3, 4, 1, 2, 5, 6, 7, 8].map((i) => q.handle(walkthrough[i]!));
    expect(stages).toEqual([
      'find_clue2', 'ask_friend2', 'find_clue1', 'ask_friend1', 'find_clue3', 'ask_friend3', 'find_pet', 'go_home', 'done',
    ]);
    expect(q.clues.size).toBe(3);
    expect([...orderFor('street')].sort()).toEqual([...ORDER].sort());
  });

  it('keeps the choice in a save, and a save from before there was a choice plays on as it was', () => {
    const q = new Quest();
    q.choose('street');
    q.handle(walkthrough[0]);
    q.handle(walkthrough[3]);
    const saved = q.log.toSave();
    expect(saved.lost_pet).toMatchObject({ step: 'ask_friend2', route: 'street' });
    const again = new Quest(saved, [introQuest({}, 'street')]);
    expect(again.route).toBe('street');
    expect([...again.clues]).toEqual(['clue2']);
    expect(again.handle(walkthrough[4])).toBe('find_clue1');
    const old = new Quest({ lost_pet: { state: 'active', step: 'find_clue2' } });
    expect(old.route).toBe('field');
    expect([...old.clues]).toEqual(['clue1']);
  });

  it('only lets them choose at the start', () => {
    const q = new Quest('find_clue3');
    q.choose('street');
    expect(q.route).toBe('field');
  });

  it('only finishes when the pet has been found and the twins are home', () => {
    const q = new Quest('find_pet');
    expect(q.handle({ type: 'reached', marker: 'home_door' })).toBeNull();
    q.handle({ type: 'found_pet' });
    expect(q.handle({ type: 'reached', marker: 'home_door' })).toBe('done');
  });

  it('can start partway, as a saved game does, with the earlier clues already found', () => {
    const q = new Quest('ask_friend2');
    expect([...q.clues].sort()).toEqual(['clue1', 'clue2']);
    expect(q.canPick('clue2')).toBe(false);
    expect(q.handle({ type: 'talked', who: 'friend2' })).toBe('find_clue3');
    expect(q.canPick('clue3')).toBe(true);
    expect([...new Quest('find_clue1').clues]).toEqual([]);
    expect(new Quest('done').clues.size).toBe(3);
  });

  it('fills names into goal lines', () => {
    expect(fillNames('Ask {friend1}', { friend1: 'Marge' })).toBe('Ask Marge');
    expect(fillNames('Ask {nobody}', {})).toBe('Ask {nobody}');
  });
});
