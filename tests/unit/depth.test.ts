import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { overheadDepths } from '../../src/services/depth';

describe('draw order', () => {
  it('keeps roofs, tree tops and markers above anyone walking anywhere on the map', () => {
    for (const file of ['neighborhood', 'placeholder']) {
      const map = JSON.parse(readFileSync(`public/assets/maps/${file}.tmj`, 'utf8'));
      const h = map.height * map.tileheight;
      const d = overheadDepths(h);
      expect(d.above).toBeGreaterThan(h);
      expect(d.bubble).toBeGreaterThan(d.above);
      expect(d.guide).toBeGreaterThan(d.bubble);
      expect(d.mapMarks).toBeGreaterThan(d.guide);
    }
  });
});
