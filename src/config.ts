/** Game-wide constants. Tuning numbers live here so feel can be adjusted in one place. */
/** Canvas size. The world is drawn 1:1 in 64 px tiles; menus and the HUD use UI_ZOOM (see ui/view.ts). */
export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;
export const UI_ZOOM = 2;
export const TILE = 64;

/** Walking speed in pixels per second (1 tile = 64 px). Tune on the iPad. */
export const WALK_SPEED = 240;
/** How far behind the leader the second twin and Lilly walk, in trail points (4 px apart when walking, so 56 px). */
export const FOLLOW_GAP = 14;
/** How close (px) the leader must be to talk to someone or pick something up. */
export const REACH = 80;

export const COLORS = {
  panel: 0x1d1b2e,
  panelEdge: 0xf4e9c8,
  text: '#ffffff',
  speaker: '#ffd166',
  goal: '#ffffff',
};

export const FONT = '"Trebuchet MS", "Arial Rounded MT Bold", system-ui, sans-serif';
