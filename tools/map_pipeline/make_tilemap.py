"""Turn map features into a Tiled map (.tmj) for the game.

Two modes:
  --area PRIVATE/area.json --raw PRIVATE/raw   real neighborhood from fetch_overture.py output
  --placeholder                                 a made-up neighborhood (no real data)

The output contains only tiles and story markers: no street names, house numbers or coordinates
(requirement R21.6). Open it in Tiled to tidy it up by hand; markers can be dragged around.

Layers written:
  ground   walkable and non-walkable ground tiles (grass, road, sidewalk, water ...)
  solid    roofs, bushes, hedges (tiles with the "collides" property block movement)
  above    tree tops drawn over the characters
  markers  object layer: spawn, parent, parent2, friend1, friend2, clue_tag, clue_prints,
           clue_ball, friend3, stormy, lilly_spot, home_door
"""
from __future__ import annotations

import argparse
import json
import math
import os
import random
from collections import deque

from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.ops import transform, unary_union  # noqa: F401  (transform kept for shapely<2.1)
from shapely.prepared import prep

TILE_NAMES = [
    "grass", "grass_flowers", "road", "road_line", "sidewalk", "driveway", "park", "water",
    "roof", "roof_gray", "home_roof", "bush", "tree_top", "fence", "mud", "flower_bed",
    "hedge", "sand", "porch", "door", "tree_trunk",
]
GID = {n: i + 1 for i, n in enumerate(TILE_NAMES)}
SOLID = {"roof", "roof_gray", "home_roof", "bush", "water", "hedge", "fence", "tree_trunk"}
WALKABLE = {"grass", "grass_flowers", "road", "road_line", "sidewalk", "driveway", "park", "mud", "sand", "porch"}

ROAD_WIDTH_M = {  # carriageway width by Overture/OSM class
    "motorway": 14, "trunk": 12, "primary": 11, "secondary": 10, "tertiary": 9,
    "residential": 7, "unclassified": 7, "living_street": 6, "service": 4,
    "driveway": 3, "footway": 2, "sidewalk": 2, "path": 2, "pedestrian": 3, "cycleway": 2, "track": 3,
}
NO_SIDEWALK = {"service", "driveway", "footway", "sidewalk", "path", "pedestrian", "cycleway", "track"}


# ------------------------------------------------------------------ inputs
def load_real(area_path, raw_dir):
    area = json.load(open(os.path.expanduser(area_path)))
    lon0, lat0 = area["center_lon"], area["center_lat"]
    hw, hh, mpt = area["half_width_m"], area["half_height_m"], area["meters_per_tile"]
    kx = 111320 * math.cos(math.radians(lat0))
    ky = 110574

    def proj(x, y, z=None):  # lon/lat -> local meters, origin top-left, y down
        return ((x - lon0) * kx + hw, (lat0 - y) * ky + hh)

    def load(name):
        p = os.path.join(os.path.expanduser(raw_dir), f"{name}.geojson")
        if not os.path.exists(p):
            return []
        fc = json.load(open(p))
        return [(transform(proj, shape(f["geometry"])), f["properties"]) for f in fc["features"]]

    feats = {n: load(n) for n in ("roads", "buildings", "land_use", "land_cover", "water")}
    return feats, (2 * hw, 2 * hh, mpt), Point(hw, hh)


def make_placeholder():
    """A made-up neighborhood: two crossing streets, a cul-de-sac, houses, a small park and pond."""
    W, H, mpt = 320, 240, 2
    roads = [
        (LineString([(0, 120), (320, 120)]), {"class": "residential"}),
        (LineString([(170, 0), (170, 240)]), {"class": "residential"}),
        (LineString([(170, 190), (280, 190)]), {"class": "residential"}),
        (LineString([(40, 120), (40, 230)]), {"class": "footway"}),
    ]
    buildings = []
    rnd = random.Random(3)
    for x in range(10, 160, 30):  # houses north and south of the main street
        buildings.append((box(x, 82, x + 20, 104), {}))
        buildings.append((box(x + 4, 136, x + 22, 156), {}))
    for x in range(190, 320, 32):
        buildings.append((box(x, 80, x + 22, 104), {}))
        buildings.append((box(x + 2, 140, x + 22, 160), {}))
        buildings.append((box(x + 4, 205, x + 24, 228), {}))
    for y in range(10, 70, 30):
        buildings.append((box(130, y, 152, y + 20), {}))
        buildings.append((box(190, y, 212, y + 22), {}))
    land_use = [(box(60, 170, 150, 236), {"subtype": "park", "class": "park"})]
    water = [(Point(110, 210).buffer(14), {"subtype": "pond"})]
    land_cover = [(box(220, 4, 316, 60), {"subtype": "forest"})]
    # the family home: the house just north of the main street, left of the crossing
    home_center = Point(110 + 10, 93)
    _ = rnd
    return {"roads": roads, "buildings": buildings, "land_use": land_use, "land_cover": land_cover, "water": water}, (W, H, mpt), home_center


# ------------------------------------------------------------------ rasterize
def rasterize(feats, dims, home_hint, seed=1):
    Wm, Hm, mpt = dims
    W, H = int(Wm / mpt), int(Hm / mpt)
    rnd = random.Random(seed)
    ground = [["grass"] * W for _ in range(H)]
    solid = [[None] * W for _ in range(H)]
    above = [[None] * W for _ in range(H)]

    def cells(geom):
        if geom.is_empty:
            return
        pg = prep(geom)
        minx, miny, maxx, maxy = geom.bounds
        for ty in range(max(0, int(miny / mpt)), min(H, int(maxy / mpt) + 1)):
            for tx in range(max(0, int(minx / mpt)), min(W, int(maxx / mpt) + 1)):
                if pg.contains(Point((tx + 0.5) * mpt, (ty + 0.5) * mpt)):
                    yield tx, ty

    for g, p in feats["land_use"]:
        kind = (p.get("subtype") or "") + " " + (p.get("class") or "")
        tile = "park" if any(k in kind for k in ("park", "recreation", "grass", "meadow", "garden", "playground")) else None
        if "playground" in kind:
            tile = "sand"
        if tile and g.geom_type in ("Polygon", "MultiPolygon"):
            for tx, ty in cells(g):
                ground[ty][tx] = tile
    for g, p in feats["water"]:
        geom = g if g.geom_type in ("Polygon", "MultiPolygon") else g.buffer(2)
        for tx, ty in cells(geom):
            ground[ty][tx] = "water"

    # roads: sidewalks first (wider buffer), then the carriageway on top
    road_geoms, side_geoms, path_geoms = [], [], []
    for g, p in feats["roads"]:
        if g.geom_type not in ("LineString", "MultiLineString"):
            continue
        cls = p.get("class") or p.get("subtype") or "residential"
        if p.get("subtype") and p.get("subtype") != "road":
            continue  # rail / water segments
        w = ROAD_WIDTH_M.get(cls, 6)
        if cls in ("footway", "path", "sidewalk", "pedestrian", "cycleway", "track"):
            path_geoms.append(g.buffer(w / 2, cap_style="flat"))
        elif cls in ("service", "driveway"):
            path_geoms.append(g.buffer(w / 2, cap_style="flat"))
        else:
            road_geoms.append(g.buffer(w / 2, cap_style="flat"))
            if cls not in NO_SIDEWALK:
                side_geoms.append(g.buffer(w / 2 + 2.2, cap_style="flat"))
    for tx, ty in cells(unary_union(side_geoms) if side_geoms else Polygon()):
        ground[ty][tx] = "sidewalk"
    for tx, ty in cells(unary_union(path_geoms) if path_geoms else Polygon()):
        if ground[ty][tx] != "sidewalk":
            ground[ty][tx] = "driveway"
    roads_union = unary_union(road_geoms) if road_geoms else Polygon()
    for tx, ty in cells(roads_union):
        ground[ty][tx] = "road"

    # buildings, with the home picked as the footprint nearest the home hint
    blds = [g for g, _ in feats["buildings"] if g.geom_type in ("Polygon", "MultiPolygon")]
    home = min(blds, key=lambda b: b.distance(home_hint)) if blds else None
    for b in blds:
        tile = "home_roof" if b is home else rnd.choice(["roof", "roof_gray"])
        for tx, ty in cells(b):
            solid[ty][tx] = tile
            ground[ty][tx] = "driveway"

    # trees: forests/shrub land cover get dense trees; elsewhere a light scatter on grass
    tree_zone = unary_union([g for g, p in feats["land_cover"] if (p.get("subtype") or "") in ("forest", "shrub", "wetland")] or [Polygon()])
    tz = prep(tree_zone)
    for ty in range(1, H - 1):
        for tx in range(W):
            if ground[ty][tx] not in ("grass", "park") or solid[ty][tx]:
                continue
            c = Point((tx + 0.5) * mpt, (ty + 0.5) * mpt)
            chance = 0.07 if tz.contains(c) else 0.01
            if rnd.random() < chance and _clear(ground, solid, tx, ty, W, H) and _clear(ground, solid, tx, ty - 1, W, H):
                if rnd.random() < 0.25:
                    solid[ty][tx] = "bush"
                else:
                    solid[ty][tx] = "tree_trunk"
                    above[ty - 1][tx] = "tree_top"
            elif ground[ty][tx] == "grass" and rnd.random() < 0.03:
                ground[ty][tx] = "grass_flowers"

    # dashed center line on straight horizontal/vertical road runs
    for ty in range(H):
        for tx in range(W):
            if ground[ty][tx] == "road" and (tx + ty) % 3 == 0:
                n = sum(1 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)) if 0 <= tx + dx < W and 0 <= ty + dy < H and ground[ty + dy][tx + dx] == "road")
                if n == 4 and _is_center(ground, tx, ty, W, H):
                    ground[ty][tx] = "road_line"

    return ground, solid, above, home, (W, H, mpt)


def _clear(ground, solid, tx, ty, W, H):
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            x, y = tx + dx, ty + dy
            if 0 <= x < W and 0 <= y < H and (solid[y][x] or ground[y][x] in ("road", "sidewalk", "driveway")):
                return False
    return True


def _is_center(ground, tx, ty, W, H):
    # a road tile is a centre-line tile if it is in the middle of a vertical or horizontal run
    def run(dx, dy):
        n = 0
        x, y = tx + dx, ty + dy
        while 0 <= x < W and 0 <= y < H and ground[y][x] in ("road", "road_line"):
            n += 1
            x, y = x + dx, y + dy
        return n
    h = (run(1, 0), run(-1, 0))
    v = (run(0, 1), run(0, -1))
    return (abs(v[0] - v[1]) <= 0 and v[0] + v[1] <= 6) or (abs(h[0] - h[1]) <= 0 and h[0] + h[1] <= 6)


# ------------------------------------------------------------------ story markers
def walkable(ground, solid, x, y):
    return ground[y][x] in WALKABLE and solid[y][x] is None


def bfs(ground, solid, start, W, H):
    dist = {start: 0}
    q = deque([start])
    while q:
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            n = (x + dx, y + dy)
            if 0 <= n[0] < W and 0 <= n[1] < H and n not in dist and walkable(ground, solid, *n):
                dist[n] = dist[(x, y)] + 1
                q.append(n)
    return dist


def place_markers(ground, solid, above, home, dims, seed=1):
    W, H, mpt = dims
    rnd = random.Random(seed)
    # home door: walkable tile next to the home roof closest to a road/sidewalk
    home_cells = [(x, y) for y in range(H) for x in range(W) if solid[y][x] == "home_roof"]
    if not home_cells:
        home_cells = [(W // 2, H // 2)]
    edge = []
    for x, y in home_cells:
        for dx, dy in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            n = (x + dx, y + dy)
            if 0 <= n[0] < W and 0 <= n[1] < H and walkable(ground, solid, *n):
                edge.append(n)
    if not edge:
        raise SystemExit("home has no walkable tile next to it; edit the map")
    streets = [(x, y) for y in range(H) for x in range(W) if ground[y][x] in ("sidewalk", "road")]
    door = min(edge, key=lambda c: min((abs(c[0] - s[0]) + abs(c[1] - s[1]) for s in streets), default=0))
    ground[door[1]][door[0]] = "porch"
    dist = bfs(ground, solid, door, W, H)
    far = max(dist.values())
    scale = min(1.0, far / 90)

    chosen = [door]

    def pick(target, ok=lambda c: True, spread=8):
        target = int(target * scale)
        cands = [c for c, d in dist.items() if ok(c) and all(abs(c[0] - o[0]) + abs(c[1] - o[1]) >= spread for o in chosen)]
        if not cands:
            cands = list(dist)
        best = min(cands, key=lambda c: (abs(dist[c] - target), rnd.random()))
        chosen.append(best)
        return best

    def near_other_house(c):
        x, y = c
        return any(0 <= x + dx < W and 0 <= y + dy < H and solid[y + dy][x + dx] in ("roof", "roof_gray")
                   for dx, dy in ((0, 1), (0, -1), (1, 0), (-1, 0)))

    def on_grass(c):
        return ground[c[1]][c[0]] in ("grass", "grass_flowers", "park")

    spawn = (door[0], door[1])
    parent = next(((door[0] + dx, door[1] + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
                   if (door[0] + dx, door[1] + dy) in dist), door)
    chosen.append(parent)
    tag = pick(10, on_grass)
    n1 = pick(25, near_other_house)
    prints = pick(42, on_grass)
    ground[prints[1]][prints[0]] = "mud"
    n2 = pick(58, near_other_house)
    ball = pick(70, on_grass)
    n3 = pick(78, near_other_house)
    lilly = pick(90, on_grass)
    stormy = min((c for c in dist if 2 <= abs(c[0] - lilly[0]) + abs(c[1] - lilly[1]) <= 4 and c not in chosen),
                 key=lambda c: dist[c], default=ball)
    # Lilly hides behind a bush clump: bushes on the far side, the near side left open
    for dx, dy in ((0, -1), (1, -1), (-1, -1)):
        x, y = lilly[0] + dx, lilly[1] + dy
        if 0 <= x < W and 0 <= y < H and walkable(ground, solid, x, y) and (x, y) not in chosen:
            solid[y][x] = "bush"

    parent2 = next(((door[0] + dx, door[1] + dy) for dx, dy in ((-1, 0), (1, 0), (0, 1), (-2, 0), (2, 0))
                    if (door[0] + dx, door[1] + dy) in dist and (door[0] + dx, door[1] + dy) not in chosen), parent)
    markers = {
        "spawn": spawn, "parent2": parent2, "home_door": door, "parent": parent, "clue_tag": tag, "friend1": n1, "friend3": n3,
        "clue_prints": prints, "friend2": n2, "clue_ball": ball, "stormy": stormy, "lilly_spot": lilly,
    }
    return markers


# ------------------------------------------------------------------ output
def write_tmj(path, ground, solid, above, markers, dims):
    W, H, _ = dims
    T = 32

    def layer(i, name, grid):
        data = [GID[grid[y][x]] if grid[y][x] else 0 for y in range(H) for x in range(W)]
        return {"id": i, "name": name, "type": "tilelayer", "width": W, "height": H, "x": 0, "y": 0,
                "opacity": 1, "visible": True, "data": data}

    objects = []
    for i, (name, (x, y)) in enumerate(sorted(markers.items()), start=1):
        objects.append({"id": i, "name": name, "type": "marker", "x": x * T + T / 2, "y": y * T + T / 2,
                        "width": 0, "height": 0, "point": True, "rotation": 0, "visible": True})
    tiles = [{"id": i, "properties": [{"name": "collides", "type": "bool", "value": True}]}
             for i, n in enumerate(TILE_NAMES) if n in SOLID]
    tmj = {
        "type": "map", "version": "1.10", "tiledversion": "1.11.0", "orientation": "orthogonal",
        "renderorder": "right-down", "width": W, "height": H, "tilewidth": T, "tileheight": T,
        "infinite": False, "nextlayerid": 5, "nextobjectid": len(objects) + 1,
        "layers": [
            layer(1, "ground", ground), layer(2, "solid", solid), layer(3, "above", above),
            {"id": 4, "name": "markers", "type": "objectgroup", "draworder": "topdown", "x": 0, "y": 0,
             "opacity": 1, "visible": True, "objects": objects},
        ],
        "tilesets": [{
            "firstgid": 1, "name": "neighborhood", "image": "../tilesets/neighborhood.png",
            "imagewidth": 256, "imageheight": 32 * ((len(TILE_NAMES) + 7) // 8), "tilewidth": T, "tileheight": T,
            "tilecount": len(TILE_NAMES), "columns": 8, "margin": 0, "spacing": 0, "tiles": tiles,
        }],
    }
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with open(path, "w") as f:
        json.dump(tmj, f, separators=(",", ":"))
    print(f"wrote {path}: {W}x{H} tiles, markers: {', '.join(sorted(markers))}")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--placeholder", action="store_true")
    ap.add_argument("--area", help="private area.json (center, size, meters per tile)")
    ap.add_argument("--raw", help="private folder with fetch_overture.py GeoJSON")
    ap.add_argument("--out", required=True)
    ap.add_argument("--seed", type=int, default=1)
    a = ap.parse_args(argv)
    if a.placeholder:
        feats, dims, hint = make_placeholder()
    else:
        if not (a.area and a.raw):
            ap.error("--area and --raw are required unless --placeholder")
        feats, dims, hint = load_real(a.area, a.raw)
    ground, solid, above, home, tdims = rasterize(feats, dims, hint, a.seed)
    markers = place_markers(ground, solid, above, home, tdims, a.seed)
    write_tmj(a.out, ground, solid, above, markers, tdims)


if __name__ == "__main__":
    main()
