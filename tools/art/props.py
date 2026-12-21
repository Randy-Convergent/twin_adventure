"""Things at the dead end by the family home, drawn at full 64-px tile detail.

From the family's street photo (kept private): a curved wooden barricade with red-and-white
striped boards and a sign, a little free-library box on a post, a field fence (wire with an
electric strand on top) with a metal gate, a white barn in the field, and the family's two cars
(Mom's silver SUV with a roof rack, Dad's dark hatchback), and by Ellie's corner a yellow hydrant
and a street sign. No plates, no real text but "DEAD END".
"""
from __future__ import annotations

import math

from PIL import Image, ImageDraw, ImageFont

from tile_names import PROPS

T = 64
WHITE = (244, 244, 238)
WHITE_DK = (196, 198, 196)
RED = (212, 48, 48)
OUTLINE = (40, 36, 44)
SHADOW = (0, 0, 0, 60)


def _canvas(key):
    v = PROPS[key]
    img = Image.new("RGBA", (v["w"] * T, v["h"] * T), (0, 0, 0, 0))
    return img, ImageDraw.Draw(img)


def _font(size):
    try:
        return ImageFont.load_default(size=size)
    except TypeError:  # older Pillow
        return ImageFont.load_default()


def barricade() -> Image.Image:
    """2 x 5 tiles: the road ends at its right side. A straight row of white posts across the road end,
    three boards striped red and white, and the "DEAD END" sign on the middle posts."""
    img, d = _canvas("barricade")
    H = img.height

    def at(t):  # a point along the barricade, t from 0 (top) to 1 (bottom)
        return 84.0, 30 + t * (H - 70)

    d.line([(x - 4, y + 34) for x, y in (at(k / 40) for k in range(41))], fill=(0, 0, 0, 50), width=12)  # shadow
    top, bottom = at(0)[1], at(1)[1]
    for level in (2, 1, 0):  # three boards, top one last; each a band with diagonal red-and-white stripes
        x0 = 76 + level * 3
        y0, y1 = top + 14 - level * 11, bottom + 22 - level * 11
        band = Image.new("RGBA", (16, int(y1 - y0)), WHITE)
        bd = ImageDraw.Draw(band)
        for k in range(-16, band.height + 16, 16):
            bd.polygon([(0, k), (16, k - 8), (16, k), (0, k + 8)], fill=RED)
        img.alpha_composite(band, (x0, int(y0)))
        d.rectangle([x0, y0, x0 + 15, y1], outline=(120, 30, 30))
    for i in range(6):  # white posts in front of the boards
        x, y = at(i / 5)
        d.rectangle([x - 4, y - 6, x + 4, y + 34], fill=WHITE, outline=OUTLINE)
        d.rectangle([x + 1, y - 5, x + 3, y + 33], fill=WHITE_DK)
    sx, sy = at(0.5)
    sx += 4
    d.rectangle([sx - 26, sy - 4, sx + 26, sy + 26], fill=WHITE, outline=OUTLINE, width=2)
    f = _font(12)
    d.text((sx, sy + 5), "DEAD", fill=(20, 20, 20), font=f, anchor="mm")
    d.text((sx, sy + 17), "END", fill=(20, 20, 20), font=f, anchor="mm")
    return img


def library() -> Image.Image:
    """1 x 2 tiles: a little white library box with a peaked roof and books behind a glass door."""
    img, d = _canvas("library")
    d.ellipse([16, 116, 48, 126], fill=SHADOW)
    d.rectangle([28, 70, 36, 122], fill=(120, 84, 58), outline=OUTLINE)
    d.polygon([(6, 34), (32, 10), (58, 34)], fill=(92, 98, 112), outline=OUTLINE)
    d.rectangle([10, 34, 54, 74], fill=WHITE, outline=OUTLINE)
    d.rectangle([15, 39, 49, 69], fill=(80, 100, 120), outline=OUTLINE)
    colors = [(200, 70, 60), (70, 120, 200), (230, 190, 70), (90, 160, 90), (170, 90, 170), (230, 130, 60)]
    for i, x in enumerate(range(17, 47, 5)):  # book spines on two shelves
        d.rectangle([x, 43, x + 3, 53], fill=colors[i % 6])
        d.rectangle([x, 57, x + 3, 67], fill=colors[(i + 3) % 6])
    d.line([(15, 55), (49, 55)], fill=WHITE_DK, width=2)
    d.rectangle([44, 52, 46, 56], fill=(220, 200, 120))  # door knob
    return img


def durango() -> Image.Image:
    """2 x 2 tiles: a silver SUV seen from the front (3/4 view), with a black roof rack."""
    img, d = _canvas("durango")
    body, dk, lt = (186, 192, 202), (138, 144, 156), (214, 220, 228)
    glass = (60, 76, 96)
    d.ellipse([6, 104, 122, 126], fill=SHADOW)
    d.rounded_rectangle([12, 98, 30, 122], 4, fill=(30, 30, 34))  # tires
    d.rounded_rectangle([98, 98, 116, 122], 4, fill=(30, 30, 34))
    d.rounded_rectangle([18, 10, 110, 48], 8, fill=lt, outline=OUTLINE)  # roof
    for x in (34, 94):  # roof rack rails and bars
        d.line([(x, 12), (x, 46)], fill=(36, 36, 40), width=3)
    for y in (20, 38):
        d.line([(30, y), (98, y)], fill=(36, 36, 40), width=3)
    d.polygon([(16, 48), (112, 48), (120, 72), (8, 72)], fill=glass, outline=OUTLINE)  # windshield
    d.line([(30, 52), (22, 68)], fill=(110, 130, 150), width=3)
    d.rounded_rectangle([6, 70, 122, 112], 6, fill=body, outline=OUTLINE)  # hood and front
    d.rectangle([10, 72, 118, 80], fill=lt)
    d.rounded_rectangle([40, 86, 88, 104], 3, fill=(34, 34, 40))  # grille
    for x in range(44, 86, 6):
        d.line([(x, 88), (x, 102)], fill=(60, 60, 68))
    d.polygon([(10, 84), (36, 86), (36, 94), (12, 94)], fill=(250, 250, 240), outline=dk)  # headlights
    d.polygon([(118, 84), (92, 86), (92, 94), (116, 94)], fill=(250, 250, 240), outline=dk)
    d.rectangle([10, 106, 118, 112], fill=dk)  # bumper
    d.rectangle([2, 66, 10, 74], fill=dk, outline=OUTLINE)  # mirrors
    d.rectangle([118, 66, 126, 74], fill=dk, outline=OUTLINE)
    return img


def gti() -> Image.Image:
    """3 x 2 tiles: a dark gray hatchback seen from the side, nose to the left."""
    img, d = _canvas("gti")
    body, dk, lt = (64, 68, 76), (40, 42, 48), (100, 106, 116)
    glass = (70, 90, 112)
    d.ellipse([10, 104, 182, 126], fill=SHADOW)
    # body: low nose on the left, roof, and a steep hatch at the back (right)
    d.polygon([(8, 82), (20, 70), (58, 64), (78, 36), (140, 34), (164, 58), (182, 66), (184, 104), (8, 104)],
              fill=body, outline=OUTLINE)
    d.polygon([(64, 64), (82, 42), (108, 41), (108, 64)], fill=glass, outline=OUTLINE)  # front window
    d.polygon([(114, 41), (138, 40), (156, 62), (114, 64)], fill=glass, outline=OUTLINE)  # back window
    d.line([(20, 72), (60, 66), (170, 66)], fill=lt, width=2)  # shoulder line
    d.line([(110, 68), (110, 100)], fill=dk, width=2)  # door gap
    d.rectangle([118, 72, 128, 75], fill=lt)  # door handle
    d.polygon([(8, 82), (18, 80), (18, 88), (8, 88)], fill=(250, 250, 240))  # headlight
    d.rectangle([176, 70, 184, 82], fill=(200, 40, 40))  # tail light
    d.rectangle([8, 96, 184, 104], fill=dk)
    for cx in (44, 150):  # wheels with silver rims
        d.ellipse([cx - 19, 84, cx + 19, 122], fill=(24, 24, 28))
        d.ellipse([cx - 11, 92, cx + 11, 114], fill=(170, 176, 184))
        d.ellipse([cx - 4, 99, cx + 4, 107], fill=(90, 94, 100))
    return img


def barn() -> Image.Image:
    """5 x 4 tiles: a long white barn with a light gray metal roof and a big sliding door."""
    img, d = _canvas("barn")
    W, H = img.size
    roof, roof_dk = (176, 180, 184), (140, 144, 150)
    d.rectangle([10, H - 14, W - 10, H - 2], fill=SHADOW)
    d.polygon([(4, 112), (40, 14), (W - 40, 14), (W - 4, 112)], fill=roof, outline=OUTLINE)  # metal roof
    for x in range(20, W - 16, 10):  # ribs of the metal roof
        top = 40 + (x - 40) * (W - 80) / (W - 80) if False else None
        d.line([(x, 112), (40 + (x - 20) * (W - 80) / (W - 36), 16)], fill=roof_dk)
    d.line([(40, 14), (W - 40, 14)], fill=(220, 222, 226), width=3)
    d.rectangle([14, 112, W - 14, H - 10], fill=WHITE, outline=OUTLINE)  # white board walls
    for x in range(22, W - 14, 10):
        d.line([(x, 114), (x, H - 12)], fill=(220, 220, 214))
    d.rectangle([118, 140, 202, H - 10], fill=(150, 154, 160), outline=OUTLINE)  # sliding door
    d.line([(118, 140), (202, H - 10)], fill=(120, 124, 130), width=3)
    d.line([(202, 140), (118, H - 10)], fill=(120, 124, 130), width=3)
    d.line([(110, 136), (210, 136)], fill=(70, 70, 76), width=3)  # door rail
    for x in (40, 250):  # small windows
        d.rectangle([x, 150, x + 30, 176], fill=(70, 90, 110), outline=OUTLINE)
        d.line([(x + 15, 150), (x + 15, 176)], fill=WHITE)
    return img


def wire_fence_tile() -> Image.Image:
    """A field fence: a wooden post, woven wire, and a thin electric strand on yellow insulators."""
    img = Image.new("RGBA", (T, T), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rectangle([28, 10, 35, 58], fill=(126, 92, 62), outline=(74, 52, 36))
    for y in range(26, 58, 8):  # woven wire
        d.line([(0, y), (T - 1, y)], fill=(150, 156, 160))
    for x in range(4, T, 10):
        d.line([(x, 26), (x, 56)], fill=(150, 156, 160, 160))
    d.line([(0, 14), (T - 1, 14)], fill=(210, 212, 214), width=1)  # the electric strand
    d.rectangle([35, 12, 39, 16], fill=(240, 200, 40), outline=(160, 120, 20))  # insulator
    return img


def farm_gate_tile() -> Image.Image:
    """A metal tube farm gate (open: it sits in the solid layer but doesn't block)."""
    img = Image.new("RGBA", (T, T), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    gray, dk = (176, 182, 188), (110, 116, 122)
    d.rectangle([0, 12, 5, 58], fill=(126, 92, 62))
    for y in (18, 28, 38, 48):
        d.line([(6, y), (T - 2, y)], fill=gray, width=3)
        d.line([(6, y + 2), (T - 2, y + 2)], fill=dk)
    d.line([(8, 48), (T - 4, 18)], fill=gray, width=3)
    d.rectangle([T - 6, 16, T - 2, 52], fill=gray, outline=dk)
    return img


# ---------------------------------------------------------------- the church on the main road
BRICK, BRICK_DK, BRICK_LT = (128, 52, 44), (92, 36, 32), (150, 70, 58)
SPIRE, SPIRE_DK = (58, 96, 82), (36, 66, 56)
CH_ROOF, CH_ROOF_DK = (120, 126, 134), (92, 98, 106)
DOOR_WOOD = (176, 96, 40)


def _bricks(d, x0, y0, x1, y1):
    """Brick wall: red-brown with darker mortar rows and staggered joints."""
    d.rectangle([x0, y0, x1, y1], fill=BRICK)
    row = 0
    for y in range(y0 + 5, y1, 6):
        d.line([(x0, y), (x1, y)], fill=BRICK_DK)
        off = 0 if row % 2 else 7
        for x in range(x0 + off, x1, 14):
            d.line([(x, y - 5), (x, y - 1)], fill=BRICK_DK)
        row += 1
    import random
    rnd = random.Random(x0 * 7 + y0)
    for _ in range((x1 - x0) * (y1 - y0) // 90):
        x, y = rnd.randint(x0, x1 - 3), rnd.randint(y0, y1 - 2)
        d.rectangle([x, y, x + 2, y + 1], fill=BRICK_LT)


def _tall_window(d, x, y, w, h):
    d.rectangle([x - 2, y - 2, x + w + 2, y + h + 2], fill=WHITE, outline=OUTLINE)
    d.rectangle([x + 2, y + 2, x + w - 2, y + h - 2], fill=(84, 104, 128))
    d.line([(x + w // 2, y + 2), (x + w // 2, y + h - 2)], fill=WHITE, width=2)
    d.line([(x + 2, y + h // 3), (x + w - 2, y + h // 3)], fill=WHITE, width=2)


def church() -> Image.Image:
    """6 x 8 tiles: the red brick church seen from the front lawn. A steep front gable with white
    trim and a statue niche, a white entry porch with brown double doors and wide steps, tall
    white-framed windows, and on the right the square brick bell tower with louvers, a green spire
    and a cross on top."""
    img, d = _canvas("church")
    W, H = img.size
    base = H - 26  # where the walls meet the steps
    d.ellipse([10, H - 30, W - 6, H - 2], fill=SHADOW)
    # the long gray roof running back from the gable
    d.polygon([(28, 262), (130, 150), (150, 124), (60, 236)], fill=CH_ROOF_DK)
    d.polygon([(130, 150), (150, 124), (262, 236), (244, 262)], fill=CH_ROOF, outline=CH_ROOF_DK)
    # the front gable wall
    peak = (136, 168)
    _bricks(d, 30, 260, 244, base)
    gable = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(gable)
    _bricks(gd, 30, peak[1], 244, 262)
    mask = Image.new("L", (W, H), 0)
    ImageDraw.Draw(mask).polygon([(30, 262), peak, (244, 262)], fill=255)
    img.paste(gable, (0, 0), mask)
    d.line([(20, 268), (peak[0], peak[1] - 12), (254, 268)], fill=WHITE, width=9)  # white trim
    d.line([(20, 268), (peak[0], peak[1] - 12), (254, 268)], fill=WHITE_DK, width=2)
    # statue niche
    d.rectangle([118, 226, 154, 290], fill=(70, 40, 36), outline=WHITE)
    d.ellipse([130, 238, 142, 250], fill=(206, 170, 120))
    d.polygon([(128, 252), (144, 252), (148, 288), (124, 288)], fill=(190, 150, 100))
    # entry porch: white posts, a flat white roof, the brown double doors, steps
    d.rectangle([62, 350, 212, 362], fill=WHITE, outline=OUTLINE)
    for x in (70, 92, 182, 202):
        d.rectangle([x - 5, 362, x + 5, base], fill=BRICK_LT if x in (92, 182) else WHITE, outline=OUTLINE)
    d.rectangle([98, 362, 176, base], fill=WHITE)
    d.rectangle([110, 380, 164, base], fill=DOOR_WOOD, outline=OUTLINE)
    d.line([(137, 380), (137, base)], fill=(120, 60, 24), width=2)
    for y in (396, 430):
        d.line([(114, y), (160, y)], fill=(150, 80, 32))
    d.rectangle([130, 420, 134, 426], fill=(230, 200, 90))
    d.rectangle([140, 420, 144, 426], fill=(230, 200, 90))
    for k in range(3):  # wide steps
        y = base + k * 8
        d.rectangle([56 - k * 8, y, 218 + k * 8, y + 8], fill=(196, 192, 184) if k % 2 else (176, 172, 166), outline=(140, 136, 130))
    d.rectangle([38, 300, 54, 346], fill=(40, 40, 44), outline=WHITE)  # notice board
    _tall_window(d, 40, 380, 16, 48)
    for x in (196, 220):
        _tall_window(d, x, 380, 14, 52)
    # the bell tower on the right
    tx0, tx1 = 256, 356
    _bricks(d, tx0, 196, tx1, base)
    d.rectangle([tx0 - 4, 184, tx1 + 4, 198], fill=WHITE_DK, outline=OUTLINE)
    for x in range(tx0 + 14, tx1 - 10, 26):  # louvers
        d.rectangle([x, 212, x + 14, 300], fill=WHITE, outline=OUTLINE)
        for y in range(218, 298, 8):
            d.line([(x + 2, y), (x + 12, y)], fill=(170, 172, 170))
    d.rectangle([tx0 + 40, 360, tx0 + 60, 420], fill=(84, 104, 128), outline=WHITE)
    # the green spire and the cross
    d.rectangle([tx0 - 2, 170, tx1 + 2, 186], fill=SPIRE_DK, outline=OUTLINE)
    d.polygon([(tx0 + 8, 172), ((tx0 + tx1) // 2, 26), (tx1 - 8, 172)], fill=SPIRE, outline=OUTLINE)
    d.polygon([((tx0 + tx1) // 2, 26), (tx1 - 8, 172), ((tx0 + tx1) // 2 + 10, 172)], fill=SPIRE_DK)
    cx = (tx0 + tx1) // 2
    d.rectangle([cx - 3, 2, cx + 3, 30], fill=(60, 56, 50))
    d.rectangle([cx - 11, 9, cx + 11, 14], fill=(60, 56, 50))
    # bushes along the front
    for bx in (22, 232, 300, 344):
        d.ellipse([bx - 16, base - 22, bx + 16, base + 6], fill=(58, 112, 62), outline=(38, 84, 46))
    return img


def rectory() -> Image.Image:
    """5 x 5 tiles: the white two-story house beside the church, with a low gray roof, a brick
    bottom on one side and a small porch."""
    img, d = _canvas("rectory")
    W, H = img.size
    base = H - 10
    d.ellipse([8, H - 18, W - 8, H - 2], fill=SHADOW)
    d.polygon([(6, 110), (40, 40), (W - 40, 40), (W - 6, 110)], fill=CH_ROOF, outline=CH_ROOF_DK)
    for x in range(20, W - 16, 12):
        d.line([(x, 108), (40 + (x - 20) * (W - 80) / (W - 36), 42)], fill=CH_ROOF_DK)
    d.rectangle([16, 110, W - 16, base], fill=(240, 240, 234), outline=OUTLINE)
    for y in range(118, base, 7):
        d.line([(17, y), (W - 17, y)], fill=(214, 214, 208))
    d.rectangle([16, 230, 150, base], fill=BRICK, outline=OUTLINE)  # brick lower floor on the left
    for y in range(236, base, 6):
        d.line([(17, y), (149, y)], fill=BRICK_DK)
    for x in (40, 110, 180, 250):  # upstairs windows
        d.rectangle([x, 136, x + 34, 170], fill=(84, 104, 128), outline=OUTLINE)
        d.line([(x + 17, 136), (x + 17, 170)], fill=WHITE, width=2)
    for x in (40, 96):
        d.rectangle([x, 248, x + 34, 282], fill=(84, 104, 128), outline=WHITE)
    d.rectangle([186, 236, 270, 244], fill=WHITE, outline=OUTLINE)  # porch roof
    for x in (190, 264):
        d.rectangle([x - 3, 244, x + 3, base], fill=WHITE, outline=OUTLINE)
    d.rectangle([214, 252, 242, base], fill=(90, 80, 70), outline=OUTLINE)
    return img


def parking_tile(stripe=False) -> Image.Image:
    """Dark asphalt; with stripe, a white stall line down the middle."""
    import random
    rnd = random.Random(12 if stripe else 11)
    img = Image.new("RGBA", (T, T), (74, 76, 80, 255))
    d = ImageDraw.Draw(img)
    for _ in range(50):
        x, y = rnd.randrange(T), rnd.randrange(T)
        d.point((x, y), fill=rnd.choice([(60, 62, 66), (92, 94, 98)]))
    if stripe:
        d.rectangle([30, 0, 33, T - 1], fill=(236, 236, 230))
    return img


# ---------------------------------------------------------------- parked cars (generic, no plates)
CAR_PAINT = {
    "red": (190, 52, 48), "blue": (58, 98, 170), "white": (232, 232, 228), "black": (44, 46, 52),
    "silver": (176, 182, 190), "green": (64, 120, 84),
}


def _shade(c, k):
    return tuple(max(0, min(255, int(v * k))) for v in c)


def car_front(color: str) -> Image.Image:
    """2 x 2 tiles: a plain sedan seen from the front (3/4 view), parked nose toward the viewer."""
    img, d = _canvas(f"carf_{color}")
    body = CAR_PAINT[color]
    dk, lt = _shade(body, 0.72), _shade(body, 1.18)
    glass = (60, 76, 96)
    d.ellipse([10, 104, 118, 126], fill=SHADOW)
    d.rounded_rectangle([16, 100, 32, 122], 4, fill=(30, 30, 34))  # tires
    d.rounded_rectangle([96, 100, 112, 122], 4, fill=(30, 30, 34))
    d.rounded_rectangle([26, 26, 102, 58], 10, fill=lt, outline=OUTLINE)  # roof
    d.polygon([(24, 56), (104, 56), (114, 78), (14, 78)], fill=glass, outline=OUTLINE)  # windshield
    d.line([(34, 60), (26, 74)], fill=(110, 130, 150), width=3)
    d.rounded_rectangle([10, 76, 118, 112], 8, fill=body, outline=OUTLINE)  # hood and front
    d.rectangle([14, 78, 114, 84], fill=lt)
    d.rounded_rectangle([46, 92, 82, 104], 3, fill=(34, 34, 40))  # grille
    d.polygon([(14, 88), (38, 90), (38, 97), (16, 97)], fill=(250, 250, 240), outline=dk)  # headlights
    d.polygon([(114, 88), (90, 90), (90, 97), (112, 97)], fill=(250, 250, 240), outline=dk)
    d.rectangle([14, 106, 114, 112], fill=dk)  # bumper
    d.rectangle([6, 72, 14, 79], fill=dk, outline=OUTLINE)  # mirrors
    d.rectangle([114, 72, 122, 79], fill=dk, outline=OUTLINE)
    return img


def car_side(color: str) -> Image.Image:
    """3 x 2 tiles: a plain sedan seen from the side, nose to the left, parked along a curb."""
    img, d = _canvas(f"cars_{color}")
    body = CAR_PAINT[color]
    dk, lt = _shade(body, 0.72), _shade(body, 1.18)
    glass = (70, 90, 112)
    d.ellipse([10, 104, 182, 126], fill=SHADOW)
    d.polygon([(8, 80), (22, 70), (56, 66), (76, 40), (132, 38), (156, 62), (182, 68), (184, 104), (8, 104)],
              fill=body, outline=OUTLINE)
    d.polygon([(62, 66), (80, 44), (104, 43), (104, 66)], fill=glass, outline=OUTLINE)
    d.polygon([(110, 43), (130, 42), (150, 64), (110, 66)], fill=glass, outline=OUTLINE)
    d.line([(22, 72), (58, 68), (178, 70)], fill=lt, width=2)
    d.line([(106, 70), (106, 100)], fill=dk, width=2)
    d.rectangle([114, 74, 124, 77], fill=lt)
    d.rectangle([62, 74, 72, 77], fill=lt)
    d.polygon([(8, 80), (18, 78), (18, 86), (8, 86)], fill=(250, 250, 240))
    d.rectangle([176, 72, 184, 84], fill=(200, 40, 40))
    d.rectangle([8, 96, 184, 104], fill=dk)
    for cx in (42, 152):
        d.ellipse([cx - 19, 84, cx + 19, 122], fill=(24, 24, 28))
        d.ellipse([cx - 10, 93, cx + 10, 113], fill=(150, 156, 164))
    return img


DRAW = {"barricade": barricade, "library": library, "durango": durango, "gti": gti, "barn": barn,
        "playset": lambda: playset(), "picnic": lambda: picnic(), "church": church, "rectory": rectory,
        **{f"carf_{c}": (lambda c=c: car_front(c)) for c in CAR_PAINT},
        **{f"cars_{c}": (lambda c=c: car_side(c)) for c in CAR_PAINT}}


def prop_pictures() -> dict:
    return {k: DRAW[k]() for k in PROPS}


# ---------------------------------------------------------------- field animals (side view)
# sheet layout, 5 frames per row: walk x3, graze (head down) x2; row 0 faces left, row 1 right
def _animal_sheet(draw, w, h) -> Image.Image:
    img = Image.new("RGBA", (w * 5, h * 2), (0, 0, 0, 0))
    for f in range(5):
        fr = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        draw(ImageDraw.Draw(fr), f)
        img.alpha_composite(fr, (f * w, 0))
        img.alpha_composite(fr.transpose(Image.FLIP_LEFT_RIGHT), (f * w, h))
    return img


def goat_sheet() -> Image.Image:
    """64 x 64 frames: a small white-and-brown goat with little horns and a beard."""
    body, dk, patch = (238, 234, 226), (196, 190, 180), (150, 104, 70)

    def draw(d, f):
        walk, graze = f < 3, f >= 3
        leg = [0, 3, -3, 0, 0][f]
        d.ellipse([12, 54, 54, 62], fill=SHADOW)
        for x, s in ((18, leg), (24, -leg), (40, leg), (46, -leg)):  # legs
            d.rectangle([x + s // 2, 40, x + 4 + s // 2, 58], fill=dk if x in (24, 46) else body, outline=OUTLINE)
        d.rounded_rectangle([14, 24, 52, 44], 9, fill=body, outline=OUTLINE)  # body
        d.ellipse([30, 26, 46, 38], fill=patch)
        d.polygon([(50, 26), (58, 18), (56, 28)], fill=body, outline=OUTLINE)  # tail up
        hy = 26 if graze else 8
        if graze:
            hy += 2 * (f - 3)  # chewing
        d.polygon([(18, 28), (12, hy + 10), (20, hy + 12)], fill=body)  # neck
        d.rounded_rectangle([2, hy, 20, hy + 16], 6, fill=body, outline=OUTLINE)  # head
        d.line([(14, hy + 1), (20, hy - 6)], fill=(120, 110, 100), width=3)  # horns
        d.polygon([(16, hy + 4), (26, hy + 6), (16, hy + 9)], fill=dk, outline=OUTLINE)  # ear
        d.rectangle([7, hy + 5, 9, hy + 7], fill=OUTLINE)  # eye
        d.polygon([(4, hy + 15), (8, hy + 15), (6, hy + 22)], fill=dk)  # beard
        if not walk:
            d.rectangle([0, hy + 18, 10, hy + 20], fill=(90, 150, 70))  # a bit of grass
    return _animal_sheet(draw, 64, 64)


def horse_sheet(coat=(140, 86, 52), mane=(60, 40, 30), socks=True) -> Image.Image:
    """128 x 128 frames: a friendly horse seen from the side, drawn facing left.

    Built like a real horse rather than a box on sticks: a deep barrel with a rounded chest and
    hindquarters, a long arched neck with the mane falling along its crest, a long head that
    narrows to a soft muzzle, pointed ears, legs with knees and hocks above slim cannons and dark
    hooves, and a full tail that swishes. The back stays level at about y = 48, where the riding
    game puts the saddle. Grazing frames bend the neck down to the grass."""
    dk = tuple(int(c * 0.78) for c in coat)
    lt = tuple(min(255, int(c * 1.18)) for c in coat)
    mane_lt = tuple(min(255, int(c * 1.35) + 12) for c in mane)
    hoof = (48, 40, 36)
    sock = (240, 236, 226)

    def leg(d, top, knee, foot, w_top, w_knee, col, white):
        """A leg from its top (x, y) through the knee or hock to the foot, narrowing as it goes."""
        (tx, ty), (kx, ky), (fx, fy) = top, knee, foot
        pts = [(tx - w_top / 2, ty), (tx + w_top / 2, ty), (kx + w_knee / 2, ky), (fx + 3, fy - 5),
               (fx - 3, fy - 5), (kx - w_knee / 2, ky)]
        d.polygon(pts, fill=col, outline=OUTLINE)
        d.ellipse([kx - w_knee / 2 - 0.5, ky - 3, kx + w_knee / 2 + 0.5, ky + 3], fill=col)  # the joint
        if white:
            d.polygon([(fx - 3.5, fy - 13), (fx + 3.5, fy - 13), (fx + 3.5, fy - 5), (fx - 3.5, fy - 5)], fill=sock)
        d.polygon([(fx - 4, fy - 6), (fx + 4, fy - 6), (fx + 5, fy), (fx - 5, fy)], fill=hoof, outline=OUTLINE)

    def head_points(px, py, ang):
        """The head as polygons around the poll (px, py), turned by ang radians (0 = nose forward-down)."""
        c, s_ = math.cos(ang), math.sin(ang)

        def t(x, y):
            return (px + x * c - y * s_, py + x * s_ + y * c)
        skull = [t(2, -2), t(-6, 0), t(-14, 6), t(-22, 15), t(-26, 21), t(-27, 26), t(-22, 29), t(-14, 27),
                 t(-4, 22), t(6, 16), t(8, 6)]
        jaw = [t(-2, 10), t(6, 8), t(8, 18), t(0, 22), t(-8, 22)]
        ears = [[t(0, -1), t(3, -13), t(5, -1)], [t(-4, 0), t(-4, -12), t(1, -2)]]
        blaze = [t(-9, 4), t(-6, 5), t(-20, 22), t(-23, 21)]
        eye = t(-7, 7)
        nostril = t(-22, 23)
        mouth = (t(-25, 27), t(-18, 27))
        forelock = [t(-1, -2), t(-9, 1), t(-6, 8), t(-2, 4)]
        return skull, jaw, ears, blaze, eye, nostril, mouth, forelock

    def draw(d, f):
        graze = f >= 3
        sw = [0, 5, -5, 0, 0][f]  # walk: legs swing
        swish = [0, 2, -2, 1, -1][f]
        d.ellipse([20, 114, 112, 124], fill=SHADOW)
        # tail: falls from the top of the rump in a full sweep
        tail = [(102, 50), (110, 50), (116, 60), (118 + swish, 76), (119 + swish * 2, 96), (114 + swish * 2, 102),
                (110 + swish, 90), (108, 70), (104, 58)]
        d.polygon(tail, fill=mane, outline=OUTLINE)
        d.line([(110, 56), (114 + swish, 78), (114 + swish * 2, 96)], fill=mane_lt, width=2)
        # legs first (the far pair darker): their tops tuck up under the body drawn over them
        leg(d, (46, 70), (42 - sw / 2, 96), (42 - sw, 119), 12, 8, dk, False)
        leg(d, (92, 66), (98 + sw / 2, 96), (94 + sw, 119), 15, 8, dk, False)
        leg(d, (40, 70), (36 + sw / 2, 96), (36 + sw, 119), 13, 9, coat, socks)
        leg(d, (86, 66), (92 - sw / 2, 96), (88 - sw, 119), 16, 9, coat, socks)
        # neck and head: where the poll (the top of the head) is, and how the head is turned
        if graze:
            px, py, ang = 26, 80 + (f - 3) * 2, -0.55
        else:
            px, py, ang = 30, 16, 0.0
        skull, jaw, ears, blaze, eye, nostril, mouth, forelock = head_points(px, py, ang)
        throat = jaw[2]
        if graze:
            crest = [(px + 6, py - 2), (40, 56), (58, 47)]
            front = [throat, (32, 86), (40, 82)]
        else:
            crest = [(px + 6, py - 1), (40, 24), (52, 38), (60, 47)]
            front = [throat, (28, 48), (32, 68), (40, 80)]
        neck = crest[::-1] + [(px + 2, py - 1)] + front
        d.polygon(neck, fill=coat, outline=OUTLINE)
        # body: hindquarters, barrel, chest
        d.ellipse([80, 44, 112, 82], fill=coat, outline=OUTLINE)
        d.ellipse([30, 48, 70, 84], fill=coat, outline=OUTLINE)
        d.rounded_rectangle([42, 47, 98, 84], 17, fill=coat)
        d.line([(48, 84), (92, 84)], fill=OUTLINE, width=1)  # belly
        d.line([(54, 47), (98, 46)], fill=OUTLINE, width=1)  # back
        # the neck again over the chest (no seam where they join), with only its outer edges outlined
        d.polygon(neck, fill=coat)
        d.line(front, fill=OUTLINE, width=1)
        d.line(crest, fill=OUTLINE, width=1)
        d.line([(58, 51), (96, 50)], fill=lt, width=3)  # sunlight along the back
        d.arc([84, 48, 108, 80], 200, 320, fill=dk, width=2)  # the curve of the hip
        d.arc([30, 58, 58, 90], 110, 200, fill=dk, width=2)  # the shoulder
        # the head
        d.polygon(jaw, fill=coat, outline=OUTLINE)
        d.polygon(ears[1], fill=dk, outline=OUTLINE)
        d.polygon(skull, fill=coat, outline=OUTLINE)
        d.polygon(jaw, fill=coat)  # the cheek over the skull's outline
        d.polygon(ears[0], fill=coat, outline=OUTLINE)
        if socks:
            d.polygon(blaze, fill=sock)
        ex, ey = eye
        d.ellipse([ex - 2, ey - 2, ex + 2, ey + 2], fill=OUTLINE)
        d.point((ex - 1, ey - 1), fill=(250, 250, 250))
        nx, ny = nostril
        d.ellipse([nx - 1.5, ny - 1.5, nx + 1.5, ny + 1.5], fill=(70, 50, 44))
        d.line(mouth, fill=(70, 50, 44), width=1)
        # the mane lies along the crest of the neck and falls over it in locks, plus the forelock
        strands = []
        for (ax, ay), (bx, by) in zip(crest, crest[1:]):
            for k in range(4):
                u = k / 4
                strands.append((ax + (bx - ax) * u, ay + (by - ay) * u))
        strands.append(crest[-1])
        dx, dy = crest[-1][0] - crest[0][0], crest[-1][1] - crest[0][1]
        n = math.hypot(dx, dy) or 1
        ox, oy = dy / n, -dx / n  # outward from the neck
        outer = [(x + ox * (4 + (i % 2) * 2), y + oy * (4 + (i % 2) * 2)) for i, (x, y) in enumerate(strands)]
        inner = [(x - ox * (3 + (i % 2) * 3), y - oy * (3 + (i % 2) * 3)) for i, (x, y) in enumerate(strands)]
        d.polygon(outer + inner[::-1], fill=mane, outline=OUTLINE)
        d.line(strands, fill=mane_lt, width=1)
        d.polygon(forelock, fill=mane)
        if graze:
            gx, gy = mouth[0]
            d.rectangle([gx - 4, gy + 1, gx + 8, gy + 3], fill=(90, 150, 70))  # a mouthful of grass
    return _animal_sheet(draw, 128, 128)


def hydrant_tile() -> Image.Image:
    """The yellow fire hydrant on the corner lawn."""
    img = Image.new("RGBA", (T, T), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    y_, ydk = (238, 196, 52), (180, 140, 30)
    d.ellipse([18, 52, 46, 60], fill=SHADOW)
    d.rectangle([22, 50, 42, 56], fill=ydk, outline=OUTLINE)
    d.rounded_rectangle([24, 22, 40, 52], 4, fill=y_, outline=OUTLINE)
    d.pieslice([23, 12, 41, 32], 180, 360, fill=y_, outline=OUTLINE)
    d.rectangle([30, 8, 34, 14], fill=ydk, outline=OUTLINE)
    d.rectangle([16, 30, 24, 38], fill=ydk, outline=OUTLINE)  # side nozzles
    d.rectangle([40, 30, 48, 38], fill=ydk, outline=OUTLINE)
    d.ellipse([28, 34, 36, 42], fill=ydk, outline=OUTLINE)
    d.line([(27, 24), (27, 48)], fill=(250, 226, 120), width=2)
    return img


def street_sign_tile() -> Image.Image:
    """A green corner street sign on a pole (no names: the street names stay out of the game)."""
    img = Image.new("RGBA", (T, T), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse([24, 56, 40, 62], fill=SHADOW)
    d.rectangle([30, 6, 33, 60], fill=(150, 154, 158), outline=(90, 94, 98))
    d.rectangle([12, 4, 52, 13], fill=(40, 130, 70), outline=(240, 240, 240))
    d.rectangle([18, 15, 46, 23], fill=(40, 130, 70), outline=(240, 240, 240))
    return img


TILE_DRAW = {"wire_fence": wire_fence_tile, "farm_gate": farm_gate_tile, "hydrant": hydrant_tile,
             "street_sign": street_sign_tile, "bark": lambda: bark_tile(), "play_path": lambda: play_path_tile(),
             "tall_fence": lambda: tall_fence_tile(), "parking": parking_tile,
             "parking_stripe": lambda: parking_tile(stripe=True), "fence": lambda: cedar_fence_tile(),
             "headstone": lambda: headstone_tile(), "headstone_flowers": lambda: headstone_tile(flowers=True)}


# ---------------------------------------------------------------- trees and bushes (64-px detail)
LEAF_DK, LEAF, LEAF_LT, LEAF_HI = (38, 96, 52), (58, 132, 62), (92, 166, 74), (150, 204, 104)
FIR_DK, FIR, FIR_LT = (22, 66, 50), (34, 92, 62), (60, 126, 78)
BARK, BARK_DK = (112, 76, 50), (74, 50, 34)


def _clumps(d, cx, cy, rx, ry, rnd, n, r, color):
    for _ in range(n):
        a = rnd.uniform(0, 2 * math.pi)
        k = rnd.uniform(0, 1) ** 0.5
        x, y = cx + math.cos(a) * rx * k, cy + math.sin(a) * ry * k
        rr = r * rnd.uniform(0.75, 1.2)
        d.ellipse([x - rr, y - rr, x + rr, y + rr], fill=color)


def leafy_tree() -> Image.Image:
    """64 x 128: a round leafy tree, light from the upper left. Top half is tree_top, bottom tree_trunk."""
    import random
    rnd = random.Random(11)
    img = Image.new("RGBA", (T, 2 * T), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse([12, 110, 54, 124], fill=(0, 0, 0, 55))  # shadow
    d.polygon([(28, 120), (36, 120), (35, 84), (29, 84)], fill=BARK)  # trunk with a root flare
    d.polygon([(25, 121), (29, 112), (29, 121)], fill=BARK)
    d.polygon([(39, 121), (35, 112), (35, 121)], fill=BARK)
    d.line([(34, 86), (34, 118)], fill=BARK_DK, width=2)
    d.line([(31, 96), (24, 86)], fill=BARK, width=3)  # a branch
    _clumps(d, 32, 54, 24, 30, rnd, 26, 12, LEAF_DK)  # canopy: dark base, then lighter clumps up-left
    _clumps(d, 29, 49, 20, 25, rnd, 22, 10, LEAF)
    _clumps(d, 25, 42, 14, 17, rnd, 16, 7, LEAF_LT)
    for _ in range(26):  # sunlit leaf flecks
        x, y = rnd.uniform(12, 40), rnd.uniform(22, 60)
        d.rectangle([x, y, x + 2, y + 1], fill=LEAF_HI)
    for _ in range(30):  # dark gaps between leaves
        x, y = rnd.uniform(16, 54), rnd.uniform(40, 86)
        d.rectangle([x, y, x + 1, y + 1], fill=(28, 74, 42))
    return img


def fir_tree() -> Image.Image:
    """64 x 128: a tall Douglas fir in tiers, darkest on the shaded right side."""
    import random
    rnd = random.Random(5)
    img = Image.new("RGBA", (T, 2 * T), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse([10, 112, 54, 125], fill=(0, 0, 0, 60))
    d.rectangle([29, 100, 35, 121], fill=BARK)
    d.line([(34, 100), (34, 120)], fill=BARK_DK, width=2)
    tiers = [(2, 24, 8), (12, 40, 12), (24, 58, 16), (38, 78, 21), (54, 98, 26), (70, 112, 30)]
    for top, base, half in tiers:  # top to bottom, each lower tier in front of the one above
        bottom = []  # a ragged lower edge of drooping branch tips
        for i in range(9):
            x = 32 - half + 2 * half * i / 8
            bottom.append((x, base + (3 if i % 2 else -2)))
        d.polygon([(32, top), *reversed(bottom)], fill=FIR, outline=(18, 52, 40))
        right = [(x, y) for x, y in bottom if x >= 32]
        d.polygon([(32, top), *reversed(right), (32, base)], fill=FIR_DK)  # shaded right side
        d.line([(31, top + 3), (32 - half + 3, base - 1)], fill=FIR_LT, width=2)  # lit left edge
        for _ in range(7):  # needle texture
            x = rnd.uniform(32 - half * 0.75, 30)
            y = rnd.uniform(top + (base - top) * 0.45, base - 3)
            d.line([(x, y), (x - 3, y + 2)], fill=FIR_LT)
    return img


def bush_tile() -> Image.Image:
    """A round shrub."""
    import random
    rnd = random.Random(3)
    img = Image.new("RGBA", (T, T), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse([6, 46, 58, 60], fill=(0, 0, 0, 55))
    _clumps(d, 32, 36, 20, 14, rnd, 18, 9, LEAF_DK)
    _clumps(d, 29, 32, 16, 10, rnd, 14, 7, LEAF)
    _clumps(d, 25, 28, 9, 6, rnd, 8, 5, LEAF_LT)
    for _ in range(10):
        x, y = rnd.uniform(16, 36), rnd.uniform(20, 36)
        d.rectangle([x, y, x + 1, y + 1], fill=LEAF_HI)
    return img


# ---------------------------------------------------------------- the little playground (64-px detail)
PLAY_GREEN, PLAY_GREEN_DK, PLAY_GREEN_LT = (46, 120, 84), (28, 82, 58), (90, 168, 120)
MAROON, CREAM = (130, 40, 48), (232, 222, 196)
BARK_CHIP, BARK_CHIP_DK, BARK_CHIP_LT = (122, 84, 56), (92, 60, 40), (156, 114, 80)
FENCE_BOARD, FENCE_BOARD_DK = (150, 136, 118), (104, 92, 80)


def bark_tile() -> Image.Image:
    """Bark chips under the playset."""
    import random
    rnd = random.Random(5)
    img = Image.new("RGBA", (T, T), BARK_CHIP + (255,))
    d = ImageDraw.Draw(img)
    for _ in range(90):
        x, y = rnd.randrange(T), rnd.randrange(T)
        d.rectangle([x, y, x + rnd.randrange(2, 5), y + 1], fill=rnd.choice([BARK_CHIP_DK, BARK_CHIP_LT]))
    return img


def play_path_tile() -> Image.Image:
    """Dark asphalt for the little curving path from the sidewalk."""
    import random
    rnd = random.Random(6)
    img = Image.new("RGBA", (T, T), (62, 62, 64, 255))
    d = ImageDraw.Draw(img)
    for _ in range(60):
        x, y = rnd.randrange(T), rnd.randrange(T)
        d.point((x, y), fill=rnd.choice([(48, 48, 50), (84, 84, 86)]))
    return img


def tall_fence_tile() -> Image.Image:
    """A tall, weathered wood privacy fence: gray-brown boards with a top rail."""
    img = Image.new("RGBA", (T, T), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 56, T - 1, 63], fill=(0, 0, 0, 50))  # shadow at the foot
    for x in range(0, T, 8):
        shade = FENCE_BOARD if (x // 8) % 3 else (138, 124, 108)
        d.rectangle([x, 4, x + 7, 58], fill=shade, outline=FENCE_BOARD_DK)
    d.rectangle([0, 2, T - 1, 7], fill=(122, 108, 92), outline=FENCE_BOARD_DK)  # top rail
    d.line([(0, 32), (T - 1, 32)], fill=FENCE_BOARD_DK)
    return img


def sapling() -> Image.Image:
    """64 x 128: a young street tree with a thin trunk staked in a ring of bark."""
    import random
    rnd = random.Random(21)
    img = Image.new("RGBA", (T, 2 * T), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse([14, 110, 50, 124], fill=BARK_CHIP, outline=BARK_CHIP_DK)  # the bark ring
    d.rectangle([31, 70, 33, 118], fill=BARK)  # thin trunk
    d.line([(26, 84), (26, 118)], fill=(170, 140, 100), width=2)  # stake
    _clumps(d, 32, 58, 16, 20, rnd, 16, 8, LEAF_DK)
    _clumps(d, 30, 54, 13, 16, rnd, 14, 7, LEAF)
    _clumps(d, 27, 50, 9, 10, rnd, 8, 5, LEAF_LT)
    return img


def playset() -> Image.Image:
    """3 x 3 tiles: a little playset on bark chips. Red and cream posts, a green roof, a climbing
    wall and a curly green slide."""
    img, d = _canvas("playset")
    W, H = img.size
    d.ellipse([6, H - 40, W - 6, H - 4], fill=(0, 0, 0, 40))
    # deck on posts
    d.rectangle([40, 92, 128, 108], fill=(150, 110, 70), outline=OUTLINE)
    for x, color in ((42, MAROON), (70, CREAM), (98, CREAM), (122, MAROON)):
        d.rectangle([x, 40, x + 6, 164], fill=color, outline=OUTLINE)
    # green roof
    d.polygon([(30, 44), (84, 10), (138, 44)], fill=PLAY_GREEN, outline=OUTLINE)
    d.line([(84, 12), (84, 42)], fill=PLAY_GREEN_LT, width=2)
    d.line([(30, 44), (138, 44)], fill=PLAY_GREEN_DK, width=3)
    # rails on the deck
    for x in range(48, 122, 10):
        d.line([(x, 76), (x, 92)], fill=MAROON, width=2)
    d.line([(46, 76), (124, 76)], fill=MAROON, width=3)
    # climbing wall with holds (left)
    d.polygon([(8, 170), (40, 108), (50, 108), (22, 172)], fill=PLAY_GREEN, outline=OUTLINE)
    for k in range(4):
        y = 120 + k * 12
        x = 40 - k * 6
        d.ellipse([x - 3, y - 3, x + 3, y + 3], fill=(240, 200, 40))
    # the curly green slide (right): a band that sweeps out and down
    pts = []
    import math as _m
    for i in range(0, 41):
        t = i / 40
        a = _m.pi * 0.95 * t
        pts.append((128 + 44 * _m.sin(a), 100 + 70 * t + 10 * _m.sin(a * 2)))
    for w, color in ((20, OUTLINE), (16, PLAY_GREEN), (8, PLAY_GREEN_LT)):
        d.line(pts, fill=color, width=w, joint="curve")
    d.ellipse([pts[-1][0] - 12, pts[-1][1] - 6, pts[-1][0] + 12, pts[-1][1] + 8], fill=PLAY_GREEN, outline=OUTLINE)
    # a little ladder under the deck
    for y in range(116, 160, 10):
        d.line([(72, y), (96, y)], fill=CREAM, width=3)
    return img


def picnic() -> Image.Image:
    """2 x 1 tiles: a wooden picnic table with a bench on each side, seen from above at an angle."""
    img, d = _canvas("picnic")
    W, H = img.size
    wood, wood_dk, wood_lt = (150, 104, 66), (100, 68, 44), (184, 136, 92)
    d.ellipse([8, H - 12, W - 8, H - 2], fill=(0, 0, 0, 45))
    d.rectangle([12, 6, W - 12, 14], fill=wood, outline=wood_dk)  # far bench
    d.rectangle([6, 20, W - 6, 40], fill=wood_lt, outline=wood_dk)  # table top
    for x in range(6, W - 6, 14):
        d.line([(x, 20), (x, 40)], fill=wood)
    d.rectangle([12, 46, W - 12, 54], fill=wood, outline=wood_dk)  # near bench
    for x in (22, W - 26):
        d.line([(x, 40), (x + 4, 58)], fill=wood_dk, width=3)
    return img


def nature_tiles() -> dict:
    """Tree and bush tiles at full 64-px detail, by tile name."""
    leafy, fir, young = leafy_tree(), fir_tree(), sapling()
    return {"tree_top": leafy.crop((0, 0, T, T)), "tree_trunk": leafy.crop((0, T, T, 2 * T)),
            "fir_top": fir.crop((0, 0, T, T)), "fir_trunk": fir.crop((0, T, T, 2 * T)), "bush": bush_tile(),
            "sapling_top": young.crop((0, 0, T, T)), "sapling_trunk": young.crop((0, T, T, 2 * T))}


# ---------------------------------------------------------------- yard fences (aged cedar planks)
# The neighborhood's yard fences are tall cedar plank privacy fences, weathered silver-brown, with
# a few newer, warmer boards where planks were replaced (user, Dec 20).
CEDAR_OLD = [(139, 124, 106), (128, 114, 98), (148, 132, 112), (120, 108, 94)]
CEDAR_NEW = [(166, 126, 92), (174, 134, 98)]
CEDAR_DK = (86, 74, 64)
CEDAR_RAIL = (110, 96, 82)


def _cedar_boards(d, x0, x1, top, bottom, seed):
    """Vertical planks between x0 and x1, each its own weathered shade, with grain lines and knots."""
    import random
    rnd = random.Random(seed)
    for i, x in enumerate(range(x0, x1, 7)):
        new = rnd.random() < 0.12
        shade = rnd.choice(CEDAR_NEW if new else CEDAR_OLD)
        xr = min(x + 6, x1 - 1)
        dip = rnd.choice((0, 0, 1, 2))  # boards are not all exactly the same height
        d.rectangle([x, top + dip, xr, bottom], fill=shade, outline=CEDAR_DK)
        grain = tuple(max(0, c - 14) for c in shade)
        d.line([(x + 3, top + dip + 4), (x + 3, bottom - 3)], fill=grain)
        if rnd.random() < 0.3:
            ky = rnd.randrange(top + 10, bottom - 8)
            d.rectangle([x + 2, ky, x + 3, ky + 1], fill=CEDAR_DK)


def cedar_fence_tile() -> Image.Image:
    """One tile of tall cedar plank fence: planks, a top cap rail and posts at both edges."""
    img = Image.new("RGBA", (T, T), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 56, T - 1, 63], fill=(0, 0, 0, 55))  # shadow at the foot
    _cedar_boards(d, 1, T - 1, 6, 58, seed=7)
    d.rectangle([0, 3, T - 1, 7], fill=CEDAR_RAIL, outline=CEDAR_DK)  # cap rail
    for x in (0, T - 5):  # posts
        d.rectangle([x, 1, x + 4, 60], fill=(104, 90, 78), outline=CEDAR_DK)
    return img


def cedar_gate_overlay() -> Image.Image:
    """A matching cedar gate (transparent around it, pasted over a grass tile): planks, a Z brace,
    hinges and a latch."""
    img = Image.new("RGBA", (T, T), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rectangle([4, 56, T - 5, 63], fill=(0, 0, 0, 45))
    _cedar_boards(d, 6, T - 6, 8, 58, seed=11)
    for y in (16, 46):  # rails
        d.rectangle([6, y, T - 7, y + 3], fill=CEDAR_RAIL, outline=CEDAR_DK)
    d.line([(8, 46), (T - 9, 19)], fill=CEDAR_RAIL, width=4)  # Z brace
    d.line([(8, 46), (T - 9, 19)], fill=CEDAR_DK, width=1)
    for y in (17, 47):  # black hinges
        d.rectangle([6, y, 14, y + 2], fill=(40, 38, 40))
    d.rectangle([T - 13, 30, T - 9, 34], fill=(200, 200, 190), outline=(60, 60, 60))  # latch
    for x in (0, T - 5):  # posts
        d.rectangle([x, 1, x + 4, 60], fill=(104, 90, 78), outline=CEDAR_DK)
    return img


def _side_run(d, light, mid, dark, post, posts=True):
    """A fence running up and down the screen, seen edge-on in 3/4 view: a narrow strip (the boards'
    top edges and the cap rail) with its shadow on the grass to the right, and a post at the tile's
    top so runs of tiles read as one fence. Lines up with the posts of the face-on tile."""
    d.rectangle([37, 0, 44, T - 1], fill=(0, 0, 0, 45))  # shadow on the grass
    d.rectangle([26, 0, 37, T - 1], fill=mid, outline=dark)
    d.line([(27, 0), (27, T - 1)], fill=light, width=2)  # lit cap rail along the top edge
    for y in range(5, T, 7):  # board ends along the run
        d.line([(30, y), (36, y)], fill=dark)
    if posts:
        d.rectangle([24, 0, 39, 9], fill=post, outline=dark)
        d.line([(25, 1), (38, 1)], fill=light)


def cedar_fence_side_tile() -> Image.Image:
    """The cedar plank fence running up and down the screen (edge-on)."""
    img = Image.new("RGBA", (T, T), (0, 0, 0, 0))
    _side_run(ImageDraw.Draw(img), (170, 152, 130), CEDAR_OLD[0], CEDAR_DK, (104, 90, 78))
    return img


def cedar_gate_side_overlay() -> Image.Image:
    """A cedar gate in a fence running up and down the screen, seen edge-on: lighter new boards
    between two posts, a black hinge and a latch (transparent around it, over grass)."""
    img = Image.new("RGBA", (T, T), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    _side_run(d, (196, 160, 122), CEDAR_NEW[0], CEDAR_DK, (104, 90, 78), posts=False)
    for y in (0, T - 10):  # gate posts at both ends
        d.rectangle([24, y, 39, y + 9], fill=(104, 90, 78), outline=CEDAR_DK)
    d.rectangle([22, 14, 26, 18], fill=(40, 38, 40))  # hinge
    d.rectangle([22, T - 20, 26, T - 16], fill=(200, 200, 190), outline=(60, 60, 60))  # latch
    return img


def tall_fence_side_tile() -> Image.Image:
    """The playground's tall gray-brown privacy fence running up and down the screen."""
    img = Image.new("RGBA", (T, T), (0, 0, 0, 0))
    _side_run(ImageDraw.Draw(img), (160, 146, 128), FENCE_BOARD, FENCE_BOARD_DK, (122, 108, 92))
    return img


def wire_fence_side_tile() -> Image.Image:
    """The field fence running up and down the screen: woven wire seen edge-on, a post, the electric strand."""
    img = Image.new("RGBA", (T, T), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for x in (30, 33):
        d.line([(x, 0), (x, T - 1)], fill=(150, 156, 160))
    d.line([(36, 0), (36, T - 1)], fill=(210, 212, 214))  # the electric strand
    d.rectangle([28, 10, 35, 30], fill=(126, 92, 62), outline=(74, 52, 36))  # post (seen from above, a bit of its face)
    d.rectangle([35, 12, 39, 16], fill=(240, 200, 40), outline=(160, 120, 20))  # insulator
    return img


def gate_sheet() -> Image.Image:
    """4 frames (64 x 64 each) of the cedar gate swinging open, hinged on its left post: closed,
    turning, nearly edge-on, open. The game plays them forward to open and backward to close
    (the right half of a double gate is the same picture flipped)."""
    closed = cedar_gate_overlay()
    sheet = Image.new("RGBA", (4 * T, T), (0, 0, 0, 0))
    sheet.alpha_composite(closed, (0, 0))
    panel = closed.crop((5, 0, T - 5, T))  # the gate between its posts
    for k, w in enumerate((36, 16, 6), start=1):
        f = Image.new("RGBA", (T, T), (0, 0, 0, 0))
        d = ImageDraw.Draw(f)
        for x in (0, T - 5):  # the posts stay put
            d.rectangle([x, 1, x + 4, 60], fill=(104, 90, 78), outline=CEDAR_DK)
        swung = panel.resize((w, T), Image.NEAREST)
        f.alpha_composite(swung, (5, 0 if k < 3 else 4))
        sheet.alpha_composite(f, (k * T, 0))
    return sheet


def gate_side_sheet() -> Image.Image:
    """4 frames of the edge-on gate (in a fence running up and down) swinging open into the yard,
    hinged on its top post: the edge-on strip gets shorter while the gate's face turns toward us."""
    closed = cedar_gate_side_overlay()
    face = cedar_gate_overlay().crop((5, 0, T - 5, T))
    sheet = Image.new("RGBA", (4 * T, T), (0, 0, 0, 0))
    sheet.alpha_composite(closed, (0, 0))
    for k, (strip, w) in enumerate(((30, 14), (12, 24), (0, 30)), start=1):
        f = Image.new("RGBA", (T, T), (0, 0, 0, 0))
        d = ImageDraw.Draw(f)
        if strip:
            d.rectangle([26, 10, 37, 10 + strip], fill=CEDAR_NEW[0], outline=CEDAR_DK)
        f.alpha_composite(face.resize((w, 40), Image.NEAREST), (34, 8))
        for y in (0, T - 10):  # the posts stay put
            d.rectangle([24, y, 39, y + 9], fill=(104, 90, 78), outline=CEDAR_DK)
        sheet.alpha_composite(f, (k * T, 0))
    return sheet


TILE_DRAW.update({"fence_v": cedar_fence_side_tile, "tall_fence_v": tall_fence_side_tile, "wire_fence_v": wire_fence_side_tile})


def fence_joint_tile(base: str, mask: int) -> Image.Image:
    """A face-on fence tile where a fence running up and down the screen meets it (a corner or a T).

    mask: 1 = fence to the left, 2 = to the right, 4 = above, 8 = below (see FENCE_JOINTS). On a side
    with no fence beside it the boards stop at a corner post in the middle of the tile, the same
    place the edge-on run's strip sits (x 26 to 37), and the edge-on strip is joined on above and
    below the boards, so the two runs share one post with no gap or overhang."""
    face = {"fence": cedar_fence_tile, "tall_fence": tall_fence_tile, "wire_fence": wire_fence_tile}[base]()
    side = {"fence": cedar_fence_side_tile, "tall_fence": tall_fence_side_tile, "wire_fence": wire_fence_side_tile}[base]()
    left, right = 26, 37  # the edge-on strip's left and right edges
    img = Image.new("RGBA", (T, T), (0, 0, 0, 0))
    # the edge-on run going away (above) is behind the boards; the one coming closer (below) is in front
    if mask & 4:
        img.alpha_composite(side.crop((0, 0, T, T // 2)), (0, 0))
    keep = face.copy()
    if not mask & 1:
        keep.paste((0, 0, 0, 0), (0, 0, left, T))
    if not mask & 2:
        keep.paste((0, 0, 0, 0), (right + 1, 0, T, T))
    img.alpha_composite(keep)
    if mask & 8:
        img.alpha_composite(side.crop((0, T // 2 + 24, T, T)), (0, T // 2 + 24))
    d = ImageDraw.Draw(img)
    if base == "wire_fence":  # the wire fence already has its post in the middle; just add the insulator back
        d.rectangle([28, 10, 35, 58], fill=(126, 92, 62), outline=(74, 52, 36))
        d.rectangle([35, 12, 39, 16], fill=(240, 200, 40), outline=(160, 120, 20))
    else:
        post, dark = ((104, 90, 78), CEDAR_DK) if base == "fence" else ((122, 108, 92), FENCE_BOARD_DK)
        d.rectangle([left - 1, 1, right + 1, 60], fill=post, outline=dark)
        d.line([(left, 2), (right, 2)], fill=(170, 152, 130))
    return img


TILE_DRAW.update({f"{b}_j{m}": (lambda b=b, m=m: fence_joint_tile(b, m))
                  for b in ("fence", "tall_fence", "wire_fence") for m in range(16) if m & 12})


# ---------------------------------------------------------------- the cemetery behind the church
STONE, STONE_LT, STONE_DK = (168, 170, 172), (198, 200, 202), (110, 112, 118)


def headstone_tile(flowers: bool = False) -> Image.Image:
    """A small, plain rounded headstone on the lawn (transparent around it), seen from the front.
    With flowers: a little bunch of bright flowers at its foot."""
    img = Image.new("RGBA", (T, T), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse([16, 50, 48, 60], fill=(0, 0, 0, 50))  # shadow
    d.rectangle([20, 26, 44, 54], fill=STONE, outline=OUTLINE)
    d.ellipse([20, 14, 44, 38], fill=STONE, outline=OUTLINE)
    d.rectangle([21, 26, 43, 53], fill=STONE)  # hide the circle's lower outline
    d.line([(24, 22), (24, 50)], fill=STONE_LT, width=2)  # light on the left edge
    d.line([(41, 26), (41, 52)], fill=STONE_DK)  # shade on the right
    for y in (30, 35, 40):  # a few lines of worn lettering (no real names)
        d.line([(27, y), (37, y)], fill=STONE_DK)
    d.rectangle([18, 52, 46, 56], fill=STONE_DK, outline=OUTLINE)  # base
    if flowers:
        for x, c in ((22, (236, 92, 120)), (28, (250, 210, 70)), (34, (236, 92, 120)), (40, (150, 110, 220))):
            d.line([(x, 58), (x, 54)], fill=(60, 130, 60))
            d.ellipse([x - 3, 50, x + 3, 56], fill=c, outline=(120, 60, 70))
            d.point((x, 53), fill=(255, 250, 220))
    return img
