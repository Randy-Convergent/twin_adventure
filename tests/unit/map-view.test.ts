import { describe, expect, it } from 'vitest';
import { MAP_MARGIN, MAP_TITLE, fitMap } from '../../src/services/map-view';

describe('fitMap', () => {
  it('fits a tall map to the screen height and centres it', () => {
    const v = fitMap(3200, 3360, 640, 360);
    expect(v.height).toBeLessThanOrEqual(360 - 2 * MAP_MARGIN - MAP_TITLE);
    expect(v.y).toBeGreaterThanOrEqual(MAP_MARGIN + MAP_TITLE);
    expect(v.y + v.height).toBeLessThanOrEqual(360 - MAP_MARGIN);
    expect(Math.abs(v.x + v.width / 2 - 320)).toBeLessThanOrEqual(1);
    expect(v.zoom).toBeCloseTo(v.height / 3360, 2);
  });

  it('fits a wide map to the screen width', () => {
    const v = fitMap(6400, 1000, 640, 360);
    expect(v.width).toBe(640 - 2 * MAP_MARGIN);
    expect(v.x).toBe(MAP_MARGIN);
  });

  it('uses the extra height of a 4:3 iPad screen', () => {
    expect(fitMap(3200, 3360, 640, 480).zoom).toBeGreaterThan(fitMap(3200, 3360, 640, 360).zoom);
  });
});
