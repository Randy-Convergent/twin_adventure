/** Spritesheet keys of the drawn people (the family and friends): `sprites/<key>.png`, and larger standing pictures in `sprites/standing/`. */
export const PEOPLE = ['twin1', 'twin2', 'parent', 'parent2', 'friend1', 'friend2', 'friend3'] as const;

/** The widths of those standing pictures, in canvas pixels: the title screen's, then the endings'. */
export const STANDING_WIDTHS = [96, 128] as const;
