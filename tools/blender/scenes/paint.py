"""blender -b -P paint.py -- <scene> <out.webp> [scale] [samples]; samples 0 only finishes the last render again.

The pictures in assets/scenes were made at scale 1.2 with 128 samples.
"""

import importlib
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib

name, out, *rest = sys.argv[sys.argv.index('--') + 1 :]
scale, samples = float(rest[0]) if rest else 1.0, int(rest[1]) if len(rest) > 1 else 160
scene = importlib.import_module(name)
picture = lib.render(scene.build(), os.path.abspath(out), scale, samples)
scene.finish(picture)
picture.save(os.path.abspath(out))
if not name.startswith('lobby'):  # only the dice have a list
    picture.tile('-tile'.join(os.path.splitext(os.path.abspath(out))))
