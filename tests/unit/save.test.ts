import { describe, expect, it } from 'vitest';
import { ORDER } from '../../src/services/quest';
import {
  FILE_KIND, INTRO_QUEST, SAVE_KEY, canContinue, clearSave, eraseAll, exportFile, exportFileName, importFile, introEntry, introStage,
  latestSave, loadSave, newer, parseSave, setResume, takeResume, writeSave, type SaveStore,
} from '../../src/services/save';

class MemoryStore implements SaveStore {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
  get length() {
    return this.data.size;
  }
  key(i: number) {
    return [...this.data.keys()][i] ?? null;
  }
}

const mid = { scenario: 'stormy', quests: { [INTRO_QUEST]: introEntry('ask_friend2') }, position: { x: 1200, y: 840 }, tracked: 'hoops' };

describe('saved game', () => {
  it('writes and reads back the scenario, the story stage and where the twins stood', () => {
    const store = new MemoryStore();
    expect(loadSave(store)).toBeNull();
    writeSave(store, mid, 1000);
    const save = loadSave(store);
    expect(save).toEqual({ version: 1, ...mid, savedAt: 1000 });
    expect(introStage(save, ORDER)).toBe('ask_friend2');
    expect(canContinue(save)).toBe(true);
    clearSave(store);
    expect(loadSave(store)).toBeNull();
  });

  it('erases every key the game keeps, and no other', () => {
    const store = new MemoryStore();
    writeSave(store, mid, 1000);
    for (const k of ['stickers', 'fish-book', 'unlock-all', 'volume', 'something-new']) store.setItem(`twin-adventure.${k}`, '1');
    store.setItem('someone-else', 'keep');
    expect(eraseAll(store)).toBe(true);
    expect([...store.data.keys()]).toEqual(['someone-else']);
    expect(latestSave()).toBeNull();
    expect(eraseAll(null)).toBe(true);
    store.setItem('twin-adventure.volume', '1');
    store.removeItem = () => { throw new Error('no'); };
    expect(eraseAll(store)).toBe(false);
  });

  it('ignores a broken, foreign or future save instead of failing', () => {
    for (const bad of ['{not json', '[]', '"x"', JSON.stringify({ version: 99, scenario: 'lilly', quests: {} }), JSON.stringify({ version: 1, quests: {} })]) {
      expect(parseSave(bad), bad).toBeNull();
    }
    // bad fields inside a good save are dropped, the rest is kept
    const save = parseSave(JSON.stringify({
      version: 1, scenario: 'lilly', quests: { a: { state: 'nope' }, b: { state: 'active', step: 7 }, c: 4 }, position: { x: 'far', y: 2 },
    }));
    expect(save).toEqual({ version: 1, scenario: 'lilly', quests: { b: { state: 'active' } } });
  });

  it('survives a store that refuses (private browsing)', () => {
    const angry: SaveStore = {
      getItem: () => { throw new Error('no'); },
      setItem: () => { throw new Error('no'); },
      removeItem: () => { throw new Error('no'); },
      length: 0,
      key: () => null,
    };
    expect(() => writeSave(angry, mid)).not.toThrow();
    // the save is still kept in memory for the rest of the visit
    expect(latestSave()?.scenario).toBe('stormy');
    expect(loadSave(angry)).toBeNull();
    expect(() => clearSave(angry)).not.toThrow();
    expect(loadSave(null)).toBeNull();
  });

  it('maps the story stage to the intro quest and back, for every stage', () => {
    for (const stage of ORDER) {
      const save = { version: 1 as const, scenario: 'lilly', quests: { [INTRO_QUEST]: introEntry(stage) } };
      expect(introStage(save, ORDER)).toBe(stage);
      expect(canContinue(save)).toBe(true);
    }
    // no save, or a step this version doesn't know, starts the story from the beginning
    expect(introStage(null, ORDER)).toBe('intro');
    expect(introStage({ version: 1, scenario: 'lilly', quests: { [INTRO_QUEST]: { state: 'active', step: 'fly_to_moon' } } }, ORDER)).toBe('intro');
    expect(canContinue(null)).toBe(false);
  });

  it('keeps the copy written last, for syncing two copies later', () => {
    const old = { version: 1 as const, scenario: 'lilly', quests: {}, savedAt: 1 };
    const fresh = { ...old, scenario: 'cubby', savedAt: 2 };
    expect(newer(old, fresh)).toBe(fresh);
    expect(newer(fresh, old)).toBe(fresh);
    expect(newer(null, old)).toBe(old);
    expect(newer({ ...old, savedAt: undefined }, old)).toBe(old);
  });

  it('hands a save to World once', () => {
    const save = parseSave(JSON.stringify({ version: 1, ...mid }));
    setResume(save);
    expect(takeResume()).toBe(save);
    expect(takeResume()).toBeNull();
  });
});

describe('save file', () => {
  it('holds every key the game keeps, and nothing else', () => {
    const store = new MemoryStore();
    writeSave(store, mid);
    store.setItem('twin-adventure.books-read', '["a"]');
    store.setItem('someone-else', 'secret');
    const text = exportFile(store, new Date('2026-12-21T10:00:00Z'));
    const file = JSON.parse(text);
    expect(file.kind).toBe(FILE_KIND);
    expect(Object.keys(file.data).sort()).toEqual(['twin-adventure.books-read', SAVE_KEY]);
    expect(exportFileName(new Date(2026, 11, 21))).toBe('twin-adventure-save-2026-12-21.json');
  });

  it('loads back on another device, replacing only the game keys', () => {
    const from = new MemoryStore();
    writeSave(from, mid);
    from.setItem('twin-adventure.books-read', '["a"]');
    const text = exportFile(from);

    const to = new MemoryStore();
    to.setItem('twin-adventure.volume', '0.5'); // not in the file: cleared, like a fresh copy
    to.setItem('other-site', 'keep');
    const save = importFile(to, text);
    expect(save?.scenario).toBe('stormy');
    expect(introStage(save, ORDER)).toBe('ask_friend2');
    expect(to.getItem('twin-adventure.books-read')).toBe('["a"]');
    expect(to.getItem('twin-adventure.volume')).toBeNull();
    expect(to.getItem('other-site')).toBe('keep');
  });

  it("changes nothing when the file isn't a save file", () => {
    const to = new MemoryStore();
    writeSave(to, mid);
    const before = new Map(to.data);
    for (const bad of ['', 'hello', '{}', JSON.stringify({ kind: FILE_KIND, data: { 'twin-adventure.volume': '1' } })]) {
      expect(importFile(to, bad), bad).toBeNull();
    }
    // keys from other sites in a file are never written
    const sneaky = JSON.stringify({ kind: FILE_KIND, data: { [SAVE_KEY]: JSON.stringify({ version: 1, ...mid }), 'other-site': 'x' } });
    expect(importFile(to, sneaky)).not.toBeNull();
    expect(to.getItem('other-site')).toBeNull();
    expect(before.get(SAVE_KEY)).toBeDefined();
  });

  it('puts everything back when the store fills up halfway through loading', () => {
    const from = new MemoryStore();
    writeSave(from, mid);
    from.setItem('twin-adventure.books-read', '["a","b","c"]');
    const text = exportFile(from);

    class FullStore extends MemoryStore {
      writes = 0;
      full = false;
      setItem(k: string, v: string) {
        if (this.full && ++this.writes === 2) throw new Error('QuotaExceededError'); // the second write of the file fails
        super.setItem(k, v);
      }
    }
    const to = new FullStore();
    writeSave(to, { scenario: 'cubby', quests: {} }, 5);
    to.setItem('twin-adventure.volume', '0.25');
    const before = new Map(to.data);
    to.full = true;
    expect(importFile(to, text)).toBeNull();
    to.full = false;
    expect(to.data).toEqual(before);
  });
});
