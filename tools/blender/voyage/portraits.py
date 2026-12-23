"""Renders each character's portrait on a transparent ground, for the player cards, and packs it for the game.
With a pose after the name (corgi-win, corgi-lose) it renders the larger picture for the results screen, and with a
feeling (corgi-happy, corgi-angry ...) the small face for the player cards and emotes.

blender -b --factory-startup --python portraits.py -- <render_dir> <apps/client/src/assets/crew> [samples] [name[-pose] ...]
"""
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import crew  # noqa: E402
from scene import camera, obj, plane, render, reset, sky, sun  # noqa: E402

args = sys.argv[sys.argv.index("--") + 1 :]
OUT, DST = args[:2]
SAMPLES = int(args[2]) if len(args) > 2 else 120
SIZE = (440, 400)
BIG = (720, 720)
SMALL = (320, 320)
FEELINGS = ("calm", "happy", "laugh", "love", "shock", "sad", "angry")
QUALITY = 84

# Which way each one looks, and how far the camera steps back to fit ears, cap and paw.
POSE = dict(corgi=(-10, 1.0, -0.06), cat=(8, 1.0, 0.1), penguin=(12, 1.0, 0.0), turtle=(-8, 1.0, 0.0))

os.makedirs(DST, exist_ok=True)
for name in args[3:] or [n + p for p in ("", "-win", "-lose", *(f"-{f}" for f in FEELINGS)) for n in POSE]:
    who, _, pose = name.partition("-")
    turn, k, dx = POSE[who]
    feeling = pose if pose in FEELINGS else None
    crew.FACE = None if feeling == "calm" else feeling
    if feeling:
        pose = ""
    reset()
    crew.BITS.clear()
    sky(42, -140, 0.16, 0)
    sun(38, -148, 3.6, (1, 0.92, 0.8), 4)
    sun(28, 42, 2.6, (0.72, 0.88, 1), 6)  # cool light from behind draws the outline of the fur
    # Unseen itself, a pale floor lights them from below and keeps a hard horizon out of their eyes.
    floor = obj(plane(-40, -40, 40, 40, -0.1), crew.plain("floor", "#cfe6ee", 0.9))
    floor.visible_camera = False
    o = getattr(crew, who)(pose or "hello")
    o.rotation_euler = (0, 0, math.radians(turn if pose != "lose" else turn * 0.5))
    if feeling:
        camera((0, -6.6, 1.1), (0, 0, 0.99), 196)
    elif pose:
        camera((0, -6.6, 1.1), (0, 0, 0.79), 150)
    else:
        camera((dx, -6.6 * k, 1.06), (dx, 0, 0.945), 164)
    bpy.context.scene.render.film_transparent = True
    path = f"{OUT}/{name}.png"
    render(path, *(SMALL if feeling else BIG if pose else SIZE), SAMPLES, 0.35)
    im = bpy.data.images.load(path)
    im.pixels[0]  # reads the PNG before the format changes
    im.file_format, im.filepath_raw = "WEBP", f"{DST}/{name}.webp"
    im.save(quality=QUALITY)
    print(f"== {name} {os.path.getsize(f'{DST}/{name}.webp') // 1024} KB")
