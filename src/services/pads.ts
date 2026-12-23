/**
 * Which game controllers are connected, what their buttons mean here, and which twin each one is, in
 * plain TypeScript (tested in tests/unit/pads.test.ts). Every scene reads controllers through `pads`
 * at the bottom, so they all agree. players.ts then turns one controller into presses and pushes.
 *
 * Browsers disagree about controllers, so each one is first put into one layout (PAD in players.ts),
 * named after what is printed on it: A is Action on an Xbox controller and on a Nintendo one.
 *  - Xbox and most others: already in that layout.
 *  - Switch Pro Controller, or two Joy-Cons used as one: Chrome and Edge number the buttons by where
 *    they are, so the button printed B comes first; Safari goes by the letters.
 *  - One Joy-Con, held sideways: Chrome turns the stick and the buttons to match. Safari reports the
 *    stick as a d-pad that can be pushed partway, and gives no "standard" mapping.
 *  - Two Joy-Cons: Chrome always joins a left and a right one into one controller, and an iPad does too
 *    unless told not to. So with two players and nothing else connected, a joined pair is split
 *    here: each twin gets one Joy-Con, held sideways.
 */
import { PAD, type PadState, type PlayerCount } from './players';

/** The parts of a browser Gamepad this file reads. */
export interface RawPad {
  id?: string;
  index?: number;
  connected?: boolean;
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value?: number }[];
}

type Kind = 'left' | 'right' | 'pair' | 'other';

/** What a controller is, from the name the browser gives it. */
export function padKind(id = ''): Kind {
  if (/joy-con ?\(l\/r\)|joy-con l\+r|product: 200e|^057e-200e/i.test(id)) return 'pair';
  if (/joy-con ?\(l\)|product: 2006|^057e-2006/i.test(id)) return 'left';
  if (/joy-con ?\(r\)|product: 2007|^057e-2007/i.test(id)) return 'right';
  return 'other';
}

/** Chrome, Edge and Firefox put the maker's number in the name and number Nintendo's buttons by place; Safari does neither. */
const byPlace = (id = '') => /product: (2009|200e)|^057e-(2009|200e)/i.test(id);

const OFF = { pressed: false };
const button = (pad: RawPad, ...from: number[]) => ({ pressed: from.some((i) => pad.buttons[i]?.pressed) });
const amount = (pad: RawPad, i: number) => pad.buttons[i]?.value || (pad.buttons[i]?.pressed ? 1 : 0);

/** A sideways Joy-Con's few buttons in the game's layout. The left and right buttons of the four both jump (and go back). */
function sideways(axes: number[], b: { a: object; sides: object; top: object; map: object; l: object; r: object; start: object }): PadState {
  const buttons = Array.from({ length: 17 }, () => OFF) as { pressed: boolean }[];
  const put = { [PAD.a]: b.a, [PAD.b]: b.sides, [PAD.y]: b.top, [PAD.select]: b.map, [PAD.l]: b.l, [PAD.r]: b.r, [PAD.start]: b.start };
  for (const [i, v] of Object.entries(put)) buttons[Number(i)] = v as { pressed: boolean };
  return { axes, buttons };
}

/** A single Joy-Con as the browser reports it. */
function loneJoyCon(pad: RawPad): PadState {
  // Safari's d-pad is really the stick: how far each way it is pushed
  const x = amount(pad, PAD.right) - amount(pad, PAD.left);
  const y = amount(pad, PAD.down) - amount(pad, PAD.up);
  const axes = Math.hypot(x, y) > Math.hypot(pad.axes[0] ?? 0, pad.axes[1] ?? 0) ? [x, y] : [pad.axes[0] ?? 0, pad.axes[1] ?? 0];
  return sideways(axes, {
    a: button(pad, 0), sides: button(pad, 1, 2), top: button(pad, 3),
    map: button(pad, PAD.select), l: button(pad, PAD.l, 6, 7), r: button(pad, PAD.r), start: button(pad, PAD.start),
  });
}

/** One controller, whole, in the game's layout. */
export function wholePad(pad: RawPad): PadState {
  const kind = padKind(pad.id);
  if (kind === 'left' || kind === 'right') return loneJoyCon(pad);
  if (!byPlace(pad.id)) return pad;
  const b = pad.buttons;
  return { axes: pad.axes, buttons: [b[1] ?? OFF, b[0] ?? OFF, b[3] ?? OFF, b[2] ?? OFF, ...b.slice(4)] };
}

/** One half of a joined pair, held sideways with the SL and SR buttons on top. */
export function halfPad(pad: RawPad, hand: 'left' | 'right'): PadState {
  const p = wholePad(pad) as RawPad; // (the letters are now in the same place in every browser)
  const [lx = 0, ly = 0, rx = 0, ry = 0] = p.axes;
  // buttons 18 to 21 are the SL and SR buttons, which only Chrome and Edge report for a pair, so ZL or ZR
  // does what SL does; L or R opens the map
  return hand === 'left'
    ? sideways([ly, -lx], {
        a: button(p, PAD.left), sides: button(p, PAD.down, PAD.up), top: button(p, PAD.right),
        map: button(p, 4), l: button(p, 6, 18), r: button(p, 19), start: button(p, PAD.select),
      })
    : sideways([-ry, rx], {
        a: button(p, PAD.a), sides: button(p, PAD.b, PAD.x), top: button(p, PAD.y),
        map: button(p, 5), l: button(p, 7, 20), r: button(p, 21), start: button(p, PAD.start),
      });
}

/** Several controllers as one, for one player: any of them steers and presses. */
function together(list: readonly PadState[]): PadState | undefined {
  if (list.length < 2) return list[0];
  const push = (p: PadState) => Math.hypot(p.axes[0] ?? 0, p.axes[1] ?? 0);
  const furthest = list.reduce((a, b) => (push(b) > push(a) ? b : a));
  const n = Math.max(...list.map((p) => p.buttons.length));
  return { axes: furthest.axes, buttons: Array.from({ length: n }, (_, i) => ({ pressed: list.some((p) => p.buttons[i]?.pressed) })) };
}

/** A controller, or half of a pair, that can be given to a twin. */
interface Part {
  key: string;
  /** What to know it by when it comes back: a left Joy-Con is the same one alone or in a pair. */
  same: string;
  state: PadState;
}

export type Seats = [PadState | undefined, PadState | undefined];

/** The buttons that do something at once. The d-pad isn't one of them: it only steers. */
const PRESSES = 12;

/**
 * Who has which controller. A twin keeps hers for the whole game: when one falls asleep or runs out
 * of battery the other twin's stays hers, and the one that comes back goes to the twin who lost it.
 */
export class PadSeats {
  private seats: [string | undefined, string | undefined] = [undefined, undefined];
  /** The controller each twin had last, to know it again: the same one in the same slot, or else the same kind. */
  private last: [Part | undefined, Part | undefined] = [undefined, undefined];
  private pairAs?: 'whole' | 'halves';
  /** Controllers somebody has pressed something on (some computers list ones that aren't there). */
  private used = new Set<string>();
  /** Buttons already down when a controller appeared (the press that woke it), until they are let go. */
  private waking = new Map<string, Set<number>>();

  /** Deal the controllers out again, in the order they were connected. The title screen does. */
  deal(): void {
    this.seats = [undefined, undefined];
    this.last = [undefined, undefined];
    this.pairAs = undefined;
  }

  /** The twins (0 and 1) whose controller went away and hasn't come back. */
  get missing(): number[] {
    return [0, 1].filter((i) => this.last[i] && !this.seats[i]);
  }

  /**
   * The controllers right now. One player: all of them together, first. Two players: one each. A lone
   * controller is player 2's, because player 1 always has another way to play (the keyboard, or the
   * touch controls on an iPad).
   */
  read(list: readonly (RawPad | null)[], players: PlayerCount): Seats {
    const raw = list.flatMap((p, i) => (p && p.connected !== false && p.buttons.length > 3 ? [{ p, key: `${p.index ?? i} ${p.id ?? ''}` }] : []));
    if (raw.some(({ p }) => padKind(p.id) === 'pair')) {
      if (players === 2) this.pairAs ??= raw.length === 1 ? 'halves' : 'whole';
    }
    const parts = raw.flatMap(({ p, key }): Part[] => {
      const kind = padKind(p.id);
      if (kind === 'pair' && players === 2 && this.pairAs === 'halves') {
        return (['left', 'right'] as const).map((hand) => ({ key: `${key} ${hand}`, same: hand, state: halfPad(p, hand) }));
      }
      return [{ key, same: kind === 'left' || kind === 'right' ? kind : (p.id ?? ''), state: wholePad(p) }];
    });
    for (const part of parts) part.state = this.awake(part);
    this.waking.forEach((_, key) => {
      if (!parts.some((p) => p.key === key)) {
        this.waking.delete(key);
        this.used.delete(key);
      }
    });
    if (players === 1) {
      this.deal();
      return [together(parts.map((p) => p.state)), undefined];
    }
    this.sit(parts);
    return this.seats.map((key) => parts.find((p) => p.key === key)?.state) as Seats;
  }

  /** Leaves out the buttons that were already down when this controller appeared. */
  private awake(part: Part): PadState {
    const { buttons, axes } = part.state;
    const down = buttons.flatMap((b, i) => (b.pressed && i < PRESSES ? [i] : []));
    let held = this.waking.get(part.key);
    if (!held) this.waking.set(part.key, (held = new Set(down)));
    for (const i of held) if (!down.includes(i)) held.delete(i);
    if (buttons.some((b) => b.pressed) || Math.hypot(axes[0] ?? 0, axes[1] ?? 0) > 0.5) this.used.add(part.key);
    return held.size ? { axes, buttons: buttons.map((b, i) => (held.has(i) ? OFF : b)) } : part.state;
  }

  private sit(parts: readonly Part[]): void {
    const give = (seat: number, p: Part) => {
      this.seats[seat] = p.key;
      this.last[seat] = p;
    };
    this.seats.forEach((key, i) => {
      if (!parts.some((p) => p.key === key)) this.seats[i] = undefined;
    });
    const free = () => parts.filter((p) => !this.seats.includes(p.key));
    // one that comes back goes to the twin who had it
    for (const by of ['key', 'same'] as const) {
      for (const p of free()) {
        const seat = [0, 1].find((i) => !this.seats[i] && this.last[i]?.[by] === p[by]);
        if (seat !== undefined) give(seat, p);
      }
    }
    const [first, second] = free();
    if (!this.seats[0] && !this.seats[1]) {
      if (second) {
        give(0, first!);
        give(1, second);
      } else if (first) give(this.last[0] && !this.last[1] ? 0 : 1, first);
    } else if (first) {
      const empty = this.seats.findIndex((k) => !k);
      if (empty >= 0) give(empty, first);
    }
    // a third controller takes over from one nobody has ever pressed anything on
    const idle = this.seats.findIndex((k) => k && !this.used.has(k));
    const wants = free().find((p) => this.used.has(p.key));
    if (idle >= 0 && wants) give(idle, wants);
  }
}

/** The one the game uses. */
export const padSeats = new PadSeats();

/** This frame's controllers, for every scene. */
export function readPads(players: PlayerCount): Seats {
  return padSeats.read(navigator.getGamepads?.() ?? [], players);
}

/** Is a controller being used right now (a button down, or a stick pushed)? The second stick counts on a joined pair: it is a twin's. */
export function inUse(pad: RawPad): boolean {
  const [x = 0, y = 0, rx = 0, ry = 0] = pad.axes;
  return pad.buttons.some((b) => b.pressed) || Math.hypot(x, y) > 0.5 || (padKind(pad.id) === 'pair' && Math.hypot(rx, ry) > 0.5);
}
