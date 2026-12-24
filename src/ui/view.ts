import * as Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, UI_ZOOM } from '../config';
import { SlowFrames, sharpness } from '../services/sharpness';

/** How many times finer than usual the canvas is now (1 except on the screens that ask for more). */
let sharp = 1;
/** This device was too slow for a finer canvas: keep the usual one until the game is opened again. */
let tooSlow = false;

/**
 * Menus and the HUD are laid out in "logical" points (the old 640 x 360 screen) and drawn with
 * the camera zoomed by UI_ZOOM, so on the 1280 x 720 canvas every button keeps its size while
 * sprites and text get twice the pixels. Call this first in a UI scene's create().
 */
export function useUiCamera(scene: Phaser.Scene): void {
  scene.cameras.main.setOrigin(0, 0).setZoom(uiZoom());
}

/**
 * The same, with a canvas as fine as the screen itself while this scene is up. For the title and the
 * endings, which show faces large.
 *
 * The browser stretches the 1280 x 720 canvas to fill the screen by repeating pixels, some once and
 * some twice, which is enough to make one eye look shut. Here the canvas gets one pixel for each
 * pixel of the screen, so nothing is stretched. The layout, in points, doesn't change: the camera
 * zooms in by that much more. The map and the minigames keep the usual canvas, and a device too slow for
 * this gets it back after ten frames, without the scene being drawn again.
 */
export function useSharpUiCamera(scene: Phaser.Scene): void {
  setSharp(scene, wanted(scene));
  useUiCamera(scene);
  const frames = new SlowFrames();
  const check = () => {
    if (sharp === 1 || !frames.frame(performance.now())) return;
    tooSlow = true;
    setSharp(scene, 1);
    useUiCamera(scene);
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, check);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.events.off(Phaser.Scenes.Events.UPDATE, check);
    setSharp(scene, 1); // before the next scene's create()
  });
}

/** Canvas pixels in one point now. */
export function uiZoom(): number {
  return UI_ZOOM * sharp;
}

function wanted(scene: Phaser.Scene): number {
  if (tooSlow) return 1;
  const { width, height } = scene.scale.parentSize;
  return sharpness(width, height, window.devicePixelRatio);
}

function setSharp(scene: Phaser.Scene, to: number): void {
  if (to === sharp) return;
  sharp = to;
  // Phaser's EXPAND mode works the canvas size out from the game's configured size, each time it refreshes
  const config = scene.game.config as { width: number; height: number };
  const bit = to === 1 ? 0 : 1e-6; // Phaser rounds down, and 1079.9999 must not become 1079
  config.width = GAME_WIDTH * to + bit;
  config.height = GAME_HEIGHT * to + bit;
  scene.scale.refresh();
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
  const { width, height } = viewSize(scene);
  const fine = wanted(scene);
  const check = () => {
    // The event also comes when nothing changed, and when only the canvas got finer or coarser (above).
    const now = viewSize(scene);
    if (Math.abs(now.width - width) < 1 && Math.abs(now.height - height) < 1 && (sharp === 1 || wanted(scene) === fine)) return;
    stop();
    redraw();
  };
  const stop = () => scene.scale.off(Phaser.Scale.Events.RESIZE, check);
  scene.scale.on(Phaser.Scale.Events.RESIZE, check);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, stop);
}

/** The visible size in logical points. */
export function viewSize(scene: Phaser.Scene): { width: number; height: number } {
  return { width: scene.scale.width / uiZoom(), height: scene.scale.height / uiZoom() };
}
