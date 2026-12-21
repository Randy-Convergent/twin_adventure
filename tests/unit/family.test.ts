import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { FIELD_ANIMALS, faceFor, family, portraitKeys } from '../../src/services/family';

describe('faces for dialogue portraits', () => {
  it('finds a portrait or sprite for every speaker', () => {
    for (const name of [family.twins[0].name, family.twins[1].name, family.parent.name, family.parent2.name,
      family.friend1.name, family.friend2.name, family.friend3.name, family.dog, family.cat]) {
      const f = faceFor(name);
      expect(f, name).toBeDefined();
      expect(f!.portrait ?? f!.sprite, name).toBeTruthy();
    }
    expect(faceFor('Nobody')).toBeUndefined();
    expect(faceFor('toString')).toBeUndefined();
  });

  it('shows the goat and horse sprites for the pasture animals', () => {
    for (const [name, sprite] of Object.entries(FIELD_ANIMALS)) {
      expect(faceFor(name), name).toEqual({ sprite });
      expect(existsSync(`public/assets/sprites/${sprite}.png`), sprite).toBe(true);
    }
  });

  it('every portrait named in family.json exists on disk', () => {
    for (const k of portraitKeys()) expect(existsSync(`public/assets/portraits/${k}.png`), k).toBe(true);
  });
});
