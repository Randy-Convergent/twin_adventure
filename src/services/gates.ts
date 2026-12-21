/**
 * Yard gates. The map stores each gate as walkable ground tiles ("gate" across the screen,
 * "gate_v" in a fence running up and down). In the game a gate starts closed and blocks like the
 * fence around it; the Action button opens it, and it swings shut again once both twins have
 * walked away. Plain TypeScript (no Phaser), tested in tests/unit/gates.test.ts.
 */

export interface GateCell {
  x: number;
  y: number;
  /** True for a gate in a fence running up and down the screen (drawn edge-on). */
  side: boolean;
}

export interface Gate {
  cells: GateCell[];
  side: boolean;
  open: boolean;
  /** Middle of the gate in pixels (tile units times the tile size). */
  cx: number;
  cy: number;
}

/** A twin this close to a gate (px, feet to the gate's middle) can open or close it. */
export const GATE_REACH = 96;
/** An open gate swings shut once both twins are farther than this (px) from it. */
export const CLOSE_DISTANCE = 3 * 64;

/** Groups gate tiles that touch (same direction) into gates: a double gate opens as one. */
export function groupGates(cells: GateCell[], tile: number): Gate[] {
  const key = (x: number, y: number) => `${x},${y}`;
  const byKey = new Map(cells.map((c) => [key(c.x, c.y), c]));
  const seen = new Set<string>();
  const gates: Gate[] = [];
  for (const c of cells) {
    if (seen.has(key(c.x, c.y))) continue;
    const group: GateCell[] = [];
    const todo = [c];
    seen.add(key(c.x, c.y));
    while (todo.length) {
      const g = todo.pop()!;
      group.push(g);
      // a gate across the screen joins its neighbors left and right; a side gate, up and down
      const steps = g.side ? [[0, -1], [0, 1]] : [[-1, 0], [1, 0]];
      for (const [dx, dy] of steps) {
        const n = byKey.get(key(g.x + dx!, g.y + dy!));
        if (n && n.side === g.side && !seen.has(key(n.x, n.y))) {
          seen.add(key(n.x, n.y));
          todo.push(n);
        }
      }
    }
    group.sort((a, b) => a.x - b.x || a.y - b.y);
    const cx = (group.reduce((s, g) => s + g.x, 0) / group.length + 0.5) * tile;
    const cy = (group.reduce((s, g) => s + g.y, 0) / group.length + 0.5) * tile;
    gates.push({ cells: group, side: c.side, open: false, cx, cy });
  }
  return gates;
}

/** The gate nearest to (px, py) within reach, if any. */
export function gateInReach(gates: readonly Gate[], px: number, py: number, reach = GATE_REACH): Gate | undefined {
  let best: Gate | undefined;
  let bestD = reach;
  for (const g of gates) {
    const d = Math.hypot(g.cx - px, g.cy - py);
    if (d <= bestD) {
      best = g;
      bestD = d;
    }
  }
  return best;
}

/**
 * A twin's physics body around the feet at (px, py): 32 wide, from 22 to 2 pixels above the feet
 * (WorldScene sets body size 32 x 20 at offset (16, 74) on a 64 x 96 sprite with its origin at the feet).
 */
export const FOOTPRINT = { halfWidth: 16, top: 22, bottom: 2 };

/** True if the body around the feet at (px, py) overlaps one of the gate's tiles. */
export function standsIn(g: Gate, px: number, py: number, tile: number): boolean {
  const l = px - FOOTPRINT.halfWidth, r = px + FOOTPRINT.halfWidth, t = py - FOOTPRINT.top, b = py - FOOTPRINT.bottom;
  return g.cells.some((c) => r > c.x * tile && l < (c.x + 1) * tile && b > c.y * tile && t < (c.y + 1) * tile);
}

/** Should this open gate swing shut now? Only when every twin is well away and nobody stands in it. */
export function shouldClose(g: Gate, twins: readonly { x: number; y: number }[], tile: number): boolean {
  if (!g.open) return false;
  return twins.every((t) => Math.hypot(g.cx - t.x, g.cy - t.y) > CLOSE_DISTANCE && !standsIn(g, t.x, t.y, tile));
}

/** Can the Action button close this gate now? Not while a twin is standing in it. */
export function canClose(g: Gate, twins: readonly { x: number; y: number }[], tile: number): boolean {
  return g.open && !twins.some((t) => standsIn(g, t.x, t.y, tile));
}
