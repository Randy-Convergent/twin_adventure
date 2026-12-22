import { describe, expect, it } from 'vitest';
import { Fader } from '../../src/services/fader';

describe('Fader', () => {
  it('moves the volume evenly, stops exactly at the end, then says so once', () => {
    const f = new Fader();
    const sound = { volume: 0.4 };
    let done = 0;
    f.fade(sound, 0, 400, () => done++);
    f.step(100);
    expect(sound.volume).toBeCloseTo(0.3);
    expect(done).toBe(0);
    f.step(1000);
    expect(sound.volume).toBe(0);
    f.step(100);
    expect(done).toBe(1);
  });

  it('turns around when a new fade starts halfway: the first one never finishes', () => {
    const f = new Fader();
    const sound = { volume: 1 };
    let paused = false;
    f.fade(sound, 0, 400, () => (paused = true));
    f.step(200);
    f.fade(sound, 1, 400);
    f.step(200);
    expect(sound.volume).toBeCloseTo(0.75);
    f.step(400);
    expect(sound.volume).toBe(1);
    expect(paused).toBe(false);
  });

  it('leaves a dropped sound alone, even when it is dropped by another fade ending', () => {
    const f = new Fader();
    const [a, b] = [{ volume: 1 }, { volume: 1 }];
    f.fade(a, 0, 100, () => f.drop(b));
    f.fade(b, 0, 100);
    f.step(100);
    expect(b.volume).toBe(1);
  });
});
