import * as Phaser from 'phaser';
import tileNames from '../../tools/art/tile_names.json';
import { isWindow } from '../services/holiday-lights';
import { pictures } from '../services/snow';
import type { Sky } from '../services/daylight';
import { BEAM, beamAt, flashlightOn, held, swing } from '../services/flashlight';
import type { Character } from './character';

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

const BEAM_KEY = 'flashlight-beam';
const STICK = 'flashlight';
/**
 * How much a flashlight brightens red, green and blue. Night (NIGHT in services/daylight.ts) takes away most of the red and
 * least of the blue, so this gives back the most red: in the light things have their colors of the day, a little warm.
 */
const WARM = 0x8c630a;
/** How much of that there is where a twin stands: enough to see her, too little to look like a lamp. A little more when hers is off. */
const NEAR = { width: 110, height: 150, up: 46, strength: 0.4, alone: 0.65 } as const;

/** The light of a flashlight, pointing right, and the flashlight itself. */
function makeFlashlight(scene: Phaser.Scene): void {
  if (scene.textures.exists(BEAM_KEY)) return;
  const canvas = document.createElement('canvas');
  canvas.width = BEAM.length;
  canvas.height = BEAM.half * 2;
  const ctx = canvas.getContext('2d')!;
  const out = ctx.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) out.data.set([255, 255, 255, Math.round(beamAt(x, y + 0.5 - BEAM.half) * 255)], (y * canvas.width + x) * 4);
  }
  ctx.putImageData(out, 0, 0);
  scene.textures.addCanvas(BEAM_KEY, canvas);

  const g = scene.make.graphics({}, false);
  g.fillStyle(0x1d1b2e, 1).fillRect(0, 2, 15, 8).fillRect(13, 0, 7, 12);
  g.fillStyle(0xe4574c, 1).fillRect(2, 4, 11, 4).fillStyle(0xc9ccd6, 1).fillRect(14, 2, 3, 8).fillStyle(0xfff6c8, 1).fillRect(17, 2, 2, 8);
  g.generateTexture(STICK, 20, 12);
  g.destroy();
}

/**
 * Phaser idea: a blend mode of our own. ADD lays the light's color over everything like fog. Real
 * light makes what it falls on brighter and leaves black things black, so this one multiplies: a
 * pixel becomes itself times (1 + the light). Snow turns bright, a road stays dark.
 */
const litBy = new WeakMap<object, number>();
function lightBlend(scene: Phaser.Scene): number {
  const r = scene.sys.renderer;
  if (!(r instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return Phaser.BlendModes.ADD;
  let mode = litBy.get(r);
  if (mode === undefined) {
    mode = r.addBlendMode([r.gl.DST_COLOR, r.gl.ONE], r.gl.FUNC_ADD);
    litBy.set(r, mode);
  }
  return mode;
}

interface Flashlight {
  who: Character;
  beam: Phaser.GameObjects.Image[];
  near: Phaser.GameObjects.Image;
  stick: Phaser.GameObjects.Image;
  angle: number;
}

/** Something that shines a little after dark, so it is easy to find: a clue. */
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
  private flashlights: Flashlight[];
  /** How dark it is now, 0 to 1. */
  dark = 0;

  constructor(private readonly scene: Phaser.Scene, depth: number, houses: readonly { name: string; x: number; y: number }[], pixels: Uint8ClampedArray, shining: readonly Shining[], twins: readonly Character[]) {
    makeLight(scene);
    makeFlashlight(scene);
    this.shade = scene.add.rectangle(0, 0, 1, 1, 0xffffff).setOrigin(0).setDepth(depth).setBlendMode(Phaser.BlendModes.MULTIPLY).setVisible(false);
    // each house's lit windows twice: on the house, under anyone who stands in front, and faintly over the shade to shine
    this.windows = houses.flatMap((h) => {
      const image = (d: number) => scene.add.image(h.x, h.y, litWindows(scene, pixels, h.name)).setOrigin(0).setDepth(d).setVisible(false);
      return [{ image: image(0.4), strength: 1 }, { image: image(depth + 1).setBlendMode(Phaser.BlendModes.ADD), strength: 0.32 }];
    });
    this.lights = shining.map((s) => ({
      s, light: scene.add.image(0, 0, LIGHT).setDepth(depth + 1).setTint(0xffe2ae).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(s.size * 2, s.size * 2).setVisible(false),
    }));
    const blend = lightBlend(scene);
    const lit = (key: string) => scene.add.image(0, 0, key).setDepth(depth + 1).setTint(WARM).setBlendMode(blend).setVisible(false);
    this.flashlights = twins.map((who) => ({
      who, angle: held(who.dir).angle,
      // twice, because once can only double what is there, and red needs more
      beam: [0, 1].map(() => lit(BEAM_KEY).setOrigin(0, 0.5)),
      near: lit(LIGHT).setDisplaySize(NEAR.width, NEAR.height),
      stick: scene.add.image(0, 0, STICK).setOrigin(0.3, 0.5).setVisible(false),
    }));
    // after everyone has moved, so the light doesn't trail a frame behind
    const point = (_time: number, dtMs: number) => this.pointFlashlights(dtMs);
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, point);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.POST_UPDATE, point));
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
    return [this.shade, ...this.windows.map((w) => w.image), ...this.lights.map((l) => l.light), ...this.flashlights.flatMap((f) => [...f.beam, f.near, f.stick])];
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
    this.pointFlashlights(0);
  }

  /** Each twin's flashlight follows her hand and swings to where she faces. */
  private pointFlashlights(dtMs: number): void {
    this.flashlights.forEach((f, i) => {
      const { sprite, dir } = f.who;
      const { hand, from, angle } = held(dir);
      f.angle = swing(f.angle, angle, dtMs);
      const near = this.dark > 0 && sprite.visible;
      const on = near && flashlightOn(i);
      f.near.setVisible(near);
      for (const b of f.beam) b.setVisible(on);
      // on a bike she sits higher (her picture's origin moves), and the light is the bike's
      const lift = (sprite.originY - 1) * sprite.height;
      f.stick.setVisible(on && lift === 0);
      if (!near) return;
      const [x, y] = [sprite.x, sprite.y - lift];
      for (const b of f.beam) b.setPosition(x + from.x, y + from.y).setRotation(f.angle).setAlpha(this.dark);
      f.near.setPosition(x, y - NEAR.up).setAlpha(this.dark * (on ? NEAR.strength : NEAR.alone));
      f.stick.setPosition(x + hand.x, y + hand.y).setRotation(f.angle).setAlpha(Math.min(1, this.dark * 3)).setDepth(sprite.depth + (dir === 'up' ? -0.2 : 0.2));
    });
  }
}
