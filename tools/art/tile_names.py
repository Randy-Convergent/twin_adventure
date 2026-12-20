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

TILE_NAMES = BASE + OUTDOOR + HOUSE + HOME + COURT + SLOPE + GATE + PIC_TILES
# the court's back half is fenced: its top row and the upper half of both sides block walking
COURT_FENCED = {f"court_0_{c}" for c in range(COURT_W)} | {
    f"court_{r}_{c}" for r in range(1, COURT_H // 2) for c in (0, COURT_W - 1)}
SOLID = {"roof", "roof_gray", "home_roof", "bush", "water", "hedge", "fence", "tree_trunk", "hoop",
         *HOUSE, *HOME, *PIC_TILES, *COURT_FENCED}

WALKABLE = {"grass", "grass_flowers", "road", "road_line", "sidewalk", "driveway", "park", "mud", "sand",
            "porch", "gate", "field", "trail", "court", "court_line", "creek_bank", "path_slope",
            *(set(COURT) - COURT_FENCED)}
