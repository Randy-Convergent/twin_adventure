import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Compiler } from 'inkjs/full';
import {
  CHEER_MS, PUFF_MS, PartyShow, SETTLE, SKIP_AFTER, afterParty, castCredit, credits, isOpen, isPlaceholder, letterPages, named, previewFrom, questsToSave, type PartyContent,
} from '../../src/services/party';
import { PARTY_QUEST, birthday, birthdayParty } from '../../src/services/birthday';
import { family } from '../../src/services/family';
import { hintTopic } from '../../src/services/hints';
import { INTRO_QUEST } from '../../src/services/quest';
import { QuestLog } from '../../src/services/quest-log';
import { SIDE_QUESTS, allQuests } from '../../src/services/quests';
import { SCENARIOS } from '../../src/services/scenarios';

const OPENS = { opens: '2030-06-15' };
const PARTY = { param: 'party', content: { ...birthday, ...OPENS } };
const partyQuest = birthdayParty.quest;
const { lines: SONG, ms: SONG_MS } = birthdayParty.song;
const before = new Date(2030, 5, 14, 23, 59);
const day = new Date(2030, 5, 15, 0, 1);

describe('when the party can be found', () => {
  it('opens at midnight on the day, by the device clock, and stays open', () => {
    expect(isOpen(before, OPENS)).toBe(false);
    expect(isOpen(day, OPENS)).toBe(true);
    expect(isOpen(new Date(2031, 0, 1), OPENS)).toBe(true);
  });

  it('has a real date in birthday.json', () => {
    expect(birthday.opens).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Number.isNaN(Date.parse(birthday.opens))).toBe(false);
  });

  it('can be previewed only from the address, and only before the day', () => {
    expect(previewFrom('', before, PARTY)).toBeUndefined();
    expect(previewFrom('?other=1', before, PARTY)).toBeUndefined();
    expect(previewFrom('?party', before, PARTY)).toBe('world');
    expect(previewFrom('?party=now', before, PARTY)).toBe('now');
    expect(previewFrom('?party=now', day, PARTY)).toBeUndefined();
  });
});

describe('the party quest', () => {
  const withParty = () => new QuestLog([...allQuests(SCENARIOS[0]!), partyQuest]);

  it('is not in the game before the day', () => {
    for (const s of SCENARIOS) expect(allQuests(s).map((q) => q.id)).not.toContain(PARTY_QUEST);
  });

  it('starts by itself once the lost pet is home, with no other quest needed, and comes first', () => {
    const l = withParty();
    expect(l.state(PARTY_QUEST)).toBe('locked');
    l.complete(INTRO_QUEST);
    expect(l.state(PARTY_QUEST)).toBe('active');
    l.start(SIDE_QUESTS[0]!.id);
    l.follow(SIDE_QUESTS[0]!.id);
    expect(l.tracked()?.id).toBe(PARTY_QUEST);
    expect(hintTopic(l)?.knot).toBe('q_party_stuck');
  });

  it('can join a game that is already going when the day comes, once', () => {
    const l = new QuestLog(allQuests(SCENARIOS[0]!), { [INTRO_QUEST]: { state: 'done' } });
    expect(l.add(partyQuest)).toEqual([{ quest: PARTY_QUEST, kind: 'started' }]);
    expect(l.add(partyQuest)).toEqual([]);
    const early = new QuestLog(allQuests(SCENARIOS[0]!));
    expect(early.add(partyQuest)).toEqual([]);
    expect(early.state(PARTY_QUEST)).toBe('locked');
  });

  it('is done after the party, and a preview leaves no trace in the save', () => {
    const save = { version: 1 as const, scenario: 'lilly', quests: { [INTRO_QUEST]: { state: 'done' as const }, [PARTY_QUEST]: { state: 'active' as const } } };
    expect(afterParty(save, PARTY_QUEST)?.quests).toEqual({ [INTRO_QUEST]: { state: 'done' }, [PARTY_QUEST]: { state: 'done' } });
    expect(save.quests[PARTY_QUEST].state).toBe('active');
    expect(afterParty(null, PARTY_QUEST)).toBeNull();
    expect(questsToSave(save.quests, [])).toEqual(save.quests);
    expect(Object.keys(questsToSave(save.quests, [PARTY_QUEST]))).toEqual([INTRO_QUEST]);
  });

  it('has its lines, each with a speaker', () => {
    const story = new Compiler(readFileSync('content/dialogue/quests.ink', 'utf8')).Compile();
    for (const knot of ['q_party_parent', 'q_party_parent2', 'q_party_stuck']) {
      for (const hint of ['1', '2']) {
        story.variablesState.$('step', partyQuest.steps[0]!.id);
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

describe('the words in birthday.json', () => {
  const sample: PartyContent = {
    ...birthday,
    letter: { from: 'x', title: 'x', pages: ['Hello {twin1}', 'TODO: more', ' '] },
    credits: [{ heading: '{twin2}', lines: ['TODO: ideas'] }, { heading: 'Pets', cast: ['dog', 'nobody'] }, { heading: 'Made by', lines: ['{parent_name}', 'TODO'] }],
  };

  it('shows a placeholder only in a preview', () => {
    expect(isPlaceholder('TODO: x')).toBe(true);
    expect(isPlaceholder('We have so much TODO')).toBe(false);
    expect(letterPages(false, sample)).toEqual([`Hello ${family.twins[0]!.name}`]);
    expect(letterPages(true, sample)).toHaveLength(2);
    expect(credits(false, sample).map((c) => c.heading)).toEqual(['Pets', 'Made by']);
    expect(credits(false, sample)[1]!.lines).toEqual([family.parent.name]);
    expect(credits(true, sample)).toHaveLength(3);
  });

  it('never shows an unfinished line at the real party', () => {
    const all = [...letterPages(false, birthday), ...credits(false, birthday).flatMap((c) => [c.heading, ...c.lines]), named(birthday.banner), named(birthday.theEnd), named(birthday.keepPlaying)];
    for (const l of all) expect(l).not.toMatch(/TODO|[{}]/);
  });

  it('knows everyone in the credits, with the twins as the stars', () => {
    for (const c of birthday.credits) for (const k of c.cast ?? []) expect(castCredit(k), k).toBeDefined();
    expect(credits(false, birthday)[0]!.cast.map((c) => c.name)).toEqual(family.twins.map((t) => t.name));
  });

  it('never calls the twins "detectives" (the parent asked for that)', () => {
    expect(readFileSync('content/birthday.json', 'utf8').toLowerCase()).not.toContain('detective');
  });
});

describe('the show', () => {
  const at = (phase: 'wish', candles = 2, pages = 2) => {
    const s = new PartyShow(candles, pages, birthdayParty.song);
    s.step(SETTLE.surprise);
    s.press();
    s.step(SONG_MS);
    expect(s.phase).toBe(phase);
    s.step(SETTLE.wish);
    return s;
  };

  it('waits at the surprise, ignoring a tap that comes too soon', () => {
    const s = new PartyShow(3, 1, birthdayParty.song);
    expect(s.press()).toEqual([]);
    s.step(60_000);
    expect(s.phase).toBe('surprise');
    expect(s.press()).toEqual([{ kind: 'phase', phase: 'song' }]);
  });

  it('sings each line on time, then asks for a wish', () => {
    const s = new PartyShow(3, 1, birthdayParty.song);
    s.step(SETTLE.surprise);
    s.press();
    const lines: number[] = [];
    for (let t = 0; t < SONG_MS; t += 100) for (const e of s.step(100)) if (e.kind === 'line') lines.push(e.line);
    expect(lines).toEqual([1, 2, 3]);
    expect(s.phase).toBe('wish');
    expect(SONG.at(-1)!.at).toBeLessThan(SONG_MS);
  });

  it('one player blows out both cakes, a candle a press', () => {
    const s = at('wish');
    let blown = 0;
    while (s.phase === 'wish') {
      blown += s.press().filter((e) => e.kind === 'did').length;
      expect(Math.abs(s.left[0] - s.left[1])).toBeLessThanOrEqual(1);
      s.step(PUFF_MS);
    }
    expect(blown).toBe(4);
    expect(s.phase).toBe('cheer');
  });

  it('two players each blow out their own, and the first one done helps', () => {
    const s = at('wish');
    expect(s.press(1)).toEqual([{ kind: 'did', twin: 1, n: 0 }]);
    expect(s.press(1)).toEqual([]); // still puffing
    expect(s.press(0)).toEqual([{ kind: 'did', twin: 0, n: 0 }]); // the other twin isn't held up
    s.step(PUFF_MS);
    s.press(1);
    s.step(PUFF_MS);
    expect(s.press(1)).toEqual([{ kind: 'did', twin: 0, n: 1 }, { kind: 'phase', phase: 'cheer' }]);
  });

  it('turns the letter page by page, rolls the credits, and ends', () => {
    const s = at('wish', 1);
    s.press(0);
    s.press(1);
    s.step(CHEER_MS);
    expect(s.phase).toBe('letter');
    expect(s.press()).toEqual([]); // not before there was time to see it
    s.step(SETTLE.letter);
    expect(s.press()).toEqual([{ kind: 'page', page: 1 }]);
    expect(s.press()).toEqual([]);
    s.step(SETTLE.letter);
    expect(s.press()).toEqual([{ kind: 'phase', phase: 'credits' }]);
    s.step(SETTLE.credits);
    expect(s.press()).toEqual([]); // the scene says when they have rolled by
    s.creditsDone();
    s.step(SETTLE.end);
    expect(s.press()).toEqual([{ kind: 'phase', phase: 'over' }]);
    expect(s.press()).toEqual([]);
  });

  it('skips the credits when asked, once they have been up a moment, and never by an ordinary press', () => {
    const s = at('wish', 1, 0);
    expect(s.skipCredits()).toEqual([]); // only the credits
    s.press(0);
    s.press(1);
    s.step(CHEER_MS);
    s.step(SKIP_AFTER - 1);
    expect(s.canSkip).toBe(false);
    expect(s.skipCredits()).toEqual([]);
    s.step(1);
    expect(s.canSkip).toBe(true);
    expect(s.press()).toEqual([]);
    expect(s.skipCredits()).toEqual([{ kind: 'phase', phase: 'end' }]);
    // a second press in a row neither skips "The End" nor counts the credits as done again
    expect([...s.skipCredits(), ...s.creditsDone(), ...s.press()]).toEqual([]);
  });

  it('goes straight to the credits when the letter has no words yet', () => {
    const s = at('wish', 1, 0);
    s.press(0);
    s.press(1);
    s.step(CHEER_MS);
    expect(s.phase).toBe('credits');
  });
});
