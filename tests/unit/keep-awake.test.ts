import { describe, expect, it, vi } from 'vitest';
import { IDLE_MS, KeepAwake } from '../../src/services/keep-awake';

const settle = () => new Promise((r) => setTimeout(r));
function screen(allowed = true) {
  const lock = { released: false, release: vi.fn(() => Promise.resolve()) };
  const s = { allowed, lock, request: vi.fn(() => (s.allowed ? Promise.resolve(lock) : Promise.reject(new Error('NotAllowedError')))) };
  return s;
}

describe('keeping the screen on', () => {
  it('asks once while a controller is used, and lets go after a long rest', async () => {
    const s = screen();
    const k = new KeepAwake(s);
    k.tick(false, 0);
    expect(s.request).not.toHaveBeenCalled();
    for (const t of [10, 20, 9_000]) { k.tick(true, t); await settle(); }
    expect(s.request).toHaveBeenCalledTimes(1);
    k.tick(false, 9_000 + IDLE_MS);
    expect(s.lock.release).not.toHaveBeenCalled();
    k.tick(false, 9_001 + IDLE_MS);
    expect(s.lock.release).toHaveBeenCalledTimes(1);
  });

  it('asks again after the browser took it back (the game was hidden)', async () => {
    const s = screen();
    const k = new KeepAwake(s);
    k.tick(true, 0);
    await settle();
    s.lock.released = true;
    k.tick(true, 6_000);
    expect(s.request).toHaveBeenCalledTimes(2);
  });

  it('asks at a touch when Safari said no, but only with a controller connected', async () => {
    const s = screen(false);
    const k = new KeepAwake(s);
    k.tick(true, 0);
    await settle();
    k.tick(true, 100); // not over and over
    expect(s.request).toHaveBeenCalledTimes(1);
    s.allowed = true;
    k.touched(200, false);
    expect(s.request).toHaveBeenCalledTimes(1);
    k.touched(200, true);
    expect(s.request).toHaveBeenCalledTimes(2);
  });

  it('does nothing in a browser without it', () => {
    expect(() => new KeepAwake(undefined).tick(true, 0)).not.toThrow();
  });
});
