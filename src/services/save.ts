/**
 * Saving the game. Plain TypeScript with no Phaser in it (tests/unit/save.test.ts).
 *
 * The adventure autosaves to the browser's localStorage under one key, as JSON with a version
 * number, so a later format can read (or politely drop) an older save. A broken or unreadable save
 * is ignored, never fatal: the game just starts fresh.
 *
 * The pause menu can also download everything the game keeps (this save plus the books read,
 * sound settings and so on, every `twin-adventure.*` key) as one small text file, and load such a
 * file back. That is the "save file" a parent can keep or copy to another device.
 *
 * Cloud saves later: the save is one versioned JSON document with a `savedAt` time, so a sync
 * backend (for example a Cloudflare Worker with a Durable Object per family member) can store the
 * same document and keep whichever copy is newer (last write wins, see `newer`). The game only
 * talks to a SaveStore, so the backend can wrap localStorage without the scenes changing.
 */
import type { Stage } from './quest';

export const SAVE_KEY = 'twin-adventure.save';
export const SAVE_VERSION = 1;
/** Every key the game keeps in localStorage starts with this. */
export const KEY_PREFIX = 'twin-adventure.';

export type QuestState = 'locked' | 'available' | 'active' | 'done';
const STATES: readonly QuestState[] = ['locked', 'available', 'active', 'done'];

/** One quest in a save: its state, and while it is active the step it is on (by id) and a count toward that step. */
export interface SavedQuest {
  state: QuestState;
  step?: string;
  count?: number;
  /** The order the twins chose for a quest whose steps can go more than one way (the lost-pet story). */
  route?: string;
}

export interface SaveData {
  version: typeof SAVE_VERSION;
  /** The lost-pet scenario picked on the title screen (its id, e.g. "lilly"). */
  scenario: string;
  /** Every quest's progress, by quest id. */
  quests: Record<string, SavedQuest>;
  /** Where the leading twin stood, in world pixels (feet). */
  position?: { x: number; y: number };
  /** When it was written (ms since 1970), so two copies of a save can be compared. */
  savedAt?: number;
  /** The side quest the player chose to follow on the Quests page. */
  tracked?: string;
}

/** Minimal storage interface so tests can pass a fake instead of window.localStorage. */
export interface SaveStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  readonly length: number;
  key(index: number): string | null;
}

/** The saved game, or null if there is none or it can't be read. */
export function loadSave(store: SaveStore | null): SaveData | null {
  let raw: string | null = null;
  try {
    raw = store?.getItem(SAVE_KEY) ?? null;
  } catch {
    return null;
  }
  return raw ? parseSave(raw) : null;
}

/** The save written last in this visit, kept in memory too, so a store that refuses writes never loses progress mid-visit. */
let latest: SaveData | null = null;

export function latestSave(): SaveData | null {
  return latest;
}

export function writeSave(store: SaveStore | null, data: Omit<SaveData, 'version' | 'savedAt'>, now: number = Date.now()): void {
  latest = { version: SAVE_VERSION, ...data, savedAt: now };
  try {
    store?.setItem(SAVE_KEY, JSON.stringify(latest));
  } catch {
    // private browsing or a full store: the game goes on, it just isn't saved
  }
}

export function clearSave(store: SaveStore | null): void {
  try {
    store?.removeItem(SAVE_KEY);
  } catch {
    // nothing to clear
  }
}

/** Erase everything the game keeps (every `twin-adventure.*` key, never another site's). False if the browser refused. */
export function eraseAll(store: SaveStore | null): boolean {
  latest = null;
  if (!store) return true; // nothing is kept here
  try {
    const keys: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k?.startsWith(KEY_PREFIX)) keys.push(k);
    }
    for (const k of keys) store.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

/** A save from its JSON text, checked field by field; null if it isn't one. */
export function parseSave(text: string): SaveData | null {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(v) || v.version !== SAVE_VERSION || typeof v.scenario !== 'string' || !isRecord(v.quests)) return null;
  const quests: Record<string, SavedQuest> = {};
  for (const [id, q] of Object.entries(v.quests)) {
    if (!isRecord(q) || !STATES.includes(q.state as QuestState)) continue;
    const s: SavedQuest = { state: q.state as QuestState };
    if (typeof q.step === 'string') s.step = q.step;
    if (typeof q.count === 'number' && Number.isFinite(q.count)) s.count = q.count;
    if (typeof q.route === 'string') s.route = q.route;
    quests[id] = s;
  }
  const out: SaveData = { version: SAVE_VERSION, scenario: v.scenario, quests };
  const p = v.position;
  if (isRecord(p) && typeof p.x === 'number' && typeof p.y === 'number' && Number.isFinite(p.x) && Number.isFinite(p.y)) {
    out.position = { x: p.x, y: p.y };
  }
  if (typeof v.savedAt === 'number' && Number.isFinite(v.savedAt)) out.savedAt = v.savedAt;
  if (typeof v.tracked === 'string') out.tracked = v.tracked;
  return out;
}

/** Of two copies of a save (this device's and a synced one), the one written last; a copy without a time loses. */
export function newer(a: SaveData | null, b: SaveData | null): SaveData | null {
  if (!a || !b) return a ?? b;
  return (b.savedAt ?? 0) > (a.savedAt ?? 0) ? b : a;
}

// ---------------------------------------------------------------- the lost-pet story in a save
/** The intro quest's id in a save. */
export const INTRO_QUEST = 'lost_pet';

/** The intro quest's entry in a save, from the story's stage. */
export function introEntry(stage: Stage): SavedQuest {
  return stage === 'done' ? { state: 'done' } : { state: 'active', step: stage };
}

/** The story's stage from a save ('intro' if the save has none, or one this version doesn't know). */
export function introStage(save: SaveData | null, stages: readonly Stage[]): Stage {
  const q = save?.quests[INTRO_QUEST];
  if (q?.state === 'done') return 'done';
  return q?.state === 'active' && stages.includes(q.step as Stage) ? (q.step as Stage) : 'intro';
}

/**
 * True if a save holds an adventure to go back to (the title screen then offers to continue): the
 * intro story under way, or finished, with the neighborhood open to explore.
 */
export function canContinue(save: SaveData | null): boolean {
  const s = save?.quests[INTRO_QUEST]?.state;
  return s === 'active' || s === 'done';
}

// ---------------------------------------------------------------- the save file
export const FILE_KIND = 'twin-adventure-save';

/** Everything the game keeps, as the text of a save file. */
export function exportFile(store: SaveStore | null, now: Date = new Date()): string {
  const data: Record<string, string> = {};
  try {
    if (store) {
      for (let i = 0; i < store.length; i++) {
        const k = store.key(i);
        if (k?.startsWith(KEY_PREFIX)) data[k] = store.getItem(k) ?? '';
      }
    }
  } catch {
    // whatever could be read goes in the file
  }
  return JSON.stringify({ kind: FILE_KIND, saved: now.toISOString(), data }, null, 2);
}

/** File name for a download, e.g. twin-adventure-save-2026-12-21.json. */
export function exportFileName(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `twin-adventure-save-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

/**
 * Load a save file's text: its keys replace the game's (other sites' keys are never touched).
 * Returns the save it holds, or null (and changes nothing) if the text isn't a save file.
 */
export function importFile(store: SaveStore | null, text: string): SaveData | null {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(v) || v.kind !== FILE_KIND || !isRecord(v.data)) return null;
  const entries = Object.entries(v.data).filter((e): e is [string, string] => e[0].startsWith(KEY_PREFIX) && typeof e[1] === 'string');
  const saved = entries.find(([k]) => k === SAVE_KEY);
  const save = saved ? parseSave(saved[1]) : null;
  if (!save || !store) return null;
  // keep the old values, so a failed write (a full store) can put everything back as it was
  const old = new Map<string, string>();
  try {
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k?.startsWith(KEY_PREFIX)) old.set(k, store.getItem(k) ?? '');
    }
  } catch {
    return null;
  }
  try {
    for (const k of old.keys()) store.removeItem(k);
    for (const [k, val] of entries) store.setItem(k, val);
  } catch {
    try {
      for (const [k] of entries) store.removeItem(k);
      for (const [k, val] of old) store.setItem(k, val);
    } catch {
      // the store refuses even the old values: nothing more can be done
    }
    return null;
  }
  return save;
}

// ---------------------------------------------------------------- the adventure being started
// Shared state, like scenarios.ts: the title screen (or a loaded save file) says whether World
// picks up a saved adventure or starts a new one.
let resume: SaveData | null = null;

export function setResume(save: SaveData | null): void {
  resume = save;
}

/** The save World should pick up, if any. World reads it once, when it starts. */
export function takeResume(): SaveData | null {
  const r = resume;
  resume = null;
  return r;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
