"""The inside of the family's house, drawn in code (no photos).

    python tools/art/house_inside.py

reads content/house.json (where the rooms are) and writes to public/assets/house/:
  rooms.png       floors, walls, doors and window frames. The glass is see-through: the game puts the
                  sky behind it, so the windows go dark at night (src/scenes/house.ts).
  things.png/json every piece of furniture in one picture, and where each one is in it. A thing's
                  frame is drawn standing on its bottom edge, centered on its `at` in house.json.

No readable words, screens that are on, mail, keys or locks: this repo is public.
"""
from __future__ import annotations

import json
import math
import os
import random

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "assets", "house")
T = 64

INK = (43, 38, 48)
WALL = (221, 218, 211)
WALL_DK = (201, 197, 190)
TRIM = (246, 244, 238)
TRIM_DK = (205, 202, 196)
CAP = (120, 116, 124)
WHITE = (240, 238, 232)
WHITE_DK = (203, 200, 196)
METAL = (178, 184, 194)
METAL_DK = (132, 138, 150)
GRANITE = (214, 206, 196)
WOOD = (122, 86, 60)
WOOD_DK = (88, 60, 44)
SOFA = (78, 82, 94)
SOFA_LT = (98, 103, 116)
SOFA_DK = (56, 59, 70)
GREEN = (74, 124, 70)
GREEN_LT = (112, 160, 92)
RED = (190, 52, 56)
BULBS = [(255, 107, 107), (255, 209, 102), (143, 199, 255), (247, 168, 196), (169, 229, 203)]
CLEAR = (0, 0, 0, 0)

THINGS: dict[str, "callable"] = {}


def shade(c, k):
    return tuple(max(0, min(255, round(v * k))) for v in c[:3])


def thing(w, h):
    """Registers a drawing: a w x h picture handed to the function with its pen."""
    def wrap(fn):
        def make():
            img = Image.new("RGBA", (w, h), CLEAR)
            fn(img, ImageDraw.Draw(img), w, h)
            return img
        THINGS[fn.__name__] = make
        return fn
    return wrap


def box(d, x0, y0, x1, y1, top, front, front_h):
    """A piece of furniture seen from above and in front: its top, then its front below."""
    d.rectangle([x0, y0, x1, y1], fill=front, outline=INK, width=2)
    d.rectangle([x0, y0, x1, y1 - front_h], fill=top, outline=INK, width=2)
    d.line([(x0 + 3, y0 + 3), (x1 - 3, y0 + 3)], fill=shade(top, 1.08), width=2)


def panel(d, x0, y0, x1, y1, color=WHITE):
    """A cupboard door or a drawer front."""
    d.rectangle([x0, y0, x1, y1], fill=color, outline=shade(color, 0.72))
    if x1 - x0 > 12 and y1 - y0 > 12:
        d.rectangle([x0 + 4, y0 + 4, x1 - 4, y1 - 4], outline=shade(color, 0.86))


def shadow(img, x0, y0, x1, y1, a=60):
    s = Image.new("RGBA", img.size, CLEAR)
    ImageDraw.Draw(s).ellipse([x0, y0, x1, y1], fill=(0, 0, 0, a))
    img.alpha_composite(s)


def leaves(d, cx, cy, r, rnd, n=26, colors=(GREEN, GREEN_LT, (58, 98, 58))):
    for _ in range(n):
        a, k = rnd.uniform(0, math.tau), rnd.uniform(0, r)
        x, y = cx + math.cos(a) * k, cy + math.sin(a) * k * 0.8
        d.ellipse([x - 5, y - 4, x + 5, y + 4], fill=rnd.choice(colors))


def speckle(img, rect, colors, n, rnd):
    x0, y0, x1, y1 = map(int, rect)
    for _ in range(n):
        x, y = rnd.randint(x0, x1 - 2), rnd.randint(y0, y1 - 2)
        s = rnd.choice((0, 0, 1))
        ImageDraw.Draw(img).rectangle([x, y, x + 1 + s, y + 1], fill=rnd.choice(colors))


# ------------------------------------------------------------------ rooms
def floor_wood(size, rnd):
    img = Image.new("RGB", size)
    d = ImageDraw.Draw(img)
    for col, x in enumerate(range(0, size[0], 21)):  # planks run from the front door to the back
        y = -rnd.randint(0, 200)
        while y < size[1]:
            n = rnd.randint(130, 230)
            c = shade((139, 116, 99), rnd.uniform(0.9, 1.1))
            d.rectangle([x, y, x + 20, y + n], fill=c)
            for _ in range(5):
                gx, gy = x + rnd.randint(3, 17), y + rnd.randint(4, max(5, n - 40))
                d.line([(gx, gy), (gx + rnd.randint(-1, 1), gy + rnd.randint(14, 36))], fill=shade(c, 0.9))
            d.line([(x, y + n), (x + 20, y + n)], fill=shade(c, 0.7))
            y += n
        d.line([(x, 0), (x, size[1])], fill=(108, 89, 76))
    return img


def floor_carpet(size, rnd, color=(190, 180, 167)):
    img = Image.new("RGB", size, color)
    px = img.load()
    for _ in range(size[0] * size[1] // 9):
        x, y = rnd.randrange(size[0]), rnd.randrange(size[1])
        px[x, y] = shade(color, rnd.choice((0.93, 0.96, 1.05)))
    return img


def wall_door(d, cx, foot, w=62, h=112):
    """A closed white door on a wall that faces us."""
    x0, x1, y0 = cx - w // 2, cx + w // 2, foot - h
    d.rectangle([x0 - 8, y0 - 10, x1 + 8, foot], fill=TRIM, outline=TRIM_DK)
    d.rectangle([x0, y0, x1, foot], fill=WHITE, outline=INK)
    panel(d, x0 + 8, y0 + 8, x1 - 8, y0 + 38)
    panel(d, x0 + 8, y0 + 46, cx - 3, foot - 10)
    panel(d, cx + 3, y0 + 46, x1 - 8, foot - 10)
    d.ellipse([x1 - 10, foot - 54, x1 - 3, foot - 47], fill=INK)


def window(img, d, rect, bars):
    x0, y0, x1, y1 = [round(v * T) for v in rect]
    d.rectangle([x0 - 8, y0 - 8, x1 + 8, y1 + 8], fill=TRIM, outline=TRIM_DK, width=2)
    img.paste(CLEAR, (x0, y0, x1, y1))
    for k in range(1, bars):
        x = x0 + (x1 - x0) * k // bars
        d.rectangle([x - 3, y0, x + 3, y1], fill=TRIM, outline=TRIM_DK)
    d.rectangle([x0, y0, x1, y1], outline=INK)


def curtain(d, x0, y0, x1, y1, rnd):
    """Gray curtains with a woodsy pattern."""
    d.rectangle([x0, y0, x1, y1], fill=(120, 120, 122), outline=INK)
    for x in range(x0 + 2, x1 - 1, 6):
        d.line([(x, y0 + 1), (x, y1 - 1)], fill=rnd.choice(((92, 93, 98), (150, 150, 148), (172, 170, 164))), width=3)
        for _ in range(3):
            y = rnd.randint(y0 + 4, y1 - 12)
            d.line([(x, y), (x, y + 8)], fill=(74, 76, 84), width=3)


def rooms(house):
    w, h = house["size"][0] * T, house["size"][1] * T
    rnd = random.Random(7)
    up = house["wall"] * T
    floor = Image.new("L", (w, h), 0)
    fd = ImageDraw.Draw(floor)
    art = Image.new("RGB", (w, h), INK)
    kinds = {"wood": floor_wood((w, h), rnd), "carpet": floor_carpet((w, h), rnd)}
    kinds["stairs"] = kinds["carpet"]
    kinds["carpet_brown"] = floor_carpet((w, h), random.Random(8), (166, 153, 143))
    for f in house["floors"]:
        r = [round(v * T) for v in f["rect"]]
        fd.rectangle([r[0], r[1], r[2] - 1, r[3] - 1], fill=255)
        art.paste(kinds[f["kind"]].crop(r), (r[0], r[1]))
    # wherever a floor ends at the top, a wall stands up from it
    face = Image.new("L", (w, h), 0)
    fp, wp = floor.load(), face.load()
    d = ImageDraw.Draw(art)
    for x in range(w):
        for y in range(1, h):
            if fp[x, y] and not fp[x, y - 1]:
                for k in range(1, up + 1):
                    if fp[x, y - k]:
                        break
                    wp[x, y - k] = 255
                top = y - up
                d.line([(x, top), (x, y - 1)], fill=WALL)
                d.line([(x, top), (x, top + 10)], fill=WALL_DK)
                d.line([(x, y - 13), (x, y - 2)], fill=TRIM)
                d.line([(x, y - 14), (x, y - 14)], fill=TRIM_DK)
                d.line([(x, y - 1), (x, y - 1)], fill=INK)
                for k, a in enumerate((0.78, 0.84, 0.9, 0.95)):  # the wall's shadow on the floor
                    for j in range(4):
                        if fp[x, min(h - 1, y + k * 4 + j)]:
                            art.putpixel((x, y + k * 4 + j), shade(art.getpixel((x, y + k * 4 + j)), a))
    inside = ImageChops.lighter(floor, face)
    cap = ImageChops.subtract(inside.filter(ImageFilter.MaxFilter(25)), inside)
    edge = ImageChops.subtract(inside.filter(ImageFilter.MaxFilter(5)), inside)
    art.paste(CAP, (0, 0), cap)
    art.paste(TRIM, (0, 0), ImageChops.subtract(inside.filter(ImageFilter.MaxFilter(9)), inside))
    art.paste(INK, (0, 0), edge)

    img = art.convert("RGBA")
    d = ImageDraw.Draw(img)
    rects = {f["id"]: [round(v * T) for v in f["rect"]] for f in house["floors"]}
    # a dark border where the carpet meets the wood
    x0, y0, x1, y1 = rects["living"]
    d.rectangle([x1 - 9, y0 + 16, x1 - 1, y1 - 1], fill=(112, 102, 96))
    # the stairs go up to the left: each step a little higher and lighter, with its front edge in shadow
    x0, y0, x1, y1 = rects["stairs"]
    n = 9
    for k in range(n):
        a = x1 - 28 - (k + 1) * (x1 - 28 - x0) // n
        b = x1 - 28 - k * (x1 - 28 - x0) // n
        c = shade((168, 158, 146), 1.16 - k * 0.075)
        d.rectangle([a, y0, b, y1 - 1], fill=c)
        d.rectangle([b - 7, y0, b, y1 - 1], fill=shade(c, 0.72))
        d.line([(b - 8, y0), (b - 8, y1 - 1)], fill=shade(c, 1.12), width=2)
    # doors: the front door's sill at the bottom, and a closed one in the side hall
    fx, fy = house["door"]["x"] * T, house["door"]["y"] * T
    d.rectangle([fx - 46, fy - 2, fx + 46, fy + 12], fill=TRIM, outline=INK, width=2)
    d.rectangle([fx - 34, fy, fx + 34, fy + 9], fill=(188, 160, 118), outline=INK)
    pantry = next(b["rect"] for b in house["blocks"] if b["id"] == "pantry")  # in the wall on our side: only its top shows
    d.rectangle([pantry[0] * T, pantry[1] * T - 1, pantry[2] * T, pantry[1] * T + 11], fill=TRIM, outline=INK, width=2)
    d.rectangle([pantry[0] * T + 6, pantry[1] * T + 1, pantry[2] * T - 6, pantry[1] * T + 8], fill=WHITE, outline=INK)
    x0, y0, x1, y1 = rects["side_hall"]
    wall_door(d, x0 + 160, y0 - 1)
    # the front room: its doorway's white frame, and its window on our side of the room, where only the
    # top of the frame and the dark curtains show
    x0, y0, x1, y1 = rects["front_room_door"]
    d.rectangle([x0 - 2, y1 - 3, x1 + 2, y1 + 8], fill=TRIM, outline=INK, width=2)
    d.rectangle([x0, y0, x0 + 3, y1 - 4], fill=(112, 102, 96))
    x0, y0, x1, y1 = rects["front_room"]
    a, b = round(5.4 * T), round(8.6 * T)
    d.rectangle([a, y1 - 1, b, y1 + 11], fill=TRIM, outline=INK, width=2)
    for x in range(a + 4, b - 6, 8):
        d.ellipse([x, y1 - 1, x + 9, y1 + 8], fill=(86, 84, 90), outline=INK)
    # windows, then what hangs around them
    wins = {v["id"]: v["rect"] for v in house["windows"]}
    for k, bars in (("living_window", 3), ("slider", 2), ("kitchen_window", 1), ("bathroom_window", 1)):
        window(img, d, wins[k], bars)
    for k in ("living_window", "slider"):
        a0, b0, a1, b1 = [round(v * T) for v in wins[k]]
        foot = b1 + (24 if k == "living_window" else -2)
        d.line([(a0 - 26, b0 - 10), (a1 + 26, b0 - 10)], fill=INK, width=4)
        curtain(d, a0 - 20, b0 - 8, a0 + 22, foot, rnd)
        curtain(d, a1 - 22, b0 - 8, a1 + 20, foot, rnd)
    for k in ("kitchen_window", "bathroom_window"):  # white blinds, pulled halfway up
        a0, b0, a1, b1 = [round(v * T) for v in wins[k]]
        for y in range(b0, b0 + (b1 - b0) * 2 // 5, 5):
            d.rectangle([a0 + 1, y, a1 - 1, y + 4], fill=WHITE, outline=WHITE_DK)
    # white cupboards high on the kitchen wall
    ky = rects["kitchen"][1]
    for a, b in ((17.25, 18.6), (20.6, 21.45), (22.75, 23.45)):
        a, b = round(a * T), round(b * T)
        d.rectangle([a - 3, ky - 124, b + 3, ky - 116], fill=TRIM, outline=INK)
        d.rectangle([a, ky - 116, b, ky - 62], fill=WHITE, outline=INK, width=2)
        m = max(1, round((b - a) / 44))
        for k in range(m):
            p0 = a + 3 + k * (b - a - 4) // m
            panel(d, p0, ky - 112, p0 + (b - a - 4) // m - 4, ky - 66)
    a, b = round(21.5 * T), round(22.7 * T)  # the microwave over the stove
    d.rectangle([a, ky - 112, b, ky - 72], fill=METAL, outline=INK, width=2)
    d.rectangle([a + 6, ky - 106, b - 20, ky - 79], fill=(52, 54, 64), outline=METAL_DK)
    d.line([(b - 13, ky - 105), (b - 13, ky - 80)], fill=WHITE, width=3)
    # bathroom: an oval mirror over the sink and two little frames
    bx, by = rects["bathroom"][0], rects["bathroom"][1]
    mx = round(4.5 * T)
    d.ellipse([mx - 24, by - 122, mx + 24, by - 58], fill=(196, 214, 222), outline=METAL_DK, width=3)
    d.line([(mx - 8, by - 78), (mx + 8, by - 104)], fill=(236, 244, 246), width=4)
    # a golden leaf picture between the two big windows
    lx = round(10.9 * T)
    d.rectangle([lx - 18, ky - 112, lx + 18, ky - 52], fill=(92, 74, 44), outline=INK, width=2)
    for k in range(4):
        d.ellipse([lx - 10 + (k % 2) * 8, ky - 106 + k * 12, lx + 2 + (k % 2) * 8, ky - 92 + k * 12], fill=(214, 180, 96))
    # two framed pictures in the side hall
    for k in range(2):
        px = x0 + 34 + k * 40
        d.rectangle([px - 13, by - 100, px + 13, by - 62], fill=(50, 46, 50), outline=INK)
        d.rectangle([px - 9, by - 96, px + 9, by - 66], fill=(232, 226, 208))
        d.ellipse([px - 6, by - 88, px + 6, by - 76], fill=((120, 150, 170), (176, 128, 96))[k])
    return img


# ------------------------------------------------------------------ living room
@thing(100, 170)
def cat_tree(img, d, w, h):
    shadow(img, 4, h - 22, w - 4, h)
    for x, y0 in ((28, 40), (66, 84)):
        d.rectangle([x - 8, y0, x + 8, h - 18], fill=(206, 176, 128), outline=INK, width=2)
        for y in range(y0 + 6, h - 20, 6):
            d.line([(x - 6, y), (x + 6, y - 3)], fill=(172, 138, 92), width=2)
    for x0, x1, y in ((4, 62, 34), (38, 98, 78), (6, 56, 112), (4, 96, h - 24)):
        d.rounded_rectangle([x0, y, x1, y + 15], 6, fill=(72, 74, 84), outline=INK, width=2)
        d.line([(x0 + 6, y + 4), (x1 - 6, y + 4)], fill=(104, 107, 118), width=3)
    d.line([(88, 92), (88, 112)], fill=INK, width=2)
    d.ellipse([81, 110, 95, 124], fill=(224, 86, 140), outline=INK, width=2)


@thing(176, 148)
def fireplace(img, d, w, h):
    # a television, off, over the mantel
    d.rounded_rectangle([26, 0, w - 26, 56], 4, fill=(26, 27, 34), outline=INK, width=3)
    d.polygon([(44, 52), (82, 5), (102, 5), (64, 52)], fill=(40, 43, 54))
    d.rectangle([12, 74, w - 12, h - 8], fill=WHITE, outline=INK, width=2)
    d.rectangle([4, 62, w - 4, 75], fill=TRIM, outline=INK, width=2)
    d.rectangle([40, 88, w - 40, h - 10], fill=(196, 182, 162), outline=INK, width=2)
    d.rectangle([52, 96, w - 52, h - 12], fill=(30, 26, 28), outline=INK, width=2)
    d.rectangle([58, h - 22, w - 58, h - 16], fill=WOOD_DK)
    d.rectangle([4, h - 12, w - 4, h - 1], fill=(170, 158, 142), outline=INK, width=2)


def flames(d, w, h, lean):
    for x, r, t in ((-15, 9, 20), (1, 12, 30), (16, 9, 18)):
        cx, foot = w // 2 + x, h - 19
        d.polygon([(cx - r, foot), (cx + r, foot), (cx + lean * (1 if x else -1), foot - t)], fill=(240, 120, 44))
        d.polygon([(cx - r // 2, foot), (cx + r // 2, foot), (cx, foot - t * 0.55)], fill=(255, 214, 102))


@thing(176, 148)
def fire1(img, d, w, h):
    flames(d, w, h, 4)


@thing(176, 148)
def fire2(img, d, w, h):
    flames(d, w, h, -4)


@thing(176, 148)
def stockings(img, d, w, h):
    for k in range(9):  # greens and little lights along the mantel
        leaves(d, 14 + k * 18, 66, 9, random.Random(k), 9)
    for k in range(10):
        d.ellipse([10 + k * 17, 66, 15 + k * 17, 71], fill=BULBS[k % 5])
    for k, c in enumerate(((190, 52, 56), (60, 122, 84), (190, 52, 56), (60, 122, 84), (90, 116, 176))):
        x = 16 + k * 32 + (k > 1) * 2
        d.polygon([(x, 76), (x + 13, 76), (x + 13, 96), (x + 20, 104), (x + 16, 110), (x + 3, 106), (x, 96)], fill=c, outline=INK)
        d.rectangle([x - 1, 74, x + 14, 81], fill=(250, 246, 238), outline=INK)


@thing(292, 104)
def sofa(img, d, w, h):
    d.rounded_rectangle([2, 4, w - 3, h - 2], 10, fill=SOFA_DK, outline=INK, width=2)
    for k in range(4):  # tall backs, then seats
        x = 8 + k * 69
        d.rounded_rectangle([x, 6, x + 66, 58], 9, fill=SOFA, outline=INK, width=2)
        d.line([(x + 10, 14), (x + 54, 14)], fill=SOFA_LT, width=4)
        d.line([(x + 33, 22), (x + 33, 50)], fill=SOFA_DK, width=2)
        d.rounded_rectangle([x, 52, x + 66, 86], 8, fill=SOFA_LT, outline=INK, width=2)
        d.line([(x + 10, 59), (x + 54, 59)], fill=shade(SOFA_LT, 1.15), width=3)
    d.rounded_rectangle([22, 38, 58, 66], 7, fill=(204, 214, 220), outline=INK, width=2)  # a pillow
    for k in range(3):
        d.line([(28 + k * 10, 42), (34 + k * 10, 62)], fill=(150, 174, 190), width=3)


@thing(84, 150)
def sofa_side(img, d, w, h):
    d.rounded_rectangle([2, 2, w - 3, h - 2], 10, fill=SOFA_DK, outline=INK, width=2)
    d.rounded_rectangle([w - 32, 4, w - 5, h - 26], 9, fill=SOFA, outline=INK, width=2)
    for y in (6, 62):
        d.rounded_rectangle([5, y, w - 28, y + 54], 8, fill=SOFA_LT, outline=INK, width=2)
        d.line([(12, y + 8), (w - 40, y + 8)], fill=shade(SOFA_LT, 1.15), width=3)
    d.rounded_rectangle([3, h - 44, w - 4, h - 3], 8, fill=SOFA, outline=INK, width=2)
    d.ellipse([20, h - 41, 38, h - 31], fill=METAL_DK, outline=INK)  # a cup holder


@thing(104, 104)
def chair(img, d, w, h):
    c = (146, 176, 178)
    shadow(img, 6, h - 24, w - 4, h - 2)
    d.rounded_rectangle([20, 4, w - 6, 66], 24, fill=c, outline=INK, width=2)
    d.arc([28, 12, w - 14, 74], 190, 350, fill=shade(c, 1.15), width=4)
    d.rounded_rectangle([5, 44, w - 14, h - 10], 18, fill=shade(c, 1.06), outline=INK, width=2)
    d.line([(16, 72), (w - 26, 72)], fill=shade(c, 0.8), width=3)
    d.rounded_rectangle([5, 70, w - 14, h - 10], 14, outline=shade(c, 0.78), width=2)
    d.ellipse([28, 40, 72, 64], fill=(222, 208, 198), outline=INK, width=2)  # a fluffy pillow
    for k in range(6):
        d.ellipse([34 + k * 6, 46 + (k % 2) * 6, 38 + k * 6, 50 + (k % 2) * 6], fill=(176, 154, 146))


def tree_spots():
    rnd = random.Random(5)
    out = []
    for k in range(46):
        v = rnd.random() ** 0.8
        half = 10 + 50 * v
        out.append((66 + rnd.uniform(-half, half) * 0.9, 34 + v * 134, BULBS[k % 5]))
    return out


@thing(132, 214)
def tree(img, d, w, h):
    shadow(img, 10, h - 26, w - 10, h - 2)
    d.rectangle([w // 2 - 7, h - 34, w // 2 + 7, h - 12], fill=WOOD, outline=INK, width=2)
    for base, top, half, c in ((h - 28, 90, 60, (38, 84, 58)), (h - 76, 54, 46, (44, 96, 66)), (h - 122, 20, 32, (52, 108, 74))):
        pts = [(w / 2, top)]
        n = 7
        pts += [(w / 2 + half - k * 2 * half / n - (0 if k % 2 == 0 else 0), base - (8 if k % 2 else 0)) for k in range(n + 1)]
        d.polygon(pts, fill=c, outline=INK)
        for k in range(8):
            x = w / 2 - half * 0.7 + k * half * 0.19
            d.line([(x, base - 14), (x + 4, base - 22)], fill=shade(c, 1.25), width=2)
    for x, y, c in tree_spots():
        d.ellipse([x - 3, y - 3, x + 3, y + 3], fill=c)
    star = [(w / 2 + math.cos(i * math.pi / 5 - math.pi / 2) * (15 if i % 2 == 0 else 6), 20 + math.sin(i * math.pi / 5 - math.pi / 2) * (15 if i % 2 == 0 else 6)) for i in range(10)]
    d.polygon(star, fill=(255, 214, 102), outline=INK)
    for x, s, c, r in ((14, 26, RED, (255, 240, 220)), (44, 20, (92, 140, 196), (250, 214, 120)), (92, 28, (96, 160, 104), RED)):  # presents
        d.rectangle([x, h - 4 - s, x + s + 4, h - 4], fill=c, outline=INK, width=2)
        d.rectangle([x + s // 2, h - 3 - s, x + s // 2 + 4, h - 5], fill=r)
        d.ellipse([x + s // 2 - 6, h - 10 - s, x + s // 2 + 10, h - 2 - s], outline=r, width=3)


@thing(132, 214)
def tree_glow(img, d, w, h):
    for x, y, c in tree_spots():
        d.ellipse([x - 8, y - 8, x + 8, y + 8], fill=c + (150,))
    glow = img.filter(ImageFilter.GaussianBlur(3))
    img.paste(glow)


@thing(416, 76)
def railing(img, d, w, h):
    for x in range(14, w - 10, 14):
        d.line([(x, 14), (x, h - 6)], fill=(36, 34, 40), width=3)
        if (x // 14) % 3 == 0:
            d.ellipse([x - 4, 34, x + 4, 42], fill=(36, 34, 40))
    d.rectangle([2, h - 9, w - 8, h - 2], fill=TRIM, outline=INK, width=1)
    d.rectangle([2, 8, w - 8, 17], fill=TRIM, outline=INK, width=2)
    d.rectangle([w - 18, 2, w - 2, h - 1], fill=TRIM, outline=INK, width=2)
    d.rectangle([w - 20, 0, w - 1, 9], fill=WHITE, outline=INK, width=2)


# ------------------------------------------------------------------ dining and kitchen
def dining_chair_back(d, x, y):
    """A chair on our side of the table, seen from behind."""
    d.rectangle([x, y, x + 42, y + 46], fill=(92, 66, 54), outline=INK, width=2)
    d.rounded_rectangle([x + 5, y + 5, x + 37, y + 32], 5, fill=(124, 70, 58), outline=WOOD_DK)
    d.rectangle([x + 2, y + 44, x + 8, y + 66], fill=WOOD_DK, outline=INK)
    d.rectangle([x + 34, y + 44, x + 40, y + 66], fill=WOOD_DK, outline=INK)


@thing(284, 176)
def table(img, d, w, h):
    for x in (44, 121, 198):  # chairs on the far side: only their backs show
        d.rectangle([x, 4, x + 42, 40], fill=(92, 66, 54), outline=INK, width=2)
        d.rounded_rectangle([x + 5, 9, x + 37, 34], 5, fill=(124, 70, 58), outline=WOOD_DK)
    d.rectangle([12, 120, 28, 164], fill=WOOD_DK, outline=INK, width=2)
    d.rectangle([w - 28, 120, w - 12, 164], fill=WOOD_DK, outline=INK, width=2)
    box(d, 4, 28, w - 5, 138, (142, 104, 76), WOOD_DK, 14)
    for k, y in enumerate(range(44, 120, 13)):
        d.line([(24, y), (w - 25, y)], fill=(112, 78, 56), width=1)
    d.rectangle([6, 30, 22, 122], fill=(118, 82, 58), outline=WOOD_DK)
    d.rectangle([w - 23, 30, w - 7, 122], fill=(118, 82, 58), outline=WOOD_DK)
    rnd = random.Random(3)
    for k in range(60):  # a pine cone wreath
        a = rnd.uniform(0, math.tau)
        x, y = 122 + math.cos(a) * rnd.uniform(22, 34), 74 + math.sin(a) * rnd.uniform(13, 21)
        d.ellipse([x - 4, y - 3, x + 4, y + 3], fill=rnd.choice(((96, 58, 40), (134, 88, 58), (170, 60, 52), (74, 48, 36))))
    d.ellipse([110, 66, 134, 82], fill=(240, 232, 210), outline=INK)
    d.rectangle([174, 46, 240, 104], fill=(44, 46, 60), outline=INK, width=2)  # a board game
    for r in range(5):
        for c in range(6):
            if (r * 7 + c * 3) % 4:
                d.rectangle([180 + c * 10, 51 + r * 10, 186 + c * 10, 57 + r * 10], fill=rnd.choice(((232, 120, 80), (110, 160, 214), (242, 208, 110), (232, 228, 216))))
    for x in (66, 176):
        dining_chair_back(d, x, 108)


def counter_run(img, d, x0, x1, h, doors):
    rnd = random.Random(x1)
    box(d, x0, h - 92, x1, h - 2, GRANITE, WHITE, 44)
    speckle(img, (x0 + 3, h - 88, x1 - 3, h - 49), ((168, 156, 148), (120, 112, 112), (238, 232, 224)), (x1 - x0) * 2, rnd)
    n = max(1, round((x1 - x0) / doors))
    for k in range(n):
        a = x0 + 4 + k * (x1 - x0 - 6) // n
        b = a + (x1 - x0 - 6) // n - 4
        panel(d, a, h - 43, b, h - 9)
        d.ellipse([b - 9, h - 38, b - 5, h - 34], fill=INK)
    d.rectangle([x0 + 2, h - 7, x1 - 2, h - 3], fill=(96, 92, 94))


@thing(276, 104)
def counter(img, d, w, h):
    counter_run(img, d, 1, w - 2, h, 44)
    d.rectangle([3, h - 45, 49, h - 7], fill=METAL, outline=INK, width=2)  # the dishwasher
    d.line([(9, h - 38), (43, h - 38)], fill=WHITE, width=3)
    d.rounded_rectangle([112, h - 84, 184, h - 56], 6, fill=METAL_DK, outline=INK, width=2)  # the sink
    d.rounded_rectangle([117, h - 78, 179, h - 60], 4, fill=shade(METAL_DK, 0.8))
    d.line([(148, h - 88), (148, h - 100), (158, h - 100), (158, h - 78)], fill=(74, 66, 62), width=4)
    d.rectangle([26, h - 100, 48, h - 72], fill=(58, 60, 70), outline=INK, width=2)  # a coffee pot
    d.rectangle([30, h - 88, 44, h - 76], fill=(112, 76, 54))
    d.rectangle([80, h - 98, 94, h - 72], fill=(250, 250, 246), outline=INK, width=2)  # paper towels
    leaves(d, 210, h - 92, 12, random.Random(9), 16)
    d.rectangle([202, h - 84, 218, h - 70], fill=(188, 98, 72), outline=INK, width=2)
    d.rounded_rectangle([234, h - 88, 262, h - 66], 5, fill=RED, outline=INK, width=2)  # a red mixer
    d.rectangle([240, h - 98, 266, h - 88], fill=RED, outline=INK, width=2)


@thing(78, 104)
def stove(img, d, w, h):
    box(d, 1, h - 92, w - 2, h - 2, (50, 52, 60), METAL, 44)
    for x, y in ((22, h - 80), (55, h - 80), (22, h - 62), (55, h - 62)):
        d.ellipse([x - 11, y - 7, x + 11, y + 7], outline=(126, 128, 138), width=2)
        d.line([(x - 13, y), (x + 13, y)], fill=(26, 26, 32), width=2)
    for k in range(5):
        d.ellipse([9 + k * 13, h - 44, 16 + k * 13, h - 37], fill=(58, 60, 70), outline=INK)
    d.line([(10, h - 32), (w - 12, h - 32)], fill=WHITE, width=3)
    d.rectangle([12, h - 27, w - 14, h - 9], fill=(44, 46, 56), outline=METAL_DK)
    d.rounded_rectangle([38, h - 98, 70, h - 76], 6, fill=(86, 128, 150), outline=INK, width=2)  # a pot
    d.line([(36, h - 90), (72, h - 90)], fill=INK, width=3)


@thing(52, 104)
def counter_end(img, d, w, h):
    counter_run(img, d, 1, w - 2, h, 44)
    d.rounded_rectangle([10, h - 90, 40, h - 68], 5, fill=METAL, outline=INK, width=2)  # a toaster
    d.line([(15, h - 86), (35, h - 86)], fill=INK, width=3)


@thing(92, 164)
def fridge(img, d, w, h):
    box(d, 1, 0, w - 2, h - 2, shade(METAL, 0.85), METAL, h - 20)
    d.line([(w // 2, 20), (w // 2, 104)], fill=INK, width=2)
    d.rectangle([2, 104, w - 3, 107], fill=INK)
    d.rectangle([2, 131, w - 3, 133], fill=INK)
    for y in (112, 139):
        d.line([(14, y), (w - 15, y)], fill=WHITE, width=3)
    for x in (w // 2 - 6, w // 2 + 6):
        d.line([(x, 34), (x, 94)], fill=WHITE, width=3)
    d.rectangle([9, 60, 30, 92], fill=(54, 56, 66), outline=METAL_DK)
    # kids' drawings: a tree, a heart, a rainbow, a cat
    d.rectangle([54, 30, 80, 60], fill=(252, 250, 242), outline=WHITE_DK)
    d.polygon([(67, 34), (58, 54), (76, 54)], fill=(76, 150, 90))
    d.ellipse([65, 31, 69, 35], fill=(255, 200, 80))
    d.rectangle([58, 66, 84, 88], fill=(255, 244, 214), outline=WHITE_DK)
    for k, c in enumerate((RED, (240, 170, 70), (92, 160, 110), (90, 130, 200))):
        d.arc([61 + k * 2, 70 + k * 2, 81 - k * 2, 94 - k * 2], 180, 360, fill=c, width=2)
    d.rectangle([12, 28, 34, 52], fill=(252, 250, 242), outline=WHITE_DK)
    d.ellipse([16, 34, 24, 42], fill=(226, 92, 120))
    d.ellipse([22, 34, 30, 42], fill=(226, 92, 120))
    d.polygon([(16, 39), (30, 39), (23, 48)], fill=(226, 92, 120))


@thing(260, 122)
def island(img, d, w, h):
    box(d, 1, 24, w - 2, h - 2, GRANITE, WALL_DK, 36)
    speckle(img, (4, 28, w - 4, h - 41), ((168, 156, 148), (112, 104, 106), (240, 234, 226)), 620, random.Random(4))
    for k in range(3):
        panel(d, 10 + k * 82, h - 34, 82 + k * 82, h - 8, WALL_DK)
    leaves(d, 46, 26, 15, random.Random(2), 24)  # a pot of white flowers
    for x, y in ((36, 18), (50, 12), (56, 26), (42, 28)):
        d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=(250, 244, 248), outline=(214, 170, 200))
    d.rectangle([36, 38, 56, 56], fill=(110, 140, 156), outline=INK, width=2)
    d.ellipse([112, 38, 172, 66], fill=(176, 132, 90), outline=INK, width=2)  # a bowl of fruit
    for x, y, c in ((126, 38, RED), (142, 34, (240, 166, 70)), (158, 39, (142, 180, 84)), (136, 44, (240, 206, 90))):
        d.ellipse([x - 9, y - 8, x + 9, y + 8], fill=c, outline=INK)
    d.ellipse([204, 44, 236, 62], fill=(242, 240, 234), outline=INK, width=2)
    for x, y in ((212, 48), (224, 49), (218, 54)):
        d.ellipse([x - 6, y - 4, x + 6, y + 4], fill=(196, 140, 84), outline=(130, 86, 52))  # cookies


@thing(144, 116)
def desk(img, d, w, h):
    d.ellipse([46, 0, 98, 24], fill=(66, 68, 80), outline=INK, width=2)  # the desk chair behind it
    d.rectangle([66, 18, 78, 40], fill=(52, 54, 64))
    d.rectangle([12, 70, 20, h - 4], fill=METAL_DK, outline=INK)
    d.rectangle([w - 21, 70, w - 13, h - 4], fill=METAL_DK, outline=INK)
    box(d, 1, 40, w - 2, h - 26, (226, 224, 218), WHITE_DK, 10)
    d.rounded_rectangle([44, 24, 108, 66], 3, fill=(48, 50, 60), outline=INK, width=2)  # the back of a screen
    d.rectangle([70, 64, 82, 74], fill=(48, 50, 60), outline=INK)
    d.rounded_rectangle([10, 48, 30, 66], 4, fill=(196, 122, 140), outline=INK, width=2)
    for x, c in ((14, (240, 190, 80)), (20, (90, 150, 200)), (26, (110, 180, 110))):
        d.line([(x, 50), (x - 2, 36)], fill=c, width=3)
    d.rounded_rectangle([118, 60, 134, 74], 3, fill=(236, 214, 120), outline=INK)
    d.ellipse([28, h - 26, 58, h - 4], fill=(206, 182, 142), outline=INK, width=2)  # baskets underneath
    d.ellipse([62, h - 24, 90, h - 4], fill=(232, 226, 214), outline=INK, width=2)


@thing(82, 116)
def plants(img, d, w, h):
    rnd = random.Random(12)
    for y in (46, 80):
        d.rectangle([4, y, w - 5, y + 6], fill=(74, 72, 80), outline=INK)
    for x in (4, w - 9):
        d.rectangle([x, 40, x + 4, h - 2], fill=(74, 72, 80), outline=INK)
    for x, y, r in ((22, 30, 14), (56, 28, 17), (24, 68, 10), (58, 70, 10)):
        leaves(d, x, y, r, rnd, 26)
        d.rectangle([x - 9, y + 6, x + 9, y + 17], fill=rnd.choice(((188, 98, 72), (110, 140, 156), (228, 214, 186))), outline=INK, width=2)
    d.rectangle([6, h - 26, w - 7, h - 3], fill=(196, 168, 126), outline=INK, width=2)
    for x in range(12, w - 10, 8):
        d.line([(x, h - 24), (x, h - 5)], fill=(160, 130, 92))


# ------------------------------------------------------------------ hall
def shoe(d, x, y, c, sole=(250, 248, 240)):
    d.rounded_rectangle([x, y, x + 24, y + 9], 4, fill=c, outline=INK)
    d.line([(x + 3, y + 9), (x + 22, y + 9)], fill=sole, width=2)


@thing(54, 262)
def shoe_bench(img, d, w, h):
    # a tall cabinet at the far end, then a long bench with a gray cushion, seen from its end
    box(d, 2, 4, w - 3, 104, WHITE, WHITE_DK, 58)
    for y in (50, 78):
        panel(d, 7, y, w - 8, y + 22)
        d.line([(20, y + 11), (34, y + 11)], fill=INK, width=3)
    d.rectangle([2, 104, w - 3, h - 2], fill=WHITE, outline=INK, width=2)
    d.rounded_rectangle([5, 106, w - 6, h - 34], 5, fill=(142, 142, 148), outline=INK, width=2)
    panel(d, 7, h - 30, w - 8, h - 6)
    d.line([(20, h - 18), (34, h - 18)], fill=INK, width=3)
    for k, c in enumerate(((50, 48, 58), (226, 158, 176))):
        shoe(d, 13, 113 + k * 27, c)
        shoe(d, 17, 122 + k * 27, c)
    for y in (h - 80, h - 54):  # purple roller skates
        d.rounded_rectangle([14, y - 9, 26, y + 6], 3, fill=(250, 248, 252), outline=INK)
        d.rounded_rectangle([14, y, 40, y + 8], 4, fill=(134, 84, 186), outline=INK, width=2)
        for k, c in enumerate(BULBS[:4]):
            d.ellipse([14 + k * 7, y + 8, 20 + k * 7, y + 14], fill=c, outline=INK)


@thing(54, 262)
def elf(img, d, w, h):
    """A cloth elf sitting on the cabinet, and a snowman next to him."""
    d.rectangle([28, 0, 40, 14], fill=RED, outline=INK)
    d.ellipse([22, 10, 44, 30], fill=(250, 222, 196), outline=INK, width=2)
    d.polygon([(21, 16), (45, 16), (38, 0)], fill=RED, outline=INK)
    d.ellipse([28, 19, 31, 22], fill=INK)
    d.ellipse([36, 19, 39, 22], fill=INK)
    d.rounded_rectangle([22, 28, 45, 48], 5, fill=RED, outline=INK, width=2)
    d.line([(33, 30), (33, 46)], fill=(250, 246, 238), width=2)
    for x in (27, 38):
        d.line([(x, 46), (x, 78)], fill=(250, 236, 230), width=5)
        for y in range(50, 78, 8):
            d.line([(x - 2, y), (x + 2, y)], fill=RED, width=2)
        d.ellipse([x - 5, 74, x + 6, 84], fill=GREEN, outline=INK)
    d.ellipse([4, 28, 20, 44], fill=(252, 252, 250), outline=INK)
    d.ellipse([6, 16, 18, 30], fill=(252, 252, 250), outline=INK)
    d.rectangle([6, 12, 18, 17], fill=INK)
    d.polygon([(12, 22), (19, 24), (12, 25)], fill=(240, 140, 60))


@thing(22, 122)
def garage_door(img, d, w, h):
    """A closed door in the hall's right wall, seen from its edge."""
    d.rectangle([2, 0, w - 1, h - 1], fill=TRIM, outline=INK, width=2)
    d.rectangle([2, 8, 11, h - 8], fill=WHITE, outline=INK, width=2)
    d.ellipse([0, h // 2 + 14, 7, h // 2 + 21], fill=INK)


@thing(24, 44)
def pet_door(img, d, w, h):
    d.rectangle([4, 0, w - 1, h - 1], fill=WHITE, outline=INK, width=2)
    d.polygon([(4, 5), (0, 9), (0, h - 5), (4, h - 5)], fill=(60, 60, 70), outline=INK)
    d.rectangle([9, 6, 17, h - 7], fill=(70, 72, 84), outline=METAL_DK)


@thing(64, 144)
def coats(img, d, w, h):
    shadow(img, 6, h - 18, w - 6, h - 2)
    d.line([(32, 10), (32, h - 14)], fill=WHITE, width=5)
    for x in (10, 54):
        d.line([(32, h - 24), (x, h - 4)], fill=WHITE, width=5)
    d.polygon([(34, 14), (60, 28), (62, 96), (38, 104)], fill=(62, 160, 182), outline=INK)
    d.polygon([(28, 14), (6, 30), (2, 92), (22, 108), (30, 100)], fill=(214, 118, 146), outline=INK)
    d.polygon([(32, 8), (46, 22), (50, 98), (32, 112), (14, 98), (18, 22)], fill=(56, 58, 70), outline=INK)
    for k in range(4):
        d.line([(18, 38 + k * 16), (47, 38 + k * 16)], fill=(82, 85, 99), width=2)
    d.line([(32, 24), (32, 106)], fill=(28, 28, 36), width=2)
    d.arc([22, 4, 42, 26], 180, 360, fill=(150, 156, 162), width=6)


@thing(64, 262)
def mirror_table(img, d, w, h):
    # a big silver mirror on the wall behind the table, seen from the side
    d.polygon([(w - 12, 6), (w - 2, 0), (w - 2, 176), (w - 12, 190)], fill=(150, 144, 134), outline=INK)
    d.polygon([(w - 10, 18), (w - 5, 14), (w - 5, 166), (w - 10, 174)], fill=(204, 222, 230))
    for y in range(12, 180, 12):
        d.ellipse([w - 13, y, w - 9, y + 5], fill=(196, 190, 176))
    box(d, 2, 66, w - 13, h - 2, (232, 226, 212), (206, 198, 182), 46)
    panel(d, 8, h - 44, w - 19, h - 28, (222, 215, 200))
    d.ellipse([22, h - 39, 30, h - 33], fill=INK)
    d.rectangle([8, h - 24, w - 19, h - 6], fill=(120, 104, 90), outline=INK)
    for k, c in enumerate(((224, 120, 150), (134, 84, 186), (240, 190, 90))):  # a basket of mittens under it
        d.ellipse([10 + k * 11, h - 24, 22 + k * 11, h - 12], fill=c, outline=INK)
    d.rectangle([16, 84, 36, 100], fill=(170, 122, 78), outline=INK, width=2)  # dried lavender in a basket
    for k in range(7):
        x = 14 + k * 4
        d.line([(26, 88), (x, 64)], fill=(120, 130, 96), width=2)
        d.ellipse([x - 3, 54, x + 3, 68], fill=(150, 124, 184))
    d.rounded_rectangle([12, 116, 42, 142], 4, fill=(66, 58, 60), outline=INK, width=2)  # a box of treasures
    for k in range(4):
        d.ellipse([16 + (k % 2) * 12, 120 + (k // 2) * 10, 24 + (k % 2) * 12, 127 + (k // 2) * 10], fill=BULBS[k])
    d.rounded_rectangle([14, 156, 26, 184], 3, fill=(236, 170, 60), outline=INK, width=2)  # walkie-talkies
    d.line([(17, 156), (17, 144)], fill=INK, width=3)
    d.rounded_rectangle([30, 160, 42, 188], 3, fill=(236, 170, 60), outline=INK, width=2)
    d.line([(33, 160), (33, 148)], fill=INK, width=3)


@thing(30, 116)
def leashes(img, d, w, h):
    d.rectangle([w - 7, 4, w - 1, 14], fill=METAL_DK, outline=INK)
    for x, c, n in ((8, (76, 140, 130), 104), (14, (226, 180, 70), 92), (20, (206, 90, 120), 78)):
        d.line([(w - 5, 9), (x, 20), (x - 2, n), (x + 5, n + 7), (x + 7, 22), (w - 5, 10)], fill=c, width=4, joint="curve")


@thing(112, 58)
def mat(img, d, w, h):
    d.rounded_rectangle([1, 1, w - 2, h - 2], 4, fill=(74, 68, 66), outline=INK, width=2)
    speckle(img, (6, 6, w - 6, h - 6), ((98, 90, 86), (56, 51, 51)), 420, random.Random(8))
    d.rectangle([7, 7, w - 8, h - 8], outline=(104, 96, 90), width=2)


# ------------------------------------------------------------------ closet and bathroom
@thing(136, 140)
def backpacks(img, d, w, h):
    d.line([(20, 8), (110, 8)], fill=METAL_DK, width=4)  # hooks with an umbrella
    d.polygon([(28, 14), (14, 60), (42, 60)], fill=(228, 116, 150), outline=INK)
    d.line([(28, 12), (28, 74)], fill=INK, width=2)
    d.rounded_rectangle([56, 14, 84, 54], 6, fill=(96, 150, 170), outline=INK, width=2)
    d.rectangle([4, 92, 52, h - 2], fill=(52, 54, 64), outline=INK, width=2)  # boxes
    d.rectangle([2, 86, 54, 96], fill=(74, 77, 90), outline=INK, width=2)
    d.rectangle([92, 78, w - 3, h - 2], fill=(190, 152, 104), outline=INK, width=2)
    d.rectangle([110, 78, 118, h - 3], fill=(214, 184, 138))
    d.rectangle([96, 56, w - 7, 78], fill=(110, 150, 110), outline=INK, width=2)
    for x, y, c in ((12, 44, (240, 168, 186)), (48, 86, (134, 104, 190))):  # backpacks
        d.arc([x + 12, y - 8, x + 30, y + 10], 180, 360, fill=INK, width=3)
        d.rounded_rectangle([x, y, x + 42, y + 50], 12, fill=c, outline=INK, width=2)
        d.rounded_rectangle([x + 6, y + 26, x + 36, y + 45], 6, fill=shade(c, 0.88), outline=INK)
        d.line([(x + 6, y + 18), (x + 36, y + 18)], fill=shade(c, 0.7), width=2)
        for k in range(4):
            d.ellipse([x + 8 + k * 7, y + 7 + (k % 2) * 4, x + 12 + k * 7, y + 11 + (k % 2) * 4], fill=(255, 250, 244))


@thing(60, 78)
def sink(img, d, w, h):
    d.rectangle([22, 34, 38, h - 2], fill=WHITE_DK, outline=INK, width=2)
    d.rounded_rectangle([2, 12, w - 3, 48], 14, fill=WHITE, outline=INK, width=2)
    d.ellipse([11, 20, w - 12, 40], fill=(214, 220, 224), outline=WHITE_DK, width=2)
    d.line([(w // 2, 8), (w // 2, 24)], fill=(74, 62, 58), width=5)
    d.rectangle([6, 4, 14, 18], fill=(236, 190, 170), outline=INK)
    d.rectangle([w - 15, 2, w - 8, 18], fill=(120, 170, 160), outline=INK)


@thing(52, 84)
def toilet(img, d, w, h):
    d.rounded_rectangle([5, 2, w - 6, 36], 4, fill=WHITE, outline=INK, width=2)
    d.line([(12, 9), (20, 9)], fill=METAL_DK, width=3)
    d.rectangle([16, 56, w - 17, h - 2], fill=WHITE_DK, outline=INK, width=2)
    d.ellipse([5, 28, w - 6, 72], fill=WHITE, outline=INK, width=2)
    d.ellipse([12, 34, w - 13, 62], outline=WHITE_DK, width=2)


@thing(44, 118)
def vase(img, d, w, h):
    rnd = random.Random(6)
    for _ in range(18):
        x = rnd.uniform(4, w - 4)
        d.line([(w / 2, 66), (x, rnd.uniform(8, 40))], fill=(122, 84, 60), width=2)
    for _ in range(16):
        x, y = rnd.uniform(5, w - 8), rnd.uniform(12, 52)
        d.ellipse([x - 4, y - 4, x + 5, y + 4], fill=rnd.choice(((224, 112, 52), (196, 74, 48), (240, 160, 76))))
    d.rounded_rectangle([12, 56, w - 13, h - 2], 8, fill=(66, 46, 42), outline=INK, width=2)
    for y, c in ((74, (178, 90, 60)), (86, (96, 128, 92)), (98, (178, 90, 60))):
        d.line([(14, y), (w - 15, y)], fill=c, width=4)


# ------------------------------------------------------------------ front room
BOOKS = [(52, 58, 84), (120, 48, 52), (58, 96, 82), (206, 190, 156), (44, 44, 54), (176, 116, 62), (92, 112, 150), (222, 216, 204), (104, 72, 110)]


def book_row(d, x0, x1, foot, tall, rnd):
    """Books standing in a row (no words on them)."""
    x = x0
    while x < x1 - 3:
        w, h = min(rnd.randint(3, 6), x1 - x), tall - rnd.randint(0, 5)
        c = rnd.choice(BOOKS)
        d.rectangle([x, foot - h, x + w - 1, foot], fill=c)
        d.line([(x, foot - h), (x, foot)], fill=shade(c, 0.65))
        if w > 4:
            d.line([(x + 1, foot - h + 4), (x + w - 1, foot - h + 4)], fill=shade(c, 1.5))
        x += w


@thing(168, 152)
def bookcases(img, d, w, h):
    rnd = random.Random(21)
    top = 32
    for k in range(2):
        a = 1 + k * 83
        d.rectangle([a, top, a + 82, h - 2], fill=(206, 164, 112), outline=INK, width=2)
        for r in range(4):
            y = top + 6 + r * 28
            d.rectangle([a + 6, y, a + 77, y + 23], fill=(94, 78, 66))
            book_row(d, a + 7, a + 76 - rnd.randint(0, 12), y + 23, 20, rnd)
    # on top: a ship picture, a long row of matching old books, and a gold clock under glass
    d.rectangle([8, 8, 32, top], fill=(48, 44, 50), outline=INK)
    d.rectangle([12, 12, 28, top - 4], fill=(226, 218, 200))
    d.polygon([(15, 24), (20, 15), (25, 24)], fill=(150, 140, 128))
    d.line([(14, 26), (26, 26)], fill=(92, 84, 80), width=2)
    for k in range(13):
        x = 38 + k * 6
        d.rectangle([x, 12, x + 5, top], fill=(44, 66, 58), outline=(28, 40, 38))
        for y in (16, 26):
            d.line([(x + 1, y), (x + 4, y)], fill=(214, 180, 96))
    d.rounded_rectangle([130, 1, 154, top - 3], 11, fill=(214, 228, 232), outline=METAL_DK, width=2)
    d.rectangle([128, top - 5, 156, top], fill=(206, 166, 84), outline=INK)
    d.ellipse([134, 5, 150, 21], fill=(252, 248, 236), outline=(190, 146, 66), width=2)
    d.line([(142, 13), (142, 8)], fill=INK)
    d.line([(142, 13), (146, 14)], fill=INK)
    for x in (137, 142, 147):
        d.ellipse([x - 2, 23, x + 2, 27], fill=(226, 186, 96))


@thing(98, 152)
def tall_shelf(img, d, w, h):
    d.rectangle([1, 1, w - 2, h - 2], fill=WHITE, outline=INK, width=2)
    rnd = random.Random(5)
    for r in range(5):
        for c in range(3):
            x, y = 6 + c * 30, 6 + r * 29
            d.rectangle([x, y, x + 25, y + 24], fill=(150, 146, 146), outline=WHITE_DK)
            d.rectangle([x + 1, y + 1, x + 24, y + 5], fill=(122, 118, 120))
            foot, kind = y + 24, (r * 3 + c) % 7
            if kind == 0:  # board games in a pile
                for k, col in enumerate(((86, 130, 160), (222, 190, 110), (150, 84, 90))):
                    d.rectangle([x + 3, foot - 6 - k * 6, x + 22, foot - k * 6], fill=col, outline=INK)
            elif kind == 1:
                d.rectangle([x + 4, foot - 14, x + 21, foot], fill=(58, 58, 68), outline=INK)
            elif kind == 2:  # a rolled-up bag
                d.ellipse([x + 3, foot - 14, x + 23, foot], fill=(66, 92, 140), outline=INK)
            elif kind == 3:
                book_row(d, x + 3, x + 22, foot - 1, 17, rnd)
            elif kind == 4:  # a pink basket
                d.rectangle([x + 3, foot - 13, x + 22, foot], fill=(222, 96, 130), outline=INK)
                for k in range(3):
                    d.ellipse([x + 6 + k * 5, foot - 9, x + 9 + k * 5, foot - 5], fill=(150, 56, 88))
            elif kind == 5:  # little jars
                for k, col in enumerate(((214, 170, 110), (110, 160, 140), (236, 226, 206))):
                    d.rectangle([x + 3 + k * 7, foot - 9, x + 8 + k * 7, foot], fill=col, outline=INK)
            else:  # a hat
                d.ellipse([x + 3, foot - 5, x + 23, foot], fill=(196, 160, 116), outline=INK)
                d.pieslice([x + 7, foot - 14, x + 19, foot + 6], 180, 360, fill=(196, 160, 116), outline=INK)


@thing(80, 86)
def mini_trampoline(img, d, w, h):
    shadow(img, 8, h - 10, w - 6, h - 1)
    d.ellipse([1, 1, w - 2, h - 3], fill=(236, 108, 138), outline=INK, width=2)
    for k in range(28):  # the cover's gathers
        a = k * math.tau / 28
        d.line([(w / 2 + math.cos(a) * 28, h / 2 + math.sin(a) * 31), (w / 2 + math.cos(a) * 36, h / 2 + math.sin(a) * 38)], fill=(204, 80, 112))
    d.ellipse([13, 13, w - 14, h - 16], fill=(44, 44, 52), outline=INK, width=2)
    d.arc([20, 20, w - 21, h - 23], 200, 280, fill=(78, 78, 90), width=3)


@thing(48, 48)
def dartboard(img, d, w, h):
    d.ellipse([1, 1, w - 2, h - 2], fill=(34, 34, 40), outline=INK)
    for k in range(20):
        a = k * 18 - 9
        d.pieslice([6, 6, w - 7, h - 7], a, a + 18, fill=((236, 220, 180), (48, 46, 50))[k % 2])
        for r in (6, 14):
            d.arc([r, r, w - 1 - r, h - 1 - r], a, a + 18, fill=((190, 60, 56), (64, 134, 84))[k % 2], width=2)
    d.ellipse([20, 20, w - 21, h - 21], fill=(64, 134, 84), outline=INK)
    d.ellipse([22, 22, w - 23, h - 23], fill=(200, 60, 56))


@thing(50, 62)
def navy_wings(img, d, w, h):
    """A grandpa's ribbons and gold pilot wings, in a frame."""
    gold, gold_dk = (240, 200, 96), (170, 124, 44)
    d.rectangle([1, 1, w - 2, h - 2], fill=(120, 84, 56), outline=INK, width=2)
    d.rectangle([5, 5, w - 6, h - 6], fill=(34, 46, 82), outline=(214, 180, 96))
    bars = [((190, 52, 56), (244, 236, 220)), ((90, 140, 200), (244, 236, 220)), ((240, 200, 96), (64, 124, 84)), ((64, 124, 84), (240, 200, 96)), ((190, 52, 56), (240, 200, 96))]
    for k, (a, b) in enumerate(bars):  # two on top, three below
        x, y = (14 + k * 11, 11) if k < 2 else (8 + (k - 2) * 11, 18)
        d.rectangle([x, y, x + 10, y + 5], fill=a)
        d.rectangle([x + 4, y, x + 6, y + 5], fill=b)
    for s in (-1, 1):
        for k, (reach, y) in enumerate(((17, 35), (14, 39), (10, 43))):
            d.line([(25 + s * 3, 40 + k), (25 + s * reach, y)], fill=gold_dk, width=5)
            d.line([(25 + s * 3, 40 + k), (25 + s * reach, y)], fill=gold, width=3)
    d.polygon([(21, 36), (29, 36), (29, 43), (25, 48), (21, 43)], fill=gold, outline=gold_dk)


@thing(58, 114)
def hiking_packs(img, d, w, h):
    """Two big backpacks for hiking, hung one over the other on the wall."""
    d.rectangle([24, 0, 34, 6], fill=METAL_DK, outline=INK)
    for x, y, bw, bh, c in ((12, 58, 34, 52, (184, 84, 56)), (8, 6, 42, 60, (52, 144, 184))):
        for sx, tx in ((x + 3, x - 4), (x + bw - 3, x + bw + 4)):
            d.line([(sx, y + 14), (tx, y + bh - 6)], fill=(50, 50, 60), width=4)
        d.rounded_rectangle([x, y, x + bw, y + bh], 12, fill=c, outline=INK, width=2)
        d.rounded_rectangle([x + 3, y + 2, x + bw - 3, y + 17], 8, fill=shade(c, 1.15), outline=INK)
        d.rounded_rectangle([x + 7, y + bh // 2, x + bw - 7, y + bh - 6], 6, fill=shade(c, 0.85), outline=INK)
        for sx in (x + 11, x + bw - 12):
            d.line([(sx, y + 17), (sx, y + bh // 2)], fill=(232, 226, 212), width=2)


@thing(68, 122)
def glass_doors(img, d, w, h):
    """One of the front room's two glass doors, folded open against the wall: a white curtain behind its glass."""
    d.rectangle([1, 1, w - 2, h - 2], fill=WHITE, outline=INK, width=2)
    d.rectangle([11, 10, w - 12, h - 20], fill=(226, 232, 236), outline=TRIM_DK, width=2)
    for x in range(17, w - 14, 7):
        d.line([(x, 13), (x, h - 23)], fill=(202, 210, 216), width=2)
    d.rectangle([12, 11, w - 13, 20], fill=(244, 246, 248), outline=(202, 210, 216))
    d.ellipse([3, h // 2 + 6, 10, h // 2 + 13], fill=INK)
    for y in (18, h - 34):
        d.rectangle([w - 5, y, w - 2, y + 12], fill=INK)


@thing(106, 68)
def dog_bed(img, d, w, h):
    shadow(img, 2, h - 16, w - 2, h - 1)
    d.rounded_rectangle([1, 3, w - 2, h - 4], 14, fill=(74, 75, 84), outline=INK, width=2)
    d.rounded_rectangle([6, 6, w - 7, h - 18], 12, fill=(112, 113, 122), outline=INK)
    d.rounded_rectangle([16, 15, w - 17, h - 17], 9, fill=(92, 93, 102), outline=INK)
    for x, y in ((34, 26), (52, 34), (70, 26)):
        d.arc([x, y, x + 14, y + 8], 180, 340, fill=(116, 117, 126), width=2)
    d.line([(36, h - 11), (w - 37, h - 11)], fill=(100, 101, 110), width=2)


@thing(238, 176)
def bed(img, d, w, h):
    """A big bed, all made up, its pillows at the right by the wall."""
    d.rectangle([3, 60, w - 3, h - 2], fill=(60, 56, 62), outline=INK, width=2)
    d.rounded_rectangle([2, 14, w - 3, h - 12], 10, fill=(236, 233, 226), outline=INK, width=2)
    d.line([(150, h - 34), (w - 6, h - 34)], fill=(206, 202, 196), width=2)
    for y in (20, 80):
        d.rounded_rectangle([w - 58, y, w - 9, y + 54], 12, fill=(92, 94, 108), outline=INK, width=2)
        d.arc([w - 52, y + 6, w - 16, y + 48], 190, 280, fill=(122, 124, 138), width=3)
    green = (172, 200, 162)
    d.rounded_rectangle([1, 11, 160, h - 8], 10, fill=green, outline=INK, width=2)  # a soft green quilt
    for x in range(26, 140, 28):
        d.line([(x, 16), (x, h - 14)], fill=shade(green, 0.9), width=2)
    for y in range(36, h - 36, 28):
        d.line([(6, y), (138, y)], fill=shade(green, 0.9), width=2)
    d.rectangle([140, 13, 159, h - 10], fill=(226, 236, 218), outline=INK)
    d.line([(4, h - 34), (138, h - 34)], fill=shade(green, 0.78), width=2)
    d.rounded_rectangle([12, 9, 62, h - 6], 6, fill=(242, 212, 146), outline=INK, width=2)  # a yellow blanket across the foot
    for x in (24, 37, 50):
        d.line([(x, 14), (x, h - 12)], fill=(222, 188, 120), width=2)
    d.line([(14, h - 34), (60, h - 34)], fill=(204, 168, 104), width=2)


@thing(60, 70)
def side_table(img, d, w, h):
    box(d, 2, 22, w - 3, h - 2, (150, 154, 160), (124, 128, 136), 28)
    panel(d, 8, h - 27, w - 9, h - 10, (136, 140, 148))
    d.ellipse([w // 2 - 3, h - 21, w // 2 + 3, h - 15], fill=INK)
    d.ellipse([12, 14, 48, 38], fill=(150, 100, 62), outline=INK, width=2)  # a woven basket with yarn in it
    for x, y, c in ((18, 10, (190, 84, 96)), (30, 8, (96, 140, 176)), (25, 16, (240, 204, 120))):
        d.ellipse([x, y, x + 14, y + 13], fill=c, outline=INK)
        d.arc([x + 3, y + 3, x + 12, y + 11], 160, 320, fill=shade(c, 1.25))
    d.arc([12, 14, 48, 38], 0, 180, fill=(188, 136, 88), width=4)


@thing(98, 128)
def cube_shelf(img, d, w, h):
    box(d, 1, 26, w - 2, h - 2, TRIM, WHITE, 76)
    for r in range(2):
        for c in range(2):
            x, y = 7 + c * 43, 56 + r * 35
            d.rectangle([x, y, x + 40, y + 30], fill=(150, 146, 146), outline=WHITE_DK)
            if (r, c) == (0, 1):  # a cozy red blanket
                d.rounded_rectangle([x + 5, y + 10, x + 35, y + 29], 6, fill=(132, 46, 62), outline=INK)
                d.line([(x + 9, y + 19), (x + 31, y + 19)], fill=(168, 74, 88), width=2)
            else:  # gray bins
                d.rectangle([x + 2, y + 4, x + 38, y + 29], fill=(208, 208, 208), outline=INK)
                d.rectangle([x + 14, y + 9, x + 26, y + 13], fill=(150, 150, 154))
    # a pale blue blanket, folded flat on top: white unicorns with pink manes, and little stars
    d.rounded_rectangle([8, 24, 89, 52], 5, fill=(168, 204, 220), outline=INK, width=2)
    d.line([(11, 47), (86, 47)], fill=(132, 174, 194), width=2)
    for x in (22, 48, 74):
        d.line([(x - 5, 32), (x - 9, 26)], fill=(236, 186, 84), width=2)  # horn
        d.line([(x + 1, 30), (x + 5, 41)], fill=(236, 132, 168), width=4)  # mane
        d.polygon([(x - 6, 33), (x, 30), (x + 3, 42), (x - 3, 42), (x - 4, 38), (x - 10, 39), (x - 11, 36)], fill=(252, 250, 246))
        d.point((x - 4, 35), fill=INK)
    for x, y in ((35, 29), (34, 41), (61, 29), (60, 41), (84, 41), (12, 42)):
        d.line([(x - 2, y), (x + 2, y)], fill=(255, 236, 160))
        d.line([(x, y - 2), (x, y + 2)], fill=(255, 236, 160))


@thing(300, 166)
def corner_desk(img, d, w, h):
    """An L-shaped desk: along the window on our side, and up the right wall."""
    cream, side = (226, 214, 194), (196, 182, 162)
    # a dark wooden chair, tucked in on the far side
    d.rounded_rectangle([84, 40, 136, 104], 6, fill=(74, 56, 48), outline=INK, width=2)
    for y in (49, 63, 77):
        d.rectangle([91, y, 129, y + 8], fill=(104, 80, 66), outline=INK)
    d.rectangle([2, 86, w - 2, h - 2], fill=side, outline=INK, width=2)
    d.polygon([(2, 86), (212, 86), (218, 80), (218, 12), (224, 6), (w - 2, 6), (w - 2, h - 34), (2, h - 34)], fill=cream, outline=INK)
    d.line([(5, 89), (210, 89)], fill=shade(cream, 1.08), width=2)
    for a, b in ((10, 82), (w - 86, w - 10)):  # drawers
        panel(d, a, h - 29, b, h - 8, (212, 199, 178))
        d.line([((a + b) // 2 - 8, h - 19), ((a + b) // 2 + 8, h - 19)], fill=INK, width=2)
    d.rectangle([90, h - 29, w - 94, h - 5], fill=(84, 76, 74))
    # the back of a screen, a silver lamp, pencils, a drawing and a little pile of books
    d.rounded_rectangle([146, 58, 210, 104], 3, fill=(48, 50, 60), outline=INK, width=2)
    d.rectangle([172, 102, 184, 114], fill=(48, 50, 60), outline=INK)
    d.ellipse([240, 36, 272, 50], fill=METAL, outline=INK, width=2)
    d.line([(262, 42), (262, 4), (244, 4)], fill=METAL_DK, width=4)
    d.polygon([(238, 4), (250, 4), (254, 16), (234, 16)], fill=METAL, outline=INK)
    d.ellipse([239, 14, 249, 23], fill=(255, 240, 190), outline=INK)
    for x, c in ((276, (240, 190, 80)), (281, (90, 150, 200)), (286, (206, 90, 100))):
        d.line([(x + 1, 66), (x, 50)], fill=c, width=3)
    d.rounded_rectangle([272, 60, 291, 78], 3, fill=(52, 52, 62), outline=INK, width=2)
    d.rectangle([232, 62, 260, 82], fill=(250, 248, 240), outline=INK)
    d.arc([238, 67, 254, 83], 180, 350, fill=(120, 150, 190), width=2)
    for k, c in enumerate(((92, 112, 150), (176, 84, 76), (222, 206, 160))):
        d.rectangle([28 + k * 2, 108 - k * 7, 72 - k * 3, 115 - k * 7], fill=c, outline=INK)


def pack(images):
    """All the pictures on one sheet, in rows, and Phaser's list of where each is."""
    width, x, y, row = 1024, 1, 1, 0
    spots = {}
    for name, img in sorted(images.items(), key=lambda kv: (-kv[1].height, kv[0])):
        if x + img.width + 1 > width:
            x, y, row = 1, y + row + 2, 0
        spots[name] = (x, y)
        x, row = x + img.width + 2, max(row, img.height)
    sheet = Image.new("RGBA", (width, y + row + 1), CLEAR)
    frames = {}
    for name, (px, py) in spots.items():
        img = images[name]
        sheet.paste(img, (px, py))
        frames[name] = {"frame": {"x": px, "y": py, "w": img.width, "h": img.height}}
    return sheet, {"frames": dict(sorted(frames.items())), "meta": {"image": "things.png", "size": {"w": sheet.width, "h": sheet.height}, "scale": "1"}}


def main():
    with open(os.path.join(ROOT, "content", "house.json"), encoding="utf-8") as f:
        house = json.load(f)
    os.makedirs(OUT, exist_ok=True)
    rooms(house).save(os.path.join(OUT, "rooms.png"), optimize=True)
    sheet, atlas = pack({name: make() for name, make in THINGS.items()})
    sheet.save(os.path.join(OUT, "things.png"), optimize=True)
    with open(os.path.join(OUT, "things.json"), "w", encoding="utf-8") as f:
        json.dump(atlas, f, indent=1)
        f.write("\n")


if __name__ == "__main__":
    main()
