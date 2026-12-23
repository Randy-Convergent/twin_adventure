import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Compiler } from 'inkjs/full';
import type { Story } from 'inkjs';
import { DialogueService } from '../../src/dialogue/dialogue-service';
import { isNight, PARTS, skyAt, START_MS } from '../../src/services/daylight';
import { SmallTalk, SUBJECTS, TALKERS, smallTalkFits, speakerOf, subjectsNow, talkKnot, worldVars, type WorldNow } from '../../src/services/small-talk';

const PLAIN: WorldNow = { night: false, snow: false, lights: false };
const read = (file: string) => readFileSync(`content/dialogue/${file}.ink`, 'utf8');
const WORLDS: WorldNow[] = [false, true].flatMap((night) => [false, true].flatMap((snow) => [false, true].map((lights) => ({ night, snow, lights }))));

/** Everything a knot can say in this world (its lines are shuffled, so play it a few times). */
function said(story: Story, knot: string, w: WorldNow, vars: Record<string, string> = {}): string[] {
  for (const [k, v] of Object.entries({ ...worldVars(w), ...vars })) story.variablesState.$(k, v);
  const all = new Set<string>();
  for (let n = 0; n < 6; n++) {
    story.ChoosePathString(knot);
    while (story.canContinue) {
      const text = story.Continue()!.trim();
      if (!text) continue;
      expect((story.currentTags ?? []).some((t) => t.startsWith('speaker:')), `${knot}: ${text}`).toBe(true);
      all.add(text);
    }
  }
  return [...all];
}

describe('when people talk about the world', () => {
  it('knows what there is to talk about', () => {
    expect(subjectsNow(PLAIN)).toEqual(['day']);
    expect(subjectsNow({ night: true, snow: false, lights: false })).toEqual(['night']);
    expect(subjectsNow({ night: true, snow: true, lights: true })).toEqual(['snow', 'lights', 'night']);
  });

  it('calls it night once the sky is dark, not while the game opens in the afternoon', () => {
    expect(isNight(skyAt(START_MS))).toBe(false);
    expect(isNight(skyAt(PARTS.day + PARTS.sunset + 1000))).toBe(true);
    expect(isNight(skyAt(0))).toBe(false);
  });

  it('on a plain day nothing comes before what someone has to say', () => {
    const t = new SmallTalk();
    for (let n = 0; n < 5; n++) expect(t.next('parent', PLAIN, false)).toBeUndefined();
  });

  it('everyone points out something new once, before what they have to say', () => {
    const t = new SmallTalk();
    const night = { ...PLAIN, night: true };
    for (const who of TALKERS) {
      expect(t.next(who, night, false)).toEqual({ knot: `talk_${who}_night`, alone: false });
      expect(t.next(who, night, false)).toBeUndefined();
    }
    // the next night is news again
    t.next('parent', PLAIN, false);
    expect(t.next('parent', night, false)?.knot).toBe('talk_parent_night');
  });

  it('after the Christmas ending brings it all at once, there is one new thing at a time', () => {
    const t = new SmallTalk();
    const w = { night: true, snow: true, lights: true };
    expect([1, 2, 3, 4].map(() => t.next('friend1', w, false)?.knot)).toEqual(['talk_friend1_snow', 'talk_friend1_lights', 'talk_friend1_night', undefined]);
  });

  it('someone with nothing important to say takes turns between their usual lines and small talk', () => {
    const t = new SmallTalk();
    expect([1, 2, 3, 4].map(() => t.next('jogger', PLAIN, true))).toEqual([undefined, { knot: 'talk_jogger_day', alone: true }, undefined, { knot: 'talk_jogger_day', alone: true }]);
    const w = { ...PLAIN, snow: true, lights: true };
    const talks = Array.from({ length: 10 }, () => t.next('friend2', w, true)).filter((c) => c?.alone).map((c) => c!.knot);
    expect(new Set(talks)).toEqual(new Set(['talk_friend2_snow', 'talk_friend2_lights']));
  });

  it('leaves scenes, clues, and the talks that bring up the snow or Christmas themselves alone', () => {
    for (const knot of ['parent', 'q_golf_offer', 'q_golf_invite', 'q_golf_give_balls']) expect(smallTalkFits('parent', knot), knot).toBe(true);
    for (const knot of ['intro', 'home_end', 'bike_ride', 'q_snowball_offer', 'q_christmas_parent', 'q_party_parent']) expect(smallTalkFits('parent', knot), knot).toBe(false);
    for (const knot of ['clue1', 'reunion', 'q_hoops_locked']) expect(smallTalkFits(knot, knot), knot).toBe(false);
  });
});

describe('the animals', () => {
  it('have small talk only once the lost pet is home, so their hints are never held back', () => {
    for (const who of ['lilly', 'stormy', 'cubby', 'goat', 'horse']) {
      expect(smallTalkFits(who, who, false), who).toBe(false);
      expect(smallTalkFits(who, who, true), who).toBe(true);
    }
  });

  it("Cubby's bird chase counts as Cubby talking, and Stormy's cat tree as Stormy", () => {
    expect(speakerOf('q_bird_invite')).toBe('cubby');
    expect(smallTalkFits(speakerOf('q_bird_invite'), 'q_bird_invite')).toBe(true);
    expect(speakerOf('q_cattree_invite')).toBe('stormy');
    expect(speakerOf('goat')).toBe('goat');
  });
});

describe('content/dialogue/small_talk.ink', () => {
  const src = read('small_talk');
  const compiler = new Compiler(src);
  const story = compiler.Compile();

  it('compiles without errors or warnings', () => {
    expect(compiler.errors).toEqual([]);
    expect(compiler.warnings).toEqual([]);
  });

  it('gives everyone two lines about everything, whatever else is going on', () => {
    for (const who of TALKERS) {
      for (const w of WORLDS) {
        for (const subject of subjectsNow(w)) expect(said(story, talkKnot(who, subject), w).length, `${talkKnot(who, subject)} ${JSON.stringify(w)}`).toBe(2);
      }
    }
    expect(SUBJECTS).toHaveLength(4);
  });

  it('never talks about something that is not on screen', () => {
    for (const who of TALKERS) {
      for (const w of WORLDS) {
        for (const subject of subjectsNow(w)) {
          const lines = said(story, talkKnot(who, subject), w).join(' ');
          const where = `${talkKnot(who, subject)} ${JSON.stringify(w)}: ${lines}`;
          if (!w.lights) expect(lines, where).not.toMatch(/christmas|decorat|reindeer|candy cane/i);
          if (!w.snow) expect(lines, where).not.toMatch(/snow/i);
          if (w.snow) expect(lines, where).not.toMatch(/\bstars?\b|\bmoon\b|grass|flower/i); // it is snowing: the sky is cloudy
          if (w.night) expect(lines, where).not.toMatch(/\bsun|good day|morning|after dark/i);
          else expect(lines, where).not.toMatch(/\bstars?\b|\bmoon\b|good evening|in the dark/i);
        }
      }
    }
  });

  it('never calls the twins "detectives", and never counts on the guide arrow', () => {
    expect(src.toLowerCase()).not.toMatch(/detective|arrow/);
  });
});

describe('the lost-pet stories', () => {
  const STAGES = ['intro', 'find_clue1', 'ask_friend1', 'find_clue2', 'ask_friend2', 'find_clue3', 'ask_friend3', 'find_pet', 'go_home', 'done'];
  const KNOTS = ['intro', 'parent', 'parent2', 'friend1', 'friend2', 'friend3', 'clue1', 'clue2', 'clue3', 'lilly', 'stormy', 'cubby', 'goat', 'horse', 'reunion', 'home_end', 'jogger', 'mail_carrier', 'dog_walker'];

  it.each(['lilly', 'stormy', 'cubby'])('find_%s.ink never argues with the screen, and keeps every line in every kind of weather', (pet) => {
    const story = new Compiler(read(`find_${pet}`)).Compile();
    for (const stage of STAGES) {
      for (const route of ['field', 'street']) {
        for (const knot of KNOTS) {
          const count = said(story, knot, PLAIN, { stage, route }).length;
          for (const w of WORLDS) {
            const lines = said(story, knot, w, { stage, route });
            const all = lines.join(' ');
            const where = `${knot} ${stage} ${JSON.stringify(w)}: ${all}`;
            expect(lines, where).toHaveLength(count);
            if (w.night || w.snow) expect(all, where).not.toMatch(/sunny|sunnier|in the sun\b/i);
            if (w.night) expect(all, where).not.toMatch(/morning jog|good day|dinner/i);
            if (w.snow) expect(all, where).not.toMatch(/butterfl|grass|flower/i);
            else expect(all, where).not.toMatch(/snow/i);
            if (!w.lights) expect(all, where).not.toMatch(/christmas/i);
          }
        }
      }
    }
  });
});

describe('the side quests', () => {
  const story = new Compiler(read('quests')).Compile();
  const offer = (w: WorldNow) => said(story, 'q_pancakes_offer', w, { stage: 'done' });
  const invite = (w: WorldNow) => said(story, 'q_golf_invite', w, { stage: 'done' })[0]!;

  it('Mom only calls it a pretty day when it is one, and always asks for the same food', () => {
    expect(offer(PLAIN)[0]).toMatch(/^What a pretty day! I want/);
    for (const w of WORLDS.filter((o) => o.night || o.snow)) expect(offer(w)[0], JSON.stringify(w)).not.toMatch(/pretty day/);
    for (const w of WORLDS) expect(offer(w).slice(1)).toEqual(offer(PLAIN).slice(1));
    for (const w of WORLDS) expect(offer(w)[0]).toMatch(/pancakes outside\. Can you help me get the food\?$/);
  });

  it('Dad asks where to go golfing in any weather', () => {
    expect(invite(PLAIN)).toBe('Want to go golfing? Where should we go?');
    expect(invite({ ...PLAIN, snow: true })).toBe('It never snows at Wildwood! Where should we go?');
    expect(invite({ ...PLAIN, night: true })).toBe("I'm never too sleepy for golf! Where should we go?");
  });

  it('hints never send the twins looking in the grass, which may be under the snow', () => {
    expect(read('quests')).not.toMatch(/(in|on) the grass/);
  });
});

describe('the dialogue service', () => {
  const json = (file: string) => new Compiler(read(file)).Compile().ToJson() as string;
  const service = new DialogueService(json('find_lilly'), json('quests'), json('small_talk'));
  const lines = () => {
    const out: string[] = [];
    for (let step = service.next(); ; step = service.next()) {
      if (step.line) out.push(step.line.text);
      else return { out, choices: step.choices };
    }
  };

  it('says the small talk first, then everything it would have said anyway, choices too', () => {
    service.setVars({ stage: 'done', sky: 'night' });
    service.start('q_golf_invite');
    const plain = lines();
    service.start('q_golf_invite', 'talk_parent_night');
    const chatty = lines();
    expect(chatty.out.slice(1)).toEqual(plain.out);
    expect(chatty.choices).toEqual(plain.choices);
    service.choose(0);
    lines();
    expect(service.outcome()).toBe('course');
    service.start('talk_parent_night');
    expect(lines().out).toHaveLength(1);
  });
});
