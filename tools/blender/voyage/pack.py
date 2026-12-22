"""Turns the renders of voyage.py into the game's WebP files, and says where each boat goes in its scene.

blender -b --factory-startup --python pack.py -- <render_dir> <apps/client/src/assets/voyage> [quality]
"""
import glob
import os
import sys

import bpy
import numpy as np

src, dst, *rest = sys.argv[sys.argv.index("--") + 1 :]
QUALITY = int(rest[0]) if rest else 74
MARGIN = 6


def load(path):
    im = bpy.data.images.load(path)
    w, h = im.size
    a = np.empty(w * h * 4, "f")
    im.pixels.foreach_get(a)
    return a.reshape(h, w, 4)[::-1]


def save(a, path, quality, alpha):
    h, w = a.shape[:2]
    im = bpy.data.images.new("out", w, h, alpha=alpha)
    im.pixels.foreach_set(a[::-1].astype("f").ravel())
    im.filepath_raw, im.file_format = path, "WEBP"
    im.save(quality=quality)
    print(f"== {os.path.basename(path)} {w}x{h} {os.path.getsize(path) // 1024} KB")


for shape in ("wide", "tall"):
    boats = {p: load(p) for p in sorted(glob.glob(f"{src}/*-{shape}-boat.png"))}
    if not boats:
        continue
    # One frame for every theme's boat, so the page needs one position per shape.
    seen = np.max([b[..., 3] for b in boats.values()], 0) > 0.02
    ys, xs = np.where(seen.any(1))[0], np.where(seen.any(0))[0]
    h, w = seen.shape
    y0, y1 = max(ys[0] - MARGIN, 0), min(ys[-1] + MARGIN, h)
    x0, x1 = max(xs[0] - MARGIN, 0), min(xs[-1] + MARGIN, w)
    print(f"== {shape}: left {x0 / w:.2%} top {y0 / h:.2%} width {(x1 - x0) / w:.2%}")
    for p, b in boats.items():
        theme = os.path.basename(p).split("-")[0]
        save(b[y0:y1, x0:x1], f"{dst}/{theme}-{shape}-boat.webp", QUALITY, True)
        save(load(f"{src}/{theme}-{shape}.png"), f"{dst}/{theme}-{shape}.webp", QUALITY, False)
