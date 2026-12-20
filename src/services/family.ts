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
  };
}
