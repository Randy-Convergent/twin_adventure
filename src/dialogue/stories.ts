import lilly from '../../content/dialogue/find_lilly.ink';
import stormy from '../../content/dialogue/find_stormy.ink';
import cubby from '../../content/dialogue/find_cubby.ink';
import type { PetId } from '../services/scenarios';

/** Each scenario's dialogue, compiled from content/dialogue/find_<id>.ink at build time. */
export const STORIES: Record<PetId, string> = { lilly, stormy, cubby };
