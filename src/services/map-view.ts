/**
 * Where the map popout goes on screen and how far it zooms out. Plain TypeScript, shared by the
 * World scene (which draws the map with a second camera) and the HUD (which draws the frame),
 * so both always agree. Tested in tests/unit/map-view.test.ts.
 */
export interface MapView {
  /** Screen rectangle of the popout, in game pixels. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Camera zoom that fits the whole map inside it (less than 1 zooms out). */
  zoom: number;
}

/** Room left around the popout, and at the top for its title. */
export const MAP_MARGIN = 16;
export const MAP_TITLE = 28;

export function fitMap(mapW: number, mapH: number, screenW: number, screenH: number): MapView {
  const availW = screenW - 2 * MAP_MARGIN;
  const availH = screenH - 2 * MAP_MARGIN - MAP_TITLE;
  const zoom = Math.min(availW / mapW, availH / mapH);
  const width = Math.floor(mapW * zoom);
  const height = Math.floor(mapH * zoom);
  return {
    x: Math.round((screenW - width) / 2),
    y: Math.round(MAP_MARGIN + MAP_TITLE + (availH - height) / 2),
    width,
    height,
    zoom,
  };
}
