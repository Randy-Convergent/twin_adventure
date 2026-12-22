/**
 * Fades sounds in and out. Plain TypeScript with no Phaser in it (tests/unit/fader.test.ts); the
 * AudioDirector calls `step` once a frame.
 *
 * Phaser's tweens could do this too, but a tween belongs to a scene: it stops when its scene pauses
 * or closes, which would leave a tune stuck half-faded. Music outlives scenes, so its fades do too.
 */
export interface Fadeable {
  volume: number;
}

interface Fade {
  from: number;
  to: number;
  ms: number;
  t: number;
  then?: () => void;
}

export class Fader {
  private readonly fades = new Map<Fadeable, Fade>();

  /** Moves a sound's volume to `to` over `ms`, then calls `then`. A new fade replaces the old one, whose `then` is dropped. */
  fade(sound: Fadeable, to: number, ms: number, then?: () => void): void {
    this.fades.set(sound, { from: sound.volume, to, ms, t: 0, then });
  }

  /** Forget a sound's fade (it is about to be destroyed, or its volume was set by hand). */
  drop(sound: Fadeable): void {
    this.fades.delete(sound);
  }

  step(dtMs: number): void {
    for (const [sound, f] of [...this.fades]) {
      if (this.fades.get(sound) !== f) continue; // a `then` earlier in this frame dropped or replaced it
      f.t += dtMs;
      const k = Math.min(1, f.t / f.ms);
      sound.volume = f.from + (f.to - f.from) * k;
      if (k < 1) continue;
      this.fades.delete(sound);
      f.then?.();
    }
  }
}
