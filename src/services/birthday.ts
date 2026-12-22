/**
 * The birthday ending, in plain TypeScript (no Phaser): tested in tests/unit/birthday.test.ts.
 *
 * From the day in content/birthday.json on, once the lost pet is home, one last main quest sends
 * the twins to the backyard. Everyone is there: a surprise, a song, candles to blow out, a letter
 * and the credits. Then the twins go on exploring, and the party table stays, so they can come
 * back to it. Before that day nothing in the game mentions it. The scene is scenes/party.ts.
 *
 * Every personal word is in content/birthday.json. A line there that starts with TODO is a
 * placeholder: a preview shows it, the real party leaves it out.
 *
 * To see it early, open the game with ?party in the address (the quest is on, play up to it) or
 * ?party=now (straight to the party). A preview never touches the saved party.
 */
import content from '../../content/birthday.json';
import { family } from './family';
import { fillNames, INTRO_QUEST } from './quest';
import type { QuestDef } from './quest-log';
import type { SaveData, SavedQuest } from './save';
import type { Spot } from './scenarios';

export interface CreditSection {
  heading: string;
  /** Characters to show with their portraits, by their key in family.json (or twin1, twin2). */
  cast?: string[];
  lines?: string[];
}

export interface BirthdayContent {
  /** The first day the party can be found (YYYY-MM-DD, by the device's clock). */
  opens: string;
  /** Candles on each twin's cake. */
  candles: number;
  banner: string;
  letter: { from: string; title: string; pages: string[] };
  credits: CreditSection[];
  theEnd: string;
  keepPlaying: string;
}

export const birthday: BirthdayContent = content;

// ---------------------------------------------------------------- when
/** Is it the day yet (or later)? By the device's own calendar, not UTC. */
export function isOpen(now: Date, opens: string = birthday.opens): boolean {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}` >= opens;
}

/** 'world': play with the party open. 'now': go straight to it. */
export type Preview = 'world' | 'now';

/** What the page's address asks for (?party or ?party=now), if anything. Once the day is here there is nothing to preview. */
export function previewFrom(search: string, now: Date, opens: string = birthday.opens): Preview | undefined {
  const v = new URLSearchParams(search).get('party');
  if (v === null || isOpen(now, opens)) return undefined;
  return v === 'now' ? 'now' : 'world';
}

/** This page's preview, if it is one. */
export function preview(): Preview | undefined {
  return previewFrom(window.location.search, new Date());
}

/** Should the world have the party in it? */
export function partyOpen(): boolean {
  return isOpen(new Date()) || preview() !== undefined;
}

// ---------------------------------------------------------------- the quest
export const PARTY_QUEST = 'party';
/** Where the party table stands: the fenced backyard, between the back deck and the gate to the court (clear of both). */
export const PARTY_SPOT: Spot = { marker: 'home_door', dx: -1, dy: -10 };
/** How close (px) to the foot of the table a twin must be to press Action there. */
export const PARTY_REACH = 96;
/** How long (ms) after the world starts before Action at the table works: the twins come back from the party right beside it. */
export const PARTY_REST_MS = 2500;

/** It has no giver, so it starts by itself; `main` puts it first in the HUD. */
export const partyQuest: QuestDef = {
  id: PARTY_QUEST, title: 'Something is up', kind: 'main', after: [INTRO_QUEST],
  steps: [{ id: 'to_yard', goal: 'Go look in the backyard', target: PARTY_QUEST, when: { type: 'reached', place: PARTY_QUEST } }],
};

/** The save to go back to after the party, with the party quest done. */
export function afterParty(save: SaveData | null): SaveData | null {
  return save && { ...save, quests: { ...save.quests, [PARTY_QUEST]: { state: 'done' } } };
}

/** What to keep of the quests: a preview leaves no trace of the party in the save. */
export function questsToSave(quests: Record<string, SavedQuest>, previewing: boolean): Record<string, SavedQuest> {
  if (!previewing) return quests;
  return Object.fromEntries(Object.entries(quests).filter(([id]) => id !== PARTY_QUEST));
}

// ---------------------------------------------------------------- the words
const TODO = /^\s*TODO\b/;

/** A line still waiting for its words. */
export function isPlaceholder(line: string): boolean {
  return TODO.test(line);
}

const NAMES: Record<string, string> = {
  twin1: family.twins[0]!.name, twin2: family.twins[1]!.name,
  parent_name: family.parent.name, parent2_name: family.parent2.name,
  friend1: family.friend1.name, friend2: family.friend2.name, friend3: family.friend3.name,
  dog: family.dog, cat: family.cat, cat2: family.cat2,
};

/** Fills the {names} in a line of birthday.json. */
export function named(line: string): string {
  return fillNames(line, NAMES);
}

/** The lines to show, names filled in: placeholders only in a preview. */
function shown(lines: readonly string[], previewing: boolean): string[] {
  return lines.filter((l) => l.trim() && (previewing || !isPlaceholder(l))).map(named);
}

export function letterPages(previewing: boolean, b: BirthdayContent = birthday): string[] {
  return shown(b.letter.pages, previewing);
}

export interface CastCredit {
  name: string;
  portrait: string;
}

export interface Credit {
  heading: string;
  cast: CastCredit[];
  lines: string[];
}

/** Someone in the credits, by their key in birthday.json. */
export function castCredit(key: string): CastCredit | undefined {
  const twin = family.twins.find((t) => t.id === key);
  if (twin) return { name: twin.name, portrait: twin.portrait };
  if (key === 'dog' || key === 'cat' || key === 'cat2') return { name: family[key], portrait: family.pets[key].portrait };
  if (key === 'parent' || key === 'parent2' || key === 'friend1' || key === 'friend2' || key === 'friend3') return { name: family[key].name, portrait: family[key].portrait };
  return undefined;
}

/** The credits, top to bottom. A section with nothing to show yet is left out. */
export function credits(previewing: boolean, b: BirthdayContent = birthday): Credit[] {
  return b.credits
    .map((c) => ({
      heading: named(c.heading),
      cast: (c.cast ?? []).map(castCredit).filter((x): x is CastCredit => !!x),
      lines: shown(c.lines ?? [], previewing),
    }))
    .filter((c) => c.cast.length || c.lines.length);
}

// ---------------------------------------------------------------- the song
/** "Happy Birthday to You", line by line: when each starts, in ms. It matches birthday_song() in tools/audio/make_audio.py. */
export const SONG: readonly { at: number; text: string }[] = [
  { at: 0, text: 'Happy birthday to you!' },
  { at: 3600, text: 'Happy birthday to you!' },
  { at: 7200, text: 'Happy birthday, dear {twin1} and {twin2}!' },
  { at: 10_800, text: 'Happy birthday to you!' },
];
export const SONG_MS = 15_000;

// ---------------------------------------------------------------- the show
export type Phase = 'surprise' | 'song' | 'wish' | 'cheer' | 'letter' | 'credits' | 'end' | 'over';

/** What just happened, for the scene to draw and the audio director to play. */
export type PartyEvent =
  | { kind: 'phase'; phase: Phase }
  | { kind: 'line'; line: number }
  | { kind: 'blow'; twin: number; candle: number }
  | { kind: 'page'; page: number };

/** A press this soon after something new comes up does nothing, so an excited double tap never skips it. */
export const SETTLE: Record<Phase, number> = { surprise: 1500, song: 1500, wish: 500, cheer: 1200, letter: 1000, credits: 1000, end: 2000, over: 0 };
/** The cheering after the last candle goes on by itself after this long. */
export const CHEER_MS = 3800;
/** A twin can blow out a candle this often (ms). */
export const PUFF_MS = 140;

/**
 * The party from start to finish. The scene calls step() every frame and press() for every tap,
 * key or button, and draws the events that come back. Nothing can go wrong and nothing times out:
 * the surprise, the candles and each page of the letter wait for as long as the twins like.
 */
export class PartyShow {
  phase: Phase = 'surprise';
  /** Candles still lit on each twin's cake. */
  readonly lit: [number, number];
  page = 0;
  line = 0;
  /** Ms since this phase (or letter page) came up. */
  private t = 0;
  private readonly puffed = [-Infinity, -Infinity];

  constructor(readonly candles: number, readonly pages: number) {
    this.lit = [candles, candles];
  }

  step(dtMs: number): PartyEvent[] {
    this.t += dtMs;
    if (this.phase === 'song') {
      const out: PartyEvent[] = [];
      while (this.line + 1 < SONG.length && this.t >= SONG[this.line + 1]!.at) out.push({ kind: 'line', line: ++this.line });
      return this.t >= SONG_MS ? [...out, ...this.go('wish')] : out;
    }
    if (this.phase === 'cheer' && this.t >= CHEER_MS) return this.next();
    return [];
  }

  /**
   * A press. `twin` is whose it was; with one player leave it out, and each press blows out a
   * candle on the cake with more left. The credits don't answer presses: the scene scrolls them
   * and calls creditsDone().
   */
  press(twin?: number): PartyEvent[] {
    if (this.phase === 'over' || this.phase === 'credits' || this.t < SETTLE[this.phase]) return [];
    if (this.phase === 'wish') return this.blow(twin ?? (this.lit[0] >= this.lit[1] ? 0 : 1));
    if (this.phase === 'letter' && this.page + 1 < this.pages) {
      this.page++;
      this.t = 0;
      return [{ kind: 'page', page: this.page }];
    }
    return this.next();
  }

  creditsDone(): PartyEvent[] {
    return this.phase === 'credits' ? this.next() : [];
  }

  private blow(twin: number): PartyEvent[] {
    // a twin whose own cake is done helps with the other one
    const cake = this.lit[twin]! > 0 ? twin : 1 - twin;
    if (this.t - this.puffed[twin]! < PUFF_MS) return [];
    this.puffed[twin] = this.t;
    this.lit[cake]!--;
    const out: PartyEvent[] = [{ kind: 'blow', twin: cake, candle: this.candles - this.lit[cake]! - 1 }];
    return this.lit[0] + this.lit[1] === 0 ? [...out, ...this.go('cheer')] : out;
  }

  private next(): PartyEvent[] {
    switch (this.phase) {
      case 'surprise': return this.go('song');
      case 'song': return this.go('wish');
      case 'cheer': return this.go(this.pages ? 'letter' : 'credits');
      case 'letter': return this.go('credits');
      case 'credits': return this.go('end');
      default: return this.go('over');
    }
  }

  private go(phase: Phase): PartyEvent[] {
    this.phase = phase;
    this.t = 0;
    return [{ kind: 'phase', phase }];
  }
}
