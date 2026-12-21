"""The neighbor's dog, walked on a leash by the dog walker: Lilly's drawn sheet recolored.

Lilly's golden coat becomes a dark chocolate coat with a tan muzzle, and her red collar turns
blue, so it reads as a different dog with the same drawn style and frame layout (64 x 64, the
DOG layout in src/objects/character.ts). The game draws it a little smaller than Lilly.

    python3 tools/art/neighbor_dog.py
"""
from __future__ import annotations

import colorsys
import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SPRITES = os.path.join(HERE, "..", "..", "public", "assets", "sprites")


def recolor(px: tuple[int, int, int, int]) -> tuple[int, int, int, int]:
    r, g, b, a = px
    if a == 0:
        return px
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    deg = h * 360
    if s > 0.35 and (deg < 12 or deg > 340) and l < 0.6:  # the red collar: blue
        r2, g2, b2 = colorsys.hls_to_rgb(215 / 360, l, s)
    elif s > 0.2 and 12 <= deg <= 55:  # golden coat: chocolate brown, lighter parts stay tan
        l2 = l * 0.55 if l < 0.62 else l * 0.8
        r2, g2, b2 = colorsys.hls_to_rgb(22 / 360, l2, min(1.0, s * 0.75))
    else:
        return px
    return (round(r2 * 255), round(g2 * 255), round(b2 * 255), a)


def main() -> None:
    src = Image.open(os.path.join(SPRITES, "lilly.png")).convert("RGBA")
    out = src.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            px[x, y] = recolor(px[x, y])
    out.save(os.path.join(SPRITES, "neighbor_dog.png"))  # no metadata: a plain PNG
    print("wrote neighbor_dog.png")


if __name__ == "__main__":
    main()
