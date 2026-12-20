"""Detailed 32 x 48 walking sprites for people, drawn from a short description.

Each person is a dict of colors and styles (see PEOPLE at the bottom). The look is matched to
the family photos by hand: hair color and shape, glasses, outfit. The sheet layout is
3 columns (stand, step, step) x 4 rows (down, left, right, up), the same as before.
"""
from __future__ import annotations

from PIL import Image, ImageDraw

W, H = 32, 48
OUTLINE = (34, 28, 40, 255)
WHITE = (255, 255, 255)
EYE = (40, 30, 40)


def shade(c, k=0.78):
    return tuple(max(0, int(v * k)) for v in c[:3])


def light(c, k=1.18):
    return tuple(min(255, int(v * k + 8)) for v in c[:3])


def person_sheet(p: dict) -> Image.Image:
    sheet = Image.new("RGBA", (W * 3, H * 4), (0, 0, 0, 0))
    for row, facing in enumerate(["down", "left", "right", "up"]):
        for f in range(3):
            fr = frame(p, facing if facing != "right" else "left", f)
            if facing == "right":
                fr = fr.transpose(Image.FLIP_LEFT_RIGHT)
            sheet.alpha_composite(fr, (f * W, row * H))
    return sheet


def frame(p: dict, facing: str, f: int) -> Image.Image:
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    step = [0, 1, -1][f]
    bob = 0 if f == 0 else -1

    def R(x0, y0, x1, y1, c, b=True):
        d.rectangle([x0, y0 + (bob if b else 0), x1, y1 + (bob if b else 0)], fill=c)

    def P(x, y, c, b=True):
        d.point((x, y + (bob if b else 0)), fill=c)

    skin, skin_s = p["skin"], shade(p["skin"], 0.85)
    hair, hair_s, hair_l = p["hair"], shade(p["hair"], 0.72), light(p["hair"], 1.25)
    top, top_s = p["top"], shade(p["top"])
    bottom, bottom_s = p["bottom"], shade(p["bottom"])
    shoes = p.get("shoes", (70, 70, 80))
    style = p.get("hair_style", "long")
    outfit = p.get("outfit", "tee")
    shorts = p.get("shorts", False)

    # ---------------- hair behind the head (long styles)
    if style in ("long", "wavy") and facing != "up":
        end = 27 if style == "long" else 29
        if facing == "down":
            R(7, 6, 24, end, hair_s)
            if style == "wavy":
                for y in range(10, end, 4):
                    P(6, y, hair_s); P(25, y + 2, hair_s)
        else:  # side view: hair falls behind (to the right of a left-facing head)
            R(14, 6, 24, end, hair_s)
            if style == "wavy":
                for y in range(10, end, 4):
                    P(25, y, hair_s)
    if style == "pony" and facing == "left":
        R(22, 8, 25, 20, hair_s)

    # ---------------- legs and shoes
    def leg(x, lift, back=False):
        col = bottom_s if back else bottom
        if shorts:
            R(x, 32, x + 3, 35, col)
            R(x, 36, x + 3, 41 - lift, skin_s if back else skin)
            if p.get("socks"):
                R(x, 39 - lift, x + 3, 41 - lift, p["socks"])
        else:
            R(x, 32, x + 3, 41 - lift, col)
        R(x - (0 if facing == "down" or facing == "up" else 1), 41 - lift, x + 3, 43 - lift, shoes)

    if facing in ("down", "up"):
        leg(11, max(step, 0) * 2)
        leg(17, max(-step, 0) * 2)
    else:
        leg(14 + step * 2, 0, back=True)
        leg(14 - step * 2, 0)

    # ---------------- torso
    if facing in ("down", "up"):
        R(9, 20, 22, 32, top)
        R(20, 21, 22, 32, top_s)
        R(9, 31, 22, 32, top_s)
    else:
        R(11, 20, 20, 32, top)
        R(18, 21, 20, 32, top_s)
    if outfit == "hoodie":
        if facing == "down":
            R(12, 26, 19, 29, top_s)  # pocket
            P(14, 21, WHITE); P(14, 22, WHITE); P(17, 21, WHITE); P(17, 22, WHITE)  # strings
            if p.get("print"):
                R(13, 23, 18, 25, p["print"])
        if facing == "up":
            R(11, 19, 20, 23, top_s)  # hood
        if facing == "left":
            R(16, 19, 20, 23, top_s)
    if outfit == "cardigan":
        cg, cg_s = p["cardigan"], shade(p["cardigan"])
        if facing == "down":
            R(9, 20, 12, 32, cg); R(19, 20, 22, 32, cg_s)
            P(12, 24, WHITE); P(12, 27, WHITE); P(12, 30, WHITE)  # buttons
        elif facing == "up":
            R(9, 20, 22, 32, cg); R(20, 21, 22, 32, cg_s)
        else:
            R(13, 20, 20, 32, cg); R(18, 21, 20, 32, cg_s)
    if outfit == "tank" and facing == "down":
        R(9, 20, 10, 24, skin); R(21, 20, 22, 24, skin)
        R(12, 20, 19, 21, skin)
    if p.get("plaid"):
        xs = range(9, 23) if facing in ("down", "up") else range(11, 21)
        for x in xs:
            if x % 4 == 1:
                R(x, 20, x, 32, p["plaid"])
        for y in (23, 27, 31):
            R(xs[0], y, xs[-1], y, p["plaid"])
    if outfit == "shirt" and facing == "down":
        R(14, 20, 17, 21, skin_s); R(15, 22, 16, 31, shade(top, 0.7))  # collar + button line
    if outfit == "tee" and facing == "down":
        R(13, 20, 18, 20, skin_s)  # neckline
    if p.get("print") and outfit != "hoodie" and facing == "down":
        R(13, 24, 18, 27, p["print"])

    # ---------------- arms
    sleeve = skin if outfit == "tank" else p["cardigan"] if outfit == "cardigan" else top
    if facing in ("down", "up"):
        R(6, 21 + step, 8, 28 + step, sleeve); R(6, 29 + step, 8, 31 + step, skin)
        R(23, 21 - step, 25, 28 - step, shade(sleeve, 0.9)); R(23, 29 - step, 25, 31 - step, skin_s)
        if outfit == "tee":
            R(6, 25 + step, 8, 28 + step, skin); R(23, 25 - step, 25, 28 - step, skin_s)
    else:
        R(14 - step * 2, 21, 17 - step * 2, 28, shade(sleeve, 0.92))
        R(14 - step * 2, 29, 17 - step * 2, 31, skin)
        if outfit == "tee":
            R(14 - step * 2, 25, 17 - step * 2, 28, skin)

    # ---------------- head
    if facing == "left":
        R(9, 6, 21, 19, skin)
        R(8, 12, 8, 14, skin)  # nose
        R(19, 7, 21, 18, skin_s)
        R(15, 19, 18, 20, skin_s)  # neck
    else:
        R(9, 6, 22, 19, skin)
        R(21, 7, 22, 18, skin_s)
        R(13, 19, 18, 20, skin_s)

    # ---------------- face
    if facing == "down":
        for ex in (12, 18):
            R(ex, 12, ex + 1, 13, EYE)
            P(ex, 12, WHITE)
        P(11, 15, p.get("blush", (236, 150, 150))); P(20, 15, p.get("blush", (236, 150, 150)))
        R(15, 16, 16, 16, p.get("mouth", (190, 90, 90)))
        R(12, 10, 13, 10, hair_s); R(18, 10, 19, 10, hair_s)  # brows
    elif facing == "left":
        R(10, 12, 11, 13, EYE); P(10, 12, WHITE)
        R(10, 10, 12, 10, hair_s)
        P(11, 16, p.get("mouth", (190, 90, 90)))
        P(12, 15, p.get("blush", (236, 150, 150)))

    # ---------------- hair on top
    if facing == "up":
        R(8, 4, 23, 18, hair)
        R(10, 5, 14, 7, hair_l)
        if style in ("long", "wavy"):
            R(8, 18, 23, 26 if style == "long" else 28, hair)
            R(20, 8, 23, 26, hair_s)
        if style == "updo":
            R(12, 1, 19, 5, hair); R(13, 1, 15, 2, hair_l)
        if style == "pony":
            R(13, 17, 18, 24, hair_s)
    elif facing == "down":
        R(8, 3, 23, 8, hair)
        R(8, 8, 9, 14, hair); R(22, 8, 23, 14, hair)
        if p.get("part", "side") == "side":
            R(9, 8, 15, 9, hair)  # sweep
            R(10, 4, 14, 5, hair_l)
        else:
            R(10, 8, 21, 9, hair)  # bangs
            R(11, 4, 15, 5, hair_l)
        if style in ("long", "wavy"):
            R(7, 8, 9, 24, hair); R(22, 8, 24, 24, hair)
            R(7, 12, 7, 24, hair_l if style == "wavy" else hair)
            if style == "wavy":
                for y in range(12, 26, 4):
                    P(7, y, hair_l); P(24, y + 2, hair_l); P(8, y + 2, hair_s)
        if style == "updo":
            R(12, 0, 19, 3, hair); R(13, 0, 15, 1, hair_l)
            R(8, 8, 9, 11, hair_s)
        if style == "short":
            R(8, 8, 9, 11, hair)
    else:  # left
        R(9, 3, 22, 8, hair)
        R(15, 8, 22, 17 if style != "short" else 12, hair)
        R(17, 5, 20, 6, hair_l)
        R(10, 8, 13, 9, hair)
        if style in ("long", "wavy"):
            R(16, 8, 23, 25 if style == "long" else 27, hair)
            if style == "wavy":
                for y in range(12, 26, 4):
                    P(23, y, hair_l)
        if style == "updo":
            R(15, 0, 21, 3, hair)
        if style == "pony":
            R(22, 6, 24, 9, hair)

    # ---------------- beard
    if p.get("beard"):
        b, b_s = p["beard"], shade(p["beard"], 0.8)
        if facing == "down":
            R(9, 14, 10, 18, b); R(21, 14, 22, 18, b_s)
            R(10, 17, 21, 19, b); R(12, 19, 19, 20, b_s)
            R(13, 15, 18, 15, b)  # moustache
            R(15, 17, 16, 17, p.get("mouth", (190, 90, 90)))
        elif facing == "left":
            R(10, 15, 18, 19, b); R(12, 19, 17, 20, b_s); R(9, 14, 11, 14, b)
            P(11, 16, p.get("mouth", (190, 90, 90)))

    # ---------------- glasses
    if p.get("glasses"):
        g = p.get("glasses_color", (60, 40, 40))
        if facing == "down":
            d.rectangle([11, 11 + bob, 14, 14 + bob], outline=g)
            d.rectangle([17, 11 + bob, 20, 14 + bob], outline=g)
            R(15, 12, 16, 12, g)
            R(9, 12, 10, 12, g); R(21, 12, 22, 12, g)
        elif facing == "left":
            d.rectangle([9, 11 + bob, 12, 14 + bob], outline=g)
            R(13, 12, 17, 12, g)

    # ---------------- outline + shadow
    out = outline(img)
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(sh).ellipse([8, 42, 23, 46], fill=(0, 0, 0, 70))
    sh.alpha_composite(out)
    return sh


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
    "twin1": dict(skin=SKIN, hair=(62, 40, 34), hair_style="long", part="side", outfit="tee",
                  top=(238, 130, 172), bottom=(40, 40, 50), shoes=(230, 230, 235)),            # Amelia: pink
    "twin2": dict(skin=SKIN, hair=(146, 98, 62), hair_style="long", part="side", outfit="tee",
                  top=(84, 136, 214), bottom=(54, 64, 104), shoes=(214, 120, 170)),            # Madison: blue
    "parent2": dict(skin=(238, 196, 170), hair=(74, 48, 36), hair_style="updo", outfit="cardigan",
                    top=(150, 210, 190), cardigan=(206, 190, 160), bottom=(70, 80, 110),
                    shoes=(150, 110, 80), glasses=True),                                    # Mom: cardigan
    "parent": dict(skin=(240, 196, 168), hair=(150, 82, 46), hair_style="short", part="side", outfit="shirt",
                   top=(172, 52, 48), plaid=(70, 30, 34), beard=(170, 96, 54),
                   bottom=(196, 180, 150), shoes=(110, 70, 45)),                               # Dad: red flannel
    "friend1": dict(skin=SKIN, hair=(226, 192, 124), hair_style="wavy", part="side", outfit="hoodie",
                    top=(236, 196, 60), print=(130, 90, 170), bottom=(40, 40, 52), shorts=True,
                    socks=(245, 245, 245), shoes=(80, 70, 70)),                              # Marge: yellow (family.json friend2)
    # no photos yet
    "friend2": dict(skin=(214, 164, 120), hair=(40, 28, 24), hair_style="pony", part="bangs", outfit="tee",
                    top=(92, 172, 96), bottom=(70, 70, 120), shoes=(240, 240, 240)),           # Olivia: green (family.json friend3)
    "friend3": dict(skin=SKIN, hair=(160, 80, 40), hair_style="long", part="bangs", outfit="hoodie",
                    top=(132, 84, 184), bottom=(60, 90, 150), shoes=(200, 60, 60)),            # Ellie: purple (family.json friend1)
}
