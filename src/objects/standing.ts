import * as Phaser from 'phaser';
import { PEOPLE, STANDING_WIDTHS } from '../services/people';
import { uiZoom } from '../ui/view';

export { PEOPLE };

/**
 * People standing still, facing you, on the screens that draw them large (title, "Lilly is home!",
 * the party endings).
 *
 * The walking sheets have 64 x 96 frames, made for the map. Enlarging can't bring back detail: each
 * eye was two or three smeared pixels. So there are larger pictures of each person from the same
 * drawing (tools/art/import_sheets.py), and the smallest one with enough pixels for the screen is used.
 */
const standingKey = (key: string, width: number) => `${key}-${width}`;

/** In a scene's preload(), with the path already set to `assets/`. */
export function loadStanding(scene: Phaser.Scene): void {
  for (const key of PEOPLE) {
    for (const w of STANDING_WIDTHS) scene.load.image(standingKey(key, w), `sprites/standing/${key}-${w}.png`);
  }
}

/**
 * The game's `pixelArt` setting makes Phaser pick the nearest pixel when it resizes a picture, which
 * skips some and can spoil an eye. These blend neighboring pixels instead (LINEAR).
 */
export function smoothStanding(scene: Phaser.Scene): void {
  for (const key of PEOPLE) {
    for (const w of STANDING_WIDTHS) {
      const k = standingKey(key, w);
      if (scene.textures.exists(k)) scene.textures.get(k).setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
  }
}

/**
 * Adds a person to a screen that uses the UI camera. `scale` means the same as for their 64 x 96
 * frame, which is used if none of the larger pictures loaded.
 */
export function addStanding(scene: Phaser.Scene, x: number, y: number, key: string, scale = 1): Phaser.GameObjects.Sprite {
  const points = 64 * scale;
  const there = STANDING_WIDTHS.filter((w) => scene.textures.exists(standingKey(key, w)));
  const width = there.find((w) => w >= points * uiZoom()) ?? there.at(-1);
  if (width === undefined) return scene.add.sprite(x, y, key, 0).setScale(scale);
  return scene.add.sprite(x, y, standingKey(key, width)).setScale(points / width);
}
