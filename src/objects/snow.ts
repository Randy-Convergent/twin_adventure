import * as Phaser from 'phaser';
import tileNames from '../../tools/art/tile_names.json';
import { FLAKES, SNOW_FIELD, flakeAt, makeFlakes, snowGround, snowTiles, type Flake } from '../services/snow';

/**
 * The Phaser side of the snow (the rules are in services/snow.ts).
 *
 * Phaser idea: a texture doesn't have to come from a file. The browser's own 2D canvas can hold a
 * picture, let us change its pixels, and textures.addCanvas() turns it into a texture like any
 * other. So the snowy tiles are painted once from the normal ones, and switching the snow on or off
 * only tells the map which of the two pictures to use.
 */
type Paint = (pixels: Uint8ClampedArray) => void;

/** A copy of a loaded picture with its pixels changed. */
function repaint(scene: Phaser.Scene, from: string, to: string, paint: Paint): void {
  const source = scene.textures.get(from).getSourceImage() as HTMLImageElement;
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  // willReadFrequently keeps the canvas in ordinary memory, where reading its pixels is quick
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  paint(pixels.data);
  ctx.putImageData(pixels, 0, 0);
  scene.textures.addCanvas(to, canvas);
}

export const SNOWY_TILES = 'tiles-snow';

/** The snowy tileset, painted the first time it is asked for. */
export function snowyTiles(scene: Phaser.Scene): Phaser.Textures.Texture {
  if (!scene.textures.exists(SNOWY_TILES)) repaint(scene, 'tiles', SNOWY_TILES, (d) => snowTiles(d, tileNames));
  return scene.textures.get(SNOWY_TILES);
}

/** The snowy copy of one of the painted ground pictures. */
export function snowyGround(scene: Phaser.Scene, from: string, to: string): void {
  repaint(scene, from, to, snowGround);
}

const PATCH = 'snow-patch';

/** A bare patch where the snow has melted. Clues and lost things lie on one, so they are as easy to see as on grass. */
export function grassPatch(scene: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Image {
  if (!scene.textures.exists(PATCH)) {
    const g = scene.make.graphics({}, false);
    const blob = (color: number, w: number, h: number) => {
      const edge = Array.from({ length: 28 }, (_, i) => {
        const a = (i / 28) * Math.PI * 2;
        const r = 1 + Math.sin(i * 2.4) * 0.07;
        return new Phaser.Math.Vector2(56 + Math.cos(a) * w * r, 34 + Math.sin(a) * h * r);
      });
      g.fillStyle(color, 1).fillPoints(edge, true);
    };
    blob(0xc3d3ea, 53, 31);
    blob(0x5da42c, 48, 27);
    blob(0x6abe30, 45, 24);
    g.fillStyle(0x4b9628, 1);
    for (let i = 0; i < 14; i++) g.fillRect(22 + ((i * 37) % 68), 18 + ((i * 23) % 32), 2, 4);
    g.generateTexture(PATCH, 112, 68);
    g.destroy();
  }
  return scene.add.image(x, y, PATCH).setDepth(-0.5).setVisible(false);
}

const FLAKE = 'snowflakes';
const SIZES = [4, 6, 9];

/**
 * Falling snow. Phaser idea: a Blitter draws many copies ("bobs") of one small picture in a single
 * go, with none of the extras a sprite has, so a sky full of flakes costs about as much as one sprite.
 */
export class Snowfall {
  private blitter: Phaser.GameObjects.Blitter;
  private flakes: { f: Flake; bobs: Phaser.GameObjects.Bob[] }[];

  constructor(private readonly scene: Phaser.Scene, depth: number) {
    if (!scene.textures.exists(FLAKE)) {
      const g = scene.make.graphics({}, false);
      SIZES.forEach((s, i) => {
        // a soft blue edge, so a flake shows against the white ground too
        g.fillStyle(0x9db8de, 0.75).fillCircle(8 + i * 16, 8, s / 2 + 1.5);
        g.fillStyle(0xffffff, 1).fillCircle(8 + i * 16, 8, s / 2);
      });
      g.generateTexture(FLAKE, 48, 16);
      g.destroy();
      SIZES.forEach((_, i) => scene.textures.get(FLAKE).add(i, 0, i * 16, 0, 16, 16));
    }
    this.blitter = scene.add.blitter(0, 0, FLAKE, 0).setDepth(depth);
    this.flakes = makeFlakes(FLAKES).map((f) => ({ f, bobs: [] }));
  }

  get picture(): Phaser.GameObjects.Blitter {
    return this.blitter;
  }

  /** Call every frame. The square of flakes repeats as often as it takes to fill the view (the drone flies high and sees more). */
  update(time: number): void {
    const v = this.scene.cameras.main.worldView;
    const cols = Math.ceil((v.width + 32) / SNOW_FIELD);
    const rows = Math.ceil((v.height + 32) / SNOW_FIELD);
    for (const { f, bobs } of this.flakes) {
      while (bobs.length < cols * rows) bobs.push(this.blitter.create(0, 0, f.size));
      const at = flakeAt(f, time, v.x - 16, v.y - 16);
      bobs.forEach((b, i) => {
        b.x = at.x + (i % cols) * SNOW_FIELD - 8;
        b.y = at.y + Math.floor(i / cols) * SNOW_FIELD - 8;
        b.setVisible(i < cols * rows);
      });
    }
  }

  destroy(): void {
    this.blitter.destroy();
  }
}
