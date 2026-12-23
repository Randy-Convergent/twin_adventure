/**
 * The golf course: nine holes for Golf with Dad (rules in services/golf.ts), modeled on the front
 * nine of Wildwood Golf Course in Oregon and drawn in the game's own style.
 *
 * Pars and lengths are the forward tees on its public scorecard. What is written about each hole in
 * public course guides is marked "known"; the rest is filled in to suit ("made up") until someone
 * who knows the hole corrects it. The hole names are made up for the game.
 *
 * Positions are in yards, x to the right and y down the screen; the tee is near the bottom and the
 * flag near the top. Areas later in a list cover earlier ones, and anything not covered is rough.
 * `route` lists where Dad would play to on the way to the flag.
 */
import type { Hole } from './golf';

export const HOLES: readonly Hole[] = [
  {
    // known: par 5, tee shot downhill, bends right about 220 yards out, creek just short of the
    // green, a lake to the right, tall trees, one bunker on the right after the bend
    name: 'Big Bend',
    par: 5,
    yards: 485,
    width: 260,
    height: 482,
    tee: { x: 50, y: 463 },
    pin: { x: 210, y: 30 },
    route: [{ x: 50, y: 258 }, { x: 160, y: 98 }],
    tip: 'Hit down the hill to the gold ring. Then the hole bends right, and a creek guards the green!',
    areas: [
      { lie: 'trees', path: [{ x: 6, y: 470 }, { x: 6, y: 235 }, { x: 60, y: 130 }, { x: 150, y: 10 }], r: 13 },
      { lie: 'trees', path: [{ x: 135, y: 460 }, { x: 130, y: 260 }, { x: 250, y: 105 }], r: 16 },
      { lie: 'trees', path: [{ x: 195, y: 470 }, { x: 200, y: 275 }, { x: 250, y: 200 }], r: 58 },
      { lie: 'fairway', path: [{ x: 50, y: 425 }, { x: 50, y: 250 }, { x: 180, y: 71 }], r: 20 },
      { lie: 'tee', x: 50, y: 463, rx: 7, ry: 5, box: true },
      { lie: 'water', x: 96, y: 335, rx: 17, ry: 34 },
      { lie: 'sand', x: 105, y: 226, rx: 8, ry: 6 },
      { lie: 'water', path: [{ x: 70, y: -20 }, { x: 160, y: 36 }, { x: 192, y: 58 }, { x: 226, y: 72 }, { x: 310, y: 145 }], r: 3.5 },
      { lie: 'green', x: 210, y: 30, rx: 14, ry: 12 },
    ],
  },
  {
    // known: par 4, sharp bend right, steep climb to a raised green, a pond and a dead pine at the bend
    name: 'The Old Pine',
    par: 4,
    yards: 247,
    width: 185,
    height: 232,
    tee: { x: 45, y: 215 },
    pin: { x: 141, y: 35 },
    route: [{ x: 45, y: 74 }],
    hill: 'up',
    tip: 'A sharp turn right at the old dead pine, then up the hill. Or be brave and fly over the pond!',
    deadPine: { x: 72, y: 92 },
    areas: [
      { lie: 'trees', path: [{ x: 5, y: 225 }, { x: 5, y: 70 }, { x: 45, y: 14 }, { x: 105, y: 4 }], r: 11 },
      { lie: 'trees', path: [{ x: 120, y: 215 }, { x: 152, y: 130 }, { x: 178, y: 80 }], r: 20 },
      { lie: 'fairway', path: [{ x: 45, y: 185 }, { x: 45, y: 72 }, { x: 112, y: 46 }], r: 17 },
      { lie: 'tee', x: 45, y: 215, rx: 7, ry: 5, box: true },
      { lie: 'water', x: 97, y: 116, rx: 20, ry: 23 },
      { lie: 'trees', x: 72, y: 92, rx: 3, ry: 3 },
      { lie: 'green', x: 141, y: 35, rx: 13, ry: 12 },
    ],
  },
  {
    // known: par 3, straight downhill, the biggest green on the course. Made up: the bunker
    name: 'Down We Go',
    par: 3,
    yards: 118,
    width: 110,
    height: 156,
    tee: { x: 55, y: 141 },
    pin: { x: 55, y: 23 },
    hill: 'down',
    tip: 'All the way down the hill to the biggest green. It is downhill, so swing a little softer.',
    areas: [
      { lie: 'trees', path: [{ x: 4, y: 156 }, { x: 4, y: 0 }], r: 14 },
      { lie: 'trees', path: [{ x: 106, y: 156 }, { x: 106, y: 0 }], r: 14 },
      { lie: 'fairway', path: [{ x: 55, y: 75 }, { x: 55, y: 45 }], r: 15 },
      { lie: 'tee', x: 55, y: 141, rx: 7, ry: 5, box: true },
      { lie: 'sand', x: 30, y: 44, rx: 6, ry: 5 },
      { lie: 'green', x: 55, y: 23, rx: 19, ry: 14 },
    ],
  },
  {
    // known: par 5 and its length. Made up: the bend left, and where the creek runs
    name: 'The Long Creek',
    par: 5,
    yards: 460,
    width: 212,
    height: 490,
    tee: { x: 150, y: 473 },
    pin: { x: 60, y: 30 },
    route: [{ x: 150, y: 270 }, { x: 83, y: 90 }],
    tip: 'A long one! The creek runs beside you, then cuts across. Three good swings get you there.',
    areas: [
      { lie: 'trees', path: [{ x: 208, y: 480 }, { x: 208, y: 250 }, { x: 180, y: 130 }, { x: 125, y: 5 }], r: 12 },
      { lie: 'trees', path: [{ x: 25, y: 480 }, { x: 35, y: 290 }], r: 45 },
      { lie: 'trees', path: [{ x: 70, y: 470 }, { x: 85, y: 290 }, { x: 20, y: 160 }, { x: 4, y: 30 }], r: 16 },
      { lie: 'fairway', path: [{ x: 150, y: 435 }, { x: 150, y: 263 }, { x: 75, y: 69 }], r: 20 },
      { lie: 'tee', x: 150, y: 473, rx: 7, ry: 5, box: true },
      { lie: 'water', path: [{ x: 190, y: 540 }, { x: 184, y: 380 }, { x: 188, y: 280 }, { x: 165, y: 195 }, { x: 110, y: 140 }, { x: 60, y: 128 }, { x: -50, y: 105 }], r: 3.5 },
      { lie: 'green', x: 60, y: 30, rx: 14, ry: 12 },
    ],
  },
  {
    // known: par 4, short, bunkers on the hill in front of a raised green, water all along the
    // left, woods on the right
    name: 'Sandy Hill',
    par: 4,
    yards: 230,
    width: 140,
    height: 268,
    tee: { x: 70, y: 252 },
    pin: { x: 72, y: 22 },
    route: [{ x: 74, y: 92 }],
    hill: 'up',
    tip: 'Water on the left, woods on the right, and sand in front of the green. Up the middle!',
    areas: [
      { lie: 'trees', path: [{ x: 132, y: 268 }, { x: 126, y: 130 }, { x: 132, y: 0 }], r: 20 },
      { lie: 'fairway', path: [{ x: 70, y: 215 }, { x: 74, y: 78 }], r: 18 },
      { lie: 'tee', x: 70, y: 252, rx: 7, ry: 5, box: true },
      { lie: 'water', path: [{ x: 20, y: 310 }, { x: 30, y: 190 }, { x: 22, y: 110 }, { x: 32, y: -45 }], r: 7 },
      { lie: 'sand', x: 56, y: 47, rx: 8, ry: 5 },
      { lie: 'sand', x: 88, y: 48, rx: 8, ry: 5 },
      { lie: 'green', x: 72, y: 22, rx: 14, ry: 12 },
    ],
  },
  {
    // known: par 3 from a raised tee, a tree at the front right of a very large green, out of
    // bounds close on the right and behind
    name: 'Mind the Tree',
    par: 3,
    yards: 113,
    width: 90,
    height: 146,
    tee: { x: 44, y: 131 },
    pin: { x: 52, y: 18.3 },
    hill: 'down',
    tip: 'See the big tree by the green? Stay left of it, and not too hard: there is no room behind!',
    areas: [
      { lie: 'trees', path: [{ x: 3, y: 146 }, { x: 3, y: 0 }], r: 13 },
      { lie: 'trees', path: [{ x: 90, y: 146 }, { x: 84, y: 70 }], r: 9 },
      { lie: 'fairway', path: [{ x: 48, y: 72 }, { x: 50, y: 42 }], r: 13 },
      { lie: 'tee', x: 44, y: 131, rx: 7, ry: 5, box: true },
      { lie: 'green', x: 50, y: 18, rx: 18, ry: 13 },
      { lie: 'trees', x: 72, y: 37, rx: 6, ry: 6 },
    ],
  },
  {
    // known: par 5, slight bend right, a pond on the right where the drive lands, a creek across
    // about 200 yards from the green, and a second creek about 175 yards after the first
    name: 'Two Creeks',
    par: 5,
    yards: 415,
    width: 200,
    height: 442,
    tee: { x: 60, y: 425 },
    pin: { x: 144, y: 25 },
    route: [{ x: 60, y: 260 }, { x: 113, y: 110 }],
    tip: 'Two creeks to cross! Stop at the gold ring before the first one, then fly over it.',
    areas: [
      { lie: 'trees', path: [{ x: 5, y: 440 }, { x: 5, y: 240 }, { x: 60, y: 90 }, { x: 85, y: 5 }], r: 13 },
      { lie: 'trees', path: [{ x: 185, y: 440 }, { x: 185, y: 240 }], r: 30 },
      { lie: 'trees', path: [{ x: 150, y: 435 }, { x: 142, y: 250 }, { x: 185, y: 120 }, { x: 196, y: 10 }], r: 14 },
      { lie: 'fairway', path: [{ x: 60, y: 388 }, { x: 60, y: 255 }, { x: 132, y: 58 }], r: 20 },
      { lie: 'tee', x: 60, y: 425, rx: 7, ry: 5, box: true },
      { lie: 'water', x: 101, y: 305, rx: 15, ry: 24 },
      { lie: 'water', path: [{ x: -50, y: 195 }, { x: 50, y: 216 }, { x: 95, y: 228 }, { x: 250, y: 222 }], r: 3.5 },
      { lie: 'water', path: [{ x: -40, y: 30 }, { x: 105, y: 50 }, { x: 150, y: 64 }, { x: 250, y: 54 }], r: 3.5 },
      { lie: 'green', x: 144, y: 25, rx: 14, ry: 12 },
    ],
  },
  {
    // known: par 3, almost straight uphill, a creek across the fairway
    name: 'Up, Up, Up',
    par: 3,
    yards: 120,
    width: 100,
    height: 158,
    tee: { x: 50, y: 142 },
    pin: { x: 50, y: 22 },
    hill: 'up',
    tip: 'Straight up the hill and over the creek. It is steep, so give it some extra oomph!',
    areas: [
      { lie: 'trees', path: [{ x: 3, y: 158 }, { x: 3, y: 0 }], r: 14 },
      { lie: 'trees', path: [{ x: 97, y: 158 }, { x: 97, y: 0 }], r: 14 },
      { lie: 'fairway', path: [{ x: 50, y: 72 }, { x: 50, y: 40 }], r: 14 },
      { lie: 'tee', x: 50, y: 142, rx: 7, ry: 5, box: true },
      { lie: 'water', path: [{ x: -50, y: 108 }, { x: 35, y: 90 }, { x: 65, y: 94 }, { x: 150, y: 74 }], r: 4 },
      { lie: 'green', x: 50, y: 22, rx: 14, ry: 12 },
    ],
  },
  {
    // known: a friendly par 4 from a raised tee to a raised green, beside the clubhouse. Made up: the bunker
    name: 'Home Again',
    par: 4,
    yards: 267,
    width: 150,
    height: 312,
    tee: { x: 70, y: 294 },
    pin: { x: 75, y: 27 },
    route: [{ x: 72, y: 110 }],
    tip: 'The last hole, and a friendly one. See the clubhouse? Finish strong!',
    clubhouse: { x: 124, y: 34 },
    areas: [
      { lie: 'trees', path: [{ x: 4, y: 312 }, { x: 8, y: 150 }, { x: 4, y: 0 }], r: 17 },
      { lie: 'trees', path: [{ x: 146, y: 312 }, { x: 140, y: 190 }, { x: 146, y: 90 }], r: 17 },
      { lie: 'fairway', path: [{ x: 70, y: 255 }, { x: 74, y: 62 }], r: 21 },
      { lie: 'tee', x: 70, y: 294, rx: 7, ry: 5, box: true },
      { lie: 'sand', x: 50, y: 44, rx: 7, ry: 5 },
      { lie: 'green', x: 75, y: 27, rx: 15, ry: 13 },
    ],
  },
];
