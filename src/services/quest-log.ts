/**
 * The quest system: every quest in the game, what state each one is in, and which step comes
 * next. Plain TypeScript with no Phaser in it (tests/unit/quest-log.test.ts).
 *
 * A quest is data (a QuestDef): a title and a list of steps. Each step has a goal line for the
 * HUD, a place for the guide arrow to point, and the event that finishes it ("talked to Olivia",
 * "a basketball round ended with 3 baskets or more"). The World scene turns what happens in the
 * game into QuestEvents and hands them to the QuestLog; the log moves every active quest along
 * and says what changed, so the HUD can show it.
 *
 * Each quest is in one of four states:
 *   locked     waiting for the quests in `after` to be done
 *   available  ready; a quest with a `giver` waits here until that person offers it
 *   active     being played: `step` is the step it is on
 *   done       finished
 * A quest with no giver starts by itself as soon as it unlocks (the intro quest starts at once).
 */

import type { QuestState, SavedQuest } from './save';

export type { QuestState, SavedQuest };

/** Something that happened in the game, e.g. { type: 'talked', who: 'friend3' } or { type: 'played', game: 'hoops', score: 4 }. */
export interface QuestEvent {
  type: string;
  [field: string]: string | number | boolean | undefined;
}

/** A field in an EventMatch: the event's field must equal it, or be at least `min`. */
export type MatchValue = string | number | boolean | { min: number };

/** Which events finish a step: the same type, and every other field listed here must match. */
export interface EventMatch {
  type: string;
  [field: string]: MatchValue;
}

export interface QuestStep {
  /** Unique within the quest. Saves store it, so renaming a step sends a saved game back to the quest's first step. */
  id: string;
  /** Short goal line for the HUD. {placeholders} are filled with names (see fillNames in quest.ts). */
  goal: string;
  /** Where the guide arrow points: a map marker, an NPC id, or a place the World scene knows. None: no arrow. */
  target?: string;
  when: EventMatch;
  /** How many matching events the step needs (default 1). */
  times?: number;
}

export interface QuestDef {
  id: string;
  title: string;
  /** The main story, or a side quest (the HUD tracks the main quest first). */
  kind: 'main' | 'side';
  /** The NPC who offers the quest. Without one, the quest starts as soon as it unlocks. */
  giver?: string;
  /** Someone else who can offer it too (Mom and Dad start the snowball fight together). */
  alsoGiver?: string;
  /** Quests that must be done before this one unlocks. */
  after?: string[];
  steps: QuestStep[];
  /** Which order the steps are in, for a quest that can go more than one way (kept in saves). */
  route?: string;
}


export interface QuestProgress {
  state: QuestState;
  /** Index of the current step while active. */
  step: number;
  /** Matching events counted so far for the current step. */
  count: number;
}


export interface QuestChange {
  quest: string;
  /** What happened: it started, moved to its next step, counted one more event, or finished. */
  kind: 'started' | 'step' | 'count' | 'done';
}

const STATES: readonly QuestState[] = ['locked', 'available', 'active', 'done'];

export function matches(m: EventMatch, e: QuestEvent): boolean {
  if (m.type !== e.type) return false;
  for (const [k, want] of Object.entries(m)) {
    if (k === 'type') continue;
    const got = e[k];
    if (typeof want === 'object') {
      if (typeof got !== 'number' || got < want.min) return false;
    } else if (got !== want) return false;
  }
  return true;
}

export class QuestLog {
  private readonly defs: QuestDef[];
  private readonly progress = new Map<string, QuestProgress>();
  /** The side quest the player chose to follow (pause menu, Quests page), if any. */
  private pinned?: string;
  /** Quests put away for now (see rest). */
  private readonly resting = new Set<string>();

  constructor(defs: readonly QuestDef[], saved: Record<string, SavedQuest> = {}) {
    const ids = new Set<string>();
    for (const d of defs) {
      if (ids.has(d.id)) throw new Error(`quest ${d.id} is listed twice`);
      if (d.steps.length === 0) throw new Error(`quest ${d.id} has no steps`);
      ids.add(d.id);
    }
    this.defs = [...defs];
    for (const d of defs) this.progress.set(d.id, restore(d, saved[d.id]));
    this.unlock();
  }

  /** Every quest that isn't resting. */
  get quests(): readonly QuestDef[] {
    return this.defs.filter((d) => !this.resting.has(d.id));
  }

  /**
   * Put a quest away for now, or bring it back (the snowball quest rests while there is no snow).
   * A resting quest isn't offered, listed or followed, and nothing moves it along, but it keeps
   * its state and its step, in saves too, so it carries on where it was.
   */
  rest(id: string, on: boolean): void {
    if (on) this.resting.add(id);
    else this.resting.delete(id);
  }

  /** Bring in one more quest while the game runs. If it is already unlocked and has no giver, it starts. */
  add(def: QuestDef): QuestChange[] {
    if (this.def(def.id)) return [];
    this.defs.push(def);
    this.progress.set(def.id, restore(def, undefined));
    return this.unlock();
  }

  /** Swap a quest for the same quest with its steps in another order. An active quest stays on the step it is on. */
  reroute(def: QuestDef): void {
    const i = this.defs.findIndex((d) => d.id === def.id);
    const p = this.progress.get(def.id);
    if (i < 0 || !p) return;
    if (p.state === 'active') {
      const step = def.steps.findIndex((s) => s.id === this.defs[i]!.steps[p.step]!.id);
      if (step < 0) return;
      p.step = step;
    }
    this.defs[i] = def;
  }

  /** Take a quest out of the game while it runs (a party whose days are over). Its progress goes too. */
  remove(id: string): void {
    const i = this.defs.findIndex((d) => d.id === id);
    if (i < 0) return;
    this.defs.splice(i, 1);
    this.progress.delete(id);
  }

  def(id: string): QuestDef | undefined {
    return this.defs.find((d) => d.id === id);
  }

  state(id: string): QuestState | undefined {
    return this.progress.get(id)?.state;
  }

  /** The step a quest is on, while it is active (and not resting). */
  step(id: string): QuestStep | undefined {
    const p = this.progress.get(id);
    return !this.resting.has(id) && p?.state === 'active' ? this.def(id)!.steps[p.step] : undefined;
  }

  /** Events counted toward the current step, and how many it needs (for "2 of 3" in the HUD). */
  count(id: string): { have: number; need: number } | undefined {
    const s = this.step(id);
    return s && { have: this.progress.get(id)!.count, need: s.times ?? 1 };
  }

  /** Start an available quest (when its giver offers it). Returns false if it isn't available. */
  start(id: string): boolean {
    const p = this.progress.get(id);
    if (p?.state !== 'available' || this.resting.has(id)) return false;
    p.state = 'active';
    p.step = 0;
    p.count = 0;
    return true;
  }

  /** The first quest that this NPC can offer now, if any. */
  offeredBy(npc: string): QuestDef | undefined {
    return this.quests.find((d) => (d.giver === npc || d.alsoGiver === npc) && this.state(d.id) === 'available');
  }

  /** The quest the HUD shows: the active main quest, else the side quest the player follows, else the first active one. */
  tracked(): QuestDef | undefined {
    const active = this.quests.filter((d) => this.state(d.id) === 'active');
    return active.find((d) => d.kind === 'main') ?? active.find((d) => d.id === this.pinned) ?? active[0];
  }

  /** The side quest the player chose to follow (kept in saves). */
  get followed(): string | undefined {
    return this.pinned;
  }

  /** Follow this quest (it must be active). Returns false if it isn't. */
  follow(id: string | undefined): boolean {
    if (!id || this.state(id) !== 'active') return false;
    this.pinned = id;
    return true;
  }

  /** Follow the next active side quest after the tracked one, wrapping around. Returns the quest now followed. */
  followNext(): QuestDef | undefined {
    const side = this.quests.filter((d) => d.kind === 'side' && this.state(d.id) === 'active');
    if (!side.length) return undefined;
    const i = side.findIndex((d) => d.id === this.tracked()?.id);
    const next = side[(i + 1) % side.length]!;
    this.pinned = next.id;
    return next;
  }

  /** Move every active quest whose current step this event finishes (or just the quest `only`). Returns what changed. */
  handle(e: QuestEvent, only?: string): QuestChange[] {
    const changes: QuestChange[] = [];
    for (const d of this.quests) {
      const p = this.progress.get(d.id)!;
      if (p.state !== 'active' || (only !== undefined && d.id !== only)) continue;
      const s = d.steps[p.step]!;
      if (!matches(s.when, e)) continue;
      p.count += 1;
      if (p.count < (s.times ?? 1)) {
        changes.push({ quest: d.id, kind: 'count' });
        continue;
      }
      p.count = 0;
      if (p.step + 1 < d.steps.length) {
        p.step += 1;
        changes.push({ quest: d.id, kind: 'step' });
      } else {
        p.state = 'done';
        changes.push({ quest: d.id, kind: 'done' });
      }
    }
    if (changes.some((c) => c.kind === 'done')) changes.push(...this.unlock());
    return changes;
  }

  /** Finish a quest at once, whatever state it is in (used by the e2e tests to open every minigame). */
  complete(id: string): QuestChange[] {
    const p = this.progress.get(id);
    if (!p || p.state === 'done') return [];
    p.state = 'done';
    return [{ quest: id, kind: 'done' as const }, ...this.unlock()];
  }

  /** Every quest's state, for a save. */
  toSave(): Record<string, SavedQuest> {
    const out: Record<string, SavedQuest> = {};
    for (const d of this.defs) {
      const p = this.progress.get(d.id)!;
      out[d.id] = p.state === 'active'
        ? { state: p.state, step: d.steps[p.step]!.id, count: p.count, ...(d.route ? { route: d.route } : {}) } : { state: p.state };
    }
    return out;
  }

  /** Locked quests whose `after` quests are all done become available; those without a giver start. */
  private unlock(): QuestChange[] {
    const changes: QuestChange[] = [];
    for (const d of this.defs) {
      const p = this.progress.get(d.id)!;
      if (p.state !== 'locked' || !(d.after ?? []).every((id) => this.state(id) === 'done')) continue;
      p.state = 'available';
      if (!d.giver) {
        this.start(d.id);
        changes.push({ quest: d.id, kind: 'started' });
      }
    }
    return changes;
  }
}

/** A quest's progress from a save, checked against the quest data (which may have changed since). */
function restore(d: QuestDef, s: SavedQuest | undefined): QuestProgress {
  const fresh: QuestProgress = { state: 'locked', step: 0, count: 0 };
  if (!s || !STATES.includes(s.state)) return fresh;
  if (s.state !== 'active') return { ...fresh, state: s.state === 'available' && !d.giver ? 'locked' : s.state };
  const i = d.steps.findIndex((st) => st.id === s.step);
  if (i < 0) return { state: 'active', step: 0, count: 0 };
  const need = d.steps[i]!.times ?? 1;
  const count = typeof s.count === 'number' && s.count >= 0 && s.count < need ? Math.floor(s.count) : 0;
  return { state: 'active', step: i, count };
}
