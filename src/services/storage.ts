let closed = false;

/** localStorage, or null where the browser refuses it (some private-browsing modes) or after `closeStorage`. */
export function storage(): Storage | null {
  if (closed) return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** From now until the page loads again, nothing more is read or saved (a fresh start, see fresh-start.ts). */
export function closeStorage(): void {
  closed = true;
}
