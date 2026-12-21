"""Turn family photos into pixel-art dialogue portraits (runs on your own computer).

For each entry in a PRIVATE portraits.json (photo file + crop box), this script:
  1. opens the photo and drops all metadata (EXIF/GPS is never written out),
  2. crops the head and shoulders,
  3. removes the background with rembg (a local model; nothing is uploaded),
  4. smooths, shrinks to 192 x 192 and reduces to a small palette so it reads as pixel art,
  5. adds a dark outline and writes public/assets/portraits/<id>.png.

    python3 tools/photo_pipeline/make_portraits.py --photos ~/TwinAdventurePrivate/photos \
        --config ~/TwinAdventurePrivate/photos/portraits.json

portraits.json looks like:
    {"amelia": {"photo": "IMG_1615.jpg", "box": [x0, y0, x1, y1], "model": "bria-rmbg"}}
where box is the crop as fractions of the photo's width and height. Optional: "tint": [r, g, b]
multipliers to fix a color cast, "colors": palette size, "recolor": rules to change clothing
colors (see recolor()), "rotate": degrees to turn a tilted head upright, "squash": [y0, y1, k] to
shorten a band of the picture (fractions of its height, e.g. a beard) to k times its height. Use "isnet-general-use" for pets.
Tweak the box until the face fills about 60% of the square. Review every result before committing.
"""
from __future__ import annotations

import argparse
import json
import os

from PIL import Image, ImageChops, ImageEnhance, ImageFilter, ImageOps

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "assets", "portraits")
SIZE = 192  # shown at half scale in the dialogue box, so one texture pixel per screen pixel at 2x
WORK = 768  # working resolution before the final shrink
OUTLINE = (34, 32, 52, 255)


def square_crop(im: Image.Image, box) -> Image.Image:
    w, h = im.size
    x0, y0, x1, y1 = box[0] * w, box[1] * h, box[2] * w, box[3] * h
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    side = max(x1 - x0, y1 - y0)
    crop = (int(cx - side / 2), int(cy - side / 2), int(cx + side / 2), int(cy + side / 2))
    return im.crop(crop).resize((WORK, WORK), Image.LANCZOS)


_SESSIONS: dict = {}


def cut_out(im: Image.Image, model: str) -> Image.Image:
    """Cut the person (or pet) out of the photo.

    The default, bria-rmbg (BRIA RMBG 1.4), keeps hair edges much cleaner than u2net_human_seg.
    It needs a few GB of memory; the memory arena is turned off so several portraits fit in one run.
    """
    import onnxruntime as ort
    from rembg import new_session, remove  # imported here so --help works without it

    if model not in _SESSIONS:
        opts = ort.SessionOptions()
        opts.enable_cpu_mem_arena = False
        _SESSIONS[model] = new_session(model, sess_opts=opts)
    return remove(im, session=_SESSIONS[model], post_process_mask=True)


def keep_largest(mask: Image.Image) -> Image.Image:
    """Keep only the biggest blob of the cut-out, dropping stray bits of other people or furniture."""
    w, h = mask.size
    px = mask.load()
    seen = [[False] * w for _ in range(h)]
    best: list[tuple[int, int]] = []
    for y in range(h):
        for x in range(w):
            if px[x, y] and not seen[y][x]:
                blob, stack = [], [(x, y)]
                seen[y][x] = True
                while stack:
                    cx, cy = stack.pop()
                    blob.append((cx, cy))
                    for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                        if 0 <= nx < w and 0 <= ny < h and px[nx, ny] and not seen[ny][nx]:
                            seen[ny][nx] = True
                            stack.append((nx, ny))
                if len(blob) > len(best):
                    best = blob
    out = Image.new("L", mask.size, 0)
    op = out.load()
    for x, y in best:
        op[x, y] = 255
    return out


def recolor(img: Image.Image, rules: list) -> Image.Image:
    """Change clothing colors, e.g. a purple hoodie to yellow, keeping the light and shade.

    Each rule: {"below": 0.6 (only rows below this fraction of the height; "above" for rows above),
                "hue": [lo, hi] degrees and/or "max_sat": 0.2 (whites and grays), "min_sat",
                "to": [r, g, b]} - matching pixels take the hue and saturation of "to".
    Optional "right_of": 0.6 / "left_of": 0.2 limit a rule to columns right / left of that fraction, and "erase": true
    (instead of "to") makes matching pixels transparent, for background bits rembg kept.
    """
    import colorsys
    px = img.load()
    w, h = img.size
    for rule in rules:
        th, ts, tv = colorsys.rgb_to_hsv(*(v / 255 for v in rule.get("to", (0, 0, 0))))
        for y in range(int(h * rule.get("below", 0)), int(h * rule.get("above", 1))):
            for x in range(int(w * rule.get("right_of", 0)), int(w * rule.get("left_of", 1))):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                hh, ss, vv = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
                if "hue" in rule:
                    lo, hi = rule["hue"]
                    if not (lo <= hh * 360 <= hi):
                        continue
                if ss < rule.get("min_sat", 0) or ss > rule.get("max_sat", 1):
                    continue
                if rule.get("erase"):
                    px[x, y] = (r, g, b, 0)
                    continue
                # keep the shading: scale the target's brightness by how light this pixel is
                nv = min(1.0, tv * (0.55 + 0.6 * vv))
                nr, ng, nb = colorsys.hsv_to_rgb(th, ts, nv)
                px[x, y] = (int(nr * 255), int(ng * 255), int(nb * 255), a)
    return img


def squash(img: Image.Image, y0: float, y1: float, k: float) -> Image.Image:
    """Shorten the rows from y0 to y1 (fractions of the height) to k times their height. What was
    below moves up, and the bottom tenth stretches to fill the picture again."""
    w, h = img.size
    a, b = int(y0 * h), int(y1 * h)
    band = img.crop((0, a, w, b)).resize((w, max(1, int((b - a) * k))), Image.LANCZOS)
    rest = img.crop((0, b, w, h))
    out = Image.new(img.mode, (w, h), (0, 0, 0, 0))
    out.paste(img.crop((0, 0, w, a)), (0, 0))
    out.paste(band, (0, a))
    y = a + band.height
    out.paste(rest, (0, y))
    y += rest.height
    if y < h:  # stretch the last tenth down to the bottom edge
        tail_h = max(1, h // 10)
        tail = img.crop((0, h - tail_h, w, h)).resize((w, h - y + tail_h), Image.LANCZOS)
        out.paste(tail, (0, y - tail_h))
    return out


def pixelize(rgba: Image.Image, colors: int, tint=(1.0, 1.0, 1.0)) -> Image.Image:
    rgb = rgba.convert("RGB")
    if tint != (1.0, 1.0, 1.0):  # fix a color cast from the camera, e.g. [1.08, 1.0, 0.9] warms it up
        r, g, b = rgb.split()
        rgb = Image.merge("RGB", [ch.point(lambda v, k=k: min(255, int(v * k))) for ch, k in zip((r, g, b), tint)])
    alpha = rgba.getchannel("A")
    # flatten detail a little so the shrink keeps shapes, not photo noise
    rgb = rgb.filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.SMOOTH_MORE)
    rgb = ImageEnhance.Color(rgb).enhance(1.06)
    rgb = ImageEnhance.Contrast(rgb).enhance(1.08)
    small = rgb.resize((SIZE, SIZE), Image.BOX)
    a = keep_largest(alpha.resize((SIZE, SIZE), Image.BOX).point(lambda v: 255 if v > 110 else 0))
    q = small.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    out = q.convert("RGBA")
    out.putalpha(a)
    # outline around the silhouette
    grown = a.filter(ImageFilter.MaxFilter(5))  # 2 px outline
    edge = ImageChops.subtract(grown, a)
    outline = Image.new("RGBA", out.size, OUTLINE)
    base = Image.new("RGBA", out.size, (0, 0, 0, 0))
    base.paste(outline, (0, 0), edge)
    base.alpha_composite(out)
    return base


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--photos", required=True, help="private folder with the original photos")
    ap.add_argument("--config", required=True, help="private portraits.json")
    ap.add_argument("--only", help="comma-separated ids to (re)build")
    ap.add_argument("--colors", type=int, default=64)
    ap.add_argument("--out", default=OUT)
    ap.add_argument("--force", action="store_true", help="also overwrite portraits replaced by drawn art")
    a = ap.parse_args(argv)
    drawn_list = os.path.join(ROOT, "tools", "art", "drawn_art.json")
    drawn = set(json.load(open(drawn_list))["portraits"]) if os.path.exists(drawn_list) and not a.force else set()
    cfg = json.load(open(os.path.expanduser(a.config)))
    only = set(a.only.split(",")) if a.only else None
    os.makedirs(a.out, exist_ok=True)
    for pid, c in cfg.items():
        if pid.startswith("$") or (only and pid not in only):
            continue
        if pid in drawn:  # drawn art (tools/art/import_sheets.py) replaced this one
            print("kept drawn portrait", pid)
            continue
        src = Image.open(os.path.join(os.path.expanduser(a.photos), c["photo"]))
        src = ImageOps.exif_transpose(src).convert("RGB")  # new image: no metadata carried over
        crop = square_crop(src, c["box"])
        if c.get("rotate"):  # turn a tilted head upright (degrees, counter-clockwise)
            crop = crop.rotate(c["rotate"], resample=Image.BICUBIC, fillcolor=(255, 255, 255))
        cut = cut_out(crop, c.get("model", "bria-rmbg"))
        if c.get("squash"):  # e.g. trim a beard that photographs longer than it is now
            cut = squash(cut, *c["squash"])
        out = pixelize(cut, c.get("colors", a.colors), tuple(c.get("tint", (1.0, 1.0, 1.0))))
        if c.get("recolor"):
            out = recolor(out, c["recolor"])
        path = os.path.join(a.out, f"{pid}.png")
        out.save(path)  # PNG written from pixel data only, no EXIF
        print("wrote", os.path.relpath(path, ROOT))


if __name__ == "__main__":
    main()
