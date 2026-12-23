import { describe, expect, it } from 'vitest';
import { CONTROLS, MENU_ITEMS, VOLUME_STEPS, needsConfirm, questLineText, questPage, stepVolume, volumeBars } from '../../src/services/menu';

describe('pause menu', () => {
  it('has resume first, and every action once', () => {
    expect(MENU_ITEMS[0]!.action).toBe('resume');
    const actions = MENU_ITEMS.map((m) => m.action);
    expect(new Set(actions).size).toBe(actions.length);
    expect([...actions].sort()).toEqual(['controls', 'map', 'quests', 'restart', 'resume', 'save', 'settings', 'title']);
  });

  it('asks before throwing away the adventure, and only then', () => {
    expect(MENU_ITEMS.filter((m) => needsConfirm(m.action)).map((m) => m.action)).toEqual(['restart']);
  });

  it('lists the controls, including the menu itself', () => {
    expect(CONTROLS.map(([k]) => k)).toEqual(expect.arrayContaining(['Walk', 'Action', 'Jump', 'Map, stickers', 'Menu']));
  });

  it('steps the volume up and down and stays within 0..1', () => {
    expect(stepVolume(0.5, 1)).toBe(0.75);
    expect(stepVolume(0.5, -1)).toBe(0.25);
    expect(stepVolume(1, 1)).toBe(1);
    expect(stepVolume(0, -1)).toBe(0);
    expect(stepVolume(0.6, 1)).toBe(0.75); // an odd saved value snaps to the nearest step first
    for (const v of VOLUME_STEPS) expect(stepVolume(stepVolume(v, 1), -1)).toBe(v === 1 ? 0.75 : v);
  });

  it('draws the volume as five bars', () => {
    expect(volumeBars(0)).toBe('▯▯▯▯▯');
    expect(volumeBars(0.25)).toBe('▮▮▯▯▯');
    expect(volumeBars(1)).toBe('▮▮▮▮▮');
  });

  it('marks each quest on the Quests page: done, followed, under way, or offered', () => {
    expect(questLineText({ id: 'a', title: 'Ball', state: 'done', note: '' })).toBe('✓ Ball');
    expect(questLineText({ id: 'a', title: 'Ball', state: 'active', note: 'Find it', tracked: true })).toBe('★ Ball: Find it');
    expect(questLineText({ id: 'a', title: 'Ball', state: 'active', note: 'Find it' })).toBe('• Ball: Find it');
    expect(questLineText({ id: 'a', title: 'Ball', state: 'available', note: 'talk to Olivia' })).toBe('! Ball: talk to Olivia');
  });

  it('lists what there is to do before what is finished, so it always fits on the page', () => {
    const q = (id: string, state: 'done' | 'active' | 'available', tracked = false) => ({ id, title: id, state, note: 'go', tracked });
    const done = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => q(id, 'done'));
    expect(questPage([...done, q('offer', 'available'), q('key', 'active'), q('mine', 'active', true)]).map((l) => l.text))
      .toEqual(['★ mine: go', '• key: go', '! offer: go', '✓ a', '✓ b', '✓ c', '✓ 5 more done']);
    expect(questPage(done.slice(0, 7))).toHaveLength(7);
    expect(questPage(['a', 'b', 'c'].map((id) => q(id, 'available')), 2).at(-1)!.text).toBe('... and 2 more');
  });
});
