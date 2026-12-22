"""Turns finished landmark renders into the game's WebP files: the popup picture and a small one for the home cards.

blender -b --factory-startup --python pack.py -- <render_dir> <apps/client/src/assets/landmarks> [name ...]
"""
import glob
import os
import sys

import bpy

src, dst, *names = sys.argv[sys.argv.index("--") + 1 :]
SMALL = (480, 189)  # home cards are 224 px wide, twice that on sharp screens
LIMIT = 160 * 1024

os.makedirs(f"{dst}/small", exist_ok=True)
paths = [f"{src}/{n}.png" for n in names] or [p for p in sorted(glob.glob(f"{src}/*.png")) if not p.endswith("-draft.png")]
for p in paths:
    name = os.path.basename(p)[:-4]
    im = bpy.data.images.load(p)
    im.pixels[0]  # reads the file now; after the next line Blender would look for WebP data in it
    im.file_format = "WEBP"
    for size, folder, quality in ((None, dst, 88), (SMALL, f"{dst}/small", 80)):
        if size:
            im.scale(*size)
        out = f"{folder}/{name}.webp"
        im.filepath_raw = out
        im.save(quality=quality)
        bytes_ = os.path.getsize(out)
        print(f"== {out[len(dst) + 1:]} {im.size[0]}x{im.size[1]} {bytes_ // 1024} KB")
        if bytes_ > LIMIT:
            sys.exit(f"{out} is over {LIMIT // 1024} KB")
