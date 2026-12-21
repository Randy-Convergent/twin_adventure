"""Pictures for the little library's storybooks, drawn in code (no photos, no outside art).

    python tools/art/make_book_pictures.py

writes public/assets/pictures/books/<key>.png, 400 x 300 px each, shown at 200 x 150 points under the
HUD's 2x zoom. Each is drawn at twice that size and scaled down, so the edges come out soft, like a
picture book. content/books.json says which page shows which picture.
"""
import math
import os
import random

from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "assets", "pictures", "books")

W, H = 400, 300
S = 2  # drawn at 2x, then scaled down
INK = (58, 47, 37)


class Pic:
    """A drawing surface that takes coordinates in the final 400 x 300 picture."""

    def __init__(self, top, bottom=None):
        self.img = Image.new("RGB", (W * S, H * S), top)
        self.d = ImageDraw.Draw(self.img)
        if bottom:
            for y in range(H * S):
                t = y / (H * S)
                self.d.line([(0, y), (W * S, y)], fill=tuple(int(a + (b - a) * t) for a, b in zip(top, bottom)))

    def _b(self, box):
        return [v * S for v in box]

    def ellipse(self, box, fill, outline=INK, width=2):
        self.d.ellipse(self._b(box), fill=fill, outline=outline, width=int(width * S) if outline else 0)

    def rect(self, box, fill, outline=INK, width=2, radius=0):
        if radius:
            self.d.rounded_rectangle(self._b(box), radius * S, fill=fill, outline=outline, width=int(width * S) if outline else 0)
        else:
            self.d.rectangle(self._b(box), fill=fill, outline=outline, width=int(width * S) if outline else 0)

    def poly(self, pts, fill, outline=INK, width=2):
        self.d.polygon([(x * S, y * S) for x, y in pts], fill=fill, outline=outline, width=int(width * S) if outline else 0)

    def line(self, pts, fill=INK, width=2):
        self.d.line([(x * S, y * S) for x, y in pts], fill=fill, width=int(width * S), joint="curve")

    def arc(self, box, start, end, fill=INK, width=2):
        self.d.arc(self._b(box), start, end, fill=fill, width=int(width * S))

    def dot(self, x, y, r, fill=INK):
        self.ellipse((x - r, y - r, x + r, y + r), fill, None)

    def save(self, key):
        os.makedirs(OUT, exist_ok=True)
        self.img.resize((W, H), Image.LANCZOS).save(os.path.join(OUT, f"{key}.png"))


# ------------------------------------------------------------------ small pieces
def eyes(p, x, y, gap=8, r=2.5):
    p.dot(x - gap / 2, y, r)
    p.dot(x + gap / 2, y, r)


def smile(p, x, y, w=8):
    p.arc((x - w / 2, y - w / 2, x + w / 2, y + w / 4), 20, 160, width=1.6)


def ground(p, y, color, wobble=6, seed=1):
    rnd = random.Random(seed)
    pts = [(0, H)] + [(x, y + rnd.uniform(-wobble, wobble)) for x in range(0, W + 25, 25)] + [(W, H)]
    p.poly(pts, color, None)


def cloud(p, x, y, s=1.0, fill=(255, 255, 255)):
    for dx, dy, r in ((-22, 4, 16), (0, -6, 20), (22, 4, 16), (8, 8, 14), (-10, 8, 14)):
        p.ellipse((x + (dx - r) * s, y + (dy - r) * s, x + (dx + r) * s, y + (dy + r) * s), fill, None)


def mushroom(p, x, y, s=1.0, cap=(214, 76, 64)):
    p.rect((x - 6 * s, y - 16 * s, x + 6 * s, y), (246, 236, 214), width=1.5)
    p.d.pieslice(p._b((x - 22 * s, y - 34 * s, x + 22 * s, y - 2 * s)), 180, 360, fill=cap, outline=INK, width=int(1.5 * S))
    for dx in (-10, 2, 12):
        p.dot(x + dx * s, y - 24 * s + abs(dx) * 0.3 * s, 2.5 * s, (255, 255, 255))


def snail(p, x, y, s=1.0):
    p.poly([(x - 34 * s, y), (x + 30 * s, y), (x + 38 * s, y - 16 * s), (x + 30 * s, y - 20 * s), (x - 30 * s, y - 6 * s)], (236, 200, 150))
    p.line([(x + 30 * s, y - 20 * s), (x + 28 * s, y - 34 * s)], width=1.5)
    p.line([(x + 36 * s, y - 18 * s), (x + 40 * s, y - 32 * s)], width=1.5)
    p.dot(x + 28 * s, y - 35 * s, 2.5 * s)
    p.dot(x + 40 * s, y - 33 * s, 2.5 * s)
    p.ellipse((x - 26 * s, y - 42 * s, x + 14 * s, y - 2 * s), (232, 120, 150))
    for r in (14, 8, 3):
        p.arc((x - 6 * s - r * s, y - 22 * s - r * s, x - 6 * s + r * s, y - 22 * s + r * s), 0, 300, width=1.5)
    smile(p, x + 33 * s, y - 10 * s, 6 * s)


def beetle(p, x, y, color=(60, 130, 90)):
    p.ellipse((x - 10, y - 8, x + 10, y + 8), color)
    p.line([(x, y - 8), (x, y + 8)], width=1.2)
    p.ellipse((x + 7, y - 5, x + 15, y + 5), (40, 40, 40), None)


def house(p, x, y, w, h, wall, roof):
    p.rect((x, y, x + w, y + h), wall)
    p.poly([(x - 6, y), (x + w / 2, y - h * 0.6), (x + w + 6, y)], roof)
    p.rect((x + w * 0.4, y + h * 0.45, x + w * 0.6, y + h), (130, 80, 50))
    p.rect((x + w * 0.1, y + h * 0.2, x + w * 0.3, y + h * 0.42), (190, 225, 245))
    p.rect((x + w * 0.7, y + h * 0.2, x + w * 0.9, y + h * 0.42), (190, 225, 245))


def girl(p, x, y, shirt=(230, 110, 120), hair=(110, 70, 40)):
    p.rect((x - 10, y - 30, x + 10, y), shirt, radius=4)
    p.line([(x - 6, y), (x - 6, y + 14)], width=4)
    p.line([(x + 6, y), (x + 6, y + 14)], width=4)
    p.ellipse((x - 12, y - 54, x + 12, y - 30), (250, 214, 186))
    p.d.chord(p._b((x - 13, y - 56, x + 13, y - 34)), 180, 360, fill=hair)
    eyes(p, x, y - 42, 8, 1.8)
    smile(p, x, y - 37, 6)


def squirrel(p, x, y, s=1.0):
    gray = (150, 150, 160)
    p.ellipse((x - 40 * s, y - 70 * s, x - 6 * s, y - 4 * s), (170, 170, 182))  # tail
    p.ellipse((x - 16 * s, y - 34 * s, x + 14 * s, y), gray)
    p.ellipse((x - 6 * s, y - 56 * s, x + 20 * s, y - 30 * s), gray)
    p.poly([(x - 2 * s, y - 52 * s), (x + 2 * s, y - 64 * s), (x + 6 * s, y - 52 * s)], gray)
    p.dot(x + 11 * s, y - 45 * s, 2.5 * s)
    p.dot(x + 20 * s, y - 40 * s, 2 * s, (80, 50, 50))


def acorn(p, x, y, s=1.0):
    p.ellipse((x - 26 * s, y - 52 * s, x + 26 * s, y + 6 * s), (196, 130, 60))
    p.d.chord(p._b((x - 30 * s, y - 64 * s, x + 30 * s, y - 20 * s)), 180, 360, fill=(130, 90, 50), outline=INK, width=int(2 * S))
    p.line([(x, y - 64 * s), (x + 4 * s, y - 74 * s)], width=3 * s)


def mouse(p, x, y, s=1.0, color=(170, 160, 160)):
    p.ellipse((x - 14 * s, y - 14 * s, x + 14 * s, y + 6 * s), color)
    p.ellipse((x - 16 * s, y - 24 * s, x - 4 * s, y - 12 * s), (230, 180, 190))
    p.ellipse((x + 4 * s, y - 24 * s, x + 16 * s, y - 12 * s), (230, 180, 190))
    eyes(p, x, y - 6 * s, 8 * s, 1.8 * s)
    p.dot(x, y - 1 * s, 2 * s, (220, 120, 140))


def cat(p, x, y, s=1.0, fur=(240, 160, 70)):
    p.ellipse((x - 18 * s, y - 30 * s, x + 18 * s, y), fur)
    p.ellipse((x - 16 * s, y - 56 * s, x + 16 * s, y - 26 * s), fur)
    p.poly([(x - 15 * s, y - 46 * s), (x - 12 * s, y - 62 * s), (x - 3 * s, y - 54 * s)], fur)
    p.poly([(x + 15 * s, y - 46 * s), (x + 12 * s, y - 62 * s), (x + 3 * s, y - 54 * s)], fur)
    eyes(p, x, y - 42 * s, 12 * s, 2.5 * s)
    p.dot(x, y - 36 * s, 2 * s, (220, 110, 120))
    p.line([(x + 16 * s, y - 6 * s), (x + 32 * s, y - 20 * s), (x + 30 * s, y - 32 * s)], fur, 5 * s)


def dragon(p, x, y, s=1.0):
    purple, belly = (130, 90, 190), (230, 200, 240)
    p.line([(x - 30 * s, y - 10 * s), (x - 60 * s, y - 4 * s), (x - 70 * s, y - 20 * s), (x - 60 * s, y - 30 * s)], purple, 9 * s)
    p.poly([(x - 10 * s, y - 50 * s), (x - 44 * s, y - 84 * s), (x - 30 * s, y - 48 * s)], (170, 130, 220))
    p.ellipse((x - 34 * s, y - 56 * s, x + 26 * s, y), purple)
    p.ellipse((x - 18 * s, y - 40 * s, x + 14 * s, y - 4 * s), belly, None)
    p.ellipse((x + 2 * s, y - 92 * s, x + 46 * s, y - 52 * s), purple)
    p.poly([(x + 10 * s, y - 88 * s), (x + 8 * s, y - 104 * s), (x + 20 * s, y - 90 * s)], (250, 210, 90))
    p.poly([(x + 30 * s, y - 90 * s), (x + 34 * s, y - 106 * s), (x + 40 * s, y - 88 * s)], (250, 210, 90))
    eyes(p, x + 26 * s, y - 74 * s, 12 * s, 3 * s)
    smile(p, x + 28 * s, y - 64 * s, 10 * s)


def firefly(p, x, y, bg=(30, 30, 60)):
    """A firefly with a soft glow that fades into the night colour bg."""
    for r in range(24, 6, -2):
        t = (1 - r / 24) ** 1.5
        c = tuple(int(b + (g - b) * t) for b, g in zip(bg, (255, 236, 130)))
        p.ellipse((x - r, y - r, x + r, y + r), c, None)
    p.ellipse((x - 5, y - 5, x + 5, y + 5), (255, 240, 120), None)
    p.ellipse((x + 2, y - 7, x + 10, y + 1), (60, 60, 70), None)
    p.ellipse((x - 2, y - 12, x + 6, y - 4), (220, 230, 250), None)


def robot(p, x, y, s=1.0, glow=False):
    silver, blue = (190, 198, 208), (90, 180, 255)
    if glow:
        for r, c in ((120, (40, 60, 100)), (80, (60, 90, 140)), (46, (90, 130, 180))):
            p.ellipse((x - r * s, y - 40 * s - r * s, x + r * s, y - 40 * s + r * s), c, None)
    p.ellipse((x - 24 * s, y - 8 * s, x - 8 * s, y + 8 * s), (80, 80, 90))
    p.ellipse((x + 8 * s, y - 8 * s, x + 24 * s, y + 8 * s), (80, 80, 90))
    p.rect((x - 26 * s, y - 50 * s, x + 26 * s, y - 4 * s), silver, radius=6 * s)
    p.rect((x - 14 * s, y - 40 * s, x + 14 * s, y - 18 * s), (60, 70, 90), radius=3 * s)
    for k in range(3):
        p.dot(x - 8 * s + k * 8 * s, y - 29 * s, 3 * s, blue)
    p.rect((x - 20 * s, y - 84 * s, x + 20 * s, y - 54 * s), silver, radius=6 * s)
    p.line([(x, y - 84 * s), (x, y - 96 * s)], width=2 * s)
    p.dot(x, y - 98 * s, 4 * s, blue)
    p.dot(x - 8 * s, y - 70 * s, 4 * s, blue)
    p.dot(x + 8 * s, y - 70 * s, 4 * s, blue)
    smile(p, x, y - 62 * s, 10 * s)


def flower(p, x, y, color, h=60):
    p.line([(x, y), (x, y - h)], (70, 150, 70), 3)
    p.ellipse((x + 2, y - h * 0.55, x + 16, y - h * 0.45), (90, 170, 80), None)
    for k in range(6):
        a = k * math.pi / 3
        cx, cy = x + 10 * math.cos(a), y - h + 10 * math.sin(a)
        p.ellipse((cx - 8, cy - 8, cx + 8, cy + 8), color, None)
    p.dot(x, y - h, 6, (250, 220, 90))


def stars(p, n, seed, top=0, bottom=180):
    rnd = random.Random(seed)
    for _ in range(n):
        x, y, r = rnd.uniform(0, W), rnd.uniform(top, bottom), rnd.choice((1.2, 1.6, 2.2))
        p.dot(x, y, r, (255, 250, 220))


def rain(p, seed, n=80, color=(170, 200, 235)):
    rnd = random.Random(seed)
    for _ in range(n):
        x, y = rnd.uniform(0, W), rnd.uniform(0, H)
        p.line([(x, y), (x - 4, y + 12)], color, 1.6)


def waves(p, y0, color, crest=(235, 245, 250), seed=3):
    p.rect((0, y0, W, H), color, None)
    rnd = random.Random(seed)
    for row in range(5):
        y = y0 + 10 + row * 18
        for x in range(-20, W, 40):
            xx = x + rnd.uniform(-6, 6) + (row % 2) * 20
            p.arc((xx, y - 6, xx + 30, y + 10), 200, 340, crest, 2)


# ------------------------------------------------------------------ the pictures
def snail_garden():
    p = Pic((190, 225, 250), (235, 245, 250))
    p.dot(340, 50, 26, (255, 220, 90))
    ground(p, 200, (120, 185, 90), seed=2)
    for x in (40, 90, 140):
        p.line([(x, 205), (x, 150)], (80, 150, 70), 3)
        p.ellipse((x - 14, 136, x + 14, 160), (230, 90, 70))  # tomatoes
    p.poly([(190, 214), (250, 150), (330, 160), (360, 214)], (90, 170, 80))  # Shelly's leaf
    p.line([(200, 212), (330, 162)], (60, 130, 60), 2)
    snail(p, 270, 238, 1.2)
    return p


def snail_rain():
    p = Pic((120, 135, 160), (170, 180, 200))
    cloud(p, 90, 40, 1.6, (200, 205, 215))
    cloud(p, 300, 30, 1.8, (190, 195, 210))
    ground(p, 200, (100, 160, 90), seed=4)
    for x in range(20, W, 46):
        p.ellipse((x, 236, x + 34, 252), (150, 150, 160))  # wet stones
        p.line([(x + 6, 240), (x + 18, 240)], (230, 240, 250), 1.5)
    mushroom(p, 70, 200, 1.4)
    mushroom(p, 330, 196, 1.2, (230, 160, 60))
    beetle(p, 62, 196)
    beetle(p, 322, 192, (70, 90, 160))
    snail(p, 210, 244, 1.1)
    for k in range(3):
        p.line([(140 - k * 14, 222 + k * 8), (110 - k * 14, 222 + k * 8)], (240, 245, 250), 2)  # whoosh
    rain(p, 5)
    return p


def cloud_rooftops():
    p = Pic((140, 200, 245), (210, 235, 250))
    cloud(p, 200, 80, 1.6)
    eyes(p, 196, 78, 14, 3)
    smile(p, 198, 90, 10)
    ground(p, 250, (110, 180, 90), wobble=3, seed=6)
    house(p, 20, 200, 90, 60, (240, 220, 180), (180, 80, 70))
    house(p, 150, 190, 100, 70, (200, 220, 240), (90, 100, 140))
    house(p, 290, 205, 90, 55, (250, 240, 220), (120, 150, 90))
    return p


def cloud_puppy():
    p = Pic((140, 200, 245), (215, 235, 250))
    white = (255, 255, 255)
    p.ellipse((130, 50, 280, 120), white, None)  # body
    for lx in (145, 175, 235, 260):
        p.ellipse((lx - 12, 100, lx + 12, 150), white, None)
    p.ellipse((240, 20, 320, 86), white, None)  # head
    p.ellipse((300, 50, 344, 78), white, None)  # nose
    p.ellipse((236, 30, 262, 96), (236, 242, 250), None)  # floppy ear
    p.ellipse((96, 40, 140, 70), white, None)  # wagging tail
    p.line([(80, 36), (90, 30)], (255, 255, 255), 4)
    eyes(p, 290, 48, 14, 3)
    p.dot(340, 60, 5)
    smile(p, 312, 72, 10)
    ground(p, 250, (110, 180, 90), wobble=3, seed=7)
    p.rect((0, 236, W, 248), (220, 190, 140), None)  # fence rail
    for x in range(10, W, 30):
        p.rect((x, 222, x + 12, 260), (235, 215, 170), width=1.2)
    girl(p, 120, 272)
    p.line([(130, 238), (150, 210)], width=4)  # pointing arm
    return p


def sock_basket():
    p = Pic((245, 232, 210), (230, 214, 190))
    p.rect((0, 220, W, H), (190, 150, 110), None)  # floor
    p.rect((120, 140, 280, 250), (210, 170, 110), radius=10)
    for y in range(156, 250, 16):
        p.line([(124, y), (276, y)], (170, 130, 80), 1.5)
    socks = [((140, 120, 190, 150), (230, 90, 90)), ((190, 110, 250, 142), (90, 140, 220)), ((230, 124, 280, 150), (250, 200, 80))]
    for box, c in socks:
        p.rect(box, c, radius=12)
    p.rect((300, 236, 360, 256), (120, 200, 140), radius=10)  # the lonely sock
    for x in range(306, 360, 10):
        p.line([(x, 238), (x, 254)], (255, 255, 255), 2)
    p.arc((40, 40, 80, 80), 180, 90, INK, 6)  # a big question mark: where did it go?
    p.line([(60, 80), (60, 96)], INK, 6)
    p.dot(60, 110, 4)
    return p


def sock_mice():
    p = Pic((70, 55, 60), (110, 90, 90))
    p.rect((20, 30, 380, 280), (150, 115, 90), radius=6)  # inside the closet
    p.rect((20, 230, 380, 280), (120, 90, 70), None)
    bags = [(60, (230, 90, 90), "stripes"), (170, (90, 140, 220), "dots"), (280, (60, 70, 120), "rockets")]
    for x, c, kind in bags:
        p.rect((x, 200, x + 90, 240), c, radius=16)
        if kind == "stripes":
            for k in range(x + 14, x + 90, 16):
                p.line([(k, 202), (k, 238)], (255, 255, 255), 4)
        elif kind == "dots":
            for k in range(x + 14, x + 86, 18):
                p.dot(k, 212, 4, (255, 255, 255))
                p.dot(k + 8, 228, 4, (255, 255, 255))
        else:
            for k in range(x + 20, x + 86, 26):
                p.poly([(k, 230), (k + 6, 208), (k + 12, 230)], (240, 240, 245), None)
                p.dot(k + 6, 234, 3, (250, 160, 60))
        mouse(p, x + 18, 214, 0.9)
    mouse(p, 210, 150, 1.6, (190, 180, 180))  # mama mouse with her needle
    p.line([(236, 150), (262, 128)], (210, 210, 220), 2)
    p.line([(262, 128), (300, 110), (330, 130)], (230, 90, 90), 1.5)
    return p


def pip_acorn():
    p = Pic((250, 215, 160), (250, 235, 200))
    p.rect((300, 0, 360, 230), (140, 100, 70), None)  # the oak
    p.ellipse((250, -60, 420, 90), (200, 120, 50), None)
    ground(p, 220, (170, 160, 80), seed=8)
    rnd = random.Random(3)
    for _ in range(26):
        x, y = rnd.uniform(0, W), rnd.uniform(226, 290)
        p.ellipse((x - 6, y - 3, x + 6, y + 3), rnd.choice([(220, 120, 50), (200, 80, 40), (230, 170, 60)]), None)
    squirrel(p, 110, 250, 1.3)
    acorn(p, 210, 252, 1.4)
    return p


def pip_push():
    p = Pic((180, 220, 245), (230, 240, 250))
    ground(p, 200, (130, 180, 90), seed=9)
    acorn(p, 210, 250, 1.3)
    squirrel(p, 150, 256, 1.0)
    # rabbit
    p.ellipse((80, 220, 120, 256), (240, 240, 240))
    p.ellipse((96, 196, 124, 224), (240, 240, 240))
    p.ellipse((100, 160, 110, 204), (240, 240, 240))
    p.ellipse((112, 162, 122, 206), (240, 240, 240))
    p.dot(115, 208, 2)
    # turtle, far behind
    p.ellipse((10, 240, 60, 266), (110, 160, 90))
    p.ellipse((54, 246, 70, 260), (150, 190, 120))
    p.dot(64, 251, 1.6)
    # crow overhead
    p.ellipse((230, 70, 270, 94), (40, 40, 50), None)
    p.poly([(240, 80), (210, 50), (262, 76)], (50, 50, 60), None)
    p.poly([(260, 80), (300, 56), (268, 86)], (50, 50, 60), None)
    p.poly([(270, 82), (284, 86), (270, 90)], (240, 180, 60), None)
    return p


def lighthouse_island():
    p = Pic((250, 170, 120), (250, 220, 170))
    p.dot(80, 210, 34, (255, 210, 120))
    waves(p, 220, (70, 120, 170), seed=1)
    p.ellipse((120, 200, 300, 250), (130, 120, 110))  # the island
    p.poly([(180, 220), (196, 60), (234, 60), (250, 220)], (250, 250, 245))
    for y in (100, 150, 200):
        p.poly([(186 + (220 - y) * 0.09 - 3, y), (244 - (220 - y) * 0.09 + 3, y), (244 - (220 - y) * 0.09 + 6, y + 16),
                (186 + (220 - y) * 0.09 - 6, y + 16)], (210, 70, 70), None)
    p.rect((190, 34, 240, 62), (255, 230, 140))
    p.poly([(184, 34), (215, 10), (246, 34)], (60, 70, 90))
    cat(p, 262, 222, 0.6)
    return p


def lighthouse_storm():
    p = Pic((40, 50, 80), (70, 80, 110))
    p.poly([(215, 40), (420, -20), (420, 130)], (250, 240, 170), None)  # the beam
    p.poly([(215, 40), (420, 110), (420, 170)], (230, 220, 160), None)
    waves(p, 200, (40, 70, 110), crest=(200, 220, 240), seed=2)
    p.poly([(150, 300), (190, 60), (240, 60), (280, 300)], (230, 230, 225))
    p.rect((190, 26, 240, 60), (255, 236, 150))
    p.poly([(184, 26), (215, 4), (246, 26)], (60, 70, 90))
    # the little fishing boat
    p.poly([(310, 222), (380, 222), (368, 240), (322, 240)], (200, 90, 60))
    p.line([(345, 222), (345, 180)], width=2)
    p.poly([(347, 184), (372, 214), (347, 214)], (240, 240, 230))
    rain(p, 11, 60, (150, 170, 210))
    return p


def rosie_packet():
    p = Pic((250, 240, 225), (240, 228, 210))
    p.rect((0, 210, W, H), (200, 160, 120), None)  # kitchen table
    p.rect((130, 40, 270, 240), (255, 250, 240), radius=4)
    for k, c in enumerate([(230, 80, 80), (240, 150, 60), (240, 210, 70), (100, 180, 90), (80, 140, 220), (150, 100, 200)]):
        p.arc((150 + k * 4, 80 + k * 4, 250 - k * 4, 180 - k * 4), 180, 360, c, 6)
    p.rect((160, 150, 240, 162), (110, 80, 60), None, radius=3)
    for k in range(5):
        p.ellipse((150 + k * 22, 250, 158 + k * 22, 258), (150, 110, 70))
    return p


def rosie_rainbow():
    p = Pic((170, 215, 250), (225, 240, 250))
    ground(p, 230, (120, 90, 60), wobble=2, seed=10)
    colors = [(230, 70, 70), (245, 150, 50), (245, 215, 60), (90, 180, 80), (70, 130, 220), (150, 90, 200)]
    for k, c in enumerate(colors):
        flower(p, 60 + k * 56, 240, c, 70 + (k % 2) * 10)
    # a butterfly and a bumblebee
    p.ellipse((300, 60, 316, 80), (250, 160, 200), None)
    p.ellipse((316, 60, 332, 80), (250, 160, 200), None)
    p.line([(316, 62), (316, 82)], width=2)
    p.ellipse((90, 70, 112, 86), (250, 210, 60))
    p.line([(98, 71), (98, 85)], width=2)
    p.line([(104, 71), (104, 85)], width=2)
    p.ellipse((94, 60, 106, 72), (230, 240, 250), None)
    return p


def ember_cave():
    p = Pic((20, 18, 30), (30, 26, 40))
    p.ellipse((120, 30, 420, 340), (60, 70, 110), None)  # the cave mouth, rainy night outside
    rain(p, 12, 40, (110, 130, 170))
    p.rect((0, 260, W, H), (40, 34, 44), None)
    dragon(p, 110, 262, 0.9)
    for ex in (128.0, 138.8):  # Ember's eyes squeezed shut
        p.dot(ex, 195.4, 4.5, (130, 90, 190))
        p.arc((ex - 4, 191, ex + 4, 199), 20, 160, INK, 1.8)
    firefly(p, 300, 150, (60, 70, 110))
    return p


def ember_stars():
    p = Pic((20, 28, 70), (50, 60, 110))
    stars(p, 70, 4, 0, 190)
    p.dot(330, 50, 22, (240, 240, 220))
    p.dot(322, 46, 20, (20, 28, 70))
    ground(p, 230, (40, 70, 60), seed=12)
    for x, y in ((60, 200), (120, 180), (290, 215), (360, 190)):
        firefly(p, x, y, (40, 70, 60) if y > 205 else (45, 55, 102))
    dragon(p, 170, 280, 0.9)
    firefly(p, 236, 160, (40, 50, 96))
    return p


def bolt_bubbles():
    p = Pic((240, 236, 225), (225, 220, 210))
    p.rect((0, 200, W, H), (180, 200, 210), None)  # kitchen floor
    p.rect((20, 140, 160, 210), (220, 225, 230))  # counter and sink
    p.rect((40, 150, 140, 170), (170, 190, 200), radius=4)
    robot(p, 230, 270, 1.0)
    rnd = random.Random(5)
    for _ in range(34):
        x, y, r = rnd.uniform(10, 390), rnd.uniform(10, 200), rnd.uniform(6, 20)
        p.ellipse((x - r, y - r, x + r, y + r), (225, 240, 252), (150, 180, 210), 1.5)
        p.dot(x - r * 0.35, y - r * 0.35, r * 0.2, (255, 255, 255))
    return p


def bolt_glow():
    p = Pic((25, 28, 45), (35, 38, 55))
    p.rect((0, 230, W, H), (30, 30, 40), None)
    robot(p, 200, 260, 1.0, glow=True)
    # May in her pajamas, holding a flashlight
    girl(p, 300, 262, (190, 150, 220), (60, 40, 30))
    p.rect((280, 230, 296, 238), (230, 200, 60), width=1.2)
    rain(p, 13, 0)
    return p


def probe(p, x, y, s=1.0, body=(200, 206, 216), light=(110, 200, 255), extra=None):
    """A little space probe: a round body, a dish on top, two solar-panel wings and a glowing eye."""
    for side in (-1, 1):
        p.line([(x + side * 18 * s, y), (x + side * 30 * s, y)], width=2 * s)
        p.rect((x + side * 30 * s - (0 if side > 0 else 34 * s), y - 10 * s, x + side * 30 * s + (34 * s if side > 0 else 0), y + 10 * s),
               (60, 90, 160), width=1.5)
        for k in range(1, 3):
            gx = x + side * (30 + k * 11) * s
            p.line([(gx, y - 10 * s), (gx, y + 10 * s)], (140, 170, 220), 1)
    p.ellipse((x - 20 * s, y - 20 * s, x + 20 * s, y + 20 * s), body)
    p.line([(x, y - 20 * s), (x, y - 30 * s)], width=2 * s)
    p.d.chord(p._b((x - 12 * s, y - 40 * s, x + 12 * s, y - 24 * s)), 0, 180, fill=(230, 232, 238), outline=INK, width=int(1.5 * S))
    p.dot(x, y - 2 * s, 8 * s, light)
    p.dot(x - 2.5 * s, y - 4.5 * s, 2.5 * s, (255, 255, 255))
    smile(p, x, y + 11 * s, 9 * s)
    if extra == "music":
        for k, (dx, dy) in enumerate(((26, -34), (38, -46))):
            p.dot(x + dx * s, y + dy * s, 3.5 * s)
            p.line([(x + dx * s + 3 * s, y + dy * s), (x + dx * s + 3 * s, y + dy * s - 14 * s)], width=1.5 * s)
    elif extra == "map":
        p.rect((x - 46 * s, y + 22 * s, x - 18 * s, y + 42 * s), (250, 240, 210), width=1.2)
        p.line([(x - 42 * s, y + 36 * s), (x - 34 * s, y + 28 * s), (x - 24 * s, y + 34 * s)], (220, 80, 80), 1.5 * s)
    elif extra == "fast":
        for k in range(3):
            p.line([(x - 26 * s - k * 4 * s, y - 8 * s + k * 8 * s), (x - 50 * s - k * 4 * s, y - 8 * s + k * 8 * s)], (250, 250, 255), 2 * s)
    elif extra == "joke":
        p.rect((x + 18 * s, y - 56 * s, x + 50 * s, y - 36 * s), (255, 255, 255), width=1.2, radius=6 * s)
        p.dot(x + 28 * s, y - 46 * s, 2 * s)
        p.dot(x + 34 * s, y - 46 * s, 2 * s)
        p.dot(x + 40 * s, y - 46 * s, 2 * s)


def copies_bob():
    p = Pic((10, 14, 40), (30, 30, 70))
    stars(p, 90, 21, 0, H)
    p.ellipse((260, 170, 420, 330), (210, 170, 120), None)  # a big ringed planet
    p.arc((220, 225, 460, 275), 160, 380, (240, 220, 180), 5)
    p.dot(60, 60, 18, (235, 235, 225))
    for k in range(4):
        p.line([(90 - k * 10, 200 + k * 7), (40 - k * 10, 200 + k * 7)], (120, 150, 220), 2)
    probe(p, 150, 170, 1.4)
    return p


def copies_crew():
    p = Pic((14, 18, 50), (34, 34, 80))
    stars(p, 70, 22, 0, H)
    p.ellipse((-40, 230, 440, 420), (120, 110, 120), None)  # the lumpy asteroid they were built on
    for x, y, r in ((60, 270, 12), (200, 255, 16), (330, 280, 10)):
        p.ellipse((x - r, y - r / 2, x + r, y + r / 2), (90, 85, 95), None)
    crew = [(60, 150, (200, 206, 216), (110, 200, 255), None),        # Bob
            (130, 110, (214, 196, 160), (255, 200, 90), "music"),     # Sprocket
            (205, 160, (190, 214, 190), (120, 230, 140), "map"),      # Maple
            (275, 105, (220, 190, 214), (255, 120, 190), "joke"),     # Ziggy
            (345, 165, (220, 206, 180), (255, 140, 80), "fast")]      # Comet
    for x, y, body, light, extra in crew:
        probe(p, x, y, 0.85, body, light, extra)
    return p


def copies_river():
    p = Pic((30, 40, 90), (90, 80, 140))
    stars(p, 40, 23, 0, 110)
    p.poly([(0, 190), (90, 70), (170, 180), (250, 60), (400, 190), (400, 300), (0, 300)], (90, 80, 120), None)
    p.poly([(70, 96), (90, 70), (112, 100)], (240, 245, 255), None)  # snowy peaks
    p.poly([(228, 90), (250, 60), (274, 92)], (240, 245, 255), None)
    ground(p, 210, (70, 120, 100), wobble=4, seed=14)
    p.poly([(240, 110), (256, 110), (230, 220), (190, 300), (150, 300), (200, 220)], (110, 180, 240), None)  # the river
    for x, y in ((90, 250), (120, 270), (260, 255), (300, 275), (340, 248)):
        firefly(p, x, y, (70, 120, 100))
        p.ellipse((x - 9, y - 7, x + 9, y + 9), (255, 235, 150), None)  # fuzzy glowing creatures
        eyes(p, x, y, 6, 1.4)
    probe(p, 320, 90, 0.7, (220, 190, 214), (255, 120, 190), "joke")
    probe(p, 90, 140, 0.7)
    return p


PICTURES = {
    "snail-garden": snail_garden, "snail-rain": snail_rain,
    "cloud-rooftops": cloud_rooftops, "cloud-puppy": cloud_puppy,
    "sock-basket": sock_basket, "sock-mice": sock_mice,
    "acorn-pip": pip_acorn, "acorn-push": pip_push,
    "lighthouse-island": lighthouse_island, "lighthouse-storm": lighthouse_storm,
    "garden-packet": rosie_packet, "garden-rainbow": rosie_rainbow,
    "dragon-cave": ember_cave, "dragon-stars": ember_stars,
    "robot-bubbles": bolt_bubbles, "robot-glow": bolt_glow,
    "copies-bob": copies_bob, "copies-crew": copies_crew, "copies-river": copies_river,
}

if __name__ == "__main__":
    for key, draw in PICTURES.items():
        draw().save(key)
    print(f"wrote {len(PICTURES)} pictures to {os.path.relpath(OUT, ROOT)}")
