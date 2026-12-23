import * as Phaser from 'phaser';
import tileNames from '../../tools/art/tile_names.json';
import { isWindow } from '../services/holiday-lights';
import { pictures } from '../services/snow';
import type { Sky } from '../services/daylight';

const LIGHT = 'night-light';
const LIGHT_SIZE = 256;

/** A soft round light, bright in the middle and fading out. Drawn small and scaled up. */
function makeLight(scene: Phaser.Scene): void {
  if (scene.textures.exists(LIGHT)) return;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = LIGHT_SIZE;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(LIGHT_SIZE / 2, LIGHT_SIZE / 2, 0, LIGHT_SIZE / 2, LIGHT_SIZE / 2, LIGHT_SIZE / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, LIGHT_SIZE, LIGHT_SIZE);
  scene.textures.addCanvas(LIGHT, canvas);
}

/** The windows of a house picture with the lamps on behind them, and nothing else. */
function litWindows(scene: Phaser.Scene, d: Uint8ClampedArray, name: string): string {
  const key = `windows-${name}`;
  if (scene.textures.exists(key)) return key;
  const p = pictures(tileNames).find((q) => q.name === name)!;
  const canvas = document.createElement('canvas');
  canvas.width = p.width;
  canvas.height = p.height;
  const ctx = canvas.getContext('2d')!;
  const out = ctx.createImageData(p.width, p.height);
  for (let y = 0; y < p.height; y++) {
    for (let x = 0; x < p.width; x++) {
      const i = p.at(x, y);
      if (d[i + 3]! > 200 && isWindow(d[i]!, d[i + 1]!, d[i + 2]!)) out.data.set([255, 214, 120, 255], (y * p.width + x) * 4);
    }
  }
  ctx.putImageData(out, 0, 0);
  scene.textures.addCanvas(key, canvas);
  return key;
}

/** Something that shines a little after dark, so it is easy to find: the twins, a clue. */
export interface Shining {
  of: { x: number; y: number; visible: boolean };
  /** How far the light reaches (pixels), how strong it is, and how far above the feet its middle is. */
  size: number;
  strength: number;
  up: number;
}

/**
 * Night over the neighborhood (when it is night: services/daylight.ts).
 *
 * Phaser idea: blend modes. A normal picture covers what is under it. One rectangle over the whole
 * view with MULTIPLY darkens the world like colored glass, and pictures drawn above it with ADD put
 * light back: their color is added to what is already there, so they look like they glow. The HUD
 * is another scene, on top, so its buttons and words stay as bright as in the day.
 */
export class Night {
  private shade: Phaser.GameObjects.Rectangle;
  /** The lit windows, and whatever addGlow() added. */
  private windows: { image: Phaser.GameObjects.Image; strength: number }[];
  private lights: { s: Shining; light: Phaser.GameObjects.Image }[];
  /** How dark it is now, 0 to 1. */
  dark = 0;

  constructor(private readonly scene: Phaser.Scene, depth: number, houses: readonly { name: string; x: number; y: number }[], pixels: Uint8ClampedArray, shining: readonly Shining[]) {
    makeLight(scene);
    this.shade = scene.add.rectangle(0, 0, 1, 1, 0xffffff).setOrigin(0).setDepth(depth).setBlendMode(Phaser.BlendModes.MULTIPLY).setVisible(false);
    // each house's lit windows twice: on the house, under anyone who stands in front, and faintly over the shade to shine
    this.windows = houses.flatMap((h) => {
      const image = (d: number) => scene.add.image(h.x, h.y, litWindows(scene, pixels, h.name)).setOrigin(0).setDepth(d).setVisible(false);
      return [{ image: image(0.4), strength: 1 }, { image: image(depth + 1).setBlendMode(Phaser.BlendModes.ADD), strength: 0.32 }];
    });
    this.lights = shining.map((s) => ({
      s, light: scene.add.image(0, 0, LIGHT).setDepth(depth + 1).setTint(0xffe2ae).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(s.size * 2, s.size * 2).setVisible(false),
    }));
  }

  /** Something else that shines after dark: a picture of only its light, drawn over the shade for as long as `of` is there. */
  addGlow(of: Phaser.GameObjects.Image, key: string, strength: number): void {
    const image = this.scene.add.image(of.x, of.y, key).setOrigin(of.originX, of.originY).setDepth(this.shade.depth + 1)
      .setBlendMode(Phaser.BlendModes.ADD).setVisible(this.dark > 0).setAlpha(this.dark * strength);
    const glow = { image, strength };
    this.windows.push(glow);
    of.once('destroy', () => {
      this.windows.splice(this.windows.indexOf(glow), 1);
      image.destroy();
    });
  }

  /** What the map popout leaves out: the map is always drawn as by day. */
  get hidden(): Phaser.GameObjects.GameObject[] {
    return [this.shade, ...this.windows.map((w) => w.image), ...this.lights.map((l) => l.light)];
  }

  /** Call every frame. */
  update({ dark, color }: Sky): void {
    const v = this.scene.cameras.main.worldView;
    const day = color[0] + color[1] + color[2] === 765;
    this.shade.setVisible(!day);
    if (!day) this.shade.setPosition(v.x - 8, v.y - 8).setSize(v.width + 16, v.height + 16).setFillStyle(Phaser.Display.Color.GetColor(...(color as [number, number, number])));
    if (dark !== this.dark) for (const { image, strength } of this.windows) image.setVisible(dark > 0).setAlpha(dark * strength);
    this.dark = dark;
    for (const { s, light } of this.lights) {
      light.setVisible(dark > 0 && s.of.visible);
      if (light.visible) light.setPosition(s.of.x, s.of.y - s.up).setAlpha(dark * s.strength);
    }
  }
}
