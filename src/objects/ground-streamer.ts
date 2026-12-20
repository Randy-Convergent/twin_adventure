import * as Phaser from 'phaser';
import { chunksNear, groundKey, type PaintedGround } from '../services/painted-ground';

/**
 * Streams the painted ground pictures in and out around the camera.
 *
 * Phaser idea: a scene's loader (this.load) is not only for preload(). You can queue files at any
 * time and call load.start(); each file fires 'filecomplete-image-<key>' when it is ready. Textures
 * stay in the game-wide TextureManager until removed, so far chunks are removed to free memory.
 */
export class GroundStreamer {
  private images = new Map<number, Phaser.GameObjects.Image>();
  private loading = new Set<number>();
  private nextCheck = 0;

  constructor(private scene: Phaser.Scene, private info: PaintedGround, private baseUrl: string, private depth: number) {
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.clear());
  }

  /** Call from update(); checks a few times a second. */
  update(time: number, force = false): void {
    if (!force && time < this.nextCheck) return;
    this.nextCheck = time + 200;
    const view = this.scene.cameras.main.worldView;
    const keep = new Set(chunksNear(this.info, view, this.info.size * 1.5));
    for (const i of chunksNear(this.info, view, this.info.size * 0.5)) this.want(i);
    for (const [i, img] of this.images) {
      if (keep.has(i)) continue;
      img.destroy();
      this.images.delete(i);
      if (this.scene.textures.exists(groundKey(i))) this.scene.textures.remove(groundKey(i));
    }
  }

  private want(i: number): void {
    if (this.images.has(i) || this.loading.has(i)) return;
    const key = groundKey(i);
    if (this.scene.textures.exists(key)) {
      this.show(i);
      return;
    }
    this.loading.add(i);
    this.scene.load.image(key, `${this.baseUrl}${this.info.chunks[i]!.file}`);
    this.scene.load.once(`filecomplete-image-${key}`, () => {
      this.loading.delete(i);
      this.show(i);
    });
    this.scene.load.once(Phaser.Loader.Events.COMPLETE, () => this.loading.delete(i)); // a failed file: try again later
    if (!this.scene.load.isLoading()) this.scene.load.start();
  }

  private show(i: number): void {
    if (this.images.has(i) || !this.scene.sys.isActive() || !this.scene.textures.exists(groundKey(i))) return;
    const c = this.info.chunks[i]!;
    this.images.set(i, this.scene.add.image(c.x, c.y, groundKey(i)).setOrigin(0).setScale(this.info.scale).setDepth(this.depth));
  }

  private clear(): void {
    for (const img of this.images.values()) img.destroy();
    this.images.clear();
    this.loading.clear();
  }
}
