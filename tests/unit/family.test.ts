import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { FIELD_ANIMALS, NEIGHBORS, faceFor, family, portraitKeys } from '../../src/services/family';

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

  it('shows the sprite of each walking neighbor, a 64 x 96 sheet like everyone else uses', () => {
    for (const [name, sprite] of Object.entries(NEIGHBORS)) {
      expect(faceFor(name), name).toEqual({ sprite });
      const png = readFileSync(`public/assets/sprites/${sprite}.png`);
      // PNG width and height live at bytes 16-23 of the IHDR chunk
      expect([png.readUInt32BE(16), png.readUInt32BE(20)], sprite).toEqual([192, 384]);
    }
  });

  it('every portrait named in family.json exists on disk', () => {
    for (const k of portraitKeys()) expect(existsSync(`public/assets/portraits/${k}.png`), k).toBe(true);
  });
});
