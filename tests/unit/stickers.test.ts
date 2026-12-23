import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { faceFor, nameVars } from '../../src/services/family';
import { fillNames } from '../../src/services/quest';
import { MINIGAMES, SIDE_QUESTS } from '../../src/services/quests';
import {
  PAGES, STICKERS, STICKERS_KEY, StickerBook, loadStickers, stickerBook, gameSticker, howToGet, stickersForQuests, stickersForTalk, type QuestNote,
} from '../../src/services/stickers';

class MemoryStore {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
}
const fill = (t: string) => fillNames(t, nameVars(0));
const sticker = (id: string) => STICKERS.find((s) => s.id === id)!;

describe('the stickers', () => {
  it('has one for everyone and every game, each with a picture, on pages that fit the book', () => {
    expect(new Set(STICKERS.map((s) => s.id)).size).toBe(STICKERS.length);
    for (const g of MINIGAMES) expect(sticker(gameSticker(g)), g).toBeDefined();
    for (const p of PAGES) {
      const n = STICKERS.filter((s) => s.page === p.id).length;
      expect(n, p.id).toBeGreaterThan(0);
      expect(n, `${p.id}: three rows of six`).toBeLessThanOrEqual(18);
    }
    for (const s of STICKERS) {
      expect(fill(s.name), s.id).not.toMatch(/[{}]/);
      if ('face' in s.art) expect(faceFor(fill(s.art.face))?.portrait, s.id).toBeTruthy();
      if ('sprite' in s.art) expect(existsSync(`public/assets/sprites/${s.art.sprite}.png`), s.id).toBe(true);
    }
  });

  it('come from talking to people and animals', () => {
    expect(stickersForTalk('friend1')).toEqual(['friend1']);
    expect(stickersForTalk('goat')).toEqual(['goat']);
    expect(stickersForTalk('dog_walker')).toEqual(['dog_walker', 'biscuit']);
    expect(stickersForTalk('q_hoops_locked')).toEqual([]);
  });

  it('counts what was done before there was a book', () => {
    expect(stickersForQuests(false, 'lilly', () => undefined)).toEqual([]);
    const ids = stickersForQuests(true, 'cubby', (q) => (q === 'hoops' ? 'done' : 'available'));
    expect(ids).toEqual(expect.arrayContaining(['parent', 'friend3', 'cubby', 'game_hoops']));
    expect(ids).not.toContain('lilly');
    expect(ids).not.toContain('game_golf');
  });
});

describe('what an empty space says', () => {
  const offered = (...ids: string[]): QuestNote[] => ids.map((id) => ({ id, state: 'available', note: '' }));

  it('tells how to meet a friend or an animal', () => {
    for (const s of STICKERS.filter((x) => x.page !== 'games')) expect(howToGet(s, []), s.id).toMatch(/\.$|!$/);
  });

  it('names whoever has the quest, or says what to do next in it', () => {
    const olivia = fill('{friend3}');
    expect(fill(howToGet(sticker('game_hoops'), offered('hoops')))).toContain(olivia);
    expect(howToGet(sticker('game_hoops'), [{ id: 'hoops', state: 'active', note: 'Find the ball' }])).toBe('You are on it! Find the ball.');
  });

  it('points at the quest that comes first when this one is not offered yet', () => {
    // Olivia's fishing quest waits for her basketball one
    expect(howToGet(sticker('game_fishing'), [{ id: 'hoops', state: 'active', note: 'Find the ball' }])).toContain('Find the ball');
    // the bird chase waits for the library quest
    expect(howToGet(sticker('game_bird'), offered('library'))).toContain('{friend2}');
  });

  it('says a snow game has to wait for snow, and who to talk to once it is here', () => {
    expect(fill(howToGet(sticker('game_snowball'), []))).toBe('This one needs snow! Then talk to Mom or Dad to find out more.');
    expect(howToGet(sticker('game_snowball'), offered('snowball'))).toBe('Talk to {parent2_name} or {parent_name} to find out more.');
    expect(howToGet(sticker('game_snowball'), [{ id: 'snowball', state: 'active', note: 'Find the mittens' }])).toBe('You are on it! Find the mittens.');
  });

  it('always has an answer that fits the book', () => {
    for (const s of STICKERS) expect(fill(howToGet(s, offered(...SIDE_QUESTS.map((q) => q.id)))).length, s.id).toBeLessThan(75);
  });
});

describe('keeping them', () => {
  it('sticks each one in once, and still has it next time', () => {
    const store = new MemoryStore();
    const b = new StickerBook(store);
    expect(b.earn(['goat', 'nobody'])).toEqual(['goat']);
    expect(b.earn(['goat', 'horse'])).toEqual(['horse']);
    const again = new StickerBook(store);
    expect(again.has('goat')).toBe(true);
    expect(again.count('animals')).toMatchObject({ have: 2 });
    expect(again.count().of).toBe(STICKERS.length);
  });

  it('starts empty when the store is broken, and still works for this visit', () => {
    const store = new MemoryStore();
    store.setItem(STICKERS_KEY, '{oops');
    expect(new StickerBook(store).count().have).toBe(0);
    const refuses = { getItem: () => { throw new Error('private mode'); }, setItem: () => { throw new Error('private mode'); } };
    const b = new StickerBook(refuses);
    expect(b.earn(['goat'])).toEqual(['goat']);
    expect(b.has('goat')).toBe(true);
  });

  it('keeps stickers a full store refused when the world starts again, but lets a loaded save replace stored ones', () => {
    const full = { getItem: () => null, setItem: () => { throw new Error('quota'); } };
    loadStickers(full).earn(['goat']);
    expect(loadStickers(full).has('goat')).toBe(true);
    const store = new MemoryStore();
    expect(loadStickers(store).has('goat')).toBe(true); // stored now that it can be
    store.setItem(STICKERS_KEY, '["horse"]');
    expect([loadStickers(store).has('horse'), stickerBook().has('goat')]).toEqual([true, false]);
  });
});
