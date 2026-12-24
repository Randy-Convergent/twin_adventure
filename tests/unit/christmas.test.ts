import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Compiler } from 'inkjs/full';
import { cueForParty } from '../../src/services/audio-plan';
import { PARTY_QUEST, birthdayParty } from '../../src/services/birthday';
import { CHRISTMAS_QUEST, christmas, christmasParty } from '../../src/services/christmas';
import { PARTIES, currentParty, setParty } from '../../src/services/parties';
import { PartyShow, SETTLE, castCredit, credits, isOpen, letterPages, named, previewFrom, questsToSave } from '../../src/services/party';
import { INTRO_QUEST } from '../../src/services/quest';
import { QuestLog } from '../../src/services/quest-log';
import { allQuests } from '../../src/services/quests';
import { SCENARIOS } from '../../src/services/scenarios';

const on = (day: string, time = '12:00') => new Date(`${day}T${time}:00`);

describe('when the Christmas party can be found', () => {
  it('opens on its first day, stays through its last, and is then put away', () => {
    const days = { opens: '2030-12-24', closes: '2031-01-06' };
    expect(isOpen(on('2030-12-23', '23:59'), days)).toBe(false);
    expect(isOpen(on('2030-12-24', '00:01'), days)).toBe(true);
    expect(isOpen(on('2031-01-06', '23:59'), days)).toBe(true);
    expect(isOpen(on('2031-01-07', '00:01'), days)).toBe(false);
  });

  it('is open from December 23 through January 6 this year', () => {
    expect(isOpen(on('2026-12-22', '23:59'), christmas)).toBe(false);
    expect(isOpen(on('2026-12-23', '00:01'), christmas)).toBe(true);
    expect(isOpen(on('2027-01-06', '23:59'), christmas)).toBe(true);
    expect(isOpen(on('2027-01-07', '00:01'), christmas)).toBe(false);
  });

  it('has real dates, in order, and is over before the birthday party opens', () => {
    for (const d of [christmas.opens, christmas.closes!]) {
      expect(d).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isNaN(Date.parse(d))).toBe(false);
    }
    expect(christmas.opens <= christmas.closes!).toBe(true);
    expect(christmas.closes! < birthdayParty.content.opens).toBe(true);
  });

  it('has its own preview word: neither preview opens the other party', () => {
    const before = on('2026-12-22');
    expect(previewFrom('?christmas=now', before, christmasParty)).toBe('now');
    expect(previewFrom('?christmas', before, christmasParty)).toBe('world');
    expect(previewFrom('?christmas=now', before, birthdayParty)).toBeUndefined();
    expect(previewFrom('?party=now', before, christmasParty)).toBeUndefined();
    expect(previewFrom('?christmas=now', on(christmas.opens), christmasParty)).toBeUndefined();
  });
});

describe('the Christmas quest', () => {
  it('starts by itself once the lost pet is home, and brings no sign of the birthday', () => {
    const open = PARTIES.filter((p) => isOpen(on(christmas.opens), p.content));
    expect(open).toEqual([christmasParty]);
    const l = new QuestLog([...allQuests(SCENARIOS[0]!), ...open.map((p) => p.quest)]);
    expect(l.state(CHRISTMAS_QUEST)).toBe('locked');
    l.complete(INTRO_QUEST);
    expect(l.tracked()?.id).toBe(CHRISTMAS_QUEST);
    expect(l.state(PARTY_QUEST)).toBeUndefined();
  });

  it('never mentions a birthday or calls the twins "detectives"', () => {
    const words = JSON.stringify([letterPages(true, christmas), credits(true, christmas), christmas.banner, christmas.theEnd, christmas.keepPlaying, christmasParty.quest, christmasParty.says, christmasParty.song.lines]);
    expect(words.toLowerCase()).not.toMatch(/birthday|detective|surprise/);
  });

  it('leaves a save it was in the middle of when its days are over, and a preview hides only its own party', () => {
    const saved = { [INTRO_QUEST]: { state: 'done' as const }, [CHRISTMAS_QUEST]: { state: 'active' as const, step: 'to_tree' }, [PARTY_QUEST]: { state: 'done' as const } };
    const later = new QuestLog(allQuests(SCENARIOS[0]!), saved);
    expect(later.tracked()?.id).toBe('key'); // the mystery key, which waits for the twins behind any party
    expect(Object.keys(later.toSave())).not.toContain(CHRISTMAS_QUEST);
    expect(Object.keys(questsToSave(saved, [CHRISTMAS_QUEST]))).toEqual([INTRO_QUEST, PARTY_QUEST]);
  });

  it('can be taken out of a game that is still going, leaving the other quests alone', () => {
    const l = new QuestLog([...allQuests(SCENARIOS[0]!), christmasParty.quest], { [INTRO_QUEST]: { state: 'done' } });
    expect(l.tracked()?.id).toBe(CHRISTMAS_QUEST);
    l.remove(CHRISTMAS_QUEST);
    l.remove(CHRISTMAS_QUEST); // once is enough
    expect(l.tracked()?.id).toBe('key');
    expect(l.state(INTRO_QUEST)).toBe('done');
    expect(l.quests.map((q) => q.id)).toEqual(allQuests(SCENARIOS[0]!).map((q) => q.id));
  });

  it('has its lines, each with a speaker', () => {
    const story = new Compiler(readFileSync('content/dialogue/quests.ink', 'utf8')).Compile();
    for (const knot of ['q_christmas_parent', 'q_christmas_parent2', 'q_christmas_stuck']) {
      for (const hint of ['1', '2']) {
        story.variablesState.$('step', christmasParty.quest.steps[0]!.id);
        story.variablesState.$('hint', hint);
        story.ChoosePathString(knot);
        let lines = 0;
        while (story.canContinue) {
          if (!story.Continue()!.trim()) continue;
          lines++;
          expect((story.currentTags ?? []).some((t) => t.startsWith('speaker:')), knot).toBe(true);
        }
        expect(lines, knot).toBe(1);
      }
    }
  });
});

describe('the Christmas party', () => {
  it('has a finished card, short enough for its paper, signed by the parent', () => {
    const pages = letterPages(false, christmas);
    expect(pages).toHaveLength(christmas.letter.pages.length);
    expect(pages.length).toBeGreaterThan(0);
    for (const p of pages) expect(p.split(/\s+/).length, p).toBeLessThanOrEqual(45);
    expect(pages.at(-1)).toContain(`Love, ${named('{parent_name}')}`);
  });

  it('shows no unfinished line, and knows everyone in the credits', () => {
    const all = [...letterPages(false, christmas), ...credits(false, christmas).flatMap((c) => [c.heading, ...c.lines]), named(christmas.banner), named(christmas.theEnd), named(christmas.keepPlaying)];
    for (const l of all) expect(l).not.toMatch(/TODO|[{}]/);
    for (const c of christmas.credits) for (const k of c.cast ?? []) expect(castCredit(k), k).toBeDefined();
  });

  it('sings every line of the carol, then hands the lights to the twins', () => {
    const { song, each } = christmasParty;
    const s = new PartyShow(each, 0, song);
    s.step(SETTLE.surprise);
    s.press();
    let lines = 1;
    for (let t = 0; t < song.ms; t += 100) lines += s.step(100).filter((e) => e.kind === 'line').length;
    expect(lines).toBe(song.lines.length);
    expect(song.lines.at(-1)!.at).toBeLessThan(song.ms);
    expect(s.phase).toBe('wish');
    expect(s.left).toEqual([christmas.lights, christmas.lights]);
  });

  it('rings a bell for a light and puffs for a candle', () => {
    const e = { kind: 'did', twin: 0, n: 0 } as const;
    expect(cueForParty(e, christmasParty.eachSound)).toBe('sfx-bell');
    expect(cueForParty(e, birthdayParty.eachSound)).toBe('sfx-puff');
  });

  it('is the one the Party scene shows once it is set', () => {
    setParty(christmasParty);
    expect(currentParty()).toBe(christmasParty);
    setParty(birthdayParty);
  });
});
