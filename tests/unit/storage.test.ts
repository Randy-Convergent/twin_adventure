import { afterEach, expect, it, vi } from 'vitest';
import { closeStorage, storage } from '../../src/services/storage';

afterEach(() => vi.unstubAllGlobals());

it('once closed, saves nothing more, even for a service that already holds the storage', () => {
  const data = new Map<string, string>();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
      get length() {
        return data.size;
      },
      key: (i: number) => [...data.keys()][i] ?? null,
    },
  });
  const held = storage()!;
  held.setItem('a', '1');
  expect([held.getItem('a'), held.length, held.key(0)]).toEqual(['1', 1, 'a']);
  closeStorage();
  held.setItem('b', '2');
  held.removeItem('a');
  expect([held.getItem('a'), held.length, held.key(0)]).toEqual([null, 0, null]);
  expect([...data]).toEqual([['a', '1']]);
  expect(storage()).toBeNull();
});
