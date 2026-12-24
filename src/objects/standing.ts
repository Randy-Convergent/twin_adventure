import type * as Phaser from 'phaser';
import { UI_ZOOM } from '../config';
import { PEOPLE, STANDING_WIDTHS } from '../services/people';

export { PEOPLE };

/**
 * People standing still, facing you, on the screens that draw them large (title, "Lilly is home!",
 * the party endings).
 *
 * The walking sheets have 64 x 96 frames, made for the map. Those screens draw them at 1.5 and 2
 * times that size, and enlarging can't bring back detail: each eye was two or three smeared pixels.
 * So there is a picture of each person, from the same drawing, at exactly the size each screen
 * shows (tools/art/import_sheets.py). Phaser then copies it pixel for pixel, with no resizing.
 */
const standingKey = (key: string, width: number) => `${key}-${width}`;

/** In a scene's preload(), with the path already set to `assets/`. */
export function loadStanding(scene: Phaser.Scene): void {
  for (const key of PEOPLE) {
    for (const w of STANDING_WIDTHS) scene.load.image(standingKey(key, w), `sprites/standing/${key}-${w}.png`);
  }
}

/**
 * Adds a person to a screen that uses the UI camera. `scale` means the same as for their 64 x 96
 * frame. At a scale with no picture of its own (or if the file didn't load) that frame is used.
 */
export function addStanding(scene: Phaser.Scene, x: number, y: number, key: string, scale = 1): Phaser.GameObjects.Sprite {
  const big = standingKey(key, 64 * scale * UI_ZOOM);
  if (!scene.textures.exists(big)) return scene.add.sprite(x, y, key, 0).setScale(scale);
  return scene.add.sprite(x, y, big).setScale(1 / UI_ZOOM);
}
