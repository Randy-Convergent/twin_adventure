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
    if not p.get("dress") and outfit != "cardigan":
        L([(tx0 + 4, 60), (tx0 + 12, 62)], sh(top, 0.82))  # folds
        L([(tx1 - 10, 56), (tx1 - 4, 58)], sh(top, 0.82))
    if facing == "down":
        if outfit in ("tee", "cardigan") or p.get("dress"):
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
    if outfit == "cardigan":
        cg = p["cardigan"]
        if facing == "down":
            R(18, 42, 27, 68, cg, 4); R(36, 42, 45, 68, sh(cg, 0.86), 4)
            for y in (50, 56, 62):
                E(26, y, 28, y + 2, lt(cg, 1.3))
            L([(20, 66), (26, 66)], sh(cg, 0.7)); L([(37, 66), (44, 66)], sh(cg, 0.65))
        elif facing == "up":
            R(18, 42, 45, 68, cg, 5); R(40, 44, 45, 66, sh(cg, 0.86), 3)
        else:
            R(28, 42, 42, 68, cg, 4); R(38, 44, 42, 66, sh(cg, 0.86), 3)

    # ---------------- arms
    sleeve = skin if outfit == "tank" else p.get("cardigan", top) if outfit == "cardigan" else top
    short_sleeve = outfit in ("tee",) or p.get("dress")
    if not side:
        for x, sgn, k in ((12 + slim, 1, 1.0), (46 - slim, -1, 0.86)):
            sw = step * 2 * sgn
            R(x, 43 + sw, x + 5, 52 + sw if short_sleeve else 63 + sw, sh(sleeve, k), 2)
            if short_sleeve:
                R(x, 52 + sw, x + 5, 63 + sw, sh(skin, k), 2)
            E(x - 1, 61 + sw, x + 6, 68 + sw, sh(skin, k))
            if p.get("bracelet") and sgn == 1:
                L([(x, 60 + sw), (x + 5, 60 + sw)], p["bracelet"], 2)
    else:
        ax = 30 - step * 3
        R(ax, 43, ax + 7, 54 if short_sleeve else 64, sh(sleeve, 0.92), 3)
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
            PG([(17, 24), (21, 24), (24, 33), (31, 35), (39, 33), (42, 24), (46, 24), (45, 35), (38, 42), (25, 42), (18, 35)], b)
            PG([(25, 31), (31, 29), (38, 31), (36, 33), (27, 33)], b)  # moustache
            d.arc([27, 32 + bob, 36, 37 + bob], 20, 160, fill=mouth, width=2)
            for x in range(20, 44, 4):
                d.point((x, 38 + bob), fill=sh(b, 0.8))
        else:
            PG([(hx0 + 2, 29), (hx0 + 14, 27), (hx0 + 20, 24), (hx0 + 20, 36), (hx0 + 10, 42), (hx0 + 2, 38)], b)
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
            L([(31, 5), (31, 10)], sh(skin, 0.95))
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
    "twin1": dict(skin=(240, 204, 182), hair=(34, 26, 26), hair_style="long", hair_len=-4, shorter=3, part="center",
                  outfit="tee", eye=(70, 50, 40),
                  top=(238, 130, 172), print=(255, 240, 245), print_shape="heart",
                  bottom=(44, 44, 56), shoes=(236, 236, 240), shoe_trim=(238, 130, 172)),      # Amelia: pink
    "twin2": dict(skin=SKIN, hair=(150, 104, 66), hair_style="long", part="side", outfit="tee", eye=(90, 110, 90),
                  top=(84, 136, 214), dress=True, bottom=(84, 136, 214), shoes=(240, 240, 244),
                  shoe_trim=(84, 136, 214)),                                                     # Madison: blue dress
    "parent2": dict(skin=(240, 200, 176), hair=(70, 46, 34), hair_style="updo", outfit="cardigan", eye=(90, 70, 50),
                    big_glasses=True, glasses_color=(40, 30, 30),
                    top=(150, 210, 190), cardigan=(206, 190, 160), bottom=(70, 80, 110),
                    shoes=(150, 110, 80), glasses=True),                                       # Mom: cardigan
    "parent": dict(skin=(240, 196, 168), hair=(142, 80, 48), broad=True, hair_style="short", part="side", outfit="shirt",
                   eye=(90, 120, 150), top=(172, 52, 48), plaid=(90, 30, 34), beard=(172, 98, 56),
                   bottom=(196, 180, 150), shoes=(110, 70, 45)),                                 # Dad: red flannel
    "friend1": dict(skin=SKIN, hair=(212, 176, 116), hair_style="wavy", part="side", outfit="hoodie", eye=(90, 120, 160),
                    top=(236, 196, 60), print=(130, 90, 170), print_shape="star", bottom=(40, 40, 52), shorts=True,
                    socks=(245, 245, 245), shoes=(80, 70, 70)),                                # Marge: yellow (family.json friend2)
    # no photos yet
    "friend2": dict(skin=(214, 164, 120), hair=(40, 28, 24), hair_style="pony", part="bangs", outfit="tee",
                    eye=(70, 50, 40), top=(92, 172, 96), print=(240, 250, 240), print_shape="flower",
                    bottom=(70, 70, 120), shoes=(240, 240, 240)),                               # Olivia: green (family.json friend3)
    "friend3": dict(skin=(226, 184, 150), hair=(30, 24, 26), hair_style="long", hair_len=4, part="side", outfit="tee",
                    slim=True, eye=(52, 36, 28), bracelet=(214, 40, 48), top=(150, 108, 196), bottom=(60, 90, 150), shoes=(200, 60, 60)),  # Ellie: purple (family.json friend1)
}
