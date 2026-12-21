"""Paint the map's ground (grass, field, creek, roads, sidewalks, trails) as smooth pictures.

The tile grid makes every edge a staircase. Here the same shapes the map was built from (road
outlines, the creek, the trail lines) are drawn directly, so curves stay curves. The pictures are
cut into chunks and listed in the map's "groundChunks" property; the game streams in only the
chunks near the camera, so a big map stays light on an iPad's memory.
The game draws them under the tiles and hides the blocky ground layer; the ground layer still
decides where you can walk.

Painted at PX pixels per tile and shown at 64 / PX scale, so it matches the doubled pixel art.
"""
from __future__ import annotations

import json
import os
import random

import numpy as np
import shapely

from PIL import Image, ImageDraw
from shapely.geometry import LineString, MultiLineString, Point, Polygon, box
from shapely.ops import unary_union
from shapely.prepared import prep

PX = 32        # painted pixels per tile (shown at 2x)
CHUNK = 25     # tiles per chunk side: 800 px pictures; the game loads only the ones near the camera

GRASS, GRASS_DK, GRASS_LT = (106, 190, 48), (75, 150, 40), (153, 229, 80)
FIELD, FIELD_DK, FIELD_LT = (196, 176, 102), (168, 148, 80), (220, 200, 130)
DIRT, DIRT_DK, DIRT_LT = (178, 140, 96), (150, 116, 80), (200, 166, 120)
BANK = (150, 130, 96)
ROAD, ROAD_DK, CURB = (89, 86, 82), (74, 72, 70), (60, 58, 56)
LINE = (238, 214, 96)
FIRE_RED = (206, 52, 46)
WALK, WALK_DK = (203, 199, 189), (176, 172, 162)
CONCRETE, CONCRETE_DK = (192, 188, 178), (170, 166, 156)
FLOWERS = [(217, 87, 99), (251, 242, 54), (215, 123, 186), (255, 255, 255)]


def _polys(geom):
    if geom is None or geom.is_empty:
        return []
    if geom.geom_type == "Polygon":
        return [geom]
    if hasattr(geom, "geoms"):
        return [p for g in geom.geoms for p in _polys(g)]
    return []


WATER_SHALLOW, WATER_DEEP = (104, 150, 150), (38, 80, 126)


def _paint_creek(img, d, water, s, seed):
    """A creek bank with pebbles and reeds, and water that darkens with depth, with ripples and glints."""
    rng = np.random.default_rng(seed + 4)
    bank = water.buffer(1.6)
    _fill(d, bank.buffer(0.5), (96, 150, 60), s)  # damp grass at the edge
    _fill(d, bank, BANK, s)
    _speckle(img, bank, [(170, 170, 165), (130, 130, 128), (120, 104, 76), (104, 90, 66)], s, 50, seed + 4)
    # pebbles: little stones with a lit top
    minx, miny, maxx, maxy = bank.bounds
    n = int((maxx - minx) * (maxy - miny) / 1.5)
    xs, ys = rng.uniform(minx, maxx, n), rng.uniform(miny, maxy, n)
    keep = shapely.contains_xy(bank, xs, ys) & ~shapely.contains_xy(water, xs, ys)
    for x, y in zip(xs[keep], ys[keep]):
        r = rng.uniform(1.5, 3.2)
        g = int(rng.uniform(120, 170))
        d.ellipse([x * s - r, y * s - r * 0.7, x * s + r, y * s + r * 0.7], fill=(g, g, g - 6))
        d.point((x * s - r * 0.3, y * s - r * 0.3), fill=(g + 40, g + 40, g + 34))
    # water: distance from the bank sets the color
    from scipy.ndimage import distance_transform_edt
    x0, y0 = max(0, int(water.bounds[0] * s) - 2), max(0, int(water.bounds[1] * s) - 2)
    x1, y1 = min(img.width, int(water.bounds[2] * s) + 3), min(img.height, int(water.bounds[3] * s) + 3)
    if x1 > x0 and y1 > y0:
        mask = Image.new("L", (x1 - x0, y1 - y0), 0)
        md = ImageDraw.Draw(mask)
        for p in _polys(water):
            md.polygon([(x * s - x0, y * s - y0) for x, y in p.exterior.coords], fill=255)
            for ring in p.interiors:
                md.polygon([(x * s - x0, y * s - y0) for x, y in ring.coords], fill=0)
        m = np.asarray(mask) > 0
        dist = distance_transform_edt(m)
        k = np.clip(dist / (1.6 * s), 0, 1) ** 0.8  # 0 at the edge, 1 about 1.6 m in
        k = np.round(k * 5) / 5  # a few bands, like painted pixel art
        shallow, deep = np.array(WATER_SHALLOW, float), np.array(WATER_DEEP, float)
        rgb = (shallow[None, None, :] * (1 - k[..., None]) + deep[None, None, :] * k[..., None]).astype(np.uint8)
        region = np.asarray(img.crop((x0, y0, x1, y1))).copy()
        region[m] = rgb[m]
        img.paste(Image.fromarray(region), (x0, y0))
    _outline(d, water, (66, 84, 70), s)  # the wet edge
    # ripples (short curved strokes) and a few bright glints, only on the water
    inner = water.buffer(-0.5)
    minx, miny, maxx, maxy = water.bounds
    n = int((maxx - minx) * (maxy - miny) / 4)
    xs, ys = rng.uniform(minx, maxx, n), rng.uniform(miny, maxy, n)
    for x, y in zip(*(a[shapely.contains_xy(inner, xs, ys)] for a in (xs, ys))):
        w = rng.uniform(3, 7)
        d.arc([x * s - w, y * s - 2, x * s + w, y * s + 2], 200, 340, fill=(150, 196, 214))
        if rng.random() < 0.15:
            d.point((x * s + w * 0.5, y * s - 2), fill=(240, 250, 255))
    # reeds and grass tufts along the outer bank
    edge = bank.buffer(0.3).difference(bank.buffer(-0.2))
    minx, miny, maxx, maxy = edge.bounds
    n = int((maxx - minx) * (maxy - miny) / 3)
    xs, ys = rng.uniform(minx, maxx, n), rng.uniform(miny, maxy, n)
    for x, y in zip(*(a[shapely.contains_xy(edge, xs, ys)] for a in (xs, ys))):
        px_, py_ = x * s, y * s
        for dx in (-2, 0, 2):
            d.line([px_ + dx, py_, px_ + dx * 1.5, py_ - rng.uniform(4, 8)], fill=(70, 130, 50))
        if rng.random() < 0.2:  # a cattail
            d.line([px_, py_, px_, py_ - 10], fill=(80, 120, 50))
            d.rectangle([px_ - 1, py_ - 12, px_ + 1, py_ - 8], fill=(120, 80, 46))


def _fill(d, geom, color, s, hole=None):
    """Fill a shapely (multi)polygon, in map meters, scaled by s pixels per meter.

    Holes stay as they were (e.g. the textured grass inside a block ringed by sidewalk), unless
    `hole` gives a color for them.
    """
    img = d._image
    for p in _polys(geom):
        minx, miny, maxx, maxy = p.bounds
        x0, y0 = max(0, int(minx * s) - 1), max(0, int(miny * s) - 1)
        x1, y1 = min(img.width, int(maxx * s) + 2), min(img.height, int(maxy * s) + 2)
        if x1 <= x0 or y1 <= y0:
            continue
        mask = Image.new("L", (x1 - x0, y1 - y0), 0)
        md = ImageDraw.Draw(mask)
        md.polygon([(x * s - x0, y * s - y0) for x, y in p.exterior.coords], fill=255)
        for ring in p.interiors:
            md.polygon([(x * s - x0, y * s - y0) for x, y in ring.coords], fill=0)
        img.paste(color, (x0, y0, x1, y1), mask)
        if hole:
            for ring in p.interiors:
                d.polygon([(x * s, y * s) for x, y in ring.coords], fill=hole)


def _outline(d, geom, color, s, width=1):
    for p in _polys(geom):
        for ring in [p.exterior, *p.interiors]:
            d.line([(x * s, y * s) for x, y in ring.coords], fill=color, width=width)


def _speckle(img, mask_geom, colors, s, n_per_tile, seed):
    """Sprinkle texture dots inside a shape."""
    if mask_geom is None or mask_geom.is_empty:
        return
    rng = np.random.default_rng(seed)
    minx, miny, maxx, maxy = mask_geom.bounds
    n = int((maxx - minx) * (maxy - miny) * s * s / (PX * PX) * n_per_tile)
    xs, ys = rng.uniform(minx, maxx, n), rng.uniform(miny, maxy, n)
    keep = shapely.contains_xy(mask_geom, xs, ys)
    px = img.load()
    picks = rng.integers(0, len(colors), n)
    for x, y, k in zip(xs[keep], ys[keep], picks[keep]):
        ix, iy = int(x * s), int(y * s)
        if 0 <= ix < img.width and 0 <= iy < img.height:
            px[ix, iy] = colors[k]


def _chaikin(coords, rounds=4):
    pts = list(coords)
    for _ in range(rounds):
        out = []
        for (x0, y0), (x1, y1) in zip(pts, pts[1:] + pts[:1]):
            out += [(0.75 * x0 + 0.25 * x1, 0.75 * y0 + 0.25 * y1), (0.25 * x0 + 0.75 * x1, 0.25 * y0 + 0.75 * y1)]
        pts = out
    return pts


def smooth_creek(geom):
    """The creek outline in the map data zigzags: simplify it, then round it into natural bends."""
    return _smooth(geom.simplify(3.0).buffer(2.5).buffer(-2.5).simplify(2.0))


def smooth_line(line: LineString, rounds=3) -> LineString:
    """Round the corners of a hand-drawn line, keeping its two ends."""
    pts = list(line.coords)
    for _ in range(rounds):
        out = [pts[0]]
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            out += [(0.75 * x0 + 0.25 * x1, 0.75 * y0 + 0.25 * y1), (0.25 * x0 + 0.75 * x1, 0.25 * y0 + 0.75 * y1)]
        pts = out + [pts[-1]]
    return LineString(pts)


def _smooth(geom):
    """Round off corners (Chaikin's corner cutting) so bends look natural."""
    polys = [Polygon(_chaikin(list(p.exterior.coords)[:-1]), [_chaikin(list(r.coords)[:-1]) for r in p.interiors])
             for p in _polys(geom)]
    return unary_union([p.buffer(0) for p in polys]) if polys else geom


def _lines(geom):
    if isinstance(geom, LineString):
        return [geom]
    if isinstance(geom, MultiLineString):
        return list(geom.geoms)
    return [g for g in getattr(geom, "geoms", []) if isinstance(g, LineString)]


def paint(ground, paint_geoms, dims, seed=1) -> Image.Image:
    W, H, mpt = dims
    s = PX / mpt  # pixels per meter
    frame = box(-4, -4, W * mpt + 4, H * mpt + 4)  # map data reaches far past the play area

    def clip(g):
        return g.intersection(frame) if g is not None and not g.is_empty else g

    paint_geoms = {k: ([clip(g) for g in v] if isinstance(v, list) and k != "centerlines" else
                       v if k == "centerlines" else clip(v)) for k, v in paint_geoms.items()}
    img = Image.new("RGB", (W * PX, H * PX), GRASS)
    d = ImageDraw.Draw(img)
    rnd = random.Random(seed)
    px = img.load()

    # grass texture: dots and little tufts, flowers where the map put them
    for _ in range(W * H * 22):
        x, y = rnd.randrange(img.width), rnd.randrange(img.height)
        px[x, y] = rnd.choice((GRASS_DK, GRASS_DK, GRASS_LT))
    for _ in range(W * H * 2):
        x, y = rnd.randrange(img.width), rnd.randrange(2, img.height)
        d.line([x, y, x - 1, y - 2], fill=GRASS_DK)
        d.line([x + 1, y, x + 2, y - 2], fill=GRASS_DK)
    for ty in range(H):
        for tx in range(W):
            if ground[ty][tx] == "grass_flowers":
                for _ in range(4):
                    fx, fy = tx * PX + rnd.randrange(3, PX - 3), ty * PX + rnd.randrange(3, PX - 3)
                    d.rectangle([fx, fy, fx + 1, fy + 1], fill=rnd.choice(FLOWERS))

    # woods: a darker, leafy forest floor under the trees
    woods = paint_geoms.get("woods")
    if woods is not None and not woods.is_empty:
        woods = _smooth(woods)
        _fill(d, woods.buffer(1.5), (90, 160, 52), s)
        _fill(d, woods, (64, 124, 46), s)
        _speckle(img, woods, [(50, 100, 38), (96, 150, 60), (120, 96, 60)], s, 80, seed + 8)

    # dry field with a soft, uneven edge
    field = paint_geoms.get("field")
    if field is not None and not field.is_empty:
        _fill(d, field.buffer(0.8), (160, 180, 80), s)
        _fill(d, field, FIELD, s)
        _speckle(img, field, [FIELD_DK, FIELD_LT, (150, 150, 70)], s, 60, seed + 1)

    # dirt trails and gravel
    trails = unary_union(paint_geoms.get("trails", []) or [Point(0, 0).buffer(0)])
    _fill(d, trails.buffer(0.35), DIRT_DK, s)
    _fill(d, trails, DIRT, s)
    _speckle(img, trails, [DIRT_DK, DIRT_LT], s, 30, seed + 2)
    gravel = unary_union(paint_geoms.get("gravel", []) or [Point(0, 0).buffer(0)])
    _fill(d, gravel, (184, 168, 140), s)
    _speckle(img, gravel, [(160, 146, 120), (206, 192, 166)], s, 40, seed + 3)

    # the creek: a pebbly bank, then water shaded from shallow at the edges to deep in the middle
    water = unary_union(paint_geoms.get("water", []) or [Point(0, 0).buffer(0)])
    if not water.is_empty:
        _paint_creek(img, d, water, s, seed)

    # service lanes and paved paths
    _fill(d, paint_geoms.get("service"), CONCRETE, s)
    paths = unary_union(paint_geoms.get("paths", []) or [Point(0, 0).buffer(0)])
    _fill(d, paths, (176, 176, 172), s)
    _speckle(img, paths, [(156, 156, 152)], s, 20, seed + 5)

    # the little playground: bark chips under the playset, and a dark asphalt path from the sidewalk
    for zone in paint_geoms.get("bark", []):
        _fill(d, zone.buffer(0.3), (92, 60, 40), s)
        _fill(d, zone, (122, 84, 56), s)
        _speckle(img, zone, [(92, 60, 40), (156, 114, 80)], s, 60, seed + 9)
    for zone in paint_geoms.get("play_paths", []):
        _fill(d, zone, (62, 62, 64), s)
        _speckle(img, zone, [(48, 48, 50), (84, 84, 86)], s, 30, seed + 10)

    # the church's parking lots: dark asphalt with white stall lines
    for zone in paint_geoms.get("parking", []):
        if zone is None or zone.is_empty:
            continue
        _fill(d, zone, (74, 76, 80), s)
        _speckle(img, zone, [(60, 62, 66), (92, 94, 98)], s, 30, seed + 11)
        _outline(d, zone, (120, 122, 124), s)
    for line in paint_geoms.get("stalls", []):
        if line is not None and not line.is_empty:
            for seg in _lines(line):
                d.line([(x * s, y * s) for x, y in seg.coords], fill=(236, 236, 230), width=3)

    # house driveways from the tile grid (they are rectangles anyway)
    smooth = prep(unary_union([g for g in (paint_geoms.get("service"), gravel, paths) if g is not None]))
    for ty in range(H):
        for tx in range(W):
            if ground[ty][tx] == "driveway" and not smooth.contains(Point((tx + 0.5) * mpt, (ty + 0.5) * mpt)):
                d.rectangle([tx * PX, ty * PX, tx * PX + PX - 1, ty * PX + PX - 1], fill=CONCRETE)
                if ty % 2 == 0:
                    d.line([tx * PX, ty * PX, tx * PX + PX - 1, ty * PX], fill=CONCRETE_DK)

    # sidewalks, then the road with its curb and dashed center line
    side, road = paint_geoms.get("side"), paint_geoms.get("road")
    _fill(d, side, WALK, s)
    _speckle(img, side, [WALK_DK], s, 10, seed + 6)
    _outline(d, side, (150, 160, 120), s)
    _fill(d, road, ROAD, s)
    _speckle(img, road, [ROAD_DK, (100, 97, 92)], s, 40, seed + 7)
    _outline(d, road, CURB, s, 2)
    for zone in paint_geoms.get("fire_lanes", []):  # red-painted "fire lane" curbs, with worn white letters
        if road is None or road.is_empty or zone is None or zone.is_empty:
            continue
        for seg in _lines(road.boundary.intersection(zone)):
            d.line([(x * s, y * s) for x, y in seg.coords], fill=FIRE_RED, width=4)
            t = 1.0
            while t + 1.0 < seg.length:
                a, b = seg.interpolate(t), seg.interpolate(t + 1.0)
                d.line([a.x * s, a.y * s, b.x * s, b.y * s], fill=(246, 236, 232), width=1)
                t += 3.0
    if road is not None and not road.is_empty:
        inside = prep(road.buffer(-2.5))
        for line in paint_geoms.get("centerlines", []):
            for seg in _lines(line):
                L = seg.length
                t = 0.0
                while t + 2.5 < L:
                    a, b = seg.interpolate(t), seg.interpolate(t + 2.5)
                    if inside.contains(a) and inside.contains(b):
                        d.line([a.x * s, a.y * s, b.x * s, b.y * s], fill=LINE, width=2)
                    t += 6.0
    return img


def write_chunks(img: Image.Image, out_dir: str, name: str, dims) -> dict:
    """Cut the picture into CHUNK x CHUNK-tile JPEGs; return the map property that lists them."""
    W, H, _ = dims
    os.makedirs(out_dir, exist_ok=True)
    files = []
    for cy in range(0, H, CHUNK):
        for cx in range(0, W, CHUNK):
            box = (cx * PX, cy * PX, min(W, cx + CHUNK) * PX, min(H, cy + CHUNK) * PX)
            fn = f"{name}.ground_{cx // CHUNK}_{cy // CHUNK}.jpg"
            img.crop(box).save(os.path.join(out_dir, fn), quality=90, optimize=False)
            files.append({"file": fn, "x": cx * 64, "y": cy * 64})
    return {"scale": 64 / PX, "size": CHUNK * 64, "chunks": files}


def property_value(info: dict) -> str:
    return json.dumps(info, separators=(",", ":"))

