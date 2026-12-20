/**
 * Painted ground: the map's grass, roads, creek and trails drawn as smooth pictures instead of
 * square tiles (made by tools/map_pipeline/paint_ground.py). The map lists the pictures in its
 * "groundChunks" property; the ground tile layer stays (hidden) to decide where you can walk.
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
    if (typeof info.scale !== 'number' || !Array.isArray(info.chunks) || info.chunks.length === 0) return null;
    const ok = info.chunks.every((c) => typeof c.file === 'string' && /^[\w.-]+\.(jpg|png)$/.test(c.file)
      && Number.isFinite(c.x) && Number.isFinite(c.y));
    return ok ? info : null;
  } catch {
    return null;
  }
}

/** Texture key for chunk i. */
export const groundKey = (i: number): string => `ground-${i}`;
