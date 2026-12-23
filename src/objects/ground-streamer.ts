import * as Phaser from 'phaser';
import { chunksNear, groundKey, type PaintedGround } from '../services/painted-ground';
import { snowyGround } from './snow';

/**
 * Streams the painted ground pictures in and out around the camera.
 *
 * Phaser idea: a scene's loader (this.load) is not only for preload(). You can queue files at any
 * time and call load.start(); each file fires 'filecomplete-image-<key>' when it is ready. Textures
 * stay in the game-wide TextureManager until removed, so far chunks are removed to free memory.
 *
 * With snow on, each picture gets its snow when it arrives (objects/snow.ts), one per frame so the
 * walk stays smooth, and only the snowy copy is kept.
 */
export class GroundStreamer {
  private images = new Map<number, Phaser.GameObjects.Image>();
  private loading = new Set<number>();
  private nextCheck = 0;
  private snow = false;
  /** Loaded pictures waiting for their snow. */
  private bare: number[] = [];

  constructor(private scene: Phaser.Scene, private info: PaintedGround, private baseUrl: string, private depth: number) {
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.clear());
  }

  /** The key of chunk i's picture as it looks now. */
  private key(i: number): string {
    return this.snow ? `${groundKey(i)}-snow` : groundKey(i);
  }

  /** Switch between the snowy and the plain pictures. They come back in from around the camera. */
  setSnow(on: boolean): void {
    if (on === this.snow) return;
    this.clear();
    this.snow = on;
    this.nextCheck = 0;
  }

  private drop(i: number): void {
    for (const key of [groundKey(i), `${groundKey(i)}-snow`]) if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
  }

  /** Call from update(); checks a few times a second. */
  update(time: number, force = false): void {
    const next = this.bare.shift();
    if (next !== undefined && this.scene.textures.exists(groundKey(next))) {
      snowyGround(this.scene, groundKey(next), this.key(next));
      this.scene.textures.remove(groundKey(next));
      this.show(next);
    }
    if (!force && time < this.nextCheck) return;
    this.nextCheck = time + 200;
    const view = this.scene.cameras.main.worldView;
    const keep = new Set(chunksNear(this.info, view, this.info.size * 1.5));
    for (const i of chunksNear(this.info, view, this.info.size * 0.5)) this.want(i);
    for (const [i, img] of this.images) {
      if (keep.has(i)) continue;
      img.destroy();
      this.images.delete(i);
      this.drop(i);
    }
  }

  private want(i: number): void {
    if (this.images.has(i) || this.loading.has(i) || this.bare.includes(i)) return;
    const key = groundKey(i);
    if (this.scene.textures.exists(this.key(i)) || this.scene.textures.exists(key)) {
      this.arrived(i);
      return;
    }
    this.loading.add(i);
    this.scene.load.image(key, `${this.baseUrl}${this.info.chunks[i]!.file}`);
    this.scene.load.once(`filecomplete-image-${key}`, () => {
      this.loading.delete(i);
      this.arrived(i);
    });
    this.scene.load.once(Phaser.Loader.Events.COMPLETE, () => this.loading.delete(i)); // a failed file: try again later
    if (!this.scene.load.isLoading()) this.scene.load.start();
  }

  /** Chunk i's picture is here: show it, or have it snowed on first. */
  private arrived(i: number): void {
    if (this.scene.textures.exists(this.key(i))) this.show(i);
    else if (!this.bare.includes(i)) this.bare.push(i);
  }

  private show(i: number): void {
    if (this.images.has(i) || !this.scene.sys.isActive() || !this.scene.textures.exists(this.key(i))) return;
    const c = this.info.chunks[i]!;
    this.images.set(i, this.scene.add.image(c.x, c.y, this.key(i)).setOrigin(0).setScale(this.info.scale).setDepth(this.depth));
  }

  private clear(): void {
    for (const [i, img] of this.images) {
      img.destroy();
      this.drop(i);
    }
    this.images.clear();
    this.loading.clear();
    this.bare = [];
  }
}
