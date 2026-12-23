import { describe, expect, it } from 'vitest';
import {
  KEYS, NO_INPUT, PAD, PadReader, connectedPads, keyAxes, keyButton, leash, loadPlayerCount, padsForTwo, savePlayerCount, type KeyValueStore, type PadState,
} from '../../src/services/players';

function pad(pressed: number[] = [], axes: number[] = [0, 0]): PadState {
  return { axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i) })) };
}

describe('two-player keyboard', () => {
  it('splits the keyboard: WASD for player 1, the arrows for player 2', () => {
    const held = new Set(['KeyD', 'ArrowUp']);
    expect(keyAxes(KEYS.p1, held)).toEqual({ x: 1, y: 0 });
    expect(keyAxes(KEYS.p2, held)).toEqual({ x: 0, y: -1 });
    expect(keyAxes(KEYS.one, held)).toEqual({ x: 1, y: -1 }); // one player: every key works
  });

  it('gives each player their own Action and Jump keys', () => {
    expect(keyButton(KEYS.p1, 'KeyE')).toBe('action');
    expect(keyButton(KEYS.p1, 'Space')).toBe('jump');
    expect(keyButton(KEYS.p2, 'Enter')).toBe('action');
    expect(keyButton(KEYS.p2, 'ShiftRight')).toBe('jump');
    expect(keyButton(KEYS.p1, 'Enter')).toBeUndefined();
    expect(keyButton(KEYS.p2, 'KeyQ')).toBeUndefined(); // no swapping with two players
    expect(keyButton(KEYS.one, 'KeyQ')).toBe('swap');
    expect([keyButton(KEYS.one, 'KeyF'), keyButton(KEYS.p1, 'KeyF'), keyButton(KEYS.p2, 'Comma')]).toEqual(['light', 'light', 'light']);
  });

  it('never gives one key to both players', () => {
    const all = (l: typeof KEYS.p1 | typeof KEYS.p2) => Object.values(l).flat() as string[];
    for (const k of all(KEYS.p1)) expect(all(KEYS.p2), k).not.toContain(k);
  });
});

describe('game controllers', () => {
  it('moves with the stick or the d-pad, ignoring a stick that rests a little off center', () => {
    const r = new PadReader();
    expect(r.read(pad([], [0.1, -0.1]))).toMatchObject({ x: 0, y: 0 });
    expect(r.read(pad([], [0.8, 0.2]))).toMatchObject({ x: 0.8, y: 0.2 });
    expect(r.read(pad([PAD.left, PAD.down]))).toMatchObject({ x: -1, y: 1 });
  });

  it('reports a button once per press: A is Action, B jumps, Y swaps, Minus opens the map', () => {
    const r = new PadReader();
    r.read(pad());
    expect(r.read(pad([PAD.a]))).toMatchObject({ action: true, jump: false });
    expect(r.read(pad([PAD.a])).action).toBe(false); // still held: not a new press
    expect(r.read(pad([])).action).toBe(false);
    expect(r.read(pad([PAD.a])).action).toBe(true);
    expect(r.read(pad([PAD.b])).jump).toBe(true);
    expect(r.read(pad([PAD.y])).swap).toBe(true);
    expect(r.read(pad([PAD.select])).map).toBe(true);
    expect(r.read(pad([PAD.light])).light).toBe(true);
  });

  it('lists the buttons that just went down, for menus', () => {
    const r = new PadReader();
    r.read(pad());
    r.read(pad([PAD.down, PAD.start]));
    expect([...r.pressed].sort((a, b) => a - b)).toEqual([PAD.start, PAD.down]);
    r.read(pad([PAD.down]));
    expect(r.pressed.size).toBe(0);
  });

  it('tells menus about each new push of the stick or the d-pad, once', () => {
    const r = new PadReader();
    const push = (p: PadState) => { r.read(p); return r.push; };
    expect(push(pad())).toBeUndefined();
    expect(push(pad([], [0.9, 0.1]))).toBe('right');
    expect(push(pad([], [0.9, 0.1]))).toBeUndefined(); // held over: still the same push
    expect(push(pad([], [0.45, 0]))).toBeUndefined();
    expect(push(pad([], [0.6, 0]))).toBeUndefined(); // a wobble isn't a second push
    expect(push(pad())).toBeUndefined();
    expect(push(pad([], [-0.1, -0.8]))).toBe('up');
    push(pad());
    expect(push(pad([PAD.left]))).toBe('left');
    expect(push(pad([PAD.left]))).toBeUndefined();
    expect(push(pad([PAD.down]))).toBe('down'); // rolled over to another way without letting go
  });

  it('ignores a stick already held over when it starts reading', () => {
    const r = new PadReader();
    r.read(pad([], [1, 0]));
    expect(r.push).toBeUndefined();
    r.read(pad());
    r.read(pad([], [1, 0]));
    expect(r.push).toBe('right');
  });

  it('ignores a button already held when it starts reading (the press that left the title screen)', () => {
    const r = new PadReader();
    expect(r.read(pad([PAD.a])).action).toBe(false);
    r.read(pad());
    expect(r.read(pad([PAD.a])).action).toBe(true);
  });

  it('reads nothing from a missing controller', () => {
    expect(new PadReader().read(null)).toEqual(NO_INPUT);
  });

  it('lists connected controllers in slot order', () => {
    const a = { ...pad(), connected: true, id: 'a' };
    const b = { ...pad(), connected: false, id: 'b' };
    const c = { ...pad(), connected: true, id: 'c' };
    expect(connectedPads([null, a, b, c]).map((p) => p.id)).toEqual(['a', 'c']);
  });
});

describe('staying on one screen', () => {
  const max = { x: 500, y: 300 };
  it('stops a twin walking further away once they are as far apart as the screen allows', () => {
    expect(leash({ x: 600, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 1 }, max)).toEqual({ x: 0, y: 1 });
    expect(leash({ x: 0, y: -400 }, { x: 0, y: 0 }, { x: 0, y: -1 }, max)).toEqual({ x: 0, y: 0 });
  });

  it('always lets them walk back together, and leaves them alone when close', () => {
    expect(leash({ x: 600, y: 0 }, { x: 0, y: 0 }, { x: -1, y: 0 }, max)).toEqual({ x: -1, y: 0 });
    expect(leash({ x: 100, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }, max)).toEqual({ x: 1, y: 0 });
  });
});

describe('player count setting', () => {
  it('starts at one player and remembers two', () => {
    const data = new Map<string, string>();
    const store: KeyValueStore = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
    expect(loadPlayerCount(store)).toBe(1);
    savePlayerCount(store, 2);
    expect(loadPlayerCount(store)).toBe(2);
    expect(loadPlayerCount(null)).toBe(1);
  });
});

describe('controllers with two players', () => {
  it('gives two controllers one each, in slot order', () => {
    expect(padsForTwo(['a', 'b'])).toEqual(['a', 'b']);
  });

  it('gives a lone controller to player 2 (player 1 has the keyboard or the touch controls)', () => {
    expect(padsForTwo(['a'])).toEqual([undefined, 'a']);
    expect(padsForTwo([])).toEqual([undefined, undefined]);
  });
});

describe('PadReader.reset', () => {
  it('treats a button still held after a reset as already down, not a new press', () => {
    const r = new PadReader();
    r.read(pad());
    r.read(pad([PAD.a])); // A pressed in the pause menu
    r.reset(); // the game resumes
    expect(r.read(pad([PAD.a])).action).toBe(false);
    expect(r.read(pad()).action).toBe(false);
    expect(r.read(pad([PAD.a])).action).toBe(true);
  });
});
