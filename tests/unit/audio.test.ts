import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  AMBIENCE, AMBIENCE_LOOP, AUDIO_KEYS, AudioSettings, GAMES, GAME_MUSIC, GamesOn, LOOP_START, WORLD_GAMES, VOLUME, barkRate, boingRate, cueForStep, PET_MUSIC, SCENE_MUSIC, cueForArrow, cueForCatTree, cueForChase, cueForFishing, cueForGarden, cueForTopgolf, cueForLava, cueForPancakes, cueForSnowball, cuesForDrone, cueForGolf, cueForDialogue, cueForRide, cueForShot, cueForStage, jingleFor, musicFor, type KeyValueStore,
} from '../../src/services/audio-plan';
import { SCENARIOS } from '../../src/services/scenarios';
import { SIDE_QUESTS } from '../../src/services/quests';

class MemoryStore implements KeyValueStore {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
}

describe('audio plan', () => {
  it('has a music track for every scene that shows', () => {
    expect(Object.keys(SCENE_MUSIC).sort()).toEqual(['end', 'party', 'title', 'world']);
  });

  it('gives each lost pet its own exploring theme and reunion cue', () => {
    const music = SCENARIOS.map((sc) => PET_MUSIC[sc.id]?.music);
    const jingles = SCENARIOS.map((sc) => PET_MUSIC[sc.id]?.jingle);
    expect(new Set(music).size).toBe(SCENARIOS.length);
    expect(new Set(jingles).size).toBe(SCENARIOS.length);
    for (const k of [...music, ...jingles]) expect(AUDIO_KEYS, k).toContain(k);
    expect(musicFor('world', 'stormy')).toBe('music-tiptoe');
    expect(musicFor('world', 'cubby')).toBe('music-nap');
    expect(musicFor('world', 'lilly')).toBe('music-stroll');
    expect(musicFor('title', 'cubby')).toBe('music-waltz'); // the title and end screens keep the waltz
    expect(jingleFor('stormy')).toBe('jingle-stormy');
    expect(jingleFor('nobody')).toBe('jingle-reunion');
  });

  it('has a file in public/assets/audio for every sound', () => {
    for (const key of AUDIO_KEYS) expect(existsSync(`public/assets/audio/${key}.mp3`), key).toBe(true);
  });

  it('plays the fanfare when Lilly is found and a blip for other talks', () => {
    expect(cueForDialogue('reunion')).toBe('jingle-reunion');
    expect(cueForDialogue('intro')).toBe('sfx-talk');
    expect(cueForDialogue('friend1')).toBe('sfx-talk');
  });

  it('leaves clue conversations to the clue sparkle', () => {
    expect(cueForDialogue('clue1')).toBeNull();
  });

  it('chimes for a new search goal only', () => {
    expect(cueForStage('intro', 'find_clue1')).toBe('sfx-goal');
    expect(cueForStage('ask_friend3', 'find_pet')).toBe('sfx-goal');
    expect(cueForStage('find_clue1', 'ask_friend1')).toBeNull(); // the clue sparkle covers this
    expect(cueForStage('find_pet', 'go_home')).toBeNull(); // the fanfare covers this
  });

  it('stays quiet when the stage repeats or on the first update', () => {
    expect(cueForStage('find_clue1', 'find_clue1')).toBeNull(); // swapping twins re-sends the stage
    expect(cueForStage(undefined, 'intro')).toBeNull();
    expect(cueForStage('done', 'intro')).toBeNull(); // playing again
  });
});

describe('outdoor sounds', () => {
  it('barks when the twins talk to a dog, higher for the little one', () => {
    expect(cueForDialogue('lilly')).toBe('sfx-bark');
    expect(cueForDialogue('dog_walker')).toBe('sfx-bark');
    expect(barkRate('dog_walker')!).toBeGreaterThan(barkRate('lilly')!);
    expect(cueForDialogue('stormy')).toBe('sfx-talk'); // cats don't bark
    expect(barkRate('stormy')).toBeNull();
  });

  it('has a footstep for every surface, with left and right a little different', () => {
    for (const s of ['grass', 'hard', 'dirt'] as const) expect(AUDIO_KEYS).toContain(cueForStep(s, 0).key);
    expect(cueForStep('grass', 0).rate).not.toBe(cueForStep('grass', 1).rate);
    expect(cueForStep('grass', 4)).toEqual(cueForStep('grass', 0));
  });

  it('keeps footsteps and ambience under the music', () => {
    for (const v of [VOLUME.step, VOLUME.birds, VOLUME.creek]) expect(v).toBeLessThan(VOLUME.music);
  });

  it('repeats the same stretch of each ambience file that the audio script made', () => {
    const script = readFileSync('tools/audio/make_audio.py', 'utf8');
    const loops = /^LOOPS = \{(.+)\}$/m.exec(script)![1]!;
    const tail = Number(/^LOOP_TAIL = ([\d.]+)$/m.exec(script)![1]);
    for (const key of AMBIENCE) {
      const made = Number(new RegExp(`"${key}": ([\\d.]+)`).exec(loops)![1]);
      expect(AMBIENCE_LOOP[key].duration, key).toBe(made);
      expect(AMBIENCE_LOOP[key].start, key).toBeLessThan(tail);
    }
  });
});

describe('minigame music', () => {
  it('has a tune of its own, with a file, for every minigame a quest unlocks', () => {
    const named: Record<string, string> = { horses: 'horse-ride', bird: 'bird-chase', bikes: 'family-ride', cattree: 'cat-tree' };
    // (the library is for reading, so the exploring music just carries on there)
    for (const { unlocks } of SIDE_QUESTS) if (unlocks !== 'library') expect(GAMES, unlocks).toContain(named[unlocks] ?? unlocks);
    expect(new Set(GAMES.map((g) => GAME_MUSIC[g].key)).size).toBe(GAMES.length);
    for (const g of GAMES) expect(existsSync(`public/assets/audio/${GAME_MUSIC[g].key}.mp3`), g).toBe(true);
  });

  it('is not loaded at the start of the game', () => {
    for (const g of GAMES) expect(AUDIO_KEYS).not.toContain(GAME_MUSIC[g].key);
  });

  it('listens for events that the game really sends', () => {
    const hud = readFileSync('src/scenes/hud.ts', 'utf8');
    const world = readFileSync('src/scenes/world.ts', 'utf8');
    for (const g of GAMES) {
      if (WORLD_GAMES.includes(g)) expect(world, g).toContain(`bus.emit('${g}', `);
      else {
        expect(world, g).toContain(`'${g}-open'`);
        expect(hud, g).toContain(`bus.emit('${g}-close')`);
      }
    }
  });

  it('repeats the same stretch of each tune that the music script made', () => {
    const script = readFileSync('tools/audio/make_minigame_music.py', 'utf8');
    const loops = /^LOOPS = \{(.+)\}$/m.exec(script)![1]!;
    const tail = Number(/^LOOP_TAIL = ([\d.]+)$/m.exec(readFileSync('tools/audio/make_audio.py', 'utf8'))![1]);
    expect(LOOP_START).toBeLessThan(tail);
    for (const g of GAMES) expect(GAME_MUSIC[g].seconds, g).toBe(Number(new RegExp(`"${GAME_MUSIC[g].key}": ([\\d.]+)`).exec(loops)![1]));
  });

  it('plays the newest game when one starts in the middle of another, then goes back', () => {
    const on = new GamesOn();
    expect(on.current).toBeUndefined();
    on.set('family-ride', true);
    on.set('trampoline', true);
    on.set('trampoline', true); // told twice: still one game
    expect(on.current).toBe('trampoline');
    on.set('trampoline', false);
    expect(on.current).toBe('family-ride');
    on.set('golf', false); // a game that couldn't open says it closed
    expect(on.current).toBe('family-ride');
    on.clear();
    expect(on.current).toBeUndefined();
  });
});

describe('AudioSettings', () => {
  it('reads the saved choices again after a save file replaced them', () => {
    const data = new Map<string, string>();
    const store: KeyValueStore = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
    const a = new AudioSettings(store);
    expect(a.volume).toBe(1);
    data.set('twin-adventure.volume', '0.25');
    data.set('twin-adventure.muted', '1');
    a.reload();
    expect(a.volume).toBe(0.25);
    expect(a.muted).toBe(true);
  });

  it('starts with sound on and remembers a mute', () => {
    const store = new MemoryStore();
    const a = new AudioSettings(store);
    expect(a.muted).toBe(false);
    expect(a.toggle()).toBe(true);
    expect(new AudioSettings(store).muted).toBe(true);
    expect(a.toggle()).toBe(false);
    expect(new AudioSettings(store).muted).toBe(false);
  });

  it('still works when storage is missing or throws', () => {
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    for (const store of [null, broken]) {
      const a = new AudioSettings(store);
      expect(a.muted).toBe(false);
      expect(a.toggle()).toBe(true);
      expect(a.muted).toBe(true);
    }
  });

  it('remembers the volume, kept within 0..1, starting at full', () => {
    const store = new MemoryStore();
    const a = new AudioSettings(store);
    expect(a.volume).toBe(1);
    expect(a.setVolume(0.25)).toBe(0.25);
    expect(new AudioSettings(store).volume).toBe(0.25);
    expect(a.setVolume(3)).toBe(1);
    expect(a.setVolume(-1)).toBe(0);
    store.setItem('twin-adventure.volume', 'junk');
    expect(new AudioSettings(store).volume).toBe(1);
  });
});

describe('basketball sounds', () => {
  it('sparkles for a basket, taps off the rim and stays quiet for a miss', () => {
    expect(cueForShot('swish')).toBe('sfx-clue');
    expect(cueForShot('rim-in')).toBe('sfx-clue');
    expect(cueForShot('rim-out')).toBe('sfx-tap');
    expect(cueForShot('short')).toBeNull();
    expect(cueForShot('long')).toBeNull();
  });
});

describe('archery sounds', () => {
  it('sparkles for a bullseye, thwops on the target and stays quiet for a miss', () => {
    expect(cueForArrow(10)).toBe('sfx-clue');
    expect(cueForArrow(8)).toBe('sfx-tap');
    expect(cueForArrow(2)).toBe('sfx-tap');
    expect(cueForArrow(0)).toBeNull();
  });
});

describe('Lobb Golf sounds', () => {
  it('taps for a swing, rings for a target, sparkles for a bullseye, and stays quiet for a miss', () => {
    expect(['hit', 'target', 'bullseye', 'miss'].map(cueForTopgolf)).toEqual(['sfx-tap', 'sfx-bell', 'sfx-clue', null]);
  });
});

describe('golf sounds', () => {
  it('taps for a swing, sparkles for the cup, and stays quiet for a splash', () => {
    expect(cueForGolf('hit')).toBe('sfx-tap');
    expect(cueForGolf('holed')).toBe('sfx-clue');
    expect(cueForGolf('splash')).toBeNull();
  });
});

describe('trampoline sounds', () => {
  it('boings higher for higher bounces, within a gentle range', () => {
    const rates = [1, 2, 3, 4].map(boingRate);
    expect(rates).toEqual([...rates].sort((a, b) => a - b));
    expect(new Set(rates).size).toBe(4);
    expect(boingRate(0)).toBe(boingRate(1));
    expect(boingRate(9)).toBe(boingRate(4));
    expect(Math.min(...rates)).toBeGreaterThan(0.8);
    expect(Math.max(...rates)).toBeLessThan(1.3);
  });
});

describe('horse ride sounds', () => {
  it('boings for a hop, sparkles for an apple, taps for a bump', () => {
    expect(cueForRide({ kind: 'hop' })).toBe('sfx-jump');
    expect(cueForRide({ kind: 'apple', item: 0 })).toBe('sfx-clue');
    expect(cueForRide({ kind: 'bump', item: 0 })).toBe('sfx-tap');
    expect(cueForRide({ kind: 'jump', item: 0 })).toBeNull();
    expect(cueForRide({ kind: 'finish' })).toBeNull();
  });
});

describe('fishing sounds', () => {
  it('splashes going in, sparkles for a fish, and tocks for a soggy cracker', () => {
    expect(cueForFishing({ kind: 'drop' })).toBe('sfx-splash');
    expect(cueForFishing({ kind: 'grab', fish: 'cat' })).toBe('sfx-jump');
    expect(cueForFishing({ kind: 'hello', fish: 'cat' })).toBe('sfx-clue');
    expect(cueForFishing({ kind: 'splash', fish: 'cat' })).toBe('sfx-splash');
    expect(cueForFishing({ kind: 'empty' })).toBe('sfx-tap');
    expect(cueForFishing({ kind: 'finish' })).toBeNull();
  });
});

describe('snowball sounds', () => {
  it('sparkles for a snowy hat, puffs for the rest of the snow, and leaves the end of the round to its own sound', () => {
    expect(cueForSnowball({ kind: 'hat', twin: 0, spot: 1, who: 'parent' })).toBe('sfx-clue');
    expect(cueForSnowball({ kind: 'miss', spot: 1 })).toBe('sfx-puff');
    expect(cueForSnowball({ kind: 'splat', twin: 1 })).toBe('sfx-puff');
    expect(cueForSnowball({ kind: 'lob', spot: 1, twin: 0 })).toBeNull();
    expect(cueForSnowball({ kind: 'over' })).toBeNull();
  });
});

describe('strawberry tag sounds', () => {
  it('ticks for a berry, splashes for the soap, puffs for bubbles and sparkles for a hug', () => {
    const cell = { x: 1, y: 1 };
    expect(cueForGarden({ kind: 'berry', cell })).toBe('sfx-tap');
    expect(cueForGarden({ kind: 'bath', cell })).toBe('sfx-splash');
    expect(cueForGarden({ kind: 'bubbles', who: 'twin1' })).toBe('sfx-puff');
    expect(cueForGarden({ kind: 'hug', who: 'friend2' })).toBe('sfx-clue');
    expect(cueForGarden({ kind: 'over', won: true })).toBeNull();
  });
});

describe('cat tree sounds', () => {
  it('puffs for a throw, boings for a bump, rings for a bell and sparkles for the last one', () => {
    const spot = { x: 1, row: 1 };
    expect(cueForCatTree({ kind: 'throw', toy: 'yarn' })).toBe('sfx-puff');
    expect(cueForCatTree({ kind: 'jump', player: 0 })).toBe('sfx-jump');
    expect(cueForCatTree({ kind: 'bump', player: 0, toy: 'ball', x: 1, y: 1 })).toBe('sfx-boing');
    expect(cueForCatTree({ kind: 'bell', spot, left: 2 })).toBe('sfx-bell');
    expect(cueForCatTree({ kind: 'bell', spot, left: 0 })).toBe('sfx-clue');
    expect(cueForCatTree({ kind: 'over', won: true })).toBeNull();
  });
});

describe('pancake sounds', () => {
  it('taps for a landing, sparkles for a perfect one, boings for a flop or a tumbling tower', () => {
    expect(cueForPancakes({ kind: 'land', perfect: false })).toBe('sfx-tap');
    expect(cueForPancakes({ kind: 'land', perfect: true })).toBe('sfx-clue');
    expect(cueForPancakes({ kind: 'flop', dir: 1, pancake: { x: 60, kind: 'plain' } })).toBe('sfx-boing');
    expect(cueForPancakes({ kind: 'topple', dir: -1 })).toBe('sfx-boing');
    expect(cueForPancakes({ kind: 'goal' })).toBeNull(); // the round's end has its own sound
  });
});

describe('bird chase sounds', () => {
  it('whooshes for a flap, sparkles for a star, boings off a pillow', () => {
    expect(cueForChase({ kind: 'flap' })).toBe('sfx-jump');
    expect(cueForChase({ kind: 'star', item: 0 })).toBe('sfx-clue');
    expect(cueForChase({ kind: 'bump', item: 0 })).toBe('sfx-boing');
    expect(cueForChase({ kind: 'finish' })).toBeNull();
  });
});

describe('floor-is-lava sounds', () => {
  it('ticks for 3-2-1, whooshes for a hop, boings off the lava and sparkles at the slide', () => {
    expect(cueForLava({ kind: 'count', n: 2 })).toBe('sfx-tap');
    expect(cueForLava({ kind: 'go' })).toBe('sfx-clue');
    expect(cueForLava({ kind: 'hop', twin: 0 })).toBe('sfx-jump');
    expect(cueForLava({ kind: 'hot', twin: 0 })).toBe('sfx-boing');
    expect(cueForLava({ kind: 'finish', twin: 1 })).toBe('sfx-clue');
    expect(cueForLava({ kind: 'over' })).toBeNull(); // the end panel plays its own
  });
});

describe('drone sounds', () => {
  const subject = { id: 'barn', name: 'The barn', points: [{ x: 0, y: 0 }] };
  it('clicks for every photo, and sparkles for one to keep', () => {
    expect(cuesForDrone({ kind: 'photo', subject, stars: 3, result: 'new' })).toEqual(['sfx-shutter', 'sfx-clue']);
    expect(cuesForDrone({ kind: 'photo', subject, stars: 3, result: 'better' })).toEqual(['sfx-shutter', 'sfx-clue']);
    expect(cuesForDrone({ kind: 'photo', subject, stars: 1, result: 'same' })).toEqual(['sfx-shutter']);
    expect(cuesForDrone({ kind: 'miss', near: false })).toEqual(['sfx-shutter']);
    expect(cuesForDrone({ kind: 'low' })).toEqual(['sfx-tap']);
    expect(cuesForDrone({ kind: 'home' })).toEqual([]); // the photo wall plays its own
  });
});
