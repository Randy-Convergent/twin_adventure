import { family } from './family';

/** One character in the title screen's line-up. */
export interface CastMember {
  name: string;
  /** Spritesheet key and the frame that faces the camera. */
  sprite: string;
  frame: number;
  /** An animation to play instead of standing still (the pets). */
  anim?: string;
  /** Pets are drawn smaller and stand a little lower, in front of the people. */
  pet?: boolean;
}

/**
 * Everyone in the game, for the title screen: the twins side by side in the middle, Mom on one
 * side and Dad on the other, then the pets, with the friends at the ends.
 */
export function castMembers(): CastMember[] {
  const person = (p: { name: string; sprite: string }): CastMember => ({ name: p.name, sprite: p.sprite, frame: 0 });
  return [
    person(family.friend1),
    person(family.friend2),
    { name: family.dog, sprite: 'lilly', frame: 12, anim: 'lilly-wag', pet: true },
    person(family.parent2),
    person(family.twins[0]!),
    person(family.twins[1]!),
    person(family.parent),
    { name: family.cat, sprite: 'stormy', frame: 0, anim: 'stormy-sit', pet: true },
    { name: family.cat2, sprite: 'cubby', frame: 0, anim: 'cubby-sit', pet: true },
    person(family.friend3),
  ];
}

/**
 * Where each of `count` characters stands across a screen `width` points wide: evenly spaced
 * centers, leaving `margin` points at both ends. The spacing never goes below `minGap`, so names
 * don't run into each other (the caller keeps the line-up short enough to fit).
 */
export function castLayout(count: number, width: number, margin = 24, minGap = 56): number[] {
  if (count <= 0) return [];
  const gap = Math.max(minGap, (width - 2 * margin) / count);
  const start = width / 2 - (gap * (count - 1)) / 2;
  return Array.from({ length: count }, (_, i) => start + i * gap);
}
