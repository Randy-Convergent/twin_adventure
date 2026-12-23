/**
 * What people say about the world around them, in plain TypeScript (tests/unit/small-talk.test.ts):
 * whether it is night, snowing, or dressed up for Christmas. This picks when someone brings it up
 * and which subject; the words are in content/dialogue/small_talk.ink (knots `talk_<who>_<subject>`).
 *
 * Small talk only ever comes before what someone has to say, or takes the place of a line that
 * doesn't matter to any quest. So nobody has to wait for daylight to be told where to go.
 *
 * "Christmas" is the lights and decorations look (services/looks.ts), not a date: people talk about
 * the lights when the player can see them, and nobody gives away the surprise before that.
 */
import { CHRISTMAS_QUEST } from './christmas';
import { questKnot, SNOW_QUEST } from './quests';

export interface WorldNow {
  night: boolean;
  snow: boolean;
  lights: boolean;
}

export type Subject = 'snow' | 'lights' | 'night' | 'day';
export const SUBJECTS: readonly Subject[] = ['snow', 'lights', 'night', 'day'];

/** The pets and the pasture animals. They wait until the lost pet is home, because before that they drop hints. */
const ANIMALS: readonly string[] = ['lilly', 'stormy', 'cubby', 'goat', 'horse'];

/** Everyone who has small talk: Mom and Dad, the friends, the neighbors who walk by, and the animals. */
export const TALKERS: readonly string[] = [...ANIMALS, 'parent', 'parent2', 'friend1', 'friend2', 'friend3', 'jogger', 'mail_carrier', 'dog_walker'];

/** What there is to talk about now, the biggest surprise first. A plain day only when there is nothing else. */
export function subjectsNow(w: WorldNow): Subject[] {
  const on = SUBJECTS.filter((s) => s !== 'day' && w[s]);
  return on.length ? on : ['day'];
}

export const talkKnot = (who: string, subject: Subject): string => `talk_${who}_${subject}`;

/** The world as the dialogue files see it: `sky` is "day" or "night", `snow` and `lights` are "yes" or "no". */
export function worldVars(w: WorldNow): Record<string, string> {
  return { sky: w.night ? 'night' : 'day', snow: w.snow ? 'yes' : 'no', lights: w.lights ? 'yes' : 'no' };
}

/** Moments that bring up the snow or Christmas themselves, or that the story shouldn't be kept waiting for. */
const NO_SMALL_TALK = [...['offer', 'locked', 'find_mittens', 'to_fort'].map((m) => questKnot(SNOW_QUEST, m)), ...['parent', 'parent2'].map((who) => questKnot(CHRISTMAS_QUEST, who)), 'q_party_parent', 'q_party_parent2'];

/** Who is talking, when it isn't one of the people: a neighbor or an animal has a knot of its own, Cubby also has her bird, and Stormy her tree. */
export function speakerOf(knot: string): string {
  if (knot === questKnot('bird', 'invite') || knot === questKnot('bird', 'locked')) return 'cubby';
  return knot === questKnot('cattree', 'invite') || knot === questKnot('cattree', 'locked') ? 'stormy' : knot;
}

/** May small talk come before this conversation? Yes for someone's usual lines and for their side quests; never for a scene. */
export function smallTalkFits(who: string, knot: string, petHome = true): boolean {
  if (ANIMALS.includes(who) && !petHome) return false;
  return TALKERS.includes(who) && (knot === who || (knot.startsWith('q_') && !NO_SMALL_TALK.includes(knot)));
}

export interface Chat {
  knot: string;
  /** True: say only this. False: say it first, then what they were going to say. */
  alone: boolean;
}

/** Remembers who has said what, so the talk is about what is new and doesn't repeat itself. */
export class SmallTalk {
  /** What each person has already pointed out, for as long as it lasts. */
  private told = new Map<string, Set<Subject>>();
  private turns = new Map<string, number>();

  /**
   * The small talk for `who`, or undefined for none this time. The first talks after nightfall,
   * snow or the lights coming on start with it. After that, someone with nothing important to say
   * (`idle`) goes back and forth between their usual lines and small talk.
   */
  next(who: string, w: WorldNow, idle: boolean): Chat | undefined {
    const now = subjectsNow(w);
    const told = new Set([...(this.told.get(who) ?? [])].filter((s) => now.includes(s)));
    this.told.set(who, told);
    const fresh = now.find((s) => s !== 'day' && !told.has(s));
    if (fresh) {
      told.add(fresh);
      return { knot: talkKnot(who, fresh), alone: false };
    }
    if (!idle) return undefined;
    const turn = this.turns.get(who) ?? 0;
    this.turns.set(who, turn + 1);
    return turn % 2 ? { knot: talkKnot(who, now[((turn - 1) / 2) % now.length]!), alone: true } : undefined;
  }
}
