import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Compiler } from 'inkjs/full';
import { INTRO_QUEST, ORDER, Quest, introQuest } from '../../src/services/quest';
import { QuestLog, type SavedQuest } from '../../src/services/quest-log';
import { christmasParty } from '../../src/services/christmas';
import {
  HOME_PET, MINIGAMES, SIDE_QUESTS, allQuests, cubbyKnot, giverNames, isUnlocked, loadUnlockAll, parent2InviteKnot, parentGolfKnot, questFor, questItems, questKnot, saveUnlockAll, setUnlockAll, snowTalkDue, stickerBookOpen, stormyKnot, unlockAllOn, unlockName,
} from '../../src/services/quests';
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
    expect(saved[INTRO_QUEST]).toEqual({ state: 'active', step: 'ask_friend1', count: 0, route: 'field' });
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

// ------------------------------------------------------------------ the mystery key
describe('the mystery key', () => {
  const log = (saved = {}) => new QuestLog(allQuests(SCENARIOS[0]!), saved);

  it('starts by itself once the pet is home, in a game finished before it existed too', () => {
    const l = log();
    expect(l.state('key')).toBe('locked');
    expect(l.complete(INTRO_QUEST)).toContainEqual({ quest: 'key', kind: 'started' });
    expect(log({ [INTRO_QUEST]: { state: 'done' }, hoops: { state: 'done' } }).step('key')?.id).toBe('look');
  });

  it('goes from the pet to the fishing sign to the old box, and opens the sticker book', () => {
    const l = log({ [INTRO_QUEST]: { state: 'done' } });
    const open = (all = false) => stickerBookOpen((q) => l.state(q), all);
    expect(l.step('key')?.target).toBe(HOME_PET);
    l.handle({ type: 'talked', who: HOME_PET });
    expect(l.step('key')?.target, 'a riddle has no arrow').toBeUndefined();
    l.handle({ type: 'reached', place: 'fish_sign' });
    expect(l.step('key')?.target).toBeUndefined();
    expect(open()).toBe(false);
    expect(open(true)).toBe(true);
    expect(l.handle({ type: 'picked', item: 'old_box' })).toEqual([{ quest: 'key', kind: 'done' }]);
    expect(open()).toBe(true);
    expect(unlockName('key')).toBe('The sticker book');
    expect(stickerBookOpen((q) => log().state(q), true), 'never during the lost-pet story').toBe(false);
  });

  it('gives way to a quest the twins take on, and does not finish the fishing quest at the sign', () => {
    const l = log({ [INTRO_QUEST]: { state: 'done' }, hoops: { state: 'done' } });
    expect(l.tracked()?.id).toBe('key');
    l.start('fishing');
    expect(l.tracked()?.id).toBe('fishing');
    l.handle({ type: 'picked', item: 'fishing_pole' });
    l.handle({ type: 'talked', who: HOME_PET });
    expect(l.handle({ type: 'reached', place: 'fish_sign' })).toEqual([{ quest: 'key', kind: 'step' }]);
    expect(l.state('fishing')).toBe('active');
  });
});

// ------------------------------------------------------------------ the minigame quests
describe('minigame quests', () => {
  /** The quests as they are without snow, unless `snow` is on. */
  const log = (saved = {}, snow = false) => {
    const l = new QuestLog(allQuests(SCENARIOS[0]!), saved);
    for (const q of SIDE_QUESTS) if (q.look) l.rest(q.id, !snow);
    return l;
  };

  it('every minigame has exactly one quest that unlocks it (the parent asked for that)', () => {
    for (const g of MINIGAMES) expect(SIDE_QUESTS.filter((q) => q.unlocks === g).map((q) => q.id), g).toHaveLength(1);
    expect(questFor('hoops')?.id).toBe('hoops');
  });

  it('keeps every minigame locked until its quest is done, unless "Unlock all games" is on', () => {
    const l = log();
    for (const g of MINIGAMES) {
      expect(isUnlocked(g, (q) => l.state(q)), g).toBe(false);
      expect(isUnlocked(g, (q) => l.state(q), true), g).toBe(true);
    }
    l.complete('hoops');
    expect(isUnlocked('hoops', (q) => l.state(q))).toBe(true);
    expect(isUnlocked('archery', (q) => l.state(q))).toBe(false);
  });

  it('offers the side quests only once the lost pet is home, each by its person', () => {
    const l = log();
    for (const q of SIDE_QUESTS) expect(l.state(q.id), q.id).toBe('locked');
    l.complete(INTRO_QUEST);
    expect(l.offeredBy('friend3')?.id).toBe('hoops');
    expect(l.offeredBy('friend2')?.id).toBe('library');
    expect(l.offeredBy('friend1')?.id).toBe('trampoline');
    expect(l.offeredBy('parent2')?.id).toBe('bikes');
    // Dad offers archery first, and the horses after it
    expect(l.offeredBy('parent')?.id).toBe('archery');
    l.complete('archery');
    expect(l.offeredBy('parent')?.id).toBe('horses');
    l.complete('horses');
    expect(l.offeredBy('parent')?.id).toBe('golf');
  });

  it("plays Mom and Dad's snowball quest while there is snow, before their others: the mittens, then the snow fort", () => {
    const l = log({ [INTRO_QUEST]: { state: 'done' } }, true);
    // either of them can offer it
    expect(l.offeredBy('parent2')?.id).toBe('snowball');
    expect(l.offeredBy('parent')?.id).toBe('snowball');
    expect(giverNames(l.def('snowball')!)).toBe('{parent2_name} or {parent_name}');
    expect(l.start('snowball')).toBe(true);
    expect(l.offeredBy('parent2')?.id).toBe('bikes');
    expect(l.offeredBy('parent')?.id).toBe('archery');
    expect(l.handle({ type: 'reached', place: 'snowfort' })).toEqual([]); // the mittens first
    l.handle({ type: 'picked', item: 'mittens' });
    expect(l.step('snowball')?.target).toBe('snowfort');
    expect(l.handle({ type: 'reached', place: 'snowfort' })).toEqual([{ quest: 'snowball', kind: 'done' }]);
    expect(isUnlocked('snowball', (q) => l.state(q))).toBe(true);
  });

  it('puts the snowball quest and its game away when the snow goes, and keeps the place for next time', () => {
    const l = log({ [INTRO_QUEST]: { state: 'done' } }, true);
    l.start('snowball');
    l.handle({ type: 'picked', item: 'mittens' });
    l.start('hoops');
    l.follow('snowball');
    expect(l.tracked()?.id).toBe('snowball');
    l.rest('snowball', true);
    // nothing shows it, nothing waits for it, and another quest is followed
    expect(l.tracked()?.id).toBe('hoops');
    expect(l.quests.some((q) => q.id === 'snowball')).toBe(false);
    expect(l.step('snowball')).toBeUndefined();
    expect(l.handle({ type: 'reached', place: 'snowfort' })).toEqual([]);
    // a save made without snow still has the progress, and the snow brings it back
    const saved = l.toSave();
    expect(saved.snowball).toEqual({ state: 'active', step: 'to_fort', count: 0 });
    const next = log(saved, true);
    expect(next.step('snowball')?.id).toBe('to_fort');
    l.rest('snowball', false);
    expect(l.tracked()?.id).toBe('snowball');
  });

  it('never offers the snowball quest without snow, even when it becomes ready then', () => {
    const l = log();
    l.complete(INTRO_QUEST);
    expect(l.offeredBy('parent2')?.id).toBe('bikes');
    expect(l.start('snowball')).toBe(false);
    l.rest('snowball', false);
    expect(l.offeredBy('parent2')?.id).toBe('snowball');
  });

  it('sends Mom and Dad over to start it once the Christmas ending has brought the snow, until they have', () => {
    const home = { [INTRO_QUEST]: { state: 'done' as const } };
    const withTree = (saved: Record<string, SavedQuest>, snow = true) => {
      const l = new QuestLog([...allQuests(SCENARIOS[0]!), christmasParty.quest], saved);
      l.rest('snowball', !snow);
      return l;
    };
    // the tree hasn't been lit yet, or there is no snow: they stay at home
    expect(snowTalkDue(withTree(home), true)).toBe(false);
    const seen = { ...home, christmas: { state: 'done' as const } };
    expect(snowTalkDue(withTree(seen, false), false)).toBe(false);
    const l = withTree(seen);
    expect(snowTalkDue(l, true)).toBe(true);
    // the game was closed before they finished: they come again next time
    expect(snowTalkDue(withTree(l.toSave()), true)).toBe(true);
    l.start('snowball');
    expect(snowTalkDue(l, true)).toBe(false);
    expect(snowTalkDue(withTree(l.toSave()), true)).toBe(false);
  });

  it('keeps the snowball fight closed without snow, even with "Unlock all games" on', () => {
    const none = () => false;
    expect(isUnlocked('snowball', () => 'done', false, none)).toBe(false);
    expect(isUnlocked('snowball', () => undefined, true, none)).toBe(false);
    expect(isUnlocked('snowball', () => undefined, true, (look) => look === 'snow')).toBe(true);
    for (const g of MINIGAMES.filter((x) => x !== 'snowball')) expect(isUnlocked(g, () => 'done', false, none), g).toBe(true);
  });

  it("plays Dad's golf quest: three golf balls, one after another, then back to Dad opens golf", () => {
    const l = log({ [INTRO_QUEST]: { state: 'done' } });
    expect(l.start('golf')).toBe(true);
    expect(isUnlocked('golf', (q) => l.state(q))).toBe(false);
    expect(l.handle({ type: 'talked', who: 'parent' })).toEqual([]); // the balls first
    expect(l.handle({ type: 'picked', item: 'golf_ball2' })).toEqual([]); // one at a time, in order
    for (const n of [1, 2, 3]) {
      expect(l.step('golf')?.target).toBe(`golf_ball${n}`);
      l.handle({ type: 'picked', item: `golf_ball${n}` });
    }
    expect(l.step('golf')?.id).toBe('give_balls');
    expect(l.handle({ type: 'talked', who: 'parent' })).toEqual([{ quest: 'golf', kind: 'done' }]);
    expect(isUnlocked('golf', (q) => l.state(q))).toBe(true);
    expect(questFor('golf')?.unlocks).toBe('golf');
  });

  it("plays Marge's feather quest, after her library one: the feather, then Cubby opens the bird chase", () => {
    const l = log({ [INTRO_QUEST]: { state: 'done' } });
    l.start('library');
    expect(l.offeredBy('friend2')).toBeUndefined(); // one thing at a time: her book first
    l.complete('library');
    expect(l.offeredBy('friend2')?.id).toBe('bird');
    expect(l.start('bird')).toBe(true);
    expect(l.handle({ type: 'reached', place: 'cubby' })).toEqual([]); // the feather first
    l.handle({ type: 'picked', item: 'feather' });
    expect(l.step('bird')?.target).toBe('cubby');
    expect(isUnlocked('bird', (q) => l.state(q))).toBe(false);
    expect(l.handle({ type: 'reached', place: 'cubby' })).toEqual([{ quest: 'bird', kind: 'done' }]);
    expect(isUnlocked('bird', (q) => l.state(q))).toBe(true);
  });

  it("plays Olivia's fishing quest, after her basketball one: the pole, then the creek", () => {
    const l = log({ [INTRO_QUEST]: { state: 'done' } });
    l.complete('hoops');
    expect(l.offeredBy('friend3')?.id).toBe('fishing');
    expect(l.start('fishing')).toBe(true);
    expect(l.handle({ type: 'reached', place: 'fishing' })).toEqual([]); // the pole first
    l.handle({ type: 'picked', item: 'fishing_pole' });
    expect(l.step('fishing')?.target).toBe('fishing');
    expect(isUnlocked('fishing', (q) => l.state(q))).toBe(false);
    expect(l.handle({ type: 'reached', place: 'fishing' })).toEqual([{ quest: 'fishing', kind: 'done' }]);
    expect(isUnlocked('fishing', (q) => l.state(q))).toBe(true);
  });

  it("plays Ellie's stopwatch quest, after the trampoline: the stopwatch, then the playground opens floor-is-lava", () => {
    const l = log({ [INTRO_QUEST]: { state: 'done' } });
    l.complete('trampoline');
    expect(l.offeredBy('friend1')?.id).toBe('lava');
    expect(l.start('lava')).toBe(true);
    expect(l.handle({ type: 'reached', place: 'playground' })).toEqual([]); // the stopwatch first
    l.handle({ type: 'picked', item: 'stopwatch' });
    expect(l.step('lava')?.target).toBe('playground');
    expect(isUnlocked('lava', (q) => l.state(q))).toBe(false);
    expect(l.handle({ type: 'reached', place: 'playground' })).toEqual([{ quest: 'lava', kind: 'done' }]);
    expect(isUnlocked('lava', (q) => l.state(q))).toBe(true);
  });

  it("plays Dad's Lobb Golf quest, right after golf: his glove, a yes from Mom, then back to Dad", () => {
    const l = log({ [INTRO_QUEST]: { state: 'done' } });
    expect(l.start('topgolf')).toBe(false);
    l.complete('golf');
    expect(l.start('topgolf')).toBe(true);
    expect(l.handle({ type: 'talked', who: 'parent2' })).toEqual([]); // the glove first
    l.handle({ type: 'picked', item: 'golf_glove' });
    expect(l.step('topgolf')?.target).toBe('parent2');
    l.handle({ type: 'talked', who: 'parent2' });
    expect(isUnlocked('topgolf', (q) => l.state(q))).toBe(false);
    expect(l.handle({ type: 'talked', who: 'parent' })).toEqual([{ quest: 'topgolf', kind: 'done' }]);
    expect(isUnlocked('topgolf', (q) => l.state(q))).toBe(true);
  });

  it("plays Dad's photo list quest, after golf: the list, then the back deck opens the drone", () => {
    const l = log({ [INTRO_QUEST]: { state: 'done' } });
    expect(l.start('drone')).toBe(false);
    l.complete('golf');
    expect(l.start('drone')).toBe(true);
    expect(l.handle({ type: 'reached', place: 'deck' })).toEqual([]); // the list first
    l.handle({ type: 'picked', item: 'photo_list' });
    expect(l.step('drone')?.target).toBe('deck');
    expect(isUnlocked('drone', (q) => l.state(q))).toBe(false);
    expect(l.handle({ type: 'reached', place: 'deck' })).toEqual([{ quest: 'drone', kind: 'done' }]);
    expect(isUnlocked('drone', (q) => l.state(q))).toBe(true);
  });

  it("plays Mom's pancake quest, after the bikes: eggs, blueberries, Marge's syrup, then back to Mom", () => {
    const l = log({ [INTRO_QUEST]: { state: 'done' } });
    expect(l.start('pancakes')).toBe(false);
    l.complete('bikes');
    expect(l.offeredBy('parent2')?.id).toBe('pancakes');
    expect(l.start('pancakes')).toBe(true);
    l.handle({ type: 'picked', item: 'eggs' });
    l.handle({ type: 'picked', item: 'blueberries' });
    expect(l.handle({ type: 'talked', who: 'parent2' })).toEqual([]); // the syrup first
    l.handle({ type: 'talked', who: 'friend2' });
    expect(l.step('pancakes')?.target).toBe('parent2');
    expect(isUnlocked('pancakes', (q) => l.state(q))).toBe(false);
    expect(l.handle({ type: 'talked', who: 'parent2' })).toEqual([{ quest: 'pancakes', kind: 'done' }]);
    expect(isUnlocked('pancakes', (q) => l.state(q))).toBe(true);
  });

  it("plays Mom's tag quest, after the pancakes: every friend, the berry basket, then back to Mom", () => {
    const l = log({ [INTRO_QUEST]: { state: 'done' }, bikes: { state: 'done' } });
    expect(l.start('garden')).toBe(false);
    l.complete('pancakes');
    expect(l.offeredBy('parent2')?.id).toBe('garden');
    expect(l.start('garden')).toBe(true);
    for (const who of ['friend1', 'friend2', 'friend3']) {
      expect(l.step('garden')?.target).toBe(who);
      expect(l.handle({ type: 'talked', who })).toEqual([{ quest: 'garden', kind: 'step' }]);
    }
    expect(l.handle({ type: 'talked', who: 'parent2' })).toEqual([]); // the basket first
    l.handle({ type: 'picked', item: 'berry_basket' });
    expect(isUnlocked('garden', (q) => l.state(q))).toBe(false);
    expect(l.handle({ type: 'talked', who: 'parent2' })).toEqual([{ quest: 'garden', kind: 'done' }]);
    expect(isUnlocked('garden', (q) => l.state(q))).toBe(true);
  });

  it("plays Dad's cat tree quest, after golf: the rope from Olivia, the toys by the creek, then home to Stormy", () => {
    const l = log({ [INTRO_QUEST]: { state: 'done' }, archery: { state: 'done' }, horses: { state: 'done' }, drone: { state: 'done' }, topgolf: { state: 'done' } });
    expect(l.start('cattree')).toBe(false);
    l.complete('golf');
    expect(l.offeredBy('parent')?.id).toBe('cattree');
    expect(l.start('cattree')).toBe(true);
    expect(l.handle({ type: 'picked', item: 'cat_toys' })).toEqual([]); // the rope first
    l.handle({ type: 'talked', who: 'friend3' });
    l.handle({ type: 'picked', item: 'cat_toys' });
    expect(l.step('cattree')?.target).toBe('cat_tree');
    expect(isUnlocked('cattree', (q) => l.state(q))).toBe(false);
    expect(l.handle({ type: 'reached', place: 'cat_tree' })).toEqual([{ quest: 'cattree', kind: 'done' }]);
    expect(isUnlocked('cattree', (q) => l.state(q))).toBe(true);
  });

  it('two quests waiting to talk to Mom are finished by two talks, not one', () => {
    const l = log({ [INTRO_QUEST]: { state: 'done' }, trampoline: { state: 'active', step: 'ask_mom' }, pancakes: { state: 'active', step: 'give_food' } });
    expect(l.handle({ type: 'talked', who: 'parent2' }, 'trampoline')).toEqual([{ quest: 'trampoline', kind: 'step' }]);
    expect(l.step('pancakes')?.id).toBe('give_food');
    expect(l.handle({ type: 'talked', who: 'parent2' }, 'pancakes')).toEqual([{ quest: 'pancakes', kind: 'done' }]);
  });

  it('plays the basketball quest from the offer to the open court', () => {
    const l = log({ [INTRO_QUEST]: { state: 'done' } });
    expect(l.start('hoops')).toBe(true);
    expect(l.step('hoops')?.target).toBe('basketball');
    expect(l.handle({ type: 'talked', who: 'friend3' })).toEqual([]); // the ball first
    l.handle({ type: 'picked', item: 'basketball' });
    expect(l.step('hoops')?.id).toBe('give_ball');
    expect(l.handle({ type: 'talked', who: 'friend3' })).toEqual([{ quest: 'hoops', kind: 'done' }]);
    expect(isUnlocked('hoops', (q) => l.state(q))).toBe(true);
  });

  it('gives each quest a person who offers it, and steps that lead somewhere the game knows', () => {
    const people = ['parent', 'parent2', 'friend1', 'friend2', 'friend3'];
    const places = ['library', 'court', 'archery', 'trampoline', 'bikes', 'pasture', 'cubby', 'playground', 'fishing', 'deck', 'snowfort', 'cat_tree'];
    const items = questItems().map((q) => q.item.id);
    expect(new Set(items).size, 'item ids are unique').toBe(items.length);
    for (const q of SIDE_QUESTS) {
      expect(people, q.id).toContain(q.giver);
      expect(q.after, q.id).toContain(INTRO_QUEST);
      for (const st of q.steps) {
        expect([...people, ...places, ...items], `${q.id}.${st.id}`).toContain(st.target);
        if (st.when.type === 'picked') expect(q.items?.map((i) => i.id), `${q.id}.${st.id}`).toContain(st.when.item);
        if (st.when.type === 'reached') expect(places, `${q.id}.${st.id}`).toContain(st.when.place);
        if (st.when.type === 'talked') expect(people, `${q.id}.${st.id}`).toContain(st.when.who);
      }
    }
  });

  it('remembers the "Unlock all games" switch on the device', () => {
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    expect(loadUnlockAll(store)).toBe(false);
    saveUnlockAll(store, true);
    expect(loadUnlockAll(store)).toBe(true);
    expect(loadUnlockAll(null)).toBe(false);
    setUnlockAll(true);
    expect(unlockAllOn()).toBe(true);
    setUnlockAll(false);
  });
});

describe('content/dialogue/quests.ink', () => {
  const src = readFileSync('content/dialogue/quests.ink', 'utf8');
  const compiler = new Compiler(src);
  const story = compiler.Compile();

  it('compiles without errors or warnings', () => {
    expect(compiler.errors).toEqual([]);
    expect(compiler.warnings).toEqual([]);
  });

  it('has the offer, every step and the locked hint of every quest', () => {
    for (const q of SIDE_QUESTS) {
      for (const moment of ['offer', 'locked', ...q.steps.map((st) => st.id)]) {
        expect(story.KnotContainerWithName(questKnot(q.id, moment)), questKnot(q.id, moment)).not.toBeNull();
      }
    }
  });

  it('gives every line a speaker, before and after the lost pet is home', () => {
    for (const q of SIDE_QUESTS) {
      for (const moment of ['offer', 'locked', ...q.steps.map((st) => st.id)]) {
        for (const stage of ['find_clue1', 'done']) {
          story.variablesState.$('stage', stage);
          story.ChoosePathString(questKnot(q.id, moment));
          let lines = 0;
          while (story.canContinue) {
            const text = story.Continue()!.trim();
            if (!text) continue;
            lines++;
            expect((story.currentTags ?? []).some((t) => t.startsWith('speaker:')), `${questKnot(q.id, moment)}: ${text}`).toBe(true);
          }
          expect(lines, questKnot(q.id, moment)).toBeGreaterThan(0);
        }
      }
    }
  });

  it("Dad's golf invite sets the outcome the game acts on: the course, Lobb Golf, or nothing", () => {
    const picks: string[] = [];
    // The game reuses one story without resetting it, so each choice must stay on offer
    // (sticky `+` choices): pick the course twice, then Lobb Golf, then "Maybe later".
    story.ResetState();
    story.variablesState.$('stage', 'done');
    story.variablesState.$('topgolf', 'yes');
    for (const choice of [0, 0, 1, 2]) {
      story.ChoosePathString(questKnot('golf', 'invite'));
      while (story.canContinue) story.Continue();
      expect(story.currentChoices.map((c) => c.text)).toEqual(['The golf course', 'Lobb Golf', 'Maybe later']);
      story.ChooseChoiceIndex(choice);
      while (story.canContinue) {
        const text = story.Continue()!.trim();
        if (text) expect((story.currentTags ?? []).some((t) => t.startsWith('speaker:')), text).toBe(true);
      }
      picks.push(story.variablesState.$('outcome') as string);
    }
    expect(picks).toEqual(['course', 'course', 'topgolf', '']);

    // before his quest is done, Lobb Golf only says what he still needs
    story.variablesState.$('topgolf', 'no');
    story.ChoosePathString(questKnot('golf', 'invite'));
    while (story.canContinue) story.Continue();
    story.ChooseChoiceIndex(1);
    let said = '';
    while (story.canContinue) said += story.Continue();
    expect(said).toMatch(/Bring me my golf glove/);
    expect(story.variablesState.$('outcome')).toBe('');
  });

  it("Cubby's invite asks who to be: Cubby, the bird, or neither, and can be asked again", () => {
    const picks: string[] = [];
    story.ResetState();
    story.variablesState.$('stage', 'done');
    for (const choice of [0, 0, 1, 2]) {
      story.ChoosePathString(questKnot('bird', 'invite'));
      while (story.canContinue) story.Continue();
      expect(story.currentChoices.map((c) => c.text)).toEqual(['Be Cubby', 'Be the bird', 'Just pet Cubby']);
      story.ChooseChoiceIndex(choice);
      while (story.canContinue) {
        const text = story.Continue()!.trim();
        if (text) expect((story.currentTags ?? []).some((t) => t.startsWith('speaker:')), text).toBe(true);
      }
      picks.push(story.variablesState.$('outcome') as string);
    }
    expect(picks).toEqual(['cubby', 'cubby', 'bird', '']);
  });

  it('Cubby offers the chase once it is open, hints before that, and sticks to the story while she is lost', () => {
    expect(cubbyKnot('done', true, false)).toBe('q_bird_invite');
    expect(cubbyKnot('find_clue2', true, false)).toBe('q_bird_invite'); // "Unlock all games" during the story
    expect(cubbyKnot('done', false, false)).toBe('q_bird_locked');
    expect(cubbyKnot('find_clue2', false, false)).toBe('cubby');
    expect(cubbyKnot('go_home', true, true)).toBe('cubby'); // just found: she is on her way home
    expect(cubbyKnot('done', true, true)).toBe('q_bird_invite');
  });

  it('Stormy offers her cat tree once it is open, hints while Dad builds it, and sticks to the story while it needs her', () => {
    expect(stormyKnot('done', true, 'done', false)).toBe('q_cattree_invite');
    expect(stormyKnot('find_clue2', true, undefined, false)).toBe('q_cattree_invite'); // "Unlock all games" during the story
    expect(stormyKnot('find_pet', true, undefined, false)).toBe('stormy'); // she leads the way
    expect(stormyKnot('go_home', true, undefined, true)).toBe('stormy'); // just found
    expect(stormyKnot('done', false, 'active', false)).toBe('q_cattree_locked');
    expect(stormyKnot('done', false, 'available', false)).toBe('stormy');
    const picks = [0, 1].map((i) => {
      story.ResetState();
      story.ChoosePathString(questKnot('cattree', 'invite'));
      while (story.canContinue) story.Continue();
      story.ChooseChoiceIndex(i);
      while (story.canContinue) story.Continue();
      return story.variablesState.$('outcome');
    });
    expect(picks).toEqual(['climb', '']);
  });

  it('Dad invites the twins golfing once golf is open, even during the lost-pet story when he is not needed for it', () => {
    // "Unlock all games" on, in the middle of the lost-pet story: Dad offers golf
    expect(parentGolfKnot('find_clue2', true, undefined)).toBe('q_golf_invite');
    expect(parentGolfKnot('done', true, 'active')).toBe('q_golf_invite');
    // the story needs Dad at its start and when the pet comes home
    expect(parentGolfKnot('intro', true, undefined)).toBeUndefined();
    expect(parentGolfKnot('go_home', true, undefined)).toBeUndefined();
    // locked: a reminder while the twins look for his golf balls, otherwise his usual lines
    expect(parentGolfKnot('done', false, 'active')).toBe('q_golf_locked');
    expect(parentGolfKnot('done', false, 'available')).toBeUndefined();
    expect(parentGolfKnot('find_clue2', false, undefined)).toBeUndefined();
  });

  it('Mom invites the twins to stack pancakes, by the same rules as Dad and golf, and takes no for an answer', () => {
    const says = (stage: string, open: string[], active?: string) => parent2InviteKnot(stage, (g) => open.includes(g), (q) => (q === active ? 'active' : 'available'));
    expect(says('done', ['pancakes'])).toBe('q_pancakes_invite');
    expect(says('intro', ['pancakes'])).toBeUndefined();
    expect(says('go_home', ['pancakes'])).toBeUndefined();
    expect(says('done', [], 'pancakes')).toBe('q_pancakes_locked');
    expect(says('done', [])).toBeUndefined();
    // strawberry tag comes later, and her invite then offers both
    expect(says('done', ['pancakes'], 'garden')).toBe('q_garden_locked');
    expect(says('done', ['pancakes', 'garden'])).toBe('q_garden_invite');
    expect(says('go_home', ['pancakes', 'garden'])).toBeUndefined();
    const picks: string[] = [];
    story.ResetState();
    story.variablesState.$('stage', 'done');
    for (const choice of [0, 0, 1]) {
      story.ChoosePathString(questKnot('pancakes', 'invite'));
      while (story.canContinue) story.Continue();
      expect(story.currentChoices.map((c) => c.text)).toEqual(['Stack pancakes!', 'Maybe later']);
      story.ChooseChoiceIndex(choice);
      while (story.canContinue) story.Continue();
      picks.push(story.variablesState.$('outcome') as string);
    }
    expect(picks).toEqual(['stack', 'stack', '']);
    const ask = (moment: string, choice: number) => {
      story.ChoosePathString(questKnot('garden', moment));
      while (story.canContinue) story.Continue();
      story.ChooseChoiceIndex(choice);
      while (story.canContinue) story.Continue();
      return story.variablesState.$('outcome') as string;
    };
    expect([0, 1, 2].map((i) => ask('invite', i))).toEqual(['tag', 'stack', '']);
    expect([0, 1].map((i) => ask('locked', i))).toEqual(['stack', '']);
  });

  it('never calls the twins "detectives" (the parent asked for that)', () => {
    expect(src.toLowerCase()).not.toContain('detective');
  });
});
