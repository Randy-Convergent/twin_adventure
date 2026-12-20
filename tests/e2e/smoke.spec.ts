import { expect, test, type Page } from '@playwright/test';

/** Plays "Find Lilly" from the title screen to the end screen, warping between markers. */

const stage = (p: Page) => p.evaluate(() => (window as any).game.scene.getScene('world')?.stage as string | undefined);
const warp = (p: Page, m: string) => p.evaluate((m) => (window as any).game.scene.getScene('world').debugWarp(m), m);
const activeScenes = (p: Page) => p.evaluate(() => (window as any).game.scene.getScenes(true).map((s: any) => s.sys.settings.key));

async function talkThrough(p: Page) {
  for (let i = 0; i < 30; i++) {
    await p.keyboard.press('Space');
    await p.waitForTimeout(80);
  }
}

test('Find Lilly can be played from start to finish', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/');
  await expect.poll(() => activeScenes(page), { timeout: 20_000 }).toContain('title');
  await page.locator('canvas').click();
  await expect.poll(() => activeScenes(page)).toContain('world');
  // the exploring music starts with the world (it is heard once the first tap unlocks audio)
  await expect.poll(() => page.evaluate(() => (window as any).game.sound.getAllPlaying().map((s: any) => s.key))).toContain('music-stroll');

  await page.waitForTimeout(1000);
  await talkThrough(page); // intro with the parent
  expect(await stage(page)).toBe('find_tag');

  const steps: [string, boolean, string][] = [
    ['clue_tag', false, 'ask_friend1'],
    ['friend1', true, 'find_prints'],
    ['clue_prints', false, 'ask_friend2'],
    ['friend2', true, 'find_ball'],
    ['clue_ball', false, 'ask_friend3'],
    ['friend3', true, 'find_lilly'],
    ['lilly_spot', false, 'go_home'],
  ];
  for (const [marker, talk, next] of steps) {
    await warp(page, marker);
    await page.waitForTimeout(300);
    if (talk) await page.keyboard.press('e');
    await talkThrough(page);
    await expect.poll(() => stage(page), { message: `after ${marker}` }).toBe(next);
  }

  await warp(page, 'home_door');
  await page.waitForTimeout(300);
  await talkThrough(page);
  await expect.poll(() => activeScenes(page), { timeout: 10_000 }).toContain('end');
  expect(errors).toEqual([]);
});
