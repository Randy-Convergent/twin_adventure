/** Game-wide constants. Tuning numbers live here so feel can be adjusted in one place. */
export const GAME_WIDTH = 640;
export const GAME_HEIGHT = 360;
export const TILE = 32;

/** Walking speed in pixels per second (1 tile = 32 px). Tune on the iPad. */
export const WALK_SPEED = 120;
/** How far behind the leader the second twin and Lilly walk, in trail samples. */
export const FOLLOW_GAP = 14;
/** How close (px) the leader must be to talk to someone or pick something up. */
export const REACH = 40;

export const COLORS = {
  panel: 0x1d1b2e,
  panelEdge: 0xf4e9c8,
  text: '#ffffff',
  speaker: '#ffd166',
  goal: '#ffffff',
};

export const FONT = '"Trebuchet MS", "Arial Rounded MT Bold", system-ui, sans-serif';
