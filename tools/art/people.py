"""Detailed 64 x 96 walking sprites for people, drawn from a short description.

Each person is a dict of colors and styles (see PEOPLE at the bottom), matched by hand to the
family photos: hair color and shape, eye color, glasses, beard, and the outfit colors the family
picked. The sheet layout is 3 columns (stand, step, step) x 4 rows (down, left, right, up).
Touch them up by hand in Aseprite if you like; re-running `npm run art` overwrites them.
"""
from __future__ import annotations

from PIL import Image, ImageDraw

W, H = 64, 96
OUTLINE = (40, 30, 44, 255)
WHITE = (255, 255, 255)
PUPIL = (25, 20, 30)


def sh(c, k=0.78):
    return tuple(max(0, int(v * k)) for v in c[:3])


def lt(c, k=1.18):
    return tuple(min(255, int(v * k + 8)) for v in c[:3])


def person_sheet(p: dict) -> Image.Image:
    sheet = Image.new("RGBA", (W * 3, H * 4), (0, 0, 0, 0))
    for row, facing in enumerate(["down", "left", "right", "up"]):
        for f in range(3):
            fr = frame(p, "left" if facing == "right" else facing, f)
            if facing == "right":
                fr = fr.transpose(Image.FLIP_LEFT_RIGHT)
            sheet.alpha_composite(fr, (f * W, row * H))
    return sheet


def frame(p: dict, facing: str, f: int) -> Image.Image:
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    step = [0, 1, -1][f]
    bob = 0 if f == 0 else -2
    skin = p["skin"]
    hair = p["hair"]
    top, bottom = p["top"], p["bottom"]
    shoes = p.get("shoes", (70, 70, 80))
    style = p.get("hair_style", "long")
    outfit = p.get("outfit", "tee")

    def R(x0, y0, x1, y1, c, r=0, b=True):
        o = bob if b else 0
        if r:
            d.rounded_rectangle([x0, y0 + o, x1, y1 + o], r, fill=c)
        else:
            d.rectangle([x0, y0 + o, x1, y1 + o], fill=c)

    def E(x0, y0, x1, y1, c, b=True):
        o = bob if b else 0
        d.ellipse([x0, y0 + o, x1, y1 + o], fill=c)

    def L(pts, c, w=1, b=True):
        o = bob if b else 0
        d.line([(x, y + o) for x, y in pts], fill=c, width=w)

    def PG(pts, c, b=True):
        o = bob if b else 0
        d.polygon([(x, y + o) for x, y in pts], fill=c)

    side = facing == "left"
    hx0, hx1 = (16, 45) if side else (17, 46)  # head box

    # ---------------- hair behind the head
    long_end = {"long": 58, "wavy": 62}.get(style)
    if long_end:
        long_end += p.get("hair_len", 0)
    if long_end and facing != "up":
        if side:
            R(28, 10, 50, long_end, sh(hair, 0.68), 7)
        else:
            R(13, 10, 50, long_end, sh(hair, 0.68), 8)
    if style == "pony" and side:
        PG([(44, 16), (52, 20), (54, 40), (48, 46), (45, 30)], sh(hair, 0.75))

    # ---------------- legs and shoes
    def leg(x, lift, back=False):
        col = sh(bottom, 0.82) if back else bottom
        sk = sh(skin, 0.85) if back else skin
        ytop = 66
        if p.get("dress"):
            R(x, 72, x + 7, 86 - lift, sk, b=False)
        elif p.get("shorts"):
            R(x, ytop, x + 7, 74, col, b=False)
            R(x + 1, 75, x + 6, 86 - lift, sk, b=False)
            if p.get("socks"):
                R(x + 1, 81 - lift, x + 6, 86 - lift, p["socks"], b=False)
        else:
            R(x, ytop, x + 7, 86 - lift, col, b=False)
            L([(x + 1, ytop), (x + 1, 85 - lift)], lt(col, 1.12), b=False)
        sx0 = x - (2 if side else 1)
        if p.get("boots"):  # tall boots: shaft up the shin, laces down the front
            bc = shoes if not back else sh(shoes, 0.85)
            R(x, 76 - lift, x + 7, 88 - lift, bc, 2, b=False)
            L([(x + 1, 76 - lift), (x + 6, 76 - lift)], sh(bc, 0.8), b=False)
            for yy in (79, 82):
                L([(x + 2, yy - lift), (x + 5, yy - lift)], sh(bc, 0.72), b=False)
        R(sx0, 85 - lift, x + 8, 91 - lift, shoes if not back else sh(shoes, 0.85), 2, b=False)
        L([(sx0 + 1, 90 - lift), (x + 7, 90 - lift)], sh(shoes, 0.6), b=False)
        if p.get("shoe_trim"):
            L([(sx0 + 1, 87 - lift), (x + 7, 87 - lift)], p["shoe_trim"], b=False)

    if side:
        leg(28 - step * 4, 0, back=True)
        leg(28 + step * 4, max(step, 0) * 2)
    else:
        leg(22, max(step, 0) * 3)
        leg(34, max(-step, 0) * 3, back=True)

    # ---------------- torso
    slim = 2 if p.get("slim") else -2 if p.get("broad") else 0
    tx0, tx1 = (22 + slim, 42 - slim) if side else (18 + slim, 45 - slim)
    if p.get("dress"):
        PG([(tx0, 44), (tx1, 44), (tx1 + 4, 74), (tx0 - 4, 74)], top)
        PG([(tx1 - 5, 44), (tx1, 44), (tx1 + 4, 74), (tx1 - 3, 74)], sh(top, 0.85))
        L([(tx0 - 3, 72), (tx1 + 3, 72)], sh(top, 0.7), 2)
    R(tx0, 42, tx1, 68, top, 5)
    R(tx1 - 5, 44, tx1, 66, sh(top, 0.85), 3)
    if p.get("plaid"):
        pl = p["plaid"]
        for x in range(tx0 + 2, tx1, 5):
            L([(x, 43), (x, 67)], pl)
        for y in (48, 54, 60, 66):
            L([(tx0, y), (tx1, y)], pl)
        for x in range(tx0 + 4, tx1, 5):
            for y in (51, 57, 63):
                d.point((x, y + bob), fill=sh(pl, 0.8))
    if not p.get("dress") and outfit not in ("cardigan", "jacket"):
        L([(tx0 + 4, 60), (tx0 + 12, 62)], sh(top, 0.82))  # folds
        L([(tx1 - 10, 56), (tx1 - 4, 58)], sh(top, 0.82))
    if facing == "down":
        if outfit in ("tee", "cardigan", "jacket") or p.get("dress"):
            PG([(27, 42), (36, 42), (31.5, 47)], skin)
            L([(27, 42), (31.5, 47), (36, 42)], sh(top, 0.7))
        if outfit == "tank":
            R(18, 42, 22, 50, skin); R(41, 42, 45, 50, skin); R(24, 42, 39, 44, skin)
        if outfit == "shirt":
            PG([(26, 42), (31, 47), (28, 49)], lt(top, 1.25)); PG([(37, 42), (32, 47), (35, 49)], lt(top, 1.25))
            L([(31.5, 47), (31.5, 67)], sh(top, 0.6))
            for y in (52, 58, 64):
                d.point((33, y + bob), fill=WHITE)
        if outfit == "hoodie":
            R(23, 41, 40, 45, sh(top, 0.85), 3)  # hood rim
            L([(28, 45), (28, 53)], WHITE); L([(35, 45), (35, 53)], WHITE)  # strings
            R(24, 58, 39, 66, sh(top, 0.86), 3)  # pocket
        if p.get("print"):
            draw_print(d, p["print"], p.get("print_shape", "heart"), 31, 52 + bob)
    if facing == "up" and outfit == "hoodie":
        R(21, 40, 42, 50, sh(top, 0.85), 5)
    if side and outfit == "hoodie":
        R(32, 40, 42, 48, sh(top, 0.85), 4)
    if outfit in ("cardigan", "jacket"):
        cg = p.get("cardigan") or p["jacket"]
        puffy = outfit == "jacket"
        trim = p.get("jacket_trim", sh(cg, 0.7))
        w = 2 if puffy else 0  # a puffy jacket sticks out past the body
        if facing == "down":
            R(18 - w, 42, 27, 69, cg, 4); R(36, 42, 45 + w, 69, sh(cg, 0.86), 4)
            if puffy:
                L([(26, 42), (26, 69)], trim, 2); L([(37, 42), (37, 69)], trim, 2)  # zip edges
                for y in (50, 57, 64):  # quilting
                    L([(18 - w, y), (24, y)], sh(cg, 0.8)); L([(39, y), (45 + w, y)], sh(cg, 0.72))
                R(20 - w, 41, 27, 44, trim, 2); R(36, 41, 43 + w, 44, trim, 2)  # collar
            else:
                for y in (50, 56, 62):
                    E(26, y, 28, y + 2, lt(cg, 1.3))
            L([(20 - w, 67), (26, 67)], sh(cg, 0.7)); L([(37, 67), (44 + w, 67)], sh(cg, 0.65))
        elif facing == "up":
            R(18 - w, 42, 45 + w, 69, cg, 5); R(40, 44, 45 + w, 67, sh(cg, 0.86), 3)
            if puffy:
                R(22, 40, 41, 45, trim, 3)  # hood rim
                for y in (52, 60):
                    L([(18 - w, y), (45 + w, y)], sh(cg, 0.8))
        else:
            R(28 - w, 42, 42 + w, 69, cg, 4); R(38, 44, 42 + w, 67, sh(cg, 0.86), 3)
            if puffy:
                R(32, 40, 42, 46, trim, 3)
                for y in (52, 60):
                    L([(28 - w, y), (42 + w, y)], sh(cg, 0.8))

    # ---------------- arms
    sleeve = skin if outfit == "tank" else p.get("cardigan", top) if outfit == "cardigan" else p.get("jacket", top) if outfit == "jacket" else top
    short_sleeve = outfit in ("tee",) or p.get("dress")
    if not side:
        for x, sgn, k in ((12 + slim, 1, 1.0), (46 - slim, -1, 0.86)):
            sw = step * 2 * sgn
            R(x, 43 + sw, x + 5, 52 + sw if short_sleeve else 63 + sw, sh(sleeve, k), 2)
            if short_sleeve:
                R(x, 52 + sw, x + 5, 63 + sw, sh(skin, k), 2)
            if outfit == "jacket":  # puffy sleeve: quilting and a cuff
                L([(x, 53 + sw), (x + 5, 53 + sw)], sh(sleeve, k * 0.8))
                R(x, 60 + sw, x + 5, 63 + sw, sh(p.get("jacket_trim", sleeve), k), 1)
            E(x - 1, 61 + sw, x + 6, 68 + sw, sh(skin, k))
            if p.get("bracelet") and sgn == 1:
                L([(x, 60 + sw), (x + 5, 60 + sw)], p["bracelet"], 2)
    else:
        ax = 30 - step * 3
        R(ax, 43, ax + 7, 54 if short_sleeve else 64, sh(sleeve, 0.92), 3)
        if outfit == "jacket":
            L([(ax, 53), (ax + 7, 53)], sh(sleeve, 0.75))
            R(ax, 60, ax + 7, 63, p.get("jacket_trim", sleeve), 1)
        if short_sleeve:
            R(ax, 54, ax + 7, 64, skin, 3)
        E(ax - 1, 61, ax + 7, 68, skin)

    # ---------------- neck and head
    R(28, 35, 35, 43, sh(skin, 0.86))
    if side:
        R(hx0, 8, hx1, 39, skin, 10)
        R(hx1 - 6, 12, hx1, 36, sh(skin, 0.9), 4)
        PG([(hx0 + 1, 25), (hx0 - 3, 30), (hx0 + 1, 31)], skin)  # nose
        E(35, 22, 40, 29, sh(skin, 0.9))  # ear
    else:
        R(hx0, 8, hx1, 39, skin, 10)
        R(hx1 - 6, 12, hx1, 36, sh(skin, 0.9), 4)
        E(hx0 - 2, 22, hx0 + 2, 28, skin)
        E(hx1 - 2, 22, hx1 + 2, 28, sh(skin, 0.9))

    # ---------------- face
    eye = p.get("eye", (100, 75, 55))
    brow = sh(hair, 0.8) if sum(hair) < 450 else sh(hair, 0.62)
    blush = p.get("blush", (245, 168, 170))
    mouth = p.get("mouth", (190, 90, 95))
    if facing == "down":
        for ex in (23, 35):
            E(ex, 21, ex + 6, 28, WHITE)
            E(ex + 1, 22, ex + 5, 28, eye)
            E(ex + 2, 23, ex + 4, 27, PUPIL)
            d.point((ex + 2, 23 + bob), fill=WHITE)
            L([(ex, 21), (ex + 6, 21)], OUTLINE[:3])
            L([(ex, 17), (ex + 6, 16)], brow, 2)
        d.point((31, 29 + bob), fill=sh(skin, 0.78))
        L([(30, 30), (32, 30)], sh(skin, 0.8))
        if not p.get("beard"):
            E(20, 29, 24, 32, blush)
            E(39, 29, 43, 32, blush)
        d.arc([27, 30 + bob, 36, 36 + bob], 20, 160, fill=mouth, width=2)
    elif side:
        E(hx0 + 3, 21, hx0 + 9, 28, WHITE)
        E(hx0 + 3, 22, hx0 + 7, 28, eye)
        E(hx0 + 3, 23, hx0 + 6, 27, PUPIL)
        d.point((hx0 + 4, 23 + bob), fill=WHITE)
        L([(hx0 + 3, 21), (hx0 + 9, 21)], OUTLINE[:3])
        L([(hx0 + 2, 17), (hx0 + 9, 16)], brow, 2)
        if not p.get("beard"):
            E(hx0 + 7, 29, hx0 + 11, 32, blush)
        d.arc([hx0, 30 + bob, hx0 + 7, 35 + bob], 30, 120, fill=mouth, width=2)

    # ---------------- beard
    if p.get("beard") and facing != "up":
        b = p["beard"]
        if facing == "down":
            if p.get("trim_beard"):  # a short, trimmed beard that stays on the jaw
                PG([(18, 25), (21, 25), (24, 32), (31, 34), (39, 32), (42, 25), (45, 25), (44, 33), (38, 39), (25, 39), (19, 33)], b)
            else:
                PG([(17, 24), (21, 24), (24, 33), (31, 35), (39, 33), (42, 24), (46, 24), (45, 35), (38, 42), (25, 42), (18, 35)], b)
            if p.get("long_beard"):  # a fuller beard down onto the chest
                PG([(19, 34), (45, 34), (42, 45), (35, 49), (28, 49), (21, 45)], b)
            PG([(25, 31), (31, 29), (38, 31), (36, 33), (27, 33)], b)  # moustache
            d.arc([27, 32 + bob, 36, 37 + bob], 20, 160, fill=mouth, width=2)
            for x in range(20, 44, 4):
                d.point((x, (36 if p.get("trim_beard") else 38) + bob), fill=sh(b, 0.8))
            if p.get("beard_gray"):  # gray streaks
                spots = ((22, 34), (26, 37), (30, 36), (34, 37), (38, 36), (41, 33), (29, 33)) if p.get("trim_beard") else \
                    ((22, 37), (26, 41), (30, 44), (34, 40), (38, 44), (41, 37), (29, 39), (36, 47))
                for x, y in spots:
                    d.point((x, y + bob), fill=p["beard_gray"])
                    d.point((x, y + 1 + bob), fill=p["beard_gray"])
        else:
            if p.get("trim_beard"):
                PG([(hx0 + 2, 29), (hx0 + 14, 27), (hx0 + 20, 25), (hx0 + 20, 34), (hx0 + 10, 39), (hx0 + 2, 36)], b)
            else:
                PG([(hx0 + 2, 29), (hx0 + 14, 27), (hx0 + 20, 24), (hx0 + 20, 36), (hx0 + 10, 42), (hx0 + 2, 38)], b)
            if p.get("long_beard"):
                PG([(hx0 + 2, 36), (hx0 + 16, 38), (hx0 + 10, 48), (hx0 + 3, 46)], b)
            if p.get("beard_gray"):
                for x, y in (((6, 32), (10, 36), (14, 31)) if p.get("trim_beard") else ((6, 33), (10, 38), (14, 31), (7, 43))):
                    d.point((hx0 + x, y + bob), fill=p["beard_gray"])
            d.arc([hx0, 31 + bob, hx0 + 7, 35 + bob], 30, 120, fill=mouth, width=2)

    # ---------------- glasses
    if p.get("glasses"):
        g = p.get("glasses_color", (60, 40, 40))
        o = bob
        if facing == "down":
            big = 1 if p.get("big_glasses") else 0
            for ex in (22, 34):
                d.rounded_rectangle([ex - big, 19 + o - big, ex + 8 + big, 29 + o], 3, outline=g, width=2)
            L([(30, 23), (34, 23)], g, 2)
            L([(17, 22), (22, 22)], g); L([(42, 22), (46, 22)], g)
        elif side:
            d.rounded_rectangle([hx0 + 2, 19 + o, hx0 + 10, 29 + o], 2, outline=g, width=2)
            L([(hx0 + 10, 22), (hx0 + 22, 22)], g)

    # ---------------- hair on top
    hl = lt(hair, 1.35)
    hs = sh(hair, 0.82)
    if facing == "up":
        R(14, 5, 49, 38, hair, 12)
        for x in (20, 28, 36):
            d.arc([x, 6 + bob, x + 10, 22 + bob], 200, 300, fill=hl)
        if long_end:
            R(14, 30, 49, long_end, hair, 8)
            R(42, 14, 49, long_end - 2, hs, 4)
            for x in (22, 31, 40):
                L([(x, 36), (x, long_end - 4)], hs)
        if style == "updo":
            E(22, 0, 41, 14, hair); d.arc([24, 1 + bob, 36, 10 + bob], 200, 320, fill=hl)
        if style == "pony":
            R(26, 34, 37, 54, hs, 5)
            R(27, 33, 36, 36, p.get("tie", (220, 70, 90)))
        if style == "short":
            R(16, 30, 47, 38, hs, 4)
    elif facing == "down":
        d.pieslice([14, 3 + bob, 50, 38 + bob], 180, 360, fill=hair)
        if p.get("part", "side") == "side":
            PG([(16, 14), (36, 11), (22, 22), (17, 24)], hair)
            PG([(36, 11), (48, 14), (48, 23), (42, 16)], hair)
        elif p.get("part") == "center":  # hair parted in the middle, falling to both sides
            PG([(31, 8), (16, 14), (16, 26), (22, 16)], hair)
            PG([(32, 8), (47, 14), (47, 26), (41, 16)], hair)
            L([(31, 6), (31, 9)], lt(hair, 1.3))  # soft part line, a hint of lighter hair
        else:
            R(17, 12, 46, 19, hair, 3)  # bangs
            for x in range(19, 45, 5):
                PG([(x, 18), (x + 5, 18), (x + 2, 21)], hair)
        for x in (20, 27, 34):
            d.arc([x, 4 + bob, x + 10, 20 + bob], 200, 300, fill=hl)
        if style == "short":
            R(14, 14, 18, 26, hair, 2)
            R(45, 14, 49, 26, hs, 2)
        if long_end:
            R(13, 16, 18, long_end - 2, hair, 3)
            R(45, 16, 50, long_end - 2, hs, 3)
            L([(14, 22), (14, long_end - 6)], hl)
            if style == "wavy":
                for y in range(22, long_end - 2, 6):
                    d.arc([10, y + bob, 18, y + 6 + bob], 270, 90, fill=hl)
                    d.arc([45, y + 3 + bob, 53, y + 9 + bob], 90, 270, fill=hs)
            PG([(13, long_end - 4), (19, long_end), (13, long_end + 2)], hair)
            PG([(50, long_end - 4), (44, long_end), (50, long_end + 2)], hs)
        if style == "updo":
            E(22, -2, 41, 12, hair)
            d.arc([24, -1 + bob, 36, 8 + bob], 200, 320, fill=hl)
            R(14, 14, 18, 24, hair, 2); R(45, 14, 49, 24, hs, 2)
            L([(16, 24), (14, 32), (16, 36)], hair, 2)  # loose strands by the face
            L([(47, 24), (49, 32), (47, 36)], hs, 2)
            R(19, 12, 44, 16, hair, 2)  # wispy bangs
        if style == "pony":
            R(14, 14, 18, 26, hair, 2); R(45, 14, 49, 26, hs, 2)
    else:  # side, facing left
        d.pieslice([14, 3 + bob, 50, 38 + bob], 180, 360, fill=hair)
        R(30, 10, 49, 30 if style in ("short", "updo", "pony") else 36, hair, 6)
        PG([(16, 14), (30, 10), (22, 20), (17, 22)], hair)
        for x in (24, 32):
            d.arc([x, 4 + bob, x + 10, 20 + bob], 200, 300, fill=hl)
        if long_end:
            R(32, 14, 50, long_end, hair, 6)
            R(44, 18, 50, long_end - 2, hs, 3)
            if style == "wavy":
                for y in range(22, long_end, 6):
                    d.arc([46, y + bob, 54, y + 6 + bob], 270, 90, fill=hl)
        if style == "updo":
            E(30, -1, 48, 13, hair)
        if style == "pony":
            R(44, 16, 50, 22, p.get("tie", (220, 70, 90)))

    if p.get("cap"):  # a ball cap: crown over the hair and a brim out front
        cap = p["cap"]
        if facing == "up":
            d.pieslice([14, 2 + bob, 50, 34 + bob], 180, 360, fill=cap)
            R(14, 16, 50, 19, sh(cap, 0.8))
        elif facing == "down":
            d.pieslice([14, 2 + bob, 50, 34 + bob], 180, 360, fill=cap)
            d.arc([20, 5 + bob, 34, 15 + bob], 200, 300, fill=lt(cap, 1.3))
            E(15, 14, 49, 20, sh(cap, 0.78))
            R(29, 8, 34, 13, lt(cap, 1.25), 2)  # a little badge
        else:
            PG([(16, 12), (30, 10), (30, 20), (16, 20)], skin)  # no bangs under the brim
            d.pieslice([16, 2 + bob, 50, 34 + bob], 180, 360, fill=cap)
            d.arc([24, 5 + bob, 38, 15 + bob], 200, 300, fill=lt(cap, 1.3))
            PG([(5, 15), (22, 13), (24, 18), (6, 18)], sh(cap, 0.78))
            R(16, 14, 50, 18, sh(cap, 0.85))

    if p.get("bag"):  # a satchel worn across the body (the mail carrier's mail bag)
        bag = p["bag"]
        strap = sh(bag, 0.7)
        if facing == "down":
            L([(21, 42), (43, 60)], strap, 3)
            R(38, 56, 51, 70, bag, 3)
            R(38, 56, 51, 60, sh(bag, 0.82), 2)
            for x in (40, 43, 46):  # letters peeking out
                R(x, 53, x + 3, 57, (246, 244, 236))
        elif facing == "up":
            L([(42, 42), (20, 60)], strap, 3)
            R(12, 56, 25, 70, bag, 3)
        else:
            L([(30, 42), (32, 58)], strap, 3)
            R(31, 56, 46, 70, bag, 3)
            R(31, 56, 46, 60, sh(bag, 0.82), 2)
            for x in (34, 38):
                R(x, 53, x + 3, 57, (246, 244, 236))

    if p.get("earrings") and facing != "up":  # small gold hoops below the ears
        gold = p["earrings"]
        spots = ((36, 29),) if side else ((15, 29), (45, 29))
        for ex, ey in spots:
            d.ellipse([ex, ey + bob, ex + 4, ey + 5 + bob], outline=gold)

    short = p.get("shorter", 0)  # pixels shorter than the others (cut from the legs)
    if short:
        keep_top = img.crop((0, 0, W, 72 - short))
        cut = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        cut.alpha_composite(img.crop((0, 72, W, H)), (0, 72))
        cut.alpha_composite(keep_top, (0, short))
        img = cut
    out = outline(img)
    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).ellipse([14, 86, 50, 94], fill=(0, 0, 0, 70))
    shadow.alpha_composite(out)
    return shadow


def draw_print(d, color, shape, cx, cy):
    if shape == "heart":
        d.ellipse([cx - 4, cy - 2, cx, cy + 2], fill=color)
        d.ellipse([cx, cy - 2, cx + 4, cy + 2], fill=color)
        d.polygon([(cx - 4, cy + 1), (cx + 4, cy + 1), (cx, cy + 5)], fill=color)
    elif shape == "star":
        d.polygon([(cx, cy - 4), (cx + 1, cy - 1), (cx + 4, cy - 1), (cx + 2, cy + 1), (cx + 3, cy + 4),
                   (cx, cy + 2), (cx - 3, cy + 4), (cx - 2, cy + 1), (cx - 4, cy - 1), (cx - 1, cy - 1)], fill=color)
    else:  # flower
        for dx, dy in ((0, -3), (3, 0), (0, 3), (-3, 0)):
            d.ellipse([cx + dx - 2, cy + dy - 2, cx + dx + 2, cy + dy + 2], fill=color)
        d.ellipse([cx - 1, cy - 1, cx + 1, cy + 1], fill=(250, 220, 80))


def outline(img: Image.Image) -> Image.Image:
    px = img.load()
    out = img.copy()
    op = out.load()
    for y in range(H):
        for x in range(W):
            if px[x, y][3] == 0:
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < W and 0 <= ny < H and px[nx, ny][3] > 0:
                        op[x, y] = OUTLINE
                        break
    return out


SKIN = (242, 205, 180)
PEOPLE = {
    # matched to family photos; outfit colors chosen by the family
    # twins: outfits from the autumn photo (Amelia pink puffer + black, Madison mint jacket + jumpsuit)
    "twin1": dict(skin=(240, 204, 182), hair=(34, 26, 26), hair_style="long", hair_len=-4, shorter=3, part="center",
                  outfit="jacket", eye=(70, 50, 40), top=(30, 30, 36), jacket=(240, 156, 170),
                  jacket_trim=(110, 108, 120), bottom=(30, 32, 44), shoes=(242, 238, 228),
                  boots=True),                                                                   # Amelia: pink
    "twin2": dict(skin=SKIN, hair=(150, 104, 66), hair_style="long", part="side", outfit="jacket", eye=(90, 110, 90),
                  top=(140, 196, 186), jacket=(112, 210, 204), jacket_trim=(170, 176, 190),
                  bottom=(140, 196, 186), shoes=(206, 212, 212), shoe_trim=(112, 210, 204)),     # Madison: blue-green
    "parent2": dict(skin=(240, 200, 176), hair=(62, 42, 34), hair_style="wavy", hair_len=-15, part="center",
                    outfit="cardigan", eye=(90, 70, 50),
                    big_glasses=True, glasses_color=(96, 52, 80),  # wavy shoulder-length hair, purple tortoise frames
                    top=(150, 210, 190), cardigan=(206, 190, 160), bottom=(70, 80, 110),
                    shoes=(150, 110, 80), glasses=True),                                       # Mom: cardigan
    "parent": dict(skin=(240, 196, 168), hair=(150, 96, 66), broad=True, hair_style="short", part="side", outfit="shirt",
                   eye=(90, 120, 150), top=(172, 52, 48), plaid=(90, 30, 34), beard=(168, 124, 98),
                   trim_beard=True, beard_gray=(206, 196, 186),  # short, trimmed reddish-gray beard (user, Dec 21)
                   bottom=(196, 180, 150), shoes=(110, 70, 45)),                                 # Dad: red flannel
    "friend1": dict(skin=SKIN, hair=(212, 176, 116), hair_style="wavy", part="side", outfit="hoodie", eye=(90, 120, 160),
                    top=(236, 196, 60), print=(130, 90, 170), print_shape="star", bottom=(40, 40, 52), shorts=True,
                    socks=(245, 245, 245), shoes=(80, 70, 70)),                                # Marge: yellow (family.json friend2)
    "friend2": dict(skin=(240, 204, 184), hair=(112, 72, 46), hair_style="long", hair_len=-6, part="bangs",
                    outfit="tee", eye=(70, 56, 46), earrings=(226, 190, 90), top=(92, 172, 96),
                    print=(240, 250, 240), print_shape="flower", bottom=(60, 66, 96),
                    shoes=(240, 240, 240)),                                                      # Olivia: green (family.json friend3)
    "friend3": dict(skin=(226, 184, 150), hair=(30, 24, 26), hair_style="long", hair_len=4, part="side", outfit="tee",
                    slim=True, eye=(52, 36, 28), bracelet=(214, 40, 48), top=(150, 108, 196), bottom=(60, 90, 150), shoes=(200, 60, 60)),  # Ellie: purple (family.json friend1)
    # made-up neighbors who walk around (not real people): see src/services/strollers.ts
    "jogger": dict(skin=(150, 102, 74), hair=(28, 22, 22), hair_style="short", part="side", outfit="tank", eye=(60, 40, 30),
                   top=(250, 128, 60), bottom=(40, 44, 56), shorts=True, socks=(245, 245, 245),
                   shoes=(60, 200, 210), cap=(60, 170, 190)),                                    # jogger: orange tank, teal cap
    "mail_carrier": dict(skin=(232, 190, 160), hair=(150, 146, 150), broad=True, hair_style="short", part="side", outfit="shirt",
                         eye=(80, 100, 130), top=(150, 182, 222), bottom=(52, 62, 96), shoes=(40, 40, 46),
                         cap=(52, 62, 110), bag=(150, 100, 60)),                                 # mail carrier: blue uniform, mail bag
    "dog_walker": dict(skin=(246, 214, 190), hair=(196, 98, 52), hair_style="pony", part="side", outfit="hoodie",
                       eye=(80, 120, 90), top=(84, 150, 120), bottom=(70, 90, 130), shoes=(230, 230, 232),
                       tie=(250, 210, 80)),                                                       # dog walker: red ponytail, green hoodie
}
