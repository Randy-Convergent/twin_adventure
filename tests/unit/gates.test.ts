import { describe, expect, it } from 'vitest';
import { CLOSE_DISTANCE, canClose, gateInReach, groupGates, shouldClose, standsIn } from '../../src/services/gates';

const T = 64;

describe('gates', () => {
  it('groups a double gate into one, and keeps separate gates apart', () => {
    const gates = groupGates(
      [
        { x: 4, y: 2, side: false }, { x: 5, y: 2, side: false }, // a double gate across the screen
        { x: 9, y: 7, side: true }, { x: 9, y: 8, side: true }, // a double gate in a side fence
        { x: 20, y: 2, side: false }, // a single gate
      ],
      T,
    );
    expect(gates.map((g) => g.cells.length).sort()).toEqual([1, 2, 2]);
    const across = gates.find((g) => g.cells.length === 2 && !g.side)!;
    expect(across.cx).toBe(5 * T);
    expect(across.cy).toBe(2.5 * T);
    const side = gates.find((g) => g.side)!;
    expect([side.cx, side.cy]).toEqual([9.5 * T, 8 * T]);
    expect(gates.every((g) => !g.open)).toBe(true); // gates start closed
  });

  it("doesn't join side-by-side tiles of a side gate, or a side gate to an across one", () => {
    const gates = groupGates([{ x: 1, y: 1, side: true }, { x: 2, y: 1, side: true }, { x: 2, y: 2, side: false }], T);
    expect(gates).toHaveLength(3);
  });

  it('finds the nearest gate within reach', () => {
    const gates = groupGates([{ x: 0, y: 0, side: false }, { x: 3, y: 0, side: false }], T);
    expect(gateInReach(gates, 3.5 * T, 1.5 * T)?.cx).toBe(3.5 * T);
    expect(gateInReach(gates, 10 * T, 10 * T)).toBeUndefined();
  });

  it('closes behind the twins only when both are well away and nobody stands in it', () => {
    const [g] = groupGates([{ x: 5, y: 5, side: false }], T);
    const away = { x: g!.cx + CLOSE_DISTANCE + 10, y: g!.cy };
    const near = { x: g!.cx, y: g!.cy + 80 };
    expect(shouldClose(g!, [away, away], T)).toBe(false); // already closed
    g!.open = true;
    expect(shouldClose(g!, [away, near], T)).toBe(false);
    expect(shouldClose(g!, [away, away], T)).toBe(true);
  });

  it("won't close on a twin standing in the gateway", () => {
    const [g] = groupGates([{ x: 5, y: 5, side: false }], T);
    g!.open = true;
    const inGate = { x: 5.5 * T, y: 5.9 * T };
    expect(standsIn(g!, inGate.x, inGate.y, T)).toBe(true);
    expect(canClose(g!, [inGate], T)).toBe(false);
    expect(canClose(g!, [{ x: 5.5 * T, y: 7 * T }], T)).toBe(true);
    // feet just below the gate, but the body above the feet still reaches into it
    const gateBottom = g!.cells[0]!.y * T + T;
    expect(canClose(g!, [{ x: 5.5 * T, y: gateBottom + 6 }], T)).toBe(false);
    expect(canClose(g!, [{ x: 5.5 * T, y: gateBottom + 23 }], T)).toBe(true);
  });
});
