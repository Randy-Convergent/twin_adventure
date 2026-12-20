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
