/**
 * The short course: three holes for Golf with Dad (rules in services/golf.ts). Made up for the game,
 * in the spirit of a hilly, wooded course with creeks running through it. Positions are in yards,
 * x to the right and y down the screen; the tee is near the bottom and the flag near the top.
 * Areas later in a list cover earlier ones, and anything not covered is rough.
 */
import type { Hole } from './golf';

export const HOLES: readonly Hole[] = [
  {
    name: 'Creek Hop',
    par: 3,
    width: 80,
    height: 150,
    tee: { x: 40, y: 136 },
    pin: { x: 40, y: 26 },
    tip: 'A little creek runs in front of the green. Hit it over the water!',
    areas: [
      { lie: 'trees', x: 4, y: 75, rx: 6, ry: 75, box: true },
      { lie: 'trees', x: 76, y: 75, rx: 6, ry: 75, box: true },
      { lie: 'fairway', x: 40, y: 92, rx: 16, ry: 32 },
      { lie: 'tee', x: 40, y: 136, rx: 7, ry: 5, box: true },
      { lie: 'water', x: 40, y: 56, rx: 40, ry: 4, box: true },
      { lie: 'green', x: 40, y: 26, rx: 15, ry: 12 },
      { lie: 'sand', x: 60, y: 32, rx: 6, ry: 5 },
    ],
  },
  {
    name: 'Tall Firs',
    par: 4,
    width: 160,
    height: 280,
    tee: { x: 40, y: 266 },
    pin: { x: 122, y: 40 },
    route: [{ x: 44, y: 95 }],
    tip: 'The fairway bends right around the big fir trees. Go up the middle, or try to fly over them!',
    areas: [
      { lie: 'trees', x: 90, y: 170, rx: 40, ry: 70, box: true },
      { lie: 'trees', x: 6, y: 140, rx: 6, ry: 140, box: true },
      { lie: 'fairway', x: 40, y: 175, rx: 20, ry: 85 },
      { lie: 'fairway', x: 75, y: 75, rx: 45, ry: 22 },
      { lie: 'tee', x: 40, y: 266, rx: 7, ry: 5, box: true },
      { lie: 'green', x: 122, y: 40, rx: 16, ry: 13 },
      { lie: 'sand', x: 100, y: 58, rx: 7, ry: 5 },
      { lie: 'sand', x: 140, y: 24, rx: 6, ry: 5 },
    ],
  },
  {
    name: 'Bridge Pond',
    par: 4,
    width: 120,
    height: 300,
    tee: { x: 60, y: 286 },
    pin: { x: 58, y: 30 },
    route: [{ x: 60, y: 120 }],
    tip: 'The creek runs all along the left, and a pond guards the green. Stay right of the water!',
    areas: [
      { lie: 'trees', x: 114, y: 150, rx: 6, ry: 150, box: true },
      { lie: 'fairway', x: 62, y: 170, rx: 24, ry: 95 },
      { lie: 'tee', x: 60, y: 286, rx: 7, ry: 5, box: true },
      { lie: 'water', x: 12, y: 150, rx: 8, ry: 150, box: true },
      { lie: 'water', x: 84, y: 66, rx: 16, ry: 11 },
      { lie: 'green', x: 58, y: 30, rx: 15, ry: 12 },
      { lie: 'sand', x: 36, y: 40, rx: 6, ry: 5 },
    ],
  },
];
