"""3/4-view house tiles, outdoor tiles and the family home facade.

The family home is drawn from the street photo (two-story craftsman: tan siding, gray roof,
white trim, two front gables, a covered porch with columns on the left and a white garage door on
the right). Only this drawing goes in the repo; the photo stays private.
"""
from __future__ import annotations

import random

from PIL import Image, ImageDraw

from tile_names import HOME_H, HOME_W

T = 32
WHITE = (240, 240, 232)
TRIM = (232, 230, 220)
GLASS = (70, 90, 110)
GLASS_LT = (150, 180, 200)
ROOF = {"tan": (92, 98, 112), "blue": (86, 92, 104), "gray": (100, 104, 112), "sage": (80, 88, 98), "cream": (96, 96, 106)}
WALL = {"tan": (190, 176, 144), "blue": (140, 156, 178), "gray": (184, 186, 184), "sage": (112, 132, 122), "cream": (222, 212, 186)}


def dk(c, k=0.78):
    return tuple(int(v * k) for v in c[:3])


def lt(c, k=1.15):
    return tuple(min(255, int(v * k)) for v in c[:3])


def shingles(d, x0, y0, w, h, base, seed):
    rnd = random.Random(seed)
    d.rectangle([x0, y0, x0 + w - 1, y0 + h - 1], fill=base)
    for yy in range(y0 + 3, y0 + h, 5):
        d.line([x0, yy, x0 + w - 1, yy], fill=dk(base, 0.86))
        off = (yy // 5) % 2 * 4
        for xx in range(x0 + off, x0 + w, 8):
            d.point((xx, yy - 1), fill=dk(base, 0.86))
    for _ in range(w * h // 60):
        d.point((x0 + rnd.randrange(w), y0 + rnd.randrange(h)), fill=lt(base, 1.1))


def siding(d, x0, y0, w, h, base):
    d.rectangle([x0, y0, x0 + w - 1, y0 + h - 1], fill=base)
    for yy in range(y0 + 3, y0 + h, 4):
        d.line([x0, yy, x0 + w - 1, yy], fill=dk(base, 0.9))


def window(d, x, y, w, h, panes=2):
    d.rectangle([x - 1, y - 1, x + w, y + h], fill=TRIM)
    d.rectangle([x, y, x + w - 1, y + h - 1], fill=GLASS)
    d.line([x + 1, y + 1, x + 1, y + h // 2], fill=GLASS_LT)
    if panes == 2:
        d.line([x + w // 2, y, x + w // 2, y + h - 1], fill=TRIM)
    d.line([x, y + h // 2, x + w - 1, y + h // 2], fill=TRIM)
    d.rectangle([x - 2, y + h, x + w + 1, y + h + 1], fill=TRIM)


def outdoor_tile(name: str, C: dict) -> Image.Image:
    img = Image.new("RGBA", (T, T), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    rnd = random.Random(hash(name) & 0xFFFF)
    if name == "field":  # dry summer field grass
        d.rectangle([0, 0, T - 1, T - 1], fill=(196, 176, 102))
        for _ in range(40):
            x, y = rnd.randrange(T), rnd.randrange(2, T)
            d.line([x, y, x + rnd.choice((-1, 0, 1)), y - 2], fill=rnd.choice([(168, 148, 80), (220, 200, 130), (150, 150, 70)]))
    elif name == "trail":
        d.rectangle([0, 0, T - 1, T - 1], fill=(178, 140, 96))
        for _ in range(30):
            d.point((rnd.randrange(T), rnd.randrange(T)), fill=rnd.choice([(150, 116, 80), (200, 166, 120)]))
    elif name in ("court", "court_line"):
        d.rectangle([0, 0, T - 1, T - 1], fill=(120, 124, 128))
        for _ in range(16):
            d.point((rnd.randrange(T), rnd.randrange(T)), fill=(108, 112, 116))
        if name == "court_line":
            d.rectangle([0, 14, T - 1, 16], fill=WHITE)
    elif name == "hoop":
        d.rectangle([0, 0, T - 1, T - 1], fill=(120, 124, 128))
        d.ellipse([9, 26, 23, 31], fill=(90, 92, 96))
        d.rectangle([14, 8, 17, 28], fill=(60, 60, 66))
        d.rectangle([4, 0, 27, 12], fill=WHITE)
        d.rectangle([4, 0, 27, 12], outline=(60, 60, 66))
        d.rectangle([11, 4, 20, 10], outline=(220, 80, 60))
        d.ellipse([10, 11, 21, 15], outline=(230, 110, 40))
    elif name == "creek_bank":
        d.rectangle([0, 0, T - 1, T - 1], fill=(150, 130, 96))
        for _ in range(10):
            x, y = rnd.randrange(T - 3), rnd.randrange(T - 3)
            d.ellipse([x, y, x + 3, y + 2], fill=rnd.choice([(170, 170, 165), (130, 130, 128)]))
    return img


def house_tile(style: str, part: str) -> Image.Image:
    img = Image.new("RGBA", (T, T), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    roof, wall = ROOF[style], WALL[style]
    seed = hash((style, part)) & 0xFFFF
    if part == "roof_top":
        shingles(d, 0, 0, T, T, roof, seed)
        d.rectangle([0, 0, T - 1, 3], fill=lt(roof, 1.25))  # ridge cap catching the light
    elif part == "roof":
        shingles(d, 0, 0, T, T, roof, seed)
    elif part == "roof_eave":
        shingles(d, 0, 0, T, 24, roof, seed)
        d.rectangle([0, 22, T - 1, 25], fill=TRIM)  # fascia board
        siding(d, 0, 26, T, 6, wall)
        d.rectangle([0, 26, T - 1, 27], fill=dk(wall, 0.6))  # eave shadow
    elif part in ("wall", "wall_win"):
        siding(d, 0, 0, T, T, wall)
        if part == "wall_win":
            window(d, 9, 7, 14, 16)
    elif part == "door":
        siding(d, 0, 0, T, T, wall)
        d.rectangle([9, 5, 23, T - 1], fill=TRIM)
        d.rectangle([11, 7, 21, T - 1], fill=dk(wall, 0.55))
        d.rectangle([13, 9, 19, 14], fill=GLASS_LT)
        d.point((19, 21), fill=(230, 200, 80))
        d.rectangle([0, T - 2, T - 1, T - 1], fill=dk(wall, 0.7))
    elif part == "garage":
        siding(d, 0, 0, T, T, wall)
        d.rectangle([0, 4, T - 1, T - 1], fill=TRIM)
        for yy in range(8, T, 6):
            d.line([0, yy, T - 1, yy], fill=(200, 200, 196))
    return img


def home_facade() -> Image.Image:
    """The family home, HOME_W x HOME_H tiles, from the street photo."""
    Wp, Hp = HOME_W * T, HOME_H * T
    img = Image.new("RGBA", (Wp, Hp), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    roof, wall = (88, 94, 108), (186, 172, 138)
    # main roof seen from above (back slope), ridge, then the front
    shingles(d, 0, 0, Wp, 70, roof, 11)
    d.rectangle([0, 0, Wp - 1, 4], fill=lt(roof, 1.25))
    # second-floor wall
    siding(d, 8, 70, Wp - 16, 56, wall)
    # two front gables over the upper windows
    d.rectangle([4, 66, Wp - 5, 69], fill=TRIM)
    for gx, gw, top in ((60, 70, 40), (136, 76, 36)):
        base = 96
        cx = gx + gw // 2
        for yy in range(top, base):  # siding inside the triangle only
            half = (yy - top) * (gw // 2) / (base - top)
            col = dk(wall, 0.9) if (yy - top) % 4 == 3 else wall
            d.line([cx - half, yy, cx + half, yy], fill=col)
        d.line([(gx - 6, base + 3), (cx, top - 5), (gx + gw + 6, base + 3)], fill=dk(roof, 0.8), width=5)
        d.line([(gx, base), (cx, top), (gx + gw, base)], fill=TRIM, width=2)
        d.rectangle([cx - 4, top + 18, cx + 3, top + 23], fill=dk(wall, 0.8))  # vent
    window(d, 75, 100, 40, 20, panes=3)
    window(d, 156, 100, 36, 20, panes=2)
    # porch roof (left) and garage eave (right) between the floors
    shingles(d, 0, 124, 120, 14, roof, 12)
    shingles(d, 116, 124, Wp - 116, 10, roof, 13)
    d.rectangle([0, 136, 120, 138], fill=TRIM)
    d.rectangle([116, 132, Wp - 1, 134], fill=TRIM)
    # ground floor: porch on the left, garage on the right
    siding(d, 8, 139, 108, Hp - 139, wall)
    siding(d, 116, 135, Wp - 124, Hp - 135, wall)
    d.rectangle([8, 139, 116, 146], fill=dk(wall, 0.65))  # porch shade
    window(d, 30, 150, 30, 22, panes=3)
    d.rectangle([72, 148, 92, Hp - 1], fill=TRIM)  # front door
    d.rectangle([74, 150, 90, Hp - 1], fill=(120, 96, 70))
    d.rectangle([77, 153, 87, 160], fill=GLASS_LT)
    d.point((88, 172), fill=(230, 200, 80))
    for cx in (10, 100):  # tapered craftsman columns on stone bases
        d.rectangle([cx, 140, cx + 7, 172], fill=TRIM)
        d.rectangle([cx - 2, 172, cx + 9, Hp - 1], fill=(150, 140, 128))
        d.line([cx - 2, 180, cx + 9, 180], fill=(120, 112, 100))
    d.rectangle([128, 142, Wp - 18, Hp - 1], fill=TRIM)  # garage door
    for yy in range(148, Hp, 9):
        d.line([128, yy, Wp - 18, yy], fill=(206, 206, 200))
    d.rectangle([118, 152, 122, 158], fill=(250, 230, 150))  # porch light by the garage
    d.rectangle([0, Hp - 3, Wp - 1, Hp - 1], fill=dk(wall, 0.6))
    # dark outline around the roof edges
    d.line([(0, 0), (0, 70)], fill=dk(roof, 0.6), width=2)
    d.line([(Wp - 1, 0), (Wp - 1, 70)], fill=dk(roof, 0.6), width=2)
    return img


def court_picture() -> Image.Image:
    """The half court from the satellite view, at full 64-px detail (COURT_W x COURT_H tiles).

    One hoop at the top, the key and free-throw circle below it, a low curb on three sides,
    a bench in the corner, and the open side at the bottom where the path comes in.
    """
    from tile_names import COURT_H, COURT_W

    S = 64
    Wp, Hp = COURT_W * S, COURT_H * S
    img = Image.new("RGBA", (Wp, Hp), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    rnd = random.Random(5)
    pave, pave_dk, line = (122, 126, 130), (108, 112, 116), (238, 238, 232)
    d.rectangle([0, 0, Wp - 1, Hp - 1], fill=pave)
    for _ in range(900):
        x, y = rnd.randrange(Wp), rnd.randrange(Hp)
        d.point((x, y), fill=rnd.choice([pave_dk, (134, 138, 142)]))
    for _ in range(6):  # cracks
        x, y = rnd.randrange(40, Wp - 40), rnd.randrange(40, Hp - 40)
        d.line([(x, y), (x + rnd.randint(-30, 30), y + rnd.randint(10, 40))], fill=pave_dk)
    # low concrete curb around the top, left and right
    curb, curb_dk = (176, 174, 168), (90, 90, 94)
    d.rectangle([0, 0, Wp - 1, 13], fill=curb); d.rectangle([0, 14, Wp - 1, 17], fill=curb_dk)
    d.rectangle([0, 0, 13, Hp - 1], fill=curb); d.rectangle([14, 18, 17, Hp - 1], fill=curb_dk)
    d.rectangle([Wp - 14, 0, Wp - 1, Hp - 1], fill=curb); d.rectangle([Wp - 18, 18, Wp - 15, Hp - 1], fill=(140, 140, 142))
    cx = Wp // 2
    # key (the painted lane), free-throw circle and three-point arc
    d.rectangle([cx - 56, 40, cx + 56, 210], outline=line, width=4)
    d.arc([cx - 56, 154, cx + 56, 266], 0, 180, fill=line, width=4)
    d.arc([cx - 56, 154, cx + 56, 266], 180, 360, fill=(170, 172, 172), width=2)
    d.arc([cx - 160, -110, cx + 160, 290], 0, 180, fill=line, width=4)
    d.line([(cx - 160, 18), (cx - 160, 90)], fill=line, width=4)
    d.line([(cx + 159, 18), (cx + 159, 90)], fill=line, width=4)
    # hoop: pole, backboard, rim and net
    d.ellipse([cx - 14, 26, cx + 14, 36], fill=(80, 82, 86))
    d.rectangle([cx - 4, 14, cx + 3, 32], fill=(60, 62, 68))
    d.rectangle([cx - 34, 10, cx + 33, 24], fill=WHITE, outline=(60, 62, 68))
    d.rectangle([cx - 12, 13, cx + 11, 21], outline=(220, 70, 50), width=2)
    d.ellipse([cx - 14, 26, cx + 13, 40], outline=(236, 110, 40), width=3)
    for x in range(cx - 10, cx + 11, 5):
        d.line([(x, 38), (x + 2, 48)], fill=(240, 240, 240))
    # dark railing fence around the back half (top and the upper half of both sides)
    rail, post = (44, 46, 52), (30, 32, 36)
    for y in (4, 9):
        d.line([(4, y), (Wp - 5, y)], fill=rail, width=2)
    for x in (4, Wp - 6):
        for xx in (x, x + 1):
            d.line([(xx, 4), (xx, Hp // 2)], fill=rail)
        d.line([(x + 4, 4), (x + 4, Hp // 2)], fill=rail)
    for x in range(4, Wp - 4, 16):
        d.rectangle([x, 0, x + 2, 12], fill=post)
    for y in range(4, Hp // 2 + 1, 16):
        d.rectangle([2, y, 8, y + 2], fill=post); d.rectangle([Wp - 9, y, Wp - 3, y + 2], fill=post)
    # bench in the top-left corner
    d.rectangle([30, 26, 96, 40], fill=(150, 96, 60))
    for yy in (30, 35):
        d.line([(30, yy), (96, yy)], fill=(110, 70, 44))
    d.rectangle([34, 40, 38, 48], fill=(70, 70, 74)); d.rectangle([88, 40, 92, 48], fill=(70, 70, 74))
    # a basketball left by the bench
    d.ellipse([104, 40, 120, 56], fill=(226, 120, 40), outline=(120, 60, 20))
    d.line([(112, 40), (112, 56)], fill=(120, 60, 20)); d.arc([100, 40, 116, 56], 300, 60, fill=(120, 60, 20))
    return img


def slope_tile() -> Image.Image:
    """The asphalt path that runs downhill from the court to the street (64 px).

    Shading gets darker toward the bottom and faint chevrons point down the slope."""
    S = 64
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    rnd = random.Random(9)
    for y in range(S):
        v = int(132 - y * 0.35)
        d.line([(0, y), (S - 1, y)], fill=(v, v + 3, v + 6))
    for _ in range(120):
        d.point((rnd.randrange(S), rnd.randrange(S)), fill=(104, 108, 112))
    for cy in (14, 40):
        d.line([(22, cy), (32, cy + 8), (42, cy)], fill=(150, 154, 158), width=2)
    d.line([(0, 0), (0, S - 1)], fill=(96, 98, 100), width=2)  # curb edges
    d.line([(S - 1, 0), (S - 1, S - 1)], fill=(160, 160, 156), width=2)
    return img


# ---------------------------------------------------------------- neighbor houses
# Colors matched by eye to the street photo of the row (the photo stays private).
PIC_COLORS = {
    "nb1": dict(wall=(196, 188, 170), gable=(214, 204, 180), shutters=(124, 88, 60), batten=True, porch_gable=True),
    "nb2": dict(wall=(146, 158, 174), gable=(222, 212, 186), front=(222, 212, 186), batten=True, porch_gable=True),
    "nb3": dict(wall=(122, 142, 128), gable=(196, 200, 182), porch_gable=True),
    "nb4": dict(wall=(200, 186, 150), gable=(214, 200, 166), shutters=(96, 104, 96)),
    "nb5": dict(wall=(200, 202, 198), gable=(226, 222, 210), batten=True),
    "up1": dict(wall=(206, 194, 166), gable=(222, 212, 186), deck=True),
    "up2": dict(wall=(138, 150, 162), gable=(214, 206, 184)),
    "up3": dict(wall=(170, 176, 150), gable=(206, 204, 180), deck=True),
    "sr1": dict(wall=(190, 178, 150), gable=(214, 204, 178)),
    "sl1": dict(wall=(156, 168, 176), gable=(220, 214, 196)),
    "sr2": dict(wall=(128, 146, 132), gable=(204, 204, 184), shutters=(80, 92, 84)),
    "sl2": dict(wall=(204, 196, 176), gable=(222, 214, 192), shutters=(124, 88, 60)),
    "sr3": dict(wall=(150, 160, 176), gable=(226, 218, 198)),
    "sl3": dict(wall=(196, 184, 154), gable=(214, 204, 178)),
    "ellie": dict(wall=(166, 174, 186), gable=(166, 174, 186), shutters=(58, 62, 70), batten=True),
}
HOUSE_ROOF = (90, 96, 108)
STONE = (150, 140, 128)


def _gable(d, cx, gw, top, base, fill, roof, batten=False):
    """A front-facing gable: siding in the triangle, a thick roof edge and white trim."""
    for yy in range(top, base):
        half = (yy - top) * (gw / 2) / (base - top)
        col = dk(fill, 0.9) if (yy - top) % 4 == 3 and not batten else fill
        d.line([cx - half, yy, cx + half, yy], fill=col)
    if batten:  # board and batten: vertical strips
        for xx in range(int(cx - gw / 2) + 3, int(cx + gw / 2), 5):
            for yy in range(top, base):
                half = (yy - top) * (gw / 2) / (base - top)
                if abs(xx - cx) < half - 1:
                    d.point((xx, yy), fill=dk(fill, 0.86))
    d.line([(cx - gw / 2 - 6, base + 3), (cx, top - 5), (cx + gw / 2 + 6, base + 3)], fill=dk(roof, 0.8), width=5)
    d.line([(cx - gw / 2, base), (cx, top), (cx + gw / 2, base)], fill=TRIM, width=2)


def _shuttered(d, x, y, w, h, panes, shutters):
    window(d, x, y, w, h, panes)
    if shutters:
        d.rectangle([x - 7, y - 1, x - 3, y + h], fill=shutters)
        d.rectangle([x + w + 2, y - 1, x + w + 6, y + h], fill=shutters)
        for yy in range(y + 1, y + h, 3):
            d.line([x - 6, yy, x - 4, yy], fill=dk(shutters, 0.8))
            d.line([x + w + 3, yy, x + w + 5, yy], fill=dk(shutters, 0.8))


def _column(d, cx, top, bottom):
    """Tapered craftsman column on a stone base."""
    d.polygon([(cx + 1, top), (cx + 6, top), (cx + 8, bottom - 20), (cx - 1, bottom - 20)], fill=TRIM)
    d.rectangle([cx - 3, bottom - 20, cx + 10, bottom], fill=STONE)
    d.line([cx - 3, bottom - 12, cx + 10, bottom - 12], fill=dk(STONE, 0.8))
    d.line([cx + 3, bottom - 20, cx + 3, bottom - 12], fill=dk(STONE, 0.8))


def front_house(key: str) -> Image.Image:
    """A neighbor's two-story craftsman seen from the street (porch, front door, garage)."""
    from tile_names import HOUSE_PICS, pic_layout

    v, c = HOUSE_PICS[key], PIC_COLORS[key]
    w = v["w"]
    Wp, Hp = w * T, v["h"] * T
    img = Image.new("RGBA", (Wp, Hp), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    roof, wall = HOUSE_ROOF, c["wall"]
    front = c.get("front", wall)  # some houses have a different color on the street side
    lay = pic_layout(key)
    mirror = v.get("porch") == "right"
    door_c = (w - 1 - lay["door"]) if mirror else lay["door"]   # draw porch-left, mirror at the end
    gar = sorted((w - 1 - g) for g in lay["garage"]) if mirror else lay["garage"]
    gx0, gx1 = gar[0] * T + 4, (gar[-1] + 1) * T - 8
    px1 = gx0 - 6  # porch spans from the left edge to the garage
    # roof seen from above, with a hip at each end
    shingles(d, 0, 0, Wp, 70, roof, hash(key) & 0xFF)
    d.rectangle([0, 0, Wp - 1, 4], fill=lt(roof, 1.25))
    d.polygon([(0, 4), (14, 4), (0, 40)], fill=dk(roof, 0.88))
    d.polygon([(Wp - 1, 4), (Wp - 15, 4), (Wp - 1, 40)], fill=dk(roof, 0.8))
    # second floor
    siding(d, 6, 70, Wp - 12, 56, front)
    d.rectangle([2, 66, Wp - 3, 69], fill=TRIM)
    gcx, ggw = (gx0 + gx1) / 2, gx1 - gx0 + 14
    _gable(d, gcx, ggw, 38, 96, c["gable"], roof, c.get("batten"))
    d.rectangle([gcx - 4, 56, gcx + 3, 61], fill=dk(c["gable"], 0.8))  # attic vent
    _shuttered(d, int(gcx - 18), 100, 36, 20, 3, c.get("shutters"))
    _shuttered(d, max(12, px1 // 2 - 11), 100, 22, 20, 2, c.get("shutters"))
    # porch roof and garage eave between the floors
    shingles(d, 0, 124, px1 + 4, 14, roof, 3)
    shingles(d, px1, 124, Wp - px1, 10, roof, 4)
    d.rectangle([0, 136, px1 + 4, 138], fill=TRIM)
    d.rectangle([px1, 132, Wp - 1, 134], fill=TRIM)
    if c.get("porch_gable"):
        pcx = (px1 + 6) / 2 + 2
        _gable(d, pcx, px1 - 8, 112, 137, c["gable"], roof, c.get("batten"))
    # ground floor
    siding(d, 6, 139, px1 - 2, Hp - 139, front)
    siding(d, px1 + 2, 135, Wp - px1 - 8, Hp - 135, front)
    d.rectangle([6, 139, px1 + 2, 145], fill=dk(front, 0.62))  # porch shade
    dx = door_c * T + 8
    d.rectangle([dx, 148, dx + 17, Hp - 1], fill=TRIM)  # front door
    d.rectangle([dx + 2, 150, dx + 15, Hp - 1], fill=c.get("door", (110, 84, 62)))
    d.rectangle([dx + 5, 153, dx + 12, 159], fill=GLASS_LT)
    d.point((dx + 13, 172), fill=(230, 200, 80))
    win_x = 14 if dx > 40 else dx + 26
    if win_x + 22 < px1 - 10:
        window(d, win_x, 152, 22, 20, panes=2)
    _column(d, 4, 140, Hp - 1)
    _column(d, px1 - 10, 140, Hp - 1)
    d.rectangle([gx0, 142, gx1, Hp - 1], fill=TRIM)  # garage door with panels
    for yy in range(148, Hp, 9):
        d.line([gx0, yy, gx1, yy], fill=(206, 206, 200))
    for xx in range(gx0 + 12, gx1, 14):
        d.line([xx, 143, xx, Hp - 2], fill=(222, 222, 216))
    d.rectangle([gx0 + 4, 145, gx1 - 4, 149], fill=GLASS)  # little windows along the top
    d.rectangle([gx1 + 2, 150, gx1 + 5, 156], fill=(250, 230, 150))  # porch light
    d.rectangle([0, Hp - 3, Wp - 1, Hp - 1], fill=dk(front, 0.6))
    d.line([(0, 0), (0, 70)], fill=dk(roof, 0.6), width=2)
    d.line([(Wp - 1, 0), (Wp - 1, 70)], fill=dk(roof, 0.6), width=2)
    if mirror:
        from PIL import ImageOps
        img = ImageOps.mirror(img)
    return img


def _back_wall(d, x0, x1, top, bottom, c, slider_x, deck, seed):
    """The back (or side) of a two-story house: windows, a sliding door, an AC unit, a patio."""
    wall = c["wall"]
    siding(d, x0, top, x1 - x0, bottom - top, wall)
    d.rectangle([x0, top, x1 - 1, top + 3], fill=dk(wall, 0.6))  # eave shadow
    mid = (top + bottom) // 2 - 4
    d.rectangle([x0, mid, x1 - 1, mid + 2], fill=TRIM)  # band between the floors
    rnd = random.Random(seed)
    xs = list(range(x0 + 14, x1 - 30, 46))
    for wx in xs:  # upstairs windows
        window(d, wx, top + 12, rnd.choice((20, 26)), 18, panes=2)
    if slider_x is not None:  # sliding glass door to the yard
        d.rectangle([slider_x - 1, mid + 10, slider_x + 34, bottom - 6], fill=TRIM)
        d.rectangle([slider_x + 1, mid + 12, slider_x + 32, bottom - 6], fill=GLASS)
        d.line([slider_x + 16, mid + 12, slider_x + 16, bottom - 6], fill=TRIM)
        d.line([slider_x + 3, mid + 14, slider_x + 3, bottom - 12], fill=GLASS_LT)
        lw = x1 - 36 if slider_x < (x0 + x1) // 2 else x0 + 12
        window(d, lw, mid + 14, 24, 18, panes=2)
        ac = x0 + 6 if slider_x > (x0 + x1) // 2 else x1 - 22  # AC unit
        d.rectangle([ac, bottom - 18, ac + 14, bottom - 6], fill=(170, 172, 170))
        for yy in range(bottom - 16, bottom - 7, 2):
            d.line([ac + 2, yy, ac + 12, yy], fill=(130, 132, 130))
    if deck:  # wooden deck with a railing
        d.rectangle([x0 - 2, bottom - 8, x1 + 1, bottom - 1], fill=(150, 108, 72))
        for xx in range(x0, x1, 6):
            d.line([xx, bottom - 8, xx, bottom - 1], fill=(124, 86, 56))
        d.line([x0 - 2, bottom - 16, x1 + 1, bottom - 16], fill=(170, 126, 86), width=2)
        for xx in range(x0, x1, 10):
            d.line([xx, bottom - 16, xx, bottom - 8], fill=(170, 126, 86))
    else:  # concrete patio
        d.rectangle([x0 - 2, bottom - 6, x1 + 1, bottom - 1], fill=(184, 182, 174))
        d.line([x0 - 2, bottom - 6, x1 + 1, bottom - 6], fill=(150, 148, 142))


def up_house(key: str) -> Image.Image:
    """A house across the street, front door on the far (top) side: its roof and back wall show.

    The front gables poke up over the ridge so the street side still reads as the front.
    """
    from tile_names import HOUSE_PICS, pic_layout

    v, c = HOUSE_PICS[key], PIC_COLORS[key]
    Wp, Hp = v["w"] * T, v["h"] * T
    img = Image.new("RGBA", (Wp, Hp), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    roof = HOUSE_ROOF
    lay = pic_layout(key)
    # front gables seen from behind, peeking over the ridge (garage gable is the big one)
    gcx = (lay["garage"][0] + lay["garage"][-1] + 1) * T / 2
    pcx = lay["door"] * T + T / 2
    for cx, gw, top in ((gcx, 70, 0), (pcx, 46, 6)):
        d.polygon([(cx - gw / 2, 22), (cx, top), (cx + gw / 2, 22)], fill=dk(roof, 0.92))
        d.line([(cx - gw / 2, 22), (cx, top), (cx + gw / 2, 22)], fill=lt(roof, 1.25), width=2)
    shingles(d, 0, 20, Wp, 62, roof, hash(key) & 0xFF)
    d.rectangle([0, 20, Wp - 1, 23], fill=lt(roof, 1.25))  # ridge
    d.polygon([(0, 23), (16, 23), (0, 60)], fill=dk(roof, 0.88))
    d.polygon([(Wp - 1, 23), (Wp - 17, 23), (Wp - 1, 60)], fill=dk(roof, 0.8))
    d.rectangle([2, 80, Wp - 3, 83], fill=TRIM)
    slider = (Wp // 2 - 50) if lay["door"] < v["w"] // 2 else (Wp // 2 + 16)
    _back_wall(d, 6, Wp - 6, 84, Hp, c, slider, c.get("deck"), hash(key) & 0xFFF)
    d.line([(0, 20), (0, 82)], fill=dk(roof, 0.6), width=2)
    d.line([(Wp - 1, 20), (Wp - 1, 82)], fill=dk(roof, 0.6), width=2)
    return img


def side_house(key: str) -> Image.Image:
    """A house whose front looks sideways: its long side wall shows, with the porch at the street end."""
    from tile_names import HOUSE_PICS

    v, c = HOUSE_PICS[key], PIC_COLORS[key]
    Wp, Hp = v["w"] * T, v["h"] * T
    img = Image.new("RGBA", (Wp, Hp), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    roof = HOUSE_ROOF
    # drawn facing right (street to the right), mirrored for "left"
    shingles(d, 0, 0, Wp - 20, 80, roof, hash(key) & 0xFF)
    d.rectangle([0, 0, Wp - 21, 4], fill=lt(roof, 1.25))
    # the gable end at the back of the house (left), seen side-on
    d.polygon([(0, 4), (18, 4), (0, 44)], fill=dk(roof, 0.88))
    d.rectangle([0, 78, Wp - 21, 81], fill=TRIM)
    _back_wall(d, 6, Wp - 26, 82, Hp, c, None, False, hash(key) & 0xFFF)
    # downstairs side windows (layout varies house to house) and the AC unit
    rnd = random.Random(key)
    for wx in rnd.choice(((40, 104), (56, 120), (36, 80, 132))):
        _shuttered(d, wx, 150, 22, 18, 2, c.get("shutters"))
    d.rectangle([12, Hp - 18, 26, Hp - 6], fill=(170, 172, 170))
    # front end: the porch roof and a column stick out toward the street
    shingles(d, Wp - 34, 100, 34, 40, roof, 9)
    d.rectangle([Wp - 34, 138, Wp - 1, 141], fill=TRIM)
    d.rectangle([Wp - 26, 142, Wp - 2, Hp - 1], fill=dk(c["wall"], 0.62))  # shade under the porch
    _column(d, Wp - 12, 142, Hp - 1)
    d.rectangle([Wp - 24, 148, Wp - 18, Hp - 1], fill=TRIM)  # edge of the front door frame
    d.rectangle([Wp - 34, 66, Wp - 21, 100], fill=c["gable"])  # front wall corner
    d.line([(Wp - 21, 0), (Wp - 21, 100)], fill=dk(roof, 0.6), width=2)
    if v["face"] == "left":
        from PIL import ImageOps
        img = ImageOps.mirror(img)
    return img


def ellie_house(key: str = "ellie") -> Image.Image:
    """Ellie's corner house, from the family's photos: its tall side gable faces the family's street.

    Gray-blue siding, one big window up high and a small one below, the porch with tapered columns at
    the corner (street end, right), and a slice of the board-and-batten front with a dark shutter.
    """
    from tile_names import HOUSE_PICS

    v, c = HOUSE_PICS[key], PIC_COLORS[key]
    Wp, Hp = v["w"] * T, v["h"] * T
    img = Image.new("RGBA", (Wp, Hp), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    roof, wall = HOUSE_ROOF, c["wall"]
    x0, x1 = 6, Wp - 34  # the side wall
    shingles(d, 0, 0, Wp - 20, 70, roof, 31)
    d.rectangle([0, 0, Wp - 21, 4], fill=lt(roof, 1.25))
    # the tall gable end: siding up to the peak, edged by the roof
    peak = ((x0 + x1) // 2, 14)
    siding(d, x0, 70, x1 - x0, Hp - 70, wall)
    d.polygon([(x0, 74), peak, (x1, 74)], fill=wall)
    for yy in range(18, 74, 4):
        half = (yy - peak[1]) * (x1 - x0) / 2 / (74 - peak[1])
        d.line([(peak[0] - half, yy), (peak[0] + half, yy)], fill=dk(wall, 0.9))
    d.line([(x0 - 6, 80), (peak[0], peak[1] - 6), (x1 + 6, 80)], fill=dk(roof, 0.8), width=5)
    d.line([(x0, 76), peak, (x1, 76)], fill=TRIM, width=2)
    window(d, peak[0] + 4, 86, 26, 22, panes=1)  # the big upstairs window
    window(d, peak[0] + 14, 146, 16, 20, panes=2)  # the small downstairs window
    d.rectangle([peak[0] - 34, 132, peak[0] - 30, 136], fill=(60, 60, 64))  # wall light
    d.rectangle([x0, Hp - 4, x1, Hp - 1], fill=dk(wall, 0.7))  # foundation
    for bx in (x0 + 30, x0 + 70, x0 + 104):  # little shrubs along the wall
        d.ellipse([bx, Hp - 14, bx + 12, Hp - 2], fill=(70, 110, 60))
    # the front corner (board and batten, dark shutter) and the corner porch, toward the street
    fx = x1
    d.rectangle([fx, 60, Wp - 1, 100], fill=c["gable"])
    for xx in range(fx + 3, Wp, 5):
        d.line([xx, 60, xx, 100], fill=dk(c["gable"], 0.86))
    d.rectangle([fx + 4, 70, fx + 8, 90], fill=c["shutters"])
    shingles(d, fx - 10, 98, Wp - fx + 10, 40, roof, 7)
    d.rectangle([fx - 10, 136, Wp - 1, 139], fill=TRIM)
    d.rectangle([fx - 4, 140, Wp - 2, Hp - 1], fill=dk(wall, 0.62))  # shade under the porch
    _column(d, fx - 6, 140, Hp - 1)
    _column(d, Wp - 12, 140, Hp - 1)
    return img


def house_picture(key: str) -> Image.Image:
    from tile_names import HOUSE_PICS

    if key == "ellie":
        return ellie_house(key)
    face = HOUSE_PICS[key]["face"]
    return front_house(key) if face == "down" else up_house(key) if face == "up" else side_house(key)
