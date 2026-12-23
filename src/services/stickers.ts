/**
 * The sticker book: a sticker for every friend, animal and game in the neighborhood, so the twins
 * can see what they haven't met or tried yet. Plain TypeScript with no Phaser in it
 * (tests/unit/stickers.test.ts); the screen is ui/sticker-book.ts.
 *
 * A friend's or an animal's sticker comes from talking to them, a game's from playing it or from
 * finishing the quest that opens it. The list is made from the game's own data, so a new minigame
 * gets its sticker by itself. Stickers are kept in localStorage under their own key, which goes in
 * the save file like everything else. An empty space says how to get its sticker.
 */
import { MINIGAMES, SIDE_QUESTS, UNLOCK_NAMES, questFor, type Minigame } from './quests';

export type StickerPage = 'friends' | 'animals' | 'games';
export const PAGES: readonly { id: StickerPage; label: string }[] = [
  { id: 'friends', label: 'Friends' }, { id: 'animals', label: 'Animals' }, { id: 'games', label: 'Games' },
];

export interface Sticker {
  id: string;
  page: StickerPage;
  /** Its name, with names from family.json in {braces}. */
  name: string;
  /** A picture: a portrait of this person or pet (their name), a walking sprite, or a quest item's picture. */
  art: { face: string } | { sprite: string } | { item: string };
  /** How to get it (friends and animals; a game's comes from its quest). */
  how?: string;
}

const friend = (id: string, name: string, how: string): Sticker => ({ id, page: 'friends', name, art: { face: name }, how });
const neighbor = (id: string, name: string, how: string): Sticker => ({ id, page: 'friends', name, art: { sprite: id }, how });
const pet = (id: string, name: string): Sticker => ({ id, page: 'animals', name, art: { face: name }, how: `Pet ${name} at home.` });

/** A game's picture is the first thing its quest asks for; these have none, so they get their own drawing. */
const GAME_ITEMS: Partial<Record<Minigame, string>> = { library: 'sticker_book', trampoline: 'sticker_bounce' };

export const STICKERS: readonly Sticker[] = [
  friend('parent2', '{parent2_name}', 'Say hi at home.'),
  friend('parent', '{parent_name}', 'Say hi at home.'),
  friend('friend1', '{friend1}', 'Say hi across the street.'),
  friend('friend2', '{friend2}', 'Say hi at the house up the street.'),
  friend('friend3', '{friend3}', 'Say hi at the basketball court.'),
  neighbor('jogger', 'Jogger', 'Somebody runs along the sidewalks. Say hi!'),
  neighbor('mail_carrier', 'Mail carrier', 'Somebody brings letters to every house. Say hi!'),
  neighbor('dog_walker', 'Dog walker', 'Somebody is out walking a dog. Say hi!'),
  pet('lilly', '{dog}'),
  pet('stormy', '{cat}'),
  pet('cubby', '{cat2}'),
  { id: 'goat', page: 'animals', name: 'Goats', art: { sprite: 'goat' }, how: 'They live behind the fence by your house. Say hi!' },
  { id: 'horse', page: 'animals', name: 'Horses', art: { sprite: 'horse' }, how: 'They live behind the fence by your house. Say hi!' },
  { id: 'biscuit', page: 'animals', name: 'Biscuit', art: { sprite: 'neighbor_dog' }, how: 'This little dog goes on lots of walks. Say hi!' },
  ...MINIGAMES.map((g): Sticker => ({
    id: gameSticker(g), page: 'games', name: UNLOCK_NAMES[g], art: { item: GAME_ITEMS[g] ?? questFor(g)?.items?.[0]?.id ?? 'star' },
  })),
];

export function gameSticker(game: Minigame): string {
  return `game_${game}`;
}

/** The stickers a talk earns: the person or animal, and Biscuit along with her walker. */
export function stickersForTalk(who: string): string[] {
  const ids = who === 'dog_walker' ? ['dog_walker', 'biscuit'] : [who];
  return ids.filter((id) => STICKERS.some((s) => s.id === id));
}

/**
 * What a game played before there was a sticker book has earned: everyone in the lost-pet story, once
 * it is done, and every game whose quest is done.
 */
export function stickersForQuests(introDone: boolean, lostPet: string, state: (quest: string) => string | undefined): string[] {
  return [
    ...(introDone ? ['parent', 'parent2', 'friend1', 'friend2', 'friend3', lostPet] : []),
    ...SIDE_QUESTS.filter((q) => state(q.id) === 'done').map((q) => gameSticker(q.unlocks)),
  ];
}

// ---------------------------------------------------------------- what an empty space says
/** A quest as the HUD knows it (menu.ts, QuestLine): only quests that are offered, under way or done are listed. */
export interface QuestNote {
  id: string;
  state: 'active' | 'available' | 'done';
  note: string;
}

/** How to get a sticker, with names still in {braces}. For a game it is whatever comes next: a quest under way, or who to talk to. */
export function howToGet(s: Sticker, quests: readonly QuestNote[]): string {
  if (s.how) return s.how;
  let q = SIDE_QUESTS.find((d) => gameSticker(d.unlocks) === s.id);
  // a quest that isn't offered yet waits for another one: point at the first that can be done now
  for (let guard = 0; q && guard < SIDE_QUESTS.length; guard++) {
    const now = quests.find((l) => l.id === q!.id);
    if (now?.state === 'active') return `You are on it! ${now.note}.`;
    if (now?.state === 'available') break;
    const before = SIDE_QUESTS.find((d) => q!.after?.includes(d.id) && quests.find((l) => l.id === d.id)?.state !== 'done');
    if (!before) break;
    q = before;
  }
  if (!q?.giver) return 'Keep exploring!';
  const talk = `alk to {${giverName(q.giver)}} to find out more.`;
  // a snow game's quest isn't listed while there is no snow
  return q.look && !quests.some((l) => l.id === q!.id) ? `This one needs ${q.look}! Then t${talk}` : `T${talk}`;
}

function giverName(giver: string): string {
  return giver === 'parent' ? 'parent_name' : giver === 'parent2' ? 'parent2_name' : giver;
}

// ---------------------------------------------------------------- keeping them
export const STICKERS_KEY = 'twin-adventure.stickers';

/** Minimal storage interface so tests can pass a fake instead of window.localStorage. */
export interface StickerStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** The stickers the twins have. Kept in memory too, so a browser that refuses to store them still shows them this visit. */
export class StickerBook {
  private readonly have = new Set<string>();
  /** Did the last write work? If not, this copy is the only one. */
  private saved = true;

  constructor(private readonly store: StickerStore | null) {
    try {
      const v: unknown = JSON.parse(store?.getItem(STICKERS_KEY) ?? '[]');
      if (Array.isArray(v)) for (const id of v) if (typeof id === 'string') this.have.add(id);
    } catch {
      // nothing stored, or not readable: an empty book
    }
  }

  has(id: string): boolean {
    return this.have.has(id);
  }

  /** Stick these in. Returns the ones that are new. */
  earn(ids: readonly string[]): string[] {
    const fresh = ids.filter((id) => !this.have.has(id) && STICKERS.some((s) => s.id === id));
    if (!fresh.length) return [];
    for (const id of fresh) this.have.add(id);
    this.saved = false;
    try {
      this.store?.setItem(STICKERS_KEY, JSON.stringify([...this.have]));
      this.saved = !!this.store;
    } catch {
      // private browsing or a full store: they last until the page reloads
    }
    return fresh;
  }

  /** Stickers the browser refused to store (none if the last write worked). */
  unsaved(): string[] {
    return this.saved ? [] : [...this.have];
  }

  /** How many of a page's stickers (or of all of them) are in. */
  count(page?: StickerPage): { have: number; of: number } {
    const all = STICKERS.filter((s) => !page || s.page === page);
    return { have: all.filter((s) => this.have.has(s.id)).length, of: all.length };
  }
}

// Shared state, like settings.ts: World sticks stickers in, the HUD shows the book.
let book: StickerBook | undefined;

/** Read the stored stickers (when the world starts, so a loaded save file's stickers count). */
export function loadStickers(store: StickerStore | null): StickerBook {
  const kept = book?.unsaved() ?? [];
  book = new StickerBook(store);
  book.earn(kept); // a browser that refuses to store them: carry this visit's stickers over
  return book;
}

export function stickerBook(): StickerBook {
  return (book ??= new StickerBook(null));
}
