"""Make the Home Screen icon from the drawn portraits.

The full-size portraits live outside the repo, in the parent's private folder. They are used as they
are: only shrunk and placed on a drawn background, each with a soft white edge so they still read at
Home Screen size. The iPad rounds the corners itself, so the pictures are full squares with no
transparency. Saving through a fresh image drops any metadata.

    python tools/art/make_app_icon.py --src /path/to/private/character-art

After changing the picture, raise the ?v= number on the apple-touch-icon link in index.html, so an
iPad that remembers the old one asks again.
"""
from __future__ import annotations

import argparse
import math
import os

from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "public", "icons")
N = 1024  # drawn at this size, then shrunk
SIZES = {"icon-512.png": 512, "icon-192.png": 192, "apple-touch-icon.png": 180}


def portrait(src: str, name: str) -> Image.Image:
    """A portrait trimmed to the drawing."""
    img = Image.open(os.path.join(src, f"{name}-portrait.png")).convert("RGBA")
    return img.crop(img.getchannel("A").point(lambda a: 255 if a > 40 else 0).getbbox())


def sky() -> Image.Image:
    """A blue sky, lighter toward the ground, with pale sun rays."""
    top, bottom = (70, 170, 230), (190, 232, 250)
    strip = Image.new("RGBA", (1, N))
    for y in range(N):
        strip.putpixel((0, y), tuple(int(a + (b - a) * y / N) for a, b in zip(top, bottom)) + (255,))
    img = strip.resize((N, N))
    rays = Image.new("RGBA", (N, N))
    d = ImageDraw.Draw(rays)
    cx, cy, far = N / 2, N * 0.55, 1500
    for k in range(12):
        start = k * math.pi / 6 + 0.1
        ends = [(cx + far * math.cos(a), cy + far * math.sin(a)) for a in (start, start + math.pi / 12)]
        d.polygon([(cx, cy), *ends], fill=(255, 255, 255, 60))
    img.alpha_composite(rays)
    return img


def place(img: Image.Image, art: Image.Image, width: int, cx: int, y: int) -> None:
    """Shrink a portrait to `width` and put it on the icon, centred on `cx`, over a soft white edge."""
    art = art.resize((width, round(art.height * width / art.width)), Image.LANCZOS)
    x, pad = round(cx - width / 2), 30
    edge = Image.new("L", (art.width + 2 * pad, art.height + 2 * pad))
    edge.paste(art.getchannel("A"), (pad, pad))
    edge = edge.filter(ImageFilter.MaxFilter(17)).filter(ImageFilter.GaussianBlur(3))
    white = Image.new("RGBA", edge.size, (255, 255, 255, 255))
    white.putalpha(edge)
    for layer, at in ((white, (x - pad, y - pad)), (art, (x, y))):
        sheet = Image.new("RGBA", (N, N))
        sheet.paste(layer, at)
        img.alpha_composite(sheet)


def twins_and_lilly(src: str) -> Image.Image:
    img = sky()
    place(img, portrait(src, "amelia"), 620, 270, 60)
    place(img, portrait(src, "madison"), 620, 757, 50)
    hills = ImageDraw.Draw(img)
    hills.ellipse([-420, 655, 760, 1800], fill=(112, 186, 92, 255))
    hills.ellipse([270, 655, 1450, 1800], fill=(92, 168, 80, 255))
    place(img, portrait(src, "lilly"), 560, 512, 490)
    return img


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--src", required=True, help="the private character-art folder")
    icon = twins_and_lilly(parser.parse_args().src).convert("RGB")
    for name, size in SIZES.items():
        icon.resize((size, size), Image.LANCZOS).save(os.path.join(OUT, name))


if __name__ == "__main__":
    main()
