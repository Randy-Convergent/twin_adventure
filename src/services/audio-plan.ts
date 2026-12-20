/**
 * Which music and sound effects play when. Plain TypeScript with no Phaser in it, so the rules
 * are easy to test (tests/unit/audio.test.ts). The AudioDirector (src/audio/audio-director.ts)
 * listens to the event bus and asks these functions what to play.
 *
 * Files live in public/assets/audio/<key>.mp3 and are made by tools/audio/make_audio.py.
 */
import type { Stage } from './quest';

export const MUSIC = ['music-waltz', 'music-stroll'] as const;
export const SOUNDS = ['jingle-reunion', 'sfx-clue', 'sfx-talk', 'sfx-goal', 'sfx-swap', 'sfx-tap', 'sfx-jump'] as const;
export type MusicKey = (typeof MUSIC)[number];
export type SoundKey = (typeof SOUNDS)[number];
export const AUDIO_KEYS: readonly (MusicKey | SoundKey)[] = [...MUSIC, ...SOUNDS];

/** Keyboard key that turns sound on and off (M opens the map). */
export const MUTE_KEY = 'n';

/** Give up on an audio file after this long, so a stuck download can't hold up the game. */
export const AUDIO_TIMEOUT_MS = 20_000;

/** Background music for each scene. Scenes that share a track keep it playing without a restart. */
export const SCENE_MUSIC: Record<string, MusicKey> = {
  title: 'music-waltz',
  world: 'music-stroll',
  end: 'music-waltz',
};

/** Mixing levels (0 to 1). Music sits under the dialogue; effects are a little louder. */
export const VOLUME = {
  music: 0.45,
  /** music level while the reunion fanfare plays */
  musicDucked: 0.08,
  sfx: 0.7,
  jingle: 0.9,
} as const;

/** The sound for a conversation starting, if any. Clue knots get the clue sparkle instead. */
export function cueForDialogue(knot: string): SoundKey | null {
  if (knot === 'reunion') return 'jingle-reunion';
  if (knot.startsWith('clue_')) return null;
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

/** Minimal storage interface so tests can pass a fake instead of window.localStorage. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const MUTE_STORAGE_KEY = 'twin-adventure.muted';

/** The mute setting, remembered between visits. Storage errors (private mode) are ignored. */
export class AudioSettings {
  private value: boolean;

  constructor(private readonly store: KeyValueStore | null) {
    let saved: string | null = null;
    try {
      saved = store?.getItem(MUTE_STORAGE_KEY) ?? null;
    } catch {
      saved = null;
    }
    this.value = saved === '1';
  }

  get muted(): boolean {
    return this.value;
  }

  /** Flips the setting, saves it and returns the new value. */
  toggle(): boolean {
    this.value = !this.value;
    try {
      this.store?.setItem(MUTE_STORAGE_KEY, this.value ? '1' : '0');
    } catch {
      // nothing to do: the setting still works until the page reloads
    }
    return this.value;
  }
}
