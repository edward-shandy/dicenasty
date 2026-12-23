"""Pictures for the popups of the four corner tiles: the corner models from the board, set in a real scene with the crew.

blender -b --factory-startup --python corners.py -- <raw_glb_dir> <out_dir> <draft|final> [start island festival jet]
"""
import math
import os
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "..", "voyage"))
import crew  # noqa: E402
from glb import load  # noqa: E402
from scene import N, R, camera, finish, lathe, lin, link, nodes, obj, plane, render, reset, sky, sun, surface, tube  # noqa: E402

RAW, OUT, MODE, *ONLY = sys.argv[sys.argv.index("--") + 1 :]


def model(name, k, at=(0, 0, 0), rot=0.0, grain=1.0, shine=2.2):
    o = load(f"{RAW}/{name}.glb", grain, shine)
    o.scale, o.location, o.rotation_euler = (k,) * 3, at, (0, 0, rot)
    return o


def friend(who, pose, at, turn, k):
    crew.BITS.clear()
    o = getattr(crew, who)(pose)
    o.location, o.rotation_euler, o.scale = at, (0, 0, math.radians(turn)), (k,) * 3
    return o


def lamp(at, power, color, size=0.4):
    l = bpy.data.lights.new("lamp", "POINT")
    l.energy, l.color, l.shadow_soft_size = power, color, size
    o = bpy.data.objects.new("lamp", l)
    o.location = at
    bpy.context.collection.objects.link(o)


def gold():
    m, t = nodes("coin gold")
    p = N(t, "BsdfPrincipled", inp={"Base Color": lin("#ffbe2e"), "Metallic": 0.95, "Roughness": 0.2})
    finish(t, p.outputs[0])
    return m


COIN = lathe([(0.001, -0.022), (0.17, -0.022), (0.19, -0.014), (0.19, 0.014), (0.17, 0.022), (0.15, 0.022), (0.145, 0.012), (0.001, 0.012)], 40)


def coin(mat, at, tilt=(0, 0, 0), k=1.0):
    o = obj(COIN, mat, smooth_=False)
    o.data.shade_smooth()
    o.location, o.rotation_euler, o.scale = at, tilt, (k,) * 3


def sea(shallow, deep, centre=(0, 0), radius=(6, 4), foam=True, bump=0.16, scale=0.9, reach=2.6):
    """Water that turns clear over the shallows around an island, with broken foam where it meets the sand."""
    m, t = nodes("sea")
    geo = N(t, "NewGeometry")
    sep = N(t, "SeparateXYZ")
    link(t, geo.outputs["Position"], sep.inputs[0])

    def m_(op, a, b=None):
        n = N(t, "Math", operation=op)
        for i, x in enumerate((a, b)):
            if isinstance(x, (int, float)):
                n.inputs[i].default_value = x
            elif x is not None:
                link(t, x, n.inputs[i])
        return n.outputs[0]

    def ramp(x, a, b, lo=0.0, hi=1.0):
        n = N(t, "MapRange", inp={1: a, 2: b, 3: lo, 4: hi})
        n.interpolation_type = "SMOOTHSTEP"
        link(t, x, n.inputs[0])
        return n.outputs[0]

    wob = N(t, "TexNoise", inp={"Scale": 0.55, "Detail": 5.0})
    link(t, geo.outputs["Position"], wob.inputs["Vector"])
    ex = m_("DIVIDE", m_("SUBTRACT", sep.outputs[0], centre[0]), radius[0])
    ey = m_("DIVIDE", m_("SUBTRACT", sep.outputs[1], centre[1]), radius[1])
    d = m_("SQRT", m_("ADD", m_("MULTIPLY", ex, ex), m_("MULTIPLY", ey, ey)))
    d = m_("ADD", d, m_("MULTIPLY", m_("SUBTRACT", wob.outputs["Fac"], 0.5), 0.34))
    tone = N(t, "Mix", data_type="RGBA")
    tone.inputs[6].default_value, tone.inputs[7].default_value = lin(shallow), lin(deep)
    link(t, ramp(d, 1.0, reach), tone.inputs[0])
    col = tone.outputs[2]
    rough = 0.05
    if foam:
        lace = N(t, "TexVoronoi", feature="DISTANCE_TO_EDGE", inp={"Scale": 1.7, "Randomness": 1.0})
        warp = N(t, "TexNoise", inp={"Scale": 1.6, "Detail": 6.0})
        link(t, geo.outputs["Position"], warp.inputs["Vector"])
        push = N(t, "VectorMath", operation="ADD")
        link(t, geo.outputs["Position"], push.inputs[0])
        link(t, warp.outputs["Color"], push.inputs[1])
        link(t, push.outputs[0], lace.inputs["Vector"])
        band = m_("MULTIPLY", ramp(d, 0.98, 1.04), ramp(d, 1.1, 1.5, 1.0, 0.0))
        net = m_("MULTIPLY", band, ramp(lace.outputs[0], 0.02, 0.12, 1.0, 0.0))
        edge = m_("MULTIPLY", ramp(d, 0.93, 0.99), ramp(d, 1.02, 1.07, 1.0, 0.0))
        white = m_("MINIMUM", m_("ADD", net, edge), 1.0)
        mix = N(t, "Mix", data_type="RGBA")
        mix.inputs[7].default_value = (0.95, 0.98, 1, 1)
        link(t, white, mix.inputs[0])
        link(t, col, mix.inputs[6])
        col = mix.outputs[2]
    n = N(t, "TexNoise", inp={"Scale": scale, "Detail": 8.0, "Roughness": 0.55})
    link(t, geo.outputs["Position"], n.inputs["Vector"])
    bp = N(t, "Bump", inp={"Strength": 0.7, "Distance": bump})
    link(t, n.outputs["Fac"], bp.inputs["Height"])
    p = N(t, "BsdfPrincipled", inp={"Roughness": rough, "Specular IOR Level": 0.5, "IOR": 1.33})
    link(t, col, p.inputs["Base Color"])
    link(t, bp.outputs[0], p.inputs["Normal"])
    finish(t, p.outputs[0])
    return m


# ------------------------------------------------------------------ payday at the gate
def start():
    reset()
    sky(44, -122, 0.12, 0.72, seed=3.4)
    sun(40, -150, 5.4, (1, 0.9, 0.74), 1.2)
    obj(plane(-900, 5, 900, 2500, -0.5), sea("#2fdccf", "#0a84b4", (0, 20), (60, 26), False, 0.12, 0.6, 3.0))
    # The plaza is a warm sun: rays of two sandstones around the gate, and a parapet by the sea.
    warm, pale = surface("ray", "#f0a94a", "#f7bd62", 0.8, 0.5, 0.2, 5.0), surface("pale", "#ffe3a8", "#fff0cc", 0.8, 0.5, 0.2, 5.0)
    for i in range(36):
        a, b = i / 36 * math.tau, (i + 1) / 36 * math.tau
        obj((np.array([(0, 0.6, 0), (math.cos(a) * 60, min(5.0, 0.6 + math.sin(a) * 60), 0), (math.cos(b) * 60, min(5.0, 0.6 + math.sin(b) * 60), 0)]), [(0, 1, 2)]), warm if i % 2 else pale)
    rail = surface("rail", "#fff4dc", "#ffffff", 1.0, 0.45)
    post = lathe([(0.1, 0), (0.1, 0.05), (0.05, 0.1), (0.085, 0.24), (0.045, 0.42), (0.09, 0.48), (0.09, 0.52)], 14)
    for i in range(80):
        obj(post, rail, at=(-14 + i * 0.36, 4.7, 0), smooth_=True)
    obj((np.array([(x, y, z) for z in (0.52, 0.64) for x, y in ((-40, 4.56), (40, 4.56), (40, 4.84), (-40, 4.84))], float), [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)]), rail)
    model("nusantara", 9.0, (-20, 62, -0.5), 0.3)
    model("sakura", 9.0, (24, 70, -0.5), 0)
    # The steps of the gate sit on the plaza, and its carpet runs on toward the player.
    k = 4.2
    model("corner-start", k, (0, 0, 0), 0, 0.5)
    red = surface("carpet", "#b5142a", "#e02a40", 6.0, 0.9, 0.4, 60.0)
    g = gold()
    obj(plane(-0.567, -20, 0.567, -0.8, 0.034), red)
    for s in (-1, 1):
        obj(plane(-0.03, -20, 0.03, -0.8, 0.04), g, at=(s * 0.51, 0, 0))
    friend("corgi", "win", (-2.75, -1.5, 0), 14, 1.28)
    # A payday: stacks, a spill, and coins still in the air.
    for x, y, n in ((2.2, -1.5, 9), (2.62, -1.25, 13), (3.05, -1.55, 6), (2.5, -1.95, 4), (3.4, -1.1, 10), (-4.05, -1.0, 7), (-4.45, -1.3, 4)):
        for i in range(n):
            coin(g, (x + R.uniform(-0.02, 0.02), y + R.uniform(-0.02, 0.02), 0.025 + i * 0.047))
    for i in range(26):
        a, q = R.uniform(0, 6.28), math.sqrt(R.random())
        coin(g, (2.6 + math.cos(a) * q * 1.6, -2.0 + math.sin(a) * q * 0.7, 0.03), (R.uniform(-0.12, 0.12), R.uniform(-0.12, 0.12), 0))
    for x, z, y in ((1.5, 1.7, -1.6), (2.15, 2.5, -1.2), (2.9, 1.9, -1.7), (3.5, 2.8, -0.9), (1.75, 3.15, -0.8), (2.6, 3.35, -0.6), (3.9, 1.7, -1.3), (-1.6, 3.2, -0.6), (-4.0, 2.6, -0.8), (-3.6, 3.3, -0.3)):
        coin(g, (x, y, z), (R.uniform(0.7, 2.2), R.uniform(-0.9, 0.9), R.uniform(0, 3)), 1.15)
    camera((0.0, -15.5, 2.0), (0.0, 1.0, 2.38), 44, dof=(15.5, 0.32))
    return dict(exposure=0.3)


# ------------------------------------------------------------------ castaway
def island():
    reset()
    sky(13, 62, 0.12, 0.6, cloud_scale=0.8, dust=1.6, seed=6.0, tint=(1.0, 0.86, 0.72))
    sun(15, 58, 3.6, (1, 0.72, 0.44), 1.4)
    sun(35, -150, 1.4, (0.75, 0.88, 1), 9)
    k = 5.2
    obj(plane(-500, -40, 500, 1500, 0.0), sea("#3ed3c6", "#0a5c80", (0, 0.3 * k), (0.72 * k, 0.43 * k), True, 0.1, 1.3))
    model("corner-island", k, (0, 0, 0.0), 0, 0.5, 2.6)
    lamp((-0.09 * k, 0.1 * k, 0.75), 60, (1, 0.5, 0.18), 0.12)
    friend("penguin", "lose", (0.9, -0.1, 0.12), -14, 1.12)
    lamp((2.6, -7.5, 3.0), 230, (1, 0.86, 0.7), 1.6)
    camera((0.1, -11.6, 2.0), (0.1, 1.2, 1.5), 42)
    return dict(exposure=0.6)


# ------------------------------------------------------------------ fair night
def spark(color, power):
    m, t = nodes("spark")
    link(t, N(t, "Emission", inp={0: lin(color), 1: power}).outputs[0], N(t, "OutputMaterial").inputs[0])
    return m


def firework(at, r, colors, n=70):
    mats = [spark(c, 3.6) for c in colors]
    for i in range(n):
        z = 1 - 2 * (i + 0.5) / n
        a = i * 2.39996
        d = np.array([math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z])
        k = r * R.uniform(0.86, 1.06)
        # Each trail thins toward the burst and sags as it burns out.
        pts = [np.array(at) + d * k * s - np.array([0, 0, 0.13 * r * s * s]) for s in (0.35, 0.55, 0.75, 0.92, 1.0)]
        w = 0.016 * r / 2
        obj(tube(pts, [w * 0.15, w * 0.45, w * 0.8, w * 1.3, w * 0.5], 5), mats[i % len(mats)])


def festival():
    reset()
    sky(1.5, 12, 0.1, 0.5, cloud_scale=0.7, dust=1.2, seed=8.0, cloud_power=0.16, tint=(1.0, 0.6, 0.72))
    sun(16, -150, 0.9, (0.62, 0.66, 1), 8)
    obj(plane(-80, -30, 80, 10, 0.0), surface("fair ground", "#8d6a58", "#c49a78", 0.5, 0.6, 0.3, 4.0, blocks=(1.0, 0.5, 0.02, 0.5)))
    obj(plane(-500, 10, 500, 1500, -0.3), sea("#3a3f86", "#1a1d52", (0, 14), (30, 8), False))
    k = 5.4
    model("corner-festival", k, (0.35, 0.4, 0), 0, 0.5, 7.0)
    lamp((-1.6, -0.9, 1.9), 95, (1, 0.72, 0.42), 0.5)
    lamp((1.6, 0.4, 1.5), 130, (1, 0.62, 0.5), 0.5)
    lamp((3.6, -0.5, 1.6), 80, (1, 0.75, 0.5), 0.4)
    lamp((-3.5, -4.5, 3.2), 170, (1, 0.8, 0.62), 1.0)
    friend("cat", "win", (-3.95, -1.0, 0), 22, 1.12)
    friend("turtle", "win", (4.35, -1.2, 0), -20, 1.02)
    firework((-1.55, 8, 4.95), 1.8, ["#ffd34d", "#ff8a3d"])
    firework((4.6, 9, 5.0), 1.7, ["#7be0ff", "#ffffff"])
    firework((-5.6, 9, 4.7), 1.5, ["#ff6fae", "#ffd1ec"])
    camera((0.0, -14.5, 2.0), (0.0, 1.0, 2.35), 42)
    return dict(exposure=0.7)


# ------------------------------------------------------------------ above the clouds
def jet():
    reset(dict(color=(0.42, 0.7, 1.0), power=0.9, start=300.0, density=0.0009))
    sky(40, -130, 0.12, 0.4, seed=1.0)
    sun(44, -146, 5.0, (1, 0.93, 0.8), 1.0)
    sun(-30, -170, 0.9, (0.72, 0.9, 1), 20)  # the sea throws light back at the belly
    obj(plane(-9000, -300, 9000, 14000, -46), sea("#38e0d0", "#0d86b8", (-6, 330), (230, 130), False, 0.9, 0.05, 2.4))
    for name, x, y, k, a in (("sakura", -66, 330, 19, 0.2), ("nusantara", 88, 400, 22, 0.0), ("sakura_a", 14, 300, 18, 0.0), ("nusantara_b", 40, 560, 22, 1.0)):
        model(name, k, (x, y, -46), a)
    p = model("plane", 8.2, (0.9, 0, 0.55), 0, 0.4)
    p.rotation_mode = "ZYX"
    p.rotation_euler = (math.radians(-16), math.radians(-7), math.radians(-160))
    for x, y, z, k, a in ((-9.6, 6, -4.0, 2.7, 0.3), (9.4, 9, -4.2, 3.4, 2.0), (1.6, 14, -6.0, 3.0, 1.1), (-19, 30, -3.6, 4.4, 2.7), (25, 40, -3.4, 5.4, 0.9), (-3.4, -6.5, -2.55, 0.95, 1.6), (5.4, -7.5, -2.5, 0.8, 0.4), (-34, 90, 5.6, 7, 0.1), (36, 110, 9.4, 8, 1.9)):
        model("cloud", k, (x, y, z), a, 0.2)
    camera((0.0, -21, 2.9), (0.0, 0, 0.85), 50)
    return dict(exposure=0.12)


SCENES = dict(start=start, island=island, festival=festival, jet=jet)
os.makedirs(OUT, exist_ok=True)
for name in ONLY or SCENES:
    look = SCENES[name]()
    if MODE == "draft":
        render(f"{OUT}/{name}-draft.png", 672, 264, 24, **look)
    else:
        render(f"{OUT}/{name}.png", 1120, 440, 200, **look)
