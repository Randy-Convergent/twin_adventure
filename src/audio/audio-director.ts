import * as Phaser from 'phaser';
import { bus } from '../services/event-bus';
import type { Stage } from '../services/quest';
import {
  AudioSettings, MUTE_KEY, SCENE_MUSIC, VOLUME, boingRate, FLAP_VOLUME, cueForArrow, cueForChase, cueForGolf, cueForDialogue, cueForRide, cueForShot, cueForStage, jingleFor, musicFor, type MusicKey, type SoundKey,
} from '../services/audio-plan';
import { scenario } from '../services/scenarios';
import type { ShotResult } from '../services/hoops';
import type { RideEvent } from '../services/horse-ride';
import type { ChaseEvent } from '../services/bird-chase';

type Track = Phaser.Sound.WebAudioSound | Phaser.Sound.HTML5AudioSound | Phaser.Sound.NoAudioSound;

/**
 * Plays the music and sound effects. It is created once, in the Boot scene, and lives as long as
 * the game.
 *
 * Phaser ideas used here:
 *  - `game.sound` is one Sound Manager shared by every scene, so music keeps playing while
 *    scenes come and go. A scene only has to say which track it wants (SCENE_MUSIC).
 *  - Browsers keep audio silent until the first tap or key press ("autoplay unlock"). Phaser
 *    resumes the audio on that first touch by itself; music asked for before then starts as
 *    soon as it unlocks. Sound effects asked for while still locked are skipped, so they don't
 *    all burst out at once.
 *  - Every scene emits a CREATE event after its create() runs. The director listens for it to
 *    switch tracks, so the scenes need no audio code at all.
 *  - `sound.mute` silences everything at once; the choice is saved in localStorage.
 *    The N key toggles it too (M opens the map).
 */
export class AudioDirector {
  private music?: Track;
  private musicKey?: MusicKey;
  private stage?: Stage;

  constructor(
    private readonly game: Phaser.Game,
    private readonly settings: AudioSettings,
  ) {}

  start(): void {
    this.game.sound.setMute(this.settings.muted);
    this.game.sound.setVolume(this.settings.volume); // the menu's volume: scales every sound at once

    for (const key of Object.keys(SCENE_MUSIC)) {
      const scene = this.game.scene.getScene(key);
      // asked when the scene starts, so the world plays the theme of the pet that is lost this time
      scene?.events.on(Phaser.Scenes.Events.CREATE, () => {
        const track = musicFor(key, scenario().id);
        if (track) this.playMusic(track, scene);
      });
    }

    bus.on('quest-updated', (stage: Stage) => {
      const cue = cueForStage(this.stage, stage);
      this.stage = stage;
      if (cue) this.sfx(cue);
    });
    bus.on('clue-collected', () => this.sfx('sfx-clue'));
    bus.on('leader-changed', () => this.sfx('sfx-swap'));
    bus.on('dialogue-start', (knot: string) => {
      const cue = cueForDialogue(knot);
      if (cue === 'jingle-reunion') this.fanfare();
      else if (cue) this.sfx(cue);
    });
    bus.on('mute-toggle', () => this.toggleMute());
    // a loaded save file brings its own sound settings
    bus.on('settings-loaded', () => {
      this.settings.reload();
      this.game.sound.setMute(this.settings.muted);
      this.game.sound.setVolume(this.settings.volume);
    });
    bus.on('volume-set', (v: number) => {
      this.game.sound.setVolume(this.settings.setVolume(v));
      this.sfx('sfx-tap');
    });
    bus.on('quest-done', () => this.sfx('sfx-goal')); // a side quest finished: its minigame is open
    bus.on('jumped', () => this.sfx('sfx-jump'));
    bus.on('bike', () => this.sfx('sfx-tap'));
    bus.on('gate-moved', () => this.sfx('sfx-gate'));
    bus.on('bounced', (level: number) => this.sfx('sfx-boing', VOLUME.sfx, boingRate(level)));
    bus.on('map-changed', () => this.sfx('sfx-tap'));
    bus.on('teleported', () => this.sfx('sfx-swap'));
    bus.on('hoops-shot', (r: ShotResult) => {
      const cue = cueForShot(r);
      if (cue) this.sfx(cue);
    });
    bus.on('hoops-over', () => this.sfx('sfx-goal'));
    bus.on('archery-shot', (points: number) => {
      const cue = cueForArrow(points);
      if (cue) this.sfx(cue);
    });
    bus.on('archery-over', () => this.sfx('sfx-goal'));
    bus.on('horse-ride', (e: RideEvent) => {
      const cue = cueForRide(e);
      if (cue) this.sfx(cue);
    });
    bus.on('horse-ride-over', () => this.sfx('sfx-goal'));
    bus.on('bird-chase', (e: ChaseEvent) => {
      const cue = cueForChase(e);
      if (cue) this.sfx(cue, e.kind === 'flap' ? FLAP_VOLUME : VOLUME.sfx);
    });
    bus.on('bird-chase-over', () => this.sfx('sfx-goal'));
    bus.on('golf-shot', (e: string) => {
      const cue = cueForGolf(e);
      if (cue) this.sfx(cue);
    });
    bus.on('golf-over', () => this.sfx('sfx-goal'));
    bus.on('book-read', () => this.sfx('sfx-goal'));
    window.addEventListener('keydown', (e) => {
      if (e.key === MUTE_KEY || e.key === MUTE_KEY.toUpperCase()) this.toggleMute();
    });
  }

  private toggleMute(): void {
    this.game.sound.setMute(this.settings.toggle());
    this.sfx('sfx-tap');
  }

  /** False when a file failed to load: the game carries on without that sound. */
  private has(key: MusicKey | SoundKey): boolean {
    return this.game.cache.audio.exists(key);
  }

  private playMusic(key: MusicKey, scene: Phaser.Scene): void {
    if (this.musicKey === key && this.music?.isPlaying) return;
    if (!this.has(key)) return;
    const old = this.music;
    if (old) {
      scene.tweens.add({ targets: old, volume: 0, duration: 400, onComplete: () => old.destroy() });
    }
    const music = this.game.sound.add(key, { loop: true, volume: 0 }) as Track;
    music.play();
    scene.tweens.add({ targets: music, volume: VOLUME.music, duration: 800 });
    this.music = music;
    this.musicKey = key;
  }

  /** rate above 1 plays faster and higher (the trampoline's boing rises with the bounce). */
  private sfx(key: SoundKey, volume: number = VOLUME.sfx, rate = 1): void {
    if (this.game.sound.locked || !this.has(key)) return;
    this.game.sound.play(key, { volume, rate });
  }

  /** The reunion fanfare (each pet has its own): the music dips while it plays, then comes back up. */
  private fanfare(): void {
    const key = jingleFor(scenario().id);
    if (this.game.sound.locked || !this.has(key)) return;
    const music = this.music;
    const scene = this.game.scene.getScene('world');
    if (music) music.volume = VOLUME.musicDucked;
    const jingle = this.game.sound.add(key, { volume: VOLUME.jingle }) as Track;
    jingle.once(Phaser.Sound.Events.COMPLETE, () => {
      jingle.destroy();
      if (music && music === this.music && scene?.sys.isActive()) {
        scene.tweens.add({ targets: music, volume: VOLUME.music, duration: 1500 });
      } else if (music === this.music && music) music.volume = VOLUME.music;
    });
    jingle.play();
  }
}
