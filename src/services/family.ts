import family from '../../content/family.json';

export type Family = typeof family;
export { family };

/** Names that dialogue and goal lines can use, given which twin is leading. */
export function nameVars(leaderIndex: number): Record<string, string> {
  const lead = family.twins[leaderIndex];
  const other = family.twins[1 - leaderIndex];
  return {
    leader: lead.name,
    other: other.name,
    parent: family.parent.name,
    parent_name: family.parent.name,
    parent2_name: family.parent2.name,
    parents: `${family.parent2.name} and ${family.parent.name}`,
    friend1: family.friend1.name,
    friend1_name: family.friend1.name,
    friend2: family.friend2.name,
    friend2_name: family.friend2.name,
    friend3: family.friend3.name,
    friend3_name: family.friend3.name,
    dog: family.dog,
    cat: family.cat,
    cat2: family.cat2,
  };
}

export interface Face {
  /** Portrait image key (public/assets/portraits/<key>.png), if there is one. */
  portrait?: string;
  /** Walking sprite key, used as a stand-in portrait. */
  sprite?: string;
}

/** Who a dialogue speaker is, by the name shown in the dialogue box. */
export function faceFor(speaker: string): Face | undefined {
  const people: { name: string; sprite?: string; portrait?: string }[] = [
    ...family.twins,
    family.parent,
    family.parent2,
    family.friend1,
    family.friend2,
    family.friend3,
  ];
  const p = people.find((x) => x.name === speaker);
  if (p) return { portrait: p.portrait, sprite: p.sprite };
  if (speaker === family.dog) return { portrait: family.pets.dog.portrait, sprite: 'lilly' };
  if (speaker === family.cat) return { portrait: family.pets.cat.portrait, sprite: 'stormy' };
  if (speaker === family.cat2) return { portrait: family.pets.cat2.portrait, sprite: 'cubby' };
  return undefined;
}

/** Every portrait key the game should load. */
export function portraitKeys(): string[] {
  const keys = [...family.twins, family.parent, family.parent2, family.friend1, family.friend2, family.friend3]
    .map((p) => (p as { portrait?: string }).portrait)
    .concat(family.pets.dog.portrait, family.pets.cat.portrait, family.pets.cat2.portrait);
  return [...new Set(keys.filter((k): k is string => !!k))];
}
