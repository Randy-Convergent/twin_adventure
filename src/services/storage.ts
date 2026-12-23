import type { SaveStore } from './save';

let closed = false;

/**
 * localStorage, or null where the browser refuses it (some private-browsing modes) or after
 * `closeStorage`. Some services keep what this returns, so it also checks on every use: once
 * storage is closed it reads as empty and drops writes.
 */
export function storage(): SaveStore | null {
  if (closed) return null;
  let real: Storage;
  try {
    real = window.localStorage;
  } catch {
    return null;
  }
  return {
    getItem: (key) => (closed ? null : real.getItem(key)),
    setItem: (key, value) => {
      if (!closed) real.setItem(key, value);
    },
    removeItem: (key) => {
      if (!closed) real.removeItem(key);
    },
    get length() {
      return closed ? 0 : real.length;
    },
    key: (index) => (closed ? null : real.key(index)),
  };
}

/** From now until the page loads again, nothing more is read or saved (a fresh start, see fresh-start.ts). */
export function closeStorage(): void {
  closed = true;
}
