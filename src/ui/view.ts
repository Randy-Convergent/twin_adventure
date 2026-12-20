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

/** The visible size in logical points. */
export function viewSize(scene: Phaser.Scene): { width: number; height: number } {
  return { width: scene.scale.width / UI_ZOOM, height: scene.scale.height / UI_ZOOM };
}
