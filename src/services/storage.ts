/** localStorage, or null where the browser refuses it (some private-browsing modes). */
export function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
