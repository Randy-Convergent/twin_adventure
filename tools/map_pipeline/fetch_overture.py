"""Download map features for a small area from Overture Maps (OpenStreetMap-derived) on AWS S3.

Overture publishes OpenStreetMap roads, buildings, land use and water as GeoParquet in a public
S3 bucket. This script reads only the row groups whose bounding box overlaps the area, so a few
city blocks download in a minute or two without an API key.

Output goes to the PRIVATE folder (it contains real coordinates). Never commit it.

Usage:
    python fetch_overture.py --bbox MINLON,MINLAT,MAXLON,MAXLAT --out ~/TwinAdventurePrivate/osm
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor

import pyarrow.parquet as pq
import s3fs
from shapely import wkb
from shapely.geometry import box, mapping

BUCKET = "overturemaps-us-west-2"
DEFAULT_RELEASE = "2026-12-16.0"

# (output name, theme, type, extra columns to keep)
LAYERS = [
    ("roads", "transportation", "segment", ["subtype", "class"]),
    ("buildings", "buildings", "building", ["subtype", "class"]),
    ("land_use", "base", "land_use", ["subtype", "class"]),
    ("land_cover", "base", "land_cover", ["subtype"]),
    ("water", "base", "water", ["subtype", "class"]),
]


def overlaps(rg, names, bb):
    """True if a row group's bbox statistics overlap bb (minx, miny, maxx, maxy)."""
    stats = {}
    for i in range(rg.num_columns):
        col = rg.column(i)
        if col.path_in_schema in names and col.statistics is not None and col.statistics.has_min_max:
            stats[col.path_in_schema] = col.statistics
    try:
        xmin = stats["bbox.xmin"].min
        xmax = stats["bbox.xmax"].max
        ymin = stats["bbox.ymin"].min
        ymax = stats["bbox.ymax"].max
    except KeyError:
        return True  # no stats: read it to be safe
    return not (xmin > bb[2] or xmax < bb[0] or ymin > bb[3] or ymax < bb[1])


def read_file(fs, path, bb, extra):
    names = {"bbox.xmin", "bbox.xmax", "bbox.ymin", "bbox.ymax"}
    feats = []
    with fs.open(path, "rb", block_size=2**20) as fh:
        pf = pq.ParquetFile(fh)
        schema_names = set(pf.schema_arrow.names)
        cols = ["geometry", "bbox"] + [c for c in extra if c in schema_names]
        area = box(*bb)
        for i in range(pf.metadata.num_row_groups):
            if not overlaps(pf.metadata.row_group(i), names, bb):
                continue
            tbl = pf.read_row_group(i, columns=cols).to_pylist()
            for row in tbl:
                b = row["bbox"]
                if b["xmin"] > bb[2] or b["xmax"] < bb[0] or b["ymin"] > bb[3] or b["ymax"] < bb[1]:
                    continue
                geom = wkb.loads(row["geometry"])
                if not geom.intersects(area):
                    continue
                props = {c: row.get(c) for c in extra if c in row}
                feats.append({"type": "Feature", "geometry": mapping(geom), "properties": props})
    return feats


def fetch_layer(fs, release, theme, typ, bb, extra):
    prefix = f"{BUCKET}/release/{release}/theme={theme}/type={typ}/"
    files = [p for p in fs.ls(prefix) if p.endswith(".parquet") or "part-" in p]
    feats = []
    with ThreadPoolExecutor(max_workers=16) as pool:
        for part in pool.map(lambda p: read_file(fs, p, bb, extra), files):
            feats.extend(part)
    return feats


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--bbox", required=True, help="minlon,minlat,maxlon,maxlat")
    ap.add_argument("--out", required=True, help="private output folder")
    ap.add_argument("--release", default=DEFAULT_RELEASE)
    ap.add_argument("--layers", default=",".join(l[0] for l in LAYERS))
    args = ap.parse_args(argv)

    bb = tuple(float(v) for v in args.bbox.split(","))
    out = os.path.expanduser(args.out)
    os.makedirs(out, exist_ok=True)
    fs = s3fs.S3FileSystem(anon=True, client_kwargs={"region_name": "us-west-2"})
    wanted = set(args.layers.split(","))
    for name, theme, typ, extra in LAYERS:
        if name not in wanted:
            continue
        feats = fetch_layer(fs, args.release, theme, typ, bb, extra)
        path = os.path.join(out, f"{name}.geojson")
        with open(path, "w") as f:
            json.dump({"type": "FeatureCollection", "bbox": list(bb), "features": feats}, f)
        print(f"{name}: {len(feats)} features -> {path}", file=sys.stderr)


if __name__ == "__main__":
    main()
