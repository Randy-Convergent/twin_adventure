/**
 * Draw order in the world. Characters, animals and props use the y of their feet as their depth,
 * so whatever must draw over all of them (tree tops and roofs, speech marks, the guide arrow, the
 * map popout's marks) sits above the map's full height. Plain TypeScript so it can be tested.
 */
export function overheadDepths(mapHeightPx: number): { above: number; bubble: number; guide: number; mapMarks: number } {
  return { above: mapHeightPx + 1_000, bubble: mapHeightPx + 2_000, guide: mapHeightPx + 3_000, mapMarks: mapHeightPx + 4_000 };
}
