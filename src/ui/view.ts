import * as Phaser from 'phaser';
import { UI_ZOOM } from '../config';

/**
 * Menus and the HUD are laid out in "logical" points (the old 640 x 360 screen) and drawn with
 * the camera zoomed by UI_ZOOM, so on the 1280 x 720 canvas every button keeps its size while
 * sprites and text get twice the pixels. Call this first in a UI scene's create().
 */
export function useUiCamera(scene: Phaser.Scene): void {
  scene.cameras.main.setOrigin(0, 0).setZoom(UI_ZOOM);
}

/**
 * Lets the browser blend pixels when it stretches the canvas to the screen, while this scene is up.
 * For the title and the endings, which show faces large.
 *
 * With `pixelArt` the browser repeats pixels instead: on many screens some once and some twice, which
 * is enough to make one eye look shut. On the map that is the look we want, so it comes back when
 * the scene ends.
 */
export function smoothStretch(scene: Phaser.Scene): void {
  const { style } = scene.game.canvas;
  style.imageRendering = 'auto';
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { style.imageRendering = 'pixelated'; });
}

/**
 * Calls `redraw` when the canvas changes size (a phone or iPad is turned, or the browser's bar comes or
 * goes) while this scene is up. A scene that lays everything out once in create() restarts itself
 * then: turned from upright, most of it would otherwise be off the screen.
 *
 * It calls only once. Turning a phone changes the size a few times at once, and Phaser restarts a
 * scene a moment after it is asked to: a second restart in the queue would run create() twice.
 */
export function onNewSize(scene: Phaser.Scene, redraw: () => void): void {
  const { width, height } = scene.scale;
  const check = () => {
    if (scene.scale.width === width && scene.scale.height === height) return; // (the event also comes when nothing changed)
    stop();
    redraw();
  };
  const stop = () => scene.scale.off(Phaser.Scale.Events.RESIZE, check);
  scene.scale.on(Phaser.Scale.Events.RESIZE, check);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, stop);
}

/** The visible size in logical points. */
export function viewSize(scene: Phaser.Scene): { width: number; height: number } {
  return { width: scene.scale.width / UI_ZOOM, height: scene.scale.height / UI_ZOOM };
}
