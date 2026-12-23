/**
 * Which music and sound effects play when. Plain TypeScript with no Phaser in it, so the rules
 * are easy to test (tests/unit/audio.test.ts). The AudioDirector (src/audio/audio-director.ts)
 * listens to the event bus and asks these functions what to play.
 *
 * Files live in public/assets/audio/<key>.mp3 and are made by tools/audio/make_audio.py (the
 * minigames' tunes by tools/audio/make_minigame_music.py).
 */
import type { Stage } from './quest';
import { isBasket, type ShotResult } from './hoops';
import type { RideEvent } from './horse-ride';
import type { ChaseEvent } from './bird-chase';
import type { FishingEvent } from './fishing';
import type { PancakeEvent } from './pancakes';
import type { LavaEvent } from './lava';
import type { DroneEvent } from './drone';
import type { SnowballEvent } from './snowball';
import type { GardenEvent } from './garden';
import type { TreeEvent } from './cat-tree';
import type { Surface } from './footsteps';
import type { PartyEvent } from './party';

export const MUSIC = ['music-waltz', 'music-stroll', 'music-tiptoe', 'music-nap'] as const;
export const SOUNDS = ['jingle-reunion', 'jingle-stormy', 'jingle-cubby', 'sfx-clue', 'sfx-talk', 'sfx-goal', 'sfx-swap', 'sfx-tap', 'sfx-jump', 'sfx-gate', 'sfx-boing',
  'sfx-step-grass', 'sfx-step-hard', 'sfx-step-dirt', 'sfx-gate-shut', 'sfx-door', 'sfx-bark', 'sfx-splash', 'sfx-beep', 'sfx-shutter', 'jingle-birthday', 'sfx-puff', 'jingle-christmas', 'sfx-bell'] as const;
/** Outdoor sounds that loop quietly under the music while the twins explore. */
export const AMBIENCE = ['amb-birds', 'amb-creek'] as const;
export type MusicKey = (typeof MUSIC)[number];
export type SoundKey = (typeof SOUNDS)[number];
export type AmbienceKey = (typeof AMBIENCE)[number];
export const AUDIO_KEYS: readonly (MusicKey | SoundKey | AmbienceKey)[] = [...MUSIC, ...SOUNDS, ...AMBIENCE];

/** Keyboard key that turns sound on and off (M opens the map). */
export const MUTE_KEY = 'n';

/** Give up on an audio file after this long, so a stuck download can't hold up the game. */
export const AUDIO_TIMEOUT_MS = 20_000;

/**
 * Background music for each scene. Scenes that share a track keep it playing without a restart.
 * The world's track is the default; each lost-pet scenario has its own (see musicFor).
 */
export const SCENE_MUSIC: Record<string, MusicKey> = {
  title: 'music-waltz',
  world: 'music-stroll',
  end: 'music-waltz',
  party: 'music-waltz',
};

/** Each lost pet's exploring theme and reunion cue (Lilly: "Neighborhood Stroll"). */
export const PET_MUSIC: Record<string, { music: MusicKey; jingle: SoundKey }> = {
  lilly: { music: 'music-stroll', jingle: 'jingle-reunion' },
  stormy: { music: 'music-tiptoe', jingle: 'jingle-stormy' },
  cubby: { music: 'music-nap', jingle: 'jingle-cubby' },
};

/** The track for a scene while a scenario is being played: the world plays that pet's theme. */
export function musicFor(scene: string, scenarioId: string): MusicKey | undefined {
  if (scene === 'world') return PET_MUSIC[scenarioId]?.music ?? SCENE_MUSIC.world;
  return SCENE_MUSIC[scene];
}

/** The reunion cue for a scenario. */
export function jingleFor(scenarioId: string): SoundKey {
  return PET_MUSIC[scenarioId]?.jingle ?? 'jingle-reunion';
}

/**
 * Each minigame's own tune, and how many seconds of its file repeat (LOOPS in
 * tools/audio/make_minigame_music.py; LOOP_START below says why it isn't the whole file).
 *
 * These are not in AUDIO_KEYS: the Boot scene doesn't load them, so they don't slow down the start.
 * The audio director fetches a tune when its game opens and forgets it when the game closes, because
 * unpacked music is big (a 50-second tune is about 10 MB of the iPad's memory).
 */
export const GAME_MUSIC = {
  hoops: { key: 'music-hoops', seconds: 53 },
  archery: { key: 'music-archery', seconds: 36 },
  'horse-ride': { key: 'music-horse-ride', seconds: 48 },
  golf: { key: 'music-golf', seconds: 51 },
  'bird-chase': { key: 'music-bird-chase', seconds: 49 },
  fishing: { key: 'music-fishing', seconds: 46 },
  lava: { key: 'music-lava', seconds: 38 },
  drone: { key: 'music-drone', seconds: 51 },
  pancakes: { key: 'music-pancakes', seconds: 44 },
  snowball: { key: 'music-snowball', seconds: 40 },
  garden: { key: 'music-garden', seconds: 43 },
  'cat-tree': { key: 'music-cat-tree', seconds: 42 },
  topgolf: { key: 'music-topgolf', seconds: 49 },
  trampoline: { key: 'music-trampoline', seconds: 30 },
  'family-ride': { key: 'music-family-ride', seconds: 50 },
} as const;
export type GameId = keyof typeof GAME_MUSIC;
export const GAMES = Object.keys(GAME_MUSIC) as GameId[];
/** These two are played out in the world and say so with one event each; the others open and close a screen (`<game>-open`, `<game>-close`). */
export const WORLD_GAMES: readonly GameId[] = ['trampoline', 'family-ride'];

/**
 * The games going on now, newest last. Usually there is one or none, but a twin can jump on the
 * trampoline in the middle of the family bike ride: the newest game's tune plays, and when that game
 * ends the ride's tune comes back.
 */
export class GamesOn {
  private readonly on: GameId[] = [];

  get current(): GameId | undefined {
    return this.on[this.on.length - 1];
  }

  set(game: GameId, playing: boolean): void {
    const i = this.on.indexOf(game);
    if (playing && i < 0) this.on.push(game);
    if (!playing && i >= 0) this.on.splice(i, 1);
  }

  clear(): void {
    this.on.length = 0;
  }
}

/** Mixing levels (0 to 1). Music sits under the dialogue; effects are a little louder. */
export const VOLUME = {
  music: 0.45,
  /** music level while the reunion fanfare plays */
  musicDucked: 0.08,
  sfx: 0.7,
  jingle: 0.9,
  /** a car's beep is polite, not loud */
  beep: 0.4,
  /** footsteps come four a second, so they stay well under everything else */
  step: 0.22,
  birds: 0.14,
  /** the creek with the twins right beside it (it fades with distance) */
  creek: 0.3,
} as const;

/** Where the repeating stretch of a looping file starts, in seconds (see AMBIENCE_LOOP). */
export const LOOP_START = 0.1;

/**
 * The stretch of each ambience file that repeats, in seconds (LOOPS in tools/audio/make_audio.py).
 * An mp3 starts and ends with a sliver of silence, so repeating the whole file would leave a gap.
 * The files run a little past the loop instead, and only this middle part is repeated.
 */
export const AMBIENCE_LOOP: Record<AmbienceKey, { start: number; duration: number }> = {
  'amb-birds': { start: LOOP_START, duration: 24 },
  'amb-creek': { start: LOOP_START, duration: 8 },
};

/** The dogs: talking to one gets a bark instead of the talk blip. The rate makes little Biscuit's bark higher. */
const BARKS: Record<string, number> = { lilly: 1, dog_walker: 1.3 };

/** How fast to play the bark for a conversation with a dog in it, or null when there is none. */
export function barkRate(knot: string): number | null {
  return BARKS[knot] ?? null;
}

/** A footstep's sound, and how fast to play it: `n` counts the steps, so left and right differ a little. */
export function cueForStep(surface: Surface, n: number): { key: SoundKey; rate: number } {
  return { key: `sfx-step-${surface}`, rate: [1, 0.9, 1.06, 0.94][n % 4]! };
}

/** The sound for a conversation starting, if any. Clue knots get the clue sparkle instead. */
export function cueForDialogue(knot: string): SoundKey | null {
  if (knot === 'reunion') return 'jingle-reunion';
  if (/^clue\d/.test(knot)) return null;
  if (barkRate(knot) !== null) return 'sfx-bark';
  return 'sfx-talk';
}

/**
 * The sound for a quest update. A chime marks a new "find" goal. Other changes already have
 * their own sound (a clue pickup, the reunion fanfare), and a repeat of the same stage (sent when
 * the twins swap) is silent.
 */
export function cueForStage(previous: Stage | undefined, next: Stage): SoundKey | null {
  if (previous === undefined || previous === next) return null;
  return next.startsWith('find_') ? 'sfx-goal' : null;
}

/** How fast to play the trampoline's boing for a bounce of this level (1 to 4): higher bounces sound higher. */
export function boingRate(level: number): number {
  return 0.85 + 0.1 * Math.max(1, Math.min(level, 4));
}

/** The sound for a basketball shot landing: a sparkle for a basket, a tap off the rim, nothing for a miss. */
export function cueForShot(r: ShotResult): SoundKey | null {
  if (isBasket(r)) return 'sfx-clue';
  return r === 'rim-out' ? 'sfx-tap' : null;
}

/** The sound for an arrow landing: a sparkle for a bullseye, a tap (the suction cup's thwop) on the target, nothing for a miss. */
export function cueForArrow(points: number): SoundKey | null {
  if (points >= 10) return 'sfx-clue';
  return points > 0 ? 'sfx-tap' : null;
}

/** The sound for a golf moment: a tap for the swing, a sparkle for a ball in the cup, nothing for a splash. */
export function cueForGolf(e: string): SoundKey | null {
  if (e === 'holed') return 'sfx-clue';
  return e === 'hit' ? 'sfx-tap' : null;
}

/** The sound for a ball at Lobb Golf: a tap for the swing, a bell for a target, a sparkle for a bullseye, nothing for a miss. */
export function cueForTopgolf(e: string): SoundKey | null {
  if (e === 'bullseye') return 'sfx-clue';
  if (e === 'target') return 'sfx-bell';
  return e === 'hit' ? 'sfx-tap' : null;
}

/** Minimal storage interface so tests can pass a fake instead of window.localStorage. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const MUTE_STORAGE_KEY = 'twin-adventure.muted';
const VOLUME_STORAGE_KEY = 'twin-adventure.volume';

/** The mute setting and the overall volume, remembered between visits. Storage errors (private mode) are ignored. */
export class AudioSettings {
  private value: boolean;
  private level: number;

  constructor(private readonly store: KeyValueStore | null) {
    this.value = false;
    this.level = 1;
    this.reload();
  }

  /** Read the saved choices again (after a save file replaced them). */
  reload(): void {
    this.value = this.read(MUTE_STORAGE_KEY) === '1';
    const v = Number(this.read(VOLUME_STORAGE_KEY) ?? 'NaN');
    this.level = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1;
  }

  /** Overall volume, 0 to 1 (the mix levels in VOLUME are scaled by it). Starts at 1. */
  get volume(): number {
    return this.level;
  }

  /** Sets and saves the overall volume (kept within 0..1) and returns it. */
  setVolume(v: number): number {
    this.level = Math.min(1, Math.max(0, v));
    this.write(VOLUME_STORAGE_KEY, String(this.level));
    return this.level;
  }

  private read(key: string): string | null {
    try {
      return this.store?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }

  private write(key: string, value: string): void {
    try {
      this.store?.setItem(key, value);
    } catch {
      // nothing to do: the setting still works until the page reloads
    }
  }

  get muted(): boolean {
    return this.value;
  }

  /** Flips the setting, saves it and returns the new value. */
  toggle(): boolean {
    this.value = !this.value;
    this.write(MUTE_STORAGE_KEY, this.value ? '1' : '0');
    return this.value;
  }
}

/** The sound for something on the horse ride: a boing for a hop, a sparkle for an apple, a tap for a bump. */
export function cueForRide(e: RideEvent): SoundKey | null {
  if (e.kind === 'hop') return 'sfx-jump';
  if (e.kind === 'apple') return 'sfx-clue';
  if (e.kind === 'bump') return 'sfx-tap';
  return null;
}

/** The sound for something in the bird chase: a sparkle for a star, a boing off a pillow. A flap is quiet (see FLAP_VOLUME). */
export function cueForChase(e: ChaseEvent): SoundKey | null {
  if (e.kind === 'flap') return 'sfx-jump';
  if (e.kind === 'star') return 'sfx-clue';
  if (e.kind === 'bump') return 'sfx-boing';
  return null;
}

/** The sound for something at the creek: a splash going in, a sparkle for a fish, a tock for a soggy cracker. */
export function cueForFishing(e: FishingEvent): SoundKey | null {
  if (e.kind === 'drop' || e.kind === 'splash') return 'sfx-splash';
  if (e.kind === 'grab') return 'sfx-jump';
  if (e.kind === 'hello') return 'sfx-clue';
  if (e.kind === 'empty') return 'sfx-tap';
  return null;
}

/** The sound in the snowball fight: a sparkle for a snowy hat, a soft puff wherever else a snowball lands, a swish for a duck. */
export function cueForSnowball(e: SnowballEvent): SoundKey | null {
  switch (e.kind) {
    case 'count': return 'sfx-tap';
    case 'go': return 'sfx-swap';
    case 'throw': return 'sfx-jump';
    case 'hat': return 'sfx-clue';
    case 'miss': case 'splat': return 'sfx-puff';
    case 'dodge': return 'sfx-swap';
    default: return null; // a snowball on its way back shows itself, and the round's end has its own sound
  }
}
/** A throw is quiet: there are a lot of them. */
export const THROW_VOLUME = 0.25;

/** The sound in strawberry tag: a tick for a berry, a splash for soap, a puff of bubbles, and a sparkle for a hug. */
export function cueForGarden(e: GardenEvent): SoundKey | null {
  switch (e.kind) {
    case 'count': case 'berry': return 'sfx-tap';
    case 'go': return 'sfx-swap';
    case 'bath': return 'sfx-splash';
    case 'bubbles': return 'sfx-puff';
    case 'hug': return 'sfx-clue';
    default: return null; // the round's end has its own sound
  }
}
/** Berries come three or four a second, so they tick softly. */
export const BERRY_VOLUME = 0.22;

/** The sound on Stormy's cat tree: a puff for a throw, a hop, a boing for a bump, a bell, a sparkle for the last bell and for the top. */
export function cueForCatTree(e: TreeEvent): SoundKey | null {
  switch (e.kind) {
    case 'count': return 'sfx-tap';
    case 'go': return 'sfx-swap';
    case 'throw': return 'sfx-puff';
    case 'jump': return 'sfx-jump';
    case 'bump': return 'sfx-boing';
    case 'bell': return e.left ? 'sfx-bell' : 'sfx-clue';
    case 'treat': return 'sfx-talk';
    case 'top': return 'sfx-clue';
    case 'over': return null; // the end panel has its own sound
  }
}

/** The sound for something at the pancake table: a tap for a landing, a sparkle for a perfect one, a boing for a flop or a tumbling tower. */
export function cueForPancakes(e: PancakeEvent): SoundKey | null {
  if (e.kind === 'land') return e.perfect ? 'sfx-clue' : 'sfx-tap';
  if (e.kind === 'flop' || e.kind === 'topple') return 'sfx-boing';
  return null;
}

/** Flaps come two or three times a second, so they play softly under the other sounds. */
export const FLAP_VOLUME = 0.25;

/** The sound for something in floor-is-lava: a tick for 3, 2, 1, a boing off the lava, a sparkle at the slide. A hop is quiet (see HOP_VOLUME). */
export function cueForLava(e: LavaEvent): SoundKey | null {
  if (e.kind === 'count') return 'sfx-tap';
  if (e.kind === 'go' || e.kind === 'finish') return 'sfx-clue';
  if (e.kind === 'hop') return 'sfx-jump';
  if (e.kind === 'hot') return 'sfx-boing';
  return null;
}

/** Hops come fast, from two twins at once in a race, so they play softly. */
export const HOP_VOLUME = 0.3;

/** The sounds for something on a drone flight, played together: the shutter for every photo, with a sparkle when it is one to keep. */
export function cuesForDrone(e: DroneEvent): SoundKey[] {
  if (e.kind === 'takeoff') return ['sfx-jump'];
  if (e.kind === 'photo') return e.result === 'same' ? ['sfx-shutter'] : ['sfx-shutter', 'sfx-clue'];
  if (e.kind === 'miss') return ['sfx-shutter'];
  if (e.kind === 'low') return ['sfx-tap'];
  return [];
}

/** The sound for a moment at a party; `each` is that party's sound for one candle (or light). The song has its own cue (the audio director plays it over quiet music). */
export function cueForParty(e: PartyEvent, each: SoundKey): SoundKey | null {
  if (e.kind === 'did') return each;
  if (e.kind === 'page') return 'sfx-tap';
  if (e.kind === 'line') return null;
  if (e.phase === 'surprise' || e.phase === 'cheer' || e.phase === 'end') return 'sfx-goal';
  return e.phase === 'letter' ? 'sfx-tap' : null;
}
