import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/** Plays "Find Lilly" from the title screen to the end screen, warping between markers. */

/** The clue and friend steps of every scenario: warp there, talk if needed, and the stage moves on. */
const STEPS: [string, boolean, string][] = [
  ['clue1', false, 'ask_friend1'],
  ['friend1', true, 'find_clue2'],
  ['clue2', false, 'ask_friend2'],
  ['friend2', true, 'find_clue3'],
  ['clue3', false, 'ask_friend3'],
  ['friend3', true, 'find_pet'],
  ['hide', false, 'go_home'],
];

// (undefined until World has made its quest: a scene can exist a moment before its create runs)
const stage = (p: Page) => p.evaluate(() => {
  const w = (window as any).game.scene.getScene('world');
  return (w?.quest ? w.stage : undefined) as string | undefined;
});
const warp = (p: Page, m: string) => p.evaluate((m) => (window as any).game.scene.getScene('world').debugWarp(m), m);
const activeScenes = (p: Page) => p.evaluate(() => (window as any).game.scene.getScenes(true).map((s: any) => s.sys.settings.key));
/** The title screen asks "Start a new adventure?" (another pet is picked than the saved one's): yes, the answer on the right. */
const startNewOne = async (p: Page) => {
  await expect.poll(() => p.evaluate(() => (window as any).game.scene.getScene('title').asking?.choice.ready)).toBe(true);
  await p.keyboard.press('ArrowRight');
  await p.keyboard.press('Enter');
};

// Every minigame stays locked until its quest is done. The minigame tests below turn on the pause
// menu's "Unlock all games" switch (its saved setting) so they can go straight to the game.
/** The music playing now (not the effects, or the birds). */
const playing = (p: Page) => p.evaluate(() => (window as any).game.sound.getAllPlaying().map((s: any) => s.key).filter((k: string) => k.startsWith('music-')) as string[]);

test.beforeEach(async ({ page }) => {
  // The day matters: from December 23 to January 6, and from March 21, a party is on and Mom and Dad talk
  // about that instead of their own quests. So every test starts on an ordinary day, unless it sets another.
  await page.clock.setSystemTime(new Date('2026-12-15T12:00:00'));
  await page.addInitScript(() => localStorage.setItem('twin-adventure.unlock-all', '1'));
  // and no cars drive by, so none can stop in a test's way (the test about cars turns them on again)
  await page.addInitScript(() => localStorage.setItem('twin-adventure.traffic', 'off'));
  // and no "Easy, Medium or Hard?" before each minigame (the test about it turns it on again)
  await page.addInitScript(() => localStorage.setItem('twin-adventure.level-card', 'off'));
  // always day, and no snow or Christmas lights, whatever today's date is (the test about them turns them on)
  await page.addInitScript(() => {
    if (localStorage.getItem('twin-adventure.time-of-day') === null) localStorage.setItem('twin-adventure.time-of-day', 'day');
    for (const look of ['snow', 'lights']) if (localStorage.getItem(`twin-adventure.look-${look}`) === null) localStorage.setItem(`twin-adventure.look-${look}`, '0');
  });
});

async function talkThrough(p: Page) {
  for (let i = 0; i < 30; i++) {
    await p.keyboard.press('Space');
    await p.waitForTimeout(80);
  }
  // a slow machine (WebKit in CI) can miss presses: keep going while someone is still talking
  const talking = () => p.evaluate(() => Boolean((window as any).game.scene.getScene('world')?.talking));
  for (let i = 0; i < 60 && (await talking()); i++) {
    await p.keyboard.press('Space');
    await p.waitForTimeout(80);
  }
}

/** Which button is picked on a minigame's end panel (`game` is its name in the HUD scene), or undefined while there is no panel. */
const picked = (p: Page, game: string) => p.evaluate((g) => (window as any).game.scene.getScene('hud')[g].choices?.picked as number | undefined, game);

/** Waits for a minigame's end panel, and for the moment it ignores keys (the twins may still be tapping) to pass. */
async function endButtons(p: Page, game: string) {
  await expect.poll(() => p.evaluate((g) => {
    const c = (window as any).game.scene.getScene('hud')[g].choices;
    return c ? c.choice.age as number : 0;
  }, game), { timeout: 10_000 }).toBeGreaterThan(700);
}

/** One step of the lost-pet story, talking until the stage has moved on and everyone is quiet. */
async function storyStep(p: Page, marker: string, talk: boolean, next: string) {
  await warp(p, marker);
  await p.waitForTimeout(300);
  if (talk) await p.keyboard.press('e');
  await expect(async () => {
    await p.keyboard.press('Space');
    const now = await p.evaluate(() => {
      const w = (window as any).game.scene.getScene('world');
      return { stage: w.stage as string, talking: w.talking as boolean };
    });
    expect(now, `after ${marker}`).toEqual({ stage: next, talking: false });
  }).toPass({ timeout: 25_000, intervals: [80] });
}

test('Find Lilly can be played from start to finish', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } }); // away from the pet buttons
  await expect.poll(() => activeScenes(page)).toContain('world');
  // the exploring music starts with the world (it is heard once the first tap unlocks audio)
  await expect.poll(() => page.evaluate(() => (window as any).game.sound.getAllPlaying().map((s: any) => s.key))).toContain('music-stroll');

  // opening the map before the intro starts: the intro conversation closes it again
  await page.keyboard.press('m');
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').cameras.cameras.length), { timeout: 10_000 }).toBe(1);
  await talkThrough(page); // intro with the parent
  expect(await stage(page)).toBe('find_clue1');

  // jump: the picture rises while the feet (the physics body) stay put
  await warp(page, 'clue_prints'); // away from people, so nothing is in reach to talk to
  await page.waitForTimeout(300);
  const bodyY = await page.evaluate(() => (window as any).game.scene.getScene('world').twins[0].sprite.body.y);
  // A jump lasts under half a second, so record the highest point in the page on every frame
  // instead of polling from the test (a slow CI browser can miss the whole arc between polls).
  // A slow browser may also draw only a frame or two of the arc, so any rise counts.
  await page.evaluate(() => {
    const w = window as any;
    w.peakJump = 0;
    w.game.events.on('poststep', () => {
      w.peakJump = Math.max(w.peakJump, w.game.scene.getScene('world').jumpHeight);
    });
  });
  // Space jumps when nobody is talking. Wait until the last conversation has really closed and a
  // few frames have run (the press that closes a conversation never jumps), then press it; on a
  // slow CI browser, press again if the first press landed before the game was ready.
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking), { timeout: 10_000 }).toBe(false);
  const frame0 = await page.evaluate(() => (window as any).game.loop.frame as number);
  await page.waitForFunction((f) => (window as any).game.loop.frame > f + 3, frame0);
  await expect(async () => {
    await page.keyboard.press('Space');
    await expect.poll(() => page.evaluate(() => (window as any).peakJump), { timeout: 3_000 }).toBeGreaterThan(0);
  }).toPass({ timeout: 15_000 });
  expect(await page.evaluate(() => (window as any).game.scene.getScene('world').twins[0].sprite.body.y)).toBeCloseTo(bodyY, 0);
  // the map popout is a second camera; M opens it, M closes it
  const cameras = () => page.evaluate(() => (window as any).game.scene.getScene('world').cameras.cameras.length as number);
  await page.keyboard.press('m');
  await expect.poll(cameras).toBe(2);
  await page.keyboard.press('m');
  await expect.poll(cameras).toBe(1);

  for (const [marker, talk, next] of STEPS) {
    await storyStep(page, marker, talk, next);
  }

  await warp(page, 'home_door');
  await page.waitForTimeout(300);
  await talkThrough(page);
  await expect.poll(() => activeScenes(page), { timeout: 10_000 }).toContain('end');

  // the intro quest is done: a tap goes back into the neighborhood, free to explore
  await page.waitForTimeout(3300);
  await page.locator('canvas').click({ position: { x: 60, y: 60 } });
  await expect.poll(() => activeScenes(page), { timeout: 10_000 }).toContain('world');
  expect(await stage(page)).toBe('done');
  expect(await page.evaluate(() => (window as any).game.scene.getScene('world').pets.lilly.sprite.visible)).toBe(true);
  await page.keyboard.press('m'); // the map opens after the story too
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').cameras.cameras.length)).toBe(2);
  await page.keyboard.press('m');
  await warp(page, 'friend3');
  await page.waitForTimeout(300);
  await page.keyboard.press('e');
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(true);
  await talkThrough(page);
  expect(errors).toEqual([]);
});

test('the lost pet stays out of sight until the twins reach its hiding place, also in a game saved partway', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Cubby's story, saved on the way to the second clue
  await page.addInitScript(() => {
    if (localStorage.getItem('twin-adventure.save')) return;
    localStorage.setItem('twin-adventure.save', JSON.stringify({ version: 1, scenario: 'cubby', quests: { lost_pet: { state: 'active', step: 'find_clue2' } } }));
  });
  const resume = async (at: string) => {
    await page.goto('/');
    await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
    await page.keyboard.press('Enter');
    await expect.poll(() => stage(page), { timeout: 10_000 }).toBe(at);
  };
  const look = () => page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const pet = w.pets.cubby.sprite;
    const hide = w.spots.get('hide');
    return { visible: pet.visible as boolean, hiding: Math.hypot(pet.x - hide.x, pet.y - 16 - hide.y) < 8, clue: ['clue1', 'clue2', 'clue3'].find((c) => w.clues.get(c).visible) };
  });
  await resume('find_clue2');
  expect(await look()).toMatchObject({ visible: false, clue: 'clue2' }); // the clue shows, and no pet sits on it
  await storyStep(page, 'clue2', false, 'ask_friend2');
  await storyStep(page, 'friend2', true, 'find_clue3');
  expect(await look()).toMatchObject({ visible: false, clue: 'clue3' });
  await storyStep(page, 'clue3', false, 'ask_friend3');
  await storyStep(page, 'friend3', true, 'find_pet');
  expect(await look()).toEqual({ visible: true, hiding: true, clue: undefined });
  await resume('find_pet'); // the last walk, saved and carried on
  expect(await look()).toEqual({ visible: true, hiding: true, clue: undefined });
  await storyStep(page, 'hide', false, 'go_home');
  await warp(page, 'home_door');
  await page.waitForTimeout(300);
  await talkThrough(page);
  await expect.poll(() => activeScenes(page), { timeout: 10_000 }).toContain('end');
  expect(errors).toEqual([]);
});

test('the twins choose which clue to follow first, and a reload keeps the choice', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.keyboard.press('Enter');
  await expect.poll(() => activeScenes(page)).toContain('world');
  const choices = () => page.evaluate(() => ((window as any).game.scene.getScene('hud')?.choiceButtons?.length ?? 0) as number);
  await expect(async () => {
    if (!(await choices())) await page.keyboard.press('Space');
    expect(await choices()).toBe(2);
  }).toPass({ timeout: 20_000, intervals: [80] });
  await page.keyboard.press('2'); // up the street
  await talkThrough(page);
  expect(await stage(page)).toBe('find_clue2');
  // no sign of the pet yet
  expect(await page.evaluate(() => (window as any).game.scene.getScene('world').pets.lilly.sprite.visible)).toBe(false);
  await storyStep(page, 'clue2', false, 'ask_friend2');
  await page.reload();
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.keyboard.press('Enter');
  await expect.poll(() => stage(page), { timeout: 10_000 }).toBe('ask_friend2');
  for (const [marker, talk, next] of [
    ['friend2', true, 'find_clue1'], ['clue1', false, 'ask_friend1'], ['friend1', true, 'find_clue3'], ['clue3', false, 'ask_friend3'],
  ] as const) await storyStep(page, marker, talk, next);
  expect(errors).toEqual([]);
});

test('the mystery key: the found pet shows it, two riddles lead to an old box, and the sticker book opens', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // a game finished before there was a key gets it too
  await page.addInitScript(() => {
    localStorage.setItem('twin-adventure.unlock-all', '0'); // that would open the sticker book at once
    localStorage.setItem('twin-adventure.save', JSON.stringify({ version: 1, scenario: 'stormy', quests: { lost_pet: { state: 'done' } } }));
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.keyboard.press('Enter');
  await expect.poll(() => stage(page), { timeout: 10_000 }).toBe('done');
  const now = () => page.evaluate(() => {
    const g = (window as any).game.scene;
    const w = g.getScene('world');
    return { step: w.quest.log.step('key')?.id ?? w.quest.log.state('key'), talking: w.talking, key: w.keySprite.visible, book: g.getScene('hud').stickerButton.visible };
  });
  const stand = (place: string, dy = 40) => page.evaluate(([p, y]) => {
    const w = (window as any).game.scene.getScene('world');
    const at = w.placePoint(p);
    w.twins.forEach((t: any) => t.sprite.body.reset(at.x, at.y + (y as number)));
  }, [place, dy] as const);
  const next = async (step: string, book: boolean) => expect(async () => {
    await page.keyboard.press('Space');
    expect(await now()).toEqual({ step, talking: false, key: false, book });
  }).toPass({ timeout: 20_000, intervals: [80] });
  await expect.poll(now).toEqual({ step: 'look', talking: false, key: true, book: false });
  await stand('home_pet');
  await page.waitForTimeout(300);
  await page.keyboard.press('e');
  await expect.poll(async () => (await now()).talking).toBe(true);
  await next('fish_sign', false);
  await stand('fish_sign');
  await expect.poll(async () => (await now()).talking).toBe(true);
  await next('open_box', false);
  await stand('old_box');
  await expect.poll(async () => (await now()).talking).toBe(true);
  await next('done', true);
  expect(errors).toEqual([]);
});

test('the sticker book: opens once the twins have it, fills up as the twins meet and play, and is remembered', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    if (localStorage.getItem('twin-adventure.save')) return;
    localStorage.setItem('twin-adventure.save', JSON.stringify({ version: 1, scenario: 'lilly', quests: { lost_pet: { state: 'done' }, hoops: { state: 'done' }, key: { state: 'done' } } }));
  });
  const enter = async () => {
    await page.goto('/');
    await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
    await page.keyboard.press('Enter');
    await expect.poll(() => stage(page), { timeout: 10_000 }).toBe('done');
    await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('hud')?.stickerButton?.visible)).toBe(true);
  };
  const words = () => page.evaluate(() => ((window as any).game.scene.getScene('hud').stickers.root?.list ?? [])
    .filter((o: any) => o.type === 'Text').map((o: any) => o.text as string));
  await enter();
  await page.keyboard.press('b');
  // everyone in the story is in it already; the pages count what is still to find
  await expect.poll(words).toEqual(expect.arrayContaining(['Friends 5/8', 'Animals 1/6', '???']));
  expect(await page.evaluate(() => (window as any).game.scene.isPaused('world'))).toBe(true);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.isPaused('world'))).toBe(false);
  // say hi to a goat over the fence
  await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    w.talk('goat');
  });
  await talkThrough(page);
  await enter();
  await page.keyboard.press('b');
  await expect.poll(words).toContain('Animals 2/6');
  expect(errors).toEqual([]);
});

test('footsteps, birds and the creek are heard outdoors, and stop on the title screen', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } });
  await expect.poll(() => activeScenes(page)).toContain('world');
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking), { timeout: 10_000 }).toBe(true);
  await talkThrough(page);
  const volume = (key: string) => page.evaluate((k) => (window as any).game.sound.getAllPlaying().find((s: any) => s.key === k)?.volume ?? 0, key);
  await expect.poll(() => volume('amb-birds')).toBeGreaterThan(0.1);
  expect(await volume('amb-creek')).toBe(0); // home is far from the water

  // walk back and forth: each footfall plays a step sound (they are short, so note them as they start)
  await page.evaluate(() => {
    const g = (window as any).game;
    const play = g.sound.play.bind(g.sound);
    (window as any).heard = [];
    g.sound.play = (key: string, extra: unknown) => {
      (window as any).heard.push(key);
      return play(key, extra);
    };
  });
  await expect(async () => {
    for (const key of ['ArrowDown', 'ArrowLeft', 'ArrowRight']) {
      await page.keyboard.down(key);
      await page.waitForTimeout(500);
      await page.keyboard.up(key);
    }
    expect(await page.evaluate(() => (window as any).heard.filter((k: string) => k.startsWith('sfx-step-')).length)).toBeGreaterThan(1);
  }).toPass({ timeout: 20_000 });

  // stand on the creek bank: the water fades in
  await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const bank = w.outdoors.ground.layer.data.flat().find((t: any) => w.outdoors.tileAt(t.x, t.y) === 'creek_bank' && !w.blockedTile(t.x, t.y));
    w.twins[w.leader].sprite.body.reset(bank.x * 64 + 32, bank.y * 64 + 48);
  });
  await expect.poll(() => volume('amb-creek'), { timeout: 10_000 }).toBeGreaterThan(0.1);

  // (the braces matter: without them Playwright would try to copy the whole scene plugin back here)
  await page.evaluate(() => {
    (window as any).game.scene.getScene('world').scene.start('title');
  });
  await expect.poll(() => activeScenes(page)).toContain('title');
  expect(await page.evaluate(() => (window as any).game.sound.getAllPlaying().filter((s: any) => s.key.startsWith('amb-')).length)).toBe(0);
  expect(errors).toEqual([]);
});

test('the game still starts when the sound files fail to load', async ({ page }) => {
  const errors: string[] = [];
  // browsers also report each failed decode as an unhandled promise rejection; that one is expected
  page.on('pageerror', (e) => {
    if (!/decod/i.test(e.message)) errors.push(e.message); // Chrome: 'Unable to decode audio data', WebKit: 'EncodingError: Decoding failed'
  });
  // one file is refused outright, the rest come back as a web page (like a sign-in page would)
  await page.route('**/*.mp3', (route) =>
    route.request().url().includes('music-waltz')
      ? route.abort()
      : route.fulfill({ status: 200, contentType: 'text/html', body: '<html>Sign in</html>' }),
  );
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } }); // away from the pet buttons
  await expect.poll(() => activeScenes(page)).toContain('world');
  await page.waitForTimeout(1000);
  await talkThrough(page);
  expect(await stage(page)).toBe('find_clue1');
  expect(errors).toEqual([]);
});

test('each minigame plays its own tune, and the exploring music picks up where it left off', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const fetched: string[] = [];
  page.on('request', (r) => fetched.push(...(/music-[a-z-]+(?=\.mp3)/.exec(r.url()) ?? [])));
  await page.route('**/music-golf.mp3', (route) => route.abort()); // one tune can't be downloaded
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } });
  await expect.poll(() => activeScenes(page)).toContain('hud');
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking), { timeout: 10_000 }).toBe(true);
  await talkThrough(page);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking), { timeout: 10_000 }).toBe(false);
  expect(fetched).not.toContain('music-hoops'); // the start of the game doesn't wait for the minigames' tunes

  const open = (event: string) => page.evaluate((e) => (window as any).game.scene.getScene('world').startMinigame(e, 0), event);
  const close = () => page.keyboard.press('Escape');
  const stroll = () => page.evaluate(() => {
    const s = (window as any).game.sound.getAll('music-stroll')[0];
    return { seek: s.seek as number, volume: s.volume as number, paused: s.isPaused as boolean };
  });
  for (const game of ['hoops', 'archery', 'horse-ride', 'bird-chase', 'fishing', 'lava', 'pancakes', 'garden', 'cat-tree', 'topgolf']) {
    await open(`${game}-open`);
    await expect.poll(() => playing(page), { message: game, timeout: 10_000 }).toEqual([`music-${game}`]);
    const before = await stroll();
    expect(before.paused, game).toBe(true);
    await page.waitForTimeout(300);
    await close();
    await expect.poll(() => playing(page), { message: `after ${game}`, timeout: 10_000 }).toEqual(['music-stroll']);
    const after = await stroll();
    expect(after.seek, game).toBeGreaterThanOrEqual(before.seek);
    expect(after.seek - before.seek, game).toBeLessThan(5);
    // the tune's unpacked sound is let go
    expect(await page.evaluate((k) => (window as any).game.cache.audio.exists(k), `music-${game}`)).toBe(false);
    await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(false);
  }
  await expect.poll(async () => (await stroll()).volume).toBeCloseTo(0.45);

  // no golf tune: the exploring music plays on, and the game works all the same
  await open('golf-open');
  await page.waitForTimeout(800);
  expect(await playing(page)).toEqual(['music-stroll']);
  await close();
  await page.waitForTimeout(500);
  expect(await playing(page)).toEqual(['music-stroll']);

  // opened and closed before the tune arrived: it doesn't start late
  await page.route('**/music-hoops.mp3', async (route) => {
    await new Promise((r) => setTimeout(r, 1000));
    await route.continue();
  });
  await open('hoops-open');
  await page.waitForTimeout(200);
  await close();
  await page.waitForTimeout(1500);
  expect(await playing(page)).toEqual(['music-stroll']);

  // leaving for the title screen in the middle of a game's tune stops it
  await open('lava-open');
  await expect.poll(() => playing(page), { timeout: 10_000 }).toEqual(['music-lava']);
  await page.evaluate(() => {
    (window as any).game.scene.getScene('world').scene.start('title');
  });
  await expect.poll(() => playing(page), { timeout: 10_000 }).toEqual(['music-waltz']);
  expect(errors).toEqual([]);
});

test('a double tap on the map teleports; a single tap only picks the spot', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const leaderPos = () => page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const s = w.twins[w.leader].sprite;
    return { x: Math.round(s.x), y: Math.round(s.y) };
  });

  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } }); // away from the pet buttons
  await expect.poll(() => activeScenes(page)).toContain('hud');
  await page.waitForTimeout(1500);
  await talkThrough(page);
  await page.waitForTimeout(1000); // the last Space may have started a jump: let it land
  const start = await leaderPos();

  await page.keyboard.press('m');
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('hud').mapOpen)).toBe(true);
  // the popout's place in HUD points, turned into page pixels
  const at = await page.evaluate(([fx, fy]) => {
    const g = (window as any).game;
    const v = g.scene.getScene('hud').mapView;
    const r = g.canvas.getBoundingClientRect();
    const k = r.width / g.scale.width; // page pixels per canvas pixel
    const z = g.scene.getScene('hud').cameras.main.zoom;
    return { x: r.left + (v.x + fx * v.width) * z * k, y: r.top + (v.y + fy * v.height) * z * k };
  }, [0.6, 0.7]);

  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(600);
  expect(await leaderPos()).toEqual(start); // one tap: nothing moves
  expect(await page.evaluate(() => (window as any).game.scene.getScene('hud').mapOpen)).toBe(true);

  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(80);
  await page.mouse.click(at.x, at.y);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('hud').mapOpen), { timeout: 5_000 }).toBe(false);
  await expect.poll(async () => (await leaderPos()).y, { timeout: 5_000 }).not.toBe(start.y);
  // the other twin arrives with the leader instead of walking across the map
  await page.waitForTimeout(400);
  const gap = await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const a = w.twins[w.leader].sprite;
    const b = w.twins[1 - w.leader].sprite;
    return Math.hypot(a.x - b.x, a.y - b.y);
  });
  expect(gap).toBeLessThan(200);
  expect(errors).toEqual([]);
});

test('a jump clears a fence or bush, but walking into one is still blocked', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } }); // away from the pet buttons
  await expect.poll(() => activeScenes(page)).toContain('hud');
  await page.waitForTimeout(1500);
  await talkThrough(page);
  await page.waitForTimeout(1000);

  // stand the leader just below the nearest low tile that has open ground on both sides
  const placeBelowLowTile = () => page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const solid = w.blockers[1];
    const blocked = (x: number, y: number) => w.blockers.some((l: any) => l.getTileAt(x, y)?.collides);
    const lead = w.twins[w.leader].sprite;
    const sx = Math.floor(lead.x / 64), sy = Math.floor(lead.y / 64);
    let best: { x: number; y: number; d: number } | null = null;
    for (let y = 2; y < solid.layer.height - 2; y++) {
      for (let x = 1; x < solid.layer.width - 1; x++) {
        const t = solid.getTileAt(x, y);
        if (!t || !w.lowTiles.has(t.index)) continue;
        if (blocked(x, y + 1) || blocked(x, y - 1) || blocked(x, y - 2) || blocked(x - 1, y + 1) || blocked(x + 1, y + 1)) continue;
        const d = Math.abs(x - sx) + Math.abs(y - sy);
        if (!best || d < best.d) best = { x, y, d };
      }
    }
    lead.body.reset(best!.x * 64 + 32, (best!.y + 1) * 64 + 40);
    return best!.y * 64; // top edge of the low tile
  });
  const leaderY = () => page.evaluate(() => { const w = (window as any).game.scene.getScene('world'); return w.twins[w.leader].sprite.y; });

  // walking up into it: stopped below it
  let top = await placeBelowLowTile();
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(900);
  await page.keyboard.up('ArrowUp');
  expect(await leaderY()).toBeGreaterThanOrEqual(top + 64);

  // jumping while walking up: over it and on the far side, on the ground
  top = await placeBelowLowTile();
  await page.waitForTimeout(200);
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(80);
  await page.keyboard.press('Space');
  await page.waitForTimeout(900);
  await page.keyboard.up('ArrowUp');
  await page.waitForTimeout(400);
  expect(await leaderY()).toBeLessThan(top);
  expect(await page.evaluate(() => (window as any).game.scene.getScene('world').jumps[0].airborne)).toBe(false);

  // Swap and Jump in the same frame: the twin now in front jumps, and both end up back on the ground
  await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const leader = w.leader;
    w.input.keyboard.emit('keydown', { code: 'KeyQ' });
    w.input.keyboard.emit('keydown', { code: 'Space' });
    w.input.keyboard.emit('keyup', { code: 'KeyQ' });
    w.input.keyboard.emit('keyup', { code: 'Space' });
    (window as any).swapCheck = { before: leader, peak: [0, 0] };
    (window as any).game.events.on('poststep', () => {
      const c = (window as any).swapCheck;
      c.peak = [Math.max(c.peak[0], Math.abs(w.heights[0])), Math.max(c.peak[1], Math.abs(w.heights[1]))];
    });
  });
  await page.waitForTimeout(1500);
  const c = await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    return { ...(window as any).swapCheck, leader: w.leader, air: [w.jumps[0].airborne, w.jumps[1].airborne] };
  });
  expect(c.leader).toBe(1 - c.before);
  expect(c.peak[c.leader]).toBeGreaterThan(0); // the new leader jumped
  expect(c.air).toEqual([false, false]);
  expect(errors).toEqual([]);
});

for (const players of [1, 2]) {
  test(`the twins jump over the electric fence, both ways, with ${players === 1 ? 'one player' : 'two players'}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      const w = window as any;
      w.fakePads = [];
      Object.defineProperty(navigator, 'getGamepads', { value: () => w.fakePads });
    });
    await page.goto('/');
    await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
    await page.keyboard.press(String(players));
    await page.keyboard.press('Enter');
    await expect.poll(() => activeScenes(page)).toContain('world');
    await page.waitForTimeout(1500);
    const talking = () => page.evaluate(() => (window as any).game.scene.getScene('world').talking as boolean);
    await talkThrough(page);
    for (let i = 0; i < 60 && (await talking()); i++) {
      await page.keyboard.press('Space');
      await page.waitForTimeout(100);
    }
    expect(await talking()).toBe(false);
    await page.waitForTimeout(1000);

    // the middle of the fence along the top of the pasture, and its row (in tiles)
    const fence = await page.evaluate(() => {
      const w = (window as any).game.scene.getScene('world');
      const a = w.herd.area;
      return { x: Math.floor((a.x + a.width / 2) / 64), row: Math.round(a.y / 64) - 1 };
    });
    // which side of the fence each twin's feet are on
    const sides = () => page.evaluate((row) => {
      const w = (window as any).game.scene.getScene('world');
      return w.twins.map((t: any, i: number) => (t.sprite.y + w.heights[i] > row * 64 + 58 ? 'in' : 'out')) as string[];
    }, fence.row);
    const landed = () => page.evaluate(() => {
      const w = (window as any).game.scene.getScene('world');
      // on the ground, and not inside anything solid
      return w.jumps.every((j: any) => !j.airborne) && [0, 1].every((i) => (w.playerCount === 1 && i !== w.leader) || !w.underFeet(i, () => true));
    });
    const leader = () => page.evaluate(() => (window as any).game.scene.getScene('world').leader as number);
    await page.evaluate(({ x, row }) => {
      const w = (window as any).game.scene.getScene('world');
      w.twins.forEach((t: any, i: number) => t.sprite.body.reset((x + i * 2) * 64 + 32, row * 64 - 20));
      if (w.playerCount === 1) w.trail.reset({ x: x * 64 + 32, y: row * 64 - 20 }, { x: x * 64 + 32, y: row * 64 - 100 });
    }, fence);
    await page.waitForTimeout(300);

    const pad = (...pressed: number[]) => page.evaluate((on) => {
      const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: on.includes(i), value: on.includes(i) ? 1 : 0 }));
      (window as any).fakePads = [{ connected: true, axes: [0, 0, 0, 0], buttons }];
    }, pressed);
    // how far below the fence's foot (px) the feet of the twin steered that way are
    const past = (by: 'keys' | 'pad') => page.evaluate(({ row, second }) => {
      const w = (window as any).game.scene.getScene('world');
      const i = second ? 1 : w.playerCount === 2 ? 0 : w.leader;
      return w.twins[i].sprite.y + w.heights[i] - (row * 64 + 58);
    }, { row: fence.row, second: by === 'pad' });
    // twin 1 (or the leader) on the keyboard; with two players, twin 2 on a controller (12 up, 13 down, 1 is B)
    const cross = async (way: 'up' | 'down', by: 'keys' | 'pad', jump = true) => {
      const key = way === 'up' ? 'KeyW' : 'KeyS';
      const dpad = way === 'up' ? 12 : 13;
      if (by === 'keys') await page.keyboard.down(key);
      else await pad(dpad);
      // up against the wire: walking, but not getting any further
      let was = Infinity;
      await expect.poll(async () => {
        const now = await past(by);
        const still = Math.abs(now) < 60 && now === was;
        was = now;
        return still;
      }, { intervals: [250], timeout: 10_000 }).toBe(true);
      if (jump) {
        if (by === 'keys') await page.keyboard.press('Space');
        else await pad(dpad, 1);
        // walk on until well clear of the fence (a slow machine covers less ground in a set time):
        // further than the 56 px between the leader and the twin behind
        await expect.poll(async () => (await past(by)) * (way === 'down' ? 1 : -1), { timeout: 10_000 }).toBeGreaterThan(90);
      } else {
        await page.waitForTimeout(900);
      }
      if (by === 'keys') await page.keyboard.up(key);
      else await pad();
      await expect.poll(landed).toBe(true);
    };

    // One player: how high the followers are whenever they are over the wire, frame by frame
    await page.evaluate(() => {
      const g = (window as any).game;
      const w = g.scene.getScene('world');
      const rec = ((window as any).over = { twin: [] as number[], pet: [] as number[], twinPeak: 0, petPeak: 0, petUnder: 0 });
      const onWire = (x: number, y: number) => w.touches({ x: x - 16, y: y - 22, w: 32, h: 20 }, (t: number) => w.lowTiles.has(t));
      g.events.on('poststep', () => {
        const t = w.twins[1 - w.leader].sprite;
        const h = w.heights[1 - w.leader];
        rec.twinPeak = Math.max(rec.twinPeak, h);
        rec.petPeak = Math.max(rec.petPeak, w.petHop.height);
        if (onWire(t.x, t.y + h)) rec.twin.push(h);
        const pet = w.pets[w.scenario.pet].sprite;
        if (w.petFollowing && onWire(pet.x, pet.y + w.petHop.height)) rec.pet.push(w.petHop.height);
        if (w.petHop.airborne && pet.depth < w.petShadow.depth) rec.petUnder++;
      });
    });
    // the hop's highest point, and the lowest over the wire (a slow machine may draw no frame right over it)
    const hopped = async (who: 'twin' | 'pet') => {
      const { peak, low } = await page.evaluate((k) => {
        const rec = (window as any).over;
        const got = { peak: rec[`${k}Peak`] as number, low: rec[k].length ? Math.min(...rec[k]) : null };
        rec[k] = [];
        rec[`${k}Peak`] = 0;
        return got;
      }, who);
      expect(peak, `the ${who} hopped`).toBeGreaterThan(0);
      if (low !== null) expect(low, `the ${who} is in the air over the wire`).toBeGreaterThan(0);
    };

    await cross('down', 'keys', false);
    expect(await sides(), 'walking into the wire still stops them').toEqual(['out', 'out']);
    if (players === 1) {
      await cross('down', 'keys');
      await expect.poll(sides, { message: 'the twin behind comes along' }).toEqual(['in', 'in']);
      await hopped('twin');
      // the pet on its way home hops too
      await page.evaluate(() => {
        const w = (window as any).game.scene.getScene('world');
        const lead = w.twins[w.leader].sprite;
        w.pets[w.scenario.pet].sprite.setPosition(lead.x, lead.y).setVisible(true);
        w.petFollowing = true;
      });
      const before = await leader();
      await page.keyboard.press('KeyQ'); // and the other twin can lead the way back
      await expect.poll(leader).toBe(1 - before);
      await cross('up', 'keys');
      await expect.poll(sides, { message: 'and back again' }).toEqual(['out', 'out']);
      await hopped('twin');
      // walk on until the pet, further back, is over as well
      await page.keyboard.down('KeyW');
      await expect.poll(() => page.evaluate((row) => {
        const w = (window as any).game.scene.getScene('world');
        return w.pets[w.scenario.pet].sprite.y + w.petHop.height < row * 64 + 40 && !w.petHop.airborne;
      }, fence.row)).toBe(true);
      await page.keyboard.up('KeyW');
      await hopped('pet');
      expect(await page.evaluate(() => (window as any).over.petUnder), 'drawn over its own shadow').toBe(0);
    } else {
      await cross('down', 'keys');
      expect(await sides(), 'only the twin who jumped is over').toEqual(['in', 'out']);
      await cross('down', 'pad');
      expect(await sides(), 'the other one follows on her own controller').toEqual(['in', 'in']);
      await cross('up', 'keys');
      await cross('up', 'pad');
      expect(await sides()).toEqual(['out', 'out']);
    }
    expect(errors).toEqual([]);
  });
}

test('the twins walk right up to a fence and along behind it, drawn behind the boards', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } }); // away from the pet buttons
  await expect.poll(() => activeScenes(page)).toContain('hud');
  await page.waitForTimeout(1500);
  await talkThrough(page);
  await page.waitForTimeout(1000);

  // a straight run of three face-on cedar fence tiles with open ground above it; stand the
  // leader two tiles above the middle one
  const top = await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const solid = w.blockers[1];
    const fence = w.fenceTiles;
    const blocked = (x: number, y: number) => w.blockers.some((l: any) => l.getTileAt(x, y)?.collides);
    const name = (x: number, y: number) => { const t = solid.getTileAt(x, y); return t ? t.index : -1; };
    const lead = w.twins[w.leader].sprite;
    const sx = Math.floor(lead.x / 64), sy = Math.floor(lead.y / 64);
    let best: { x: number; y: number; d: number } | null = null;
    for (let y = 3; y < solid.layer.height - 1; y++) {
      for (let x = 2; x < solid.layer.width - 2; x++) {
        const i = name(x, y);
        if (!fence.has(i) || name(x - 1, y) !== i || name(x + 1, y) !== i || !w.lowTiles.has(i)) continue;
        if ([-1, 0, 1].some((dx) => blocked(x + dx, y - 1) || blocked(x + dx, y - 2))) continue;
        const d = Math.abs(x - sx) + Math.abs(y - sy);
        if (!best || d < best.d) best = { x, y, d };
      }
    }
    w.twins[1 - w.leader].sprite.setPosition(best!.x * 64 + 32, (best!.y - 3) * 64);
    lead.body.reset(best!.x * 64 + 32, (best!.y - 2) * 64 + 40);
    return best!.y * 64; // top edge of the fence tile
  });
  const leader = () => page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const s = w.twins[w.leader].sprite;
    const fenceImg = w.children.list.find((o: any) => o.type === 'Image' && o.texture?.key === 'tiles' && Math.abs(o.y + 32 - s.y) < 64 && Math.abs(o.x + 32 - s.x) < 40);
    return { x: s.x as number, y: s.y as number, depth: s.depth as number, fenceDepth: fenceImg?.depth as number | undefined };
  });

  // walking down into the fence from behind: the feet get well into its tile, behind the boards
  await page.keyboard.down('ArrowDown');
  await page.waitForTimeout(1000);
  await page.keyboard.up('ArrowDown');
  const behind = await leader();
  expect(behind.y).toBeGreaterThan(top + 32); // the old whole-tile block stopped the feet at `top`
  expect(behind.y).toBeLessThan(top + 64); // but not through it
  expect(behind.fenceDepth).toBeDefined();
  expect(behind.depth).toBeLessThan(behind.fenceDepth!); // drawn under the boards

  // walking along behind it, pressed against it: slides sideways without catching
  await page.keyboard.down('ArrowDown');
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(350);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('ArrowDown');
  const along = await leader();
  expect(along.x).toBeGreaterThan(behind.x + 40);
  expect(along.y).toBeCloseTo(behind.y, 0);

  // a house (or other solid tile) at the end of a fence run still blocks from the fence's walkable side
  const edge = await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const solid = w.blockers[1];
    const solidAt = (x: number, y: number) => { const t = solid.getTileAt(x, y); return t?.collides && !w.fenceTiles.has(t.index); };
    for (let y = 1; y < solid.layer.height - 1; y++) {
      for (let x = 1; x < solid.layer.width - 2; x++) {
        const t = solid.getTileAt(x, y);
        if (!t || !w.fenceTiles.has(t.index) || solid.getTileAt(x - 1, y)?.index !== t.index || !solidAt(x + 1, y) || w.blockers.some((l: any) => l.getTileAt(x, y - 1)?.collides)) continue;
        w.twins[w.leader].sprite.body.reset(x * 64 + 12, y * 64 + 44);
        return { right: (x + 1) * 64 }; // the fence's upper part is open: stood there, left of the house
      }
    }
    return null;
  });
  expect(edge).not.toBeNull();
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(600);
  await page.keyboard.up('ArrowRight');
  const body = await page.evaluate(() => { const w = (window as any).game.scene.getScene('world'); return w.twins[w.leader].sprite.body.right as number; });
  expect(body).toBeLessThanOrEqual(edge!.right + 1);
  expect(errors).toEqual([]);
});

test('a closed gate blocks; Action opens it, and it shuts again behind the twins', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } }); // away from the pet buttons
  await expect.poll(() => activeScenes(page)).toContain('hud');
  await page.waitForTimeout(1500);
  await talkThrough(page);
  await page.waitForTimeout(1000);

  // stand just below the nearest gate across the screen
  const gate = await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const lead = w.twins[w.leader].sprite;
    let best: { cx: number; cy: number; d: number } | null = null;
    for (const { gate: g } of w.gates) {
      if (g.side) continue;
      const d = Math.hypot(g.cx - lead.x, g.cy - lead.y);
      if (!best || d < best.d) best = { cx: g.cx, cy: g.cy, d };
    }
    lead.body.reset(best!.cx, best!.cy + 64 + 40);
    return best!;
  });
  const leaderY = () => page.evaluate(() => { const w = (window as any).game.scene.getScene('world'); return w.twins[w.leader].sprite.y; });
  const gateOpen = () => page.evaluate(([x, y]) => (window as any).game.scene.getScene('world').gates.find((e: any) => e.gate.cx === x && e.gate.cy === y).gate.open, [gate.cx, gate.cy]);

  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(700);
  await page.keyboard.up('ArrowUp');
  expect(await leaderY()).toBeGreaterThanOrEqual(gate.cy + 32); // stopped at the closed gate

  await page.keyboard.press('e');
  await expect.poll(gateOpen).toBe(true);
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(700);
  await page.keyboard.up('ArrowUp');
  expect(await leaderY()).toBeLessThan(gate.cy - 32); // through it

  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(1500);
  await page.keyboard.up('ArrowUp');
  await expect.poll(gateOpen, { timeout: 5_000 }).toBe(false); // swung shut once both twins were away
  expect(errors).toEqual([]);
});

for (const [presses, id, label] of [[1, 'stormy', 'Scenario 2 of 3: Stormy is lost'], [2, 'cubby', 'Scenario 3 of 3: Cubby is lost']] as const) {
  test(`the title screen picks the lost pet: ${id}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/');
    await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
    const texts = () => page.evaluate(() => (window as any).game.scene.getScene('title').children.list
      .filter((o: any) => o.type === 'Text').map((o: any) => o.text as string));
    await expect.poll(texts).toContain('Scenario 1 of 3: Lilly is lost'); // a new device starts with Lilly
    for (let i = 0; i < presses; i++) await page.keyboard.press('ArrowRight');
    await expect.poll(texts).toContain(label);
    await page.keyboard.press('Enter');
    await expect.poll(() => activeScenes(page)).toContain('world');
    expect(await page.evaluate(() => (window as any).game.scene.getScene('world').scenario.id)).toBe(id);
    await talkThrough(page);
    for (const [marker, talk, next] of STEPS) {
      await storyStep(page, marker, talk, next);
    }
    await warp(page, 'home_door');
    await page.waitForTimeout(300);
    await talkThrough(page);
    await expect.poll(() => activeScenes(page), { timeout: 10_000 }).toContain('end');
    // the next visit offers to keep exploring after this pet's story; the next pet starts a new adventure
    await page.goto('/');
    await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
    await expect.poll(texts).toContain(label);
    await expect.poll(texts).toContain('Tap to continue');
    await page.keyboard.press('ArrowRight');
    await expect.poll(texts).toContain(id === 'stormy' ? 'Scenario 3 of 3: Cubby is lost' : 'Scenario 1 of 3: Lilly is lost');
    await expect.poll(texts).toContain('Tap to start a new adventure');
    expect(errors).toEqual([]);
  });
}

test('two girls play with nothing but controllers: a Joy-Con each, then an Xbox controller', async ({ page }) => {
  test.setTimeout(180_000); // every press waits for the game to draw, which is slow in CI
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // two Joy-Cons the way Chrome reports them, joined into one controller (see src/services/pads.ts)
  await page.addInitScript(() => {
    const w = window as any;
    w.makePad = (id: string, index: number, down: number[] = [], axes = [0, 0, 0, 0]) => ({
      id, index, connected: true, axes, buttons: Array.from({ length: 22 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })),
    });
    w.fakePads = [];
    Object.defineProperty(navigator, 'getGamepads', { value: () => w.fakePads });
  });
  const PAIR = 'Joy-Con L+R (STANDARD GAMEPAD Vendor: 057e Product: 200e)';
  const XBOX = 'Xbox 360 Controller (XInput STANDARD GAMEPAD)';
  let id = PAIR;
  const hold = async (down: number[], axes = [0, 0, 0, 0]) => {
    await page.evaluate(([id, down, axes]) => ((window as any).fakePads = [(window as any).makePad(id, 0, down, axes)]), [id, down, axes] as const);
    // a few frames, however slow this machine draws them: a press shorter than a frame is never seen
    await page.evaluate(() => {
      const loop = (window as any).game.loop;
      const from = loop.frame;
      return new Promise<void>((done) => {
        const look = () => (loop.frame >= from + 2 ? done() : setTimeout(look, 10));
        look();
      });
    });
  };
  const tap = async (...down: number[]) => { await hold(down); await hold([]); };
  const world = <T>(f: string) => page.evaluate((f) => new Function('w', 'h', `return ${f}`)((window as any).game.scene.getScene('world'), (window as any).game.scene.getScene('hud')), f) as Promise<T>;

  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await hold([]);
  await tap(3); // the button printed X, which Chrome calls 3: nothing on the title screen
  await tap(2); // printed Y: two players
  await tap(1); // printed A: start
  await expect.poll(() => activeScenes(page)).toContain('world');
  expect(await world('w.playerCount')).toBe(2);
  await expect.poll(() => world('w.talking'), { timeout: 20_000 }).toBe(true); // the opening words come up a moment after the world does
  // the bottom button of either sideways Joy-Con reads on: d-pad left, or A
  const readOn = async () => {
    for (let i = 0; i < 60 && (await world('w.talking || !h.scene.isActive()')); i++) await tap(i % 2 ? 1 : 14);
    expect(await world('w.talking')).toBe(false);
  };
  await readOn();
  await warp(page, 'clue2'); // open lawn
  await page.waitForTimeout(300);

  // each Joy-Con is held sideways: pushing the left one's stick "down" is right, the right one's "down" is left
  const xs = () => world<number[]>('w.twins.map((t) => Math.round(t.sprite.x))');
  const [a0, b0] = await xs();
  await hold([], [0, 1, 0, 1]);
  await expect.poll(async () => { const [a, b] = await xs(); return a! > a0! + 40 && b! < b0! - 40; }, { timeout: 5_000 }).toBe(true);
  await hold([]);
  await readOn(); // (a clue on the lawn, if one of them walked onto it)

  // Minus opens the menu, the left stick moves in it, the bottom button picks (Map), and a side button closes the map
  await tap(8);
  expect(await world('h.menu.isOpen')).toBe(true);
  await hold([], [0, 1, 0, 0]);
  await hold([]);
  expect(await world('h.menu.selected')).toBe(1);
  await tap(14);
  await expect.poll(() => world('!!w.mapCam')).toBe(true);
  await tap(13);
  await expect.poll(() => world('!!w.mapCam')).toBe(false);
  expect(await world('w.heights[0]')).toBe(0); // and isn't a jump as well
  // L opens the map too
  await tap(4);
  await expect.poll(() => world('!!w.mapCam')).toBe(true);
  await tap(9); // Plus closes it, and doesn't open the menu
  await expect.poll(() => world('!!w.mapCam')).toBe(false);
  expect(await world('h.menu.isOpen')).toBe(false);

  // the top button of the right Joy-Con (printed Y) opens the sticker book, and the left one's closes it
  await page.evaluate(() => void (window as any).game.scene.getScene('hud').stickerButton.setVisible(true));
  await tap(2);
  await expect.poll(() => world('h.stickers.isOpen')).toBe(true);
  await tap(15);
  await expect.poll(() => world('h.stickers.isOpen')).toBe(false);

  // the batteries run out: a note says so, and goes away when the controllers are back
  await page.evaluate(() => ((window as any).fakePads = []));
  await expect.poll(() => world('h.padNote?.text ?? ""'), { timeout: 20_000 }).toContain('controller is asleep');
  await page.screenshot({ path: 'test-results/controller-asleep.png' });
  await hold([]);
  await expect.poll(() => world('!!h.padNote')).toBe(false);

  // the ending: a controller goes on too
  await page.evaluate(() => {
    const g = (window as any).game;
    g.scene.getScene('hud').scene.stop();
    g.scene.getScene('world').scene.start('end');
  });
  await expect.poll(() => activeScenes(page)).toContain('end');
  await page.waitForTimeout(3300);
  id = XBOX;
  await hold([]);
  await tap(0);
  await expect.poll(() => activeScenes(page), { timeout: 10_000 }).toContain('world');
  expect(errors).toEqual([]);
});

test('two players steer one twin each, with half the keyboard or a controller', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // games stay locked here, so Dad has his usual lines rather than the golf invite (a choice)
  await page.addInitScript(() => localStorage.setItem('twin-adventure.unlock-all', '0'));
  // a fake controller the test can press (the browser's Gamepad API can't be driven from a test)
  await page.addInitScript(() => {
    const w = window as any;
    w.fakePads = [];
    Object.defineProperty(navigator, 'getGamepads', { value: () => w.fakePads });
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.keyboard.press('2');
  await page.keyboard.press('Enter');
  await expect.poll(() => activeScenes(page)).toContain('world');
  expect(await page.evaluate(() => (window as any).game.scene.getScene('world').playerCount)).toBe(2);
  // the intro: keep pressing Space until it ends (WebKit in CI can need more presses than talkThrough's 30)
  const inTalk = () => page.evaluate(() => (window as any).game.scene.getScene('world').talking as boolean);
  await talkThrough(page);
  for (let i = 0; i < 60 && (await inTalk()); i++) {
    await page.keyboard.press('Space');
    await page.waitForTimeout(100);
  }
  expect(await inTalk()).toBe(false);
  await warp(page, 'clue2'); // open lawn
  await page.waitForTimeout(300);

  const xs = () => page.evaluate(() => (window as any).game.scene.getScene('world').twins.map((t: any) => Math.round(t.sprite.x)) as number[]);
  let [a0, b0] = await xs();
  // player 1 walks right with D while player 2 walks left with the left arrow
  // hold the keys until both have walked a little way: a slow machine draws fewer frames in a set time,
  // so waiting a fixed half second made this test depend on the runner's speed
  await page.keyboard.down('KeyD');
  await page.keyboard.down('ArrowLeft');
  await expect.poll(async () => { const [a, b] = await xs(); return a! > a0! + 40 && b! < b0! - 40; }, { timeout: 5_000 }).toBe(true);
  await page.keyboard.up('KeyD');
  await page.keyboard.up('ArrowLeft');
  let [a1, b1] = await xs();
  expect(a1!).toBeGreaterThan(a0! + 40);
  expect(b1!).toBeLessThan(b0! - 40);

  // a lone controller is player 2's (player 1 has WASD or touch): its d-pad walks Madison back right; Amelia stays put
  await page.waitForTimeout(200); // let the last frame of walking finish (WebKit can be a frame behind the keyup)
  [a0, b0] = await xs();
  await page.evaluate(() => {
    const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: i === 15, value: i === 15 ? 1 : 0 }));
    (window as any).fakePads = [{ connected: true, axes: [0, 0, 0, 0], buttons }];
  });
  await expect.poll(async () => (await xs())[1]! > b0! + 40, { timeout: 5_000 }).toBe(true);
  await page.evaluate(() => ((window as any).fakePads = []));
  [a1, b1] = await xs();
  expect(b1!).toBeGreaterThan(b0! + 40);
  expect(Math.abs(a1! - a0!)).toBeLessThan(4);

  // each twin jumps on their own player's key: Right Shift is Madison's
  await page.evaluate(() => {
    const w = window as any;
    w.peaks = [0, 0];
    w.game.events.on('poststep', () => {
      const h = w.game.scene.getScene('world').heights;
      w.peaks = [Math.max(w.peaks[0], h[0]), Math.max(w.peaks[1], h[1])];
    });
  });
  await page.keyboard.press('ShiftRight');
  await expect.poll(() => page.evaluate(() => (window as any).peaks[1]), { timeout: 3_000 }).toBeGreaterThan(0);
  expect(await page.evaluate(() => (window as any).peaks[0])).toBe(0);
  await page.waitForTimeout(800); // land

  // the iPad's touch stick still steers player 1, so touch alone never leaves nobody to move
  [a0, b0] = await xs();
  const box = (await page.locator('canvas').boundingBox())!;
  const sy = box.y + box.height * 0.7;
  await page.mouse.move(box.x + box.width * 0.2, sy);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.2 - 60, sy, { steps: 5 });
  await expect.poll(async () => (await xs())[0]! < a0! - 40, { timeout: 5_000 }).toBe(true);
  await page.mouse.up();
  [a1, b1] = await xs();
  expect(a1!).toBeLessThan(a0! - 40);
  expect(Math.abs(b1! - b0!)).toBeLessThan(4);

  // the A press that closes a conversation doesn't open it again straight away
  const talking = () => page.evaluate(() => (window as any).game.scene.getScene('world').talking as boolean);
  const tapA = async () => {
    await page.evaluate(() => {
      const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: i === 0, value: i === 0 ? 1 : 0 }));
      (window as any).fakePads = [{ connected: true, axes: [0, 0, 0, 0], buttons }];
    });
    await page.waitForTimeout(120);
    await page.evaluate(() => ((window as any).fakePads = [{ connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }]));
    await page.waitForTimeout(120);
  };
  await warp(page, 'parent');
  // plug the controller in first: a button already down when a controller appears isn't a press
  await page.evaluate(() => ((window as any).fakePads = [{ connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }]));
  await page.waitForTimeout(300);
  await tapA();
  expect(await talking()).toBe(true);
  for (let i = 0; i < 30 && (await talking()); i++) await tapA();
  expect(await talking()).toBe(false);
  await page.waitForTimeout(300);
  expect(await talking()).toBe(false);
  await page.evaluate(() => ((window as any).fakePads = []));
  await warp(page, 'clue2');
  await page.waitForTimeout(300);

  // the A that picks Resume in the pause menu doesn't also start a conversation
  await warp(page, 'parent');
  await page.evaluate(() => ((window as any).fakePads = [{ connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }]));
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await expect.poll(() => activeScenes(page)).not.toContain('world');
  await tapA(); // Resume is the first item
  await expect.poll(() => activeScenes(page)).toContain('world');
  await page.waitForTimeout(300);
  expect(await talking()).toBe(false);
  await page.evaluate(() => ((window as any).fakePads = []));
  await warp(page, 'clue2');
  await page.waitForTimeout(300);

  // a key let go while the pause menu is open doesn't keep walking after the game resumes
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(100);
  await page.keyboard.press('Escape');
  await expect.poll(() => activeScenes(page)).not.toContain('world');
  await page.keyboard.up('KeyD');
  await page.keyboard.press('Escape');
  await expect.poll(() => activeScenes(page)).toContain('world');
  await page.waitForTimeout(100);
  [a0] = await xs();
  await page.waitForTimeout(400);
  [a1] = await xs();
  expect(Math.abs(a1! - a0!)).toBeLessThan(4);
  expect(errors).toEqual([]);
});

test('the twins can talk to the goats and horses over the pasture fence', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } });
  await expect.poll(() => activeScenes(page)).toContain('world');
  await page.waitForTimeout(800);
  await talkThrough(page); // intro with the parents
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking), { timeout: 10_000 }).toBe(false);

  for (const kind of ['goat', 'horse']) {
    // stand the leading twin right next to one of the animals (the test skips the walk there)
    const said = await page.evaluate((kind) => {
      const w = (window as any).game.scene.getScene('world');
      const herd = w.herd;
      const a = herd.animals.find((x: any) => x.key.startsWith(kind));
      // the herd wanders at random: put this animal on its own, the others at the far side
      const { x, y, width, height } = herd.area;
      for (const o of herd.animals) {
        const at = o === a ? { x: x + 70, y: y + height / 2 } : { x: x + width - 80, y: y + 80 };
        o.state = { ...o.state, ...at, tx: at.x, ty: at.y, mode: 'graze', wait: 60_000 };
      }
      // outside the fence (inside the pasture, Action at a horse saddles it up instead)
      const t = w.twins[w.leader].sprite;
      t.body.reset(x - 24, a.state.y - w.heights[w.leader]);
      w.tryInteract(w.leader);
      return w.talking;
    }, kind);
    expect(said, kind).toBe(true);
    await page.waitForTimeout(300);
    const speaker = await page.evaluate(() => (window as any).game.scene.getScene('hud').speaker.text);
    expect(speaker).toBe(kind === 'goat' ? 'Goat' : 'Horse');
    if (kind === 'goat') await page.screenshot({ path: 'test-results/talk-goat.png' });
    await talkThrough(page);
    await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking), { timeout: 10_000 }).toBe(false);
  }
  expect(errors).toEqual([]);
});

test('the little library opens, a book can be read page by page, and it closes again', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const libraryOpen = () => page.evaluate(() => (window as any).game.scene.getScene('hud').library.isOpen as boolean);
  const view = () => page.evaluate(() => (window as any).game.scene.getScene('hud').library.library.view);
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } }); // away from the pet buttons
  await expect.poll(() => activeScenes(page)).toContain('hud');
  await page.waitForTimeout(1500);
  await talkThrough(page);
  await page.waitForTimeout(1000);

  // stand the leader close behind the library box, where only the foot of its post stops them
  const placed = await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const lib = w.library;
    if (!lib) return false;
    const tx = Math.floor(lib.x / 64), ty = Math.floor(lib.y / 64) - 1; // the box's bottom tile
    if (w.blockers.some((l: any) => l.getTileAt(tx, ty - 1)?.collides)) return false;
    w.twins[w.leader].sprite.body.reset(tx * 64 + 32, ty * 64 - 40);
    return true;
  });
  expect(placed).toBe(true);
  const leader = () => page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const s = w.twins[w.leader].sprite;
    const i = w.fencePictures.filter((f: any) => Math.floor(f.x / 64) === Math.floor(w.library.x / 64) && f.y >= w.library.y - 128 && f.y < w.library.y);
    return { up: w.library.y - s.y, depth: s.depth as number, box: i.map((f: any) => f.depth as number) as number[] };
  });
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking), { timeout: 10_000 }).toBe(false);
  await page.keyboard.down('ArrowDown');
  await expect.poll(async () => (await leader()).up, { timeout: 5_000 }).toBeLessThan(32); // well inside the box's own tile
  await page.waitForTimeout(400);
  await page.keyboard.up('ArrowDown');
  const behind = await leader();
  expect(behind.up).toBeGreaterThan(8); // stopped by the post
  expect(behind.box.length).toBe(2);
  for (const d of behind.box) expect(d).toBeGreaterThan(behind.depth); // the whole library draws over her
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking), { timeout: 10_000 }).toBe(false);
  await expect(async () => {
    await page.keyboard.press('e');
    await expect.poll(libraryOpen, { timeout: 2_000 }).toBe(true);
  }).toPass({ timeout: 10_000 });
  expect(await view()).toEqual({ kind: 'shelf' }); // the E that opened it didn't also pick a book
  expect(await page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(true);

  // more than four books: walking the highlight off the first shelf shows the next one
  const shelf = () => page.evaluate(() => (window as any).game.scene.getScene('hud').library.library.shelf as number);
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await expect.poll(shelf).toBe(1);
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
  await expect.poll(shelf).toBe(0);
  await page.keyboard.press('Enter');
  await expect.poll(view).toEqual({ kind: 'book', book: 0, page: 0 });
  await page.keyboard.press('ArrowRight');
  await expect.poll(view).toEqual({ kind: 'book', book: 0, page: 1 });
  await page.keyboard.press('ArrowLeft');
  await expect.poll(view).toEqual({ kind: 'book', book: 0, page: 0 });
  await page.keyboard.press('Escape'); // back to the shelf
  await expect.poll(view).toEqual({ kind: 'shelf' });

  // reading to the very end wins the prize, and the book's gold star is saved for next visit
  const hudTweens = () => page.evaluate(() => (window as any).game.scene.getScene('hud').tweens.getTweens().length as number);
  const tweensBefore = await hudTweens();
  await page.keyboard.press('Enter');
  const pages = await page.evaluate(() => (window as any).game.scene.getScene('hud').library.library.books[0].pages.length as number);
  for (let i = 0; i < pages; i++) await page.keyboard.press('ArrowRight');
  await expect.poll(view).toEqual({ kind: 'prize', book: 0, newStar: true, trophy: false });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('twin-adventure.books-read') ?? '[]'))).toContain(
    await page.evaluate(() => (window as any).game.scene.getScene('hud').library.library.books[0].id),
  );
  expect(await hudTweens()).toBeGreaterThan(tweensBefore); // the confetti is falling
  await page.keyboard.press('Enter'); // back to the shelf, where the star is
  await expect.poll(view).toEqual({ kind: 'shelf' });
  // and its endless tweens were stopped (Phaser drops stopped tweens from its list on the next frame, so wait for one)
  await expect.poll(hudTweens).toBeLessThanOrEqual(tweensBefore);
  await page.keyboard.press('Escape'); // and back to the game, without opening the pause menu
  await expect.poll(libraryOpen).toBe(false);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(false);
  expect(await page.evaluate(() => (window as any).game.scene.getScene('hud').menu.isOpen)).toBe(false);
  expect(errors).toEqual([]);
});

test('the basketball court: Action on the court starts the game, a shot flies, and Done hands the game back', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const hoops = () => page.evaluate(() => {
    const h = (window as any).game.scene.getScene('hud').hoops;
    return { open: h.isOpen as boolean, phase: h.game?.phase as string | undefined, left: h.game?.shotsLeft as number | undefined };
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } }); // away from the pet buttons
  await expect.poll(() => activeScenes(page)).toContain('hud');
  await page.waitForTimeout(1500);
  await talkThrough(page);
  await page.waitForTimeout(1000);

  // stand the leader on the court, under the hoop
  const placed = await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const c = w.court;
    if (!c) return false;
    const blocked = (x: number, y: number) => w.blockers.some((l: any) => l.getTileAt(x, y)?.collides);
    const spot = [2, 3, 1].map((dy) => [c.hoop.x, c.top + dy]).find(([x, y]) => !blocked(x!, y!))!;
    w.twins[w.leader].sprite.body.reset(spot[0]! * 64 + 32, spot[1]! * 64 + 40);
    return true;
  });
  expect(placed).toBe(true);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking), { timeout: 10_000 }).toBe(false);
  await expect(async () => {
    await page.keyboard.press('e');
    await expect.poll(async () => (await hoops()).open, { timeout: 2_000 }).toBe(true);
  }).toPass({ timeout: 10_000 });
  expect(await hoops()).toEqual({ open: true, phase: 'aim', left: 5 }); // the E that opened it didn't also shoot
  expect(await page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(true);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/hoops-aim.png' });

  await page.keyboard.press('Space');
  await expect.poll(async () => (await hoops()).left).toBe(4);
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/hoops-flying.png' });
  await expect.poll(async () => (await hoops()).phase, { timeout: 5_000 }).toBe('aim'); // ready for the next shot, from the next spot

  // every shot moves the shooter and the green; the last ball is gold and worth two points
  const court = () => page.evaluate(() => {
    const h = (window as any).game.scene.getScene('hud').hoops;
    return { spot: h.game.spot as number, x: h.shooter.x as number, y: h.shooter.y as number, gold: h.ball.fillColor === 0xffc93c, score: h.game.scores[0] as number };
  });
  const seen: string[] = [];
  for (let spot = 1; spot < 5; spot++) {
    await expect.poll(async () => ({ ...(await hoops()), spot: (await court()).spot }), { timeout: 8_000 }).toMatchObject({ phase: 'aim', spot });
    const c = await court();
    seen.push(`${c.x},${c.y}`);
    expect(c.gold).toBe(spot === 4);
    await page.waitForTimeout(150);
    await page.screenshot({ path: `test-results/hoops-spot-${spot}.png` });
    if (spot < 4) await page.keyboard.press('Space');
  }
  expect(new Set(seen).size).toBe(4);
  const before = (await court()).score;
  await page.evaluate(() => { // stop the arrow right in the green
    const h = (window as any).game.scene.getScene('hud').hoops;
    h.marker.x = h.meter.left + 0.8 * h.meter.width;
    h.press('shoot');
  });
  expect((await court()).score).toBe(before + 2);
  await endButtons(page, 'hoops');
  await page.keyboard.press('Enter'); // Play again: back to the first spot
  await expect.poll(async () => (await court()).spot).toBe(0);

  await page.keyboard.press('Escape'); // Done: back to the game, without opening the pause menu
  await expect.poll(async () => (await hoops()).open).toBe(false);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(false);
  expect(await page.evaluate(() => (window as any).game.scene.getScene('hud').menu.isOpen)).toBe(false);

  // leaving in the middle of a shot (the shooter mid-hop, the ball in the air) is fine too
  await page.waitForTimeout(100);
  await expect(async () => {
    await page.keyboard.press('e');
    await expect.poll(async () => (await hoops()).open, { timeout: 2_000 }).toBe(true);
  }).toPass({ timeout: 10_000 });
  await page.waitForTimeout(100);
  await page.keyboard.press('Space');
  await page.waitForTimeout(60);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await hoops()).open).toBe(false);
  await page.waitForTimeout(1500); // long enough for any leftover tween or timer to fire
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(false);
  expect(await page.evaluate(() => (window as any).game.scene.getScene('hud').menu.isOpen)).toBe(false);
  expect(errors).toEqual([]);
});

// every minigame with an end panel, in two halves to keep each test short (the drone's photo wall is in its own test)
for (const games of [
  [['hoops', 'hoops-close'], ['archery', 'archery-close'], ['ride', 'horse-ride-close'], ['golf', 'golf-close'], ['topgolf', 'topgolf-close']],
  [['chase', 'bird-chase-close'], ['fishing', 'fishing-close'], ['lava', 'lava-close'], ['pancakes', 'pancakes-close'], ['snowball', 'snowball-close'], ['garden', 'garden-close'], ['catTree', 'cat-tree-close']],
] as [string, string][][]) {
test(`when a minigame ends, either player picks "Play again" or "Done" with keys or a controller: ${games.map(([g]) => g).join(', ')}`, async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const w = window as any;
    w.pad = (pressed: number[] = [], x = 0) => ({
      connected: true, axes: [x, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: 0 })),
    });
    w.fakePads = [w.pad(), w.pad()];
    Object.defineProperty(navigator, 'getGamepads', { value: () => w.fakePads });
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.keyboard.press('2');
  await page.keyboard.press('Enter');
  await expect.poll(() => activeScenes(page)).toContain('hud');
  await page.waitForTimeout(500);
  await expect(async () => {
    await page.keyboard.press('Space');
    expect(await page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(false);
  }).toPass({ timeout: 25_000, intervals: [80] });

  /** Hold a controller (0 or 1) this way for a few frames. */
  const pad = async (n: number, pressed: number[], x = 0) => {
    await page.evaluate(([n, pressed, x]) => { (window as any).fakePads[n as number] = (window as any).pad(pressed, x); }, [n, pressed, x] as const);
    await page.waitForTimeout(100);
  };
  const isOpen = (game: string) => page.evaluate((g) => (window as any).game.scene.getScene('hud')[g].isOpen as boolean, game);
  /** Open a minigame and skip to its end panel. */
  const finish = async (game: string, closed: string) => {
    await page.evaluate(([g, closed]) => {
      const hud = (window as any).game.scene.getScene('hud');
      if (!hud[g!].isOpen) hud.openGame(hud[g!], closed, 0);
      (hud[g!].game ?? hud[g!].course).phase = 'over';
      hud[g!].showEnd();
    }, [game, closed]);
  };

  for (const [game, closed] of games) {
    // the snowball fight only offers another round while there is snow
    if (game === 'snowball') await page.evaluate(() => (window as any).game.scene.getScene('hud').menu.handlers.setLook('snow', true));
    const at = (n: number | undefined) => expect.poll(() => picked(page, game), { message: game }).toBe(n);
    await finish(game, closed);
    // presses left over from the game pick nothing
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    await at(0);
    await endButtons(page, game);
    const last = await page.evaluate((g) => (window as any).game.scene.getScene('hud')[g].choices.buttons.length - 1, game);
    for (let i = 0; i < last; i++) await page.keyboard.press('d'); // player 1's half of the keyboard
    await at(last);
    await page.screenshot({ path: `test-results/end-${game}.png` });
    for (let i = 0; i < last; i++) await page.keyboard.press('ArrowLeft'); // player 2's
    await at(0);
    for (const n of [0, 1]) {
      await pad(n, [], 0.9); // the stick, held over: one step
      await at(1);
      await pad(n, []);
      await pad(n, [14]); // the d-pad
      await at(0);
      await pad(n, []);
    }

    // the first button plays again, and the panel is gone
    await page.keyboard.press('Enter');
    await at(undefined);
    expect(await isOpen(game), game).toBe(true);

    // and the last one is Done, with player 2's controller
    await finish(game, closed);
    await endButtons(page, game);
    for (let i = 0; i < last; i++) {
      await pad(1, [15]);
      await pad(1, []);
    }
    await at(last);
    await pad(1, [0]);
    await expect.poll(() => isOpen(game), { message: game }).toBe(false);
    await pad(1, []);
  }

  // a stick still held over from the game does nothing until it is let go
  await pad(0, [], 1);
  await finish(...games[0]!);
  await endButtons(page, games[0]![0]);
  await page.waitForTimeout(200);
  expect(await picked(page, games[0]![0])).toBe(0);
  await pad(0, []);
  await pad(0, [], 1);
  expect(await picked(page, games[0]![0])).toBe(1);
  await pad(0, []);
  await page.keyboard.press('Escape');
  await expect.poll(() => isOpen(games[0]![0])).toBe(false);
  expect(errors).toEqual([]);
});
}

/** A new two-player game with the "Easy, Medium or Hard?" card turned on, and what the tests about it need. */
async function levelGame(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('twin-adventure.level-card', 'on');
    const w = window as any;
    w.pad = (pressed: number[] = [], x = 0) => ({
      connected: true, axes: [x, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: 0 })),
    });
    w.fakePads = [w.pad(), w.pad()];
    Object.defineProperty(navigator, 'getGamepads', { value: () => w.fakePads });
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.keyboard.press('2');
  await page.keyboard.press('Enter');
  await expect.poll(() => activeScenes(page)).toContain('hud');
  await expect(async () => {
    await page.keyboard.press('Space');
    expect(await page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(false);
  }).toPass({ timeout: 25_000, intervals: [80] });

  const look = (game: string) => page.evaluate((g) => {
    const hud = (window as any).game.scene.getScene('hud');
    return { card: hud.levels.isOpen as boolean, picked: hud.levels.choices?.picked as number | undefined, open: hud[g].isOpen as boolean, level: hud[g].game?.difficulty as string | undefined };
  }, game);
  const start = async (event: string, extra?: string) => {
    await page.evaluate(([event, extra]) => (window as any).game.scene.getScene('world').startMinigame(event, 0, extra), [event, extra]);
    await settled();
  };
  /** The card ignores presses for a moment. */
  const settled = () => expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('hud').levels.choices?.choice.age ?? 0)).toBeGreaterThan(300);
  const walking = () => expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking as boolean)).toBe(false);
  const pad = async (n: number, pressed: number[], x = 0) => {
    await page.evaluate(([n, pressed, x]) => { (window as any).fakePads[n as number] = (window as any).pad(pressed, x); }, [n, pressed, x] as const);
    await page.waitForTimeout(100);
  };
  /** Tap this far (points) from the middle of the screen. */
  const tap = async (x: number, y: number) => {
    const at = await page.evaluate(([x, y]) => {
      const hud = (window as any).game.scene.getScene('hud');
      const r = document.querySelector('canvas')!.getBoundingClientRect();
      return { x: r.left + r.width * (0.5 + (x! * 2) / hud.scale.width), y: r.top + r.height * (0.5 + (y! * 2) / hud.scale.height) };
    }, [x, y]);
    await page.mouse.click(at.x, at.y);
  };
  return { errors, look, start, settled, walking, pad, tap };
}

test('a tap only does what it was meant for: at the end of a game, on an answer, and on Snap', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('twin-adventure.text-speed', 'instant'));
  const { errors, tap, walking } = await levelGame(page);
  await page.evaluate(() => localStorage.setItem('twin-adventure.level-card', 'off'));
  const hud = <T,>(f: (h: any) => T) => page.evaluate(`(${f})(window.game.scene.getScene('hud'))`) as Promise<T>;

  // a game ends while a girl is still tapping: a tap where "Done" appears does nothing for a moment
  await page.evaluate(() => {
    const h = (window as any).game.scene.getScene('hud');
    h.openGame(h.hoops, 'hoops-close', 0);
    h.hoops.game.phase = 'over';
    h.hoops.showEnd();
    h.hoops.choices.choice.age = -300; // (a slow machine takes a while to tap)
  });
  await tap(130, 20);
  await page.waitForTimeout(200);
  expect(await hud((h) => h.hoops.isOpen && !!h.hoops.choices)).toBe(true);
  await endButtons(page, 'hoops');
  await tap(130, 20);
  await expect.poll(() => hud((h) => h.hoops.isOpen)).toBe(false);
  await walking();

  // the tap that picks an answer doesn't also skip the reply
  await page.evaluate(() => (window as any).game.scene.getScene('world').talk('q_pancakes_invite'));
  await expect(async () => {
    await page.keyboard.press('Space');
    expect(await hud((h) => h.choiceButtons.length)).toBe(2);
  }).toPass({ timeout: 10_000 });
  const later = await page.evaluate(() => {
    const h = (window as any).game.scene.getScene('hud');
    const b = h.choiceButtons[1];
    const r = document.querySelector('canvas')!.getBoundingClientRect();
    return { x: r.left + (r.width * b.x * 2) / h.scale.width, y: r.top + (r.height * b.y * 2) / h.scale.height };
  });
  await page.mouse.move(later.x, later.y);
  await expect(async () => { // (new buttons take a frame before they can be tapped, which is long on a slow machine)
    if (await hud((h) => h.choiceButtons.length)) await page.mouse.click(later.x, later.y);
    await page.waitForTimeout(300);
    expect(await hud((h) => h.choiceButtons.length)).toBe(0);
  }).toPass({ timeout: 10_000 });
  await page.waitForTimeout(200);
  expect(await hud((h) => (h.inDialogue ? h.body.text : 'over'))).toContain('hungry');
  await page.keyboard.press('Space');
  await walking();

  // the drone flies toward a held finger, and holding Snap afterwards doesn't pull it over there
  await page.evaluate(() => (window as any).game.scene.getScene('world').flyDrone(0));
  await expect.poll(() => hud((h) => h.drone.game.phase), { timeout: 10_000 }).toBe('flying');
  const spots = await page.evaluate(() => {
    const h = (window as any).game.scene.getScene('hud');
    const r = document.querySelector('canvas')!.getBoundingClientRect();
    const b = h.drone.shutter;
    return { snap: { x: r.left + (r.width * b.x * 2) / h.scale.width, y: r.top + (r.height * b.y * 2) / h.scale.height }, sky: { x: r.left + r.width * 0.5, y: r.top + r.height * 0.3 } };
  });
  await page.mouse.move(spots.sky.x, spots.sky.y);
  await page.mouse.down();
  await expect.poll(() => hud((h) => h.drone.steer().y)).toBeLessThan(0);
  await page.mouse.up();
  await expect.poll(() => hud((h) => h.drone.steer().y)).toBe(0);
  await page.mouse.move(spots.snap.x, spots.snap.y);
  await page.mouse.down();
  await expect.poll(() => hud((h) => h.input.activePointer.isDown)).toBe(true);
  expect(await hud((h) => h.drone.steer())).toEqual({ x: 0, y: 0 });
  await page.mouse.up();
  await page.keyboard.press('Escape');
  await walking();
  expect(errors).toEqual([]);
});

test('opened with the iPad upright and then turned, the title screen shows everything and keeps what was picked', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.keyboard.press('ArrowRight'); // Stormy
  await page.keyboard.press('2'); // two players
  /** The title's words, with whether each one is on the screen. */
  const words = () => page.evaluate(() => {
    const t = (window as any).game.scene.getScene('title');
    const all = t.children.list.flatMap((o: any) => (o.type === 'Container' ? o.list : [o])).filter((o: any) => o.type === 'Text');
    return Object.fromEntries(all.map((o: any) => {
      const b = o.getBounds();
      return [o.text, b.left >= 0 && b.top >= 0 && b.right <= t.scale.width / 2 && b.bottom <= t.scale.height / 2];
    })) as Record<string, boolean>;
  });
  await expect.poll(words).toMatchObject({ 'Scenario 2 of 3: Stormy is lost': true, '2 players': true });
  await page.setViewportSize({ width: 1180, height: 820 });
  await expect.poll(words).toMatchObject({ 'Scenario 2 of 3: Stormy is lost': true, '2 players': true, 'Tap to start': true, Olivia: true });
  await page.keyboard.press('Enter');
  await expect.poll(() => activeScenes(page)).toContain('world');
  expect(await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    return [w.scenario.id, w.playerCount];
  })).toEqual(['stormy', 2]);
  expect(errors).toEqual([]);
});

test('the title screen is stretched smoothly to the screen, for the faces, and the map pixel by pixel', async ({ page }) => {
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  const stretch = () => page.evaluate(() => (window as any).game.canvas.style.imageRendering as string);
  await expect.poll(stretch).toBe('auto');
  await page.setViewportSize({ width: 1000, height: 700 }); // the title is drawn again
  await page.waitForTimeout(500);
  expect(await stretch()).toBe('auto');
  await page.keyboard.press('Enter');
  await expect.poll(() => activeScenes(page)).toContain('hud');
  expect(await stretch()).toBe('pixelated');
});

test('starting with another pet asks before it replaces the saved adventure, by touch, keys and controller', async ({ page }) => {
  test.setTimeout(120_000); // three visits
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const SAVE = 'twin-adventure.save';
  await page.addInitScript(([key]) => {
    localStorage.setItem(key!, JSON.stringify({ version: 1, scenario: 'lilly', quests: { lost_pet: { state: 'active', step: 'find_clue2' } } }));
    const w = window as any;
    w.fakePads = [];
    Object.defineProperty(navigator, 'getGamepads', { value: () => w.fakePads });
  }, [SAVE]);
  /** Open the title screen with Lilly's adventure saved. */
  const open = async () => {
    await page.goto('/');
    await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  };
  /** The question: is it on the screen, which answer is picked, and do presses count yet? */
  const asking = () => page.evaluate(() => {
    const a = (window as any).game.scene.getScene('title').asking;
    return a ? { picked: a.picked, ready: a.choice.ready } : undefined;
  });
  const chosen = () => page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    return w.quest ? [w.scenario.id, w.stage] : undefined;
  });
  /** Click a place on the title screen, in its own points, from the middle of the top. */
  const click = async (dx: number, y: number) => {
    const at = await page.evaluate(([dx, y]) => {
      const { canvas, scale } = (window as any).game;
      const b = canvas.getBoundingClientRect();
      return { x: b.left + b.width / 2 + dx! * 2 * b.width / scale.width, y: b.top + y! * 2 * b.height / scale.height };
    }, [dx, y]);
    await page.mouse.click(at.x, at.y);
  };

  // touch: pick Stormy (the middle button), miss the pet buttons by a little, then tap to start
  await open();
  await click(0, 192);
  await click(62, 192); // between two pet buttons
  await page.waitForTimeout(200);
  expect(await asking()).toBeUndefined();
  await click(90, 300);
  await expect.poll(asking).toMatchObject({ picked: 0 });
  await click(91, 192); // too soon
  await expect.poll(asking).toMatchObject({ ready: true });
  await click(90, 300); // a second tap in the same place answers nothing
  await page.waitForTimeout(200);
  expect(await asking()).toMatchObject({ picked: 0 });
  expect(await activeScenes(page)).toEqual(['title']);
  await page.screenshot({ path: 'test-results/title-ask.png' });
  await click(91, 192); // "Start a new one"
  await expect.poll(() => activeScenes(page)).toContain('world');
  await expect.poll(chosen).toEqual(['stormy', 'intro']);

  // keys: pressing the start key again and again keeps the saved adventure
  await open();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  await expect.poll(asking).toMatchObject({ picked: 0 });
  await page.keyboard.press('Space'); // too soon
  await expect.poll(asking).toMatchObject({ ready: true });
  await page.keyboard.press('Space');
  await expect.poll(() => activeScenes(page)).toContain('world');
  await expect.poll(chosen).toEqual(['lilly', 'find_clue2']);

  // a controller: right, A, then right and A for a new one
  await open();
  const press = async (down: number[], x = 0) => {
    for (const on of [true, false]) {
      await page.evaluate(([down, x]) => {
        (window as any).fakePads = [{
          id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [x, 0, 0, 0],
          buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: (down as number[]).includes(i), value: 0 })),
        }];
      }, on ? [down, x] : [[], 0]);
      // a few frames: a press shorter than a frame is never seen
      await page.evaluate(() => {
        const loop = (window as any).game.loop;
        const from = loop.frame;
        return new Promise<void>((done) => {
          const look = () => (loop.frame >= from + 2 ? done() : setTimeout(look, 10));
          look();
        });
      });
    }
  };
  await press([]); // (what is held when a controller first shows up doesn't count)
  await press([], 1);
  await press([0]);
  await expect.poll(asking).toMatchObject({ picked: 0, ready: true });
  await press([], 1);
  await expect.poll(asking).toMatchObject({ picked: 1 });
  await press([9]); // Start answers too
  await expect.poll(() => activeScenes(page)).toContain('world');
  await expect.poll(chosen).toEqual(['stormy', 'intro']);

  // the saved adventure's own pet just carries on
  await open();
  await page.keyboard.press('Enter');
  await expect.poll(() => activeScenes(page)).toContain('world');
  await expect.poll(chosen).toEqual(['lilly', 'find_clue2']);
  expect(errors).toEqual([]);
});

test('the joystick is let go when the game goes into the background', async ({ page }) => {
  const { errors } = await levelGame(page);
  const box = (await page.locator('canvas').boundingBox())!;
  const at = { x: box.x + box.width * 0.2, y: box.y + box.height * 0.75 };
  const held = () => page.evaluate(() => !!(window as any).game.scene.getScene('hud').stick);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 40, at.y, { steps: 3 });
  await expect.poll(held).toBe(true);
  await page.evaluate(() => (window as any).game.events.emit('hidden')); // (the finger is never reported as lifted)
  await expect.poll(held).toBe(false);
  await page.evaluate(() => (window as any).game.events.emit('visible'));
  await page.mouse.up();
  expect(errors).toEqual([]);
});

test('Easy, Medium or Hard: the card before a game works by touch, keys and controllers, is remembered, and "Level" changes it after a round', async ({ page }) => {
  const { errors, look, start, settled, walking, pad, tap } = await levelGame(page);

  // keys: medium is picked at first; one to the left is easy
  await start('hoops-open');
  expect(await look('hoops')).toMatchObject({ card: true, picked: 1, open: false });
  await page.screenshot({ path: 'test-results/level-card.png' });
  await page.keyboard.press('a');
  await page.keyboard.press('Space');
  await expect.poll(() => look('hoops')).toMatchObject({ card: false, open: true, level: 'easy' });
  expect(await page.evaluate(() => (window as any).game.scene.getScene('hud').hoops.game.phase)).toBe('aim'); // the press that picked isn't a shot

  // after a round, "Level" asks again: going back keeps the panel, picking plays the next round on it
  await page.evaluate(() => {
    const { hoops } = (window as any).game.scene.getScene('hud');
    Object.assign(hoops.game, { scores: [3, 2], phase: 'over' });
    hoops.showEnd();
  });
  await endButtons(page, 'hoops');
  await page.screenshot({ path: 'test-results/level-end.png' });
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await settled();
  expect(await look('hoops')).toMatchObject({ card: true, picked: 0, open: true });
  await page.keyboard.press('Escape');
  await expect.poll(() => look('hoops')).toMatchObject({ card: false, open: true });
  expect(await picked(page, 'hoops')).toBe(1);
  await page.keyboard.press('Enter');
  await settled();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect.poll(() => look('hoops')).toMatchObject({ card: false, open: true, level: 'hard' });
  expect(await picked(page, 'hoops')).toBeUndefined();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('twin-adventure.bests')!))).toEqual({ 'hoops-easy': { 0: 3, 1: 2 } });
  await page.keyboard.press('Escape');
  await walking();

  // a controller: going back hands the game to the twins again, and the other girl can pick too
  await start('archery-open');
  await pad(0, [1]);
  await pad(0, []);
  await expect.poll(() => look('archery')).toMatchObject({ card: false, open: false });
  await walking();
  await start('archery-open');
  await pad(1, [], 0.9);
  await pad(1, []);
  await pad(1, [0]);
  await pad(1, []);
  await expect.poll(() => look('archery')).toMatchObject({ card: false, open: true, level: 'hard' });
  await page.keyboard.press('Escape');
  await walking();

  // touch: Back, and then Easy
  await start('horse-ride-open', 'horse2');
  await tap(0, 92);
  await expect.poll(() => look('ride')).toMatchObject({ card: false, open: false });
  await walking();
  await start('horse-ride-open', 'horse2');
  await tap(-170, -28);
  await expect.poll(() => look('ride')).toMatchObject({ card: false, open: true, level: 'easy' });
  await page.keyboard.press('Escape');
  await walking();

  // golf has no levels and starts at once
  await page.evaluate(() => (window as any).game.scene.getScene('world').startMinigame('golf-open', 0));
  await expect.poll(() => look('golf')).toMatchObject({ card: false, open: true });
  await page.keyboard.press('Escape');
  await walking();

  // a reload remembers each game's own
  await page.reload();
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.keyboard.press('Enter');
  await expect.poll(() => activeScenes(page)).toContain('hud');
  await walking();
  for (const [event, n] of [['hoops-open', 2], ['archery-open', 2], ['horse-ride-open', 0], ['fishing-open', 1]] as const) {
    await start(event, event === 'horse-ride-open' ? 'horse' : undefined);
    expect((await look('hoops')).picked, event).toBe(n);
    await page.keyboard.press('Escape');
    await walking();
  }
  expect(errors).toEqual([]);
});

// every level of the other games starts and runs, in two halves to keep each test short (the drone needs the map to fly over)
for (const games of [
  [['chase', 'bird-chase-open', 'bird'], ['fishing', 'fishing-open'], ['pancakes', 'pancakes-open']],
  [['lava', 'lava-open'], ['snowball', 'snowball-open'], ['drone', ''], ['catTree', 'cat-tree-open'], ['topgolf', 'topgolf-open']],
] as [string, string, string?][][]) {
test(`Easy, Medium or Hard, all three: ${games.map(([g]) => g).join(', ')}`, async ({ page }) => {
  const { errors, look, start, settled, walking, tap } = await levelGame(page);
  for (const [game, event, extra] of games) {
    for (const [i, level] of ['easy', 'medium', 'hard'].entries()) {
      if (event) await start(event, extra);
      else {
        await page.evaluate(() => (window as any).game.scene.getScene('world').flyDrone(0));
        await settled();
      }
      await tap((i - 1) * 170, -28);
      await expect.poll(() => look(game), { message: game }).toMatchObject({ card: false, open: true, level });
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `test-results/level-${game}-${level}.png` });
      await page.keyboard.press('Escape');
      await walking();
    }
  }
  expect(errors).toEqual([]);
});
}

test('Easy, Medium or Hard in strawberry tag and the cat tree: the level comes before who to be, and the paws are the bumps it allows', async ({ page }) => {
  const { errors, look, start, settled, walking, tap } = await levelGame(page);
  await start('garden-open');
  await tap(170, -28);
  await expect.poll(() => look('garden')).toMatchObject({ card: false, open: true });
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  await expect.poll(() => look('garden')).toMatchObject({ level: 'hard' });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/level-garden-hard.png' });
  await page.keyboard.press('Escape');
  await walking();
  await start('cat-tree-open');
  await tap(170, -28);
  const paws = () => page.evaluate(() => (window as any).game.scene.getScene('hud').catTree.paws.length as number);
  await expect.poll(() => look('catTree')).toMatchObject({ open: true, level: 'hard' });
  expect(await paws()).toBe(7); // hard, for two
  await page.evaluate(() => {
    const { catTree } = (window as any).game.scene.getScene('hud');
    Object.assign(catTree.game, { phase: 'over' });
    catTree.showEnd();
  });
  await endButtons(page, 'catTree');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await settled();
  await tap(-170, -28);
  await expect.poll(() => look('catTree')).toMatchObject({ card: false, open: true, level: 'easy' });
  expect(await paws()).toBe(12);
  await page.keyboard.press('Escape');
  await walking();
  expect(errors).toEqual([]);
});

test('archery in the field: Action at the target starts the game, an arrow sticks, and Done hands the game back', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const archery = () => page.evaluate(() => {
    const a = (window as any).game.scene.getScene('hud').archery;
    return { open: a.isOpen as boolean, phase: a.game?.phase as string | undefined, left: a.game?.arrowsLeft as number | undefined };
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } }); // away from the pet buttons
  await expect.poll(() => activeScenes(page)).toContain('hud');
  await page.waitForTimeout(1500);
  await talkThrough(page);
  await page.waitForTimeout(1000);

  // stand the leader just in front of the target
  const placed = await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const t = w.archeryTarget;
    if (!t) return false;
    w.twins[w.leader].sprite.body.reset(t.x, t.y + 70);
    return true;
  });
  expect(placed).toBe(true);
  // only the stand's foot blocks walking (the twins can walk behind the target)
  const foot = await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const b = w.children.list.find((o: any) => o.texture?.key === 'archery-target').body;
    return { h: b.height, bottom: b.bottom, y: w.archeryTarget.y };
  });
  expect(foot.h).toBe(18);
  expect(foot.bottom).toBeCloseTo(foot.y, 0);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking), { timeout: 10_000 }).toBe(false);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/archery-field.png' });
  await expect(async () => {
    await page.keyboard.press('e');
    await expect.poll(async () => (await archery()).open, { timeout: 2_000 }).toBe(true);
  }).toPass({ timeout: 10_000 });
  expect(await archery()).toEqual({ open: true, phase: 'aim', left: 5 }); // the E that opened it didn't also shoot
  expect(await page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(true);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/archery-aim.png' });

  await page.keyboard.press('Space');
  await expect.poll(async () => (await archery()).left).toBe(4);
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/archery-stuck.png' });
  await expect.poll(async () => (await archery()).phase, { timeout: 5_000 }).toBe('aim'); // ready for the next arrow

  await page.keyboard.press('Escape'); // Done: back to the game, without opening the pause menu
  await expect.poll(async () => (await archery()).open).toBe(false);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(false);
  expect(await page.evaluate(() => (window as any).game.scene.getScene('hud').menu.isOpen)).toBe(false);

  // leaving with an arrow in the air is fine too
  await page.waitForTimeout(100);
  await expect(async () => {
    await page.keyboard.press('e');
    await expect.poll(async () => (await archery()).open, { timeout: 2_000 }).toBe(true);
  }).toPass({ timeout: 10_000 });
  await page.waitForTimeout(100);
  await page.keyboard.press('Space');
  await page.waitForTimeout(60);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await archery()).open).toBe(false);
  await page.waitForTimeout(1500);
  expect(errors).toEqual([]);
});

test('best scores: seven minigames remember them, a better one gets a badge and confetti, and a reload keeps them', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const start = async () => {
    await page.goto('/');
    await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
    await page.keyboard.press('2');
    await page.keyboard.press('Enter');
    await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('hud');
    await page.evaluate(() => (window as any).game.scene.getScene('hud').menu.handlers.setLook('snow', true)); // for the snowball fight
  };
  await start();

  /** End a round of a game with this result (its rules' own fields), and read the words on the panel, and how much confetti fell. */
  const end = (game: string, closed: string, result: object, runners?: object[]) => page.evaluate(([game, closed, result, runners]) => {
    const w = (window as any).game.scene.getScene('world');
    const hud = (window as any).game.scene.getScene('hud');
    const m = hud[game as string];
    if (!m.isOpen) hud.openGame(m, closed, 0, undefined, undefined, game === 'drone' ? { start: { x: w.deck.x, y: w.deck.y }, width: w.physics.world.bounds.width, height: w.physics.world.bounds.height, subjects: w.droneSubjects } : undefined);
    const g = m.game;
    Object.assign(g, result, { phase: 'over' });
    if (runners) g.runners.forEach((r: any, i: number) => Object.assign(r, (runners as object[])[i]));
    if (game === 'drone') g.photos = new Map(g.list.map((s: any) => [s.id, (result as any).each]));
    if (game === 'drone') m.showWall();
    else m.showEnd();
    const panel = (game === 'drone' ? m.wall : m.endPanel).list as any[];
    const words = (list: any[]): string[] => list.flatMap((o) => (o.type === 'Text' ? [o.text] : o.list ? words(o.list) : []));
    const said = words(panel);
    return {
      best: said.find((t) => t.startsWith('Best so far')), news: said.find((t) => t.includes('★ New')),
      confetti: Math.max(0, ...panel.map((o) => (o.list && o.list.every((c: any) => c.type === 'Rectangle') ? o.list.length : 0))),
    };
  }, [game, closed, result, runners] as const);
  const again = (game: string) => page.evaluate((game) => {
    const m = (window as any).game.scene.getScene('hud')[game];
    if (game === 'drone') m.flyAgain(); // (this one's button and the next one's ignore the first moment)
    else if (game === 'lava') m.playAgain();
    else m.choices.buttons[0].run();
  }, game);
  const close = (game: string) => page.evaluate((game) => (window as any).game.scene.getScene('hud')[game].close(), game);

  const rounds: [string, string, object, object, string, object[]?, object[]?][] = [
    ['hoops', 'hoops-close', { scores: [2, 3] }, { scores: [3, 1] }, 'Amelia 3 points   ·   Madison 3 points'],
    ['archery', 'archery-close', { scores: [20, 30] }, { scores: [22, 30] }, 'Amelia 22 points   ·   Madison 30 points'],
    ['ride', 'horse-ride-close', { scores: [4, 5] }, { scores: [6, 5] }, 'Amelia 6 apples   ·   Madison 5 apples'],
    ['chase', 'bird-chase-close', { scores: [4, 5] }, { scores: [6, 5] }, 'Amelia 6 stars   ·   Madison 5 stars'],
    ['lava', 'lava-close', {}, {}, 'Amelia 30.0 seconds   ·   Madison 40.0 seconds', [{ finishedAt: 31_000 }, { finishedAt: 40_000 }], [{ finishedAt: 30_000 }, { finishedAt: undefined }]],
    ['snowball', 'snowball-close', { hats: 3 }, { hats: 5 }, '5 snowy hats'],
    ['drone', 'drone-close', { each: 1 }, { each: 2 }, '10 stars'],
  ];
  for (const [game, closed, first, better, line, run1, run2] of rounds) {
    expect((await end(game, closed, first, run1)).news, game).toBeUndefined(); // a first score beats nothing
    await again(game);
    const r = await end(game, closed, better, run2);
    expect(r.best, game).toBe(`Best so far: ${line}`);
    expect(r.news, game).toBe(game === 'snowball' || game === 'drone' ? '★ New team best! ★' : '★ New best, Amelia! ★');
    expect(r.confetti, game).toBeGreaterThan(20);
    await page.waitForTimeout(1300);
    await page.screenshot({ path: `test-results/best-${game}.png` });
    await close(game); // while the confetti is still falling
  }
  await page.waitForTimeout(500);

  // Done pressed after the last shot, before the end panel is up, still counts
  await page.evaluate(() => {
    const hud = (window as any).game.scene.getScene('hud');
    hud.openGame(hud.archery, 'archery-close', 0);
    Object.assign(hud.archery.game, { scores: [40, 30], turn: 1, arrowsLeft: 0, phase: 'flying' });
    hud.archery.close();
    hud.openGame(hud.lava, 'lava-close', 0);
    hud.lava.game.runners[1].finishedAt = 25_000;
    hud.lava.game.phase = 'over';
    hud.lava.close();
    // but leaving in the middle doesn't
    hud.openGame(hud.hoops, 'hoops-close', 0);
    hud.hoops.game.scores = [5, 5];
    hud.hoops.close();
  });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('twin-adventure.bests')!))).toMatchObject({
    archery: { 0: 40, 1: 30 }, lava: { 0: 30_000, 1: 25_000 }, hoops: { 0: 3, 1: 3 },
  });

  // they are still there next time, and a worse round changes nothing
  await start();
  const r = await end('hoops', 'hoops-close', { scores: [1, 1] });
  expect(r).toEqual({ best: 'Best so far: Amelia 3 points   ·   Madison 3 points', news: undefined, confetti: 0 });
  expect(errors).toEqual([]);
});

test('the trampoline in the neighbor\'s backyard: the twins hop on it, and timed jumps bounce higher and higher', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } }); // away from the pet buttons
  await expect.poll(() => activeScenes(page)).toContain('hud');
  await page.waitForTimeout(1500);
  await talkThrough(page);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking), { timeout: 10_000 }).toBe(false);

  // stand the leader's feet (its physics body) in the middle of the mat
  const placed = await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const m = w.trampoline;
    if (!m) return false;
    const s = w.twins[w.leader].sprite;
    s.body.reset(m.x, m.y - (s.body.center.y - s.y));
    // record the highest point and the highest bounce on every frame (a slow browser can miss them between polls)
    w.peak = { h: 0, level: 0 };
    w.game.events.on('poststep', () => {
      w.peak.h = Math.max(w.peak.h, w.jumpHeight);
      w.peak.level = Math.max(w.peak.level, w.bounceLevel);
    });
    return true;
  });
  expect(placed).toBe(true);
  const peak = () => page.evaluate(() => (window as any).game.scene.getScene('world').peak as { h: number; level: number });
  const bodyY = () => page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    return w.twins[w.leader].sprite.body.y as number;
  });
  // standing on the mat, the twins hop by themselves
  await expect.poll(async () => (await peak()).h, { timeout: 3_000 }).toBeGreaterThan(4);
  expect((await peak()).level).toBe(0);
  await page.waitForTimeout(300);
  expect(await playing(page)).toContain('music-stroll'); // little hops keep the exploring music
  // where the feet are once the twin is hopping (a slow browser may still be settling the placement before)
  const y0 = await bodyY();
  await page.screenshot({ path: 'test-results/trampoline-hop.png' });

  // pressing Space over and over lands a press in every bounce's timing window: up and up
  await expect(async () => {
    for (let k = 0; k < 10; k++) {
      await page.keyboard.press('Space');
      await page.waitForTimeout(90);
    }
    expect((await peak()).level).toBeGreaterThanOrEqual(3);
  }).toPass({ timeout: 20_000 });
  // the peak is read from frames, so give the higher bounce a moment to reach its top
  await expect.poll(async () => (await peak()).h, { timeout: 3_000 }).toBeGreaterThan(90);
  await page.screenshot({ path: 'test-results/trampoline-high.png' });
  expect(await bodyY()).toBeCloseTo(y0, 0); // the feet never left the ground: only the picture goes up
  await expect.poll(() => playing(page)).toEqual(['music-trampoline']);

  // off the trampoline, the bouncing stops
  await page.evaluate(() => (window as any).game.scene.getScene('world').debugWarp('home_door'));
  // the bounce in the air comes down (a height of 0 alone could be the instant between two bounces)
  await expect.poll(() => page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    return w.bounces[w.leader].airborne as boolean;
  }), { timeout: 3_000 }).toBe(false);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').jumpHeight), { timeout: 3_000 }).toBe(0);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => (window as any).game.scene.getScene('world').jumpHeight)).toBe(0);
  await expect.poll(() => playing(page)).toEqual(['music-stroll']);
  expect(errors).toEqual([]);
});

test('horse ride: Action at a horse inside the pasture saddles up, the horse hops, and Done hands the game back', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const ride = () => page.evaluate(() => {
    const r = (window as any).game.scene.getScene('hud').ride;
    return { open: r.isOpen as boolean, phase: r.game?.phase as string | undefined, x: r.game?.x as number | undefined, hopMs: r.game?.hopMs as number | undefined };
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } });
  await expect.poll(() => activeScenes(page)).toContain('hud');
  await page.waitForTimeout(1500);
  await talkThrough(page);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking), { timeout: 10_000 }).toBe(false);

  // stand the leader inside the pasture, next to a horse (the test skips the walk through the gate)
  await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const herd = w.herd;
    const { x, y, width, height } = herd.area;
    // the grey horse (not the first one in the herd), so the test sees the ride uses the horse saddled
    const horse = herd.animals.find((a: any) => a.key === 'horse2');
    for (const o of herd.animals) {
      const at = o === horse ? { x: x + width / 2, y: y + height / 2 } : { x: x + width - 70, y: y + 70 };
      o.state = { ...o.state, ...at, tx: at.x, ty: at.y, mode: 'graze', wait: 60_000 };
    }
    w.twins[w.leader].sprite.body.reset(x + width / 2 - 70, y + height / 2 - w.heights[w.leader]);
  });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as any).game.scene.getScene('world').rideHint.visible)).toBe(true);
  await page.screenshot({ path: 'test-results/ride-pasture.png' });
  await expect(async () => {
    await page.keyboard.press('e');
    await expect.poll(async () => (await ride()).open, { timeout: 2_000 }).toBe(true);
  }).toPass({ timeout: 10_000 });
  expect((await ride()).phase).toBe('riding');
  expect((await ride()).hopMs).toBe(-1); // the E that saddled up didn't also hop
  // riding the horse that was saddled
  expect(await page.evaluate(() => (window as any).game.scene.getScene('hud').ride.horse.texture.key)).toBe('horse2');
  expect(await page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(true);
  await expect.poll(async () => (await ride()).x!).toBeGreaterThan(100); // trotting along on its own
  await page.keyboard.press('Space');
  await expect.poll(async () => (await ride()).hopMs!).toBeGreaterThan(0);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/ride-hop.png' });

  await page.keyboard.press('Escape'); // Done: back to the game, without opening the pause menu
  await expect.poll(async () => (await ride()).open).toBe(false);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(false);
  expect(await page.evaluate(() => (window as any).game.scene.getScene('hud').menu.isOpen)).toBe(false);
  await page.waitForTimeout(500);
  expect(errors).toEqual([]);
});

test('the twins hop on their bikes at home, ride faster than walking, and hop off', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } }); // away from the pet buttons
  await expect.poll(() => activeScenes(page)).toContain('hud');
  await page.waitForTimeout(1500);
  await talkThrough(page);
  await page.waitForTimeout(1000);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking), { timeout: 10_000 }).toBe(false);

  const riders = () => page.evaluate(() => (window as any).game.scene.getScene('world').bikes.riders.map((r: number | undefined) => r ?? -1) as number[]);
  expect(await page.evaluate(() => (window as any).game.scene.getScene('world').bikeSprites.length)).toBe(2);
  // stand the leader beside the leader's own bike, then press Action (E)
  await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const b = w.bikeSprites[w.leader];
    w.twins[w.leader].sprite.body.reset(b.x - 30, b.y);
  });
  await page.waitForTimeout(200);
  await expect(async () => {
    await page.keyboard.press('e');
    await expect.poll(riders, { timeout: 2_000 }).toEqual([0, 1]); // with one player both twins ride, each their own
  }).toPass({ timeout: 10_000 });

  // riding is faster than walking (WALK_SPEED is 240 px a second)
  await page.keyboard.down('ArrowDown');
  await page.waitForTimeout(200);
  const speed = await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    return w.twins[w.leader].sprite.body.velocity.length();
  });
  await page.keyboard.up('ArrowDown');
  expect(speed).toBeGreaterThan(300);

  await page.waitForTimeout(300);
  // ride up to a friend and hop off: the next Action talks to her, it doesn't hop back on the bike
  // (by Mom or Dad, Action on a bike asks them for a family ride instead: see the next test)
  await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const friend = w.npcs.find((n: any) => n.id === 'friend1').ch.sprite;
    w.twins[w.leader].sprite.body.reset(friend.x + 70, friend.y);
  });
  await page.waitForTimeout(200);
  await page.keyboard.press('e');
  await expect.poll(riders).toEqual([-1, -1]);
  await page.waitForTimeout(200);
  await page.keyboard.press('e');
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(true);
  expect(await riders()).toEqual([-1, -1]);
  expect(errors).toEqual([]);
});

test('neighbors walk the sidewalks, and one stops to chat when a twin talks to them', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } }); // away from the pet buttons
  await expect.poll(() => activeScenes(page)).toContain('hud');
  await page.waitForTimeout(1500);
  await talkThrough(page);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking), { timeout: 10_000 }).toBe(false);

  const walkers = () => page.evaluate(() =>
    (window as any).game.scene.getScene('world').neighbors.walkers.map((w: any) => ({ key: w.key, x: w.sprite.x, y: w.sprite.y })) as { key: string; x: number; y: number }[]);
  const start = await walkers();
  expect(start.map((w) => w.key)).toEqual(['dog_walker', 'mail_carrier', 'jogger']);
  // the jogger never stands still for long
  await expect.poll(async () => {
    const now = (await walkers())[2]!;
    return Math.hypot(now.x - start[2]!.x, now.y - start[2]!.y);
  }, { timeout: 8_000 }).toBeGreaterThan(64);

  // put the leader next to the mail carrier and press Action: they stop and chat
  await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const n = w.neighbors.walkers[1].sprite;
    const s = w.twins[w.leader].sprite;
    s.body.reset(n.x + 60, n.y - (s.body.center.y - s.y));
  });
  await page.waitForTimeout(100);
  await page.keyboard.press('e');
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('hud').speaker.text), { timeout: 5_000 }).toBe('Mail carrier');
  // however long the conversation stays open, the mail carrier stays put
  const stopped = (await walkers())[1]!;
  await page.waitForTimeout(7000);
  const still = (await walkers())[1]!;
  expect([still.x, still.y]).toEqual([stopped.x, stopped.y]);
  await page.screenshot({ path: 'test-results/neighbor-chat.png' });
  await talkThrough(page);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking), { timeout: 10_000 }).toBe(false);
  // and walks on once it is over (move the twin away so nobody is in the way)
  await page.evaluate(() => (window as any).game.scene.getScene('world').debugWarp('home_door'));
  await expect.poll(async () => {
    const now = (await walkers())[1]!;
    return Math.hypot(now.x - stopped.x, now.y - stopped.y);
  }, { timeout: 15_000 }).toBeGreaterThan(32);
  expect(errors).toEqual([]);
});

test('cars drive by, stop for a twin in the road, are solid, and drive on when the way is clear', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.removeItem('twin-adventure.traffic'));
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } }); // away from the pet buttons
  await expect.poll(() => activeScenes(page)).toContain('hud');
  await page.waitForTimeout(1500);
  await talkThrough(page);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking), { timeout: 10_000 }).toBe(false);

  // stand in the middle of the narrow street south of home and send a car
  await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const at = { x: 100.5 * 64, y: 130 * 64 };
    for (const t of w.twins) t.sprite.body.reset(at.x, at.y);
    w.trail.reset(at);
    w.cars.traffic.clear();
    w.cars.traffic.next = 1000;
  });
  const car = () => page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const c = w.cars.traffic.cars[0];
    const b = w.twins[w.leader].sprite.body;
    return c && { id: c.id, x: c.pose.x, y: c.pose.y, speed: c.speed, waited: c.waited, twin: { x: b.center.x, y: b.center.y } };
  }) as Promise<{ id: number; x: number; y: number; speed: number; waited: number; twin: { x: number; y: number } } | undefined>;
  // it comes, stops short of her and waits
  await expect.poll(async () => (await car())?.waited ?? 0, { timeout: 30_000 }).toBeGreaterThan(500);
  const waiting = (await car())!;
  expect(waiting.speed).toBe(0);
  expect(Math.abs(waiting.y - waiting.twin.y)).toBeGreaterThan(80);
  await page.screenshot({ path: 'test-results/car-waits.png' });
  // she walks right up to it and bumps into it, like a parked car
  await page.keyboard.down(waiting.y < waiting.twin.y ? 'ArrowUp' : 'ArrowDown');
  // until she gets no further (a slow machine covers less ground in a set time)
  let was = Infinity;
  await expect.poll(async () => {
    const { y, twin } = (await car())!;
    const gap = Math.abs(y - twin.y);
    const still = gap < 80 && gap === was;
    was = gap;
    return still;
  }, { intervals: [250], timeout: 10_000 }).toBe(true);
  await page.waitForTimeout(700); // and she keeps pushing, with her twin close behind: still no way through
  const bumped = (await car())!;
  expect(bumped.id).toBe(waiting.id);
  expect(bumped.y).toBe(waiting.y);
  expect(Math.abs(bumped.y - bumped.twin.y)).toBeGreaterThanOrEqual(35);
  expect(Math.abs(bumped.y - bumped.twin.y)).toBeLessThan(60);
  await page.keyboard.up(waiting.y < waiting.twin.y ? 'ArrowUp' : 'ArrowDown');
  // once she is on the grass, it drives on
  await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const at = { x: 104 * 64, y: 130 * 64 };
    for (const t of w.twins) t.sprite.body.reset(at.x, at.y);
    w.trail.reset(at);
  });
  await expect.poll(async () => {
    const c = await car();
    return !c || c.id !== waiting.id || Math.abs(c.y - waiting.y) > 200;
  }, { timeout: 15_000 }).toBe(true);
  expect(errors).toEqual([]);
});

test('a family bike ride: on bikes, Action by Dad sets Mom and Dad off on their bikes, and they wait for the twins', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } }); // away from the pet buttons
  await expect.poll(() => activeScenes(page)).toContain('hud');
  await page.waitForTimeout(1500);
  await talkThrough(page);
  await page.waitForTimeout(1000);
  const world = 'window.game.scene.getScene("world")';
  const talking = () => page.evaluate(`${world}.talking`);
  await expect.poll(talking, { timeout: 10_000 }).toBe(false);

  // on the bikes...
  await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const b = w.bikeSprites[w.leader];
    w.twins[w.leader].sprite.body.reset(b.x - 30, b.y);
  });
  await page.waitForTimeout(200);
  await expect(async () => {
    await page.keyboard.press('e');
    await expect.poll(() => page.evaluate(`${world}.bikes.riding(${world}.leader)`), { timeout: 2_000 }).toBe(true);
  }).toPass({ timeout: 10_000 });

  // ...ride up to Dad and press Action: he and Mom come along
  const dadAt = () => page.evaluate(() => {
    const s = (window as any).game.scene.getScene('world').npcs.find((n: any) => n.id === 'parent').ch.sprite;
    return { x: s.x as number, y: s.y as number };
  });
  const home = await dadAt();
  await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const dad = w.npcs.find((n: any) => n.id === 'parent').ch.sprite;
    w.twins[w.leader].sprite.body.reset(dad.x + 70, dad.y);
  });
  await page.waitForTimeout(200);
  await page.keyboard.press('e');
  await expect.poll(talking).toBe(true);
  await talkThrough(page);
  await expect.poll(() => page.evaluate(`!!${world}.familyRide`)).toBe(true);
  await expect.poll(() => playing(page)).toEqual(['music-family-ride']);
  expect(await page.evaluate(`${world}.bikes.riding(${world}.leader)`)).toBe(true); // asking didn't hop them off

  // the twins stay close (moved along with Dad every frame): he rides off along the route
  await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    w.game.events.on('poststep', () => {
      if (!w.keepUp) return;
      const dad = w.npcs.find((n: any) => n.id === 'parent').ch.sprite;
      w.twins[w.leader].sprite.body.reset(dad.x - 60, dad.y);
    });
    w.keepUp = true;
  });
  await expect.poll(async () => {
    const d = await dadAt();
    return Math.hypot(d.x - home.x, d.y - home.y);
  }, { timeout: 10_000 }).toBeGreaterThan(300);
  const next = await page.evaluate(`${world}.familyRide.next`);
  expect(next).toBeGreaterThan(0);

  // left far behind, Dad waits
  await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    w.keepUp = false;
    w.twins[w.leader].sprite.body.reset(w.twins[w.leader].sprite.x - 900, w.twins[w.leader].sprite.y);
  });
  await page.waitForTimeout(300);
  const waiting = await dadAt();
  await page.waitForTimeout(700);
  expect(await dadAt()).toEqual(waiting);

  // getting off the bike ends the ride: Mom and Dad go home instead of waiting out on the street,
  // standing there again (their bodies back on)
  await page.keyboard.press('e');
  await expect.poll(() => page.evaluate(`${world}.bikes.riding(${world}.leader)`)).toBe(false);
  expect(await page.evaluate(`${world}.familyRide`)).toBeUndefined();
  await expect.poll(() => playing(page)).toEqual(['music-stroll']);
  expect(await dadAt()).toEqual(home);
  expect(await page.evaluate(`${world}.npcs.find((n) => n.id === 'parent').ch.sprite.body.enable`)).toBe(true);

  // a story scene where the parents speak (here, talking to Dad's knot) brings them home from a ride first
  await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    w.askedForRide = false;
    w.bikes.riders[0] = 0; // straight back on (and Madison too), then off on another ride
    w.bikes.riders[1] = 1;
    w.startFamilyRide();
    w.ride.dad.pos = { x: w.ride.dad.pos.x + 2000, y: w.ride.dad.pos.y }; // far out on the route
  });
  await page.waitForTimeout(200);
  expect(await page.evaluate(`!!${world}.familyRide`)).toBe(true);
  // finding the lost pet on the way: the ride's tune goes quiet under the fanfare, then comes back up
  const tuneVolume = () => page.evaluate(() => (window as any).game.sound.getAllPlaying().find((s: any) => s.key === 'music-family-ride')?.volume as number | undefined);
  await expect.poll(tuneVolume).toBeCloseTo(0.45);
  await page.evaluate(() => (window as any).game.scene.getScene('world').talk('reunion'));
  await expect.poll(tuneVolume).toBeCloseTo(0.08);
  await talkThrough(page);
  await expect.poll(tuneVolume, { timeout: 12_000 }).toBeCloseTo(0.45);
  await expect.poll(talking).toBe(false);
  await page.evaluate(() => (window as any).game.scene.getScene('world').talk('parent'));
  expect(await page.evaluate(`${world}.familyRide`)).toBeUndefined();
  expect(await dadAt()).toEqual(home);
  await talkThrough(page);
  expect(errors).toEqual([]);
});

test('a new adventure starts at the front door, for every lost pet and one or two players, even after walking far away', async ({ page }) => {
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  /** How far each twin stands from the front door, in tiles. */
  const fromDoor = () => page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const door = w.markers.get('home_door');
    return w.twins.map((t: any) => Math.hypot(t.sprite.x - door.x, t.sprite.y - door.y) / 64) as number[];
  });
  // each start picks the next pet, so it is a new adventure even though the one before was saved far from home
  for (const [players, pet] of [[1, 'lilly'], [2, 'stormy'], [1, 'cubby'], [2, 'lilly']] as const) {
    await page.keyboard.press(String(players));
    const another = pet !== 'lilly' || players === 2;
    if (another) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    if (another) await startNewOne(page);
    await expect.poll(() => activeScenes(page)).toContain('world');
    await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking), { timeout: 10_000 }).toBe(true);
    expect(await page.evaluate(() => (window as any).game.scene.getScene('world').scenario.id)).toBe(pet);
    for (const d of await fromDoor()) expect(d, `${pet}, ${players} player(s)`).toBeLessThan(1.5);
    await warp(page, 'friend2');
    await expect.poll(async () => (await fromDoor())[0]).toBeGreaterThan(20);
    // leaving for the title screen saves where they stand
    await page.evaluate(() => { const w = (window as any).game.scene.getScene('world'); w.save(); w.scene.start('title'); });
    await expect.poll(() => activeScenes(page)).toContain('title');
  }
});

test('the adventure is saved: a reload offers to continue where the twins were', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } });
  await expect.poll(() => activeScenes(page)).toContain('world');
  // the parents' intro starts a moment after the world appears: wait for it before talking through
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking), { timeout: 10_000 }).toBe(true);
  await talkThrough(page);
  await expect.poll(() => stage(page)).toBe('find_clue1');
  await warp(page, 'clue1');
  await page.waitForTimeout(300);
  await talkThrough(page);
  expect(await stage(page)).toBe('ask_friend1');
  await warp(page, 'clue_prints');
  await page.keyboard.press('Escape'); // the pause menu saves on opening
  await page.waitForTimeout(300);
  const where = await page.evaluate(() => {
    const s = (window as any).game.scene.getScene('world').twins[0].sprite;
    return { x: s.x, y: s.y };
  });

  await page.reload();
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  const prompt = () => page.evaluate(() => (window as any).game.scene.getScene('title').children.list
    .filter((o: any) => o.type === 'Text').map((o: any) => o.text as string));
  expect(await prompt()).toContain('Tap to continue');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } });
  await expect.poll(() => stage(page)).toBe('ask_friend1');
  const now = await page.evaluate(() => {
    const s = (window as any).game.scene.getScene('world').twins[0].sprite;
    return { x: s.x, y: s.y };
  });
  expect(Math.abs(now.x - where.x)).toBeLessThan(80);
  expect(Math.abs(now.y - where.y)).toBeLessThan(80);
  // the HUD shows the clue already found
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('hud').slots[0].alpha)).toBe(1);
  // and the next friend can be asked, as before the reload
  await warp(page, 'friend1');
  await page.waitForTimeout(300);
  await page.keyboard.press('e');
  await talkThrough(page);
  expect(await stage(page)).toBe('find_clue2');
  expect(errors).toEqual([]);
});

test('a fresh start erases everything the game keeps, here and in another open tab, and opens like the first visit', async ({ browser, baseURL }) => {
  // its own browser context, without the settings the other tests put in place on every load
  const context = await browser.newContext({ baseURL, viewport: { width: 1194, height: 834 } });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const keys = (p: Page) => p.evaluate(() => Object.keys(localStorage));
  const labels = () => page.evaluate(() => (window as any).game.scene.getScene('hud').menu.buttons.map((b: any) => b.box.list[1].text) as string[]);
  const tap = async (label: string) => {
    const at = await page.evaluate((label) => {
      const hud = (window as any).game.scene.getScene('hud');
      const b = hud.menu.buttons.find((b: any) => b.box.list[1].text === label);
      return { x: (b.box.x * 2) / hud.scale.width, y: (b.box.y * 2) / hud.scale.height };
    }, label);
    const box = (await page.locator('canvas').boundingBox())!;
    await page.mouse.click(box.x + box.width * at.x, box.y + box.height * at.y);
    await page.waitForTimeout(100);
  };
  const begin = async (p: Page) => {
    await expect.poll(() => activeScenes(p), { timeout: 20_000 }).toContain('title');
    await p.locator('canvas').click({ position: { x: 60, y: 60 } });
    await expect.poll(() => activeScenes(p), { timeout: 20_000 }).toContain('hud');
  };

  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  expect(await keys(page)).toEqual([]); // a first visit
  await page.evaluate(() => {
    const put = (k: string, v: string) => localStorage.setItem(`twin-adventure.${k}`, v);
    put('save', JSON.stringify({ version: 1, scenario: 'lilly', quests: { lost_pet: { state: 'done' }, hoops: { state: 'done' } } }));
    put('stickers', '["horse"]');
    put('unlock-all', '1');
    put('fish-book', '["queen"]');
    put('pancakes', '8');
    put('bests', '{"hoops":{"0":5}}');
    put('volume', '0.25');
    put('text-speed', 'fast');
  });
  await page.goto('/?from=elsewhere');
  await begin(page);
  // the game is open in a second tab too, in the middle of the same adventure
  const other = await context.newPage();
  await other.goto('/');
  await begin(other);
  await page.bringToFront();

  await page.keyboard.press('Escape');
  await tap('Save file');
  await tap('Fresh start');
  expect(await labels()).toEqual(['No, keep it all', 'Yes, erase it all']);
  await tap('No, keep it all');
  expect(await labels()).toContain('Download save file');
  await tap('Fresh start');
  await tap('Yes, erase it all');
  expect(await labels()).toEqual(['Erase everything', 'No, keep it all']); // traded places
  await page.keyboard.press('Enter'); // "No" is the one picked
  expect(await labels()).toContain('Download save file');
  expect(await keys(page)).toContain('twin-adventure.save');

  await tap('Fresh start');
  await tap('Yes, erase it all');
  await tap('Erase everything');
  await expect(page).toHaveURL(/\/$/);
  await expect(other).toHaveURL(/\/$/);
  for (const p of [page, other]) {
    await expect.poll(() => activeScenes(p).catch(() => []), { timeout: 20_000 }).toEqual(['title']);
  }
  await page.waitForTimeout(11_000); // longer than the 10 seconds between autosaves
  expect(await keys(page)).toEqual([]);
  // a new adventure, with nothing carried over
  await begin(page);
  await expect.poll(() => stage(page)).toBe('intro');
  await expect.poll(async () => JSON.parse(await page.evaluate(() => localStorage.getItem('twin-adventure.save') ?? '{}')).quests?.lost_pet?.state, { timeout: 15_000 }).toBe('active');
  expect(await page.evaluate(() => (window as any).game.sound.volume)).toBe(1);
  for (const k of ['stickers', 'unlock-all', 'fish-book', 'pancakes', 'bests', 'volume', 'text-speed']) {
    expect([null, '[]'], k).toContain(await page.evaluate((k) => localStorage.getItem(`twin-adventure.${k}`), k));
  }
  expect(errors).toEqual([]);
  await context.close();
});

test('golf with Dad: the course opens, a swing is two presses, and Done hands the game back', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const golf = () => page.evaluate(() => {
    const g = (window as any).game.scene.getScene('hud').golf;
    return { open: g.isOpen as boolean, phase: g.phase as string | undefined, strokes: g.course?.strokes as number | undefined };
  });
  const start = () => page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    w.startMinigame('golf-open', w.leader);
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } }); // away from the pet buttons
  await expect.poll(() => activeScenes(page)).toContain('hud');
  await page.waitForTimeout(1500);
  await talkThrough(page);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking), { timeout: 10_000 }).toBe(false);

  // the course: aim (and steer a little), then swing
  await start();
  await expect.poll(async () => (await golf()).open).toBe(true);
  expect(await golf()).toMatchObject({ open: true, phase: 'aim', strokes: 0 });
  // the sign at the first tee: the course's name under its logo
  expect(await page.evaluate(() => (window as any).game.scene.getScene('hud').golf.ground.list.map((o: any) => o.text ?? o.texture?.key))).toEqual(expect.arrayContaining(['Wildwood', 'golf-badge-48']));
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(true);
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(200);
  await page.keyboard.up('ArrowRight');
  const turned = await page.evaluate(() => {
    const g = (window as any).game.scene.getScene('hud').golf;
    return g.aim - g.course.baseAim;
  });
  expect(turned).toBeGreaterThan(0.05);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/golf-aim.png' });
  await page.keyboard.press('Space');
  await expect.poll(async () => (await golf()).phase).toBe('power');
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'test-results/golf-power.png' });
  await page.keyboard.press('Space');
  await expect.poll(async () => (await golf()).strokes).toBeGreaterThan(0);
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/golf-flight.png' });
  await expect.poll(async () => (await golf()).phase, { timeout: 6_000 }).toBe('aim'); // ready for the next swing

  await page.keyboard.press('Escape'); // Done: back to the game, without opening the pause menu
  await expect.poll(async () => (await golf()).open).toBe(false);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(false);
  expect(await page.evaluate(() => (window as any).game.scene.getScene('hud').menu.isOpen)).toBe(false);

  // leaving mid-flight is fine (the round is kept, so Dad asks whether to carry on)
  await page.waitForTimeout(100);
  await start();
  await endButtons(page, 'golf');
  await page.keyboard.press('Space');
  await page.waitForTimeout(100);
  await page.keyboard.press('Space');
  await page.waitForTimeout(300);
  await page.keyboard.press('Space');
  await page.waitForTimeout(60);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await golf()).open).toBe(false);
  await page.waitForTimeout(1500);
  expect(errors).toEqual([]);
});

test('after the lost pet is home, Olivia\'s quest opens the basketball court', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // the switch off, and a save with the lost-pet story already done
  await page.addInitScript(() => {
    localStorage.setItem('twin-adventure.unlock-all', '0');
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('twin-adventure.save', JSON.stringify({ version: 1, scenario: 'lilly', quests: { lost_pet: { state: 'done' } } }));
    }
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } });
  await expect.poll(() => stage(page)).toBe('done');
  const quest = (id: string) => page.evaluate((id) => {
    const q = (window as any).game.scene.getScene('world').quests;
    return { state: q.state(id), step: q.step(id)?.id };
  }, id);
  const knot = () => page.evaluate(() => (window as any).game.scene.getScene('hud').knot as string);
  const talking = () => page.evaluate(() => (window as any).game.scene.getScene('world').talking as boolean);
  expect(await quest('hoops')).toEqual({ state: 'available', step: undefined });

  // the court is locked: Action there only gives a hint
  await warp(page, 'court');
  await page.waitForTimeout(300);
  await page.keyboard.press('e');
  await expect.poll(talking).toBe(true);
  expect(await knot()).toBe('q_hoops_locked');
  expect(await page.evaluate(() => (window as any).game.scene.getScene('hud').minigame)).toBeFalsy();
  await talkThrough(page);

  // Olivia asks for her ball, the twins find it and bring it back
  await warp(page, 'friend3');
  await page.waitForTimeout(300);
  await page.keyboard.press('e');
  await expect.poll(knot).toBe('q_hoops_offer');
  await talkThrough(page);
  await expect.poll(() => quest('hoops')).toEqual({ state: 'active', step: 'find_ball' });
  await warp(page, 'basketball');
  await expect.poll(() => quest('hoops'), { timeout: 5_000 }).toEqual({ state: 'active', step: 'give_ball' });
  await talkThrough(page);
  await warp(page, 'friend3');
  await page.waitForTimeout(300);
  await page.keyboard.press('e');
  await expect.poll(knot).toBe('q_hoops_give_ball');
  await talkThrough(page);
  await expect.poll(() => quest('hoops')).toEqual({ state: 'done', step: undefined });

  // now Action on the court starts the game, and the quest is saved
  await warp(page, 'court');
  await page.waitForTimeout(300);
  await page.keyboard.press('e');
  await expect.poll(() => page.evaluate(() => !!(window as any).game.scene.getScene('hud').minigame)).toBe(true);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('twin-adventure.save')!).quests.hoops);
  expect(saved).toEqual({ state: 'done' });
  expect(errors).toEqual([]);
});

for (const [device, width, height] of [['phone', 844, 390], ['iPad', 1194, 834]] as const) {
  test(`golf by touch on a ${device}: touching the course only aims, "Aim it!" moves on, and then a tap swings`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const { errors } = await levelGame(page);
    const golf = () => page.evaluate(() => {
      const g = (window as any).game.scene.getScene('hud').golf;
      return { phase: g.phase as string, off: (g.aim - g.course.baseAim) as number, strokes: g.course.strokes as number };
    });
    /** Where a spot on the picture of the hole (0 to 1 each way), or one of golf's buttons, is on the page. */
    const spot = (to: [number, number] | 'swingButton' | 'steer') => page.evaluate((to) => {
      const hud = (window as any).game.scene.getScene('hud');
      const v = hud.golf.view;
      const p = to === 'steer' ? hud.golf.steer[1] : to === 'swingButton' ? hud.golf.swingButton : { x: v.x + v.w * to[0], y: v.y + v.h * to[1] };
      const r = document.querySelector('canvas')!.getBoundingClientRect();
      return { x: r.left + (r.width * p.x * 2) / hud.scale.width, y: r.top + (r.height * p.y * 2) / hud.scale.height };
    }, to);
    const touch = async (to: Parameters<typeof spot>[0]) => {
      const at = await spot(to);
      await page.touchscreen.tap(at.x, at.y);
    };
    await page.evaluate(() => (window as any).game.scene.getScene('world').startMinigame('golf-open', 0)); // golf has no level card
    await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('hud').golf.phase)).toBe('aim');

    // touches turn the aim, as many as she likes, and never start the swing
    // (the hole bends, so the aim starts off to one side: compare left with right)
    await touch([0.9, 0.4]);
    await expect.poll(async () => (await golf()).off).toBeGreaterThan(0.2);
    const right = (await golf()).off;
    await touch([0.1, 0.4]);
    await expect.poll(async () => (await golf()).off).toBeLessThan(right - 0.5);
    const left = (await golf()).off;
    // dragging turns it too (with the mouse: Playwright's touch screen only taps, and Phaser treats both alike)
    const [from, to] = [await spot([0.1, 0.4]), await spot([0.9, 0.4])];
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 5 });
    await page.mouse.up();
    await expect.poll(async () => (await golf()).off).toBeGreaterThan(left + 0.5);
    // the arrow button still turns it
    const before = (await golf()).off;
    await touch('steer');
    await expect.poll(async () => (await golf()).off).toBeGreaterThan(before);
    // a touch on the side panel, beside the buttons, does nothing
    const kept = (await golf()).off;
    await touch([1.2, 0.5]);
    await page.waitForTimeout(150);
    expect(await golf()).toMatchObject({ phase: 'aim', off: kept });
    await page.screenshot({ path: `test-results/golf-touch-${device}.png` });

    // the button keeps the aim, and then a tap anywhere swings
    await touch('swingButton');
    await expect.poll(golf).toMatchObject({ phase: 'power', off: kept });
    await page.waitForTimeout(400);
    await touch([0.5, 0.5]);
    await expect.poll(async () => (await golf()).strokes).toBeGreaterThan(0);
    // the next swing is aimed by touch too
    await expect.poll(async () => (await golf()).phase, { timeout: 8_000 }).toBe('aim');
    await touch([0.5, 0.2]);
    await page.waitForTimeout(150);
    expect((await golf()).phase).toBe('aim');
    expect(errors).toEqual([]);
  });
}

test('golf for two: the other twin watches with Dad, and big words say whose turn it is', async ({ page }) => {
  const { errors } = await levelGame(page);
  const golf = () => page.evaluate(() => {
    const g = (window as any).game.scene.getScene('hud').golf;
    return {
      phase: g.phase as string, who: g.course.who as number, words: g.word.text as string, seen: g.word.alpha > 0 as boolean,
      lean: g.golfer.angle as number, golfer: g.golfer.texture.key as string, buddy: g.buddy?.texture.key as string | undefined,
    };
  });
  await page.evaluate(() => (window as any).game.scene.getScene('world').startMinigame('golf-open', 0));
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('hud').golf.phase)).toBe('aim');
  const first = await golf();
  expect(first.buddy).toBeDefined();
  expect(first.buddy).not.toBe(first.golfer);
  // the first twin's last putt
  await page.evaluate(() => {
    const g = (window as any).game.scene.getScene('hud').golf;
    g.course.ball = { x: g.course.current.pin.x - 6, y: g.course.current.pin.y + 4 };
    g.startSwing();
    g.press('shoot');
    g.clock = g.course.targetPower * 850; // the meter fills in 850 ms
    g.press('shoot');
  });
  await expect.poll(golf, { timeout: 8_000 }).toMatchObject({ phase: 'aim', who: 1, words: "Madison's turn!", seen: true });
  await page.screenshot({ path: 'test-results/golf-second.png' });
  // they have swapped places, the golfer stands straight again after her swing, and the words go away by themselves
  expect(await golf()).toMatchObject({ golfer: first.buddy, buddy: first.golfer, lean: 0 });
  await expect.poll(async () => (await golf()).seen).toBe(false);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800); // long enough for any leftover tween to fire
  expect(errors).toEqual([]);
});

test('a round of golf: a scorecard after the hole, stop for now, and carry on later', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const state = () => page.evaluate(() => {
    const g = (window as any).game.scene.getScene('hud').golf;
    return { open: g.isOpen as boolean, panel: !!g.panel, hole: g.course?.hole as number | undefined, card: g.course?.cards[0][0] as number | undefined };
  });
  const start = () => page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    w.startMinigame('golf-open', w.leader);
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } }); // away from the pet buttons
  await expect.poll(() => activeScenes(page)).toContain('hud');
  await page.waitForTimeout(1500);
  await talkThrough(page);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking), { timeout: 10_000 }).toBe(false);

  // on the first green, one putt from the cup, swung just as the marker reaches the little flag
  await start();
  await expect.poll(async () => (await state()).open).toBe(true);
  expect(await state()).toMatchObject({ panel: false, hole: 0 });
  await page.evaluate(() => {
    const g = (window as any).game.scene.getScene('hud').golf;
    g.course.ball = { x: g.course.current.pin.x - 6, y: g.course.current.pin.y + 4 };
    g.course.strokes = 3;
    g.startSwing();
    g.press('shoot');
    g.clock = g.course.targetPower * 850; // the meter fills in 850 ms
    g.press('shoot');
  });
  await expect.poll(async () => (await state()).panel, { timeout: 8_000 }).toBe(true);
  expect(await state()).toMatchObject({ hole: 1, card: 4 });
  await page.screenshot({ path: 'test-results/golf-scorecard.png' });
  await endButtons(page, 'golf');
  await page.keyboard.press('ArrowRight'); // over to "Stop for now"
  await page.keyboard.press('Space');
  await expect.poll(async () => (await state()).open).toBe(false);

  // later: Dad asks, and Carry on goes to the second hole with the first one's score kept
  await page.waitForTimeout(300);
  await start();
  await expect.poll(async () => (await state()).panel).toBe(true);
  expect(await state()).toMatchObject({ hole: 1, card: 4 });
  await endButtons(page, 'golf');
  await page.keyboard.press('Space');
  await expect.poll(async () => (await state()).panel).toBe(false);
  expect(await state()).toMatchObject({ open: true, hole: 1, card: 4 });
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await state()).open).toBe(false);
  expect(errors).toEqual([]);
});

test("Dad's lucky golf balls: find all three, bring them back, and Dad takes the twins golfing", async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // the switch off, and a save where the story and Dad's other quests are done (he offers Lobb Golf, the drone and the cat tree right after golf)
  await page.addInitScript(() => {
    localStorage.setItem('twin-adventure.unlock-all', '0');
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('twin-adventure.save', JSON.stringify({
        version: 1, scenario: 'lilly', quests: { lost_pet: { state: 'done' }, archery: { state: 'done' }, horses: { state: 'done' }, drone: { state: 'done' }, cattree: { state: 'done' }, topgolf: { state: 'done' } },
      }));
    }
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } });
  await expect.poll(() => stage(page)).toBe('done');
  const quest = () => page.evaluate(() => {
    const q = (window as any).game.scene.getScene('world').quests;
    return { state: q.state('golf'), step: q.step('golf')?.id };
  });
  const knot = () => page.evaluate(() => (window as any).game.scene.getScene('hud').knot as string);
  const talkToDad = async () => {
    await warp(page, 'parent');
    await page.waitForTimeout(300);
    await page.keyboard.press('e');
  };
  expect(await quest()).toEqual({ state: 'available', step: undefined });

  await talkToDad();
  await expect.poll(knot).toBe('q_golf_offer');
  await talkThrough(page);
  await expect.poll(quest).toEqual({ state: 'active', step: 'find_ball1' });
  // asking Dad before the balls are back only gets a reminder
  await talkToDad();
  await expect.poll(knot).toBe('q_golf_locked');
  await talkThrough(page);
  for (const n of [1, 2, 3]) {
    await warp(page, `golf_ball${n}`);
    await expect.poll(quest, { timeout: 5_000 }).not.toEqual({ state: 'active', step: `find_ball${n}` });
    await talkThrough(page);
  }
  expect(await quest()).toEqual({ state: 'active', step: 'give_balls' });
  await talkToDad();
  await expect.poll(knot).toBe('q_golf_give_balls');
  await talkThrough(page);
  await expect.poll(quest).toEqual({ state: 'done', step: undefined });

  // now Dad invites them: the first choice is the golf course
  await talkToDad();
  await expect.poll(knot).toBe('q_golf_invite');
  await expect(async () => {
    await page.keyboard.press('Space');
    await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('hud').golf.isOpen), { timeout: 500 }).toBe(true);
  }).toPass({ timeout: 10_000 });
  expect(await page.evaluate(() => !!(window as any).game.scene.getScene('hud').golf.course)).toBe(true);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('twin-adventure.save')!).quests.golf);
  expect(saved).toEqual({ state: 'done' });
  expect(errors).toEqual([]);
});

test("Dad's Lobb Golf quest: his glove, a yes from Mom, then glowing targets, gold ones worth double, and a best score", async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // the switch off, and a save where the story, golf and Dad's other quests are done
  await page.addInitScript(() => {
    localStorage.setItem('twin-adventure.unlock-all', '0');
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('twin-adventure.save', JSON.stringify({
        version: 1, scenario: 'lilly', quests: Object.fromEntries(['lost_pet', 'archery', 'horses', 'golf', 'drone', 'cattree', 'bikes', 'pancakes', 'garden'].map((q) => [q, { state: 'done' }])),
      }));
    }
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } });
  await expect.poll(() => stage(page)).toBe('done');
  const step = () => page.evaluate(() => {
    const q = (window as any).game.scene.getScene('world').quests;
    return (q.step('topgolf')?.id ?? q.state('topgolf')) as string;
  });
  const knot = () => page.evaluate(() => (window as any).game.scene.getScene('hud').knot as string);
  const talkTo = async (who: string) => {
    await warp(page, who);
    await page.waitForTimeout(300);
    await page.keyboard.press('e');
  };
  const bay = () => page.evaluate(() => {
    const b = (window as any).game.scene.getScene('hud').topgolf;
    return { open: b.isOpen as boolean, phase: b.game?.phase as string | undefined, left: b.game?.ballsLeft as number | undefined, set: b.game?.set as number | undefined };
  });
  const pick = async (label: string) => {
    // read on until Dad asks where to go, then pick with the arrow keys
    await expect(async () => {
      await page.keyboard.press('Space');
      expect(await page.evaluate(() => (window as any).game.scene.getScene('hud').choiceButtons.length)).toBe(3);
    }).toPass({ timeout: 10_000, intervals: [100] });
    if (label === 'Lobb Golf') await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Space');
  };

  await talkTo('parent');
  await expect.poll(knot).toBe('q_topgolf_offer');
  await talkThrough(page);
  await expect.poll(step).toBe('find_glove');
  // asking for Lobb Golf too early only says what Dad still needs
  await talkTo('parent');
  await expect.poll(knot).toBe('q_golf_invite');
  await pick('Lobb Golf');
  await talkThrough(page);
  expect((await bay()).open).toBe(false);
  await warp(page, 'golf_glove');
  await expect.poll(step, { timeout: 5_000 }).toBe('ask_mom');
  await talkThrough(page);
  await talkTo('parent2');
  await expect.poll(knot).toBe('q_topgolf_ask_mom');
  await talkThrough(page);
  await expect.poll(step).toBe('tell_dad');
  await talkTo('parent');
  await expect.poll(knot).toBe('q_topgolf_tell_dad');
  await talkThrough(page);
  await expect.poll(step).toBe('done');
  await talkTo('parent');
  await expect.poll(knot).toBe('q_golf_invite');
  await pick('Lobb Golf');
  await expect(async () => {
    if (!(await bay()).open) await page.keyboard.press('Space');
    expect((await bay()).open).toBe(true);
  }).toPass({ timeout: 10_000, intervals: [100] });

  // keys: hold Right to turn, one press keeps the aim and the next swings
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/topgolf-aim.png' });
  await page.keyboard.down('ArrowRight');
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('hud').topgolf.aim + Math.PI / 2)).toBeGreaterThan(0.1);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.press('Space');
  await expect.poll(async () => (await bay()).phase).toBe('power');
  await page.waitForTimeout(400);
  await page.keyboard.press('Space');
  await expect.poll(async () => (await bay()).left).toBe(4);

  /** Wait for the next ball and hit it at a target (the gold one if there is one), straight and just hard enough. */
  const hit = async () => {
    await expect.poll(async () => (await bay()).phase, { timeout: 8_000 }).toBe('aim');
    await page.evaluate(() => {
      const b = (window as any).game.scene.getScene('hud').topgolf;
      const spots = [[-28, 45], [30, 75], [-48, 110], [52, 150], [-4, 190]];
      const [side, out] = spots[b.game.gold ?? 4]!;
      b.aim = Math.atan2(-out!, side!);
      b.press('shoot');
      b.clock = (Math.hypot(side!, out!) / 215) * 850;
      b.press('shoot');
    });
  };
  for (let i = 0; i < 4; i++) await hit();
  await expect.poll(async () => (await bay()).set, { timeout: 8_000 }).toBe(1); // the last five, with gold targets
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/topgolf-gold.png' });
  for (let i = 0; i < 5; i++) {
    await hit();
    if (i === 1) {
      await page.waitForTimeout(700);
      await page.screenshot({ path: 'test-results/topgolf-flight.png' });
    }
  }
  await endButtons(page, 'topgolf');
  await page.screenshot({ path: 'test-results/topgolf-end.png' });
  const { score, golds, bests } = await page.evaluate(() => {
    const g = (window as any).game.scene.getScene('hud').topgolf.game;
    return { score: g.scores[0] as number, golds: g.balls[0].filter((b: any) => b.gold).length as number, bests: JSON.parse(localStorage.getItem('twin-adventure.bests')!).topgolf };
  });
  expect(golds).toBe(5);
  expect(score).toBeGreaterThanOrEqual(4 * 15 + 5 * 6);
  expect(bests).toEqual({ 0: score });
  // Done hands the game back
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await bay()).open).toBe(false);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(false);
  expect(errors).toEqual([]);
});

test('Lobb Golf for two: five balls each in turn, with a controller or by touch, and leaving in the middle is fine', async ({ page }) => {
  const { errors, look, start, walking, pad, tap } = await levelGame(page);
  const bay = () => page.evaluate(() => {
    const b = (window as any).game.scene.getScene('hud').topgolf;
    return { phase: b.game?.phase as string, player: b.game?.player as number, left: b.game?.ballsLeft as number, off: (b.aim + Math.PI / 2) as number };
  });
  const tapButton = async (name: string, i?: number) => {
    const at = await page.evaluate(([name, i]) => {
      const hud = (window as any).game.scene.getScene('hud');
      const b = i === undefined ? hud.topgolf[name!] : hud.topgolf[name!][i!];
      return { x: b.x - hud.scale.width / 4, y: b.y - hud.scale.height / 4 };
    }, [name, i] as [string, number | undefined]);
    await tap(at.x, at.y);
  };
  await start('topgolf-open');
  await tap(170, -28); // Hard: small targets and wind
  await expect.poll(() => look('topgolf')).toMatchObject({ card: false, open: true, level: 'hard' });
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/topgolf-hard.png' });

  // touch: a tap on the field aims there, the big button keeps the aim, and a tap anywhere swings
  await tap(-150, 0);
  await expect.poll(async () => (await bay()).off).toBeLessThan(-0.2);
  expect((await bay()).phase).toBe('aim');
  await tapButton('swingButton');
  await expect.poll(async () => (await bay()).phase).toBe('power');
  await page.waitForTimeout(300);
  await tap(0, 0);
  await expect.poll(async () => (await bay()).left).toBe(4);
  await expect.poll(async () => (await bay()).phase, { timeout: 8_000 }).toBe('aim');
  // the arrow button turns while it is held
  const before = (await bay()).off;
  await tapButton('steerButtons', 1);
  expect((await bay()).off).toBeGreaterThan(before);

  // a controller: the stick turns the aim, A keeps it, A swings
  await pad(0, [], 1);
  await expect.poll(async () => (await bay()).off).toBeGreaterThan(before + 0.05);
  await pad(0, []);
  for (let left = 4; left > 0; left--) {
    await expect.poll(async () => (await bay()).phase, { timeout: 8_000 }).toBe('aim');
    for (const phase of ['power', 'flying']) {
      await pad(0, [0]);
      await pad(0, []);
      await expect.poll(async () => (await bay()).phase, { timeout: 8_000 }).toBe(phase);
    }
  }
  // now it is the other twin's turn, and her own controller works the same
  await expect.poll(bay, { timeout: 8_000 }).toMatchObject({ phase: 'aim', player: 1, left: 5 });
  await page.screenshot({ path: 'test-results/topgolf-second.png' });
  await pad(1, [0]);
  await pad(1, []);
  await expect.poll(async () => (await bay()).phase).toBe('power');
  await pad(1, [0]);
  await pad(1, []);
  await expect.poll(async () => (await bay()).phase).toBe('flying');
  await page.keyboard.press('Escape');
  await walking();
  await page.waitForTimeout(1500); // long enough for any leftover tween or timer to fire
  expect(await page.evaluate(() => localStorage.getItem('twin-adventure.bests'))).toBeNull(); // half a round is not a score
  expect(errors).toEqual([]);
});

test("Marge's feather quest opens the bird chase: fly as Cubby, bump a pillow softly, then be the bird", async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // the switch off, and a save where the story and Marge's library quest are done
  await page.addInitScript(() => {
    localStorage.setItem('twin-adventure.unlock-all', '0');
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('twin-adventure.save', JSON.stringify({
        version: 1, scenario: 'lilly', quests: { lost_pet: { state: 'done' }, library: { state: 'done' } },
      }));
    }
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } });
  await expect.poll(() => stage(page)).toBe('done');
  const quest = () => page.evaluate(() => {
    const q = (window as any).game.scene.getScene('world').quests;
    return { state: q.state('bird'), step: q.step('bird')?.id };
  });
  const knot = () => page.evaluate(() => (window as any).game.scene.getScene('hud').knot as string);
  const chase = () => page.evaluate(() => {
    const c = (window as any).game.scene.getScene('hud').chase;
    const g = c.game;
    return { open: c.isOpen as boolean, role: g?.role as string, phase: g?.phase as string, x: g?.x as number, vy: g?.vy as number, bumps: g?.bumps as number };
  });
  const actionAt = async (place: string) => {
    await warp(page, place);
    await page.waitForTimeout(300);
    await page.keyboard.press('e');
  };

  // before the quest Cubby only gives a hint
  await actionAt('cubby');
  await expect.poll(knot).toBe('q_bird_locked');
  await talkThrough(page);
  await page.screenshot({ path: 'test-results/bird-cubby-home.png' });

  await actionAt('friend2');
  await expect.poll(knot).toBe('q_bird_offer');
  await talkThrough(page);
  await expect.poll(quest).toEqual({ state: 'active', step: 'find_feather' });
  await warp(page, 'feather');
  await expect.poll(quest, { timeout: 5_000 }).toEqual({ state: 'active', step: 'show_cubby' });
  await page.screenshot({ path: 'test-results/bird-feather.png' });
  await talkThrough(page);
  await warp(page, 'cubby');
  await expect.poll(quest, { timeout: 5_000 }).toEqual({ state: 'done', step: undefined });
  await talkThrough(page);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking), { timeout: 10_000 }).toBe(false);

  // now Action at Cubby asks who to be; the first choice is Cubby
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/bird-ready.png' });
  await page.keyboard.press('e');
  await expect.poll(knot).toBe('q_bird_invite');
  await expect(async () => {
    await page.keyboard.press('Space');
    await expect.poll(async () => (await chase()).open, { timeout: 500 }).toBe(true);
  }).toPass({ timeout: 10_000 });
  expect(await chase()).toMatchObject({ role: 'cubby', phase: 'flying' });
  await expect.poll(async () => (await chase()).vy).toBeLessThan(0);
  await page.keyboard.press('Space');
  await expect.poll(async () => (await chase()).x).toBeGreaterThan(60); // gliding along on its own
  await page.screenshot({ path: 'test-results/bird-flying.png' });

  // stay low until a pillow stack is in the way: a soft bump, and the flight goes on
  await expect.poll(async () => (await chase()).bumps, { timeout: 30_000 }).toBeGreaterThan(0);
  const at = (await chase()).x;
  await page.screenshot({ path: 'test-results/bird-bump.png' });
  await expect.poll(async () => (await chase()).x, { timeout: 5_000 }).toBeGreaterThan(at);

  // skip ahead to the end: the bird gets away, then "Be the bird" swaps sides
  await page.evaluate(() => { (window as any).game.scene.getScene('hud').chase.game.x = 3250; });
  await expect.poll(async () => (await chase()).phase, { timeout: 5_000 }).toBe('finished');
  await page.waitForTimeout(900);
  await page.screenshot({ path: 'test-results/bird-away.png' });
  await expect.poll(async () => (await chase()).phase, { timeout: 8_000 }).toBe('over');
  await page.waitForTimeout(200);
  await page.screenshot({ path: 'test-results/bird-over.png' });
  await endButtons(page, 'chase');
  await page.keyboard.press('ArrowRight'); // from "Fly again" to "Be the bird"
  await page.keyboard.press('Space');
  await expect.poll(chase).toMatchObject({ role: 'bird', phase: 'flying' });
  await expect.poll(async () => (await chase()).x).toBeGreaterThan(250);
  await page.screenshot({ path: 'test-results/bird-as-bird.png' });

  await page.keyboard.press('Escape'); // Done: back to the game, without opening the pause menu
  await expect.poll(async () => (await chase()).open).toBe(false);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(false);
  expect(await page.evaluate(() => (window as any).game.scene.getScene('hud').menu.isOpen)).toBe(false);
  expect(errors).toEqual([]);
});

test('when the twins are stuck, someone calls on the walkie-talkie with a hint, and the game goes on', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('twin-adventure.save', JSON.stringify({ version: 1, scenario: 'lilly', quests: { lost_pet: { state: 'active', step: 'ask_friend1' } } }));
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } });
  await expect.poll(() => stage(page)).toBe('ask_friend1');
  await expect.poll(() => activeScenes(page)).toContain('hud');
  /** What the hint card says, or '' while there is none. */
  const hint = () => page.evaluate(() => {
    const card = (window as any).game.scene.getScene('hud').hint.card;
    return card ? card.list.filter((o: any) => o.type === 'Text').map((o: any) => o.text).join(': ') as string : '';
  });
  const talking = () => page.evaluate(() => (window as any).game.scene.getScene('world').talking as boolean);
  /** Pretend this much time has gone by with no progress. */
  const wait = (ms: number) => page.evaluate((ms) => { (window as any).game.scene.getScene('world').hintClock.waited += ms; }, ms);

  await page.waitForTimeout(500);
  expect(await hint()).toBe('');
  await wait(120_000);
  await expect.poll(hint).toMatch(/^Mom on the walkie-talkie: Ellie sees everything/);
  expect(await talking()).toBe(false); // nobody has to stop for it

  // the second hint says what to do
  await wait(90_000);
  await expect.poll(hint).toMatch(/Press|press Action/);

  // a conversation takes the hint away
  await warp(page, 'friend1');
  await page.waitForTimeout(300);
  await page.keyboard.press('e');
  await expect.poll(talking).toBe(true);
  expect(await hint()).toBe('');
  await talkThrough(page);
  await expect.poll(() => stage(page)).toBe('find_clue2');

  // the next step has its own hint, and a tap puts it away
  await wait(120_000);
  await expect.poll(hint).toMatch(/^Ellie on the walkie-talkie/);
  await page.waitForTimeout(500);
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * (97 / 360));
  await expect.poll(hint).toBe('');
  expect(errors).toEqual([]);
});

test('the Settings page: text shows all at once, the yellow arrow turns off, and both are remembered', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    if (localStorage.getItem('twin-adventure.save')) return; // the reload below keeps its own save
    localStorage.setItem('twin-adventure.save', JSON.stringify({ version: 1, scenario: 'lilly', quests: { lost_pet: { state: 'active', step: 'ask_friend1' } } }));
  });
  const start = async () => {
    await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
    await page.locator('canvas').click({ position: { x: 60, y: 60 } });
    await expect.poll(() => stage(page)).toBe('ask_friend1');
    await expect.poll(() => activeScenes(page)).toContain('hud');
  };
  /** Is the yellow arrow drawn this frame? (A Graphics object keeps its shapes as a list of commands.) */
  const arrow = () => page.evaluate(() => (window as any).game.scene.getScene('world').guide.commandBuffer.length > 0);
  const labels = () => page.evaluate(() => (window as any).game.scene.getScene('hud').menu.buttons.map((b: any) => b.box.list[1].text) as string[]);
  /** Tap the menu button whose label starts with `label`. */
  const tap = async (label: string) => {
    const at = await page.evaluate((label) => {
      const hud = (window as any).game.scene.getScene('hud');
      const b = hud.menu.buttons.find((b: any) => b.box.list[1].text.startsWith(label));
      // as fractions of the screen: the canvas grows to fit a 4:3 iPad, and the HUD's camera is zoomed 2x
      return { x: (b.box.x * 2) / hud.scale.width, y: (b.box.y * 2) / hud.scale.height };
    }, label);
    const box = (await page.locator('canvas').boundingBox())!;
    await page.mouse.click(box.x + box.width * at.x, box.y + box.height * at.y);
    await page.waitForTimeout(100);
  };
  /** What the dialogue box shows, and the whole line. */
  const words = () => page.evaluate(() => {
    const h = (window as any).game.scene.getScene('hud');
    return { shown: h.body.text as string, full: h.fullText as string };
  });

  await page.goto('/');
  await start();
  await expect.poll(arrow).toBe(true);
  await page.keyboard.press('Escape');
  await tap('Settings');
  expect(await labels()).toEqual(['Sound: on', '−', '+', 'Text speed: normal', 'Yellow arrow: on', 'Snow: off', 'Christmas lights: off', 'Time: always day', 'Back']);
  await tap('Text speed');
  expect(await labels()).toContain('Text speed: fast');
  await tap('Text speed');
  await tap('Yellow arrow');
  expect(await labels()).toEqual(expect.arrayContaining(['Text speed: all at once', 'Yellow arrow: off']));
  await tap('Back');
  await tap('Resume');
  await expect.poll(arrow).toBe(false);

  // both choices are still there after a reload
  await page.reload();
  await start();
  await page.waitForTimeout(300);
  expect(await arrow()).toBe(false);
  await warp(page, 'friend1');
  await page.waitForTimeout(300);
  await page.keyboard.press('e');
  await expect.poll(async () => (await words()).full).not.toBe('');
  const line = await words();
  expect(line.shown).toBe(line.full);
  // one press goes on to the next line: there is no typing to finish first
  await page.keyboard.press('Space');
  await expect.poll(async () => (await words()).full).not.toBe(line.full);
  expect(errors).toEqual([]);
});

test('snow and Christmas lights: each has its own switch in Settings, shows behind the menu, and is remembered', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    if (localStorage.getItem('twin-adventure.save')) return; // the reload below keeps its own save
    localStorage.setItem('twin-adventure.save', JSON.stringify({ version: 1, scenario: 'lilly', quests: { lost_pet: { state: 'active', step: 'find_clue1' } } }));
  });
  const start = async () => {
    await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
    await page.locator('canvas').click({ position: { x: 60, y: 60 } });
    await expect.poll(() => stage(page)).toBe('find_clue1');
    await expect.poll(() => activeScenes(page)).toContain('hud');
  };
  /** What the neighborhood wears right now. */
  const look = () => page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    return {
      tiles: w.tileset.image.key as string,
      fences: [...new Set(w.fencePictures.map((f: any) => f.texture.key))] as string[],
      flakes: !!w.snowfall, snowmen: w.holiday.snowmen.some((s: any) => s.visible) as boolean,
      decorations: w.holiday.decor.some((s: any) => s.visible) as boolean,
      // a clue lies on a patch without snow
      patch: w.patches.some((p: any) => p.patch.visible && p.of.visible) as boolean,
    };
  });
  const bulbs = () => page.evaluate(() => (window as any).game.scene.getScene('world').holiday.bulbs as number);
  const ground = () => page.evaluate(() => (window as any).game.textures.getTextureKeys().filter((k: string) => /^ground-\d+/.test(k)) as string[]);
  /** Tap the menu button whose label starts with `label`. */
  const tap = async (label: string) => {
    const at = await page.evaluate((label) => {
      const hud = (window as any).game.scene.getScene('hud');
      const b = hud.menu.buttons.find((b: any) => b.box.list[1].text.startsWith(label));
      return { x: (b.box.x * 2) / hud.scale.width, y: (b.box.y * 2) / hud.scale.height };
    }, label);
    const box = (await page.locator('canvas').boundingBox())!;
    await page.mouse.click(box.x + box.width * at.x, box.y + box.height * at.y);
    await page.waitForTimeout(100);
  };
  const openSettings = async () => {
    await page.keyboard.press('Escape');
    await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('hud').menu.isOpen as boolean)).toBe(true);
    await tap('Settings');
  };
  const plain = { tiles: 'tiles', fences: ['tiles'], flakes: false, snowmen: false, decorations: false, patch: false };
  const snowy = { tiles: 'tiles-snow', fences: ['tiles-snow'], flakes: true, snowmen: true, decorations: false, patch: true };

  await page.goto('/');
  await start();
  expect(await look()).toEqual(plain);
  expect(await bulbs()).toBe(0);

  await openSettings();
  await tap('Snow');
  expect((await look()).tiles).toBe('tiles-snow'); // at once, behind the menu
  await tap('Back');
  await tap('Resume');
  await expect.poll(look).toEqual(snowy);
  // the painted ground comes back with its snow on, and the plain pictures are let go
  await expect.poll(async () => {
    const keys = await ground();
    return keys.length > 0 && keys.every((k) => k.endsWith('-snow'));
  }, { timeout: 20_000 }).toBe(true);

  await openSettings();
  await tap('Christmas lights');
  expect(await bulbs()).toBeGreaterThan(50); // at once, behind the menu
  await tap('Back');
  await tap('Resume');
  await expect.poll(look).toEqual({ ...snowy, decorations: true });
  await expect.poll(bulbs).toBeGreaterThan(50);

  // both are still on after a reload, and the map opens over them
  await page.reload();
  await start();
  await expect.poll(look, { timeout: 10_000 }).toEqual({ ...snowy, decorations: true });
  // (the frame that closes the map ignores Escape, so wait for the next one: a slow browser puts both keys in one frame)
  const mapOpen = () => page.evaluate(() => !!(window as any).game.scene.getScene('world').mapCam);
  await page.keyboard.press('m');
  await expect.poll(mapOpen).toBe(true);
  await page.keyboard.press('m');
  await expect.poll(mapOpen).toBe(false);
  const frame = () => page.evaluate(() => (window as any).game.loop.frame as number);
  const closedAt = await frame();
  await expect.poll(frame).toBeGreaterThan(closedAt);

  // the snow melts and the lights stay
  await openSettings();
  await tap('Snow');
  await tap('Back');
  await tap('Resume');
  await expect.poll(look).toEqual({ ...plain, decorations: true });
  await expect.poll(async () => {
    const keys = await ground();
    return keys.length > 0 && keys.every((k) => !k.endsWith('-snow'));
  }, { timeout: 20_000 }).toBe(true);
  expect(await bulbs()).toBeGreaterThan(50);
  expect(errors).toEqual([]);
});

test('day and night: the sun goes down, the windows and Christmas lights glow, and Settings can keep it day or night', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    if (localStorage.getItem('twin-adventure.save')) return; // the reload below keeps its own choices
    localStorage.setItem('twin-adventure.time-of-day', 'changes');
    localStorage.setItem('twin-adventure.look-lights', '1');
    localStorage.setItem('twin-adventure.save', JSON.stringify({ version: 1, scenario: 'lilly', quests: { lost_pet: { state: 'active', step: 'find_clue1' } } }));
  });
  const start = async () => {
    await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
    await page.locator('canvas').click({ position: { x: 60, y: 60 } });
    await expect.poll(() => stage(page)).toBe('find_clue1');
    await expect.poll(() => activeScenes(page)).toContain('hud');
  };
  const sky = () => page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const n = w.night;
    return {
      dark: n.dark as number, shade: n.shade.visible as boolean, windows: n.windows[0].image.visible as boolean,
      twin: n.flashlights.every((f: any) => f.beam[0].visible && f.stick.visible) as boolean, glow: w.holiday.glow.visible as boolean,
    };
  });
  /** Let this many minutes go by at once. */
  const wait = (min: number) => page.evaluate((ms) => (window as any).game.scene.getScene('world').passTime(0, ms), min * 60_000);
  const day = { dark: 0, shade: false, windows: false, twin: false, glow: false };
  const night = { dark: 1, shade: true, windows: true, twin: true, glow: true };

  await page.goto('/');
  await start();
  expect(await sky()).toEqual(day);
  await wait(4); // past sunset
  await expect.poll(sky).toEqual(night);
  // each twin's flashlight points where she walks, and goes on pointing there when she stands still
  const beam = () => page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const { rotation } = w.night.flashlights[w.leader].beam[0];
    return { x: Math.round(Math.cos(rotation)) + 0, y: Math.round(Math.sin(rotation)) + 0 };
  });
  for (const [key, x, y] of [['ArrowLeft', -1, 0], ['ArrowDown', 0, 1]] as const) {
    await page.keyboard.down(key);
    await expect.poll(beam).toEqual({ x, y });
    await page.keyboard.up(key);
    await page.waitForTimeout(300);
    expect(await beam()).toEqual({ x, y });
  }
  // F switches the flashlights off and on, and leaves the faint light that shows where the twins are
  const lamps = () => page.evaluate(() => (window as any).game.scene.getScene('world').night.flashlights
    .map((f: any) => [f.beam[0].visible, f.stick.visible, f.near.visible]));
  const button = () => page.evaluate(() => (window as any).game.scene.getScene('hud').children.getByName('btn-light').visible as boolean);
  await expect.poll(button).toBe(true);
  await page.keyboard.press('f');
  await expect.poll(lamps).toEqual([[false, false, true], [false, false, true]]);
  await page.keyboard.press('f');
  await expect.poll(lamps).toEqual([[true, true, true], [true, true, true]]);
  // the map is drawn as by day: its camera leaves out the shade and everything that shines
  expect(await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    w.toggleMap();
    const seen = [...w.night.hidden, ...w.holiday.shining, w.holiday.glow].filter((o: any) => !(o.cameraFilter & w.mapCam.id)).length;
    w.toggleMap();
    return { seen, deer: w.holiday.shining.length > 0 };
  })).toEqual({ seen: 0, deer: true });
  await wait(5); // and past sunrise
  await expect.poll(sky).toEqual(day);
  await expect.poll(button).toBe(false); // the Light button is there only after dark

  const time = async () => {
    await page.keyboard.press('Escape');
    await page.evaluate(() => {
      const menu = (window as any).game.scene.getScene('hud').menu;
      menu.showSettings();
      menu.buttons.find((b: any) => b.box.list[1].text.startsWith('Time')).run();
    });
    const now = await page.evaluate(() => (window as any).game.scene.getScene('hud').menu.buttons.map((b: any) => b.box.list[1].text).find((t: string) => t.startsWith('Time')));
    return now as string;
  };
  expect(await time()).toBe('Time: always day');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await wait(4);
  expect(await sky()).toEqual(day);
  expect(await time()).toBe('Time: always night');
  expect(await sky()).toEqual(night); // at once, behind the menu
  await page.reload();
  await start();
  await expect.poll(sky).toEqual(night);
  expect(errors).toEqual([]);
});

test("Ellie's stopwatch quest opens floor-is-lava: hop, get hot feet, reach the slide, play the next round", async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // the switch off, and a save where the story and Ellie's trampoline quest are done
  await page.addInitScript(() => {
    localStorage.setItem('twin-adventure.unlock-all', '0');
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('twin-adventure.save', JSON.stringify({
        version: 1, scenario: 'lilly', quests: { lost_pet: { state: 'done' }, trampoline: { state: 'done' } },
      }));
    }
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } });
  await expect.poll(() => stage(page)).toBe('done');
  const quest = () => page.evaluate(() => {
    const q = (window as any).game.scene.getScene('world').quests;
    return { state: q.state('lava'), step: q.step('lava')?.id };
  });
  const knot = () => page.evaluate(() => (window as any).game.scene.getScene('hud').knot as string);
  const lava = () => page.evaluate(() => {
    const l = (window as any).game.scene.getScene('hud').lava;
    const g = l.game;
    const r = g?.runners[0];
    return { open: l.isOpen as boolean, phase: g?.phase as string, level: g?.level as number, lanes: g?.runners.length as number, col: r?.col as number, splashes: r?.splashes as number };
  });
  /** Stand in front of the slide (the area's marker is its corner). */
  const toPlayground = () => page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const p = w.placePoint('playground');
    w.twins[w.leader].sprite.body.reset(p.x, p.y + 20);
  });

  // before the quest the playground only gives a hint
  await toPlayground();
  await page.waitForTimeout(300);
  await page.keyboard.press('e');
  await expect.poll(knot).toBe('q_lava_locked');
  await talkThrough(page);

  await warp(page, 'friend1');
  await page.waitForTimeout(300);
  await page.keyboard.press('e');
  await expect.poll(knot).toBe('q_lava_offer');
  await talkThrough(page);
  await expect.poll(quest).toEqual({ state: 'active', step: 'find_watch' });
  await warp(page, 'stopwatch');
  await expect.poll(quest, { timeout: 5_000 }).toEqual({ state: 'active', step: 'to_playground' });
  await talkThrough(page);
  await toPlayground();
  await expect.poll(quest, { timeout: 5_000 }).toEqual({ state: 'done', step: undefined });
  await talkThrough(page);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking), { timeout: 10_000 }).toBe(false);

  // Action starts the game: 3, 2, 1, then one press is one hop
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/lava-playground.png' });
  await page.keyboard.press('e');
  await expect.poll(async () => (await lava()).open).toBe(true);
  expect(await lava()).toMatchObject({ phase: 'ready', level: 1, lanes: 1 });
  // the course is random: put posts first, so the first hop can't land on a sunken tire
  await page.evaluate(() => {
    const g = (window as any).game.scene.getScene('hud').lava.game;
    for (const s of g.course[1]) s.kind = 'post';
  });
  await expect.poll(async () => (await lava()).phase, { timeout: 15_000 }).toBe('playing');
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await lava()).col).toBeGreaterThan(0);

  // a pile of bark chips sinks under whoever waits on it: hot feet, and back to a safe spot
  await page.evaluate(() => {
    const g = (window as any).game.scene.getScene('hud').lava.game;
    const col = g.course.findIndex((c: any[]) => c.some((s) => s.kind === 'bark'));
    Object.assign(g.runners[0], { col, spot: g.course[col].find((s: any) => s.kind === 'bark'), stoodMs: 2000, hop: undefined, hot: undefined });
  });
  await expect.poll(async () => (await lava()).splashes, { timeout: 8_000 }).toBeGreaterThan(0);

  // skip ahead to the last hop: a tap anywhere on the lava hops to the slide
  await page.evaluate(() => {
    const g = (window as any).game.scene.getScene('hud').lava.game;
    Object.assign(g.runners[0], { col: 23, spot: { kind: 'post', row: 1, phase: 0 }, stoodMs: 0, hop: undefined, hot: undefined });
  });
  await page.waitForTimeout(200);
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.6);
  await expect.poll(async () => (await lava()).phase, { timeout: 8_000 }).toBe('over');
  await expect.poll(() => page.evaluate(() => !!(window as any).game.scene.getScene('hud').lava.endPanel), { timeout: 8_000 }).toBe(true);
  await page.screenshot({ path: 'test-results/lava-over.png' });
  await expect(async () => {
    await page.keyboard.press('Space');
    expect(await lava()).toMatchObject({ level: 2, phase: 'ready' });
  }).toPass({ timeout: 10_000 });

  await page.keyboard.press('Escape'); // Done: back to the game, without opening the pause menu
  await expect.poll(async () => (await lava()).open).toBe(false);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(false);
  expect(await page.evaluate(() => (window as any).game.scene.getScene('hud').menu.isOpen)).toBe(false);
  expect(errors).toEqual([]);
});

test("Olivia's fishing quest opens the creek: drop a cracker, meet a silly fish, and fill the fish book", async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // the switch off, and a save where the story and Olivia's basketball quest are done
  await page.addInitScript(() => {
    localStorage.setItem('twin-adventure.unlock-all', '0');
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('twin-adventure.save', JSON.stringify({
        version: 1, scenario: 'lilly', quests: { lost_pet: { state: 'done' }, hoops: { state: 'done' } },
      }));
    }
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } });
  await expect.poll(() => stage(page)).toBe('done');
  const quest = () => page.evaluate(() => {
    const q = (window as any).game.scene.getScene('world').quests;
    return { state: q.state('fishing'), step: q.step('fishing')?.id };
  });
  const knot = () => page.evaluate(() => (window as any).game.scene.getScene('hud').knot as string);
  const fishing = () => page.evaluate(() => {
    const f = (window as any).game.scene.getScene('hud').fishing;
    const g = f.game;
    return { open: f.isOpen as boolean, phase: g?.phase as string, casts: g?.casts as number, depth: g?.depth as number, met: g?.met[0].length as number };
  });
  const actionAt = async (place: string) => {
    await warp(page, place);
    await page.waitForTimeout(300);
    await page.keyboard.press('e');
  };

  // before the quest the sign only gives a hint
  await actionAt('fishing');
  await expect.poll(knot).toBe('q_fishing_locked');
  await talkThrough(page);

  await actionAt('friend3');
  await expect.poll(knot).toBe('q_fishing_offer');
  await talkThrough(page);
  await expect.poll(quest).toEqual({ state: 'active', step: 'find_pole' });
  await warp(page, 'fishing_pole');
  await expect.poll(quest, { timeout: 5_000 }).toEqual({ state: 'active', step: 'to_creek' });
  await page.screenshot({ path: 'test-results/fishing-pole.png' });
  await talkThrough(page);
  await warp(page, 'fishing');
  await expect.poll(quest, { timeout: 5_000 }).toEqual({ state: 'done', step: undefined });
  await talkThrough(page);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking), { timeout: 10_000 }).toBe(false);

  // now Action at the sign starts the game
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/fishing-ready.png' });
  await page.keyboard.press('e');
  await expect.poll(async () => (await fishing()).open).toBe(true);
  expect(await fishing()).toMatchObject({ phase: 'ready', casts: 5, met: 0 });
  await page.screenshot({ path: 'test-results/fishing-start.png' });

  // one slow Queen Fish, about to swim under the line (the real creek is random)
  await page.evaluate(() => {
    const g = (window as any).game.scene.getScene('hud').fishing.game;
    g.creek = g.creek.map((s: object, i: number) => (i ? { ...s, start: 0, speed: 0 } : { ...s, lane: 4, depth: 180, dir: 1, speed: 8, start: 44 + 330 - 14, kinds: ['queen'] }));
    g.clock = 0;
  });
  await page.keyboard.press('Space');
  await expect.poll(async () => (await fishing()).phase).toBe('riding');
  await page.screenshot({ path: 'test-results/fishing-riding.png' });
  await expect.poll(async () => (await fishing()).phase, { timeout: 5_000 }).toBe('hello');
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/fishing-hello.png' });
  expect(await fishing()).toMatchObject({ met: 1, casts: 4 });
  expect(await page.evaluate(() => localStorage.getItem('twin-adventure.fish-book'))).toBe('["queen"]');
  await expect.poll(async () => (await fishing()).phase, { timeout: 5_000 }).toBe('ready'); // it lets go by itself

  // the last cast comes up empty when it is pulled up early, and the round ends with the fish book
  await page.evaluate(() => { (window as any).game.scene.getScene('hud').fishing.game.casts = 1; });
  await page.keyboard.press('Space');
  await expect.poll(async () => (await fishing()).phase).toBe('sinking');
  await page.keyboard.press('Space');
  await expect.poll(async () => (await fishing()).phase, { timeout: 8_000 }).toBe('over');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/fishing-over.png' });
  await endButtons(page, 'fishing');
  await page.keyboard.press('Space'); // fish again
  await expect.poll(fishing).toMatchObject({ phase: 'ready', casts: 5, met: 0 });

  await page.keyboard.press('Escape'); // Done: back to the game, without opening the pause menu
  await expect.poll(async () => (await fishing()).open).toBe(false);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(false);
  expect(await page.evaluate(() => (window as any).game.scene.getScene('hud').menu.isOpen)).toBe(false);
  expect(errors).toEqual([]);
});

test('after the Christmas ending Mom and Dad come over and start the snowball fight, and come again if the game was closed first', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('twin-adventure.save', JSON.stringify({ version: 1, scenario: 'lilly', quests: { lost_pet: { state: 'done' } } }));
  });
  await page.clock.setSystemTime(new Date('2026-12-25T12:00:00'));
  const start = async () => {
    await page.goto('/');
    await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
    await page.locator('canvas').click({ position: { x: 60, y: 60 } });
    await expect.poll(() => activeScenes(page)).toContain('hud');
  };
  const knot = () => page.evaluate(() => (window as any).game.scene.getScene('hud').knot as string);
  /** How far Mom and Dad are from the leader, and how the quest is going. */
  const parents = () => page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const lead = w.twins[w.leader].sprite;
    const far = ['parent', 'parent2'].map((id) => {
      const { x, y } = w.npcs.find((n: any) => n.id === id).ch.sprite;
      return Math.hypot(x - lead.x, y - lead.y);
    });
    return { near: far.every((d) => d < 260), away: far.every((d) => d > 600), quest: w.quests.state('snowball') as string, followed: w.quests.tracked()?.id as string | undefined };
  });

  await start();
  // before the ending Mom and Dad talk about the tree, but with the snow switched on by hand they offer the snowball fight
  const says = (snow: boolean) => page.evaluate((on) => {
    (window as any).game.scene.getScene('hud').menu.handlers.setLook('snow', on);
    const w = (window as any).game.scene.getScene('world');
    return ['parent', 'parent2'].map((id) => w.knotFor(id) as string);
  }, snow);
  expect(await says(true)).toEqual(['q_snowball_offer', 'q_snowball_offer']);
  expect(await says(false)).toEqual(['q_christmas_parent', 'q_christmas_parent2']);
  await warp(page, 'christmas');
  await expect.poll(() => activeScenes(page), { timeout: 10_000 }).toEqual(['party']);
  // straight to the end of the ending, as if the credits were skipped
  await page.evaluate(() => (window as any).game.scene.getScene('party').enter('over'));
  await expect.poll(() => activeScenes(page), { timeout: 10_000 }).toContain('world');
  await expect.poll(knot, { timeout: 10_000 }).toBe('q_snowball_offer');
  expect(await parents()).toMatchObject({ near: true, quest: 'available' });
  await page.screenshot({ path: 'test-results/snowball-parents.png' });

  // the game is closed before they have finished: they are back when it is opened again
  await start();
  await expect.poll(knot, { timeout: 10_000 }).toBe('q_snowball_offer');
  expect(await parents()).toMatchObject({ near: true, quest: 'available' });
  await talkThrough(page);
  // now the quest is on and followed, and they are at home again
  await expect.poll(parents).toEqual({ near: false, away: true, quest: 'active', followed: 'snowball' });

  // it has started, so nobody comes over the next time
  await start();
  await page.waitForTimeout(1500);
  expect(await parents()).toEqual({ near: false, away: true, quest: 'active', followed: 'snowball' });
  expect(await page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(false);
  expect(errors).toEqual([]);
});

test("Mom and Dad's snowball quest comes and goes with the snow, then a snowball fight: throw, duck, get a snowy hat, win", async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('twin-adventure.look-snow', '1');
    localStorage.setItem('twin-adventure.save', JSON.stringify({ version: 1, scenario: 'lilly', quests: { lost_pet: { state: 'done' } } }));
  });
  await page.addInitScript(() => localStorage.setItem('twin-adventure.unlock-all', '0'));
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } });
  await expect.poll(() => stage(page)).toBe('done');
  await expect.poll(() => activeScenes(page)).toContain('hud');
  const quest = () => page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const lines = (window as any).game.scene.getScene('hud').questLines as { id: string }[];
    return { state: w.quests.state('snowball'), step: w.quests.step('snowball')?.id, listed: lines.some((l) => l.id === 'snowball'), fort: w.fort.visible && w.fort.body.enable };
  });
  const knot = () => page.evaluate(() => (window as any).game.scene.getScene('hud').knot as string);
  const talking = () => page.evaluate(() => (window as any).game.scene.getScene('world').talking as boolean);
  const actionAt = async (place: string) => {
    await warp(page, place);
    await page.waitForTimeout(300);
    await page.keyboard.press('e');
  };
  /** The Snow switch on the Settings page (the handler behind the button). */
  const snow = (on: boolean) => page.evaluate((on) => (window as any).game.scene.getScene('hud').menu.handlers.setLook('snow', on), on);
  const fight = () => page.evaluate(() => {
    const f = (window as any).game.scene.getScene('hud').snowball;
    const g = f.game;
    return { open: f.isOpen as boolean, phase: g?.phase as string, hats: g?.hats as number, dodged: g?.dodged as number, splats: g?.splats as number, level: g?.level as number };
  });

  // the fort is locked until the mittens are there
  await actionAt('snowfort');
  await expect.poll(knot).toBe('q_snowball_locked');
  await talkThrough(page);
  await actionAt('parent');
  await expect.poll(knot).toBe('q_snowball_offer');
  await talkThrough(page);
  await expect.poll(quest).toEqual({ state: 'active', step: 'find_mittens', listed: true, fort: true });
  await warp(page, 'mittens');
  await expect.poll(async () => (await quest()).step, { timeout: 5_000 }).toBe('to_fort');
  await talkThrough(page);

  // the snow melts halfway: the fort and the quest are gone, and "Unlock all games" opens nothing here
  await snow(false);
  await expect.poll(quest).toEqual({ state: 'active', step: undefined, listed: false, fort: false });
  expect(await page.evaluate(() => {
    const { handlers } = (window as any).game.scene.getScene('hud').menu;
    const w = (window as any).game.scene.getScene('world');
    handlers.setUnlockAll(true);
    const open = { snowball: w.open('snowball') as boolean, hoops: w.open('hoops') as boolean };
    handlers.setUnlockAll(false);
    return open;
  })).toEqual({ snowball: false, hoops: true });
  // it snows again: the quest carries on where it was
  await snow(true);
  await expect.poll(quest).toEqual({ state: 'active', step: 'to_fort', listed: true, fort: true });
  await warp(page, 'snowfort');
  await expect.poll(knot, { timeout: 5_000 }).toBe('q_snowball_to_fort');
  await talkThrough(page);
  await expect.poll(async () => (await quest()).state).toBe('done');
  await expect.poll(talking, { timeout: 10_000 }).toBe(false);
  await page.screenshot({ path: 'test-results/snowball-fort.png' });

  await page.keyboard.press('e');
  await expect.poll(fight).toMatchObject({ open: true });
  await expect.poll(async () => (await fight()).phase, { timeout: 10_000 }).toBe('playing');
  /** One person up at a wall and nobody else, so a slow browser can't change what happens. */
  const pose = (spot: number, target?: number) => page.evaluate(([spot, target]) => {
    const g = (window as any).game.scene.getScene('hud').snowball.game;
    g.gaps = [];
    g.balls = [];
    g.timeLeft = 40_000;
    g.up = [{ who: 'parent', spot, t: 1150, stay: 60_000, ...(target === undefined ? {} : { target }) }];
  }, [spot, target] as const);
  // keys: aim one wall to the right and throw
  await pose(3);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  await expect.poll(async () => (await fight()).hats).toBe(1);
  await page.screenshot({ path: 'test-results/snowball-hat.png' });
  // a tap on someone throws at them
  await page.waitForTimeout(500);
  await pose(1);
  const box = (await page.locator('canvas').boundingBox())!;
  const at = await page.evaluate(() => {
    const hud = (window as any).game.scene.getScene('hud');
    const { x, y } = hud.snowball.wall(1);
    return { x: (x * 2) / hud.scale.width, y: ((y - 60) * 2) / hud.scale.height };
  });
  await page.mouse.click(box.x + box.width * at.x, box.y + box.height * at.y);
  await expect.poll(async () => (await fight()).hats).toBe(2);
  // a snowball comes back: this one lands, and takes no hats away
  await pose(2, 0);
  await expect.poll(async () => (await fight()).splats, { timeout: 10_000 }).toBe(1);
  expect((await fight()).hats).toBe(2);
  await page.waitForTimeout(1500);
  // and the next one flies over a ducking twin
  await pose(2, 0);
  await expect(async () => {
    await page.keyboard.press('ArrowDown');
    expect((await fight()).dodged).toBe(1);
  }).toPass({ timeout: 10_000, intervals: [150] });

  await page.evaluate(() => {
    const g = (window as any).game.scene.getScene('hud').snowball.game;
    g.hats = g.goal;
  });
  await expect.poll(async () => (await fight()).phase).toBe('over');
  await endButtons(page, 'snowball');
  await page.screenshot({ path: 'test-results/snowball-over.png' });
  await page.keyboard.press('Space'); // "Next round"
  await expect.poll(fight).toMatchObject({ phase: 'count', level: 2, hats: 0 });
  // the snow goes in the middle of a round: the round is played out, then "Done" is the only button
  await snow(false);
  await expect.poll(async () => (await fight()).phase, { timeout: 10_000 }).toBe('playing');
  await page.evaluate(() => {
    (window as any).game.scene.getScene('hud').snowball.game.timeLeft = 1;
  });
  await expect.poll(async () => (await fight()).phase).toBe('over');
  await endButtons(page, 'snowball');
  expect(await page.evaluate(() => (window as any).game.scene.getScene('hud').snowball.choices.buttons.map((b: { label: string }) => b.label))).toEqual(['Done']);
  await page.screenshot({ path: 'test-results/snowball-melted.png' });
  await page.keyboard.press('Space');
  await expect.poll(async () => (await fight()).open).toBe(false);
  await expect.poll(talking).toBe(false);
  expect(errors).toEqual([]);
});

test("Mom's pancake quest: eggs, blueberries, Marge's syrup, then stack a tower, tip one over, and stack again", async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // the switch off, and a save where the story and Mom's bike quest are done
  await page.addInitScript(() => {
    localStorage.setItem('twin-adventure.unlock-all', '0');
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('twin-adventure.save', JSON.stringify({
        version: 1, scenario: 'lilly', quests: { lost_pet: { state: 'done' }, bikes: { state: 'done' } },
      }));
    }
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } });
  await expect.poll(() => stage(page)).toBe('done');
  const quest = () => page.evaluate(() => {
    const q = (window as any).game.scene.getScene('world').quests;
    return { state: q.state('pancakes'), step: q.step('pancakes')?.id };
  });
  const knot = () => page.evaluate(() => (window as any).game.scene.getScene('hud').knot as string);
  const talking = () => page.evaluate(() => (window as any).game.scene.getScene('world').talking as boolean);
  const pancakes = () => page.evaluate(() => {
    const p = (window as any).game.scene.getScene('hud').pancakes;
    const g = p.game;
    return { open: p.isOpen as boolean, phase: g?.phase as string, result: g?.result as string | undefined, tall: g?.tower.length as number, goal: g?.goal as number };
  });
  const actionAt = async (place: string) => {
    await warp(page, place);
    await page.waitForTimeout(300);
    await page.keyboard.press('e');
  };

  await actionAt('parent2');
  await expect.poll(knot).toBe('q_pancakes_offer');
  await talkThrough(page);
  await expect.poll(quest).toEqual({ state: 'active', step: 'find_eggs' });
  await actionAt('parent2'); // too early: Mom says what she still needs
  await expect.poll(knot).toBe('q_pancakes_locked');
  await talkThrough(page);
  await warp(page, 'eggs');
  await expect.poll(quest, { timeout: 5_000 }).toEqual({ state: 'active', step: 'find_berries' });
  await talkThrough(page);
  await warp(page, 'blueberries');
  await expect.poll(quest, { timeout: 5_000 }).toEqual({ state: 'active', step: 'ask_syrup' });
  await talkThrough(page);
  await actionAt('friend2');
  await expect.poll(knot).toBe('q_pancakes_ask_syrup');
  await talkThrough(page);
  await expect.poll(quest).toEqual({ state: 'active', step: 'give_food' });
  await actionAt('parent2');
  await expect.poll(knot).toBe('q_pancakes_give_food');
  await talkThrough(page);
  await expect.poll(quest).toEqual({ state: 'done', step: undefined });
  await expect.poll(talking, { timeout: 10_000 }).toBe(false);

  // now Mom asks who wants to stack, before she offers her next quest: the first choice starts the game
  await actionAt('parent2');
  await expect.poll(knot).toBe('q_pancakes_invite');
  await expect(async () => {
    if (!(await pancakes()).open) await page.keyboard.press('Space');
    expect((await pancakes()).open).toBe(true);
  }).toPass({ timeout: 15_000 });
  expect(await pancakes()).toMatchObject({ phase: 'sliding', tall: 0, goal: 8 });
  await page.screenshot({ path: 'test-results/pancakes-start.png' });

  // drop one with the button while the slide is held still over the plate (a real one keeps moving)
  await page.evaluate(() => {
    const g = (window as any).game.scene.getScene('hud').pancakes.game;
    g.drop();
    g.next.x = 4;
  });
  await expect.poll(async () => (await pancakes()).tall).toBe(1);
  // a tower one short of the goal, then the last one: Mom pours the syrup
  const build = (xs: number[], last: number) => page.evaluate(([xs, last]) => {
    const p = (window as any).game.scene.getScene('hud').pancakes;
    const kinds = ['plain', 'blueberry', 'chocolate', 'strawberry'];
    while (p.game.tower.length < (xs as number[]).length) {
      const i = p.game.tower.length;
      p.game.tower.push({ x: (xs as number[])[i], kind: kinds[i % 4] });
      p.addToStack();
    }
    p.game.next.x = last;
  }, [xs, last] as const);
  await build([4, 0, 9, -3, 2, 8, 4], 4);
  await page.waitForTimeout(250);
  await page.screenshot({ path: 'test-results/pancakes-tower.png' });
  await page.evaluate(() => {
    const g = (window as any).game.scene.getScene('hud').pancakes.game;
    g.drop();
    g.next.x = 4;
  });
  await expect.poll(async () => (await pancakes()).result).toBe('goal');
  await page.waitForTimeout(1300);
  await page.screenshot({ path: 'test-results/pancakes-syrup.png' });
  await expect.poll(async () => (await pancakes()).phase, { timeout: 8_000 }).toBe('over');
  await page.waitForTimeout(200);
  await page.screenshot({ path: 'test-results/pancakes-over.png' });
  expect(await page.evaluate(() => localStorage.getItem('twin-adventure.pancakes'))).toBe('8');

  // stack again: a taller goal, and this tower leans until it tips over
  await endButtons(page, 'pancakes');
  await page.keyboard.press('Space');
  await expect.poll(pancakes).toMatchObject({ phase: 'sliding', tall: 0, goal: 10 });
  // the panel is gone (a round's end once made two of them, and one stayed)
  expect(await page.evaluate(() => {
    const p = (window as any).game.scene.getScene('hud').pancakes;
    const all = (o: any): any[] => [o, ...(o.list ?? []).flatMap(all)];
    return all(p.root).filter((o) => o.text === 'Stack again').length;
  })).toBe(0);
  await build([0, 0, 30, 45, 56], 80);
  await page.evaluate(() => {
    const g = (window as any).game.scene.getScene('hud').pancakes.game;
    g.drop();
    g.next.x = 80;
  });
  await expect.poll(async () => (await pancakes()).result).toBe('topple');
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/pancakes-topple.png' });
  await expect.poll(async () => (await pancakes()).phase, { timeout: 8_000 }).toBe('over');
  await endButtons(page, 'pancakes');
  await page.keyboard.press('Space');
  await expect.poll(pancakes).toMatchObject({ phase: 'sliding', tall: 0, goal: 10, result: undefined });
  await page.keyboard.press('Space'); // the button drops a real one
  await expect.poll(async () => (await pancakes()).phase).toBe('falling');

  await page.keyboard.press('Escape'); // Done: back to the game, without opening the pause menu
  await expect.poll(async () => (await pancakes()).open).toBe(false);
  await expect.poll(talking).toBe(false);
  expect(await page.evaluate(() => (window as any).game.scene.getScene('hud').menu.isOpen)).toBe(false);
  expect(errors).toEqual([]);
});

test("Dad's photo list quest opens the drone: fly, snap real photos, see them on the wall, fly again", async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // the switch off, and a save where the story and Dad's other quests are done
  await page.addInitScript(() => {
    localStorage.setItem('twin-adventure.unlock-all', '0');
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      const done = { state: 'done' };
      localStorage.setItem('twin-adventure.save', JSON.stringify({
        version: 1, scenario: 'lilly', quests: { lost_pet: done, archery: done, horses: done, golf: done, topgolf: done },
      }));
    }
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } });
  await expect.poll(() => stage(page)).toBe('done');
  const quest = () => page.evaluate(() => {
    const q = (window as any).game.scene.getScene('world').quests;
    return { state: q.state('drone'), step: q.step('drone')?.id };
  });
  const knot = () => page.evaluate(() => (window as any).game.scene.getScene('hud').knot as string);
  const drone = () => page.evaluate(() => {
    const d = (window as any).game.scene.getScene('hud').drone;
    return { open: d.isOpen as boolean, phase: d.game?.phase as string, photos: d.game?.photos.size as number, prints: d.prints.size as number, wall: !!d.wall };
  });
  const camera = () => page.evaluate(() => {
    const c = (window as any).game.scene.getScene('world').cameras.main;
    return { zoom: c.zoom as number, x: c.midPoint.x as number, y: c.midPoint.y as number };
  });
  const toDeck = () => page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const p = w.placePoint('deck');
    w.twins[w.leader].sprite.body.reset(p.x + 40, p.y - 20);
  });
  const photoKeys = () => page.evaluate(() => (window as any).game.textures.getTextureKeys().filter((k: string) => k.startsWith('drone-photo-')).length as number);

  // before the quest the drone only gives a hint
  await toDeck();
  await page.waitForTimeout(300);
  await page.keyboard.press('e');
  await expect.poll(knot).toBe('q_drone_locked');
  await talkThrough(page);

  await warp(page, 'parent');
  await page.waitForTimeout(300);
  await page.keyboard.press('e');
  await expect.poll(async () => (await quest()).state).toBe('available');
  await expect.poll(knot).toMatch(/^q_(drone_offer|golf_invite)$/);
  await expect.poll(knot).toBe('q_drone_offer');
  await talkThrough(page);
  await expect.poll(quest).toEqual({ state: 'active', step: 'find_list' });
  await warp(page, 'photo_list');
  await expect.poll(quest, { timeout: 5_000 }).toEqual({ state: 'active', step: 'to_deck' });
  await talkThrough(page);
  await toDeck();
  await expect.poll(quest, { timeout: 5_000 }).toEqual({ state: 'done', step: undefined });
  await talkThrough(page);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking), { timeout: 10_000 }).toBe(false);

  // Action sends it up: the world's own camera zooms out, and the arrow keys fly it
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/drone-deck.png' });
  await page.keyboard.press('e');
  await expect.poll(async () => (await drone()).open).toBe(true);
  await expect.poll(async () => (await drone()).phase, { timeout: 15_000 }).toBe('flying');
  await expect.poll(async () => (await camera()).zoom).toBeCloseTo(0.5, 2);
  const before = await camera();
  await page.keyboard.down('ArrowRight');
  await expect.poll(async () => (await camera()).x).toBeGreaterThan(before.x + 200);
  await page.keyboard.up('ArrowRight');

  // hold a finger (or the mouse) on the left: it flies that way
  const x1 = (await camera()).x;
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.35, box.y + box.height * 0.5);
  await page.mouse.down();
  await expect.poll(async () => (await camera()).x).toBeLessThan(x1 - 100);
  await page.mouse.up();

  // over each thing on the list, Space takes a real photo; the last one ends the flight
  for (let i = 0; i < 5; i++) {
    await page.evaluate((n) => {
      const g = (window as any).game.scene.getScene('hud').drone.game;
      Object.assign(g.pos, g.list[n].points.find((p: any) => g.canCenter(p)));
      Object.assign(g.vel, { x: 0, y: 0 });
    }, i);
    await page.waitForTimeout(500);
    if (i === 0) await page.screenshot({ path: 'test-results/drone-flying.png' });
    await page.keyboard.press('Space');
    await expect.poll(async () => (await drone()).photos).toBeGreaterThan(i);
    await expect.poll(async () => (await drone()).prints).toBe((await drone()).photos);
  }
  await expect.poll(async () => (await drone()).wall, { timeout: 10_000 }).toBe(true);
  expect(await photoKeys()).toBe(5);
  await page.screenshot({ path: 'test-results/drone-wall.png' });
  await endButtons(page, 'drone');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => picked(page, 'drone')).toBe(1);
  await page.keyboard.press('a');
  await expect.poll(() => picked(page, 'drone')).toBe(0);

  await expect(async () => {
    await page.keyboard.press('Space');
    expect(await drone()).toMatchObject({ photos: 0, wall: false });
  }).toPass({ timeout: 10_000 });
  expect(await photoKeys()).toBe(0); // the old photos are gone from memory

  await page.keyboard.press('Escape'); // Done: back to the twins on the deck, without opening the pause menu
  await expect.poll(async () => (await drone()).open).toBe(false);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(false);
  expect(await page.evaluate(() => (window as any).game.scene.getScene('hud').menu.isOpen)).toBe(false);
  expect((await camera()).zoom).toBe(1);
  await expect.poll(() => page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    return Math.abs(w.cameras.main.midPoint.x - w.twins[w.leader].sprite.x);
  })).toBeLessThan(40);
  expect(errors).toEqual([]);
});

/** Plays a party ending (its id, and its file in content/): hidden until its day, then the whole show, and back to exploring. */
async function playParty(page: Page, id: string, file: string, other: string) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // a saved game with the lost pet already home
  await page.addInitScript(() => {
    if (!localStorage.getItem('twin-adventure.save')) {
      localStorage.setItem('twin-adventure.save', JSON.stringify({ version: 1, scenario: 'lilly', quests: { lost_pet: { state: 'done' } } }));
    }
  });
  const state = (quest: string) => page.evaluate((q) => (window as any).game.scene.getScene('world').quest?.log.state(q) as string | undefined, quest);
  const party = () => state(id);
  // the table (or tree) of each party that stands in the neighborhood
  const pieces = () => page.evaluate(() => (window as any).game.scene.getScene('world').parties.filter((p: any) => p.piece).map((p: any) => p.party.id) as string[]);
  const start = async () => {
    await page.goto('/');
    await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
    await page.locator('canvas').click({ position: { x: 60, y: 60 } });
    await expect.poll(() => stage(page)).toBe('done');
    await expect.poll(() => activeScenes(page)).toContain('hud');
  };
  const dressed = () => page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    return { ...w.looks, night: w.night.dark === 1 } as { snow: boolean; lights: boolean; night: boolean };
  });
  const { opens } = JSON.parse(readFileSync(file, 'utf8')) as { opens: string };
  const noon = new Date(`${opens}T12:00:00`).getTime();

  // the day before, there is no sign of it
  await page.clock.setSystemTime(noon - 24 * 3600 * 1000);
  await start();
  expect(await party()).toBeUndefined();
  expect(await pieces()).toEqual([]);

  // on the day the quest starts by itself, and getting to its place starts the party
  await page.clock.setSystemTime(noon);
  await start();
  expect(await party()).toBe('active');
  expect(await pieces()).toEqual([id]);
  expect(await state(other)).toBeUndefined(); // and no sign of the other party
  await warp(page, id);
  await expect.poll(() => activeScenes(page), { timeout: 10_000 }).toEqual(['party']);
  expect(await page.evaluate(() => (window as any).game.scene.getScene('party').party.id)).toBe(id);
  const phase = () => page.evaluate(() => (window as any).game.scene.getScene('party').phase as string);
  const pressUntil = (want: string) => expect.poll(async () => {
    if (await phase() !== want) await page.keyboard.press('e');
    return phase();
  }, { timeout: 25_000, intervals: [150] }).toBe(want);
  await pressUntil('song');
  await pressUntil('wish');
  await pressUntil('cheer');
  await pressUntil('credits');
  await page.evaluate(() => { // the credits take a minute to roll: skip to the last of them
    const { roll } = (window as any).game.scene.getScene('party');
    roll.box.y = roll.end + 1;
  });
  await expect.poll(phase, { timeout: 10_000 }).toBe('end');
  await expect.poll(async () => {
    await page.keyboard.press('e');
    return activeScenes(page);
  }, { timeout: 15_000, intervals: [300] }).toContain('world');

  // back in the neighborhood with the quest done; Action there starts the party again
  await expect.poll(party).toBe('done');
  // the Christmas surprise: only now there is snow and light, and it is night, though this game was always day
  const surprise = id === 'christmas';
  expect(await dressed()).toEqual({ snow: surprise, lights: surprise, night: surprise });
  if (surprise) await page.screenshot({ path: 'test-results/after-the-christmas-party.png' });
  // a press left over from "The End" doesn't start it all over again, though the twins stand right there
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('e');
    await page.waitForTimeout(100);
  }
  await page.waitForTimeout(800); // (the fade to the party takes half a second)
  expect(await activeScenes(page)).toContain('world');
  await warp(page, id);
  await expect.poll(async () => {
    await page.keyboard.press('e');
    return activeScenes(page);
  }, { timeout: 10_000, intervals: [300] }).toEqual(['party']);
  if (surprise) {
    await start(); // the snow is still there after closing the game (which opens in the afternoon again)
    expect(await dressed()).toEqual({ snow: true, lights: true, night: false });
    await page.evaluate(() => (window as any).game.scene.getScene('hud').menu.handlers.act('restart'));
    await expect.poll(() => stage(page)).not.toBe('done');
    await expect.poll(dressed).toEqual({ snow: false, lights: false, night: false }); // a new adventure keeps the surprise
    // so does one that starts by picking another pet on the title screen
    await page.evaluate(() => (window as any).game.scene.getScene('hud').menu.handlers.setLook('snow', true));
    await expect.poll(dressed).toMatchObject({ snow: true });
    await page.evaluate(() => (window as any).game.scene.getScene('hud').menu.handlers.act('title'));
    await expect.poll(() => activeScenes(page)).toEqual(['title']);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await startNewOne(page);
    await expect.poll(() => activeScenes(page)).toContain('hud');
    expect(await dressed()).toEqual({ snow: false, lights: false, night: false });
  }
  expect(errors).toEqual([]);
}

test('the birthday party: hidden until its day, then the backyard, the candles and the credits, and back to exploring', async ({ page }) => {
  await playParty(page, 'party', 'content/birthday.json', 'christmas');
});

test('the Christmas party: hidden until its day, then the tree, the lights and the credits, and back to exploring', async ({ page }) => {
  await playParty(page, 'christmas', 'content/christmas.json', 'party');
});

test('the Christmas tree is put away when its last day ends, even with the game left open', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('twin-adventure.save', JSON.stringify({ version: 1, scenario: 'lilly', quests: { lost_pet: { state: 'done' } } })));
  const { closes } = JSON.parse(readFileSync('content/christmas.json', 'utf8')) as { closes: string };
  const noon = new Date(`${closes}T12:00:00`).getTime();
  await page.clock.setSystemTime(noon);
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } });
  await expect.poll(() => activeScenes(page)).toContain('hud');
  const christmas = () => page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    return { quest: w.quest.log.state('christmas') ?? 'none', tree: w.parties.some((p: any) => p.piece), saved: 'christmas' in JSON.parse(localStorage.getItem('twin-adventure.save')!).quests };
  });
  await expect.poll(christmas).toEqual({ quest: 'active', tree: true, saved: true });
  await page.clock.setSystemTime(noon + 24 * 3600 * 1000);
  await expect.poll(christmas, { timeout: 20_000 }).toEqual({ quest: 'none', tree: false, saved: false });
  // walking over the spot is an ordinary walk now
  await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    const { at } = w.parties.find((p: any) => p.party.id === 'christmas');
    w.twins[w.leader].sprite.body.reset(at.x, at.y);
  });
  await page.waitForTimeout(1000);
  expect(await activeScenes(page)).toContain('world');
  expect(errors).toEqual([]);
});

for (const [address, id] of [['/?christmas=now', 'christmas'], ['/?party=now', 'party']] as const) {
  test(`opened with the phone upright and then turned, the whole ${id} ending is on the screen and goes on where it was`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.clock.setSystemTime(new Date('2026-12-01T12:00:00')); // before either party's day, so the preview works
    const UPRIGHT = { width: 390, height: 844 };
    /** How far the show is, and whether everything in it is on the screen and the sky or grass reaches the edge. */
    const look = () => page.evaluate(() => {
      const p = (window as any).game.scene.getScene('party');
      if (!p.show || !p.scene.isActive()) return undefined;
      const [w, h] = [p.scale.width / 2, p.scale.height / 2];
      const inside = [...p.people, ...p.twins].every((s: any) => s.x > 0 && s.x < w && s.y > 0 && s.y < h);
      const middle = (p.twins[0].x + p.twins[1].x) / 2;
      return { phase: p.phase, left: p.show.left.join(), inside, centered: Math.abs(middle - w / 2) < 1 && Math.abs(p.banner.x - w / 2) < 1, words: p.words.text as string, layer: !!p.overlay, wide: w > h };
    });
    /** Turned: a phone changes size a few times at once. */
    const turn = async (to: { width: number; height: number }) => {
      await page.setViewportSize({ width: to.width, height: to.height - 60 });
      await page.setViewportSize(to);
    };
    const SEEN = { inside: true, centered: true, wide: true };
    await page.setViewportSize(UPRIGHT);
    await page.goto(address);
    await expect.poll(async () => (await look())?.phase, { timeout: 20_000 }).toBe('surprise');
    await turn({ width: 910, height: 390 });
    await expect.poll(look).toMatchObject({ phase: 'surprise', ...SEEN });
    const pressUntil = (want: string) => expect.poll(async () => {
      if ((await look())?.phase !== want) await page.keyboard.press('e');
      return (await look())?.phase;
    }, { timeout: 25_000, intervals: [150] }).toBe(want);

    // in the middle of the candles (or lights): the ones that are done stay done
    await pressUntil('wish');
    const { left: all, words } = (await look())!;
    const [each] = all.split(',').map(Number);
    const one = `${each! - 1},${each}`;
    await expect.poll(async () => {
      if ((await look())!.left === all) await page.keyboard.press('e');
      return (await look())!.left;
    }, { intervals: [150] }).toBe(one);
    await turn(UPRIGHT);
    await turn({ width: 910, height: 390 });
    await expect.poll(look).toMatchObject({ phase: 'wish', left: one, words, ...SEEN });
    await page.screenshot({ path: `test-results/${id}-turned.png` });

    // in the credits: they roll on from where they were
    await pressUntil('credits');
    const rolled = () => page.evaluate(() => {
      const { roll } = (window as any).game.scene.getScene('party');
      return roll ? (roll.start - roll.box.y) / (roll.start - roll.end) : 0;
    });
    await page.evaluate(() => {
      const { roll } = (window as any).game.scene.getScene('party');
      roll.box.y = (roll.start + roll.end) / 2;
    });
    await turn({ width: 910, height: 311 });
    await expect.poll(look).toMatchObject({ phase: 'credits', layer: true, ...SEEN });
    expect(await rolled()).toBeGreaterThan(0.49);
    expect(await rolled()).toBeLessThan(0.7);
    expect(errors).toEqual([]);
  });
}

/** Straight to a party's credits (by its preview address), and on until they can be skipped. */
async function toCredits(page: Page, address: string) {
  await page.clock.setSystemTime(new Date('2026-12-01T12:00:00')); // before either party's day, so the preview works
  const phase = () => page.evaluate(() => (window as any).game.scene.getScene('party').show?.phase as string | undefined);
  await page.goto(address);
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toEqual(['party']);
  await expect.poll(async () => {
    if (await phase() !== 'credits') await page.keyboard.press('e');
    return phase();
  }, { timeout: 40_000, intervals: [150] }).toBe('credits');
  await expect.poll(() => page.evaluate(() => !!(window as any).game.scene.getScene('party').skipButton?.visible), { timeout: 10_000 }).toBe(true);
  return phase;
}

test('the Skip button ends the Christmas credits, and tapping along does not', async ({ page }) => {
  const phase = await toCredits(page, '/?christmas=now');
  for (let i = 0; i < 5; i++) {
    await page.mouse.click(300, 200);
    await page.keyboard.press('e');
  }
  expect(await phase()).toBe('credits');
  const at = await page.evaluate(() => { // the middle of the button, as a part of the screen
    const g = (window as any).game;
    const { skipButton } = g.scene.getScene('party');
    return { x: (skipButton.x * 2) / g.scale.width, y: (skipButton.y * 2) / g.scale.height };
  });
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.click(box.x + at.x * box.width, box.y + at.y * box.height);
  await expect.poll(phase).toBe('end');
});

test('Escape skips the birthday credits', async ({ page }) => {
  const phase = await toCredits(page, '/?party=now');
  await page.keyboard.press('Escape');
  await expect.poll(phase).toBe('end');
});

test('B on either controller skips the credits, and A only rolls them faster', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as any;
    w.fakePads = [];
    Object.defineProperty(navigator, 'getGamepads', { value: () => w.fakePads });
  });
  const phase = await toCredits(page, '/?christmas=now');
  // the second controller, holding this button (or nothing)
  const hold = async (button?: number) => {
    await page.evaluate((b) => {
      const pad = (index: number, down?: number) => ({ index, connected: true, mapping: 'standard', id: `pad${index}`, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, k) => ({ pressed: k === down, value: k === down ? 1 : 0 })) });
      (window as any).fakePads = [pad(0), pad(1, b)];
    }, button);
    await page.waitForTimeout(300);
  };
  await hold();
  await hold(0);
  expect(await phase()).toBe('credits');
  await hold();
  await hold(1);
  await expect.poll(phase).toBe('end');
});

test('people talk about the night, the snow and the Christmas lights first, and then say what they always say', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('twin-adventure.unlock-all', '0');
    for (const look of ['snow', 'lights']) localStorage.setItem(`twin-adventure.look-${look}`, '1');
    localStorage.setItem('twin-adventure.time-of-day', 'night');
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('twin-adventure.save', JSON.stringify({ version: 1, scenario: 'lilly', quests: { lost_pet: { state: 'done' } } }));
    }
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } });
  await expect.poll(() => stage(page)).toBe('done');
  const hud = () => page.evaluate(() => {
    const h = (window as any).game.scene.getScene('hud');
    return { knot: h.knot as string, text: h.fullText as string, talking: h.inDialogue as boolean };
  });
  await warp(page, 'friend2');
  await page.waitForTimeout(300);
  await page.keyboard.press('e');
  await expect.poll(async () => (await hud()).talking).toBe(true);
  // the snow first, on the way to the quest she was going to offer anyway
  expect(await hud()).toMatchObject({ knot: 'q_library_offer', text: expect.stringMatching(/snow/i) });
  await expect(async () => {
    await page.keyboard.press('Space');
    await expect.poll(async () => (await hud()).text, { timeout: 300 }).toMatch(/library book/);
  }).toPass({ timeout: 10_000 });
  await talkThrough(page);
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').quests.state('library'))).toBe('active');
  expect(errors).toEqual([]);
});

test('a computer without a touch screen: no touch buttons, and F still switches the flashlights at night', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: false, isMobile: false, viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('twin-adventure.traffic', 'off');
    localStorage.setItem('twin-adventure.time-of-day', 'night');
    localStorage.setItem('twin-adventure.save', JSON.stringify({ version: 1, scenario: 'lilly', quests: { lost_pet: { state: 'active', step: 'find_clue1' } } }));
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } });
  await expect.poll(() => activeScenes(page)).toContain('hud');
  const beams = () => page.evaluate(() => (window as any).game.scene.getScene('world').night.flashlights.map((f: any) => f.beam[0].visible));
  await expect.poll(beams).toEqual([true, true]);
  expect(await page.evaluate(() => !!(window as any).game.scene.getScene('hud').children.getByName('btn-light'))).toBe(false);
  await page.keyboard.press('f');
  await expect.poll(beams).toEqual([false, false]);
  expect(errors).toEqual([]);
  await context.close();
});

test('flashlights with two players: the shoulder button is for her own, and the touch button for whoever the touch controls steer', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('twin-adventure.players', '2');
    localStorage.setItem('twin-adventure.time-of-day', 'night');
    localStorage.setItem('twin-adventure.save', JSON.stringify({ version: 1, scenario: 'lilly', quests: { lost_pet: { state: 'active', step: 'find_clue1' } } }));
    const w = window as any;
    w.hold = (down: number[], how = 1) => {
      w.fakePads = Array.from({ length: how }, (_, index) => ({ connected: true, id: 'Xbox', index, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: index === 0 && down.includes(i), value: 0 })) }));
    };
    w.hold([], 2);
    Object.defineProperty(navigator, 'getGamepads', { value: () => w.fakePads });
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } });
  await expect.poll(() => activeScenes(page)).toContain('hud');
  const beams = () => page.evaluate(() => (window as any).game.scene.getScene('world').night.flashlights.map((f: any) => f.beam[0].visible));
  const color = () => page.evaluate(() => (window as any).game.scene.getScene('hud').children.getByName('btn-light').fillColor as number);
  await expect.poll(beams).toEqual([true, true]);
  const gold = await color();
  // player 2's controller goes away, so the touch controls are hers. Player 1's left shoulder button leaves her flashlight and the touch button alone
  await page.evaluate(() => (window as any).hold([]));
  await page.waitForTimeout(300);
  await page.evaluate(() => (window as any).hold([4]));
  await expect.poll(beams).toEqual([false, true]);
  await page.evaluate(() => (window as any).hold([]));
  expect(await color()).toBe(gold);
  await page.evaluate(() => (window as any).game.scene.getScene('hud').children.getByName('btn-light').emit('pointerdown'));
  await expect.poll(beams).toEqual([false, false]);
  await expect.poll(color).not.toBe(gold);
  // the Controls page, with its line about the flashlight, fits inside its panel
  await page.keyboard.press('Escape');
  const controls = await page.evaluate(() => {
    const menu = (window as any).game.scene.getScene('hud').menu;
    menu.showControls();
    const panel = menu.root.list[1].getBounds();
    const right = Math.max(...menu.root.list.filter((o: any) => o.type === 'Text').map((o: any) => o.getBounds().right));
    return { room: panel.right - right, below: panel.bottom - menu.buttons[0].box.getBounds().bottom };
  });
  expect(controls.room).toBeGreaterThan(0);
  expect(controls.below).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test("Mom's tag quest: invite every friend, then pick who to be, hug her, and switch to being Mom", async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // the switch off, and a save where the story and Mom's other quests are done
  await page.addInitScript(() => {
    localStorage.setItem('twin-adventure.unlock-all', '0');
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('twin-adventure.save', JSON.stringify({
        version: 1, scenario: 'lilly', quests: { lost_pet: { state: 'done' }, bikes: { state: 'done' }, pancakes: { state: 'done' } },
      }));
    }
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } });
  await expect.poll(() => stage(page)).toBe('done');
  const step = () => page.evaluate(() => {
    const q = (window as any).game.scene.getScene('world').quests;
    return (q.step('garden')?.id ?? q.state('garden')) as string;
  });
  const knot = () => page.evaluate(() => (window as any).game.scene.getScene('hud').knot as string);
  const talking = () => page.evaluate(() => (window as any).game.scene.getScene('world').talking as boolean);
  const garden = () => page.evaluate(() => {
    const m = (window as any).game.scene.getScene('hud').garden;
    return { open: m.isOpen as boolean, picking: !!m.picks, phase: m.game?.phase as string, roles: m.game?.roles as string[], hugs: m.game?.hugs as number };
  });
  const actionAt = async (place: string) => {
    await warp(page, place);
    await page.waitForTimeout(300);
    await page.keyboard.press('e');
  };

  await actionAt('parent2');
  await expect.poll(knot).toBe('q_garden_offer');
  await talkThrough(page);
  for (const who of ['friend1', 'friend2', 'friend3']) {
    await expect.poll(step).toBe(`ask_${who}`);
    await actionAt(who);
    await expect.poll(knot).toBe(`q_garden_ask_${who}`);
    await talkThrough(page);
  }
  await expect.poll(step).toBe('find_basket');
  await warp(page, 'berry_basket');
  await expect.poll(step, { timeout: 5_000 }).toBe('tell_mom');
  await talkThrough(page);
  await actionAt('parent2');
  await expect.poll(knot).toBe('q_garden_tell_mom');
  await talkThrough(page);
  await expect.poll(step).toBe('done');
  await expect.poll(talking, { timeout: 10_000 }).toBe(false);

  // now Mom asks what to play: the first choice opens the cards
  await actionAt('parent2');
  await expect.poll(knot).toBe('q_garden_invite');
  await expect(async () => {
    if (!(await garden()).open) await page.keyboard.press('Space');
    expect((await garden()).open).toBe(true);
  }).toPass({ timeout: 15_000 });
  expect((await garden()).picking).toBe(true);
  await page.screenshot({ path: 'test-results/garden-cards.png' });

  // two cards over from Amelia is Ellie
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  await expect.poll(garden).toMatchObject({ picking: false, roles: ['friend1'] });
  await expect.poll(async () => (await garden()).phase, { timeout: 10_000 }).toBe('playing');
  // she runs up through the gates of the picnic blanket
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('hud').garden.game.chasers[2].cell.y as number)).toBeLessThan(5);
  await page.screenshot({ path: 'test-results/garden-playing.png' });

  // the last hug ends the round
  await page.evaluate(() => {
    const g = (window as any).game.scene.getScene('hud').garden.game;
    g.hugs = 2;
    g.bath = 0;
    Object.assign(g.chasers[2], { cell: { ...g.mom.cell }, way: undefined, along: 0 });
    Object.assign(g.mom, { way: undefined, along: 0 });
  });
  await expect.poll(async () => (await garden()).hugs).toBe(3);
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/garden-hug.png' });
  await expect.poll(async () => (await garden()).phase, { timeout: 8_000 }).toBe('over');
  await endButtons(page, 'garden');

  // Switch: the cards come back, starting on Ellie, and this time Mom is the one to be
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  await expect.poll(async () => (await garden()).picking).toBe(true);
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Space');
  await expect.poll(garden).toMatchObject({ picking: false, roles: ['mom'], hugs: 0 });
  await expect.poll(async () => (await garden()).phase, { timeout: 10_000 }).toBe('playing');
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('hud').garden.game.mom.cell.x as number)).toBeLessThan(12);

  // she picks the last berry, and the next garden is a pumpkin patch
  await page.evaluate(() => {
    const g = (window as any).game.scene.getScene('hud').garden.game;
    const [last, ...rest] = g.garden.berries.filter((c: { x: number; y: number }) => g.hasBerry(c));
    for (const c of rest) g.berries.delete(c.y * g.garden.ground[0].length + c.x);
    Object.assign(g.mom, { cell: { ...last }, along: 0, way: undefined, want: undefined });
  });
  await endButtons(page, 'garden');
  await page.screenshot({ path: 'test-results/garden-best.png' });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('twin-adventure.bests')!).garden)).toEqual({ 0: 1 });
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => {
    const m = (window as any).game.scene.getScene('hud').garden;
    return [m.game.theme.id, m.berries[0].pic.texture.key, m.countPic.texture.key];
  })).toEqual(['pumpkin', 'garden-pumpkin', 'garden-pumpkin']);

  await page.keyboard.press('Escape'); // Done: back to the game, without opening the pause menu
  await expect.poll(async () => (await garden()).open).toBe(false);
  await expect.poll(talking).toBe(false);
  expect(await page.evaluate(() => (window as any).game.scene.getScene('hud').menu.isOpen)).toBe(false);
  expect(errors).toEqual([]);
});

test('strawberry tag for two: each girl picks and steers with her own controller, or a swipe on her side', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const w = window as any;
    w.pad = (pressed: number[] = [], x = 0, y = 0) => ({
      connected: true, axes: [x, y, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: 0 })),
    });
    w.fakePads = [w.pad(), w.pad()];
    Object.defineProperty(navigator, 'getGamepads', { value: () => w.fakePads });
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.keyboard.press('2');
  await page.keyboard.press('Enter');
  await expect.poll(() => activeScenes(page)).toContain('hud');
  await page.waitForTimeout(500);
  await expect(async () => {
    await page.keyboard.press('Space');
    expect(await page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(false);
  }).toPass({ timeout: 25_000, intervals: [80] });
  const pad = async (n: number, pressed: number[], x = 0, y = 0) => {
    await page.evaluate(([n, pressed, x, y]) => { (window as any).fakePads[n as number] = (window as any).pad(pressed, x, y); }, [n, pressed, x, y] as const);
    await page.waitForTimeout(100);
  };
  const at = () => page.evaluate(() => (window as any).game.scene.getScene('hud').garden.picks?.at as string[] | undefined);
  await page.evaluate(() => (window as any).game.scene.getScene('world').startMinigame('garden-open', 0));
  await expect.poll(at).toEqual(['twin1', 'twin2']);

  // the cards wait until both sticks have been seen at rest, which takes a frame
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('hud').garden.sticks.includes('held'))).toBe(false);
  await pad(1, [], 0.9); // held over: one card
  await expect.poll(at).toEqual(['twin1', 'friend1']);
  await pad(1, []);
  await pad(0, [], -0.9);
  await pad(0, []);
  await expect.poll(at).toEqual(['mom', 'friend1']);
  await pad(0, [0]);
  await pad(0, []);
  expect(await at()).toBeDefined(); // waiting for the other girl
  await pad(1, [0]);
  await pad(1, []);
  await expect.poll(at).toBeUndefined();
  const game = () => page.evaluate(() => {
    const g = (window as any).game.scene.getScene('hud').garden.game;
    return { roles: g.roles as string[], phase: g.phase as string, mom: g.mom.want as string | undefined, ellie: g.chasers[2].want as string | undefined };
  });
  expect((await game()).roles).toEqual(['mom', 'friend1']);
  await expect.poll(async () => (await game()).phase, { timeout: 10_000 }).toBe('playing');
  await pad(0, [], 0, -0.9);
  await pad(1, [], 0.9);
  await expect.poll(game).toMatchObject({ mom: 'up', ellie: 'right' });
  // a group hug forgets where everyone was going, but a stick or key still held sends them off again
  const forget = () => page.evaluate(() => {
    const g = (window as any).game.scene.getScene('hud').garden.game;
    g.mom.want = g.chasers[2].want = undefined;
  });
  await forget();
  await expect.poll(game).toMatchObject({ mom: 'up', ellie: 'right' });
  await pad(0, []);
  await pad(1, []);
  await page.keyboard.down('KeyA');
  await page.keyboard.down('ArrowUp');
  await forget();
  await expect.poll(game).toMatchObject({ mom: 'left', ellie: 'up' });
  await page.keyboard.up('KeyA');
  await page.keyboard.up('ArrowUp');
  await pad(0, []);
  await pad(1, []);

  // a swipe on the left half is Amelia's, on the right half Madison's
  const box = (await page.locator('canvas').boundingBox())!;
  const swipe = async (x: number, dx: number) => {
    await page.mouse.move(box.x + box.width * x, box.y + box.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * (x + dx), box.y + box.height * 0.5, { steps: 4 });
    await page.mouse.up();
  };
  await page.evaluate(() => { (window as any).game.scene.getScene('hud').garden.game.phase = 'playing'; });
  await swipe(0.25, 0.08);
  await swipe(0.75, -0.08);
  await expect.poll(game).toMatchObject({ mom: 'right', ellie: 'left' });
  expect(errors).toEqual([]);
});

test("Dad's cat tree quest: the rope, the toys, home to Stormy, then find the bells and climb up to pet her", async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // the switch off, and a save where the story and Dad's other quests are done
  await page.addInitScript(() => {
    localStorage.setItem('twin-adventure.unlock-all', '0');
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('twin-adventure.save', JSON.stringify({
        version: 1, scenario: 'lilly', quests: Object.fromEntries(['lost_pet', 'archery', 'horses', 'golf', 'topgolf', 'drone'].map((q) => [q, { state: 'done' }])),
      }));
    }
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click({ position: { x: 60, y: 60 } });
  await expect.poll(() => stage(page)).toBe('done');
  const step = () => page.evaluate(() => {
    const q = (window as any).game.scene.getScene('world').quests;
    return (q.step('cattree')?.id ?? q.state('cattree')) as string;
  });
  const knot = () => page.evaluate(() => (window as any).game.scene.getScene('hud').knot as string);
  const talking = () => page.evaluate(() => (window as any).game.scene.getScene('world').talking as boolean);
  const yardTree = () => page.evaluate(() => (window as any).game.scene.getScene('world').yardTree.visible as boolean);
  const tree = () => page.evaluate(() => {
    const m = (window as any).game.scene.getScene('hud').catTree;
    const c = m.game?.climbers[0];
    return { open: m.isOpen as boolean, phase: m.game?.phase as string, level: m.game?.level as number, mood: c?.mood as string, x: c?.x as number, row: c?.row as number, bells: m.game?.bells.length as number };
  });
  const actionAt = async (place: string) => {
    await warp(page, place);
    await page.waitForTimeout(300);
    await page.keyboard.press('e');
  };

  await actionAt('parent');
  await expect.poll(knot).toBe('q_cattree_offer');
  await talkThrough(page);
  await expect.poll(step).toBe('ask_rope');
  expect(await yardTree()).toBe(false);
  await actionAt('friend3');
  await expect.poll(knot).toBe('q_cattree_ask_rope');
  await talkThrough(page);
  await expect.poll(step).toBe('find_toys');
  await warp(page, 'cat_toys');
  await expect.poll(step, { timeout: 5_000 }).toBe('to_tree');
  await talkThrough(page);
  await warp(page, 'cat_tree');
  await expect.poll(step, { timeout: 5_000 }).toBe('done');
  await expect.poll(knot).toBe('q_cattree_to_tree');
  await talkThrough(page);
  await expect.poll(talking, { timeout: 10_000 }).toBe(false);
  await expect.poll(yardTree).toBe(true);

  // Stormy answers: the first choice starts the climb
  await actionAt('cat_tree');
  await expect.poll(knot).toBe('q_cattree_invite');
  await expect(async () => {
    if (!(await tree()).open) await page.keyboard.press('Space');
    expect((await tree()).open).toBe(true);
  }).toPass({ timeout: 15_000 });
  await expect.poll(async () => (await tree()).phase, { timeout: 10_000 }).toBe('playing');

  // run to a post and climb it (Stormy is asked to wait, so that a slow machine gets there too)
  await page.evaluate(() => { (window as any).game.scene.getScene('hud').catTree.game.next = 1e9; });
  await page.keyboard.down('ArrowRight');
  await expect.poll(async () => (await tree()).x, { timeout: 10_000, intervals: [30] }).toBeGreaterThan(232);
  await page.keyboard.up('ArrowRight');
  await page.evaluate(() => { (window as any).game.scene.getScene('hud').catTree.game.climbers[0].x = 240; });
  await page.keyboard.down('ArrowUp');
  await expect.poll(async () => (await tree()).row, { timeout: 10_000 }).toBe(1);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.press('Space');
  await expect.poll(async () => (await tree()).mood, { intervals: [20] }).toBe('air');

  // every bell found but one: that one rolls the rope down
  await page.evaluate(() => {
    const g = (window as any).game.scene.getScene('hud').catTree.game;
    g.bells = g.bells.slice(-1);
    Object.assign(g.climbers[0], { x: g.bells[0].x, y: 104, row: 4, mood: 'stand', vy: 0 });
  });
  await expect.poll(async () => (await tree()).bells).toBe(0);
  await page.evaluate(() => { (window as any).game.scene.getScene('hud').catTree.game.climbers[0].x = 246; });
  await page.keyboard.down('ArrowUp');
  await expect.poll(async () => (await tree()).phase, { timeout: 10_000 }).toBe('over');
  await page.keyboard.up('ArrowUp');
  expect((await tree()).mood).toBe('top');
  await endButtons(page, 'catTree');
  await page.screenshot({ path: 'test-results/cat-tree-top.png' });
  await page.keyboard.press('Enter');
  await expect.poll(tree).toMatchObject({ open: true, level: 2, row: 0 });

  await page.keyboard.press('Escape'); // Done: back to the game, without opening the pause menu
  await expect.poll(async () => (await tree()).open).toBe(false);
  await expect.poll(talking).toBe(false);
  expect(await page.evaluate(() => (window as any).game.scene.getScene('hud').menu.isOpen)).toBe(false);
  expect(errors).toEqual([]);
});

test("Stormy's cat tree for two: a controller each, half a keyboard each, or a thumb pad and Jump on her side", async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const w = window as any;
    w.pad = (pressed: number[] = [], x = 0, y = 0) => ({
      connected: true, axes: [x, y, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: 0 })),
    });
    w.fakePads = [w.pad(), w.pad()];
    Object.defineProperty(navigator, 'getGamepads', { value: () => w.fakePads });
  });
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.keyboard.press('2');
  await page.keyboard.press('Enter');
  await expect.poll(() => activeScenes(page)).toContain('hud');
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(true);
  await talkThrough(page);
  await page.evaluate(() => (window as any).game.scene.getScene('world').startMinigame('cat-tree-open', 1));
  const wants = () => page.evaluate(() => (window as any).game.scene.getScene('hud').catTree.game.climbers.map((c: any) => [c.wantX, c.wantY]) as number[][]);
  const moods = () => page.evaluate(() => (window as any).game.scene.getScene('hud').catTree.game.climbers.map((c: any) => c.mood) as string[]);
  const phase = () => page.evaluate(() => (window as any).game.scene.getScene('hud').catTree.game?.phase as string);
  await expect.poll(phase, { timeout: 10_000 }).toBe('playing');
  await page.evaluate(() => { (window as any).game.scene.getScene('hud').catTree.game.next = 1e9; });
  /** Hold a controller (0 or 1) this way. */
  const pad = (n: number, pressed: number[], x = 0, y = 0) => page.evaluate(([n, pressed, x, y]) => { (window as any).fakePads[n as number] = (window as any).pad(pressed, x, y); }, [n, pressed, x, y] as const);

  await pad(0, [], -0.9);
  await pad(1, [], 0, -0.9);
  await expect.poll(wants).toEqual([[-1, 0], [0, -1]]);
  await pad(1, []);
  await pad(1, [0]);
  await expect.poll(moods, { intervals: [20] }).toEqual(['stand', 'air']);
  await pad(0, []);
  await pad(1, []);
  await expect.poll(wants).toEqual([[0, 0], [0, 0]]);
  await expect.poll(moods).toEqual(['stand', 'stand']);

  await page.keyboard.down('KeyD');
  await page.keyboard.down('ArrowLeft');
  await expect.poll(wants).toEqual([[1, 0], [-1, 0]]);
  await page.keyboard.up('KeyD');
  await page.keyboard.up('ArrowLeft');
  await expect.poll(wants).toEqual([[0, 0], [0, 0]]);

  // the pads and Jump buttons, where the game drew them
  const box = (await page.locator('canvas').boundingBox())!;
  const at = await page.evaluate(() => {
    const hud = (window as any).game.scene.getScene('hud');
    const [w, h] = [hud.scale.width / 2, hud.scale.height / 2]; // an iPad's screen is taller than 640 x 360
    return hud.catTree.sticks.map((s: any) => ({ x: s.x / w, y: s.y / h, w, h })) as { x: number; y: number; w: number; h: number }[];
  });
  expect(at).toHaveLength(2);
  const point = (n: number, dx = 0, dy = 0) => [box.x + box.width * (at[n]!.x + dx / at[n]!.w), box.y + box.height * (at[n]!.y + dy / at[n]!.h)] as const;
  await page.mouse.move(...point(1, 30));
  await page.mouse.down();
  await expect.poll(wants).toEqual([[0, 0], [1, 0]]);
  await page.mouse.move(...point(1, 0, -90)); // off the pad, and still steering
  await expect.poll(wants).toEqual([[0, 0], [0, -1]]);
  await page.mouse.up();
  await expect.poll(wants).toEqual([[0, 0], [0, 0]]);
  await expect.poll(moods).not.toContain('air');
  await page.mouse.click(...point(0, 0, -110));
  await expect.poll(async () => (await moods())[0], { intervals: [20] }).toBe('air');
  await page.screenshot({ path: 'test-results/cat-tree-two.png' });

  // too many bumps, and Stormy wins this one: the same tree again
  await page.evaluate(() => {
    const m = (window as any).game.scene.getScene('hud').catTree;
    m.game.bumps = m.game.maxBumps - 1;
    const c = m.game.climbers[0];
    c.safe = 0;
    m.game.toys = [{ id: 99, kind: 'yarn', x: c.x, y: c.y - 8, row: 0, dir: 1, vy: 0, gone: 0, time: 0 }];
  });
  await expect.poll(phase).toBe('over');
  await endButtons(page, 'catTree');
  await page.screenshot({ path: 'test-results/cat-tree-stormy-wins.png' });
  await page.keyboard.press('Space');
  await expect.poll(phase).not.toBe('over');
  expect(await page.evaluate(() => (window as any).game.scene.getScene('hud').catTree.game.level)).toBe(1);
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('hud').catTree.isOpen)).toBe(false);
  expect(errors).toEqual([]);
});

/** A game after the intro quest, with the twins on their front step. */
async function atOurDoor(page: Page, players: 1 | 2 = 1) {
  await page.addInitScript((n) => {
    if (localStorage.getItem('twin-adventure.save')) return;
    localStorage.setItem('twin-adventure.players', String(n));
    localStorage.setItem('twin-adventure.save', JSON.stringify({ version: 1, scenario: 'lilly', quests: { lost_pet: { state: 'done' } }, position: { x: 84.5 * 64, y: 77.5 * 64 + 16 } }));
  }, players);
  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.waitForTimeout(600);
  await page.keyboard.press('Enter');
  await expect.poll(() => stage(page), { timeout: 20_000 }).toBe('done');
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('world').talking)).toBe(false);
}
const inHouse = (p: Page) => p.evaluate(() => {
  const h = (window as any).game.scene.getScene('house');
  return { on: h.sys.isActive() as boolean, talking: h.talking as boolean, leader: h.leader as number, feet: h.feet as { x: number; y: number }[], seen: h.seasonThings.filter((t: any) => t.visible).length as number };
});
/** Hold a key until something is true. */
async function hold(p: Page, key: string, until: () => Promise<boolean>) {
  await p.keyboard.down(key);
  await expect.poll(until, { timeout: 15_000 }).toBe(true);
  await p.keyboard.up(key);
}
const awake = (p: Page) => p.evaluate(() => {
  const { scene } = (window as any).game;
  return scene.isActive('world') && !scene.isActive('house') && !scene.getScene('world').talking as boolean;
});
const goIn = async (p: Page, key: string) => {
  await hold(p, key, async () => (await inHouse(p)).on);
  expect(await activeScenes(p)).not.toContain('world'); // it sleeps
};

test('inside the house: in at the front door, look at things, pause, swap, and out again where the twins went in', async ({ page }) => {
  await atOurDoor(page);
  await goIn(page, 'ArrowUp');
  expect(await playing(page)).toHaveLength(1); // the music plays on
  await expect.poll(() => page.evaluate(() => (window as any).game.sound.getAllPlaying().some((s: any) => s.key.startsWith('amb-')))).toBe(false);

  // up the hall
  const { y } = (await inHouse(page)).feet[0]!;
  await hold(page, 'ArrowUp', async () => (await inHouse(page)).feet[0]!.y < y - 100);

  // Action by the sofa says something, and the game stands still while it does
  const stand = (x: number, ty: number, dir: string) => page.evaluate(([x, ty, dir]) => (window as any).game.scene.getScene('house').debugStand(x, ty, dir), [x, ty, dir] as const);
  await stand(7, 4.7, 'up');
  await page.keyboard.press('e');
  await expect.poll(async () => (await inHouse(page)).talking).toBe(true);
  expect(await page.evaluate(() => (window as any).game.scene.getScene('hud').knot)).toBe('house_sofa');
  await expect(async () => {
    await page.keyboard.press('Space');
    expect((await inHouse(page)).talking).toBe(false);
  }).toPass({ timeout: 10_000 });

  // the glass doors by the entry are open: walk in from the hall
  await stand(11, 24.2, 'left');
  await hold(page, 'ArrowLeft', async () => (await inHouse(page)).feet[0]!.x < 9 * 64);

  // the map is for outside, and says so
  await page.waitForTimeout(100);
  await page.keyboard.press('m');
  await expect.poll(() => page.evaluate(() => (window as any).game.scene.getScene('hud').knot)).toBe('house_map');
  await expect(async () => {
    await page.keyboard.press('Space');
    expect((await inHouse(page)).talking).toBe(false);
  }).toPass({ timeout: 10_000 });

  // the pause menu stops the house, not the sleeping neighborhood
  await page.waitForTimeout(100);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await inHouse(page)).on).toBe(false);
  // the Christmas things come out with the lights
  expect((await inHouse(page)).seen).toBe(0);
  await page.evaluate(() => (window as any).game.scene.getScene('hud').menu.handlers.setLook('lights', true));
  expect((await inHouse(page)).seen).toBe(3);
  await page.waitForTimeout(100);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await inHouse(page)).on).toBe(true);
  expect(await activeScenes(page)).not.toContain('world');

  // swap: the other twin leads, and she still does outside
  await page.waitForTimeout(100);
  await page.keyboard.press('q');
  await expect.poll(async () => (await inHouse(page)).leader).toBe(1);
  await stand(11.5, 26, 'down');
  await hold(page, 'ArrowDown', () => awake(page));
  const out = await page.evaluate(() => {
    const w = (window as any).game.scene.getScene('world');
    return { leader: w.leader, x: w.twins[1].sprite.x / 64, y: w.twins[1].sprite.y / 64 };
  });
  expect(out.leader).toBe(1);
  expect(Math.abs(out.x - 84.5)).toBeLessThan(0.6);
  expect(Math.abs(out.y - 77.5)).toBeLessThan(1);
  await expect.poll(() => page.evaluate(() => (window as any).game.sound.getAllPlaying().some((s: any) => s.key === 'amb-birds'))).toBe(true);
  await hold(page, 'ArrowDown', () => page.evaluate((y) => (window as any).game.scene.getScene('world').twins[1].sprite.y / 64 > y + 0.5, out.y)); // and everyone can walk

  // closing the game in the house is fine: it opens again right outside
  await page.evaluate(() => (window as any).game.scene.getScene('world').debugWarp('home_door'));
  await goIn(page, 'ArrowUp');
  await page.reload();
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.waitForTimeout(600);
  await page.keyboard.press('Enter');
  await expect.poll(() => stage(page), { timeout: 20_000 }).toBe('done');
  await goIn(page, 'ArrowUp');

  // and so is leaving for the title screen
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await inHouse(page)).on).toBe(false);
  await page.evaluate(() => (window as any).game.scene.getScene('hud').menu.handlers.act('title'));
  await expect.poll(() => activeScenes(page), { timeout: 10_000 }).toEqual(['title']);
});

test('inside the house with two players: each steers her own twin, and either one can lead the way out', async ({ page }) => {
  await atOurDoor(page, 2);
  await goIn(page, 'w');
  const before = (await inHouse(page)).feet;
  await hold(page, 'ArrowUp', async () => (await inHouse(page)).feet[1]!.y < before[1]!.y - 60);
  expect((await inHouse(page)).feet[0]!.y).toBeCloseTo(before[0]!.y, 0);
  await hold(page, 'w', async () => (await inHouse(page)).feet[0]!.y < before[0]!.y - 20);
  await hold(page, 's', () => awake(page));
  // back out on the step, both can walk
  await hold(page, 'ArrowDown', () => page.evaluate(() => (window as any).game.scene.getScene('world').twins[1].sprite.y > 78.2 * 64));

  // twin 1 leads the way in and twin 2 the way out: the HUD knows who is in front now, for her name and face
  const leaders = () => page.evaluate(() => ['world', 'hud'].map((k) => (window as any).game.scene.getScene(k).leader as number));
  await goIn(page, 'w');
  expect(await leaders()).toEqual([0, 0]);
  await hold(page, 'ArrowDown', () => awake(page));
  expect(await leaders()).toEqual([1, 1]);
});
