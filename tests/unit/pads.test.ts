import { beforeEach, describe, expect, it } from 'vitest';
import { PAD, PadReader } from '../../src/services/players';
import { PadSeats, halfPad, inUse, padKind, wholePad, type RawPad } from '../../src/services/pads';

// The names are the ones each browser builds: Chrome adds the maker's numbers, Safari its own ending.
const XBOX = 'Xbox 360 Controller (XInput STANDARD GAMEPAD)';
const XBOX_IPAD = 'Xbox Wireless Controller Extended Gamepad';
const PRO = 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)';
const PRO_IPAD = 'Pro Controller Extended Gamepad';
const LEFT = 'Joy-Con (L) (STANDARD GAMEPAD Vendor: 057e Product: 2006)';
const LEFT_IPAD = 'Joy-Con (L) Gamepad';
const RIGHT = 'Joy-Con (R) (STANDARD GAMEPAD Vendor: 057e Product: 2007)';
const RIGHT_IPAD = 'Joy-Con (R) Gamepad';
const PAIR = 'Joy-Con L+R (STANDARD GAMEPAD Vendor: 057e Product: 200e)';
const PAIR_IPAD = 'Joy-Con (L/R) Extended Gamepad';

function raw(id: string, down: number[] = [], axes: number[] = [0, 0, 0, 0], index = 0): RawPad {
  return { id, index, connected: true, axes, buttons: Array.from({ length: 22 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })) };
}
const down = (p: { buttons: readonly { pressed: boolean }[] } | undefined) => p?.buttons.flatMap((b, i) => (b.pressed ? [i] : []));
/** The way a stick points, without -0. */
const stick = (p: { axes: readonly number[] } | undefined) => p?.axes.slice(0, 2).map((v) => v + 0);

describe('knowing controllers by name', () => {
  it.each([[XBOX, 'other'], [XBOX_IPAD, 'other'], [PRO, 'other'], [PRO_IPAD, 'other'], ['', 'other'],
    [LEFT, 'left'], [LEFT_IPAD, 'left'], [RIGHT, 'right'], [RIGHT_IPAD, 'right'], [PAIR, 'pair'], [PAIR_IPAD, 'pair']])('%s is %s', (id, kind) => {
    expect(padKind(id)).toBe(kind);
  });
});

describe('one layout for every controller', () => {
  it('leaves an Xbox controller as it is', () => {
    for (const id of [XBOX, XBOX_IPAD]) expect(down(wholePad(raw(id, [0, 9])))).toEqual([PAD.a, PAD.start]);
  });

  it('follows the printed letters on a Pro Controller and a joined pair, in Chrome and in Safari', () => {
    // Chrome: the right-hand button, printed A, is number 1. Safari: A is number 0.
    for (const id of [PRO, PAIR]) {
      expect(down(wholePad(raw(id, [1])))).toEqual([PAD.a]);
      expect(down(wholePad(raw(id, [0])))).toEqual([PAD.b]);
      expect(down(wholePad(raw(id, [2])))).toEqual([PAD.y]);
      expect(down(wholePad(raw(id, [9])))).toEqual([PAD.start]);
    }
    for (const id of [PRO_IPAD, PAIR_IPAD]) expect(down(wholePad(raw(id, [0])))).toEqual([PAD.a]);
  });

  it('takes both side buttons of a sideways Joy-Con as Jump', () => {
    for (const id of [LEFT, LEFT_IPAD, RIGHT, RIGHT_IPAD]) {
      expect(down(wholePad(raw(id, [0])))).toEqual([PAD.a]);
      expect(down(wholePad(raw(id, [1])))).toEqual([PAD.b]);
      expect(down(wholePad(raw(id, [2])))).toEqual([PAD.b]);
      expect(down(wholePad(raw(id, [3])))).toEqual([PAD.y]);
      expect(down(wholePad(raw(id, [9])))).toEqual([PAD.start]);
    }
  });

  it("reads a lone Joy-Con's stick, from Chrome's axes or Safari's d-pad", () => {
    expect(stick(wholePad(raw(LEFT, [], [0.7, -0.2])))).toEqual([0.7, -0.2]);
    const ipad = raw(LEFT_IPAD);
    const buttons = ipad.buttons.map((b, i) => (i === PAD.right ? { pressed: true, value: 0.6 } : i === PAD.up ? { pressed: true, value: 0.3 } : b));
    const p = wholePad({ ...ipad, buttons });
    expect(stick(p)).toEqual([0.6, -0.3]);
    expect(down(p)).toEqual([]); // partway is partway, not a whole d-pad press
    // resting a little off center is no push
    const drift = ipad.buttons.map((b, i) => (i === PAD.right ? { pressed: true, value: 0.12 } : b));
    expect(new PadReader().read(wholePad({ ...ipad, buttons: drift }))).toMatchObject({ x: 0, y: 0 });
  });
});

describe('half of a joined pair, held sideways', () => {
  it('turns each stick a quarter turn: toward the SL and SR buttons is up', () => {
    // the left Joy-Con has them on its right side, the right one on its left side
    expect(stick(halfPad(raw(PAIR, [], [1, 0, 0, 0]), 'left'))).toEqual([0, -1]);
    expect(stick(halfPad(raw(PAIR, [], [0, 1, 0, 0]), 'left'))).toEqual([1, 0]);
    expect(stick(halfPad(raw(PAIR, [], [0, 0, -1, 0]), 'right'))).toEqual([0, -1]);
    expect(stick(halfPad(raw(PAIR, [], [0, 0, 0, -1]), 'right'))).toEqual([1, 0]);
  });

  it('gives each hand its own buttons', () => {
    // the bottom one is Action: d-pad left on the left Joy-Con, the printed A on the right
    expect(down(halfPad(raw(PAIR, [PAD.left]), 'left'))).toEqual([PAD.a]);
    expect(down(halfPad(raw(PAIR, [PAD.left]), 'right'))).toEqual([]);
    expect(down(halfPad(raw(PAIR, [1]), 'right'))).toEqual([PAD.a]);
    expect(down(halfPad(raw(PAIR_IPAD, [0]), 'right'))).toEqual([PAD.a]);
    expect(down(halfPad(raw(PAIR_IPAD, [0]), 'left'))).toEqual([]);
    for (const b of [PAD.up, PAD.down]) expect(down(halfPad(raw(PAIR, [b]), 'left'))).toEqual([PAD.b]);
    for (const b of [1, 2]) expect(down(halfPad(raw(PAIR_IPAD, [b]), 'right'))).toEqual([PAD.b]);
    // L or R: the map. SL, or ZL and ZR on an iPad (which doesn't report SL): the left shoulder button
    expect(down(halfPad(raw(PAIR, [4]), 'left'))).toEqual([PAD.select]);
    expect(down(halfPad(raw(PAIR, [5]), 'right'))).toEqual([PAD.select]);
    for (const b of [6, 18]) expect(down(halfPad(raw(PAIR, [b]), 'left'))).toEqual([PAD.l]);
    for (const b of [7, 20]) expect(down(halfPad(raw(PAIR, [b]), 'right'))).toEqual([PAD.l]);
    // Minus and Plus both open the menu
    expect(down(halfPad(raw(PAIR, [8]), 'left'))).toEqual([PAD.start]);
    expect(down(halfPad(raw(PAIR, [9]), 'right'))).toEqual([PAD.start]);
  });
});

describe('who has which controller', () => {
  let seats: PadSeats;
  beforeEach(() => { seats = new PadSeats(); });
  /** Which twin's controller has its stick to the right. */
  const who = (list: (RawPad | null)[]) => seats.read(list, 2).map((p) => (p ? (p.axes[0]! > 0.5 ? 'pushed' : 'still') : 'none'));
  const at = (index: number, pushed = false, id = XBOX) => raw(id, [], [pushed ? 1 : 0, 0, 0, 0], index);

  it('lets any controller play with one player', () => {
    const [p, none] = seats.read([at(0), at(1, true)], 1);
    expect(p!.axes[0]).toBe(1);
    expect(none).toBeUndefined();
    seats.read([raw(XBOX, [], [0, 0], 0), raw(PRO, [], [0, 0], 1)], 1);
    expect(down(seats.read([raw(XBOX, [], [0, 0], 0), raw(PRO, [1], [0, 0], 1)], 1)[0])).toEqual([PAD.a]);
  });

  it('gives two controllers one each, in the order they were connected', () => {
    expect(who([null, at(1, true), at(2)])).toEqual(['pushed', 'still']);
  });

  it('gives a lone controller to player 2 (player 1 has the keyboard or the touch controls)', () => {
    expect(who([at(0)])).toEqual(['none', 'still']);
    expect(who([])).toEqual(['none', 'none']);
  });

  it("keeps each twin's controller hers when the other one goes to sleep, and gives it back", () => {
    who([at(0), at(1)]);
    expect(who([at(0, true), null])).toEqual(['pushed', 'none']);
    expect(seats.missing).toEqual([1]);
    expect(who([at(0, true), at(1)])).toEqual(['pushed', 'still']);
    expect(seats.missing).toEqual([]);
    expect(who([null, at(1, true)])).toEqual(['none', 'pushed']);
    expect(who([at(0), at(1, true)])).toEqual(['still', 'pushed']);
  });

  it('knows a different kind of controller again when both went away', () => {
    who([at(0, false, XBOX), at(1, false, PRO)]);
    who([null, null]);
    expect(who([at(0, true, PRO)])).toEqual(['none', 'pushed']);
    expect(who([at(0, true, PRO), at(1, false, XBOX)])).toEqual(['still', 'pushed']);
  });

  it('knows two of the same kind apart by where they were connected', () => {
    who([at(0), at(1)]);
    who([null, null]);
    expect(who([null, at(1, true)])).toEqual(['none', 'pushed']);
    expect(who([at(0), at(1, true)])).toEqual(['still', 'pushed']);
  });

  it('deals them out again on the title screen', () => {
    who([at(0)]);
    seats.deal();
    expect(who([at(0, true), at(1)])).toEqual(['pushed', 'still']);
  });

  it('splits a joined pair between the twins', () => {
    const [l, r] = seats.read([raw(PAIR, [], [0, 1, 0, 0])], 2);
    expect(stick(l)).toEqual([1, 0]);
    expect(stick(r)).toEqual([0, 0]);
  });

  it('uses a joined pair as one controller with one player, or beside another controller', () => {
    expect(stick(seats.read([raw(PAIR, [], [1, 0, 0, 0])], 1)[0])).toEqual([1, 0]);
    const other = at(1);
    expect(stick(seats.read([raw(PAIR, [], [1, 0, 0, 0]), other], 2)[0])).toEqual([1, 0]);
    // and it stays that way when the other one goes to sleep
    expect(stick(seats.read([raw(PAIR, [], [1, 0, 0, 0]), null], 2)[0])).toEqual([1, 0]);
  });

  it('keeps the Joy-Con each twin holds when the browser joins them or parts them', () => {
    who([at(0, false, RIGHT), at(1, false, LEFT)]); // twin 0 has the right one
    let [a, b] = seats.read([raw(PAIR, [], [0, 1, 0, 0], 2)], 2); // joined; the left one is pushed
    expect([stick(a), stick(b)]).toEqual([[0, 0], [1, 0]]);
    [a, b] = seats.read([at(0, true, LEFT)], 2); // the right one fell asleep
    expect(a).toBeUndefined();
    expect(stick(b)).toEqual([1, 0]);
  });

  it("ignores the press that woke a controller until it's let go", () => {
    const press = (d: number[]) => down(seats.read([raw(XBOX, d)], 2)[1]);
    expect(press([0])).toEqual([]);
    expect(press([0, 1])).toEqual([1]);
    expect(press([])).toEqual([]);
    expect(press([0])).toEqual([0]);
  });

  it('passes over a controller nobody uses for one that somebody does', () => {
    const ghost = raw('Virtual device', [], [0, 0], 0);
    expect(who([ghost, at(1, true), at(2)])).toEqual(['still', 'pushed']);
    expect(who([ghost, at(1), at(2, true)])).toEqual(['pushed', 'still']);
  });

  it('counts walking with the d-pad as using a controller', () => {
    seats.read([raw(XBOX, [PAD.right], [0, 0], 0), raw(XBOX, [], [0, 0], 1)], 2);
    seats.read([raw(XBOX, [], [0, 0], 0), raw(XBOX, [0], [0, 0], 1), raw(XBOX, [], [0, 0], 2)], 2);
    const [first] = seats.read([raw(XBOX, [PAD.right], [0, 0], 0), raw(XBOX, [], [0, 0], 1), raw(XBOX, [0], [0, 0], 2)], 2);
    expect(down(first)).toEqual([PAD.right]);
  });
});

describe('a controller in use', () => {
  it('counts either stick of a joined pair, and any button', () => {
    expect(inUse(raw(PAIR))).toBe(false);
    expect(inUse(raw(PAIR, [], [0, 0, 0, 1]))).toBe(true);
    expect(inUse(raw(XBOX, [], [1, 0, 0, 0]))).toBe(true);
    expect(inUse(raw(XBOX, [0]))).toBe(true);
    expect(inUse(raw('odd pad', [], [0, 0, -1, -1]))).toBe(false); // triggers that rest at -1
  });
});
