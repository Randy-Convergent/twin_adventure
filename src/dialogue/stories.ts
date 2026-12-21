import lilly from '../../content/dialogue/find_lilly.ink';
import stormy from '../../content/dialogue/find_stormy.ink';
import cubby from '../../content/dialogue/find_cubby.ink';
import quests from '../../content/dialogue/quests.ink';
import type { PetId } from '../services/scenarios';

/** Each scenario's dialogue, compiled from content/dialogue/find_<id>.ink at build time. */
export const STORIES: Record<PetId, string> = { lilly, stormy, cubby };

/** The side quests' dialogue (knots named q_<quest>_<moment>; see services/quests.ts), from content/dialogue/quests.ink. */
export const QUEST_STORY: string = quests;
