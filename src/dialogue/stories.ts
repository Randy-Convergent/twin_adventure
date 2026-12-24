import lilly from '../../content/dialogue/find_lilly.ink';
import stormy from '../../content/dialogue/find_stormy.ink';
import cubby from '../../content/dialogue/find_cubby.ink';
import quests from '../../content/dialogue/quests.ink';
import smallTalk from '../../content/dialogue/small_talk.ink';
import house from '../../content/dialogue/house.ink';
import type { PetId } from '../services/scenarios';

/** Each scenario's dialogue, compiled from content/dialogue/find_<id>.ink at build time. */
export const STORIES: Record<PetId, string> = { lilly, stormy, cubby };

/** The side quests' dialogue (knots named q_<quest>_<moment>; see services/quests.ts), from content/dialogue/quests.ink. */
export const QUEST_STORY: string = quests;

/** What people say about the night, the snow and the Christmas lights (knots named talk_<who>_<subject>; see services/small-talk.ts), from content/dialogue/small_talk.ink. */
export const SMALL_TALK_STORY: string = smallTalk;

/** What the twins say about the things in their house (knots named house_<thing>; see services/house.ts), from content/dialogue/house.ink. */
export const HOUSE_STORY: string = house;
