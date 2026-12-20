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

TILE_NAMES = BASE + OUTDOOR + HOUSE + HOME
SOLID = {"roof", "roof_gray", "home_roof", "bush", "water", "hedge", "fence", "tree_trunk", "hoop",
         *HOUSE, *HOME}
WALKABLE = {"grass", "grass_flowers", "road", "road_line", "sidewalk", "driveway", "park", "mud", "sand",
            "porch", "field", "trail", "court", "court_line", "creek_bank"}
