/**
 * How hard each minigame is, in plain TypeScript (tests/unit/difficulty.test.ts): easy, medium or hard.
 *
 * Before a game starts, a card (ui/level-card.ts) asks which one, with the last choice already
 * picked. Medium plays the way the game always has. With two players both twins play on the one that
 * was picked. "Level" on the panel after a round opens the card again.
 *
 * This file knows the choices and the words. What each one changes is in the game's own rules, in a
 * table called LEVELS. A new minigame joins in with an entry in SAYS here and a LEVELS table there.
 * The games without an entry have no levels: the little library, the golf course (the parent wants it no easier
 * than it is), the trampoline and the bikes.
 */
import type { Minigame, SettingStore } from './quests';

export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const DIFFICULTY_NAMES: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

/** What each level is like, for the card. Short words: the twins read this themselves. */
const SAYS = {
  hoops: { easy: 'A slow arrow and lots of green.', medium: 'Just right for a good game.', hard: 'A quick arrow and a little green.' },
  archery: { easy: 'The sight moves slowly.', medium: 'Just right for a good game.', hard: 'The sight zooms around.' },
  horses: { easy: 'A slow, easy trot.', medium: 'A happy trot.', hard: 'A fast ride! Hop in time.' },
  bird: { easy: 'Slow flying and lots of room.', medium: 'Just right for a good flight.', hard: 'Fast flying and tight spots.' },
  fishing: { easy: 'The fish are sleepy and slow.', medium: 'The fish swim along.', hard: 'The fish are quick today!' },
  lava: { easy: 'Lots of time to hop.', medium: 'Just right for a good race.', hard: 'Quick! The clock is short.' },
  drone: { easy: 'A big battery and more help.', medium: 'Just right for a good flight.', hard: 'A small battery. Find them fast!' },
  pancakes: { easy: 'A short, steady tower.', medium: 'A taller tower that sways.', hard: 'A tall, wobbly tower.' },
  snowball: { easy: 'Friends pop up for a long time.', medium: 'Just right for a good fight.', hard: 'Friends pop up and duck fast!' },
  garden: { easy: 'The others run slowly.', medium: 'Just right for a good chase.', hard: 'The others are quick and clever.' },
  cattree: { easy: 'Fewer toys, and they roll slowly.', medium: 'Just right for a good climb.', hard: 'Lots of toys, and they zoom!' },
  topgolf: { easy: 'Big targets and a slow arrow.', medium: 'Just right for a good game.', hard: 'Small targets, and a windy night!' },
} as const satisfies Partial<Record<Minigame, Record<Difficulty, string>>>;

/** The minigames that have levels. */
export type LeveledGame = keyof typeof SAYS;
export const LEVELED_GAMES = Object.keys(SAYS) as LeveledGame[];

export function isLeveled(game: string): game is LeveledGame {
  return Object.hasOwn(SAYS, game);
}

export function levelWords(game: LeveledGame): Record<Difficulty, string> {
  return SAYS[game];
}

/** Like every `twin-adventure.*` key, it goes in the save file, and a fresh start erases it. */
export const DIFFICULTY_KEY = 'twin-adventure.difficulty';
/** Set to 'off' in the browser's storage, this skips the card, so a game starts at once (for the e2e tests). */
export const LEVEL_CARD_KEY = 'twin-adventure.level-card';

/** Should a game ask how hard it should be? Yes, also when the browser won't say what is stored. */
export function asksLevel(store: SettingStore | null): boolean {
  try {
    return store?.getItem(LEVEL_CARD_KEY) !== 'off';
  } catch {
    return true;
  }
}

let chosen: Partial<Record<LeveledGame, Difficulty>> = {};

/** Read the saved choices (when the game starts, and after a save file replaced them). Anything unreadable is medium. */
export function loadDifficulties(store: SettingStore | null): void {
  chosen = {};
  try {
    const saved: unknown = JSON.parse(store?.getItem(DIFFICULTY_KEY) ?? '{}');
    if (!saved || typeof saved !== 'object') return;
    for (const [game, d] of Object.entries(saved)) {
      const known = DIFFICULTIES.find((x) => x === d);
      if (known && isLeveled(game)) chosen[game] = known;
    }
  } catch {
    // nothing stored, or not readable: every game is medium
  }
}

/** How hard this game is now. Medium until somebody picks, and always for a game without levels. */
export function difficultyOf(game: string): Difficulty {
  return (isLeveled(game) && chosen[game]) || 'medium';
}

export function setDifficulty(store: SettingStore | null, game: LeveledGame, d: Difficulty): void {
  chosen[game] = d;
  try {
    store?.setItem(DIFFICULTY_KEY, JSON.stringify(chosen));
  } catch {
    // storage is full or off: the choice lasts until the page reloads
  }
}
