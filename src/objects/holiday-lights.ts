import * as Phaser from 'phaser';
import tileNames from '../../tools/art/tile_names.json';
import { TILE } from '../config';
import { doorOf, isHouse, pick, roofBulbs, treeBulbs, type Point } from '../services/holiday-lights';
import { pictures } from '../services/snow';
import { BULBS } from './christmas-tree';

type Layer = Phaser.Tilemaps.TilemapLayer | Phaser.Tilemaps.TilemapGPULayer;

const INK = 0x1d1b2e;
const BULB = 'holiday-bulbs';
const GLOW = 'holiday-glow';
const DECOR = 'holiday-decor';
/** One bulb's square on its picture. */
const B = 18;
/** The square of the light a bulb gives off after dark. */
const G = 44;
/** How often the lights change (ms), and how far past the edge of the view they are hung (pixels). */
const BLINK_MS = 550;
const MARGIN = 320;

const PIECES = { wreath: [0, 0, 32, 36], cane: [32, 0, 22, 46], deer: [54, 0, 62, 66], snowman: [116, 0, 48, 66] } as const;

function makeTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists(BULB)) return;
  let g = scene.make.graphics({}, false);
  BULBS.forEach((c, i) => {
    const x = i * B + B / 2;
    g.fillStyle(c, 0.35).fillCircle(x, B / 2, 8).fillStyle(INK, 1).fillCircle(x, B / 2, 4.5);
    g.fillStyle(c, 1).fillCircle(x, B / 2, 3.5).fillStyle(0xffffff, 0.85).fillCircle(x - 1, B / 2 - 1, 1.2);
    // the same bulb while it is dim
    g.fillStyle(INK, 1).fillCircle(x, B * 1.5, 4.5).fillStyle(c, 0.6).fillCircle(x, B * 1.5, 3.5);
  });
  g.generateTexture(BULB, B * BULBS.length, B * 2);
  g.destroy();
  for (let i = 0; i < BULBS.length * 2; i++) scene.textures.get(BULB).add(i, 0, (i % BULBS.length) * B, Math.floor(i / BULBS.length) * B, B, B);

  // after dark each bulb also shines: a bright middle and a soft light around it, one row of bright ones and one of dim
  const canvas = document.createElement('canvas');
  canvas.width = G * BULBS.length;
  canvas.height = G * 2;
  const ctx = canvas.getContext('2d')!;
  BULBS.forEach((c, i) => [0.75, 0.22].forEach((a, row) => {
    const [x, y] = [i * G + G / 2, row * G + G / 2];
    const rgb = `${c >> 16},${(c >> 8) & 255},${c & 255}`;
    const light = ctx.createRadialGradient(x, y, 0, x, y, G / 2);
    light.addColorStop(0, `rgba(${rgb},${a})`);
    light.addColorStop(0.16, `rgba(${rgb},${a})`);
    light.addColorStop(0.22, `rgba(${rgb},${a * 0.38})`);
    light.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = light;
    ctx.fillRect(i * G, row * G, G, G);
  }));
  const glow = scene.textures.addCanvas(GLOW, canvas)!;
  for (let i = 0; i < BULBS.length * 2; i++) glow.add(i, 0, (i % BULBS.length) * G, Math.floor(i / BULBS.length) * G, G, G);

  g = scene.make.graphics({}, false);
  // a wreath with a red bow
  g.lineStyle(10, INK, 1).strokeCircle(16, 15, 10).lineStyle(7, 0x2f7d50, 1).strokeCircle(16, 15, 10);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    g.fillStyle(i % 3 ? 0x4fae6a : 0xffd166, 1).fillCircle(16 + Math.cos(a) * 10, 15 + Math.sin(a) * 10, 2);
  }
  g.fillStyle(INK, 1).fillTriangle(16, 25, 5, 19, 5, 33).fillTriangle(16, 25, 27, 19, 27, 33);
  g.fillStyle(0xe4574c, 1).fillTriangle(16, 25, 7, 21, 7, 31).fillTriangle(16, 25, 25, 21, 25, 31).fillCircle(16, 25, 3.5);
  // a candy cane
  const cane = (w: number, c: number) => {
    g.lineStyle(w, c, 1).beginPath();
    g.moveTo(38, 44).lineTo(38, 11).arc(43.5, 11, 5.5, Math.PI, 0, false).lineTo(49, 15).strokePath();
  };
  cane(8, INK);
  cane(5, 0xffffff);
  g.lineStyle(3, 0xe4574c, 1);
  for (let y = 16; y < 44; y += 7) g.lineBetween(35.5, y + 2, 40.5, y - 2);
  g.lineBetween(39, 7, 42, 10).lineBetween(45, 5, 46, 9).lineBetween(47, 14, 51, 12);
  // a reindeer made of lights
  const deer = (w: number, c: number, a = 1) => {
    g.lineStyle(w, c, a);
    const o = PIECES.deer[0];
    const line = (...p: number[]) => {
      g.beginPath().moveTo(o + p[0]!, p[1]!);
      for (let i = 2; i < p.length; i += 2) g.lineTo(o + p[i]!, p[i + 1]!);
      g.strokePath();
    };
    line(12, 62, 14, 44, 12, 34, 38, 33, 44, 20, 56, 23, 55, 27, 47, 29, 42, 44, 44, 62);
    line(20, 62, 20, 45, 36, 45, 37, 62);
    line(12, 34, 7, 29);
    line(45, 20, 42, 6);
    line(43, 12, 36, 7);
    line(47, 20, 52, 7);
    line(50, 13, 57, 9);
  };
  deer(8, 0xffd98a, 0.4);
  deer(5, INK);
  deer(3, 0xfff3c9);
  g.fillStyle(0xff6b6b, 1).fillCircle(54 + 56, 24, 3.5);
  // a snowman with a scarf
  const x = 116 + 24;
  g.fillStyle(0x1d2b52, 0.22).fillEllipse(x, 61, 44, 10);
  for (const [cy, r] of [[47, 16], [27, 12], [12, 9]] as const) {
    g.fillStyle(INK, 1).fillCircle(x, cy, r + 2).fillStyle(0xd3e0f2, 1).fillCircle(x, cy, r).fillStyle(0xffffff, 1).fillCircle(x - 1.5, cy - 1.5, r - 2);
  }
  g.lineStyle(3, 0x7a4a2b, 1).lineBetween(x - 11, 27, x - 22, 19).lineBetween(x + 11, 27, x + 22, 19);
  g.fillStyle(0xe4574c, 1).fillRect(x - 10, 18, 20, 5).fillRect(x + 3, 20, 5, 13);
  g.fillStyle(INK, 1).fillCircle(x - 3.5, 10, 1.6).fillCircle(x + 3.5, 10, 1.6).fillCircle(x, 32, 1.6).fillCircle(x, 42, 1.8).fillCircle(x, 50, 1.8);
  g.fillStyle(0xff9f45, 1).fillTriangle(x, 12, x, 15, x + 9, 14);
  g.generateTexture(DECOR, 164, 66);
  g.destroy();
  for (const [name, [px, py, w, h]] of Object.entries(PIECES)) scene.textures.get(DECOR).add(name, 0, px, py, w, h);
}

interface Lit {
  /** The top left corner in the world, and the bulbs measured from there. */
  x: number;
  y: number;
  w: number;
  h: number;
  bulbs: readonly Point[];
  tree: boolean;
}

/**
 * The Christmas lights and decorations, and the snowmen that come with the snow. The strings on
 * the roofs, trees and bushes are worked out from the tile pictures (services/holiday-lights.ts).
 *
 * Phaser idea: the whole neighborhood has thousands of bulbs, so only the ones near the camera
 * exist. They are "bobs" in a Blitter (see Snowfall in snow.ts): when the camera has moved on, the
 * strings around it are hung again. Making them blink only changes which little picture each bob shows.
 */
export class HolidayLights {
  /** Bulbs on houses and bushes go under the people; those in trees go over them, like the leaves. */
  private low: Phaser.GameObjects.Blitter;
  private high: Phaser.GameObjects.Blitter;
  /** The light the bulbs and the reindeer give off after dark, over the shade of the night (objects/night.ts). */
  private glow: Phaser.GameObjects.Blitter;
  private shining: Phaser.GameObjects.Image[] = [];
  /** Every house on the map, and the pixels of the tileset (for the lit windows). */
  readonly houses: { name: string; x: number; y: number }[] = [];
  pixels!: Uint8ClampedArray;
  private lit: Lit[] = [];
  private bobs: { bob: Phaser.GameObjects.Bob; glow: Phaser.GameObjects.Bob; n: number }[] = [];
  private decor: Phaser.GameObjects.Image[] = [];
  private snowmen: Phaser.GameObjects.Image[] = [];
  private on = false;
  private dark = 0;
  private hungAt?: Phaser.Geom.Rectangle;
  private blink = -1;

  /** `free(x, y)`: may something stand on this tile? (Open grass, away from anything the twins need to find.) */
  constructor(private readonly scene: Phaser.Scene, solid: Layer, above: Layer, firstGid: number, aboveDepth: number, private readonly glowDepth: number, free: (x: number, y: number) => boolean) {
    makeTextures(scene);
    this.low = scene.add.blitter(0, 0, BULB, 0).setDepth(0.5);
    this.high = scene.add.blitter(0, 0, BULB, 0).setDepth(aboveDepth + 1);
    this.glow = scene.add.blitter(0, 0, GLOW, 0).setDepth(glowDepth).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    this.plan(solid, above, firstGid, free);
  }

  private plan(solid: Layer, above: Layer, firstGid: number, free: (x: number, y: number) => boolean): void {
    const source = this.scene.textures.get('tiles').getSourceImage() as HTMLImageElement;
    const canvas = document.createElement('canvas');
    canvas.width = source.width;
    canvas.height = source.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(source, 0, 0);
    const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    this.pixels = d;
    const pics = new Map(pictures(tileNames).map((p) => [p.name, p]));

    const houses = new Map([...pics.values()].filter((p) => isHouse(p.name)).map((p) => [p.name, { p, bulbs: roofBulbs(d, p), door: doorOf(d, p) }]));
    const boxes: { x: number; y: number; w: number; h: number }[] = [];
    solid.forEachTile((t) => {
      const corner = /^(\w+)_0_0$/.exec(tileNames[t.index - firstGid] ?? '');
      const house = corner && houses.get(corner[1]!);
      if (!house) return;
      const [w, h] = [house.p.width / TILE, house.p.height / TILE];
      boxes.push({ x: t.x, y: t.y, w, h });
      this.houses.push({ name: house.p.name, x: t.x * TILE, y: t.y * TILE });
      this.lit.push({ x: t.x * TILE, y: t.y * TILE, w: house.p.width, h: house.p.height, bulbs: house.bulbs, tree: false });
      this.dressYard(house.p.name, t.x, t.y, w, h, house.door, free);
    });

    // some of the trees and bushes close to a house
    const leaves = (names: string[]) => {
      const parts = names.map((n) => pics.get(n)!);
      return treeBulbs(TILE, TILE * parts.length, (x, y) => {
        const i = parts[Math.floor(y / TILE)]!.at(x, y % TILE);
        return d[i + 3]! > 200 && d[i + 1]! > d[i]! + 12;
      });
    };
    const near = (x: number, y: number, r: number) => boxes.some((b) => x >= b.x - r && x < b.x + b.w + r && y >= b.y - r && y < b.y + b.h + r);
    const tree: Record<string, Point[]> = {
      tree_top: leaves(['tree_top', 'tree_trunk']), fir_top: leaves(['fir_top', 'fir_trunk']), sapling_top: leaves(['sapling_top', 'sapling_trunk']),
    };
    const bush = leaves(['bush']);
    above.forEachTile((t) => {
      const bulbs = tree[tileNames[t.index - firstGid] ?? ''];
      if (bulbs && near(t.x, t.y, 5) && pick(t.x, t.y) < 0.7) this.lit.push({ x: t.x * TILE, y: t.y * TILE, w: TILE, h: TILE * 2, bulbs, tree: true });
    });
    solid.forEachTile((t) => {
      if (tileNames[t.index - firstGid] === 'bush' && near(t.x, t.y, 2) && pick(t.x, t.y) < 0.7) {
        this.lit.push({ x: t.x * TILE, y: t.y * TILE, w: TILE, h: TILE, bulbs: bush, tree: false });
      }
    });
  }

  /** A wreath and candy canes at the front door, and a reindeer or a snowman on the lawn between the house and its street. */
  private dressYard(name: string, x: number, y: number, w: number, h: number, door: Point | undefined, free: (x: number, y: number) => boolean): void {
    const add = (list: Phaser.GameObjects.Image[], piece: keyof typeof PIECES, px: number, py: number, depth: number) =>
      list.push(this.scene.add.image(px, py, DECOR, piece).setOrigin(0.5, 1).setDepth(depth).setVisible(false));
    if (door) {
      add(this.decor, 'wreath', x * TILE + door.x, y * TILE + door.y + 14, 0.6);
      for (const side of [-1, 1]) add(this.decor, 'cane', x * TILE + door.x + side * 38, (y + h) * TILE + 20, (y + h) * TILE + 20);
    }
    const lawn: Point[] = [];
    const across = /^s[rl]|^ellie/.test(name);
    for (let out = 0; out < 3; out++) {
      for (let k = 0; k < (across ? h : w); k++) {
        const c = across ? { x: /^sl/.test(name) ? x - 1 - out : x + w + out, y: y + k } : { x: x + k, y: /^up/.test(name) ? y - 1 - out : y + h + out };
        if (free(c.x, c.y)) lawn.push(c);
      }
    }
    lawn.sort((a, b) => pick(a.x, a.y) - pick(b.x, b.y));
    const home = name === 'home';
    const stand = (list: Phaser.GameObjects.Image[], piece: 'deer' | 'snowman', at?: Point) => {
      if (!at) return;
      add(list, piece, at.x * TILE + TILE / 2, at.y * TILE + TILE - 6, at.y * TILE + TILE - 8);
      if (piece !== 'deer') return;
      add(this.shining, piece, at.x * TILE + TILE / 2, at.y * TILE + TILE - 6, this.glowDepth);
      this.shining[this.shining.length - 1]!.setBlendMode(Phaser.BlendModes.ADD);
    };
    if (home || pick(x, y) < 0.55) stand(this.decor, 'deer', lawn[0]);
    if (home || pick(y, x) < 0.45) stand(this.snowmen, 'snowman', lawn.find((c) => Math.abs(c.x - lawn[0]!.x) + Math.abs(c.y - lawn[0]!.y) > 1));
  }

  /** What the map popout leaves out: the strings of bulbs, and everything that shines after dark. */
  get hidden(): Phaser.GameObjects.GameObject[] {
    return [this.low, this.high, this.glow, ...this.shining];
  }

  /** How many bulbs are hung around the camera right now (for the browser test). */
  get bulbs(): number {
    return this.bobs.length;
  }

  show(lights: boolean, snowmen: boolean): void {
    for (const p of this.decor) p.setVisible(lights);
    for (const s of this.snowmen) s.setVisible(snowmen);
    this.on = lights;
    this.hungAt = undefined;
    if (!lights) this.takeDown();
    this.update(this.scene.time.now, this.dark); // now, not on the next frame: the menu may have World paused
  }

  private takeDown(): void {
    this.low.clear();
    this.high.clear();
    this.glow.clear();
    this.bobs = [];
  }

  /** Call every frame. `dark`: 0 by day, 1 at night. */
  update(time: number, dark: number): void {
    this.dark = dark;
    const shine = this.on && dark > 0;
    this.glow.setVisible(shine).setAlpha(dark);
    if (shine || this.shining[0]?.visible) for (const s of this.shining) s.setVisible(shine).setAlpha(dark * 0.75);
    if (!this.on) return;
    const v = this.scene.cameras.main.worldView;
    const h = this.hungAt;
    const blink = Math.floor(time / BLINK_MS);
    if (!h || v.x < h.x || v.y < h.y || v.right > h.right || v.bottom > h.bottom) this.hang(v);
    else if (blink === this.blink) return;
    this.blink = blink;
    const colors = BULBS.length;
    // every third bulb is dim, and which ones moves along the string
    for (const { bob, glow, n } of this.bobs) {
      const frame = (n % colors) + ((n + blink) % 3 ? 0 : colors);
      bob.setFrame(frame);
      glow.setFrame(frame);
    }
  }

  private hang(v: Phaser.Geom.Rectangle): void {
    this.takeDown();
    const box = new Phaser.Geom.Rectangle(v.x - MARGIN, v.y - MARGIN, v.width + MARGIN * 2, v.height + MARGIN * 2);
    this.hungAt = box;
    for (const l of this.lit) {
      if (l.x > box.right || l.y > box.bottom || l.x + l.w < box.x || l.y + l.h < box.y) continue;
      const blitter = l.tree ? this.high : this.low;
      l.bulbs.forEach((b, n) => this.bobs.push({
        bob: blitter.create(l.x + b.x - B / 2, l.y + b.y - B / 2, 0), glow: this.glow.create(l.x + b.x - G / 2, l.y + b.y - G / 2, 0), n,
      }));
    }
  }
}
