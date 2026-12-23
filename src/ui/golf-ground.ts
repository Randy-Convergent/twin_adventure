/**
 * Paints a golf hole seen from above onto a plain 2D canvas, straight from the rules' list of areas
 * (services/golf.ts), so the picture always matches what the ball lands on. No Phaser in here:
 * ui/golf-course.ts owns the canvas and shows it as a picture.
 *
 * Everything is drawn in yards. The canvas is scaled and moved once at the start so that the frame
 * (services/golf-view.ts) fills it, which is all that zooming in for a putt takes.
 */
import { CUP, inArea, lieAt, type Area, type Hole } from '../services/golf';
import type { Frame } from '../services/golf-view';

/** Light and dark mowing stripes for each kind of short grass. */
const STRIPES: Partial<Record<Area['lie'], [string, string]>> = {
  rough: ['#4f8a3a', '#4a8236'], fairway: ['#7fc75f', '#74bb55'], tee: ['#93d473', '#86c867'], green: ['#a3e887', '#98e07c'],
};
/** The edge around each area: a bank, a bunker's lip, longer grass around a green. */
const EDGES: Partial<Record<Area['lie'], string>> = {
  fairway: '#63a648', tee: '#63a648', green: '#6fbb55', sand: '#b99f5f', water: '#7a6a45',
};
const FOREST = '#234f2c';
/** Treetops stand this far apart (yards). */
const TREE_STEP = 7;

/** `detail` false leaves out treetops and ripples, for the little map of the whole hole. */
export function paintHole(ctx: CanvasRenderingContext2D, hole: Hole, frame: Frame, detail = true): void {
  const { width, height } = ctx.canvas;
  const k = width / frame.w; // canvas pixels in a yard
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = FOREST;
  ctx.fillRect(0, 0, width, height);
  ctx.setTransform(k, 0, 0, k, -frame.x * k, -frame.y * k);
  ctx.lineCap = ctx.lineJoin = 'round';

  ctx.fillStyle = stripes(ctx, hole, 'rough');
  ctx.fillRect(0, 0, hole.width, hole.height);
  for (const a of hole.areas) {
    const edge = EDGES[a.lie];
    if (edge) fill(ctx, a, edge, 1);
    fill(ctx, a, a.lie === 'water' ? '#4aa3df' : a.lie === 'sand' ? '#ead7a0' : a.lie === 'trees' ? '#2f6b3a' : stripes(ctx, hole, a.lie), 0);
  }
  if (detail) {
    ripples(ctx, hole, frame);
    // the edge of the hole: past the white line is out of bounds
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 0.7;
    ctx.setLineDash([3, 4]);
    ctx.strokeRect(0, 0, hole.width, hole.height);
    ctx.setLineDash([]);
    treetops(ctx, hole, frame);
    if (hole.deadPine) deadPine(ctx, hole.deadPine.x, hole.deadPine.y);
    if (hole.clubhouse) clubhouse(ctx, hole.clubhouse.x, hole.clubhouse.y);
  }
  flag(ctx, hole, detail ? 2 / k : 1.2 / k);
}

/** Bands of light and dark across the hole, as a gradient with sharp steps. */
function stripes(ctx: CanvasRenderingContext2D, hole: Hole, lie: Area['lie']): CanvasGradient {
  const [light, dark] = STRIPES[lie] ?? STRIPES.rough!;
  const band = lie === 'green' || lie === 'tee' ? 3 : 8;
  const n = Math.ceil(hole.height / band);
  const g = ctx.createLinearGradient(0, 0, 0, n * band);
  for (let i = 0; i < n; i++) {
    g.addColorStop(i / n, i % 2 ? light : dark);
    g.addColorStop((i + 1) / n, i % 2 ? light : dark);
  }
  return g;
}

/** One area in one color, `grow` yards bigger all around. */
function fill(ctx: CanvasRenderingContext2D, a: Area, style: string | CanvasGradient, grow: number): void {
  ctx.beginPath();
  if ('path' in a) {
    ctx.strokeStyle = style;
    ctx.lineWidth = (a.r + grow) * 2;
    a.path.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    if (a.path.length === 1) ctx.lineTo(a.path[0]!.x, a.path[0]!.y);
    ctx.stroke();
    return;
  }
  ctx.fillStyle = style;
  if (a.box) ctx.rect(a.x - a.rx - grow, a.y - a.ry - grow, (a.rx + grow) * 2, (a.ry + grow) * 2);
  else ctx.ellipse(a.x, a.y, a.rx + grow, a.ry + grow, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** The same "random" number (0 to 1) every time for a spot, so a hole never changes between shots. */
function noise(x: number, y: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

/** Every spot of a grid `step` yards apart that is in the frame (and a little around it), top to bottom. */
function grid(frame: Frame, step: number, at: (x: number, y: number) => void): void {
  for (let j = Math.floor(frame.y / step) - 1; j <= (frame.y + frame.h) / step + 1; j++) {
    for (let i = Math.floor(frame.x / step) - 1; i <= (frame.x + frame.w) / step + 1; i++) at((i + (j % 2 ? 0.5 : 0)) * step, j * step);
  }
}

function ripples(ctx: CanvasRenderingContext2D, hole: Hole, frame: Frame): void {
  ctx.strokeStyle = 'rgba(214,240,255,0.75)';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  const water = hole.areas.filter((a) => a.lie === 'water');
  if (!water.length) return;
  grid(frame, 5, (x, y) => {
    const px = x + noise(x, y) * 3;
    const py = y + noise(y, x) * 3;
    const wet = (dx: number) => water.some((a) => inArea(a, { x: px + dx, y: py })) && ['water', 'out'].includes(lieAt(hole, { x: px + dx, y: py }));
    if (wet(-1.6) && wet(1.6)) {
      ctx.moveTo(px - 1.2, py);
      ctx.quadraticCurveTo(px, py - 0.7, px + 1.2, py);
    }
  });
  ctx.stroke();
}

/** Fir trees from above, wherever the ground is trees, and thick forest all around the hole. */
function treetops(ctx: CanvasRenderingContext2D, hole: Hole, frame: Frame): void {
  const water = hole.areas.filter((a) => a.lie === 'water');
  grid(frame, TREE_STEP, (x, y) => {
    const lie = lieAt(hole, { x, y });
    if (lie !== 'trees' && lie !== 'out') return;
    if (water.some((a) => inArea(a, { x, y }))) return; // a creek runs on into the forest
    if (hole.deadPine && Math.hypot(x - hole.deadPine.x, y - hole.deadPine.y) < TREE_STEP) return; // it stands alone
    const n = noise(x, y);
    const r = TREE_STEP * (0.5 + n * 0.14);
    const cx = x + (n - 0.5) * 2;
    const cy = y + (noise(y, x) - 0.5) * 2;
    ctx.fillStyle = 'rgba(10,30,15,0.35)';
    disc(ctx, cx + 1, cy + 1.2, r);
    ctx.fillStyle = n > 0.6 ? '#3b7d44' : n > 0.3 ? '#336f3c' : '#2a6034';
    star(ctx, cx, cy, r * 1.12, r * 0.8, n * 6);
    ctx.fillStyle = 'rgba(150,205,130,0.28)';
    star(ctx, cx - r * 0.12, cy - r * 0.15, r * 0.62, r * 0.36, n * 6 + 0.4);
  });
}

/** An old pine with no needles left: gray branches around a trunk, and their shadow. */
function deadPine(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  for (const [dx, dy, color] of [[1.2, 1.5, 'rgba(10,30,15,0.4)'], [0, 0, '#b9ab98']] as const) {
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = (i * Math.PI * 2) / 9 + noise(i, 3) * 0.4;
      const r = 4.5 + noise(i, 7) * 2.5;
      ctx.moveTo(x + dx, y + dy);
      ctx.lineTo(x + dx + Math.cos(a) * r, y + dy + Math.sin(a) * r);
    }
    ctx.stroke();
    disc(ctx, x + dx, y + dy, 1.5);
  }
}

/** The clubhouse from above: a brown roof with its ridge, and a patio with round tables. */
function clubhouse(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = '#c9b79a';
  ctx.fillRect(x - 24, y - 12, 14, 26);
  ctx.fillStyle = '#f4e9c8';
  for (const dy of [-6, 1, 8]) disc(ctx, x - 17, y + dy, 2.2);
  ctx.fillStyle = 'rgba(10,30,15,0.35)';
  ctx.fillRect(x - 8.5, y - 14.5, 32, 34);
  ctx.fillStyle = '#8a5a3c';
  ctx.fillRect(x - 10, y - 16, 16, 34);
  ctx.fillStyle = '#74492f';
  ctx.fillRect(x + 6, y - 16, 16, 34);
  ctx.fillStyle = '#a87350';
  ctx.fillRect(x + 5.2, y - 16, 1.6, 34);
}

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** Branches: a round shape with nine points. */
function star(ctx: CanvasRenderingContext2D, x: number, y: number, outer: number, inner: number, turn: number): void {
  ctx.beginPath();
  for (let i = 0; i < 18; i++) {
    const a = turn + (i * Math.PI) / 9;
    const r = i % 2 ? inner : outer;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
}

/** The cup at its real size in the rules, and a flag that stays the same size on screen (`pt` is one point in yards). */
function flag(ctx: CanvasRenderingContext2D, hole: Hole, pt: number): void {
  const { x, y } = hole.pin;
  ctx.fillStyle = '#1d1b2e';
  disc(ctx, x, y, Math.max(CUP, 2 * pt));
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6 * pt;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 22 * pt);
  ctx.stroke();
  ctx.fillStyle = '#e2483d';
  ctx.beginPath();
  ctx.moveTo(x, y - 22 * pt);
  ctx.lineTo(x + 13 * pt, y - 17 * pt);
  ctx.lineTo(x, y - 12 * pt);
  ctx.closePath();
  ctx.fill();
}
