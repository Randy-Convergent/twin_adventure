import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { faceFor, family, portraitKeys } from '../../src/services/family';

describe('faces for dialogue portraits', () => {
  it('finds a portrait or sprite for every speaker', () => {
    for (const name of [family.twins[0].name, family.twins[1].name, family.parent.name, family.parent2.name,
      family.friend1.name, family.friend2.name, family.friend3.name, family.dog, family.cat]) {
      const f = faceFor(name);
      expect(f, name).toBeDefined();
      expect(f!.portrait ?? f!.sprite, name).toBeTruthy();
    }
    expect(faceFor('Nobody')).toBeUndefined();
  });

  it('every portrait named in family.json exists on disk', () => {
    for (const k of portraitKeys()) expect(existsSync(`public/assets/portraits/${k}.png`), k).toBe(true);
  });
});
