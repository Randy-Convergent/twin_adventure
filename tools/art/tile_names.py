"""The tile list shared by the art script and the map builder.

The order matters: a tile's id in the Tiled map is its index here + 1, so only ever append.
"""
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

TILE_NAMES = BASE + OUTDOOR + HOUSE + HOME + COURT + SLOPE
# the court's back half is fenced: its top row and the upper half of both sides block walking
COURT_FENCED = {f"court_0_{c}" for c in range(COURT_W)} | {
    f"court_{r}_{c}" for r in range(1, COURT_H // 2) for c in (0, COURT_W - 1)}
SOLID = {"roof", "roof_gray", "home_roof", "bush", "water", "hedge", "fence", "tree_trunk", "hoop",
         *HOUSE, *HOME, *COURT_FENCED}

WALKABLE = {"grass", "grass_flowers", "road", "road_line", "sidewalk", "driveway", "park", "mud", "sand",
            "porch", "field", "trail", "court", "court_line", "creek_bank", "path_slope",
            *(set(COURT) - COURT_FENCED)}
