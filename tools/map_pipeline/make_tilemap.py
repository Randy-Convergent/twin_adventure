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
           clue_ball, friend3, stormy, cubby, lilly_spot, home_door
"""
from __future__ import annotations

import argparse
import json
import math
import os
import random
import sys
from collections import deque

from shapely.affinity import scale, translate
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.ops import transform, unary_union  # noqa: F401  (transform kept for shapely<2.1)
from shapely.prepared import prep

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "art"))
from paint_ground import paint, property_value, smooth_creek, smooth_line, write_chunks  # noqa: E402
from tile_names import (FENCE_JOINTS, CAR_COLORS, COLS, COURT_H, COURT_W, HOME, HOME_H, HOME_W, HOUSE_PICS, HOUSE_STYLES, PROP_TOP,  # noqa: E402
                        PROPS, SOLID, TILE_NAMES, TREE_TOPS, WALKABLE, pic_layout)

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
     "house_markers": {"friend1": [x, y]}, "trail_to_water": [x, y], "woods": [[[x, y], ...], ...],
     "pasture": [[x, y], ...], "pasture_gate": [x, y], "animals": {"goat": 3, "horse": 2},
     "wire_fences": [[[x, y], ...]], "props": {"barricade": [x, y], ...}, "house_designs": {"ellie": [x, y]},
     "hydrants": [[x, y]], "street_signs": [[x, y]], "fire_lanes": [[[x, y], ...]],
     "playground": {"lot": [[x, y], ...], "bark": [[x, y], ...], "path": [[x, y], ...],
                    "fence": [[[x, y], ...]], "trees": [[x, y]]}}
    markers put a story spot at that point; house_markers put it at the door of the house nearest
    that point (for friends who live on the street).
    streets are drawn as residential roads (for streets the map data calls "service" roads);
    cul_de_sacs are [x, y, radius] turning circles; roundabouts are [x, y, radius, island_radius]:
    a ring of road around a curbed island with bark and trees (the street's end through it is cut). paths are paved (sidewalk tiles), trails are dirt. A fence gap is a gate.
    trail_to_water extends a trail from that point to the nearest water (the creek).
    pasture is a field fenced with wire (animals graze inside), wire_fences turn yard fences they cross
    into wire, props put a picture (tile_names.PROPS) with its top-left tile at that point (a building
    under the barn is left out), house_designs give the house nearest the point that picture.
    church {"lots": [[[x, y], ...]], "lawns": [...]}: the church's parking lots (asphalt with white
    stall lines) and its lawn (no wild trees). The church and rectory are props; their walkway is a path.
    electric_fences are new wire fences across open ground (the pasture's electric fence running out
    to the tree line); house_faces {"left": [[x, y], ...]} turn the house nearest each point to face
    that way (its door and driveway on that side), where the nearest street guesses wrong.
    playground is a small park on the street: its lawn (cleared of trees), bark chips under the
    playset, a curving asphalt path from the sidewalk, tall wood fences and young trees. Its playset
    and picnic table are ordinary props.
    touch_ups are small changes made after the map was settled: {"paths": [...] (used instead of the
    paths above), "wire_fences" and "electric_fences" (the same), "house_shifts": [[x, y, right, down], ...] (the house nearest the point, moved that
    many tiles on the screen)}. The wild trees, bushes and flowers and the parked cars stay where
    they were without them, so moving one house doesn't reshuffle the whole neighborhood (see rasterize).
    """
    raw = json.load(open(os.path.expanduser(path)))
    pts = lambda seq: [turn(x, y) for x, y in seq]
    out = {k: [LineString(pts(line)) for line in raw.get(k, [])] for k in ("fences", "paths", "trails", "streets", "gravel")}
    out["circles"] = [Point(turn(x, y)).buffer(r) for x, y, r in raw.get("cul_de_sacs", [])]
    out["roundabouts"] = [(Point(turn(x, y)), r, ri) for x, y, r, ri in raw.get("roundabouts", [])]
    out["court"] = None
    if raw.get("court"):  # courts are drawn square to the screen: the turned outline's box, shrunk to keep its area
        turned = Polygon(pts(raw["court"]))
        box_ = turned.envelope
        k = math.sqrt(turned.area / box_.area)
        out["court"] = scale(box_, k, k, origin=turned.centroid)
    out["field"] = Polygon(pts(raw["field"])) if raw.get("field") else None
    out["woods"] = [Polygon(pts(w)) for w in raw.get("woods", [])]
    out["hoops"] = [Point(turn(x, y)) for x, y in raw.get("hoops", [])]
    out["markers"] = {k: Point(turn(*v)) for k, v in raw.get("markers", {}).items()}
    out["house_markers"] = {k: Point(turn(*v)) for k, v in raw.get("house_markers", {}).items()}
    if raw.get("trail_to_water"):
        out["trail_to_water"] = Point(turn(*raw["trail_to_water"]))
    out["pasture"] = Polygon(pts(raw["pasture"])) if raw.get("pasture") else None
    out["pasture_gate"] = Point(turn(*raw["pasture_gate"])) if raw.get("pasture_gate") else None
    out["animals"] = raw.get("animals", {"goat": 3, "horse": 2})
    out["wire_fences"] = [LineString(pts(line)) for line in raw.get("wire_fences", [])]
    out["electric_fences"] = [LineString(pts(line)) for line in raw.get("electric_fences", [])]
    out["house_faces"] = [(face, Point(turn(*p))) for face, ps in raw.get("house_faces", {}).items() for p in ps]
    out["fire_lanes"] = [LineString(pts(line)) for line in raw.get("fire_lanes", [])]
    out["props"] = {k: Point(turn(*v)) for k, v in raw.get("props", {}).items()}
    ch = raw.get("church")
    out["church"] = None if not ch else {
        "lots": [Polygon(pts(p)) for p in ch.get("lots", [])], "lawns": [Polygon(pts(p)) for p in ch.get("lawns", [])]}
    pg = raw.get("playground")
    out["playground"] = None if not pg else {
        "lot": Polygon(pts(pg["lot"])), "bark": Polygon(pts(pg["bark"])), "path": LineString(pts(pg["path"])),
        "fence": [LineString(pts(line)) for line in pg.get("fence", [])],
        "trees": [Point(turn(x, y)) for x, y in pg.get("trees", [])]}
    out["house_designs"] = {k: Point(turn(*v)) for k, v in raw.get("house_designs", {}).items()}
    out["hydrants"] = [Point(turn(*v)) for v in raw.get("hydrants", [])]
    out["street_signs"] = [Point(turn(*v)) for v in raw.get("street_signs", [])]
    if raw.get("touch_ups"):
        t = raw["touch_ups"]
        out["touch_ups"] = {"house_shifts": [(Point(turn(x, y)), right, down) for x, y, right, down in t.get("house_shifts", [])]}
        for key in ("paths", "wire_fences", "electric_fences"):
            if key in t:
                out["touch_ups"][key] = [LineString(pts(line)) for line in t[key]]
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
def rasterize(feats, dims, home_hint, seed=1, record=None, settled=None):
    """The tile grids. Trees, bushes, flowers and parked cars are drawn at random. record: an empty
    {"plants": {}, "cars": []} to fill with where they went. settled: such a record to follow instead
    of drawing (each keeps its spot only while that spot is still open)."""
    touch_ups = (feats.get("extras") or {}).get("touch_ups")
    if touch_ups:
        # Lay the map out without the touch-ups first, only to see where the plants and cars go: the
        # random draws depend on how much open grass there is, so one moved fence would move every tree.
        before = {k: v for k, v in feats["extras"].items() if k != "touch_ups"}
        settled = {"plants": {}, "cars": []}
        rasterize({**feats, "extras": before}, dims, home_hint, seed, record=settled)
        feats["extras"].update(touch_ups)
        del feats["extras"]["touch_ups"]
        return rasterize(feats, dims, home_hint, seed, settled=settled)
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
    paint = {"water": [], "trails": [], "paths": [], "gravel": [], "centerlines": []}  # smooth shapes for paint_ground
    waters = [g if g.geom_type in ("Polygon", "MultiPolygon") else g.buffer(2) for g, _ in feats["water"]]
    if waters:  # rounded creek: the same smooth shape is painted and used for walking
        frame = box(-20, -20, Wm + 20, Hm + 20)
        creek = smooth_creek(unary_union(waters).intersection(frame))
        paint["water"].append(creek)
        for tx, ty in cells(creek):
            ground[ty][tx] = "water"

    # roads: sidewalks first (wider buffer), then the carriageway on top
    road_geoms, side_geoms, path_geoms = [], [], []
    ex0 = feats.get("extras") or {}
    street_lines = ex0.get("streets", [])
    for c in ex0.get("circles", []):
        road_geoms.append(c)
        side_geoms.append(c.buffer(2.2))
    rings = ex0.get("roundabouts", [])
    for c, r, ri in rings:  # the ring road; its island is cut out below
        road_geoms.append(c.buffer(r))
        side_geoms.append(c.buffer(r + 2.2))
    for line in street_lines:
        road_geoms.append(line.buffer(ROAD_WIDTH_M["residential"] / 2, cap_style="round"))
        paint["centerlines"].append(line)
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
            paint["centerlines"].append(g)
            if cls not in NO_SIDEWALK:
                side_geoms.append(g.buffer(w / 2 + 2.2, cap_style="flat"))
    islands = unary_union([c.buffer(ri) for c, r, ri in rings]) if rings else Polygon()
    cores = unary_union([c.buffer(ri - 1.0) for c, r, ri in rings]) if rings else Polygon()  # inside the curb
    if rings:  # no centre line painted across a roundabout
        hubs = unary_union([c.buffer(r) for c, r, ri in rings])
        paint["centerlines"] = [g.difference(hubs) for g in paint["centerlines"]]
    side_union = (unary_union(side_geoms) if side_geoms else Polygon()).difference(cores)
    for tx, ty in cells(side_union):
        ground[ty][tx] = "sidewalk"
    for tx, ty in cells(unary_union(path_geoms) if path_geoms else Polygon()):
        if ground[ty][tx] != "sidewalk":
            ground[ty][tx] = "driveway"
    roads_union = (unary_union(road_geoms) if road_geoms else Polygon()).difference(islands)
    paint["road"] = roads_union
    paint["side"] = side_union
    paint["service"] = (unary_union(path_geoms) if path_geoms else Polygon()).difference(islands)
    for tx, ty in cells(roads_union):
        ground[ty][tx] = "road"
    paint["bark"] = []
    for c, r, ri in rings:  # the island: bark mulch inside a curb, with a few trees
        mulch = c.buffer(ri - 1.0)
        paint["bark"].append(mulch)
        for tx, ty in cells(mulch):
            ground[ty][tx] = "bark"
            solid[ty][tx] = None
        k = max(1.0, ri * 0.45)
        for dx, dy in ((0, 0), (-k, k * 0.6), (k, k * 0.6), (0, -k)):
            tx, ty = int((c.x + dx) / mpt), int((c.y + dy) / mpt)
            if 0 < ty < H and 0 <= tx < W:
                solid[ty][tx] = "tree_trunk"
                above[ty - 1][tx] = "tree_top"

    ex = feats.get("extras") or {}
    # hand-drawn places behind the house: field, paved paths, the court, dirt trails, fences
    if ex.get("field") is not None:
        ex["field"] = _round(ex["field"])
        paint["field"] = ex["field"]
        for tx, ty in cells(ex["field"]):
            if ground[ty][tx] in ("grass", "park"):
                ground[ty][tx] = "field"
    for line in ex.get("paths", []):
        paint["paths"].append(line.buffer(1.4))
        for tx, ty in cells(line.buffer(1.4)):
            if ground[ty][tx] not in ("road", "road_line", "sidewalk") and not ground[ty][tx].startswith("court_"):
                ground[ty][tx] = "path_slope"  # the paved path runs downhill to the street
    for line in ex.get("gravel", []):  # gravel spurs
        paint["gravel"].append(line.buffer(1.4))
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
    trails = [smooth_line(t) for t in ex.get("trails", [])]
    if ex.get("trail_to_water") is not None:
        waters = [(tx, ty) for ty in range(H) for tx in range(W) if ground[ty][tx] == "water"]
        if waters:
            p0 = ex["trail_to_water"]
            wx, wy = min(waters, key=lambda c: (c[0] * mpt - p0.x) ** 2 + (c[1] * mpt - p0.y) ** 2)
            trails.append(LineString([(p0.x, p0.y), ((wx + 0.5) * mpt, (wy + 0.5) * mpt)]))
            ex["lilly_hint"] = (wx, wy)  # Lilly waits where the trail meets the creek
    for line in trails:
        paint["trails"].append(line.buffer(1.3))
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
    for key, b in (ex.get("props") or {}).items():  # a building picture (barn, church) stands in for its footprints
        if key == "barn" or PROPS[key].get("building"):
            bw, bh = PROPS[key]["w"] * mpt, PROPS[key]["h"] * mpt
            pic_box = box(b.x, b.y, b.x + bw, b.y + bh).buffer(2)
            blds = [g for g in blds if not g.intersects(pic_box)]
    shifted = {}  # id(building): tiles moved to the right by a touch-up
    for pt, right, down in ex.get("house_shifts", []):
        if blds:
            k = min(range(len(blds)), key=lambda i: blds[i].distance(pt))
            blds[k] = translate(blds[k], right * mpt, down * mpt)
            shifted[id(blds[k])] = right
    home = min(blds, key=lambda b: b.distance(home_hint)) if blds else None
    designs = {}
    for key, pt in (ex.get("house_designs") or {}).items():
        if blds:
            designs[id(min(blds, key=lambda b: b.distance(pt)))] = key
    faces = {}
    for face, pt in ex.get("house_faces") or []:
        if blds:
            faces[id(min(blds, key=lambda b: b.distance(pt)))] = face
    houses = draw_houses(ground, solid, blds, home, rnd, cells, W, H, designs, faces)
    for h in houses:
        h["shifted"] = shifted.get(id(h["geom"]), 0) if h["face"] in ("down", "up") else 0
    # the dead end's wire fence runs along one side of the home: the home's own wooden fence hugs the house there
    wire = ex.get("wire_fences") or ex.get("electric_fences")
    home_along = (0 if not wire or home is None else
                  -1 if unary_union(wire).centroid.x < home.centroid.x else 1)
    fence_backyards(ground, solid, houses, W, H, home_along=home_along, wire_side=bool(ex.get("wire_fences")))

    # trees: forests/shrub land cover get dense trees; elsewhere a light scatter on grass
    tree_zone = unary_union([g for g, p in feats["land_cover"] if (p.get("subtype") or "") in ("forest", "shrub", "wetland")] or [Polygon()])
    tz = prep(tree_zone)
    woods = unary_union([_ragged(w, rnd) for w in ex.get("woods") or []] or [Polygon()])  # dense woods (satellite view)
    wz = prep(woods)
    paint["woods"] = woods
    water_cells = [Point((x + 0.5) * mpt, (y + 0.5) * mpt) for y in range(H) for x in range(W) if ground[y][x] == "water"]
    near_water = prep(unary_union([p.buffer(16) for p in water_cells]) if water_cells else Polygon())
    for ty in range(1, H - 1):
        for tx in range(W):
            if ground[ty][tx] not in ("grass", "park") or solid[ty][tx]:
                continue
            if settled:
                plant = settled["plants"].get((tx, ty))
                if plant == "grass_flowers":
                    ground[ty][tx] = plant
                elif plant and _clear(ground, solid, tx, ty, W, H) and _clear(ground, solid, tx, ty - 1, W, H):
                    solid[ty][tx] = plant
                    if plant in TREE_TOPS:
                        above[ty - 1][tx] = TREE_TOPS[plant]
                continue
            c = Point((tx + 0.5) * mpt, (ty + 0.5) * mpt)
            chance = 0.45 if wz.contains(c) else 0.07 if tz.contains(c) else 0.01
            if near_water.contains(c):
                chance = 0.22  # woods along the creek
            if rnd.random() < chance and _clear(ground, solid, tx, ty, W, H) and _clear(ground, solid, tx, ty - 1, W, H):
                if rnd.random() < 0.25:
                    solid[ty][tx] = "bush"
                else:  # tall dark firs crowd the creek and the woods, round leafy trees elsewhere
                    fir = rnd.random() < (0.7 if (wz.contains(c) or near_water.contains(c)) else 0.2)
                    solid[ty][tx] = "fir_trunk" if fir else "tree_trunk"
                    above[ty - 1][tx] = TREE_TOPS[solid[ty][tx]]
            elif ground[ty][tx] == "grass" and rnd.random() < 0.03:
                ground[ty][tx] = "grass_flowers"
            if record and (solid[ty][tx] or ground[ty][tx] == "grass_flowers"):
                record["plants"][(tx, ty)] = solid[ty][tx] or ground[ty][tx]

    # dashed center line on straight horizontal/vertical road runs
    for ty in range(H):
        for tx in range(W):
            if ground[ty][tx] == "road" and (tx + ty) % 3 == 0:
                n = sum(1 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)) if 0 <= tx + dx < W and 0 <= ty + dy < H and ground[ty + dy][tx + dx] == "road")
                if n == 4 and _is_center(ground, tx, ty, W, H):
                    ground[ty][tx] = "road_line"

    home_h = next((h for h in houses if h["home"]), None)
    if home_h:
        open_paths(ground, solid, above, home_h["door"], W, H)
    play_area = playground(ground, solid, above, ex.get("playground"), paint, W, H, mpt)
    church_grounds(ground, solid, above, ex.get("church"), paint, W, H, mpt)
    graves = [g for g, p in feats["land_use"] if g.geom_type in ("Polygon", "MultiPolygon")
              and any(k in (p.get("subtype") or "") + " " + (p.get("class") or "") for k in ("cemetery", "grave"))]
    cemetery(ground, solid, above, graves, W, H, mpt, seed)
    ex["areas"] = farm_and_props(ground, solid, above, ex, W, H, mpt)
    parked_cars(ground, solid, above, houses, W, H, seed, paint.get("road"), mpt,
                record and record["cars"], settled and settled["cars"])
    if play_area:
        ex["areas"]["playground"] = play_area
    paint["fire_lanes"] = [line.buffer(2 * mpt) for line in ex.get("fire_lanes", [])]  # red curb near these
    return ground, solid, above, houses, (W, H, mpt), paint


def farm_and_props(ground, solid, above, ex, W, H, mpt):
    """The dead end by the home: the wire-fenced pasture, yard fences turned to wire, the props
    (barricade, library box, barn, the family cars), hydrants and street signs. (Red fire-lane curbs
    are painted with the ground: see paint_ground.)

    Returns {"pasture": (x0, y0, x1, y1)}: the pasture's inside, in tiles, where the animals graze.
    """
    def tile(p):
        return int(p.x // mpt), int(p.y // mpt)

    def inside(x, y):
        return 0 <= x < W and 0 <= y < H

    def clear(x, y):  # take away a tree or bush (and its top)
        if solid[y][x] in TREE_TOPS and y > 0 and above[y - 1][x] == TREE_TOPS[solid[y][x]]:
            above[y - 1][x] = None
        if solid[y][x] in (*TREE_TOPS, "bush"):
            solid[y][x] = None

    areas = {}
    pasture = ex.get("pasture")
    if pasture is not None:
        x0, y0, x1, y1 = (int(v // mpt) for v in pasture.bounds)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, W - 1), min(y1, H - 1)
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                if ground[y][x] in ROADS + ("sidewalk", "water"):
                    continue
                clear(x, y)
                if ground[y][x] == "driveway" and not solid[y][x]:
                    ground[y][x] = "field"
                if x in (x0, x1) or y in (y0, y1):
                    if not solid[y][x]:
                        solid[y][x] = "wire_fence"
        if ex.get("pasture_gate") is not None:
            gx, gy = tile(ex["pasture_gate"])
            gx, gy = min(max(gx, x0), x1), min(max(gy, y0), y1)
            # hang it right beside the corner post when it is near one, not a tile or two along
            if gx in (x0, x1):
                gy = y0 + 1 if gy - y0 <= 3 else y1 - 1 if y1 - gy <= 3 else gy
            else:
                gx = x0 + 1 if gx - x0 <= 3 else x1 - 1 if x1 - gx <= 3 else gx
            if solid[gy][gx] == "wire_fence":
                solid[gy][gx] = "farm_gate"  # see-through and walkable: drawn over the ground
        areas["pasture"] = (x0 + 1, y0 + 1, x1 - 1, y1 - 1)
    for line in ex.get("wire_fences", []):
        for x, y in _line_cells(line, mpt, W, H):
            if solid[y][x] == "fence":
                solid[y][x] = "wire_fence"
            elif ground[y][x] == "gate":
                ground[y][x] = "grass"
                solid[y][x] = "farm_gate"
    for line in ex.get("electric_fences", []):  # new wire fence across open ground, trees cleared
        for x, y in _line_cells(line, mpt, W, H):
            g = ground[y][x] or ""
            if g in ROADS + ("sidewalk", "driveway", "trail", "water", "creek_bank") or g.startswith("court"):
                continue  # court tiles are court, court_line and court_<row>_<col>
            if solid[y][x] in (None, "fence", "bush", *TREE_TOPS):
                clear(x, y)
                solid[y][x] = "wire_fence"
    for name, pts_ in (("hydrant", ex.get("hydrants", [])), ("street_sign", ex.get("street_signs", []))):
        for p in pts_:
            x, y = tile(p)
            if inside(x, y):
                clear(x, y)
                solid[y][x] = name
    for key, p in (ex.get("props") or {}).items():
        v = PROPS[key]
        bx, by = tile(p)
        for r in range(v["h"]):
            for c in range(v["w"]):
                x, y = bx + c, by + r
                if not inside(x, y):
                    continue
                clear(x, y)
                name = f"{key}_{r}_{c}"
                if name in PROP_TOP:
                    above[y][x] = name
                else:
                    solid[y][x] = name
                    if above[y][x] in TREE_TOPS.values():
                        above[y][x] = None
    return areas


# inside a car picture (pixels): the side-on car's wheels touch the ground at this row, and the
# front-on car's body starts at this column. A real car is about 1.8 m wide.
CAR_SIDE_WHEELS, CAR_FRONT_SIDE, CAR_WIDTH_M = 123, 6, 1.8
TILE_PX = 64  # a tile in the game, in pixels
CURB_GAP = 4  # pixels between the painted curb and the car


def parked_cars(ground, solid, above, houses, W, H, seed=1, road=None, mpt=1.0, record=None, settled=None):
    """Generic parked cars (tile_names.CAR_PROPS): nose-out in most driveways, side-on along
    some curbs, and a few in the church lot. Its own random stream, so the rest of the map doesn't
    change when this does. A car never covers a door step, a gate, a sidewalk or a road's center line,
    and a street keeps at least two open lanes beside a curb car. record (a list) collects each car as
    (key, x, y); settled (such a list) parks those cars again instead of drawing new ones."""
    rnd = random.Random(seed * 1009 + 77)
    colors = list(CAR_COLORS)

    def free(cells, grounds):
        return all(0 <= x < W and 0 <= y < H and ground[y][x] in grounds and not solid[y][x] and not above[y][x]
                   for x, y in cells)

    def put(key, bx, by):
        if record is not None:
            record.append((key, bx, by))
        v = PROPS[key]
        for r in range(v["h"]):
            for c in range(v["w"]):
                name = f"{key}_{r}_{c}"
                if name in PROP_TOP:
                    above[by + r][bx + c] = name
                else:
                    solid[by + r][bx + c] = name

    if settled is not None:
        for key, bx, by in settled:
            if free([(bx + c, by + r) for r in range(PROPS[key]["h"]) for c in range(PROPS[key]["w"])],
                    ("driveway", "parking", "parking_stripe", "sidewalk", *ROADS)):
                put(key, bx, by)
        return

    def front(bx, by, grounds):
        cells = [(bx + c, by + r) for r in range(2) for c in range(2)]
        if free(cells, grounds):
            put(f"carf_{rnd.choice(colors)}", bx, by)
            return True
        return False

    def side(bx, by, grounds):
        cells = [(bx + c, by + r) for r in range(2) for c in range(3)]
        if free(cells, grounds):
            put(f"cars_{rnd.choice(colors)}", bx, by)
            return True
        return False

    # driveways
    for h in houses:
        if h["home"] or rnd.random() > 0.75:
            continue
        bx0, bx1, by0, by1 = h["box"]
        drive = [(x, y) for y in range(max(0, by0 - 4), min(H, by1 + 5)) for x in range(max(0, bx0 - 5), min(W, bx1 + 6))
                 if ground[y][x] == "driveway" and (x, y) not in h["cells"]]
        if not drive:
            continue
        if h["face"] == "down":
            xs = sorted({x for x, y in drive if y == by1 + 1})
            if len(xs) >= 2:
                front(xs[0], by1 + 1, ("driveway",)) or front(xs[0], by1 + 2, ("driveway",))
        elif h["face"] == "up":
            xs = sorted({x for x, y in drive if y == by0 - 1})
            if len(xs) >= 2:
                front(xs[0], by0 - 2, ("driveway",)) or front(xs[0], by0 - 3, ("driveway",))
        else:
            ys = sorted({y for x, y in drive if x in (bx0 - 1, bx1 + 1)})
            if len(ys) >= 2:
                side(bx1 + 1 if h["face"] == "right" else bx0 - 3, ys[0], ("driveway",))

    # curbs: side-on along streets that run across the screen, nose-out along those that run up and
    # down. The painted curb (the edge of the smooth road picture) doesn't sit on a tile edge, so each
    # car's row (or column) is picked from where the curb really is, so the car parks snug against
    # the curb rather than out in the lane.
    def curb(x0, y0, x1, y1):
        """Where the painted road starts along a line across the curb (meters): its first point."""
        if road is None:
            return None
        hit = LineString([(x0, y0), (x1, y1)]).intersection(road)
        if hit.is_empty:
            return None
        bx0, by0, _, _ = hit.bounds
        return by0 if x0 == x1 else bx0

    def lane_ok(cells):
        return all(0 <= x < W and 0 <= y < H and ground[y][x] == "road" for x, y in cells)

    last = {}
    for y in range(1, H - 4):
        for x in range(1, W - 4):
            if rnd.random() > 0.15:
                continue
            if all(ground[y - 1][x + c] == "sidewalk" for c in range(3)) and all(
                    ground[y + r][x + c] == "road" for r in range(4) for c in range(3)):
                if abs(x - last.get(("h", y), -99)) < 7:
                    continue
                c_m = curb((x + 1.5) * mpt, (y - 2) * mpt, (x + 1.5) * mpt, (y + 2) * mpt)
                # seen from above at an angle, the car's far side is on the curb and its wheels are one car
                # width out into the street, so the roof hangs over the sidewalk like a real parked car's
                ty = y if c_m is None else round(
                    (c_m / mpt * TILE_PX + CURB_GAP + CAR_WIDTH_M / mpt * TILE_PX - CAR_SIDE_WHEELS) / TILE_PX)
                # the roof row may hang over the sidewalk; the body row and two lanes below are road
                if ty in (y - 1, y) and free([(x + c, ty) for c in range(3)], ("road", "sidewalk")) \
                        and lane_ok([(x + c, ty + r) for r in range(1, 4) for c in range(3)]) \
                        and side(x, ty, ("road", "sidewalk")):
                    last[("h", y)] = x
            elif all(ground[y + r][x - 1] == "sidewalk" for r in range(2)) and all(
                    ground[y + r][x + c] == "road" for r in range(2) for c in range(4)):
                if abs(y - last.get(("v", x), -99)) < 6:
                    continue
                c_m = curb((x - 2) * mpt, (y + 1) * mpt, (x + 2) * mpt, (y + 1) * mpt)
                tx = x if c_m is None else round((c_m / mpt * TILE_PX - CAR_FRONT_SIDE + CURB_GAP) / TILE_PX)
                if tx in (x - 1, x) and lane_ok([(tx + c, y + 1) for c in range(2)]) \
                        and lane_ok([(tx + c, y + r) for r in range(2) for c in range(2, 4)]) \
                        and front(tx, y, ("road", "sidewalk")):
                    last[("v", x)] = y

    # a few in the church lot
    lot = [(x, y) for y in range(H - 1) for x in range(W - 1) if ground[y][x] in ("parking", "parking_stripe")]
    rnd.shuffle(lot)
    placed = 0
    for x, y in lot:
        if placed >= 8:
            break
        placed += front(x, y, ("parking", "parking_stripe"))


def church_grounds(ground, solid, above, ch, paint, W, H, mpt):
    """The church's lawn (cleared of wild trees) and its parking lots (see load_extras). The church
    and rectory pictures are ordinary props. Lots are asphalt with rows of white stall lines."""
    if not ch:
        return

    def clear(x, y):
        if solid[y][x] in TREE_TOPS or solid[y][x] == "bush":
            if y > 0 and above[y - 1][x] in TREE_TOPS.values():
                above[y - 1][x] = None
            solid[y][x] = None

    for lawn in ch["lawns"]:
        for x, y in _line_cells(lawn, mpt, W, H):
            if ground[y][x] not in ROADS + ("sidewalk",):
                clear(x, y)
                if ground[y][x] == "grass_flowers":
                    ground[y][x] = "grass"
    stalls = []
    for lot in ch["lots"]:
        for x, y in _line_cells(lot, mpt, W, H):
            if ground[y][x] in ROADS + ("sidewalk",) or (solid[y][x] and solid[y][x] not in (*TREE_TOPS, "bush", "fence")):
                continue
            clear(x, y)
            if solid[y][x] == "fence":
                solid[y][x] = None
            ground[y][x] = "parking"
        stalls.append(parking_stalls(lot, mpt))
        for line in stalls[-1]:
            for x, y in _line_cells(line, mpt, W, H):
                if ground[y][x] == "parking":
                    ground[y][x] = "parking_stripe"
    paint["parking"] = list(ch["lots"])
    paint["stalls"] = [line for group in stalls for line in group]


def cemetery(ground, solid, above, polys, W, H, mpt, seed=1):
    """Cemeteries from the map data: a mown lawn inside a low hedge, rows of small headstones
    (some with flowers), and a few shade trees. The paths through it stay open, and they are the
    ways in through the hedge. Gentle and quiet: nothing more."""
    rnd = random.Random(seed * 31 + 5)
    open_ground = ("grass", "grass_flowers", "park", "field")
    for poly in polys:
        inside = set(_line_cells(poly, mpt, W, H))
        # where the map data's outline runs into house lots, leave the yards (and a little room in
        # front of them) out, so the hedge never shuts a door step or gate in
        built = {(x, y) for x, y in inside for dx in range(-3, 4) for dy in range(-3, 4)
                 if 0 <= x + dx < W and 0 <= y + dy < H and (
                     ground[y + dy][x + dx] in ("porch", "gate")
                     or solid[y + dy][x + dx] not in (None, *TREE_TOPS, "bush"))}
        inside -= built
        if not inside:
            continue

        def clear(x, y):
            if solid[y][x] in TREE_TOPS and y > 0 and above[y - 1][x] == TREE_TOPS[solid[y][x]]:
                above[y - 1][x] = None
            if solid[y][x] in (*TREE_TOPS, "bush"):
                solid[y][x] = None

        for x, y in inside:
            if ground[y][x] in open_ground:
                clear(x, y)
                ground[y][x] = "grass"
        edge = {(x, y) for x, y in inside
                if any((x + dx, y + dy) not in inside for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))}
        for x, y in edge:  # the hedge; a path through it is a way in
            if ground[y][x] == "grass" and not solid[y][x]:
                solid[y][x] = "hedge"
        near_edge = {(x + dx, y + dy) for x, y in edge for dx in (-1, 0, 1) for dy in (-1, 0, 1)}

        def roomy(x, y):  # open lawn all around, so the stones never block a path
            return all(0 <= x + dx < W and 0 <= y + dy < H and ground[y + dy][x + dx] == "grass"
                       and solid[y + dy][x + dx] in (None, "headstone", "headstone_flowers")
                       for dx in (-1, 0, 1) for dy in (-1, 0, 1))

        for x, y in sorted(inside):  # rows of stones: every other tile, every third row
            if (x, y) in near_edge or y % 3 or x % 2 or not roomy(x, y) or rnd.random() < 0.2:
                continue
            solid[y][x] = "headstone_flowers" if rnd.random() < 0.3 else "headstone"
        for x, y in sorted(inside):  # a few shade trees in the gaps
            if (x, y) in near_edge or solid[y][x] or y % 3 == 0 or ground[y][x] != "grass" or rnd.random() > 0.03:
                continue
            if y > 0 and not above[y - 1][x] and _clear(ground, solid, x, y, W, H):
                solid[y][x] = "tree_trunk"
                above[y - 1][x] = "tree_top"


def parking_stalls(lot, mpt, depth=5.0, width=2.8, aisle=6.5):
    """White stall lines in a parking lot: rows of short lines `width` meters apart, `depth` long,
    pointing down the screen, with a driving aisle between each pair of rows. Kept inside the lot."""
    inner = lot.buffer(-0.8)
    if inner.is_empty:
        return []
    x0, y0, x1, y1 = inner.bounds
    lines = []
    y, rows = y0 + 0.4, 0
    while y + depth <= y1:  # rows back to back in pairs, an aisle after each pair
        x = x0 + width / 2
        while x <= x1:
            seg = LineString([(x, y), (x, y + depth)])
            if inner.contains(seg):
                lines.append(seg)
            x += width
        rows += 1
        y += depth + (aisle if rows % 2 == 0 else 0.0)
    return lines


def playground(ground, solid, above, pg, paint, W, H, mpt):
    """The little playground on the street (see load_extras). Its playset and picnic table are
    placed with the other props (farm_and_props). Returns the bark area's box in tiles."""
    if not pg:
        return None
    for x, y in _line_cells(pg["lot"], mpt, W, H):  # an open lawn: no wild trees or bushes
        if ground[y][x] in ROADS + ("sidewalk",):
            continue
        if solid[y][x] in TREE_TOPS or solid[y][x] == "bush":
            if y > 0 and above[y - 1][x] in TREE_TOPS.values():
                above[y - 1][x] = None
            solid[y][x] = None
        if ground[y][x] == "grass_flowers":
            ground[y][x] = "grass"
    bark = pg["bark"].buffer(mpt * 0.4, join_style=1).buffer(-mpt * 0.3, join_style=1)  # soft corners
    paint.setdefault("bark", []).append(bark)
    for x, y in _line_cells(pg["bark"], mpt, W, H):
        if ground[y][x] not in ROADS + ("sidewalk",) and not solid[y][x]:
            ground[y][x] = "bark"
    path = pg["path"].buffer(mpt * 0.6)
    paint["play_paths"] = [path]
    for x, y in _line_cells(pg["path"], mpt, W, H):
        if ground[y][x] not in ROADS + ("sidewalk",) and not solid[y][x]:
            ground[y][x] = "play_path"
    for line in pg["fence"]:
        for x, y in _line_cells(line, mpt, W, H):
            if ground[y][x] not in ROADS + ("sidewalk", "driveway", "play_path") and solid[y][x] in (None, "fence"):
                solid[y][x] = "tall_fence"
                if ground[y][x] == "gate":
                    ground[y][x] = "grass"
    for p in pg["trees"]:
        x, y = int(p.x // mpt), int(p.y // mpt)
        if 0 < y < H and 0 <= x < W and not solid[y][x]:
            solid[y][x] = "sapling_trunk"
            above[y - 1][x] = "sapling_top"
    x0, y0, x1, y1 = (int(v // mpt) for v in pg["bark"].bounds)
    return (x0, y0, x1, y1)


def _line_cells(geom, mpt, W, H):
    """Tiles a line (or a polygon) passes through."""
    g = geom.buffer(mpt * 0.3) if geom.geom_type == "LineString" else geom
    x0, y0, x1, y1 = (int(v // mpt) for v in g.bounds)
    return [(x, y) for y in range(max(y0, 0), min(y1, H - 1) + 1) for x in range(max(x0, 0), min(x1, W - 1) + 1)
            if g.intersects(box(x * mpt, y * mpt, (x + 1) * mpt, (y + 1) * mpt))]


ROADS = ("road", "road_line")


def street_side(ground, x0, x1, y0, y1, W, H, reach=30, blocked=frozenset()):
    """Which way the nearest street is from a house box: "down", "up", "left" or "right".

    A street seen only through another building doesn't count.
    """
    best = {}
    for face, (dx, dy) in (("down", (0, 1)), ("up", (0, -1)), ("left", (-1, 0)), ("right", (1, 0))):
        starts = ([(x, y1 + 1) for x in range(x0, x1 + 1)] if face == "down" else
                  [(x, y0 - 1) for x in range(x0, x1 + 1)] if face == "up" else
                  [(x0 - 1, y) for y in range(y0, y1 + 1)] if face == "left" else
                  [(x1 + 1, y) for y in range(y0, y1 + 1)])
        for sx, sy in starts:
            x, y = sx, sy
            for k in range(1, reach):
                if not (0 <= x < W and 0 <= y < H):
                    break
                if (x, y) in blocked:
                    break
                if ground[y][x] in ROADS:
                    best[face] = min(best.get(face, 99), k)
                    break
                x, y = x + dx, y + dy
    if not best:
        return "down"
    order = ("down", "up", "left", "right")  # ties go to the row-house directions
    return min(best, key=lambda f: (best[f], order.index(f)))


def _ragged(poly, rnd, step=5.0, amp=3.5):
    """Give a hand-drawn woods outline an uneven, natural edge."""
    ring = poly.exterior
    pts = []
    for i in range(int(ring.length / step)):
        p = ring.interpolate(i * step)
        c = poly.centroid
        dx, dy = p.x - c.x, p.y - c.y
        n = math.hypot(dx, dy) or 1
        k = rnd.uniform(-amp, amp)
        pts.append((p.x + dx / n * k, p.y + dy / n * k))
    return Polygon(pts).buffer(0) if len(pts) > 3 else poly


def _round(poly):
    """Soften a hand-drawn outline's corners."""
    return poly.buffer(4, join_style="round").buffer(-4, join_style="round")


def draw_houses(ground, solid, blds, home, rnd, cells, W, H, designs=None, faces=None):
    """Draw every building as a 3/4-view house picture near its footprint.

    Each house's front door, garage and driveway face its nearest street (as in the real
    neighborhood). Houses facing down show their front; facing up, their back (the front is on the
    far side, with the door step and driveway above); facing sideways, their long side wall.
    The family home uses the facade drawn from the street photo (HOME_W x HOME_H tiles).
    designs: {id(building): picture key} for houses drawn from their own photos (they keep the
    picture's face). faces: {id(building): face} for houses whose driveway is on another side than
    the nearest street (a corner house). Returns a list of {"cells", "door", "home", "face", "box"} for fences and markers.
    """
    designs = designs or {}
    faces = faces or {}
    houses = []
    taken = set()
    order = sorted(blds, key=lambda b: b is not home)  # home first so nothing draws over it
    pics = {f: [k for k, v in HOUSE_PICS.items() if v["face"] == f and not v.get("special")]
            for f in ("down", "up", "left", "right")}
    plan = []
    footprints = {id(b): set(cells(b)) for b in order}
    for b in order:
        cs = list(footprints[id(b)])
        if not cs:
            continue
        xs, ys = [c[0] for c in cs], [c[1] for c in cs]
        x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
        if x1 - x0 < 2 or y1 - y0 < 2:  # sheds and garages: a plain roof
            for x, y in cs:
                solid[y][x] = "roof_gray"
                ground[y][x] = "driveway"
            continue
        others = set().union(*(c for k, c in footprints.items() if k != id(b)))
        face = ("down" if b is home else HOUSE_PICS[designs[id(b)]]["face"] if id(b) in designs
                else faces[id(b)] if id(b) in faces else street_side(ground, x0, x1, y0, y1, W, H, blocked=others))
        plan.append((b, x0, x1, y0, y1, face))
    # the row along each street gets the pictures in order, left to right / top to bottom
    plan.sort(key=lambda t: (t[0] is not home, t[5], t[1] if t[5] in ("down", "up") else t[3]))
    used = {f: 0 for f in pics}
    for b, x0, x1, y0, y1, face in plan:
        if b is home:
            key, pw, ph = None, HOME_W, HOME_H
        elif id(b) in designs:
            key = designs[id(b)]
            pw, ph = HOUSE_PICS[key]["w"], HOUSE_PICS[key]["h"]
        else:
            key = pics[face][used[face] % len(pics[face])]
            used[face] += 1
            pw, ph = HOUSE_PICS[key]["w"], HOUSE_PICS[key]["h"]
        cx, cy = (x0 + x1 + 1) // 2, (y0 + y1 + 1) // 2
        # keep the front edge where the footprint's front is
        bx0 = cx - pw // 2 if face in ("down", "up") else (x0 if face == "left" else x1 - pw + 1)
        by0 = (y1 - ph + 1) if face == "down" else y0 if face == "up" else (cy - ph // 2)
        if face in ("left", "right"):
            by0 = y0
        bx1, by1 = bx0 + pw - 1, by0 + ph - 1
        box_cells = [(x, y) for y in range(by0, by1 + 1) for x in range(bx0, bx1 + 1) if 0 <= x < W and 0 <= y < H]
        if any(c in taken for c in box_cells):
            continue
        taken.update(box_cells)
        for x, y in box_cells:
            ground[y][x] = "driveway"
            solid[y][x] = f"home_{y - by0}_{x - bx0}" if key is None else f"{key}_{y - by0}_{x - bx0}"
        if key is None:
            lay = {"door": 2, "garage": [4, 5]}
        else:
            lay = pic_layout(key)
        # door step and driveway on the street side
        if face == "down":
            door = (bx0 + lay["door"], by1 + 1)
            drive = [(bx0 + g, by1 + 1, 0, 1) for g in lay["garage"]]
        elif face == "up":
            door = (bx0 + lay["door"], by0 - 1)
            drive = [(bx0 + g, by0 - 1, 0, -1) for g in lay["garage"]]
        elif face == "right":
            door = (bx1 + 1, by0 + lay["door"])
            drive = [(bx1 + 1, by0 + g, 1, 0) for g in lay["garage"]]
        else:
            door = (bx0 - 1, by0 + lay["door"])
            drive = [(bx0 - 1, by0 + g, -1, 0) for g in lay["garage"]]
        for x, y, dx, dy in drive:  # driveway from the garage to the street
            for _ in range(14):
                if not (0 <= x < W and 0 <= y < H) or ground[y][x] in ROADS + ("sidewalk",) or solid[y][x]:
                    break
                ground[y][x] = "driveway"
                x, y = x + dx, y + dy
        if 0 <= door[1] < H and 0 <= door[0] < W and not solid[door[1]][door[0]]:
            ground[door[1]][door[0]] = "porch"
        houses.append({"cells": set(box_cells), "door": door, "home": b is home, "geom": b, "face": face,
                       "box": (bx0, bx1, by0, by1)})
    return houses


def fence_backyards(ground, solid, houses, W, H, depth=5, home_along=0, wire_side=False):
    """Fenced backyards like the real street: one shared fence line between neighbors' yards.

    Each yard runs `depth` tiles back from the back of the house. Between two houses in a row the
    side fence sits once, in the gap, and comes forward to a quarter of the way back from the front
    of the house nearer the street, where a cross fence with a gate closes the gap. A house with no
    close neighbor gets its own side fence and gate; where a path runs right beside the house (as
    between the home and its neighbor) that fence stands just inside the lot, behind the house. The
    home's back fence also has a gate (to the court). Fences only go on open grass. home_along: the
    side of the home (-1 left, 1 right) whose fence runs right along the house, or 0 for neither. That
    fence turns in to the house wall with no gate, unless wire_side says it becomes the dead end's wire
    fence itself (extras wire_fences): then it ends in the field's farm gate.
    """
    open_ground = ("grass", "grass_flowers", "park", "field")

    def is_open(xy):
        x, y = xy
        return 0 <= x < W and 0 <= y < H and ground[y][x] in open_ground and not solid[y][x]

    def put(xy, tile):
        x, y = xy
        if 0 <= x < W and 0 <= y < H and ground[y][x] in open_ground and not solid[y][x]:
            if tile == "gate":
                ground[y][x] = "gate"
            else:
                solid[y][x] = "fence"

    # work in (u, d): u runs along the street, d grows away from the street (absolute, per face)
    to_xy = {"down": lambda u, d: (u, -d), "up": lambda u, d: (u, d),
             "right": lambda u, d: (-d, u), "left": lambda u, d: (d, u)}
    info = []
    for h in houses:
        bx0, bx1, by0, by1 = h["box"]
        f = h["face"]
        if f in ("down", "up"):
            u0, u1 = bx0, bx1
            front, back = (-by1, -by0) if f == "down" else (by0, by1)
        else:
            u0, u1 = by0, by1
            front, back = (-bx1, -bx0) if f == "right" else (bx0, bx1)
        hd = back - front + 1
        info.append({"h": h, "u0": u0, "u1": u1, "front": front, "back": back,
                     "fence": back + depth, "gate": front + max(1, hd // 4), "to": to_xy[f], "l0": None, "l1": None})
    # neighbors: same face, fronts within 3 tiles, side by side with a small gap. A house between them
    # counts from anywhere on the map (even another street), and where it stood before a touch-up moved
    # it, so moving a house here can't change who shares a fence far away.
    pairs = []
    for A in info:
        for B in info:
            if A is B or A["h"]["face"] != B["h"]["face"] or abs(A["front"] - B["front"]) > 3:
                continue
            if 0 < B["u0"] - A["u1"] <= 8 and not any(
                    C is not A and C is not B and C["h"]["face"] == A["h"]["face"] and A["u1"] < C["u0"] - C["h"].get("shifted", 0) < B["u0"]
                    for C in info):
                pairs.append((A, B))
    for A, B in pairs:
        mid = (A["u1"] + B["u0"]) // 2
        A["l1"] = B["l0"] = mid
    claimed = set()  # tiles of side yards already fenced by a house nearby
    keep = set()  # gates laid on purpose where the cleanup at the end would drop them
    for I in info:  # a lone side fence (no neighbor on that side): where does it stand?
        to = I["to"]
        I["sides"] = []
        for side, inner, own in ((-1, I["u0"], I["l0"] is None), (1, I["u1"], I["l1"] is None)):
            if not own:
                continue
            beside, out = inner + side, inner + 2 * side
            strip = {to(u, d) for u in (beside, out) for d in range(I["gate"], I["fence"] + 1)}
            if strip & claimed:
                # the house next door already fenced its side yard right here: share that fence,
                # filling in only what it leaves open beside this house
                I["sides"].append(("share", side, beside, None))
                if side < 0:
                    I["l0"] = beside
                else:
                    I["l1"] = beside
                continue
            if home_along == side and I["h"]["home"] and is_open(to(beside, I["back"] + 1)):
                # the home's own side fence runs right along the house, as it really does, with the
                # dead end's wire fence just outside it
                I["sides"].append(("along", side, beside, None))
                claimed |= strip
                if not wire_side:  # the back fence reaches out to meet it
                    I["l0" if side < 0 else "l1"] = beside
                continue
            if all(is_open(to(u, d)) for u in (beside, out) for d in range(I["gate"], I["fence"])):
                claimed |= strip
                # room beside the house: the side fence stands a tile out from the wall, and a short
                # cross fence from the wall to it, with a gate, closes the side yard (so the gate opens
                # into the yard, not onto the wall)
                I["sides"].append(("gap", side, beside, out))
                if side < 0:
                    I["l0"] = out
                else:
                    I["l1"] = out
            else:
                # a path (or a street) runs right beside the house, like the one between the home
                # and its neighbor: the yard's own fence stands just inside the lot, behind the house
                I["sides"].append(("inner", side, inner, None))
    for I in info:  # back fence across the lot, then the lone side fences and their gates
        to = I["to"]
        l0 = I["l0"] if I["l0"] is not None else I["u0"]
        l1 = I["l1"] if I["l1"] is not None else I["u1"]
        gates = set()
        if I["h"]["home"]:
            m = (I["u0"] + I["u1"]) // 2
            gates = {m, m + 1}
        for u in range(l0, l1 + 1):
            put(to(u, I["fence"]), "gate" if u in gates else "fence")
        for kind, side, a, b in I["sides"]:
            if kind == "inner":
                for d in range(I["back"] + 1, I["fence"]):
                    put(to(a, d), "fence")
                continue
            if kind == "along":
                for d in range(I["gate"] + 1, I["fence"]):
                    put(to(a, d), "fence")
                if wire_side:
                    put(to(a, I["gate"]), "gate")
                    keep.add(to(a, I["gate"]))
                    continue
                put(to(a, I["gate"]), "fence")
                x, y = to(a, I["gate"])
                if solid[y][x] == "fence" and I["h"]["face"] == "down":
                    # the corner post, with boards from it to the house wall
                    solid[y][x] = f"fence_j{4 | (2 if side < 0 else 1)}"
                continue
            if kind == "share":
                for d in range(I["gate"] + 1, I["fence"]):
                    put(to(a, d), "fence")
                continue
            for d in range(I["gate"], I["fence"]):
                put(to(b, d), "fence")
            put(to(a, I["gate"]), "gate")
    for A, B in pairs:  # the shared side fence and the gate across the gap
        to, mid = A["to"], A["l1"]
        cross = min(A["gate"], B["gate"])  # a quarter back from the front of the house nearer the street
        gap = list(range(A["u1"] + 1, B["u0"]))
        stop = cross if len(gap) > 1 else max(A["back"], B["back"]) + 1  # a 1-wide gap opens into the yards
        for d in range(stop, max(A["fence"], B["fence"])):
            put(to(mid, d), "fence")
        if len(gap) == 1:
            # a one-tile gap: a gate only where both houses' walls stand beside it as its posts
            u = gap[0]
            walls = [to(u + k, cross) for k in (-1, 1)]
            if all(0 <= x < W and 0 <= y < H and solid[y][x] and solid[y][x] != "fence" for x, y in walls):
                put(to(u, cross), "gate")
            continue
        for u in gap:
            put(to(u, cross), "gate" if u == (mid + 1 if mid + 1 in gap else mid) else "fence")
    # a gate must open onto open ground on both sides, between its posts; where another lot's fence
    # or a wall ended up right against it, it is just fence (the reachability pass reopens a way in)
    def post(x, y):  # a fence, a wall, or the other leaf of a double gate
        return 0 <= x < W and 0 <= y < H and (bool(solid[y][x]) or ground[y][x] == "gate")

    def free(x, y):
        return 0 <= x < W and 0 <= y < H and not solid[y][x] and ground[y][x] != "gate"
    for y in range(H):
        for x in range(W):
            if ground[y][x] == "gate" and (x, y) not in keep and not any(
                    post(x + px, y + py) and post(x - px, y - py) and free(x + py, y + px) and free(x - py, y - px)
                    for px, py in ((1, 0), (0, 1))):
                ground[y][x] = "grass"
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
def open_paths(ground, solid, above, start, W, H):
    """Make sure every door step and gate can be reached on foot from the home's door.

    Yards from different streets can box a door in. For each spot that can't be reached, find the
    way there that crosses the fewest fences, trees or bushes, and open it: fences become gates,
    trees and bushes go.
    """
    removable = ("fence", *TREE_TOPS, "bush")

    def cost(x, y):
        if ground[y][x] not in WALKABLE:
            return None
        if solid[y][x] is None:
            return 0
        return 1 if solid[y][x] in removable else None

    for _ in range(200):
        reach = bfs(ground, solid, start, W, H)
        todo = [(x, y) for y in range(H) for x in range(W) if ground[y][x] in ("porch", "gate") and (x, y) not in reach]
        if not todo:
            return
        target = todo[0]
        # 0-1 BFS: walking is free, crossing a fence/tree costs 1
        best = {start: 0}
        prev = {}
        dq = deque([start])
        while dq:
            c = dq.popleft()
            if c == target:
                break
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                n = (c[0] + dx, c[1] + dy)
                if not (0 <= n[0] < W and 0 <= n[1] < H):
                    continue
                k = cost(*n)
                if k is None:
                    continue
                nd = best[c] + k
                if nd < best.get(n, 1 << 30):
                    best[n], prev[n] = nd, c
                    (dq.appendleft if k == 0 else dq.append)(n)
        if target not in prev:
            ground[target[1]][target[0]] = "grass"  # truly unreachable: drop the step or gate
            continue
        c = target
        while c != start:
            x, y = c
            if solid[y][x] == "fence":
                solid[y][x] = None
                # a gate needs a post on each side; at the loose end of a fence, just shorten it
                def post(px, py):
                    return 0 <= px < W and 0 <= py < H and solid[py][px] is not None
                if (post(x - 1, y) and post(x + 1, y)) or (post(x, y - 1) and post(x, y + 1)):
                    ground[y][x] = "gate"
            elif solid[y][x] in (*TREE_TOPS, "bush"):
                if y > 0 and above[y - 1][x] == TREE_TOPS.get(solid[y][x]):
                    above[y - 1][x] = None
                solid[y][x] = None
            c = prev[c]


FENCE_SIDE = {"fence": "fence_v", "tall_fence": "tall_fence_v", "wire_fence": "wire_fence_v"}
FENCE_LIKE = set(FENCE_SIDE) | set(FENCE_SIDE.values()) | {"farm_gate"} | set(FENCE_JOINTS)


def orient_fences(ground, solid, W, H):
    """Fences are first laid as face-on runs. A fence tile (or gate) whose fence neighbors are only
    above or below it runs up and down the screen, so it gets the edge-on tile instead. Runs across
    the screen keep the face-on tile, and corners and T's get a joint tile (face-on boards meeting the
    edge-on run at one shared post)."""
    def fence_at(x, y):
        return 0 <= x < W and 0 <= y < H and (solid[y][x] in FENCE_LIKE or ground[y][x] in ("gate", "gate_v"))

    def wire(x, y):  # a wire fence never joins a wooden one: they only stand side by side
        return (solid[y][x] or "").startswith(("wire_fence", "farm_gate"))

    def run(x, y, dx, dy):  # fence cells in a row through (x, y) along (dx, dy)
        n = 1
        for sgn in (1, -1):
            k = 1
            while fence_at(x + sgn * k * dx, y + sgn * k * dy):
                n, k = n + 1, k + 1
        return n

    def linked(x, y, dx, dy):
        """Is (x, y) joined to its neighbor at (x+dx, y+dy) as one fence? A fence drawn two tiles
        thick makes pairs of side-by-side cells: those are two parallel runs, not a link across."""
        nx, ny = x + dx, y + dy
        if not fence_at(nx, ny) or wire(x, y) != wire(nx, ny):
            return False
        ox, oy = dy, dx  # the other direction
        return not (run(x, y, dx, dy) <= 2 and run(x, y, ox, oy) >= 3 and run(nx, ny, ox, oy) >= 3)

    # A gate's posts are at its tile's edges, so a run going up or down can't meet a gate at a corner
    # post. Where a fence drawn two tiles thick runs up or down from a gate and its neighbor, the
    # half under (or over) the gate is taken away: the other half then meets the gate's neighbor at
    # a corner post, right beside the gate.
    for y in range(H):
        for x in range(W):
            if ground[y][x] != "gate" or solid[y][x] is not None:
                continue
            for dy in (1, -1):
                for side in (1, -1):
                    if not (fence_at(x + side, y) and run(x, y + dy, 0, 1) >= 3 and run(x + side, y + dy, 0, 1) >= 3):
                        continue
                    k = 1
                    while (0 <= y + k * dy < H and solid[y + k * dy][x] in FENCE_SIDE and fence_at(x + side, y + k * dy)
                           and not fence_at(x - side, y + k * dy)):
                        solid[y + k * dy][x] = None
                        k += 1

    flips, joints = [], []
    for y in range(H):
        for x in range(W):
            if not fence_at(x, y):
                continue
            left, right, up, down = linked(x, y, -1, 0), linked(x, y, 1, 0), linked(x, y, 0, -1), linked(x, y, 0, 1)
            if (up or down) and not (left or right):
                flips.append((x, y))
            elif not (up or down or left or right) and ground[y][x] == "gate":
                # a gate between two walls (no fence beside it): its posts are the walls; if they
                # are above and below it, people walk through it left to right
                def wall(cx, cy):
                    return 0 <= cx < W and 0 <= cy < H and solid[cy][cx] is not None
                if wall(x, y - 1) and wall(x, y + 1) and not wall(x - 1, y) and not wall(x + 1, y):
                    flips.append((x, y))
            elif (up or down) and solid[y][x] in FENCE_SIDE:
                # a corner or a T: a joint tile whose boards stop at a shared corner post where the
                # edge-on run meets it (see props.fence_joint_tile)
                mask = (1 if left else 0) | (2 if right else 0) | (4 if up else 0) | (8 if down else 0)
                joints.append((x, y, f"{solid[y][x]}_j{mask}"))
    for x, y in flips:  # decided first, changed after, so the order of the scan doesn't matter
        if solid[y][x] in FENCE_SIDE:
            solid[y][x] = FENCE_SIDE[solid[y][x]]
        elif ground[y][x] == "gate" and solid[y][x] is None:
            ground[y][x] = "gate_v"
    for x, y, name in joints:
        solid[y][x] = name


def walkable(ground, solid, x, y):
    return ground[y][x] in WALKABLE and (solid[y][x] is None or solid[y][x] in WALKABLE)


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


# fixed story spots that need open ground all around (like clues): the archery target stands there
OPEN_SPOTS = {"archery", "trampoline"}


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

    def clear(c):
        """Open ground with nothing blocking around it: no fence, gate, wall or bush on the tile or
        its 8 neighbors, so a clue never sits on a gate or squeezed against a fence."""
        x, y = c
        return all(0 <= x + dx < W and 0 <= y + dy < H and walkable(ground, solid, x + dx, y + dy)
                   and ground[y + dy][x + dx] not in ("gate", "gate_v")
                   for dx in (-1, 0, 1) for dy in (-1, 0, 1))

    def snap(pt, need_clear=False):
        tx, ty = int(pt.x / mpt), int(pt.y / mpt)
        cands = [c for c in dist if clear(c)] if need_clear else []
        return min(cands or dist, key=lambda c: (c[0] - tx) ** 2 + (c[1] - ty) ** 2)

    def house_door(pt):
        h = min((h for h in houses if not h["home"]), key=lambda h: h["geom"].distance(pt))
        if h["door"] in dist:
            return h["door"]
        edge = [c for c in dist if any((c[0] + dx, c[1] + dy) in h["cells"] for dx, dy in ((0, 1), (0, -1), (1, 0), (-1, 0)))]
        return min(edge, key=lambda c: dist[c]) if edge else snap(pt)

    preset = {k: snap(v, k.startswith("clue_") or k in OPEN_SPOTS) for k, v in fixed.items()}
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

    neighbor_doors = {h["door"] for h in houses if not h["home"]}

    def near_other_house(c):
        """A neighbor's front door step: friends wait at their own doors."""
        return c in neighbor_doors

    def on_grass(c):
        return ground[c[1]][c[0]] in ("grass", "grass_flowers", "park", "field") and clear(c)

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
    chosen += [parent2]
    # Cubby, the other cat, naps a couple of steps from the front door
    cubby = preset.get("cubby") or next(((door[0] + dx, door[1] + dy) for dx, dy in ((2, 1), (-2, 1), (3, 1), (-3, 1), (2, 2), (-2, 2))
                                         if (door[0] + dx, door[1] + dy) in dist and (door[0] + dx, door[1] + dy) not in chosen), parent)
    markers = {
        "spawn": spawn, "parent2": parent2, "cubby": cubby, "home_door": door, "parent": parent, "clue_tag": tag, "friend1": n1, "friend3": n3,
        "clue_prints": prints, "friend2": n2, "clue_ball": ball, "stormy": stormy, "lilly_spot": lilly,
    }
    for k, v in preset.items():  # other fixed spots (the archery target) are kept as they are
        markers.setdefault(k, v)
    return markers


# ------------------------------------------------------------------ output
DECOR = {"porch", "gate", "gate_v", "mud"}  # ground tiles drawn over the painted ground (mud is a story clue)


def write_tmj(path, ground, solid, above, markers, dims, ground_info=None, areas=None, animals=None):
    W, H, _ = dims
    T = 64  # tile size in pixels (the game draws 64-px tiles)

    def layer(i, name, grid, visible=True):
        data = [GID[grid[y][x]] if grid[y][x] else 0 for y in range(H) for x in range(W)]
        return {"id": i, "name": name, "type": "tilelayer", "width": W, "height": H, "x": 0, "y": 0,
                "opacity": 1, "visible": visible, "data": data}

    painted = ground_info is not None
    # with painted ground, the ground layer only decides where you can walk (hidden), and a "decor"
    # layer keeps the few ground tiles that are pictures of their own: porches, gates, the court
    decor = [[g if g and (g in DECOR or g.startswith("court_")) else None for g in row] for row in ground]

    objects = []
    for i, (name, (x, y)) in enumerate(sorted(markers.items()), start=1):
        objects.append({"id": i, "name": name, "type": "marker", "x": x * T + T / 2, "y": y * T + T / 2,
                        "width": 0, "height": 0, "point": True, "rotation": 0, "visible": True})
    for name, (ax0, ay0, ax1, ay1) in sorted((areas or {}).items()):  # areas: rectangles (the pasture, the playground)
        props_ = [{"name": k, "type": "int", "value": n}
                  for k, n in sorted((animals or {}).items())] if name == "pasture" else []
        objects.append({"id": len(objects) + 1, "name": name, "type": "area", "x": ax0 * T, "y": ay0 * T,
                        "width": (ax1 - ax0 + 1) * T, "height": (ay1 - ay0 + 1) * T, "rotation": 0,
                        "visible": True, "properties": props_})
    tiles = [{"id": i, "properties": [{"name": "collides", "type": "bool", "value": True}]}
             for i, n in enumerate(TILE_NAMES) if n in SOLID]
    tmj = {
        "type": "map", "version": "1.10", "tiledversion": "1.11.0", "orientation": "orthogonal",
        "renderorder": "right-down", "width": W, "height": H, "tilewidth": T, "tileheight": T,
        "infinite": False, "nextlayerid": 6, "nextobjectid": len(objects) + 1,
        "properties": ([{"name": "groundChunks", "type": "string", "value": property_value(ground_info)}]
                       if painted else []),
        "layers": [
            layer(1, "ground", ground, visible=not painted),
            *([layer(5, "decor", decor)] if painted else []),
            layer(2, "solid", solid), layer(3, "above", above),
            {"id": 4, "name": "markers", "type": "objectgroup", "draworder": "topdown", "x": 0, "y": 0,
             "opacity": 1, "visible": True, "objects": objects},
        ],
        "tilesets": [{
            "firstgid": 1, "name": "neighborhood", "image": "../tilesets/neighborhood.png",
            "imagewidth": COLS * T, "imageheight": T * ((len(TILE_NAMES) + COLS - 1) // COLS), "tilewidth": T,
            "tileheight": T, "tilecount": len(TILE_NAMES), "columns": COLS, "margin": 0, "spacing": 0, "tiles": tiles,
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
    ap.add_argument("--no-paint", action="store_true", help="keep the blocky tile ground (no painted pictures)")
    a = ap.parse_args(argv)
    if a.placeholder:
        feats, dims, hint = make_placeholder()
    else:
        if not (a.area and a.raw):
            ap.error("--area and --raw are required unless --placeholder")
        feats, dims, hint = load_real(a.area, a.raw, a.extras)
    ground, solid, above, houses, tdims, paint_geoms = rasterize(feats, dims, hint, a.seed)
    orient_fences(ground, solid, tdims[0], tdims[1])
    ex = feats.get("extras") or {}
    markers = place_markers(ground, solid, above, houses, tdims, a.seed, ex.get("markers"), ex.get("house_markers"),
                            ex.get("lilly_hint"))
    ground_info = None
    if not a.placeholder and not a.no_paint:  # smooth painted ground next to the map file
        img = paint(ground, paint_geoms, tdims, a.seed)
        name = os.path.splitext(os.path.basename(a.out))[0]
        ground_info = write_chunks(img, os.path.dirname(os.path.abspath(a.out)), name, tdims)
    write_tmj(a.out, ground, solid, above, markers, tdims, ground_info, ex.get("areas"), ex.get("animals"))


if __name__ == "__main__":
    main()
