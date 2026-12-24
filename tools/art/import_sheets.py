"""Import drawn character art (sprite sheets and portraits made with an image model) into the game.

The drawings live outside the repo, in the parent's private folder. Each character has
`<name>-sheet.png` and usually `<name>-portrait.png` (see the prompts in the private
sprite-prompts.md). This script slices and shrinks them to the game's frame sizes:

- people: 3 x 4 grid of 256 x 384 cells -> 64 x 96 frames (rows: down, left, right, up)
- Lilly: 3 x 5 grid of 256 x 256 cells -> 64 x 64 frames (rows: left, right, down, up, sit)
- cats: 3 x 3 grid of 256 x 256 cells -> 64 x 64 frames (rows: sit, left, right)
- portraits: 768 x 768 -> 192 x 192

Each person's first frame (standing, facing you) is also saved larger in sprites/standing/, from
96 x 144 to 256 x 384 (all the detail the drawings have). The title screen and the endings draw
people large and pick the one that fits the screen; a 64 x 96 frame has only a pixel or two for each eye.

Every frame is trimmed to the drawing, scaled by one factor per kind (so the grown-ups stay taller
than the twins), centred and stood on a common baseline. Saving through a fresh image drops any
metadata the drawings carried. The keys written are listed in drawn_art.json, which tells
make_placeholder_art.py and make_portraits.py not to overwrite them.

    python import_sheets.py --src /path/to/private/character-art
"""
from __future__ import annotations

import argparse
import json
import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "public", "assets")
MANIFEST = os.path.join(HERE, "drawn_art.json")


class Kind:
    def __init__(self, cell: tuple[int, int], grid: tuple[int, int], frame: tuple[int, int], scale: float, baseline: int):
        self.cell, self.grid, self.frame, self.scale, self.baseline = cell, grid, frame, scale, baseline


# scale: one factor for every character of a kind, so heights stay true to each other.
# baseline: the row of pixels the feet stand on, counted from the top of the frame.
PERSON = Kind((256, 384), (3, 4), (64, 96), 0.26, 94)
DOG = Kind((256, 256), (3, 5), (64, 64), 0.25, 58)
CAT = Kind((256, 256), (3, 3), (64, 64), 0.21, 58)

# drawn file name -> (game sprite key, kind)
SHEETS: dict[str, tuple[str, Kind]] = {
    "amelia": ("twin1", PERSON),
    "madison": ("twin2", PERSON),
    "dad": ("parent", PERSON),
    "mom": ("parent2", PERSON),
    "marge": ("friend1", PERSON),
    "olivia": ("friend2", PERSON),
    "ellie": ("friend3", PERSON),
    "lilly": ("lilly", DOG),
    "stormy": ("stormy", CAT),
    "cubby": ("cubby", CAT),
}
# Sheets drawn at a different scale from the rest: a factor on top of the kind's scale so every
# character keeps their true height (the newer, more detailed sheets fill their cells more than the first ones).
EXTRA_SCALE = {"marge": 0.88, "ellie": 0.88, "madison": 0.91, "dad": 0.97}
# Lilly's sheet has two sitting frames; the game wags between frames 13 and 14, so frame 14
# repeats frame 12 (sitting, mouth closed) to give the wag two different pictures.
COPY_FRAMES = {"lilly": {14: 12}}
PORTRAIT = 192
STANDING = (1.5, 2, 3, 4)  # how many times larger than a frame the pictures in sprites/standing/ are
ALPHA_FLOOR = 24  # fainter edge pixels than this become fully clear (no halo on the grass)


def shrink(img: Image.Image, scale: float) -> Image.Image:
    """Scale down with premultiplied alpha so edges don't pick up dark fringes."""
    w, h = max(1, round(img.width * scale)), max(1, round(img.height * scale))
    return img.convert("RGBa").resize((w, h), Image.LANCZOS).convert("RGBA")


def clean_alpha(img: Image.Image) -> Image.Image:
    a = img.getchannel("A").point(lambda v: 0 if v < ALPHA_FLOOR else (255 if v > 235 else v))
    img.putalpha(a)
    return img


def frame_from_cell(cell: Image.Image, kind: Kind, extra: float = 1.0) -> Image.Image:
    fw, fh = kind.frame
    scale = kind.scale * extra
    out = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    box = cell.getchannel("A").point(lambda v: 255 if v > ALPHA_FLOOR else 0).getbbox()
    if box is None:
        return out
    small = clean_alpha(shrink(cell.crop(box), scale))
    if small.width > fw or small.height > kind.baseline:
        raise ValueError(f"drawing {small.size} does not fit a {fw}x{fh} frame; lower the scale")
    # centre on the cell's own middle (not the drawing's), so walking poses don't jitter sideways
    mid = (cell.width / 2 - box[0]) * scale
    x = max(0, min(fw - small.width, round(fw / 2 - mid)))
    out.alpha_composite(small, (x, kind.baseline - small.height))
    return out


def _runs(flags: list[bool], min_gap: int) -> list[tuple[int, int]]:
    """Start and end of each run of True, merging runs split by gaps shorter than min_gap."""
    runs: list[tuple[int, int]] = []
    start = None
    for i, on in enumerate(flags + [False]):
        if on and start is None:
            start = i
        elif not on and start is not None:
            if runs and start - runs[-1][1] < min_gap:
                runs[-1] = (runs[-1][0], i)
            else:
                runs.append((start, i))
            start = None
    return runs


def find_cells(sheet: Image.Image, kind: Kind) -> list[Image.Image] | None:
    """Find each drawing by the empty space around it, for sheets whose rows don't sit exactly on
    the grid (an image model doesn't always space them evenly). Each drawing is put back into a
    cell of the usual size, in its column's slot and standing on the cell's bottom edge.
    Returns None when the drawings don't fall into the expected rows and columns."""
    cw, ch = kind.cell
    cols, rows = kind.grid
    a = sheet.getchannel("A").point(lambda v: 255 if v > ALPHA_FLOOR else 0)
    W, H = a.size
    bands = _runs([a.crop((0, y, W, y + 1)).getbbox() is not None for y in range(H)], 8)
    if len(bands) != rows:
        return None
    cells = []
    for y0, y1 in bands:
        figs = _runs([a.crop((x, y0, x + 1, y1)).getbbox() is not None for x in range(W)], 8)
        if len(figs) != cols:
            return None
        for c, (x0, x1) in enumerate(figs):
            box = a.crop((x0, y0, x1, y1)).getbbox()
            fig = sheet.crop((x0 + box[0], y0 + box[1], x0 + box[2], y0 + box[3]))
            if fig.width > cw or fig.height > ch:
                return None
            cell = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
            x = min(max(0, x0 + box[0] - c * cw), cw - fig.width)
            cell.alpha_composite(fig, (x, ch - fig.height))
            cells.append(cell)
    return cells


def slice_sheet(sheet: Image.Image, kind: Kind, copies: dict[int, int] | None = None, extra: float = 1.0) -> Image.Image:
    cw, ch = kind.cell
    cols, rows = kind.grid
    want = (cw * cols, ch * rows)
    sheet = sheet.convert("RGBA")
    if sheet.size != want:
        # a sheet drawn at another resolution is fine if the grid's shape matches: resize it first
        if abs(sheet.width / sheet.height - want[0] / want[1]) > 0.01:
            raise ValueError(f"sheet is {sheet.size}, expected the shape of {want}")
        sheet = sheet.convert("RGBa").resize(want, Image.LANCZOS).convert("RGBA")
    fw, fh = kind.frame
    out = Image.new("RGBA", (fw * cols, fh * rows), (0, 0, 0, 0))
    cells = find_cells(sheet, kind) or [
        sheet.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch)) for r in range(rows) for c in range(cols)
    ]
    frames = [frame_from_cell(cell, kind, extra) for cell in cells]
    for dst, src in (copies or {}).items():
        if frames[dst].getbbox() is None:
            frames[dst] = frames[src].copy()
    for i, f in enumerate(frames):
        out.alpha_composite(f, ((i % cols) * fw, (i // cols) * fh))
    return out


def standing(sheet: Image.Image, kind: Kind, times: float, extra: float = 1.0) -> Image.Image:
    """The first frame (standing, facing you) at `times` the size, in the same place in its frame."""
    fw, fh = round(kind.frame[0] * times), round(kind.frame[1] * times)
    big = Kind(kind.cell, kind.grid, (fw, fh), kind.scale * times, round(kind.baseline * times))
    return slice_sheet(sheet, big, extra=extra).crop((0, 0, fw, fh))


def portrait(img: Image.Image) -> Image.Image:
    img = img.convert("RGBA")
    side = min(img.size)
    img = img.crop(((img.width - side) // 2, (img.height - side) // 2, (img.width + side) // 2, (img.height + side) // 2))
    return clean_alpha(shrink(img, PORTRAIT / side))


def save(img: Image.Image, *parts: str) -> None:
    path = os.path.join(OUT, *parts)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    clean = Image.new("RGBA", img.size)
    clean.paste(img)
    clean.save(path)  # a fresh image carries no text chunks or EXIF
    print("wrote", os.path.relpath(path, os.path.join(HERE, "..", "..")))


def write_manifest(sprites: list[str], portraits: list[str], path: str = MANIFEST) -> dict[str, list[str]]:
    """Add the keys just imported to the manifest. Keys already listed stay listed, so importing
    one character (or pointing at the wrong folder) never unprotects the others."""
    old: dict[str, list[str]] = {"sprites": [], "portraits": []}
    if os.path.exists(path):
        with open(path) as f:
            old.update(json.load(f))
    merged = {"sprites": sorted(set(old["sprites"]) | set(sprites)), "portraits": sorted(set(old["portraits"]) | set(portraits))}
    with open(path, "w") as f:
        json.dump(merged, f, indent=2)
        f.write("\n")
    return merged


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--src", required=True, help="folder with <name>-sheet.png and <name>-portrait.png")
    args = ap.parse_args()
    sprites, portraits, missing = [], [], []
    for name, (key, kind) in SHEETS.items():
        path = os.path.join(args.src, f"{name}-sheet.png")
        if os.path.exists(path):
            extra = EXTRA_SCALE.get(name, 1.0)
            save(slice_sheet(Image.open(path), kind, COPY_FRAMES.get(key), extra), "sprites", f"{key}.png")
            if kind is PERSON:
                for times in STANDING:
                    big = standing(Image.open(path), kind, times, extra)
                    save(big, "sprites", "standing", f"{key}-{big.width}.png")
            sprites.append(key)
        else:
            missing.append(f"{name}-sheet.png")
        path = os.path.join(args.src, f"{name}-portrait.png")
        if os.path.exists(path):
            save(portrait(Image.open(path)), "portraits", f"{name}.png")
            portraits.append(name)
        else:
            missing.append(f"{name}-portrait.png")
    write_manifest(sprites, portraits)
    if missing:
        print("not found (kept the old art):", ", ".join(missing))


if __name__ == "__main__":
    main()
