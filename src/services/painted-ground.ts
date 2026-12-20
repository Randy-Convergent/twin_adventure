/**
 * Painted ground: the map's grass, roads, creek and trails drawn as smooth pictures instead of
 * square tiles (made by tools/map_pipeline/paint_ground.py). The map lists the pictures ("chunks")
 * in its "groundChunks" property. The game loads only the chunks near the camera and drops far
 * ones, so a big map stays light on memory. The ground tile layer stays underneath: it decides
 * where you can walk, and shows for a moment while a chunk is still loading.
 */
export interface GroundChunk {
  file: string;
  /** top-left corner in world pixels */
  x: number;
  y: number;
}

export interface PaintedGround {
  /** world pixels per picture pixel */
  scale: number;
  /** width and height of one chunk in world pixels */
  size: number;
  chunks: GroundChunk[];
}

type TiledProperty = { name: string; value: unknown };

/** Read the painted-ground list from a Tiled map's properties, or null if the map has none. */
export function paintedGround(properties: unknown): PaintedGround | null {
  if (!Array.isArray(properties)) return null;
  const prop = (properties as TiledProperty[]).find((p) => p?.name === 'groundChunks');
  if (!prop || typeof prop.value !== 'string') return null;
  try {
    const info = JSON.parse(prop.value) as PaintedGround;
    if (typeof info.scale !== 'number' || typeof info.size !== 'number' || info.size <= 0) return null;
    if (!Array.isArray(info.chunks) || info.chunks.length === 0) return null;
    const ok = info.chunks.every((c) => typeof c.file === 'string' && /^[\w.-]+\.(jpg|png)$/.test(c.file)
      && Number.isFinite(c.x) && Number.isFinite(c.y));
    return ok ? info : null;
  } catch {
    return null;
  }
}

export interface View {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Which chunks (by index) touch the view grown by `margin` world pixels on every side.
 * Load these; drop loaded chunks that fall outside a larger margin so walking back and forth
 * along an edge doesn't reload the same picture over and over.
 */
export function chunksNear(info: PaintedGround, view: View, margin: number): number[] {
  const x0 = view.x - margin, y0 = view.y - margin;
  const x1 = view.x + view.width + margin, y1 = view.y + view.height + margin;
  const out: number[] = [];
  info.chunks.forEach((c, i) => {
    if (c.x < x1 && c.x + info.size > x0 && c.y < y1 && c.y + info.size > y0) out.push(i);
  });
  return out;
}

/** Texture key for chunk i. */
export const groundKey = (i: number): string => `ground-${i}`;
