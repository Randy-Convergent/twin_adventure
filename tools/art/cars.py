"""Parked cars, drawn at full 64-px tile detail in the game's 3/4 top-down view.

Two views:
- front: parked nose toward the viewer (driveways, the church lot). From above and in front we see the
  roof, the sloping windshield, the hood, then the front face: lights, grille and bumper.
- side: parked along a curb, nose to the left. We see the side profile, plus a strip of the roof top.

Three shapes: a sedan (the generic neighbors' cars), a hatchback (Dad's dark gray GTI) and an SUV with a
roof rack (Mom's silver Durango). No plates and no badges with text.
"""
from __future__ import annotations

import math

from PIL import Image, ImageDraw

OUTLINE = (40, 36, 44)
SHADOW = (0, 0, 0, 60)
TIRE = (26, 26, 30)
TRIM = (34, 34, 40)       # black plastic: window frames, grille, bumper lips
GLASS_TOP = (128, 150, 172)
GLASS_BOT = (46, 60, 80)
LAMP = (250, 250, 236)
AMBER = (240, 160, 50)
TAIL = (196, 34, 40)


def shade(c, k):
    """The color c made lighter (k > 1) or darker (k < 1)."""
    return tuple(max(0, min(255, int(v * k))) for v in c[:3])


def mix(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def _gradient_fill(img, pts, top, bottom, y0, y1, outline=OUTLINE):
    """Fills the polygon pts with a vertical gradient from color top at y0 to color bottom at y1."""
    w, h = img.size
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).polygon(pts, fill=255)
    grad = Image.new("RGBA", (w, h))
    gd = ImageDraw.Draw(grad)
    for y in range(h):
        t = 0 if y <= y0 else 1 if y >= y1 else (y - y0) / (y1 - y0)
        gd.line([(0, y), (w, y)], fill=mix(top, bottom, t) + (255,))
    img.paste(grad, (0, 0), mask)
    if outline:
        ImageDraw.Draw(img).polygon(pts, outline=outline)
    return mask


def _bez(p0, p1, p2, n=6):
    """Points along a quadratic curve from p0 to p2 bending toward p1 (p0 itself left out)."""
    return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0],
             (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1])
            for t in (k / n for k in range(1, n + 1))]


# ---------------------------------------------------------------- side view (192 x 128, nose left)
SIDE = {
    # x of the wheels, the body outline, and the window outlines (front window, back window)
    "sedan": dict(
        wheels=(42, 150), r=17,
        body=[(8, 104), (6, 90)] + _bez((6, 90), (6, 80), (16, 79)) + [(58, 72)]
        + _bez((58, 72), (74, 50), (96, 44)) + [(128, 43)] + _bez((128, 43), (146, 46), (160, 66))
        + [(180, 69)] + _bez((180, 69), (187, 70), (187, 80)) + [(187, 100), (183, 106)],
        roof=[(92, 45), (98, 38), (126, 37), (134, 44)],
        windows=([(68, 71), (90, 49), (108, 47), (108, 71)], [(114, 71), (114, 47), (128, 47), (152, 69)]),
        seams=(64, 111, 152), trunk=True),
    "hatch": dict(
        wheels=(42, 152), r=17,
        body=[(8, 104), (6, 90)] + _bez((6, 90), (6, 80), (16, 79)) + [(56, 72)]
        + _bez((56, 72), (72, 50), (94, 43)) + [(142, 42)] + _bez((142, 42), (164, 44), (176, 56))
        + [(184, 70), (186, 100), (182, 106)],
        roof=[(90, 44), (96, 37), (142, 36), (156, 42)],
        windows=([(66, 71), (88, 49), (110, 47), (110, 71)], [(116, 71), (116, 47), (142, 47), (166, 64), (164, 70)]),
        seams=(62, 113, None), trunk=False),
}


def _wheel(d, cx, cy, r, rim, caliper=None):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=TIRE, outline=(12, 12, 14))
    d.ellipse([cx - r + 3, cy - r + 3, cx + r - 3, cy + r - 3], fill=(44, 44, 50))  # sidewall
    rr = r - 6
    d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=rim, outline=shade(rim, 0.55))
    if caliper:  # a red brake caliper peeking through the spokes (GTI)
        d.pieslice([cx - rr + 2, cy - rr + 2, cx + rr - 2, cy + rr - 2], 300, 350, fill=caliper)
    for k in range(5):  # five spokes
        a = math.radians(k * 72 - 90)
        d.line([(cx + 3 * math.cos(a), cy + 3 * math.sin(a)), (cx + (rr - 1) * math.cos(a), cy + (rr - 1) * math.sin(a))],
               fill=shade(rim, 1.15), width=3)
        b = a + math.radians(36)
        d.line([(cx + 4 * math.cos(b), cy + 4 * math.sin(b)), (cx + (rr - 2) * math.cos(b), cy + (rr - 2) * math.sin(b))],
               fill=shade(rim, 0.45), width=2)
    d.ellipse([cx - 3, cy - 3, cx + 3, cy + 3], fill=shade(rim, 0.7), outline=shade(rim, 0.45))
    d.arc([cx - r + 1, cy - r + 1, cx + r - 1, cy + r - 1], 200, 290, fill=(70, 70, 78))  # light on the tire's top


def side_view(paint, shape="sedan", rim=(176, 182, 190), caliper=None, accent=None) -> Image.Image:
    """192 x 128: a car seen from the side, nose to the left, wheels on the curb line."""
    s = SIDE[shape]
    img = Image.new("RGBA", (192, 128), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    lt, dk = shade(paint, 1.22), shade(paint, 0.62)
    if paint[0] > 220:  # white: keep a visible fall-off
        lt, dk = (252, 252, 250), shade(paint, 0.74)
    cy, r = 106, s["r"]
    d.ellipse([10, 112, 184, 128], fill=SHADOW)
    # the roof top, seen from above
    d.polygon(s["roof"], fill=shade(paint, 1.12) if paint[0] <= 220 else (248, 248, 246), outline=OUTLINE)
    body = _gradient_fill(img, s["body"], lt, dk, 44, 108)
    # wheel wells: dark half-circles cut into the body
    wells = Image.new("RGBA", img.size, (0, 0, 0, 0))
    wd = ImageDraw.Draw(wells)
    for cx in s["wheels"]:
        wd.ellipse([cx - r - 4, cy - r - 4, cx + r + 4, cy + r + 4], fill=(18, 18, 22, 255))
    clipped = Image.new("RGBA", img.size, (0, 0, 0, 0))
    clipped.paste(wells, (0, 0), Image.composite(wells.getchannel("A"), Image.new("L", img.size, 0), body))
    img.alpha_composite(clipped)
    d = ImageDraw.Draw(img)
    for cx in s["wheels"]:
        d.arc([cx - r - 4, cy - r - 4, cx + r + 4, cy + r + 4], 180, 360, fill=OUTLINE)
    # lower trim along the sills, between the wheels
    w0, w1 = s["wheels"]
    d.rectangle([w0 + r + 5, 101, w1 - r - 5, 107], fill=shade(paint, 0.5), outline=OUTLINE)
    # windows: black frames, sky-blue glass with a reflection streak
    for win in s["windows"]:
        xs, ys = [p[0] for p in win], [p[1] for p in win]
        frame = [(x + (-2 if x == min(xs) else 2 if x == max(xs) else 0), y + (-2 if y == min(ys) else 1 if y == max(ys) else 0))
                 for x, y in win]
        d.polygon(frame, fill=TRIM)
        _gradient_fill(img, win, GLASS_TOP, GLASS_BOT, min(ys), max(ys), outline=None)
        d = ImageDraw.Draw(img)
        x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
        streak = [(x0 + 10, y1), (x0 + 18, y0 + 2), (x0 + 24, y0 + 2), (x0 + 16, y1)]
        sm = Image.new("L", img.size, 0)
        ImageDraw.Draw(sm).polygon(win, fill=255)
        st = Image.new("L", img.size, 0)
        ImageDraw.Draw(st).polygon(streak, fill=70)
        img.paste(Image.new("RGBA", img.size, (230, 240, 250, 255)), (0, 0), Image.composite(st, Image.new("L", img.size, 0), sm))
        d = ImageDraw.Draw(img)
    # shoulder crease under the windows, and door seams with handles
    d.line([(18, 80), (60, 75), (178, 73)], fill=lt, width=1)
    d.line([(18, 81), (60, 76), (178, 74)], fill=shade(paint, 0.85), width=1)
    f, m, b = s["seams"]
    d.line([(f, 74), (f - 2, 88), (f + 2, 100)], fill=dk)
    d.line([(m, 72), (m, 101)], fill=dk)
    if b:
        d.line([(b, 70), (b - 4, 86), (b - 12, 88)], fill=dk)
    for hx in (f + 22, m + 14):
        d.rectangle([hx, 79, hx + 9, 81], fill=shade(paint, 0.5))
        d.line([(hx, 79), (hx + 9, 79)], fill=lt)
    # side mirror at the bottom of the windshield
    mx = s["windows"][0][0][0]
    d.polygon([(mx, 71), (mx - 9, 70), (mx - 8, 62), (mx - 1, 61), (mx + 4, 66)], fill=paint, outline=OUTLINE)
    d.line([(mx - 7, 63), (mx - 2, 63)], fill=lt)
    d.line([(mx - 8, 69), (mx, 69)], fill=TRIM)
    # headlight at the nose, a turn signal, and the tail light; dark bumper lips
    d.polygon([(7, 82), (24, 79), (26, 85), (9, 88)], fill=LAMP, outline=OUTLINE)
    d.line([(10, 85), (22, 82)], fill=(255, 255, 255))
    if accent:  # the GTI's red stripe running from the grille into the headlight
        d.line([(6, 89), (24, 87)], fill=accent, width=2)
    d.rectangle([30, 86, 35, 88], fill=AMBER, outline=OUTLINE)
    if shape == "hatch":
        d.polygon([(178, 62), (184, 71), (185, 84), (177, 82)], fill=TAIL, outline=OUTLINE)
        d.line([(179, 67), (182, 74)], fill=(240, 120, 120))
        d.polygon([(146, 41), (164, 44), (170, 49), (160, 48)], fill=shade(paint, 0.5), outline=OUTLINE)  # roof spoiler
    else:
        d.polygon([(176, 72), (187, 73), (187, 84), (178, 82)], fill=TAIL, outline=OUTLINE)
        d.line([(179, 75), (185, 76)], fill=(240, 120, 120))
    d.line([(8, 102), (20, 104)], fill=TRIM, width=3)
    d.line([(174, 104), (184, 102)], fill=TRIM, width=3)
    for cx in s["wheels"]:
        _wheel(d, cx, cy, r, rim, caliper)
    return img


# ---------------------------------------------------------------- front view (128 x 128, nose toward the viewer)
def front_view(paint, shape="sedan") -> Image.Image:
    """128 x 128: a car parked nose toward the viewer, seen from high up and in front, the way the
    houses are drawn. The whole length of the car shows, receding up the picture: the hood nearest,
    then the sloping windshield, the roof, the back window and the trunk. The cabin is narrower than
    the body, so the body's shoulders run along both sides of it, with the side windows sloping in
    from the shoulders to the roof."""
    suv = shape == "suv"
    img = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    lt, dk = shade(paint, 1.2), shade(paint, 0.66)
    if paint[0] > 220:
        lt, dk = (252, 252, 250), shade(paint, 0.76)
    half = 56 if suv else 52              # half the body's width
    belt = half - (8 if suv else 10)      # half-width of the cabin where the side windows start
    roof_w = belt - 3                     # half-width of the roof: the side windows show as thin strips
    rear = 4                              # the back end of the car, at the top of the picture
    cabin_back = rear + (2 if suv else 15)
    roof_back, roof_front = (rear + 4, 48) if suv else (rear + 27, 47)
    hood_top = 66 if suv else 64
    face_top, face_bot = (84, 112) if suv else (92, 109)
    d.ellipse([4, 110, 124, 128], fill=SHADOW)
    tw = 18 if suv else 15  # tires below the body
    for x in (64 - half + 4, 64 + half - 4 - tw):
        d.rounded_rectangle([x, face_bot - 14, x + tw, 123], 4, fill=TIRE, outline=(12, 12, 14))
        d.line([(x + 3, 118), (x + tw - 3, 118)], fill=(50, 50, 56))
    # the body seen from above: trunk, shoulders and hood, rounded at the back corners
    # the outline bulges a little over the front and back wheels and is rounded at the back corners
    bulge = 1 if suv else 3
    right = []
    for k in range(0, 41):
        y = rear + (face_top - rear) * k / 40
        x = half - bulge
        for wy in (rear + 14, hood_top + 8):  # back and front wheels
            x += bulge * max(0.0, 1 - abs(y - wy) / 12)
        corner = 8 if suv else 12  # rounded back corners
        if y - rear < corner:
            x -= corner - (corner * corner - (corner - (y - rear)) ** 2) ** 0.5
        right.append((64 + x, y))
    top = right + [(128 - x, y) for x, y in reversed(right)]
    _gradient_fill(img, top, paint, lt, rear, face_top)
    d = ImageDraw.Draw(img)
    for sgn in (-1, 1):  # a highlight along each shoulder
        d.line([(64 + sgn * (x - 3), y) for x, y in ((rx - 64 if sgn > 0 else rx - 64, ry) for rx, ry in right[6:-1])],
               fill=shade(lt, 1.06))
    if not suv:
        d.line([(64 - half + 8, rear + 6), (64 + half - 8, rear + 6)], fill=dk)  # trunk lid seam
    # the cabin: black window frames, then the glass
    d.polygon([(64 - belt + 2, cabin_back - 1), (64 + belt - 2, cabin_back - 1), (64 + belt + 1, hood_top + 1),
               (64 - belt - 1, hood_top + 1)], fill=TRIM)
    glass = []
    for sgn in (-1, 1):  # side windows, sloping in from the shoulders to the roof
        glass.append([(64 + sgn * (belt - 1), cabin_back + 1), (64 + sgn * roof_w, roof_back),
                      (64 + sgn * roof_w, roof_front), (64 + sgn * (belt - 1), hood_top - 1)])
    windshield = [(64 - roof_w, roof_front), (64 + roof_w, roof_front), (64 + belt - 2, hood_top - 1), (64 - belt + 2, hood_top - 1)]
    masks = [_gradient_fill(img, g, GLASS_TOP, GLASS_BOT, cabin_back, hood_top, outline=None) for g in glass]
    wm = _gradient_fill(img, windshield, GLASS_TOP, GLASS_BOT, roof_front, hood_top, outline=None)
    if not suv:  # the back window, sloping away behind the roof
        _gradient_fill(img, [(64 - belt + 3, cabin_back + 1), (64 + belt - 3, cabin_back + 1), (64 + roof_w, roof_back),
                             (64 - roof_w, roof_back)], GLASS_TOP, mix(GLASS_TOP, GLASS_BOT, 0.6), cabin_back, roof_back, outline=None)
    d = ImageDraw.Draw(img)
    st = Image.new("L", img.size, 0)  # reflection streaks on the windshield
    sd = ImageDraw.Draw(st)
    sd.polygon([(64 - 28, hood_top), (64 - 14, roof_front), (64 - 7, roof_front), (64 - 21, hood_top)], fill=80)
    sd.polygon([(64 - 15, hood_top), (64 - 1, roof_front), (64 + 2, roof_front), (64 - 12, hood_top)], fill=50)
    img.paste(Image.new("RGBA", img.size, (230, 240, 250, 255)), (0, 0), Image.composite(st, Image.new("L", img.size, 0), wm))
    d = ImageDraw.Draw(img)
    # pillars in the body color: A at the windshield, B across the side windows, C at the back
    for sgn in (-1, 1):
        d.line([(64 + sgn * roof_w, roof_front), (64 + sgn * (belt - 1), hood_top - 1)], fill=paint, width=3)
        d.line([(64 + sgn * roof_w, roof_back), (64 + sgn * (belt - 1), cabin_back + 1)], fill=paint, width=3)
    # the roof (top surface, lit from above)
    _gradient_fill(img, [(64 - roof_w + 2, roof_back), (64 + roof_w - 2, roof_back), (64 + roof_w, roof_back + 2),
                         (64 + roof_w, roof_front), (64 - roof_w, roof_front), (64 - roof_w, roof_back + 2)],
                   shade(lt, 1.04), lt, roof_back, roof_front)
    d = ImageDraw.Draw(img)
    if suv:  # roof rack: two rails along the edges on little feet, and two cross bars
        for x in (64 - roof_w + 2, 64 + roof_w - 5):
            d.rectangle([x, roof_back + 2, x + 3, roof_front - 2], fill=TRIM, outline=(16, 16, 18))
            for y in (roof_back + 3, roof_front - 6):
                d.rectangle([x - 1, y, x + 4, y + 3], fill=(20, 20, 22))
        for y in (roof_back + 9, roof_front - 13):
            d.rectangle([64 - roof_w + 1, y, 64 + roof_w - 1, y + 3], fill=TRIM, outline=(16, 16, 18))
            d.line([(64 - roof_w + 3, y), (64 + roof_w - 3, y)], fill=(90, 90, 98))
    else:
        d.line([(64 - roof_w + 3, roof_back + 2), (64 + roof_w - 3, roof_back + 2)], fill=shade(lt, 1.1))
    d.line([(64 - 28, hood_top - 2), (64 - 6, hood_top - 5)], fill=TRIM, width=2)  # wipers
    d.line([(64 + 4, hood_top - 2), (64 + 26, hood_top - 5)], fill=TRIM, width=2)
    # mirrors sticking out from the doors, just behind the hood
    for sgn in (-1, 1):
        x = 64 + sgn * half
        m = [(x, hood_top - 6), (x + sgn * 7, hood_top - 7), (x + sgn * 8, hood_top - 1), (x, hood_top)]
        d.polygon(m, fill=paint, outline=OUTLINE)
        d.line([(x + sgn * 2, hood_top - 5), (x + sgn * 6, hood_top - 6)], fill=lt)
    # hood creases
    for sgn in (-1, 1):
        d.line([(64 + sgn * 16, hood_top + 3), (64 + sgn * 20, face_top - 1)], fill=paint)
    ImageDraw.Draw(img).polygon(top, outline=OUTLINE)
    d = ImageDraw.Draw(img)
    # front face, a little darker than the hood
    face = [(64 - half, face_top), (64 + half, face_top), (64 + half, face_bot - 4), (64 + half - 4, face_bot),
            (64 - half + 4, face_bot), (64 - half, face_bot - 4)]
    _gradient_fill(img, face, paint, dk, face_top, face_bot)
    d = ImageDraw.Draw(img)
    d.line([(64 - half + 1, face_top + 1), (64 + half - 1, face_top + 1)], fill=lt)
    if suv:
        # the wide grille band, with headlights at its ends and a bright bar across it
        gy0, gy1 = face_top + 4, face_top + 17
        d.rectangle([64 - half + 18, gy0, 64 + half - 18, gy1], fill=TRIM, outline=OUTLINE)
        for y in range(gy0 + 3, gy1 - 1, 3):
            d.line([(64 - half + 20, y), (64 + half - 20, y)], fill=(56, 56, 64))
        d.rectangle([64 - half + 18, gy0 + 6, 64 + half - 18, gy0 + 7], fill=shade(paint, 1.25))
        for sgn in (-1, 1):
            x0, x1 = sorted((64 + sgn * (half - 3), 64 + sgn * (half - 19)))
            d.rectangle([x0, gy0, x1, gy0 + 10], fill=(220, 226, 230), outline=OUTLINE)
            d.line([(x0 + 2, gy0 + 3), (x1 - 2, gy0 + 3)], fill=(255, 255, 255), width=2)  # LED strip
            d.rectangle([x0 + 4, gy0 + 6, x1 - 4, gy0 + 8], fill=(160, 170, 180))
        # lower bumper: dark intake, fog lights and a silver skid plate
        by = face_bot - 9
        d.rectangle([64 - 30, by - 3, 64 + 30, by + 4], fill=TRIM, outline=OUTLINE)
        d.rectangle([64 - 20, by + 5, 64 + 20, face_bot - 1], fill=(196, 200, 206), outline=OUTLINE)
        for x in (64 - half + 8, 64 + half - 16):
            d.rectangle([x, by - 2, x + 8, by + 2], fill=LAMP, outline=OUTLINE)
    else:
        # headlights swept toward the corners, and a grille with a small round emblem
        for sgn in (-1, 1):
            pts = [(64 + sgn * (half - 2), face_top + 2), (64 + sgn * 24, face_top + 3),
                   (64 + sgn * 24, face_top + 7), (64 + sgn * (half - 4), face_top + 9)]
            d.polygon(pts, fill=LAMP, outline=OUTLINE)
            d.line([(64 + sgn * (half - 5), face_top + 5), (64 + sgn * 27, face_top + 5)], fill=(255, 255, 255))
            d.rectangle(sorted_box(64 + sgn * (half - 6), face_top + 11, 64 + sgn * (half - 12), face_top + 12), fill=AMBER)
        d.rounded_rectangle([64 - 19, face_top + 2, 64 + 19, face_top + 9], 3, fill=TRIM, outline=OUTLINE)
        d.line([(64 - 16, face_top + 5), (64 + 16, face_top + 5)], fill=(60, 60, 68))
        d.ellipse([61, face_top + 3, 67, face_top + 8], fill=(200, 204, 210))
        by = face_bot - 4
        d.rounded_rectangle([64 - 26, by - 2, 64 + 26, by + 2], 2, fill=TRIM)  # lower intake
        for x in (64 - half + 6, 64 + half - 12):
            d.rectangle([x, by - 2, x + 6, by + 1], fill=(210, 214, 220), outline=OUTLINE)
    d.line([(64 - half + 4, face_bot), (64 + half - 4, face_bot)], fill=TRIM, width=2)  # bumper lip
    return img


def sorted_box(x0, y0, x1, y1):
    return [min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1)]


# ---------------------------------------------------------------- the family's cars
def durango() -> Image.Image:
    """Mom's silver-gray SUV with a black roof rack, nose toward the viewer."""
    return front_view((178, 184, 192), "suv")


def gti() -> Image.Image:
    """Dad's dark gray hatchback, side on: silver rims, red brake calipers and the red stripe at the nose."""
    return side_view((66, 70, 78), "hatch", rim=(184, 190, 198), caliper=(210, 40, 40), accent=(210, 40, 40))
