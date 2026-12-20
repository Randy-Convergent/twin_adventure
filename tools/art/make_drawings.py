"""Pictures the friends show the twins: a kid's crayon drawing, drawn in code (no photos).

    python tools/art/make_drawings.py

writes public/assets/pictures/drawing.png (Olivia's dog with wings, 320 x 240 px, shown at 160 x 120
points under the HUD's 2x zoom so the crayon lines stay sharp).
"""
import math
import os
import random

from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "assets", "pictures")

W, H = 320, 240
PAPER = (250, 247, 236)
RULE = (196, 214, 236)
MARGIN = (240, 170, 170)


def crayon(d, pts, color, width=5, rnd=None, passes=2):
    """A wobbly crayon stroke through pts, gone over twice like a kid does."""
    rnd = rnd or random.Random(0)
    for _ in range(passes):
        wob = [(x + rnd.uniform(-1.4, 1.4), y + rnd.uniform(-1.4, 1.4)) for x, y in pts]
        d.line(wob, fill=color, width=width, joint="curve")


def scribble_fill(d, box, color, rnd, step=5, width=4, slant=0.5):
    """Fill a box with back-and-forth crayon scribbles."""
    x0, y0, x1, y1 = box
    y = y0
    while y < y1:
        d.line([(x0 + rnd.uniform(-2, 2), y), (x1 + rnd.uniform(-2, 2), y + (x1 - x0) * slant * 0.1)], fill=color, width=width)
        y += step


def ellipse_pts(cx, cy, rx, ry, n=28, start=0.0, end=2 * math.pi):
    return [(cx + rx * math.cos(start + (end - start) * i / n), cy + ry * math.sin(start + (end - start) * i / n))
            for i in range(n + 1)]


def drawing() -> Image.Image:
    rnd = random.Random(7)
    img = Image.new("RGBA", (W, H), PAPER + (255,))
    d = ImageDraw.Draw(img)
    for y in range(28, H, 18):  # notebook paper
        d.line([(0, y), (W, y)], fill=RULE, width=1)
    d.line([(30, 0), (30, H)], fill=MARGIN, width=1)

    # sky, sun and a cloud
    for _ in range(26):
        x, y = rnd.uniform(40, 300), rnd.uniform(10, 70)
        d.line([(x, y), (x + rnd.uniform(14, 26), y + rnd.uniform(-3, 3))], fill=(140, 190, 240), width=3)
    d.ellipse((262, 12, 300, 50), fill=(255, 214, 64), outline=(245, 160, 40), width=3)
    for k in range(10):
        a = k * math.pi / 5
        crayon(d, [(281 + 24 * math.cos(a), 31 + 24 * math.sin(a)), (281 + 34 * math.cos(a), 31 + 34 * math.sin(a))],
               (245, 180, 40), 3, rnd, 1)
    for cx in (70, 88, 106):
        d.ellipse((cx - 14, 26, cx + 14, 50), fill=(255, 255, 255), outline=(170, 190, 215), width=2)

    # grass
    scribble_fill(d, (34, 196, 316, 236), (96, 186, 72), rnd, step=6)
    for x in range(36, 316, 7):
        crayon(d, [(x, 198), (x + rnd.uniform(-3, 3), 186 + rnd.uniform(-4, 2))], (70, 160, 60), 3, rnd, 1)
    for fx in (60, 250, 290):  # flowers
        d.ellipse((fx - 6, 182, fx + 6, 194), fill=(240, 110, 170))
        d.ellipse((fx - 2, 186, fx + 2, 190), fill=(255, 220, 60))

    # the flying dog: golden, smiling, big white wings, a little up in the sky
    gold, dark = (232, 168, 70), (150, 90, 30)
    # back wing
    wing = [(150, 112), (128, 64), (150, 76), (160, 58), (174, 78), (186, 66), (184, 108)]
    d.polygon(wing, fill=(236, 240, 250), outline=(120, 140, 190))
    # body, legs, tail
    d.ellipse((112, 104, 214, 156), fill=gold, outline=dark, width=4)
    for lx in (124, 146, 182, 200):
        crayon(d, [(lx, 150), (lx - 4, 176)], dark, 7, rnd)
        crayon(d, [(lx, 150), (lx - 4, 174)], gold, 4, rnd, 1)
    crayon(d, [(114, 122), (96, 108), (90, 92)], dark, 6, rnd)
    # head and ears
    d.ellipse((196, 82, 252, 132), fill=gold, outline=dark, width=4)
    d.polygon([(204, 92), (190, 118), (212, 110)], fill=(196, 120, 50), outline=dark)
    d.polygon([(240, 90), (256, 116), (236, 110)], fill=(196, 120, 50), outline=dark)
    d.ellipse((240, 106, 252, 116), fill=(60, 40, 30))  # nose
    d.ellipse((216, 96, 224, 106), fill=(40, 30, 30))  # eye
    d.ellipse((218, 97, 221, 100), fill=(255, 255, 255))
    crayon(d, ellipse_pts(236, 114, 10, 8, 10, 0.3, 2.6), (120, 50, 40), 3, rnd, 1)  # smile
    d.ellipse((227, 118, 237, 130), fill=(240, 120, 140))  # tongue
    # red collar
    crayon(d, [(204, 120), (214, 130), (226, 134)], (220, 50, 50), 6, rnd)
    # front wing, over the body
    wing2 = [(150, 118), (118, 74), (142, 84), (146, 62), (166, 84), (176, 70), (182, 116)]
    d.polygon(wing2, fill=(255, 255, 255), outline=(110, 130, 185))
    for a, b in (((132, 84), (156, 114)), ((148, 74), (164, 112)), ((168, 82), (174, 112))):
        crayon(d, [a, b], (150, 170, 215), 2, rnd, 1)
    # motion lines and hearts
    for y in (112, 128, 144):
        crayon(d, [(70, y), (96, y + 2)], (150, 150, 160), 3, rnd, 1)
    for hx, hy in ((268, 72), (60, 150)):
        d.polygon([(hx, hy + 10), (hx - 9, hy), (hx - 5, hy - 5), (hx, hy - 1), (hx + 5, hy - 5), (hx + 9, hy)], fill=(235, 70, 100))

    # two bits of tape at the top
    for tx in (40, 250):
        tape = Image.new("RGBA", (44, 16), (255, 246, 180, 170))
        tape = tape.rotate(-8 if tx < 100 else 8, expand=True, resample=Image.BICUBIC)
        img.alpha_composite(tape, (tx, 0))
    d = ImageDraw.Draw(img)
    d.rectangle((0, 0, W - 1, H - 1), outline=(205, 198, 180), width=2)
    return img


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, "drawing.png")
    drawing().save(path)
    print("wrote", os.path.relpath(path, ROOT))


if __name__ == "__main__":
    main()
