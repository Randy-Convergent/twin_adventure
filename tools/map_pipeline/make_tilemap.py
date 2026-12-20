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
import sys
from collections import deque

from shapely.affinity import scale
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.ops import transform, unary_union  # noqa: F401  (transform kept for shapely<2.1)
from shapely.prepared import prep

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "art"))
from tile_names import COURT_H, COURT_W, HOME, HOME_H, HOME_W, HOUSE_STYLES, SOLID, TILE_NAMES, WALKABLE  # noqa: E402

GID = {n: i + 1 for i, n in enumerate(TILE_NAMES)}

ROAD_WIDTH_M = {  # carriageway width by Overture/OSM class
    "motorway": 14, "trunk": 12, "primary": 11, "secondary": 10, "tertiary": 9,
    "residential": 7, "unclassified": 7, "living_street": 6, "service": 4,
    "driveway": 3, "footway": 2, "sidewalk": 2, "path": 2, "pedestrian": 3, "cycleway": 2, "track": 3,
}
NO_SIDEWALK = {"service", "driveway", "footway", "sidewalk", "path", "pedestrian", "cycleway", "track"}


# ------------------------------------------------------------------ inputs
def load_real(area_path, raw_dir, extras_path=None):
    """Project lon/lat to local meters around the home, turn the map, and crop it.

    area.json (private): center_lon/center_lat (the home), meters_per_tile, and either
    half_width_m/half_height_m (map centred on the home) or frame_m [left, top, right, bottom] in
    meters from the home. rotate_deg turns the map clockwise so that, for example, the home's front
    faces down the screen (the 3/4 view only shows the south side of buildings).
    """
    area = json.load(open(os.path.expanduser(area_path)))
    lon0, lat0 = area["center_lon"], area["center_lat"]
    mpt = area["meters_per_tile"]
    if "frame_m" in area:
        left, top, right, bottom = area["frame_m"]
    else:
        left, top, right, bottom = -area["half_width_m"], -area["half_height_m"], area["half_width_m"], area["half_height_m"]
    th = math.radians(area.get("rotate_deg", 0))
    ct, st = math.cos(th), math.sin(th)
    kx = 111320 * math.cos(math.radians(lat0))
    ky = 110574

    def turn(x, y):  # meters from home, north-up (x east, y south) -> map meters
        return (x * ct - y * st - left, x * st + y * ct - top)

    def proj(x, y, z=None):
        return turn((x - lon0) * kx, (lat0 - y) * ky)

    def load(name):
        p = os.path.join(os.path.expanduser(raw_dir), f"{name}.geojson")
        if not os.path.exists(p):
            return []
        fc = json.load(open(p))
        return [(transform(proj, shape(f["geometry"])), f["properties"]) for f in fc["features"]]

    feats = {n: load(n) for n in ("roads", "buildings", "land_use", "land_cover", "water")}
    feats["extras"] = load_extras(extras_path, turn) if extras_path else {}
    return feats, (right - left, bottom - top, mpt), Point(*turn(0, 0))


def load_extras(path, turn):
    """Hand-drawn places from a PRIVATE extras.json, in meters from the home (x east, y south).

    {"fences": [[[x, y], ...], ...], "paths": [...], "trails": [...], "court": [[x, y], ...],
     "hoops": [[x, y]], "field": [[x, y], ...], "markers": {"friend2": [x, y], ...},
     "house_markers": {"friend1": [x, y]}, "trail_to_water": [x, y]}
    markers put a story spot at that point; house_markers put it at the door of the house nearest
    that point (for friends who live on the street).
    streets are drawn as residential roads (for streets the map data calls "service" roads);
    cul_de_sacs are [x, y, radius] turning circles. paths are paved (sidewalk tiles), trails are dirt. A fence gap is a gate.
    trail_to_water extends a trail from that point to the nearest water (the creek).
    """
    raw = json.load(open(os.path.expanduser(path)))
    pts = lambda seq: [turn(x, y) for x, y in seq]
    out = {k: [LineString(pts(line)) for line in raw.get(k, [])] for k in ("fences", "paths", "trails", "streets", "gravel")}
    out["circles"] = [Point(turn(x, y)).buffer(r) for x, y, r in raw.get("cul_de_sacs", [])]
    out["court"] = None
    if raw.get("court"):  # courts are drawn square to the screen: the turned outline's box, shrunk to keep its area
        turned = Polygon(pts(raw["court"]))
        box_ = turned.envelope
        k = math.sqrt(turned.area / box_.area)
        out["court"] = scale(box_, k, k, origin=turned.centroid)
    out["field"] = Polygon(pts(raw["field"])) if raw.get("field") else None
    out["hoops"] = [Point(turn(x, y)) for x, y in raw.get("hoops", [])]
    out["markers"] = {k: Point(turn(*v)) for k, v in raw.get("markers", {}).items()}
    out["house_markers"] = {k: Point(turn(*v)) for k, v in raw.get("house_markers", {}).items()}
    if raw.get("trail_to_water"):
        out["trail_to_water"] = Point(turn(*raw["trail_to_water"]))
    return out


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
    ex0 = feats.get("extras") or {}
    street_lines = ex0.get("streets", [])
    for c in ex0.get("circles", []):
        road_geoms.append(c)
        side_geoms.append(c.buffer(2.2))
    for line in street_lines:
        road_geoms.append(line.buffer(ROAD_WIDTH_M["residential"] / 2, cap_style="round"))
        side_geoms.append(line.buffer(ROAD_WIDTH_M["residential"] / 2 + 2.2, cap_style="round"))
    for g, p in feats["roads"]:
        if g.geom_type not in ("LineString", "MultiLineString"):
            continue
        cls = p.get("class") or p.get("subtype") or "residential"
        if p.get("subtype") and p.get("subtype") != "road":
            continue  # rail / water segments
        if any(g.hausdorff_distance(line) < 6 for line in street_lines + ex0.get("paths", [])):
            continue  # drawn as a street from extras instead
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

    ex = feats.get("extras") or {}
    # hand-drawn places behind the house: field, paved paths, the court, dirt trails, fences
    if ex.get("field") is not None:
        for tx, ty in cells(ex["field"]):
            if ground[ty][tx] in ("grass", "park"):
                ground[ty][tx] = "field"
    for line in ex.get("paths", []):
        for tx, ty in cells(line.buffer(1.4)):
            if ground[ty][tx] not in ("road", "road_line", "sidewalk") and not ground[ty][tx].startswith("court_"):
                ground[ty][tx] = "path_slope"  # the paved path runs downhill to the street
    for line in ex.get("gravel", []):  # gravel spurs
        for tx, ty in cells(line.buffer(1.4)):
            if ground[ty][tx] in ("grass", "grass_flowers", "park", "field"):
                ground[ty][tx] = "driveway"
    if ex.get("court") is not None:  # the court picture, centred where the satellite view shows it
        c = ex["court"].centroid
        cx0, cy0 = int(c.x / mpt) - COURT_W // 2, int(c.y / mpt) - COURT_H // 2
        for r in range(COURT_H):
            for col in range(COURT_W):
                if 0 <= cy0 + r < H and 0 <= cx0 + col < W:
                    ground[cy0 + r][cx0 + col] = f"court_{r}_{col}"
                    solid[cy0 + r][cx0 + col] = None
    trails = list(ex.get("trails", []))
    if ex.get("trail_to_water") is not None:
        waters = [(tx, ty) for ty in range(H) for tx in range(W) if ground[ty][tx] == "water"]
        if waters:
            p0 = ex["trail_to_water"]
            wx, wy = min(waters, key=lambda c: (c[0] * mpt - p0.x) ** 2 + (c[1] * mpt - p0.y) ** 2)
            trails.append(LineString([(p0.x, p0.y), ((wx + 0.5) * mpt, (wy + 0.5) * mpt)]))
            ex["lilly_hint"] = (wx, wy)  # Lilly waits where the trail meets the creek
    for line in trails:
        for tx, ty in cells(line.buffer(1.3)):
            if ground[ty][tx] != "water":
                ground[ty][tx] = "trail"
    # creek banks: a strip of gravel along the water so Lilly has somewhere to wait
    for ty in range(H):
        for tx in range(W):
            if ground[ty][tx] in ("grass", "park", "field", "trail") and any(
                    0 <= tx + dx < W and 0 <= ty + dy < H and ground[ty + dy][tx + dx] == "water"
                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                ground[ty][tx] = "creek_bank"
    for line in ex.get("fences", []):
        for tx, ty in cells(line.buffer(0.8)):
            if ground[ty][tx] not in ("road", "road_line", "sidewalk", "water"):
                solid[ty][tx] = "fence"

    # buildings in 3/4 view, with the home picked as the footprint nearest the home hint
    blds = [g for g, _ in feats["buildings"] if g.geom_type in ("Polygon", "MultiPolygon")]
    home = min(blds, key=lambda b: b.distance(home_hint)) if blds else None
    houses = draw_houses(ground, solid, blds, home, rnd, cells, W, H)
    fence_backyards(ground, solid, houses, W, H)

    # trees: forests/shrub land cover get dense trees; elsewhere a light scatter on grass
    tree_zone = unary_union([g for g, p in feats["land_cover"] if (p.get("subtype") or "") in ("forest", "shrub", "wetland")] or [Polygon()])
    tz = prep(tree_zone)
    water_cells = [Point((x + 0.5) * mpt, (y + 0.5) * mpt) for y in range(H) for x in range(W) if ground[y][x] == "water"]
    near_water = prep(unary_union([p.buffer(16) for p in water_cells]) if water_cells else Polygon())
    for ty in range(1, H - 1):
        for tx in range(W):
            if ground[ty][tx] not in ("grass", "park") or solid[ty][tx]:
                continue
            c = Point((tx + 0.5) * mpt, (ty + 0.5) * mpt)
            chance = 0.07 if tz.contains(c) else 0.01
            if near_water.contains(c):
                chance = 0.22  # woods along the creek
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

    return ground, solid, above, houses, (W, H, mpt)


def draw_houses(ground, solid, blds, home, rnd, cells, W, H):
    """Draw every building as a 3/4-view house over its footprint's bounding box.

    The bottom row is the front wall the player sees. A house whose street is below it gets a
    door and garage and a driveway down to the street; the others show their back wall.
    The family home uses the facade drawn from the street photo (HOME_W x HOME_H tiles).
    Returns a list of {"cells", "door", "home"} used to place markers.
    """
    houses = []
    taken = set()
    order = sorted(blds, key=lambda b: b is not home)  # home first so nothing draws over it
    for b in order:
        cs = list(cells(b))
        if not cs:
            continue
        xs, ys = [c[0] for c in cs], [c[1] for c in cs]
        x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
        if b is home:
            cx = (x0 + x1 + 1) // 2
            x0, x1 = cx - HOME_W // 2, cx - HOME_W // 2 + HOME_W - 1
            y0 = y1 - HOME_H + 1
        if x1 - x0 < 2 or y1 - y0 < 2:  # sheds and garages: a plain roof
            for x, y in cs:
                if (x, y) not in taken:
                    solid[y][x] = "roof_gray"
                    ground[y][x] = "driveway"
            continue
        box_cells = [(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1) if 0 <= x < W and 0 <= y < H]
        if any(c in taken for c in box_cells):
            continue
        taken.update(box_cells)
        for x, y in box_cells:
            ground[y][x] = "driveway"
        front = any(ground[y][(x0 + x1) // 2] in ("road", "road_line", "sidewalk") for y in range(y1 + 1, min(H, y1 + 14)))
        if b is home:
            for r in range(HOME_H):
                for c in range(HOME_W):
                    if 0 <= y0 + r < H and 0 <= x0 + c < W:
                        solid[y0 + r][x0 + c] = f"home_{r}_{c}"
            door = (x0 + 2, y1 + 1)
            garage = [x0 + 4, x0 + 5]
        else:
            style = rnd.choice(HOUSE_STYLES)
            w = x1 - x0 + 1
            for y in range(y0, y1 + 1):
                for x in range(x0, x1 + 1):
                    if y == y0:
                        part = "roof_top"
                    elif y < y1 - 2:
                        part = "roof"
                    elif y == y1 - 2:
                        part = "roof_eave"
                    elif y == y1 - 1:
                        part = "wall_win" if (x - x0) % 2 == 1 else "wall"
                    else:
                        part = "wall_win" if (x - x0) % 3 == 1 else "wall"
                    solid[y][x] = f"{style}_{part}"
            if front and w >= 4:
                door_x, garage = x0 + 1, [x1 - 1, x1] if w >= 5 else [x1]
                for gx in garage:
                    solid[y1][gx] = f"{style}_garage"
            else:
                door_x, garage = x0 + w // 2, []
            solid[y1][door_x] = f"{style}_door"
            door = (door_x, y1 + 1)
        if not front:
            garage = []
        for gx in garage:  # driveway from the garage down to the street
            for y in range(y1 + 1, min(H, y1 + 14)):
                if ground[y][gx] in ("road", "road_line", "sidewalk") or solid[y][gx]:
                    break
                ground[y][gx] = "driveway"
        if 0 <= door[1] < H and not solid[door[1]][door[0]]:
            ground[door[1]][door[0]] = "porch"
        houses.append({"cells": set(box_cells), "door": door, "home": b is home, "geom": b, "front": front})
    return houses


def fence_backyards(ground, solid, houses, W, H, depth=5):
    """A fenced backyard behind every house. The home's back fence has a gate in the middle.

    "Behind" is the side away from the street: above a house that faces down, below one whose
    street is above it. Fences only go on open grass, so streets, paths and trails stay open.
    """
    open_ground = ("grass", "grass_flowers", "park", "field")
    for h in houses:
        xs = [c[0] for c in h["cells"]]
        ys = [c[1] for c in h["cells"]]
        x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
        if h.get("front", True):
            ya, yb, edge = y0 - depth, y0 - 1, y0 - depth
        else:
            ya, yb, edge = y1 + 2, y1 + 1 + depth, y1 + 1 + depth
        line = [(x, edge) for x in range(x0, x1 + 1)]
        line += [(x0, y) for y in range(ya, yb + 1)] + [(x1, y) for y in range(ya, yb + 1)]
        gate = {((x0 + x1) // 2, edge), ((x0 + x1) // 2 + 1, edge)} if h["home"] else set()
        for x, y in line:
            if (x, y) in gate:
                continue
            if 0 <= x < W and 0 <= y < H and ground[y][x] in open_ground and not solid[y][x]:
                solid[y][x] = "fence"


def _clear(ground, solid, tx, ty, W, H):
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            x, y = tx + dx, ty + dy
            if 0 <= x < W and 0 <= y < H and (solid[y][x] or ground[y][x] in (
                    "road", "sidewalk", "driveway", "trail", "court", "court_line", "porch", "creek_bank")):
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


def place_markers(ground, solid, above, houses, dims, seed=1, fixed=None, at_house=None, lilly_hint=None):
    """Story spots. fixed: {name: Point in map meters}; at_house: {name: Point near a house}.

    Spots not given are chosen along the walking distance from the home door, so the search
    moves outward: clue_tag, friend1, clue_prints, friend2, clue_ball, friend3, lilly_spot.
    lilly_spot "near the water" is the creek-bank tile closest to friend3.
    """
    W, H, mpt = dims
    rnd = random.Random(seed)
    fixed, at_house = fixed or {}, at_house or {}
    home = next((h for h in houses if h["home"]), None)
    if home:
        door = home["door"]
    else:  # no home found: the walkable tile nearest the middle
        door = min(((x, y) for y in range(H) for x in range(W) if walkable(ground, solid, x, y)),
                   key=lambda c: abs(c[0] - W // 2) + abs(c[1] - H // 2))
    ground[door[1]][door[0]] = "porch"
    dist = bfs(ground, solid, door, W, H)
    far = max(dist.values())
    scale = min(1.0, far / 90)

    def snap(pt):
        tx, ty = int(pt.x / mpt), int(pt.y / mpt)
        return min(dist, key=lambda c: (c[0] - tx) ** 2 + (c[1] - ty) ** 2)

    def house_door(pt):
        h = min((h for h in houses if not h["home"]), key=lambda h: h["geom"].distance(pt))
        if h["door"] in dist:
            return h["door"]
        edge = [c for c in dist if any((c[0] + dx, c[1] + dy) in h["cells"] for dx, dy in ((0, 1), (0, -1), (1, 0), (-1, 0)))]
        return min(edge, key=lambda c: dist[c]) if edge else snap(pt)

    preset = {k: snap(v) for k, v in fixed.items()}
    preset.update({k: house_door(v) for k, v in at_house.items()})
    chosen = [door, *preset.values()]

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
        return any(0 <= x + dx < W and 0 <= y + dy < H and (solid[y + dy][x + dx] or "").split("_")[0] in HOUSE_STYLES
                   for dx, dy in ((0, 1), (0, -1), (1, 0), (-1, 0)))

    def on_grass(c):
        return ground[c[1]][c[0]] in ("grass", "grass_flowers", "park", "field")

    spawn = (door[0], door[1])
    parent = next(((door[0] + dx, door[1] + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
                   if (door[0] + dx, door[1] + dy) in dist), door)
    chosen.append(parent)
    get = lambda name, target, ok=lambda c: True: preset.get(name) or pick(target, ok)
    tag = get("clue_tag", 10, on_grass)
    n1 = get("friend1", 25, near_other_house)
    prints = get("clue_prints", 42, on_grass)
    if ground[prints[1]][prints[0]] in ("grass", "grass_flowers", "park", "field", "trail"):
        ground[prints[1]][prints[0]] = "mud"
    n2 = get("friend2", 58, near_other_house)
    ball = get("clue_ball", 70, on_grass)
    n3 = get("friend3", 78, near_other_house)
    if "lilly_spot" in preset:
        lilly = preset["lilly_spot"]
    else:
        banks = [c for c in dist if ground[c[1]][c[0]] == "creek_bank" and abs(c[0] - n3[0]) + abs(c[1] - n3[1]) > 12]
        hint = lilly_hint or n3
        lilly = min(banks, key=lambda c: abs(c[0] - hint[0]) + abs(c[1] - hint[1])) if banks else pick(90, on_grass)
    chosen.append(lilly)
    stormy = preset.get("stormy") or min((c for c in dist if 2 <= abs(c[0] - lilly[0]) + abs(c[1] - lilly[1]) <= 4 and c not in chosen),
                                         key=lambda c: dist[c], default=ball)
    # Lilly hides behind a bush clump: bushes on the far side, the near side left open
    for dx, dy in ((0, -1), (1, -1), (-1, -1)):
        x, y = lilly[0] + dx, lilly[1] + dy
        if 0 <= x < W and 0 <= y < H and walkable(ground, solid, x, y) and (x, y) not in chosen and ground[y][x] != "trail":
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
    T = 64  # tile size in pixels (the game draws 64-px tiles)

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
            "imagewidth": 8 * T, "imageheight": T * ((len(TILE_NAMES) + 7) // 8), "tilewidth": T, "tileheight": T,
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
    ap.add_argument("--extras", help="private extras.json: hand-drawn fences, court, trail, field, story spots")
    ap.add_argument("--seed", type=int, default=1)
    a = ap.parse_args(argv)
    if a.placeholder:
        feats, dims, hint = make_placeholder()
    else:
        if not (a.area and a.raw):
            ap.error("--area and --raw are required unless --placeholder")
        feats, dims, hint = load_real(a.area, a.raw, a.extras)
    ground, solid, above, houses, tdims = rasterize(feats, dims, hint, a.seed)
    ex = feats.get("extras") or {}
    markers = place_markers(ground, solid, above, houses, tdims, a.seed, ex.get("markers"), ex.get("house_markers"),
                            ex.get("lilly_hint"))
    write_tmj(a.out, ground, solid, above, markers, tdims)


if __name__ == "__main__":
    main()
