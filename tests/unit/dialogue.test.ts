import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Compiler } from 'inkjs/full';
import { Story } from 'inkjs';
import family from '../../content/family.json';
import { FIELD_ANIMALS, NEIGHBORS } from '../../src/services/family';
import { PETS, PET_IDS, SCENARIOS } from '../../src/services/scenarios';

function play(story: Story, knot: string, vars: Record<string, string> = {}) {
  for (const [k, v] of Object.entries(vars)) story.variablesState.$(k, v);
  story.ChoosePathString(knot);
  const lines: { speaker: string; text: string }[] = [];
  for (let guard = 0; guard < 50; guard++) {
    while (story.canContinue) {
      const text = story.Continue()!.trim();
      const tag = (story.currentTags ?? []).find((t) => t.startsWith('speaker:'));
      if (text) lines.push({ speaker: tag?.slice(8).trim() ?? '', text });
    }
    if (!story.currentChoices.length) break;
    story.ChooseChoiceIndex(0);
  }
  return lines;
}

const KNOTS = ['intro', 'parent', 'parent2', 'friend1', 'friend2', 'friend3', 'clue1', 'clue2', 'clue3', 'reunion', 'home_end', 'bike_ride', 'bike_ride_end'];
const seenKnots = (sc: (typeof SCENARIOS)[number]) => sc.sightings.map((s) => s.knot);
const STAGES = ['intro', 'find_clue1', 'ask_friend1', 'find_clue2', 'ask_friend2', 'find_clue3', 'ask_friend3', 'find_pet', 'go_home', 'done'];
const NAMES = [
  ...family.twins.map((t) => t.name), family.parent.name, family.parent2.name,
  family.friend1.name, family.friend2.name, family.friend3.name, family.dog, family.cat, family.cat2,
  ...Object.keys(FIELD_ANIMALS), ...Object.keys(NEIGHBORS),
];

for (const sc of SCENARIOS) {
  const file = `content/dialogue/find_${sc.id}.ink`;
  const src = readFileSync(file, 'utf8');

  describe(file, () => {
    const compiler = new Compiler(src);
    const story = compiler.Compile();
    // every pet can be talked to (the lost one once found), and so can the goats, horses and walking neighbors
    const homePets = [...PET_IDS, 'goat', 'horse', ...Object.values(NEIGHBORS)];

    it('compiles without errors or warnings', () => {
      expect(compiler.errors).toEqual([]);
      expect(compiler.warnings).toEqual([]);
    });

    it('has a knot for every character, clue and pet at home the game uses', () => {
      for (const k of [...KNOTS, ...seenKnots(sc), ...homePets]) expect(story.KnotContainerWithName(k), k).not.toBeNull();
    });

    it('starts with the parents, using the names from the game', () => {
      const lines = play(story, 'intro', { leader: 'Amelia', other: 'Madison', parent_name: 'Dad', parent2_name: 'Mom' });
      expect([family.parent.name, family.parent2.name]).toContain(lines[0]!.speaker);
      expect(lines[0]!.text).toMatch(/Amelia! Madison!/);
      // everyone in the opening scene says something (the parent asked for that)
      for (const who of ['Mom', 'Dad', 'Amelia', 'Madison']) expect(lines.map((l) => l.speaker), who).toContain(who);
    });

    it('gives every line a known speaker, at every stage', () => {
      for (const k of [...KNOTS, ...seenKnots(sc), ...homePets]) {
        for (const [stage, route] of STAGES.flatMap((s) => [[s, 'field'], [s, 'street']] as const)) {
          for (const l of play(story, k, { stage, route })) expect(NAMES, `${k} (${stage}): ${l.text}`).toContain(l.speaker);
        }
      }
    });

    it('lets the twins choose which clue to follow first, and the friends then send them on to the right place', () => {
      const s = compiler.Compile();
      for (const [i, route] of ['field', 'street'].entries()) {
        s.ChoosePathString('intro');
        while (s.canContinue) s.Continue();
        expect(s.currentChoices).toHaveLength(2);
        s.ChooseChoiceIndex(i);
        while (s.canContinue) s.Continue();
        expect(s.variablesState.$('outcome')).toBe(route);
      }
      const say = (friend: string, route: string) => play(s, friend, { stage: `ask_${friend}`, route }).map((l) => l.text).join(' ');
      // up the street first: Marge sends them back home, and Ellie, who heard from her, on to the third clue
      expect(say('friend2', 'street')).toMatch(/your house/);
      expect(say('friend1', 'street')).toMatch(/walkie-talkie.*(court|goat)/);
      expect(say('friend2', 'field')).not.toBe(say('friend2', 'street'));
      expect(say('friend1', 'field')).not.toBe(say('friend1', 'street'));
    });

    it('friends give their clue only when it is their turn', () => {
      for (const f of ['friend1', 'friend2', 'friend3']) {
        const helpful = play(story, f, { stage: `ask_${f}` });
        const chat = play(story, f, { stage: 'find_clue3' });
        expect(helpful.length, f).toBeGreaterThan(chat.length);
      }
    });

    it('talks about the pet that is lost', () => {
      const lost = family[PETS[sc.pet].name];
      const said = (k: string) => play(story, k, { stage: 'intro', dog: family.dog, cat: family.cat, cat2: family.cat2 }).map((l) => l.text).join(' ');
      expect(said('intro')).toContain(lost);
      expect(said('home_end')).toContain(lost);
    });

    it('the pasture animals give hints while the pet is lost, and cheer at the end', () => {
      const vars = { dog: family.dog, cat: family.cat, cat2: family.cat2, pet: family[PETS[sc.pet].name] };
      for (const k of ['goat', 'horse']) {
        for (const stage of STAGES) {
          const lines = play(story, k, { ...vars, stage });
          expect(lines.length, `${k} (${stage})`).toBeGreaterThan(0);
          for (const l of lines) expect(l.speaker, `${k} (${stage})`).toBe(k === 'goat' ? 'Goat' : 'Horse');
        }
        expect(play(story, k, { ...vars, stage: 'done' }).map((l) => l.text).join(' ')).not.toBe('');
      }
    });

    it('the lost pet has happy lines once she is found', () => {
      const lost = family[PETS[sc.pet].name];
      for (const stage of ['go_home', 'done']) {
        const lines = play(story, sc.pet, { stage, dog: family.dog, cat: family.cat, cat2: family.cat2 });
        expect(lines.map((l) => l.speaker)).toEqual([lost]);
      }
    });

    it('once the pet is home, Mom and Dad talk about more than the lost pet', () => {
      const vars = { stage: 'done', pet: 'PET', dog: 'PET', cat: 'PET', cat2: 'Cubby', parent_name: 'Dad', parent2_name: 'Mom' };
      for (const k of ['parent', 'parent2']) {
        const said = new Set<string>();
        for (let n = 0; n < 30; n++) said.add(play(story, k, vars).map((l) => l.text).join(' '));
        expect(said.size, k).toBeGreaterThan(1);
        expect([...said].some((t) => !t.includes('PET') && !/finders/.test(t)), k).toBe(true);
      }
    });

    it('never counts on the guide arrow, which the Settings page can turn off', () => {
      expect(src.toLowerCase()).not.toContain('arrow');
    });

    it('never calls the twins "detectives" (the parent asked for that)', () => {
      expect(src.toLowerCase()).not.toContain('detective');
    });
  });
}
