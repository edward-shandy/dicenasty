"""Pictures of the dice for the shop (apps/client/src/assets/dice). In a match three/dice.ts draws them.

    blender -b --factory-startup --python tools/blender/voyage/dice.py -- OUT_DIR WIDTH HEIGHT SAMPLES hero gm ivory jade ice lava
"""
import math, os, sys
import bpy
import numpy as np
from mathutils import Matrix, Euler
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import crew
from crew import N, add, ball, bit, lathe, lin, link, nodes, obj, plain, tube
from scene import box, camera, plane, render, reset, sky, sun, smooth

args = sys.argv[sys.argv.index("--") + 1:]
OUT, W, H, SAMPLES = args[0], int(args[1]), int(args[2]), int(args[3])
SPOTS = {1: [], 2: [(-1, 1), (1, -1)], 3: [(-1, 1), (0, 0), (1, -1)], 4: [(-1, -1), (1, 1), (-1, 1), (1, -1)], 5: [(-1, -1), (1, 1), (-1, 1), (1, -1), (0, 0)], 6: [(-1, -1), (-1, 0), (-1, 1), (1, -1), (1, 0), (1, 1)]}


def nebula(seed):
    m, t = nodes("nebula")
    tc = N(t, "TexCoord")
    mp = N(t, "Mapping")
    mp.inputs["Location"].default_value = (seed * 3.1, seed * 1.7, seed)
    link(t, tc.outputs["Object"], mp.inputs[0])
    n = N(t, "TexNoise", inp={"Scale": 2.3, "Detail": 8.0, "Roughness": 0.58, "Distortion": 1.6})
    link(t, mp.outputs[0], n.inputs["Vector"])
    ramp = N(t, "ValToRGB")
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0.36, lin("#0a0730")
    e[1].position, e[1].color = 0.74, lin("#d9fbff")
    for at, c in ((0.46, "#2b1290"), (0.54, "#8a1fd0"), (0.60, "#ff3fa4"), (0.66, "#38b6ff")):
        e.new(at).color = lin(c)
    link(t, n.outputs["Fac"], ramp.inputs[0])
    vo = N(t, "TexVoronoi", inp={"Scale": 17.0})
    link(t, mp.outputs[0], vo.inputs["Vector"])
    st = N(t, "MapRange", inp={1: 0.05, 2: 0.13, 3: 9.0, 4: 0.0})
    link(t, vo.outputs["Distance"], st.inputs[0])
    p = N(t, "BsdfPrincipled", inp={"Base Color": lin("#070418"), "Roughness": 0.08, "Coat Weight": 1.0, "Coat Roughness": 0.03, "Emission Strength": 1.15})
    link(t, ramp.outputs[0], p.inputs["Emission Color"])
    star = N(t, "Emission", inp={0: (1, 0.96, 0.85, 1)})
    link(t, st.outputs[0], star.inputs[1])
    mix = N(t, "AddShader")
    link(t, p.outputs[0], mix.inputs[0])
    link(t, star.outputs[0], mix.inputs[1])
    link(t, mix.outputs[0], N(t, "OutputMaterial").inputs[0])
    return m


def diamond(seed):
    """Black diamond with every colour of fire in it: the game master's die."""
    m, t = nodes("diamond")
    tc = N(t, "TexCoord")
    mp = N(t, "Mapping")
    mp.inputs["Location"].default_value = (seed * 2.3, seed * 1.1, seed * 0.7)
    link(t, tc.outputs["Object"], mp.inputs[0])
    n = N(t, "TexNoise", inp={"Scale": 1.3, "Detail": 2.0, "Roughness": 0.45, "Distortion": 1.4})
    link(t, mp.outputs[0], n.inputs["Vector"])
    ramp = N(t, "ValToRGB")
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0.30, lin("#06040f")
    e[1].position, e[1].color = 0.72, lin("#06040f")
    for at, c in ((0.405, "#080512"), (0.425, "#ff2f62"), (0.445, "#080512"), (0.475, "#0a0614"), (0.495, "#ffb02e"), (0.515, "#0a0614"), (0.545, "#0a0614"), (0.565, "#1f9dff"), (0.585, "#0a0614"), (0.62, "#a03bff"), (0.65, "#080512")):
        e.new(at).color = lin(c)
    link(t, n.outputs["Fac"], ramp.inputs[0])
    p = N(t, "BsdfPrincipled", inp={"Base Color": lin("#05030c"), "Roughness": 0.05, "Coat Weight": 1.0, "Coat Roughness": 0.02, "Emission Strength": 1.8})
    link(t, ramp.outputs[0], p.inputs["Emission Color"])
    link(t, p.outputs[0], N(t, "OutputMaterial").inputs[0])
    return m


def die(at, rot, seed=0, size=1.0, gm=False):
    root = bpy.data.objects.new("die", None)
    bpy.context.collection.objects.link(root)
    gold = bit("rich gold", "#ffae22", 0.17, metal=1.0)
    b = add(root, box(1, 1, 1, 0.002), diamond(seed) if gm else nebula(seed), False)
    b.location = (0, 0, -0.5)
    bv = b.modifiers.new("b", "BEVEL")
    bv.width, bv.segments = 0.09, 6
    b.data.shade_smooth()
    # A slim golden frame along the edges, with caps on the corners.
    q, w = 0.455, 0.052
    for a in (-1, 1):
        for c in (-1, 1):
            for p1, p2 in ((((-q, a * q, c * q), (q, a * q, c * q))), ((a * q, -q, c * q), (a * q, q, c * q)), ((a * q, c * q, -q), (a * q + 1e-4, c * q, q))):
                add(root, tube([p1, tuple((np.array(p1) + np.array(p2)) / 2), p2], [w] * 3, 14), gold)
            for d in (-1, 1):
                add(root, ball((a * q, c * q, d * q), 0.12, n=4) if gm else ball((a * q, c * q, d * q), 0.088), gold)
    # Pips sit in golden cups and glow; the 1 is the crown of the game.
    lit = bit("pip light", "#ffd98a", 0.2, glow=1.9)
    faces = {1: ((1, 0, 0), (0, 0, 1), (0, -1, 0)), 2: ((0, 1, 0), (0, 0, 1), (1, 0, 0)), 3: ((1, 0, 0), (0, 1, 0), (0, 0, 1)), 4: ((1, 0, 0), (0, -1, 0), (0, 0, -1)), 5: ((0, -1, 0), (0, 0, 1), (-1, 0, 0)), 6: ((-1, 0, 0), (0, 0, 1), (0, 1, 0))}
    for v, (ux, uy, n) in faces.items():
        ux, uy, n = (np.array(k, float) for k in (ux, uy, n))
        m = np.stack([ux, uy, n], 1)
        put = lambda mesh: (np.array(mesh[0]) @ m.T + n * 0.5, mesh[1])
        for sx, sy in SPOTS[v]:
            c = np.array([sx * 0.235, sy * 0.235, 0])
            ring, f = tube([(math.cos(a) * 0.078, math.sin(a) * 0.078, 0) for a in np.linspace(0, math.tau, 33)], [0.019] * 33, 8)
            add(root, put((ring + c, f)), gold)
            add(root, put(ball(c, (0.07, 0.07, 0.022))), lit)
        if v == 1:
            line = [(-0.2, -0.16), (-0.25, 0.13), (-0.105, 0.0), (0, 0.2), (0.105, 0.0), (0.25, 0.13), (0.2, -0.16), (-0.2, -0.16)]
            pts = [(x, y, 0.0) for x, y in line]
            for a, b2 in zip(pts, pts[1:]):
                add(root, put(tube([a, tuple((np.array(a) + np.array(b2)) / 2), b2], [0.026] * 3, 10)), gold)
            for x, y in line[1:6:2] + [line[3]]:
                add(root, put(ball((x, y + 0.02, 0.0), 0.038)), lit)
            add(root, put(tube([(-0.19, -0.095, 0), (0, -0.095, 0), (0.19, -0.095, 0)], [0.015] * 3, 8)), lit)
    root.location, root.rotation_euler, root.scale = at, Euler([math.radians(k) for k in rot]), (size,) * 3
    return root


def glow(name, colour, power):
    m, t = nodes(name)
    link(t, N(t, "Emission", inp={0: lin(colour), 1: power}).outputs[0], N(t, "OutputMaterial").inputs[0])
    return m


def ring(r, w, colour, power, z=0.01):
    obj(tube([(math.cos(a) * r, math.sin(a) * r, z) for a in np.linspace(0, math.tau, 129)], [w] * 129, 8), glow("ring", colour, power))


def dust(points, sizes, colours, power=7):
    """Four-pointed sparks and round motes."""
    mats = [glow("dust", c, power) for c in colours]
    rng = np.random.default_rng(4)
    for i, (p, s) in enumerate(zip(points, sizes)):
        obj(ball(p, s, n=8), mats[rng.integers(len(mats))])


def trail(path, seed, count=420):
    """The die's way through the air, as a ribbon of stars that thins out behind it."""
    rng = np.random.default_rng(seed)
    t = rng.random(count) ** 0.6
    i = t * (len(path) - 1)
    lo = np.minimum(i.astype(int), len(path) - 2)
    path = np.array(path)
    p = path[lo] + (path[lo + 1] - path[lo]) * (i - lo)[:, None]
    p = p + rng.normal(size=p.shape) * (0.05 + 0.17 * t)[:, None]
    dust(p, (0.006 + 0.03 * rng.random(count) ** 3) * (0.35 + t), ["#ffd873", "#ff7ad0", "#66d4ff", "#b58cff", "#ffffff"])
    k = np.linspace(0, 1, len(path))
    for off, c, w in ((0.0, "#b06bff", 0.05), (0.13, "#4fc3ff", 0.028), (-0.13, "#ffcf5a", 0.028)):
        q = path + np.stack([off * np.sin(k * 9), off * np.cos(k * 9), off * np.cos(k * 9 + 1)], 1)
        obj(tube([tuple(x) for x in q], list(w * k**1.3 + 0.001), 8), glow("ribbon", c, 2.6))


def arc(a, b, h, n=40):
    return [tuple(np.array(a) * (1 - t) + np.array(b) * t + np.array([0, 0, h * 4 * t * (1 - t)])) for t in np.linspace(0, 1, n)]


def simple(kind):
    """The cheaper dice: one material and coloured pips, no frame."""
    colour, pip = PLAIN[kind]
    if kind == "lava":
        m, t = nodes("lava")
        tc = N(t, "TexCoord")
        vo = N(t, "TexVoronoi", feature="DISTANCE_TO_EDGE", inp={"Scale": 3.4, "Randomness": 0.8})
        link(t, tc.outputs["Object"], vo.inputs["Vector"])
        g = N(t, "ValToRGB")
        e = g.color_ramp.elements
        e[0].position, e[0].color, e[1].position, e[1].color = 0.01, lin("#ffb52e"), 0.09, (0, 0, 0, 1)
        e.new(0.045).color = lin("#ff3a06")
        link(t, vo.outputs[0], g.inputs[0])
        p = N(t, "BsdfPrincipled", inp={"Base Color": lin(colour), "Roughness": 0.35, "Coat Weight": 0.6, "Emission Strength": 5.0})
        link(t, g.outputs[0], p.inputs["Emission Color"])
        link(t, p.outputs[0], N(t, "OutputMaterial").inputs[0])
    elif kind == "ice":
        m, t = nodes("ice")
        p = N(t, "BsdfPrincipled", inp={"Base Color": lin(colour), "Roughness": 0.08, "Transmission Weight": 0.6, "IOR": 1.3, "Coat Weight": 1.0, "Emission Color": lin("#35a8ff"), "Emission Strength": 0.25})
        link(t, p.outputs[0], N(t, "OutputMaterial").inputs[0])
    else:
        m = plain(kind, colour, 0.2, coat=0.8, sss=0.15)
    root = bpy.data.objects.new("die", None)
    bpy.context.collection.objects.link(root)
    b = add(root, box(1, 1, 1, 0.002), m, False)
    b.location = (0, 0, -0.5)
    bv = b.modifiers.new("b", "BEVEL")
    bv.width, bv.segments = 0.15, 8
    b.data.shade_smooth()
    ink = bit("pip", pip, 0.25, coat=0.6, metal=0.9 if pip == "#ffb52e" else 0.0, glow=1.2 if kind == "lava" else 0.0)
    for v, ux, uy, n in ((5, (1, 0, 0), (0, 0, 1), (0, -1, 0)), (3, (1, 0, 0), (0, 1, 0), (0, 0, 1)), (6, (0, -1, 0), (0, 0, 1), (-1, 0, 0)), (4, (0, 1, 0), (0, 0, 1), (1, 0, 0))):
        k = np.stack([np.array(q, float) for q in (ux, uy, n)], 1)
        for sx, sy in SPOTS[v]:
            q = ball((sx * 0.235, sy * 0.235, 0), (0.08, 0.08, 0.018))
            add(root, (np.array(q[0]) @ k.T + np.array(n) * 0.5, q[1]), ink)
    root.rotation_euler = Euler([math.radians(k) for k in (6, -4, 32)])


PLAIN = dict(ivory=("#fff6e6", "#141b2e"), jade=("#1fa56b", "#ffb52e"), ice=("#7fd6ff", "#1b3f9e"), lava=("#241817", "#ffc13a"))
for what in args[4:]:
    reset()
    crew.BITS.clear()
    sky(40, -140, 0.05 if what == "hero" else 0.09, 0)
    sun(48, -150, 2.4, (1, 0.94, 0.86), 4)
    sun(25, 40, 2.6, (0.55, 0.65, 1), 6)
    floor = obj(plane(-40, -40, 40, 40, -2.2), plain("floor", "#d8c3a0", 0.9))
    floor.visible_camera = False
    if what in PLAIN:
        simple(what)
        camera((0, -6.5, 2.2), (0, 0, 0), 150)
    elif what == "hero":
        die((-0.72, 0.1, 0.0), (18, -8, 32), 0)
        die((0.72, -0.15, 0.18), (-24, 20, -28), 3)
        camera((0, -6.5, 1.5), (0, 0, 0.05), 74)
    elif what == "gm":
        die((-0.72, 0.1, 0.0), (18, -8, 32), 1, gm=True)
        die((0.72, -0.15, 0.18), (-24, 20, -28), 4, gm=True)
        camera((0, -6.5, 1.5), (0, 0, 0.05), 74)
    elif what == "throw":
        a, b = arc((-3.4, -1.6, 0.4), (0.1, -0.1, 1.05), 0.55), arc((-3.0, -2.6, 0.2), (1.15, -0.9, 0.75), 0.6)
        die(a[-1], (35, 40, 20), 0, 0.8)
        die(b[-1], (-30, 15, 60), 3, 0.8)
        trail(a, 1)
        trail(b, 2)
        camera((0, -6.2, 5.2), (-0.4, -0.5, 0.45), 58)
    elif what == "land":
        for r, w, c, p in ((1.0, 0.03, "#ffe09a", 9), (1.55, 0.02, "#ff6fce", 6), (2.15, 0.012, "#59caff", 5)):
            ring(r, w, c, p)
        rng = np.random.default_rng(8)
        ang, rad = rng.random(260) * math.tau, 0.6 + rng.random(260) ** 0.7 * 1.9
        z = rng.random(260) ** 2 * 1.5
        dust(np.stack([np.cos(ang) * rad, np.sin(ang) * rad, z], 1), 0.007 + 0.026 * rng.random(260) ** 3, ["#ffd873", "#ff7ad0", "#66d4ff", "#ffffff"])
        die((-0.5, 0.1, 0.42), (0, 0, 24), 0, 0.8)
        die((0.55, -0.2, 0.42), (0, 0, -18), 3, 0.8)
        camera((0, -6.2, 5.2), (0, 0, 0.35), 58)
    bpy.context.scene.render.film_transparent = True
    render(f"{OUT}/dice-{what}.png", W, H, SAMPLES, 0.1)
