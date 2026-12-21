"""The tile list shared by the art script and the map builder.

The order matters: a tile's id in the Tiled map is its index here + 1, so only ever append.
"""
# the tileset image is COLS tiles wide (kept under 4096 px tall for older iPads)
COLS = 16

BASE = [
    "grass", "grass_flowers", "road", "road_line", "sidewalk", "driveway", "park", "water",
    "roof", "roof_gray", "home_roof", "bush", "tree_top", "fence", "mud", "flower_bed",
    "hedge", "sand", "porch", "door", "tree_trunk",
]
# outdoor places behind the house
OUTDOOR = ["field", "trail", "court", "court_line", "hoop", "creek_bank"]
# neighbor houses drawn in 3/4 view: roof rows, then a wall row, then the front row
HOUSE_STYLES = ["tan", "blue", "gray", "sage", "cream"]
HOUSE_PARTS = ["roof_top", "roof", "roof_eave", "wall", "wall_win", "door", "garage"]
HOUSE = [f"{s}_{p}" for s in HOUSE_STYLES for p in HOUSE_PARTS]
# the family home, drawn from the street photo as one picture and cut into tiles
HOME_W, HOME_H = 7, 6
HOME = [f"home_{r}_{c}" for r in range(HOME_H) for c in range(HOME_W)]

# the basketball court behind the house (half court, one hoop), drawn as one picture
COURT_W, COURT_H = 6, 6
COURT = [f"court_{r}_{c}" for r in range(COURT_H) for c in range(COURT_W)]

# the paved path from the street up to the court runs downhill toward the street
SLOPE = ["path_slope"]

# neighbor houses, each drawn as one picture (tools/art/houses.py) and cut into tiles.
# face: the way the front door looks, toward the nearest street. "down" shows the front of the house,
# "up" its back (the front is on the far side), "left"/"right" its side. Colors come from the street photo.
HOUSE_PICS = {
    "nb1": dict(w=5, h=6, face="down", porch="left"),   # greige, brown shutters, gabled porch
    "nb2": dict(w=6, h=6, face="down", porch="right"),  # blue-gray with a cream front
    "nb3": dict(w=5, h=6, face="down", porch="right"),  # sage green
    "nb4": dict(w=5, h=6, face="down", porch="left"),   # tan
    "nb5": dict(w=5, h=6, face="down", porch="right"),  # light gray
    "up1": dict(w=7, h=6, face="up", porch="left"),
    "up2": dict(w=7, h=6, face="up", porch="right"),
    "up3": dict(w=7, h=6, face="up", porch="left"),
    "sr1": dict(w=7, h=6, face="right"),
    "sl1": dict(w=7, h=6, face="left"),
    "sr2": dict(w=7, h=6, face="right"),
    "sl2": dict(w=7, h=6, face="left"),
    "sr3": dict(w=7, h=6, face="right"),
    "sl3": dict(w=7, h=6, face="left"),
    # drawn from a photo of one house (only used where extras.json names it, never in the rotation)
    "ellie": dict(w=7, h=6, face="right", special=True),  # corner house: tall side gable, porch at the corner
}
PIC_TILES = [f"{k}_{r}_{c}" for k, v in HOUSE_PICS.items() for r in range(v["h"]) for c in range(v["w"])]


def pic_layout(key: str) -> dict:
    """Where a house picture's door and garage are, in picture tiles.

    For "down"/"up" houses: door column and garage columns (the door step and driveway sit just
    below or above the picture). For "left"/"right" houses: door row and garage rows (beside it).
    """
    v = HOUSE_PICS[key]
    w = v["w"]
    if v["face"] in ("down", "up"):
        door, garage = (1, [3, 4]) if w == 5 else (2, [4, 5]) if w == 6 else (2, [4, 5])
        if v.get("porch") == "right":
            door, garage = w - 1 - door, sorted(w - 1 - g for g in garage)
        return {"door": door, "garage": garage}
    return {"door": 3, "garage": [4, 5]}


# a gate in a yard fence (walkable)
GATE = ["gate"]

# the dead end by the home: a field fence (wire with an electric top strand) and its metal gate,
# and props drawn as one picture each (tools/art/props.py), cut into tiles like the houses.
# top: how many of the top rows are drawn over the twins (roofs) instead of blocking them.
FARM = ["wire_fence", "farm_gate", "hydrant", "street_sign"]
# tall firs (the creek woods): a top in the "above" layer, a trunk that blocks, like tree_top/tree_trunk
FIRS = ["fir_top", "fir_trunk"]
# the little playground on the street: bark chips, a dark asphalt path, a tall wood privacy fence,
# and young street trees (a sapling's top is drawn above its trunk, like the big trees)
PLAY = ["bark", "play_path", "tall_fence", "sapling_top", "sapling_trunk"]
TREE_TOPS = {"tree_trunk": "tree_top", "fir_trunk": "fir_top", "sapling_trunk": "sapling_top"}  # trunk -> the top drawn above it
PROPS = {
    "barricade": dict(w=2, h=5, top=0),  # the straight red-and-white dead-end barricade with its sign
    "library": dict(w=1, h=2, top=1),    # a little free-library box on a post
    "durango": dict(w=2, h=2, top=1),    # Mom's silver SUV with a roof rack, seen from the front
    "gti": dict(w=3, h=2, top=1),        # Dad's dark hatchback, seen from the side
    "barn": dict(w=5, h=4, top=2),       # the white barn in the field
    "playset": dict(w=3, h=3, top=1),    # the little playground's playset with its curly green slide
    "picnic": dict(w=2, h=1, top=0),     # a wooden picnic table
    "church": dict(w=6, h=8, top=4, building=True),   # the red brick church: front gable, bell tower, green spire
    "rectory": dict(w=5, h=5, top=2, building=True),  # the white two-story house beside the church
}
# parked cars around the neighborhood: generic cars (no plates) in a few colors, nose toward the
# viewer (in driveways and lots) or side-on (along a curb)
CAR_COLORS = ["red", "blue", "white", "black", "silver", "green"]
for _c in CAR_COLORS:
    PROPS[f"carf_{_c}"] = dict(w=2, h=2, top=1)
    PROPS[f"cars_{_c}"] = dict(w=3, h=2, top=1)
CAR_PROPS = [f"carf_{c}" for c in CAR_COLORS] + [f"cars_{c}" for c in CAR_COLORS]


def _prop_tiles(keys):
    return [f"{k}_{r}_{c}" for k in keys for r in range(PROPS[k]["h"]) for c in range(PROPS[k]["w"])]


FIRST_PROPS = ["barricade", "library", "durango", "gti", "barn"]
PLAY_PROPS = ["playset", "picnic"]
CHURCH_PROPS = ["church", "rectory"]
PROP_TILES = _prop_tiles(FIRST_PROPS) + _prop_tiles(PLAY_PROPS) + _prop_tiles(CHURCH_PROPS) + _prop_tiles(CAR_PROPS)
# the church's parking lots: asphalt, and asphalt with a white stall line
LOT = ["parking", "parking_stripe"]
PROP_TOP = {f"{k}_{r}_{c}" for k, v in PROPS.items() for r in range(v["top"]) for c in range(v["w"])}

# the cemetery behind the church: small rounded headstones, some with flowers at the foot
CEMETERY = ["headstone", "headstone_flowers"]

# fences running up and down the screen, seen edge-on (the plain names are the face-on runs);
# gate_v is walkable ground with the side gate drawn on it, like gate
SIDE_FENCES = ["fence_v", "gate_v", "tall_fence_v", "wire_fence_v"]

# where a face-on fence meets a fence running up and down the screen (a corner or a T): the face-on
# picture with its boards stopped at a shared corner post in the middle of the tile, on each side
# that has no fence beside it, and the edge-on strip joined on above and/or below.
# "_j<mask>": 1 = fence to the left, 2 = to the right, 4 = above, 8 = below
JOINT_MASKS = [m for m in range(16) if m & 12]
FENCE_JOINTS = [f"{b}_j{m}" for b in ("fence", "tall_fence", "wire_fence") for m in JOINT_MASKS]

# append only: a tile's number is its place in this list, and the maps store those numbers
TILE_NAMES = (BASE + OUTDOOR + HOUSE + HOME + COURT + SLOPE + GATE + PIC_TILES + FARM + _prop_tiles(FIRST_PROPS)
              + FIRS + PLAY + _prop_tiles(PLAY_PROPS) + LOT + _prop_tiles(CHURCH_PROPS)
              + _prop_tiles(CAR_PROPS) + CEMETERY + SIDE_FENCES + FENCE_JOINTS)
# the court's back half is fenced: its top row and the upper half of both sides block walking
COURT_FENCED = {f"court_0_{c}" for c in range(COURT_W)} | {
    f"court_{r}_{c}" for r in range(1, COURT_H // 2) for c in (0, COURT_W - 1)}
SOLID = {"roof", "roof_gray", "home_roof", "bush", "water", "hedge", "fence", "tree_trunk", "hoop",
         *HOUSE, *HOME, *PIC_TILES, *COURT_FENCED, "wire_fence", "hydrant", "street_sign", "fir_trunk",
         "tall_fence", "sapling_trunk", *CEMETERY, "fence_v", "tall_fence_v", "wire_fence_v", *FENCE_JOINTS,
         *(set(PROP_TILES) - PROP_TOP)}

WALKABLE = {"grass", "grass_flowers", "road", "road_line", "sidewalk", "driveway", "park", "mud", "sand",
            "porch", "gate", "gate_v", "farm_gate", "field", "trail", "court", "court_line", "creek_bank", "path_slope",
            "bark", "play_path", *LOT,
            *(set(COURT) - COURT_FENCED)}
