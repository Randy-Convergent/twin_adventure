import * as Phaser from 'phaser';
import { bus } from '../services/event-bus';
import type { Stage } from '../services/quest';
import {
  AMBIENCE_LOOP, AudioSettings, BERRY_VOLUME, FLAP_VOLUME, GAMES, GAME_MUSIC, GamesOn, HOP_VOLUME, THROW_VOLUME, LOOP_START, MUTE_KEY, SCENE_MUSIC, VOLUME, WORLD_GAMES, barkRate, boingRate, cueForArrow, cueForCatTree, cueForChase, cueForFishing, cueForGarden, cueForGolf, cueForDialogue, cueForLava, cueForPancakes, cueForSnowball, cueForParty, cuesForDrone, cueForRide, cueForShot, cueForStage, cueForStep, cueForTopgolf, jingleFor, musicFor, type AmbienceKey, type GameId, type MusicKey, type SoundKey,
} from '../services/audio-plan';
import { Fader } from '../services/fader';
import { scenario } from '../services/scenarios';
import type { Surface } from '../services/footsteps';
import type { ShotResult } from '../services/hoops';
import type { RideEvent } from '../services/horse-ride';
import type { ChaseEvent } from '../services/bird-chase';
import type { FishingEvent } from '../services/fishing';
import type { PancakeEvent } from '../services/pancakes';
import type { SnowballEvent } from '../services/snowball';
import type { GardenEvent } from '../services/garden';
import type { TreeEvent } from '../services/cat-tree';
import type { LavaEvent } from '../services/lava';
import type { PartyEvent } from '../services/party';
import { currentParty } from '../services/parties';
import type { DroneEvent } from '../services/drone';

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
 *  - A minigame's tune is fetched when the game opens. The world's music pauses under it and picks
 *    up where it left off when the game closes. If the tune can't be fetched, the world's music
 *    simply plays on.
 *  - Fades are stepped by the game's own STEP event (once a frame), not by a scene's tweens, so they
 *    finish even when a scene pauses or closes (services/fader.ts).
 *  - `sound.mute` silences everything at once; the choice is saved in localStorage.
 *    The N key toggles it too (M opens the map).
 */
export class AudioDirector {
  private music?: Track;
  private musicKey?: MusicKey;
  private stage?: Stage;
  /** A party's song, while it plays. */
  private song?: Track;
  /** The tune playing once over quiet music now, if any (a party's song or the reunion fanfare). */
  private over?: Track;
  /** The minigames going on, and the tune of the newest one. */
  private readonly games = new GamesOn();
  private tune?: { key: string; track: Track };
  private readonly fetching = new Map<string, Promise<boolean>>();
  private readonly fader = new Fader();
  /** The outdoor loops playing now (birds, the creek), and the steps taken so far. */
  private ambience = new Map<AmbienceKey, Track>();
  private steps = 0;

  constructor(
    private readonly game: Phaser.Game,
    private readonly settings: AudioSettings,
  ) {}

  start(): void {
    this.game.sound.setMute(this.settings.muted);
    this.game.sound.setVolume(this.settings.volume); // the menu's volume: scales every sound at once

    this.game.events.on(Phaser.Core.Events.STEP, (_time: number, delta: number) => this.fader.step(delta));

    for (const key of Object.keys(SCENE_MUSIC)) {
      const scene = this.game.scene.getScene(key);
      // asked when the scene starts, so the world plays the theme of the pet that is lost this time
      scene?.events.on(Phaser.Scenes.Events.CREATE, () => {
        const track = musicFor(key, scenario().id);
        if (track) this.playMusic(track);
      });
    }

    // birds sing for as long as the world is on; the creek joins in when the twins come near it
    const world = this.game.scene.getScene('world');
    world?.events.on(Phaser.Scenes.Events.CREATE, () => this.setAmbience('amb-birds', VOLUME.birds));
    world?.events.on(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.stopAmbience();
      this.games.clear(); // leaving in the middle of a bike ride, say
      void this.updateTune();
    });
    // indoors it is quiet: no birds and no creek
    bus.on('house-enter', () => {
      this.stopAmbience();
      this.sfx('sfx-door');
    });
    bus.on('house-leave', () => {
      this.setAmbience('amb-birds', VOLUME.birds);
      this.sfx('sfx-door');
    });
    bus.on('creek-near', (level: number) => {
      this.setAmbience('amb-creek', VOLUME.creek * level);
    });

    // each minigame has its own tune
    const play = (id: GameId, on: boolean) => {
      this.games.set(id, on);
      void this.updateTune();
    };
    for (const id of GAMES) {
      if (WORLD_GAMES.includes(id)) bus.on(id, (on: boolean) => play(id, on));
      else {
        bus.on(`${id}-open`, () => play(id, true));
        bus.on(`${id}-close`, () => play(id, false));
      }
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
      else if (cue) this.sfx(cue, VOLUME.sfx, barkRate(knot) ?? 1);
    });
    bus.on('hint', () => this.sfx('sfx-talk')); // someone calls on the walkie-talkie
    // the front door opens once the pet is home and everyone goes in
    bus.on('dialogue-end', (knot: string) => {
      if (knot === 'home_end') this.sfx('sfx-door');
    });
    bus.on('footstep', (surface: Surface) => {
      const { key, rate } = cueForStep(surface, this.steps++);
      this.sfx(key, VOLUME.step, rate);
    });
    // the little library's glass door: the same door, smaller, so quieter and higher
    bus.on('library-open', () => this.sfx('sfx-door', VOLUME.sfx * 0.6, 1.5));
    bus.on('library-close', () => this.sfx('sfx-gate-shut', VOLUME.sfx * 0.5, 1.5));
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
    bus.on('sticker', () => this.sfx('sfx-tap', VOLUME.sfx, 1.4));
    bus.on('quest-done', () => this.sfx('sfx-goal')); // a side quest finished: its minigame is open
    bus.on('jumped', () => this.sfx('sfx-jump'));
    bus.on('car-beep', () => this.sfx('sfx-beep', VOLUME.beep));
    bus.on('bike', () => this.sfx('sfx-tap'));
    bus.on('gate-moved', (open: boolean) => this.sfx(open ? 'sfx-gate' : 'sfx-gate-shut'));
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
    bus.on('fishing', (e: FishingEvent) => {
      const cue = cueForFishing(e);
      if (cue) this.sfx(cue);
    });
    bus.on('fishing-over', () => this.sfx('sfx-goal'));
    bus.on('lava', (e: LavaEvent) => {
      const cue = cueForLava(e);
      if (cue) this.sfx(cue, e.kind === 'hop' ? HOP_VOLUME : VOLUME.sfx);
    });
    bus.on('lava-over', () => this.sfx('sfx-goal'));
    bus.on('drone', (e: DroneEvent) => cuesForDrone(e).forEach((cue) => this.sfx(cue)));
    bus.on('drone-over', () => this.sfx('sfx-goal'));
    bus.on('pancakes', (e: PancakeEvent) => {
      const cue = cueForPancakes(e);
      if (cue) this.sfx(cue);
    });
    bus.on('pancakes-over', () => this.sfx('sfx-goal'));
    bus.on('snowball', (e: SnowballEvent) => {
      const cue = cueForSnowball(e);
      if (cue) this.sfx(cue, e.kind === 'throw' ? THROW_VOLUME : VOLUME.sfx);
    });
    bus.on('snowball-over', () => this.sfx('sfx-goal'));
    bus.on('garden', (e: GardenEvent) => {
      const cue = cueForGarden(e);
      if (cue) this.sfx(cue, e.kind === 'berry' ? BERRY_VOLUME : VOLUME.sfx);
    });
    bus.on('garden-over', () => this.sfx('sfx-goal'));
    bus.on('cat-tree', (e: TreeEvent) => {
      const cue = cueForCatTree(e);
      if (cue) this.sfx(cue, e.kind === 'throw' || e.kind === 'jump' ? THROW_VOLUME : VOLUME.sfx);
    });
    bus.on('cat-tree-over', () => this.sfx('sfx-goal'));
    bus.on('golf-shot', (e: string) => {
      const cue = cueForGolf(e);
      if (cue) this.sfx(cue);
    });
    bus.on('golf-over', () => this.sfx('sfx-goal'));
    bus.on('topgolf-shot', (e: string) => {
      const cue = cueForTopgolf(e);
      if (cue) this.sfx(cue);
    });
    bus.on('topgolf-over', () => this.sfx('sfx-goal'));
    bus.on('party', (e: PartyEvent) => {
      const cue = cueForParty(e, currentParty().eachSound);
      if (cue) this.sfx(cue);
      if (e.kind !== 'phase') return;
      if (e.phase === 'song') this.song = this.overMusic(currentParty().song.key);
      else this.song?.stop(); // the twins skipped ahead
    });
    bus.on('new-best', () => this.sfx('sfx-bell'));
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
  private has(key: MusicKey | SoundKey | AmbienceKey): boolean {
    return this.game.cache.audio.exists(key);
  }

  /** How loud the background music should be right now. */
  private get musicLevel(): number {
    return this.over ? VOLUME.musicDucked : VOLUME.music;
  }

  /** Fades a sound out and throws it away. */
  private fadeAway(track: Track, ms: number, then?: () => void): void {
    this.fader.fade(track, 0, ms, () => {
      track.destroy();
      then?.();
    });
  }

  private playMusic(key: MusicKey): void {
    if (this.musicKey === key && this.music?.isPlaying) return;
    if (!this.has(key)) return;
    if (this.music) this.fadeAway(this.music, 400);
    const music = this.game.sound.add(key, { loop: true, volume: 0 }) as Track;
    music.play();
    this.fader.fade(music, this.musicLevel, 800);
    this.music = music;
    this.musicKey = key;
  }

  /** Makes the music match the minigames going on: the newest one's tune, or the world's music when there is none. */
  private async updateTune(): Promise<void> {
    const game = this.games.current;
    if (game) {
      const { key, seconds } = GAME_MUSIC[game];
      if (this.tune?.key === key) return;
      const ready = await this.fetchTune(key);
      // while it was on its way the game may have closed (whatever happened then set the music right)
      if (this.games.current !== game || this.tune?.key === key) return this.forgetTune(key);
      if (ready) {
        this.endTune();
        const track = this.game.sound.add(key) as Track;
        track.addMarker({ name: 'loop', start: LOOP_START, duration: seconds, config: { loop: true, volume: 0 } });
        track.play('loop');
        this.fader.fade(track, this.musicLevel, 500);
        this.tune = { key, track };
        const music = this.music;
        if (music) this.fader.fade(music, 0, 400, () => music.pause());
        return;
      }
    }
    this.endTune();
    if (!this.music) return;
    if (this.music.isPaused) this.music.resume();
    this.fader.fade(this.music, this.musicLevel, 1000);
  }

  private endTune(): void {
    const old = this.tune;
    this.tune = undefined;
    if (old) this.fadeAway(old.track, 400, () => this.forgetTune(old.key));
  }

  /** Lets go of a tune's unpacked sound, unless it is playing (again). The file itself stays in the browser's cache. */
  private forgetTune(key: string): void {
    if (this.tune?.key !== key) this.game.cache.audio.remove(key);
  }

  /**
   * Gets a minigame's tune ready to play: true when it is. Phaser's loader belongs to a scene, so this
   * does by hand what the loader does: download the file, have the browser unpack it, and put it in the
   * audio cache under its name.
   */
  private fetchTune(key: string): Promise<boolean> {
    const { sound, cache } = this.game;
    if (cache.audio.exists(key)) return Promise.resolve(true);
    if (!(sound instanceof Phaser.Sound.WebAudioSoundManager)) return Promise.resolve(false);
    let ready = this.fetching.get(key);
    if (!ready) {
      ready = (async () => {
        try {
          const file = await fetch(`assets/audio/${key}.mp3`);
          if (!file.ok) return false;
          cache.audio.add(key, await sound.context.decodeAudioData(await file.arrayBuffer()));
          return true;
        } catch {
          return false; // offline, or not a sound file: the world's music plays on
        } finally {
          this.fetching.delete(key);
        }
      })();
      this.fetching.set(key, ready);
    }
    return ready;
  }

  /**
   * Fades an outdoor loop to a volume, starting it the first time it is needed. Phaser's "markers"
   * name a stretch of a sound file; playing a looping marker repeats just that stretch.
   */
  private setAmbience(key: AmbienceKey, volume: number): void {
    let loop = this.ambience.get(key);
    if (!loop) {
      if (volume === 0 || !this.has(key)) return;
      loop = this.game.sound.add(key) as Track;
      loop.addMarker({ name: 'loop', ...AMBIENCE_LOOP[key], config: { loop: true, volume: 0 } });
      loop.play('loop');
      this.ambience.set(key, loop);
    }
    this.fader.fade(loop, volume, 400);
  }

  /** The world closed (the title or the ending is next): its outdoor loops stop. */
  private stopAmbience(): void {
    for (const loop of this.ambience.values()) {
      this.fader.drop(loop);
      loop.destroy();
    }
    this.ambience.clear();
  }

  /** rate above 1 plays faster and higher (the trampoline's boing rises with the bounce). */
  private sfx(key: SoundKey, volume: number = VOLUME.sfx, rate = 1): void {
    if (this.game.sound.locked || !this.has(key)) return;
    this.game.sound.play(key, { volume, rate });
  }

  /** The reunion fanfare: each pet has its own. */
  private fanfare(): void {
    this.overMusic(jingleFor(scenario().id));
  }

  /** Plays a tune once: the music dips while it plays, then comes back up when it ends or is stopped. */
  private overMusic(key: SoundKey): Track | undefined {
    if (this.game.sound.locked || !this.has(key)) return undefined;
    const tune = this.game.sound.add(key, { volume: VOLUME.jingle }) as Track;
    this.over = tune;
    const under = this.tune?.track ?? this.music; // a minigame's tune, if one is on: the lost pet can be found on the bike ride
    if (under) {
      this.fader.drop(under); // it may still be fading in
      under.volume = VOLUME.musicDucked;
    }
    let over = false;
    const done = () => {
      if (over) return;
      over = true;
      if (this.song === tune) this.song = undefined;
      tune.destroy();
      if (this.over !== tune) return;
      this.over = undefined;
      const now = this.tune?.track ?? this.music;
      if (now) this.fader.fade(now, VOLUME.music, 1500);
    };
    tune.once(Phaser.Sound.Events.COMPLETE, done);
    tune.once(Phaser.Sound.Events.STOP, done);
    tune.play();
    return tune;
  }
}
