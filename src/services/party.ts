/**
 * The party endings, in plain TypeScript (no Phaser): tested in tests/unit/birthday.test.ts and
 * tests/unit/christmas.test.ts.
 *
 * A party is a last main quest that starts by itself once the lost pet is home, from its day on,
 * and sends the twins to a spot in the neighborhood. Everyone is there: a surprise, a song,
 * something for each twin to do (blow out candles, light a tree), a letter and the credits. Then
 * the twins go on exploring, and Action at the spot has the party again. Before its day nothing in
 * the game mentions it.
 *
 * This file has the rules every party shares. Each party is a PartyDef with its own file
 * (birthday.ts, christmas.ts), listed in parties.ts; its personal words are in content/. A line
 * there that starts with TODO is a placeholder: a preview shows it, the real party leaves it out.
 *
 * To see a party early, open the game with its `param` in the address, e.g. ?party (the quest is
 * on, play up to it) or ?party=now (straight to it). A preview never touches the saved party.
 */
import { family } from './family';
import type { SoundKey } from './audio-plan';
import { fillNames } from './quest';
import type { QuestDef } from './quest-log';
import type { SaveData, SavedQuest } from './save';
import type { Spot } from './scenarios';

export interface CreditSection {
  heading: string;
  /** Characters to show with their portraits, by their key in family.json (or twin1, twin2). */
  cast?: string[];
  lines?: string[];
}

/** The words of a party, from its file in content/. */
export interface PartyContent {
  /** The first day the party can be found (YYYY-MM-DD, by the device's clock). */
  opens: string;
  /** The last day, if it ends. */
  closes?: string;
  banner: string;
  letter: { from: string; title: string; pages: string[] };
  credits: CreditSection[];
  theEnd: string;
  keepPlaying: string;
}

export interface Song {
  key: SoundKey;
  /** The words, line by line: when each starts, in ms. */
  lines: readonly { at: number; text: string }[];
  ms: number;
}

export interface PartyDef {
  /** Its quest's id, the name of its place on the map, and the start of its knots in quests.ink (q_<id>_parent, ...). */
  id: string;
  /** The word in the page's address that previews it. */
  param: string;
  content: PartyContent;
  /** One step, finished by reaching the place named `id`. It has no giver, so it starts by itself; `main` puts it first in the HUD. */
  quest: QuestDef;
  spot: Spot;
  song: Song;
  /** How many candles (or lights) each twin has, and the sound of one. */
  each: number;
  eachSound: SoundKey;
  /** The twins come back from it to a neighborhood in snow and Christmas lights, at night. */
  snowyNight?: boolean;
  /** What the scene says: on arriving, what to tap to begin, then while the twins do their part (one player, two players), and the cheer. */
  says: { hello: string; begin: string; wish: string; tap: string; tapTwo: string; cheer: string };
}

// ---------------------------------------------------------------- when
/** Is `now` one of its days? By the device's own calendar, not UTC. */
export function isOpen(now: Date, { opens, closes }: Pick<PartyContent, 'opens' | 'closes'>): boolean {
  const pad = (n: number) => String(n).padStart(2, '0');
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return today >= opens && (!closes || today <= closes);
}

/** 'world': play with the party open. 'now': go straight to it. */
export type Preview = 'world' | 'now';

/** What the page's address asks for (?party or ?party=now), if anything. While the party is open there is nothing to preview. */
export function previewFrom(search: string, now: Date, party: Pick<PartyDef, 'param' | 'content'>): Preview | undefined {
  const v = new URLSearchParams(search).get(party.param);
  if (v === null || isOpen(now, party.content)) return undefined;
  return v === 'now' ? 'now' : 'world';
}

/** This page's preview of a party, if it is one. */
export function preview(party: PartyDef): Preview | undefined {
  return previewFrom(window.location.search, new Date(), party);
}

/** Should the world have this party in it? */
export function partyOpen(party: PartyDef): boolean {
  return isOpen(new Date(), party.content) || preview(party) !== undefined;
}

// ---------------------------------------------------------------- the quest
/** How close (px) to the foot of the table (or tree) a twin must be to press Action there. */
export const PARTY_REACH = 96;
/** How long (ms) after the world starts before Action at the table works: the twins come back from the party right beside it. */
export const PARTY_REST_MS = 2500;

/** The save to go back to after a party, with its quest done. */
export function afterParty(save: SaveData | null, id: string): SaveData | null {
  return save && { ...save, quests: { ...save.quests, [id]: { state: 'done' } } };
}

/** What to keep of the quests: a party being previewed (`previewed` has their ids) leaves no trace in the save. */
export function questsToSave(quests: Record<string, SavedQuest>, previewed: readonly string[]): Record<string, SavedQuest> {
  return Object.fromEntries(Object.entries(quests).filter(([id]) => !previewed.includes(id)));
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

/** Fills the {names} in a party's words. */
export function named(line: string): string {
  return fillNames(line, NAMES);
}

/** The lines to show, names filled in: placeholders only in a preview. */
function shown(lines: readonly string[], previewing: boolean): string[] {
  return lines.filter((l) => l.trim() && (previewing || !isPlaceholder(l))).map(named);
}

export function letterPages(previewing: boolean, b: PartyContent): string[] {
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

/** Someone in the credits, by their key in family.json. */
export function castCredit(key: string): CastCredit | undefined {
  const twin = family.twins.find((t) => t.id === key);
  if (twin) return { name: twin.name, portrait: twin.portrait };
  if (key === 'dog' || key === 'cat' || key === 'cat2') return { name: family[key], portrait: family.pets[key].portrait };
  if (key === 'parent' || key === 'parent2' || key === 'friend1' || key === 'friend2' || key === 'friend3') return { name: family[key].name, portrait: family[key].portrait };
  return undefined;
}

/** The credits, top to bottom. A section with nothing to show yet is left out. */
export function credits(previewing: boolean, b: PartyContent): Credit[] {
  return b.credits
    .map((c) => ({
      heading: named(c.heading),
      cast: (c.cast ?? []).map(castCredit).filter((x): x is CastCredit => !!x),
      lines: shown(c.lines ?? [], previewing),
    }))
    .filter((c) => c.cast.length || c.lines.length);
}

// ---------------------------------------------------------------- the show
export type Phase = 'surprise' | 'song' | 'wish' | 'cheer' | 'letter' | 'credits' | 'end' | 'over';

/** What just happened, for the scene to draw and the audio director to play. `did`: number `n` on that twin's side is out (or lit). */
export type PartyEvent =
  | { kind: 'phase'; phase: Phase }
  | { kind: 'line'; line: number }
  | { kind: 'did'; twin: number; n: number }
  | { kind: 'page'; page: number };

/** A press this soon after something new comes up does nothing, so an excited double tap never skips it. */
export const SETTLE: Record<Phase, number> = { surprise: 1500, song: 1500, wish: 500, cheer: 1200, letter: 1000, credits: 1000, end: 2000, over: 0 };
/** The cheering after the last candle (or light) goes on by itself after this long. */
export const CHEER_MS = 3800;
/** The credits can be skipped once they have been up this long (ms), so presses left over from the letter never do it. */
export const SKIP_AFTER = 2500;
/** A twin can do one more this often (ms). */
export const PUFF_MS = 140;

/**
 * The party from start to finish. The scene calls step() every frame and press() for every tap,
 * key or button, and draws the events that come back. Nothing can go wrong and nothing times out:
 * the surprise, the twins' part (`wish`) and each page of the letter wait for as long as the twins like.
 */
export class PartyShow {
  phase: Phase = 'surprise';
  /** How many candles (or lights) each twin still has to do. */
  readonly left: [number, number];
  page = 0;
  line = 0;
  /** Ms since this phase (or letter page) came up. */
  private t = 0;
  private readonly did = [-Infinity, -Infinity];

  constructor(readonly each: number, readonly pages: number, private readonly song: Song) {
    this.left = [each, each];
  }

  step(dtMs: number): PartyEvent[] {
    this.t += dtMs;
    if (this.phase === 'song') {
      const out: PartyEvent[] = [];
      while (this.line + 1 < this.song.lines.length && this.t >= this.song.lines[this.line + 1]!.at) out.push({ kind: 'line', line: ++this.line });
      return this.t >= this.song.ms ? [...out, ...this.go('wish')] : out;
    }
    if (this.phase === 'cheer' && this.t >= CHEER_MS) return this.next();
    return [];
  }

  /**
   * A press. `twin` is whose it was; with one player leave it out, and each press is for
   * the side with more left. The credits don't answer presses: the scene scrolls them
   * and calls creditsDone(), or skipCredits() when someone asks to.
   */
  press(twin?: number): PartyEvent[] {
    if (this.phase === 'over' || this.phase === 'credits' || this.t < SETTLE[this.phase]) return [];
    if (this.phase === 'wish') return this.part(twin ?? (this.left[0] >= this.left[1] ? 0 : 1));
    if (this.phase === 'letter' && this.page + 1 < this.pages) {
      this.page++;
      this.t = 0;
      return [{ kind: 'page', page: this.page }];
    }
    return this.next();
  }

  /** Whether the credits have been up long enough to skip. */
  get canSkip(): boolean {
    return this.phase === 'credits' && this.t >= SKIP_AFTER;
  }

  /** The Skip button (or Escape, or B or Start on a controller): on to where the credits end. */
  skipCredits(): PartyEvent[] {
    return this.canSkip ? this.next() : [];
  }

  creditsDone(): PartyEvent[] {
    return this.phase === 'credits' ? this.next() : [];
  }

  private part(twin: number): PartyEvent[] {
    // a twin whose own side is done helps with the other one
    const side = this.left[twin]! > 0 ? twin : 1 - twin;
    if (this.t - this.did[twin]! < PUFF_MS) return [];
    this.did[twin] = this.t;
    this.left[side]!--;
    const out: PartyEvent[] = [{ kind: 'did', twin: side, n: this.each - this.left[side]! - 1 }];
    return this.left[0] + this.left[1] === 0 ? [...out, ...this.go('cheer')] : out;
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
