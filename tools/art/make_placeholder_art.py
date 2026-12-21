"""Draw the placeholder pixel art for the "Find Lilly" demo.

Everything here is drawn from code so the demo runs before the photo shoot. Each output file has
a fixed name and size. To replace one with real art, draw a PNG with the same name, size and frame
layout and drop it into public/assets/ (see docs/swapping-art-and-map.md). Re-running this script
overwrites the placeholders, so stop running it once real art is in.

    python3 tools/art/make_placeholder_art.py
"""
from __future__ import annotations

import json
import os
import random
import sys

sys.path.insert(0, os.path.dirname(__file__))

from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "assets")
T = 32  # tile size

# Placeholder palette (a 32-color project palette comes with the photo pipeline).
C = {
    "outline": (34, 32, 52),
    "grass": (106, 190, 48), "grass_dk": (75, 150, 40), "grass_lt": (153, 229, 80),
    "road": (89, 86, 82), "road_dk": (70, 68, 66), "line": (238, 214, 96),
    "walk": (203, 199, 189), "walk_dk": (168, 164, 154),
    "drive": (180, 160, 130), "drive_dk": (150, 130, 104),
    "water": (91, 110, 225), "water_lt": (99, 155, 255),
    "roof": (172, 50, 50), "roof_dk": (130, 38, 38),
    "roof2": (105, 106, 106), "roof2_dk": (80, 80, 82),
    "home": (150, 96, 200), "home_dk": (110, 66, 160),
    "trunk": (102, 57, 49), "leaf": (55, 148, 110), "leaf_dk": (50, 110, 80), "leaf_lt": (106, 190, 120),
    "fence": (217, 160, 102), "fence_dk": (143, 86, 59),
    "mud": (118, 88, 60), "mud_dk": (90, 64, 44),
    "flower_r": (217, 87, 99), "flower_y": (251, 242, 54), "flower_p": (215, 123, 186),
    "sand": (238, 195, 154),
    "skin": (238, 195, 154), "skin2": (217, 160, 102),
    "white": (255, 255, 255), "black": (20, 20, 28),
    # Lilly: golden/red Labrador from the family photo
    "lilly": (222, 140, 50), "lilly_dk": (180, 100, 35), "lilly_lt": (240, 180, 90), "nose": (170, 105, 100),
    # Stormy: gray kitten with amber eyes
    "stormy": (128, 132, 142), "stormy_dk": (96, 100, 110), "stormy_lt": (160, 164, 172), "amber": (230, 160, 40),
    # Cubby: brown tabby with a white chest, belly, muzzle and paws, green-amber eyes
    "cubby": (128, 100, 72), "cubby_dk": (72, 56, 42), "cubby_white": (240, 236, 226), "cubby_eye": (176, 176, 70),
}

random.seed(7)


def x2(img: Image.Image) -> Image.Image:
    """Double a 32-px drawing to the game's 64-px grid (nearest neighbour keeps the pixels crisp).
    Art not yet redrawn at full detail goes through this."""
    return img.resize((img.width * 2, img.height * 2), Image.NEAREST)


# sprites replaced by drawn art (tools/art/import_sheets.py); don't overwrite them
_DRAWN = os.path.join(os.path.dirname(os.path.abspath(__file__)), "drawn_art.json")
DRAWN_SPRITES = set(json.load(open(_DRAWN))["sprites"]) if os.path.exists(_DRAWN) else set()


def save(img: Image.Image, *parts: str) -> None:
    if parts[0] == "sprites" and os.path.splitext(parts[-1])[0] in DRAWN_SPRITES:
        print("kept drawn sprite", parts[-1])
        return
    path = os.path.join(OUT, *parts)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path)
    print("wrote", os.path.relpath(path, ROOT))


# ---------------------------------------------------------------- tiles
from tile_names import (COLS, COURT, HOME, HOME_W, HOUSE_PARTS, HOUSE_PICS, HOUSE_STYLES, OUTDOOR,  # noqa: E402
                        PIC_TILES, PROP_TILES, TILE_NAMES)
import houses  # noqa: E402
import props  # noqa: E402


def speckle(d, x0, y0, base, dots, n=18):
    d.rectangle([x0, y0, x0 + T - 1, y0 + T - 1], fill=base)
    for _ in range(n):
        x, y = random.randrange(T), random.randrange(T)
        d.point((x0 + x, y0 + y), fill=random.choice(dots))


def draw_tile(d, i, name):
    x0, y0 = (i % COLS) * T, (i // COLS) * T
    r = lambda a, b, c, e, f: d.rectangle([x0 + a, y0 + b, x0 + c, y0 + e], fill=f)
    if name == "grass":
        speckle(d, x0, y0, C["grass"], [C["grass_dk"], C["grass_lt"]])
    elif name == "grass_flowers":
        speckle(d, x0, y0, C["grass"], [C["grass_dk"], C["grass_lt"]])
        for fx, fy, col in [(6, 8, "flower_y"), (22, 6, "flower_r"), (14, 22, "flower_p"), (26, 24, "flower_y")]:
            r(fx, fy, fx + 1, fy + 1, C[col])
    elif name == "road":
        speckle(d, x0, y0, C["road"], [C["road_dk"]], 10)
    elif name == "road_line":
        speckle(d, x0, y0, C["road"], [C["road_dk"]], 10)
        r(4, 14, 13, 17, C["line"]); r(20, 14, 29, 17, C["line"])
    elif name == "sidewalk":
        r(0, 0, T - 1, T - 1, C["walk"])
        d.line([x0, y0 + 15, x0 + T - 1, y0 + 15], fill=C["walk_dk"])
        d.line([x0 + 15, y0, x0 + 15, y0 + T - 1], fill=C["walk_dk"])
    elif name == "driveway":
        speckle(d, x0, y0, C["drive"], [C["drive_dk"]], 14)
    elif name == "park":
        speckle(d, x0, y0, C["grass_dk"], [C["grass"], C["leaf_dk"]], 24)
    elif name == "water":
        r(0, 0, T - 1, T - 1, C["water"])
        for yy in (6, 18, 27):
            d.line([x0 + 4, y0 + yy, x0 + 12, y0 + yy], fill=C["water_lt"])
            d.line([x0 + 18, y0 + yy - 3, x0 + 26, y0 + yy - 3], fill=C["water_lt"])
    elif name in ("roof", "roof_gray", "home_roof"):
        base, dk = {"roof": ("roof", "roof_dk"), "roof_gray": ("roof2", "roof2_dk"), "home_roof": ("home", "home_dk")}[name]
        r(0, 0, T - 1, T - 1, C[base])
        for yy in range(3, T, 6):
            d.line([x0, y0 + yy, x0 + T - 1, y0 + yy], fill=C[dk])
    elif name == "bush":  # no grass behind: the ground layer shows through
        d.ellipse([x0 + 2, y0 + 4, x0 + 29, y0 + 30], fill=C["leaf_dk"])
        d.ellipse([x0 + 4, y0 + 3, x0 + 27, y0 + 25], fill=C["leaf"])
        r(9, 8, 11, 10, C["leaf_lt"])
    elif name == "tree_top":
        # upper part of a 2-tile tree; tree_trunk below draws the rest
        tile = Image.new("RGBA", (T, T * 2), (0, 0, 0, 0))
        g = ImageDraw.Draw(tile)
        g.ellipse([0, 4, 31, 44], fill=C["leaf_dk"])
        g.ellipse([3, 5, 28, 38], fill=C["leaf"])
        g.ellipse([8, 10, 17, 18], fill=C["leaf_lt"])
        d._image.alpha_composite(tile.crop((0, 0, T, T)), (x0, y0))
    elif name == "tree_trunk":
        d.ellipse([x0 + 6, y0 + 22, x0 + 26, y0 + 29], fill=C["grass_dk"])
        r(13, 8, 18, 26, C["trunk"])
        r(13, 8, 14, 26, (80, 44, 38))
        tile = Image.new("RGBA", (T, T * 2), (0, 0, 0, 0))
        g = ImageDraw.Draw(tile)
        g.ellipse([0, 4, 31, 44], fill=C["leaf_dk"])
        g.ellipse([3, 5, 28, 38], fill=C["leaf"])
        d._image.alpha_composite(tile.crop((0, T, T, 2 * T)), (x0, y0))
    elif name in ("gate", "gate_v"):  # grass here; the cedar gate itself is drawn at 64 px (props.cedar_gate_overlay)
        speckle(d, x0, y0, C["grass"], [C["grass_dk"]], 8)
    elif name == "fence":
        r(0, 12, T - 1, 14, C["fence_dk"]); r(0, 22, T - 1, 24, C["fence_dk"])
        for xx in (2, 12, 22):
            r(xx, 6, xx + 5, 29, C["fence"]); r(xx, 29, xx + 5, 30, C["fence_dk"])
    elif name == "mud":
        speckle(d, x0, y0, C["grass"], [C["grass_dk"]], 6)
        d.ellipse([x0 + 2, y0 + 5, x0 + 29, y0 + 27], fill=C["mud"])
        d.ellipse([x0 + 8, y0 + 10, x0 + 20, y0 + 18], fill=C["mud_dk"])
    elif name == "flower_bed":
        speckle(d, x0, y0, C["mud"], [C["mud_dk"]], 10)
        for fx in range(3, 30, 7):
            for fy in range(4, 30, 8):
                col = random.choice(["flower_r", "flower_y", "flower_p"])
                r(fx, fy, fx + 2, fy + 2, C[col]); d.point((x0 + fx + 1, y0 + fy + 1), fill=C["white"])
    elif name == "hedge":
        r(0, 0, T - 1, T - 1, C["leaf_dk"])
        for _ in range(30):
            x, y = random.randrange(T - 2), random.randrange(T - 2)
            r(x, y, x + 2, y + 2, C["leaf"])
    elif name == "sand":
        speckle(d, x0, y0, C["sand"], [C["drive"]], 20)
    elif name == "porch":
        r(0, 0, T - 1, T - 1, C["fence"])
        for yy in range(0, T, 8):
            d.line([x0, y0 + yy, x0 + T - 1, y0 + yy], fill=C["fence_dk"])
    elif name == "door":
        r(0, 0, T - 1, T - 1, C["home_dk"])
        r(8, 4, 23, 31, C["fence_dk"]); r(10, 6, 21, 31, C["fence"]); r(18, 18, 19, 19, C["line"])


def make_tileset():
    rows = (len(TILE_NAMES) + COLS - 1) // COLS
    img = Image.new("RGBA", (COLS * T, rows * T), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    facade = houses.home_facade()
    pics = {k: houses.house_picture(k) for k in HOUSE_PICS}
    for i, n in enumerate(TILE_NAMES):
        x0, y0 = (i % COLS) * T, (i // COLS) * T
        if n in PIC_TILES:
            key, r, c = n.rsplit("_", 2)
            r, c = int(r), int(c)
            img.alpha_composite(pics[key].crop((c * T, r * T, c * T + T, r * T + T)), (x0, y0))
        elif n in OUTDOOR:
            img.alpha_composite(houses.outdoor_tile(n, C), (x0, y0))
        elif n in HOME:
            r, c = (int(v) for v in n.split("_")[1:])
            img.alpha_composite(facade.crop((c * T, r * T, c * T + T, r * T + T)), (x0, y0))
        elif n.split("_", 1)[0] in HOUSE_STYLES:
            style, part = n.split("_", 1)
            img.alpha_composite(houses.house_tile(style, part), (x0, y0))
        elif n not in COURT and n != "path_slope" and n not in PROP_TILES and n not in props.TILE_DRAW:
            draw_tile(d, i, n)
    big = x2(img)
    court = houses.court_picture()  # drawn at full 64-px detail, pasted after the doubling
    for i, n in enumerate(TILE_NAMES):
        if n in COURT:
            r, c = (int(v) for v in n.split("_")[1:])
            big.paste(court.crop((c * 64, r * 64, c * 64 + 64, r * 64 + 64)), ((i % COLS) * 64, (i // COLS) * 64))
    i = TILE_NAMES.index("path_slope")
    big.paste(houses.slope_tile(), ((i % COLS) * 64, (i // COLS) * 64))
    # the dead end, the farm and the family cars: drawn at full 64-px detail too
    for n, draw in props.TILE_DRAW.items():
        i = TILE_NAMES.index(n)
        big.paste(draw(), ((i % COLS) * 64, (i // COLS) * 64))
    for n, overlay in (("gate", props.cedar_gate_overlay), ("gate_v", props.cedar_gate_side_overlay)):
        i = TILE_NAMES.index(n)
        big.alpha_composite(overlay(), ((i % COLS) * 64, (i // COLS) * 64))
    for n, tile in props.nature_tiles().items():  # trees and bushes replace the 32-px drawings
        i = TILE_NAMES.index(n)
        big.paste(tile, ((i % COLS) * 64, (i // COLS) * 64))
    pictures = props.prop_pictures()
    for i, n in enumerate(TILE_NAMES):
        if n in PROP_TILES:
            key, r, c = n.rsplit("_", 2)
            r, c = int(r), int(c)
            big.paste(pictures[key].crop((c * 64, r * 64, c * 64 + 64, r * 64 + 64)), ((i % COLS) * 64, (i // COLS) * 64))
    save(big, "tilesets", "neighborhood.png")
    # the tile names in tileset order (a tile's map number is its index + 1), for the map tests
    with open(os.path.join(ROOT, "tools", "art", "tile_names.json"), "w") as f:
        json.dump(TILE_NAMES, f, indent=0)
        f.write("\n")
    _ = (HOME_W, HOUSE_PARTS)


# ---------------------------------------------------------------- people (32x48, 3 frames x 4 rows: down, left, right, up)
def person(shirt, pants, hair, hair_style="short", skin="skin", glasses=False):
    W, H = 32, 48
    img = Image.new("RGBA", (W * 3, H * 4), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for row, facing in enumerate(["down", "left", "right", "up"]):
        for f in range(3):
            ox, oy = f * W, row * H
            step = [0, 1, -1][f]
            bob = 0 if f == 0 else -1
            R = lambda a, b, c, e, col: d.rectangle([ox + a, oy + b + bob, ox + c, oy + e + bob], fill=col, outline=None)
            # shadow
            d.ellipse([ox + 8, oy + 42, ox + 23, oy + 46], fill=(0, 0, 0, 70))
            # legs
            if facing in ("down", "up"):
                R(11, 32, 14, 41 + max(step, 0) * -2, C[pants] if isinstance(pants, str) else pants)
                R(17, 32, 20, 41 + max(-step, 0) * -2, C[pants] if isinstance(pants, str) else pants)
                R(11, 40 + max(step, 0) * -2, 14, 42 + max(step, 0) * -2, C["outline"])
                R(17, 40 + max(-step, 0) * -2, 20, 42 + max(-step, 0) * -2, C["outline"])
            else:
                R(13 + step * 2, 32, 16 + step * 2, 42, pants)
                R(15 - step * 2, 32, 18 - step * 2, 42, pants)
                R(13 + step * 2, 41, 17 + step * 2, 42, C["outline"])
            # body
            R(9, 20, 22, 33, shirt)
            # arms
            if facing in ("down", "up"):
                R(6, 21 + step, 8, 31 + step, shirt); R(23, 21 - step, 25, 31 - step, shirt)
                R(6, 31 + step, 8, 33 + step, C[skin]); R(23, 31 - step, 25, 33 - step, C[skin])
            else:
                R(14 - step * 2, 21, 17 - step * 2, 31, shirt); R(14 - step * 2, 31, 17 - step * 2, 33, C[skin])
            # head
            R(9, 5, 22, 19, C[skin])
            # hair
            if facing == "up":
                R(8, 3, 23, 17, hair)
            else:
                R(8, 3, 23, 8, hair)
                if facing == "left":
                    R(17, 3, 23, 15, hair)
                elif facing == "right":
                    R(8, 3, 14, 15, hair)
                else:
                    R(8, 3, 10, 12, hair); R(21, 3, 23, 12, hair)
            if hair_style == "long" and facing != "up":
                R(7, 8, 9, 24, hair); R(22, 8, 24, 24, hair)
            if hair_style == "long" and facing == "up":
                R(8, 17, 23, 24, hair)
            if hair_style == "pony":
                if facing == "left":
                    R(23, 7, 26, 16, hair)
                elif facing == "right":
                    R(5, 7, 8, 16, hair)
                elif facing == "up":
                    R(13, 17, 18, 22, hair)
            # eyes
            if facing == "down":
                R(12, 11, 13, 13, C["black"]); R(18, 11, 19, 13, C["black"])
                R(14, 16, 17, 16, C["skin2"])
                if glasses:
                    frame = (90, 70, 80)
                    d.rectangle([ox + 11, oy + 10 + bob, ox + 14, oy + 13 + bob], outline=frame)
                    d.rectangle([ox + 17, oy + 10 + bob, ox + 20, oy + 13 + bob], outline=frame)
                    d.line([ox + 15, oy + 11 + bob, ox + 16, oy + 11 + bob], fill=frame)
            elif facing == "left":
                R(10, 11, 11, 13, C["black"])
                if glasses:
                    d.rectangle([ox + 9, oy + 10 + bob, ox + 12, oy + 13 + bob], outline=(90, 70, 80))
            elif facing == "right":
                R(20, 11, 21, 13, C["black"])
                if glasses:
                    d.rectangle([ox + 19, oy + 10 + bob, ox + 22, oy + 13 + bob], outline=(90, 70, 80))
    return img


# ---------------------------------------------------------------- animals
def dog_sheet():
    """Lilly: 32x32 frames. Row 0 walk-left x3, row 1 walk-right x3, row 2 down x3, row 3 up x3,
    row 4: sit, happy-wag A, happy-wag B."""
    W = H = 32
    img = Image.new("RGBA", (W * 3, H * 5), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    body, dk, lt, nose = C["lilly"], C["lilly_dk"], C["lilly_lt"], C["nose"]

    def side(ox, oy, f, flip):
        fr = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        g = ImageDraw.Draw(fr)
        R = lambda a, b, c, e, col: g.rectangle([a, b, c, e], fill=col)
        g.ellipse([5, 27, 27, 31], fill=(0, 0, 0, 70))
        leg = [0, 2, -2][f]
        R(8 + leg, 20, 10 + leg, 28, dk); R(12 - leg, 20, 14 - leg, 28, body)
        R(20 + leg, 20, 22 + leg, 28, dk); R(24 - leg, 20, 26 - leg, 28, body)
        R(7, 13, 27, 22, body); R(9, 13, 25, 14, lt)
        R(25, 9, 31, 12, body) if f == 0 else R(26, 8 + f, 31, 11 + f, body)  # tail
        R(1, 6, 11, 16, body); R(0, 11, 3, 14, body)  # head + snout
        R(0, 11, 1, 12, nose); R(5, 9, 6, 10, C["black"])
        R(7, 6, 10, 15, dk)  # ear
        R(4, 15, 11, 16, (200, 40, 40))  # collar
        if flip:
            fr = fr.transpose(Image.FLIP_LEFT_RIGHT)
        img.paste(fr, (ox, oy), fr)

    def front(ox, oy, f, back=False):
        R = lambda a, b, c, e, col: d.rectangle([ox + a, oy + b, ox + c, oy + e], fill=col)
        d.ellipse([ox + 7, oy + 27, ox + 25, oy + 31], fill=(0, 0, 0, 70))
        leg = [0, 1, -1][f]
        R(10, 22 + leg, 13, 29 + leg, dk); R(19, 22 - leg, 22, 29 - leg, dk)
        R(9, 13, 23, 25, body)
        if back:
            R(10, 3, 22, 14, body); R(8, 4, 11, 12, dk); R(21, 4, 24, 12, dk)
            R(15, 24 - f, 17, 29 - f, body)  # tail
        else:
            R(10, 3, 22, 15, body); R(8, 4, 11, 13, dk); R(21, 4, 24, 13, dk)
            R(13, 7, 14, 8, C["black"]); R(18, 7, 19, 8, C["black"])
            R(14, 10, 18, 13, lt); R(15, 10, 17, 11, nose)
            R(11, 15, 21, 16, (200, 40, 40)); R(15, 16, 16, 17, C["line"])

    for f in range(3):
        side(f * W, 0, f, False)
        side(f * W, H, f, True)
        front(f * W, 2 * H, f)
        front(f * W, 3 * H, f, back=True)
    # sit + wag
    for f in range(3):
        ox, oy = f * W, 4 * H
        R = lambda a, b, c, e, col: d.rectangle([ox + a, oy + b, ox + c, oy + e], fill=col)
        d.ellipse([ox + 7, oy + 27, ox + 25, oy + 31], fill=(0, 0, 0, 70))
        R(9, 15, 23, 28, body); R(11, 24, 14, 29, dk); R(18, 24, 21, 29, dk)
        R(10, 4, 22, 16, body); R(8, 5, 11, 14, dk); R(21, 5, 24, 14, dk)
        R(13, 8, 14, 9, C["black"]); R(18, 8, 19, 9, C["black"])
        R(14, 11, 18, 14, lt); R(15, 11, 17, 12, nose)
        R(11, 16, 21, 17, (200, 40, 40))
        if f > 0:
            R(15, 14, 17, 16, (230, 110, 130))  # tongue out
            tx = 24 if f == 1 else 4
            R(tx, 20, tx + 4, 22, body)  # wagging tail
    save(x2(img), "sprites", "lilly.png")


def cat_sheet(key="stormy", body=None, dark=None, light=None, eye=None, tabby=False, white=None):
    """A cat: 32x32 frames, row 0 sit x2 (blink), row 1 walk-left x3, row 2 walk-right x3.

    Stormy is a gray kitten with amber eyes. A tabby gets dark stripes; `white` paints the chest,
    muzzle and paws (Cubby).
    """
    W = H = 32
    img = Image.new("RGBA", (W * 3, H * 3), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    b, dk, lt = body or C["stormy"], dark or C["stormy_dk"], light or C["stormy_lt"]
    eye = eye or C["amber"]
    chest = white or lt
    for f in range(2):
        ox, oy = f * W, 0
        R = lambda a, c, e, g, col: d.rectangle([ox + a, oy + c, ox + e, oy + g], fill=col)
        d.ellipse([ox + 9, oy + 27, ox + 23, oy + 31], fill=(0, 0, 0, 70))
        R(11, 17, 21, 28, b); R(12, 20, 20, 28, chest)
        R(21, 22, 26, 24, dk); R(25, 18, 27, 23, dk)  # tail
        R(10, 7, 22, 18, b)
        d.polygon([(ox + 10, oy + 8), (ox + 12, oy + 2), (ox + 15, oy + 7)], fill=b)
        d.polygon([(ox + 22, oy + 8), (ox + 20, oy + 2), (ox + 17, oy + 7)], fill=b)
        if tabby:  # forehead "M" stripes and stripes down the sides
            R(13, 7, 13, 9, dk); R(16, 7, 16, 10, dk); R(19, 7, 19, 9, dk)
            for y in (19, 23, 26):
                R(11, y, 11, y + 1, dk); R(21, y, 21, y + 1, dk)
        if white:  # white muzzle and front paws
            R(14, 14, 18, 17, white); R(12, 27, 14, 28, white); R(18, 27, 20, 28, white)
        if f == 0:
            R(12, 11, 14, 13, eye); R(18, 11, 20, 13, eye)
            R(13, 12, 13, 12, C["black"]); R(19, 12, 19, 12, C["black"])
        else:
            R(12, 12, 14, 12, C["black"]); R(18, 12, 20, 12, C["black"])
        R(15, 15, 16, 15, (220, 140, 150))
    for row, flip in ((1, False), (2, True)):
        for f in range(3):
            fr = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            g = ImageDraw.Draw(fr)
            R = lambda a, c, e, h, col: g.rectangle([a, c, e, h], fill=col)
            g.ellipse([6, 27, 26, 31], fill=(0, 0, 0, 70))
            leg = [0, 2, -2][f]
            R(10 + leg, 21, 11 + leg, 28, dk); R(21 - leg, 21, 22 - leg, 28, dk)
            R(13 - leg, 21, 14 - leg, 28, b); R(18 + leg, 21, 19 + leg, 28, b)
            R(9, 15, 24, 22, b)
            if tabby:
                for x in (12, 16, 20):
                    R(x, 15, x + 1, 19, dk)
            if white:
                R(10, 20, 22, 22, white)  # white belly
                for x in (10 + leg, 13 - leg, 18 + leg, 21 - leg):
                    R(x, 27, x + 1, 28, white)  # white paws
            R(24, 10, 26, 17, b); R(25, 7, 27, 11, dk)
            R(3, 9, 12, 17, b)
            g.polygon([(3, 10), (4, 5), (7, 9)], fill=b); g.polygon([(8, 9), (10, 5), (12, 9)], fill=b)
            if white:
                R(3, 14, 6, 17, white)  # white muzzle
            R(5, 12, 6, 13, eye)
            if flip:
                fr = fr.transpose(Image.FLIP_LEFT_RIGHT)
            img.paste(fr, (f * W, row * H), fr)
    save(x2(img), "sprites", f"{key}.png")


def items():
    S = 32
    img = Image.new("RGBA", (S * 10, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    # Frames 0-2 are Lilly's clues, 4-6 Stormy's and 7-9 Cubby's (src/services/scenarios.ts).
    # 0 collar tag (bone shaped, gold)
    ox = 0
    d.ellipse([ox + 6, oy := 11, ox + 13, oy + 7], fill=C["line"])
    d.ellipse([ox + 6, 15, ox + 13, 22], fill=C["line"])
    d.ellipse([ox + 19, 11, ox + 26, 18], fill=C["line"])
    d.ellipse([ox + 19, 15, ox + 26, 22], fill=C["line"])
    d.rectangle([ox + 10, 13, ox + 22, 20], fill=C["line"])
    d.rectangle([ox + 12, 15, ox + 20, 17], fill=C["fence_dk"])
    # 1 paw prints
    ox = S
    for px, py in [(6, 20), (16, 12), (22, 22)]:
        d.ellipse([ox + px, py, ox + px + 6, py + 5], fill=C["mud_dk"])
        for tx in (-1, 2, 5):
            d.ellipse([ox + px + tx, py - 4, ox + px + tx + 2, py - 2], fill=C["mud_dk"])
    # 2 tennis ball
    ox = 2 * S
    d.ellipse([ox + 8, 8, ox + 24, 24], fill=(200, 230, 60), outline=C["outline"])
    d.arc([ox + 4, 6, ox + 16, 26], 300, 60, fill=C["white"], width=2)
    d.arc([ox + 16, 6, ox + 28, 26], 120, 240, fill=C["white"], width=2)
    # 3 sparkle (hint marker)
    ox = 3 * S
    d.polygon([(ox + 16, 2), (ox + 19, 13), (ox + 30, 16), (ox + 19, 19), (ox + 16, 30), (ox + 13, 19), (ox + 2, 16), (ox + 13, 13)], fill=C["flower_y"])
    d.polygon([(ox + 16, 8), (ox + 18, 14), (ox + 24, 16), (ox + 18, 18), (ox + 16, 24), (ox + 14, 18), (ox + 8, 16), (ox + 14, 14)], fill=C["white"])
    ol = C["outline"]
    # 4 Stormy's collar bell: a gold bell on a red collar strip
    ox = 4 * S
    d.rectangle([ox + 4, 6, ox + 28, 10], fill=(200, 40, 50), outline=ol)
    d.pieslice([ox + 8, 8, ox + 24, 26], 180, 360, fill=(240, 200, 60), outline=ol)
    d.rectangle([ox + 8, 17, ox + 24, 23], fill=(240, 200, 60), outline=ol)
    d.line([ox + 9, 20, ox + 23, 20], fill=(180, 140, 30))
    d.ellipse([ox + 14, 22, ox + 18, 26], fill=(120, 90, 20))
    d.ellipse([ox + 11, 12, ox + 14, 15], fill=(255, 245, 190))
    # 5 tiny cat paw prints (smaller than Lilly's, in a line)
    ox = 5 * S
    for px, py in [(5, 24), (13, 17), (19, 11), (25, 4)]:
        d.ellipse([ox + px, py + 2, ox + px + 4, py + 5], fill=C["mud_dk"])
        for tx in (-1, 1, 3):
            d.point([(ox + px + tx + 1, py)], fill=C["mud_dk"])
    # 6 a tuft of fluffy gray fur
    ox = 6 * S
    for cx, cy, r in [(12, 16, 7), (19, 13, 7), (20, 20, 6), (13, 21, 5), (24, 16, 5)]:
        d.ellipse([ox + cx - r, cy - r, ox + cx + r, cy + r], fill=(150, 152, 160))
    for cx, cy, r in [(13, 14, 3), (19, 12, 3), (21, 19, 2)]:
        d.ellipse([ox + cx - r, cy - r, ox + cx + r, cy + r], fill=(205, 207, 214))
    d.line([ox + 6, 16, ox + 2, 14], fill=(150, 152, 160), width=2)
    d.line([ox + 28, 18, ox + 30, 21], fill=(150, 152, 160), width=2)
    # 7 a gray toy mouse with a pink ear and a curly tail
    ox = 7 * S
    d.ellipse([ox + 6, 12, ox + 24, 24], fill=(170, 170, 178), outline=ol)
    d.ellipse([ox + 16, 8, ox + 23, 15], fill=(240, 150, 170), outline=ol)
    d.ellipse([ox + 21, 16, ox + 23, 18], fill=ol)
    d.ellipse([ox + 24, 18, ox + 27, 21], fill=(240, 150, 170))
    d.arc([ox + 0, 14, ox + 10, 26], 90, 270, fill=ol, width=2)
    # 8 a feather toy: a teal feather on a little stick with a bell
    ox = 8 * S
    d.line([ox + 6, 28, ox + 16, 16], fill=(140, 100, 60), width=2)
    d.polygon([(ox + 14, 18), (ox + 18, 8), (ox + 26, 3), (ox + 24, 12), (ox + 17, 20)], fill=(60, 170, 170), outline=ol)
    d.line([ox + 15, 19, ox + 25, 4], fill=(220, 245, 240))
    d.ellipse([ox + 3, 26, ox + 8, 31], fill=(240, 200, 60), outline=ol)
    # 9 a ball of red yarn with a loose strand
    ox = 9 * S
    d.ellipse([ox + 7, 7, ox + 25, 25], fill=(210, 60, 70), outline=ol)
    for a in (0, 1, 2):
        d.arc([ox + 9 + a * 2, 9, ox + 23 - a * 2, 23], 200 + a * 20, 340 + a * 10, fill=(240, 120, 120))
    d.line([ox + 10, 21, ox + 4, 26, ox + 8, 29, ox + 2, 31], fill=(210, 60, 70), width=2)
    save(x2(img), "sprites", "items.png")


def icons():
    for size, name in [(192, "icon-192.png"), (512, "icon-512.png"), (180, "apple-touch-icon.png")]:
        img = Image.new("RGBA", (size, size), C["grass"] + (255,))
        d = ImageDraw.Draw(img)
        s = size / 32
        R = lambda a, b, c, e, col: d.rectangle([a * s, b * s, c * s, e * s], fill=col)
        R(9, 7, 23, 24, C["lilly"]); R(6, 8, 10, 20, C["lilly_dk"]); R(22, 8, 26, 20, C["lilly_dk"])
        R(12, 12, 13, 13, C["black"]); R(19, 12, 20, 13, C["black"])
        R(13, 16, 19, 21, C["lilly_lt"]); R(14, 16, 18, 18, C["nose"])
        R(15, 21, 17, 24, (230, 110, 130))
        R(9, 25, 23, 26, (200, 40, 40))
        save(img.convert("RGB"), "..", "icons", name)


if __name__ == "__main__":
    make_tileset()
    # people: detailed sprites described in tools/art/people.py
    from people import PEOPLE, person_sheet
    for key, look in PEOPLE.items():
        save(person_sheet(look), "sprites", f"{key}.png")
    dog_sheet()
    cat_sheet()
    cat_sheet("cubby", C["cubby"], C["cubby_dk"], C["cubby"], C["cubby_eye"], tabby=True, white=C["cubby_white"])
    save(props.goat_sheet(), "sprites", "goat.png")
    save(props.gate_sheet(), "sprites", "gate.png")  # yard gates swinging open (played by the World scene)
    save(props.gate_side_sheet(), "sprites", "gate_side.png")
    save(props.horse_sheet(), "sprites", "horse.png")
    save(props.horse_sheet(coat=(232, 226, 214), mane=(170, 160, 150), socks=False), "sprites", "horse2.png")
    items()
    icons()
