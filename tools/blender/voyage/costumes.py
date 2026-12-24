"""The explorers in the costumes of their cards, on a transparent ground (apps/client/src/assets/cards): the four of
the Legend cards, and `captain`, the corgi of the Epic one.

    blender -b --factory-startup --python tools/blender/voyage/costumes.py -- OUT_DIR WIDTH HEIGHT SAMPLES corgi cat penguin turtle captain

A name with -sad after it comes in tears, for the results of a lost match.
"""
import math, os, sys
import bpy
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import crew
from crew import N, Skin, add, ball, bit, blob, crown, hexc, lathe, limb, lin, link, nodes, obj, paint, plain, smooth, tinted, tube, surface
from scene import camera, plane, render, reset, sky, sun

args = sys.argv[sys.argv.index("--") + 1:]
OUT, W, H, SAMPLES = args[0], int(args[1]), int(args[2]), int(args[3])


def light(at, power, colour, size=0.6):
    l = bpy.data.lights.new("l", "AREA")
    l.energy, l.color, l.size = power, colour, size
    o = bpy.data.objects.new("l", l)
    from mathutils import Vector
    o.location = at
    o.rotation_euler = (Vector((0, -0.1, 0.9)) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(o)


def drop(*mats):
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.data.materials and o.data.materials[0] and o.data.materials[0].name.split(".")[0] in mats:
            bpy.data.objects.remove(o)


def cone(at, r, h, rot=(0, 0, 0), n=6):
    v, f = lathe([(r, 0), (r * 0.82, h * 0.55), (1e-3, h)], n, False)
    from mathutils import Matrix
    m = Matrix.Rotation(math.radians(rot[2]), 3, "Z") @ Matrix.Rotation(math.radians(rot[1]), 3, "Y") @ Matrix.Rotation(math.radians(rot[0]), 3, "X")
    return v @ np.array(m).T + np.array(at, float), f


def gold():
    return bit("rich gold", "#ffae22", 0.2, metal=1.0)


def ringed(root, z, rx, ry, w, mat, y=0.0, tilt=0.0, n=49):
    add(root, tube([(math.cos(a) * rx, y + math.sin(a) * ry, z + tilt * math.sin(a)) for a in np.linspace(0, math.tau, n)], [w] * n, 10), mat)


def hoop(root, c, r, w, mat, turn=0.0):
    """A ring facing the viewer: swept lying flat, then stood up, as an upright sweep would twist."""
    v, f = tube([(math.cos(a) * r, math.sin(a) * r, 0) for a in np.linspace(0, math.tau, 49)], [w] * 49, 10)
    x, y, z = v[:, 0], -v[:, 2], v[:, 1]
    k = math.radians(turn)
    return add(root, (np.stack([c[0] + x * math.cos(k) - y * math.sin(k), c[1] + x * math.sin(k) + y * math.cos(k), c[2] + z], 1), f), mat)


def dots(x, y, z, k, r):
    """Regular rounded motif over cloth, in a grid turned 45 degrees."""
    a = np.arctan2(x, -y) * 0.33
    u, v = (a + z) * k, (a - z) * k
    fu, fv = u - np.floor(u) - 0.5, v - np.floor(v) - 0.5
    return np.sqrt(fu**2 + fv**2), fu, fv


def corgi():
    """Raja of the Isles: batik robe, gold collar and crown."""
    o = crew.corgi("hello")
    drop("scarf")
    def kawung(x, y, z):
        d, u, v = dots(x, y, z, 6.4, 0)
        petals = smooth(np.abs(np.sin(np.arctan2(v, u) * 2)), 0.25, 0.5) * smooth(d, 0.1, 0.15) * (1 - smooth(d, 0.38, 0.43))
        return petals + (1 - smooth(d, 0.05, 0.08))
    robe = paint("#7a1420", ("#f2b63c", kawung), ("#2a0f0c", lambda x, y, z: (1 - smooth(np.abs(x), 0.07, 0.085)) * (y < 0)), ("#f2b63c", lambda x, y, z: (1 - smooth(np.abs(np.abs(x) - 0.088), 0.006, 0.013)) * (y < 0)))
    parts = [ball((0, 0.02, 0.34), (0.375, 0.335, 0.42)), ball((0, -0.06, 0.53), (0.33, 0.335, 0.25))]
    for s in (-1, 1):
        parts += limb([(s * 0.25, -0.08, 0.58), (s * 0.28, -0.26, 0.51)], [0.17, 0.165])
    c = Skin(parts, robe, tinted("robe", 0.55, 0.05), 0.0085, 14)
    c.o.parent = o
    for s in (-1, 1):
        hoop(o, (s * 0.28, -0.36, 0.505), 0.148, 0.021, gold(), s * 6)
    for k, (z, r) in enumerate(((0.735, 0.30), (0.695, 0.335), (0.645, 0.365))):
        ringed(o, z, r, r * 0.9, 0.024 - k * 0.003, gold(), -0.055, 0.05)
    for i in range(9):
        a = -math.pi / 2 + (i - 4) * 0.27
        at = (math.cos(a) * 0.385, -0.055 + math.sin(a) * 0.35, 0.60 + 0.05 * math.sin(a))
        add(o, ball(at, (0.03, 0.022, 0.04)), gold())
        add(o, ball((at[0] * 1.03, at[1] * 1.05, at[2]), (0.016, 0.014, 0.02)), bit("ruby", "#e3112e", 0.05, coat=1.0))
    crown(o, 1.27, 0.19, -0.03)
    # A sceptre with a jewel.
    add(o, tube([(0.27, -0.50, 0.25), (0.31, -0.50, 0.94)], [0.02, 0.024], 12), gold())
    add(o, ball((0.313, -0.50, 0.98), (0.05, 0.05, 0.035)), gold())
    add(o, ball((0.316, -0.50, 1.05), 0.066), bit("ruby", "#e3112e", 0.05, coat=1.0))
    add(o, cone((0.318, -0.50, 1.10), 0.022, 0.07), gold())
    return o, 6, (1, 0.72, 0.35)


def captain():
    """Captain Corgi: a navy coat with gold braid, a cocked hat with a plume, and a brass spyglass."""
    o = crew.corgi("hello")
    drop("scarf")
    navy = "#1d3f86"
    front = lambda y: y < -0.02
    opening = lambda z: 0.045 + np.clip(z - 0.34, 0, 1) * 0.42  # the coat falls open towards the collar
    edge = lambda x, z: np.abs(x) - opening(z)
    coat = paint(
        navy,
        ("#c62331", lambda x, y, z: (1 - smooth(edge(x, z), 0.052, 0.062)) * front(y) * (z > 0.42)),  # red lapels
        ("#f4b73a", lambda x, y, z: (1 - smooth(np.abs(edge(x, z) - 0.068), 0.008, 0.014)) * front(y)),
        ("#fff8ea", lambda x, y, z: (1 - smooth(edge(x, z), -0.006, 0.004)) * front(y)),  # the shirt
    )
    parts = [ball((0, 0.02, 0.34), (0.37, 0.33, 0.42)), ball((0, -0.06, 0.53), (0.33, 0.33, 0.25))]
    for s in (-1, 1):
        parts += limb([(s * 0.25, -0.08, 0.58), (s * 0.28, -0.26, 0.51)], [0.168, 0.16])
    c = Skin(parts, coat, tinted("coat", 0.62, 0.05), 0.0085, 14)
    c.o.parent = o
    white = bit("linen", "#fff6e6", 0.7)
    # A ruffled neckcloth with a jewel.
    for k, (z, w) in enumerate(((0.565, 0.082), (0.625, 0.098), (0.685, 0.084))):
        for i in range(-3, 4):
            foot = np.array((i * w / 3, -0.405 - 0.012 * k + 0.004 * i * i - 0.012 * (i % 2), z - 0.05 + 0.003 * i * i))
            add(o, tube([(i * w * 0.17, -0.385 - 0.01 * k, z + 0.05), foot * 0.5 + np.array((i * w * 0.12, -0.2, (z + 0.02) / 2)), foot], [0.012, 0.02, 0.0235], 10), white)
    ringed(o, 0.745, 0.29, 0.265, 0.045, white, -0.05, 0.02)
    add(o, ball((0, -0.415, 0.715), (0.046, 0.03, 0.046)), gold())
    add(o, ball((0, -0.44, 0.715), (0.03, 0.018, 0.03)), bit("ruby", "#e3112e", 0.05, coat=1.0))
    # Sash and buckle.
    ringed(o, 0.285, 0.385, 0.345, 0.05, surface("sash", "#c62331", "#8f1420", 24, 0.7, 0.006, 90), 0.02)
    v, f = tube([(x, -0.385, z) for x, z in ((-0.06, 0.235), (0.06, 0.235), (0.06, 0.335), (-0.06, 0.335), (-0.06, 0.235))], [0.016] * 5, 10)
    add(o, (v, f), gold())
    for s in (-1, 1):
        # Epaulettes: a cap of braid with a fringe of gold cords.
        at = np.array((s * 0.335, -0.06, 0.70))
        add(o, ball(at, (0.135, 0.125, 0.042), (0, s * 24, 0)), gold())
        for i in range(17):
            a = math.radians(-120 + i * 15) if s > 0 else math.radians(60 + i * 15)
            q = at + np.array((math.cos(a) * 0.125, math.sin(a) * 0.118, -0.055 * math.cos(a) * s - 0.004))
            add(o, tube([q, q + np.array((0.012 * math.cos(a), 0.012 * math.sin(a), -0.05)), q + np.array((0.012 * math.cos(a), 0.012 * math.sin(a), -0.095))], [0.0125, 0.0135, 0.011], 8), gold())
        hoop(o, (s * 0.28, -0.345, 0.505), 0.128, 0.026, white, s * 6)
        hoop(o, (s * 0.28, -0.315, 0.505), 0.14, 0.017, gold(), s * 6)
        for z in (0.42, 0.50, 0.58):  # buttons beside the braid
            x = s * (opening(z) + 0.115)
            p, n = c.front(x, z, 0.004)
            if p[1] > -0.44:
                add(o, ball(p, 0.021), gold())
    # The cocked hat, low enough to leave the ears free behind it.
    felt = surface("felt", "#1a3672", "#142a5c", 40, 0.85, 0.004, 90)
    u = np.linspace(-1, 1, 61)
    def brim(k, t, out=0.0):
        """Point on the front (k=-1) or back (k=1) flap: t runs from the head to the edge."""
        x = 0.405 * u * (1 + 0.07 * t)
        low = 1.205 - 0.03 * u**2
        high = 1.25 + 0.205 * np.clip(1 - np.abs(u) ** 1.35, 0, 1) + 0.03 * np.abs(u) ** 5
        y = -0.03 + k * (0.235 * np.sqrt(np.clip(1 - (u * 0.98) ** 2, 0, 1)) + 0.05 * t * (1 - u**2) + out)
        return np.stack([x, y, low + (high - low) * t], 1)
    n = len(u)
    for k in (-1, 1):
        rows = np.linspace(0, 1, 9)
        v = np.concatenate([brim(k, t) for t in rows])
        f = [(a * n + i, a * n + i + 1, (a + 1) * n + i + 1, (a + 1) * n + i) for a in range(len(rows) - 1) for i in range(n - 1)]
        flap = add(o, (v, f), felt)
        flap.modifiers.new("s", "SOLIDIFY").thickness = 0.026
        add(o, tube(list(brim(k, 1.0)), [0.02] * n, 10), gold())
        add(o, tube(list(brim(k, 0.0)), [0.014] * n, 10), gold())
    add(o, ball((0, -0.03, 1.25), (0.24, 0.2, 0.16)), felt)
    # An anchor in gold on the front flap.
    def on(x, z):
        return (x, -0.318 + 0.5 * x * x - (z - 1.3) * 0.13, z)
    add(o, tube([on(0, 1.275), on(0, 1.40)], [0.0125, 0.0125], 10), gold())
    add(o, tube([on(-0.04, 1.372), on(0.04, 1.372)], [0.011, 0.011], 10), gold())
    add(o, tube([on(math.cos(a) * 0.066, 1.325 + math.sin(a) * 0.055) for a in np.linspace(math.pi * 1.02, math.tau * 0.99, 17)], [0.006] + [0.0125] * 15 + [0.006], 10), gold())
    add(o, tube([on(math.cos(a) * 0.02, 1.42 + math.sin(a) * 0.02) for a in np.linspace(0, math.tau, 17)], [0.0075] * 17, 8), gold())
    # The plume, curling back over the hat.
    spine = [np.array((0.29 + 0.33 * t, -0.17 + 0.10 * t, 1.28 + 0.27 * math.sin(t * 2.45) - 0.03 * t)) for t in np.linspace(0, 1, 70)]
    red = bit("plume", "#e2283a", 0.75, sss=0.2)
    add(o, tube(spine, list(np.linspace(0.012, 0.004, 70)), 8), red)
    for i in range(1, 70):
        way = spine[i] - spine[i - 1]
        way /= np.linalg.norm(way)
        side = np.array((-way[2], 0, way[0]))
        long = (0.074 + 0.018 * math.sin(i * 2.4)) * math.sin(math.pi * min(1, i / 69 * 0.86 + 0.14)) + 0.02
        for s in (-1, 1):
            for d in (-0.02, 0.012):
                q = spine[i] + np.array((0, d, 0))
                add(o, tube([q, q + side * s * long * 0.6 + way * long * 0.35, q + side * s * long + way * long * 1.05], [0.0055, 0.0065, 0.001], 6), red)
    # The spyglass, resting on one paw.
    a, b = np.array((0.235, -0.53, 0.43)), np.array((0.475, -0.60, 0.99))
    leather = bit("leather", "#6b3a1c", 0.45, coat=0.3)
    for t0, t1, r, mat in ((0, 0.3, 0.036, gold()), (0.26, 0.62, 0.046, leather), (0.58, 1.0, 0.058, leather)):
        add(o, tube([a + (b - a) * t0, a + (b - a) * t1], [r, r], 24), mat)
    for t, r in ((0.0, 0.043), (0.28, 0.052), (0.6, 0.064), (0.985, 0.068)):
        add(o, tube([a + (b - a) * (t - 0.022), a + (b - a) * (t + 0.022)], [r, r], 24), gold())
    return o, 6, (1, 0.8, 0.5)


def cat():
    """Fortune Maneki: festival robe with blossoms, a bell and a great gold coin."""
    o = crew.cat("hello")
    def petals(x, y, z):
        d, u, v = dots(x, y, z, 4.4, 0)
        a = np.arctan2(v, u)
        edge = 0.22 + 0.13 * np.abs(np.cos(a * 2.5))
        return (1 - smooth(d, edge - 0.03, edge)) * smooth(d, 0.05, 0.07)
    front = lambda x, y, z: (y < 0.02)
    robe = paint("#c9203f", ("#ffd9e2", petals), ("#fff6e8", lambda x, y, z: (1 - smooth(np.abs(np.abs(x) - (z - 0.42) * 0.62), 0.028, 0.036)) * (z > 0.42) * front(x, y, z)), ("#23264f", lambda x, y, z: smooth(z, 0.20, 0.205) * (1 - smooth(z, 0.385, 0.39))), ("#ffc83a", lambda x, y, z: (1 - smooth(np.abs(z - 0.295), 0.012, 0.02))))
    parts = [ball((0, 0.02, 0.33), (0.345, 0.315, 0.42)), ball((0, -0.02, 0.56), (0.26, 0.25, 0.2))]
    parts += limb([(-0.24, -0.08, 0.58), (-0.27, -0.27, 0.51)], [0.15, 0.16])
    parts += limb([(0.22, -0.06, 0.58), (0.42, -0.15, 0.70), (0.47, -0.19, 0.80)], [0.14, 0.15, 0.165])
    c = Skin(parts, robe, tinted("robe", 0.5, 0.05), 0.0085, 14)
    c.o.parent = o
    ringed(o, 0.725, 0.235, 0.22, 0.034, bit("cord", "#ffd34a", 0.5), -0.03, 0.03)
    add(o, ball((0, -0.30, 0.67), 0.072), gold())
    add(o, tube([(-0.05, -0.355, 0.655), (0.05, -0.355, 0.655)], [0.01, 0.01], 8), bit("slot", "#4a2503", 0.5))
    add(o, ball((0, -0.362, 0.635), 0.014), bit("slot", "#4a2503", 0.5))
    # The coin, held in the lower paw.
    disc = [(math.cos(a) * 0.15, math.sin(a) * 0.215) for a in np.linspace(0, math.tau, 49)[:-1]]
    v = [(x, y, z) for y in (-0.018, 0.018) for x, z in disc]
    n = len(disc)
    f = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    coin = add(o, (np.array(v), f), gold(), False)
    coin.location, coin.rotation_euler = (-0.235, -0.57, 0.55), (math.radians(-6), math.radians(8), math.radians(-6))
    v, f = tube([(x * 0.98, z * 0.98, 0) for x, z in disc + disc[:1]], [0.013] * (n + 1), 8)
    add(coin, (np.stack([v[:, 0], -0.02 - v[:, 2], v[:, 1]], 1), f), gold())
    k = add(coin, tube([(-0.075, -0.024, -0.05), (-0.085, -0.024, 0.06), (-0.035, -0.024, 0.01), (0, -0.024, 0.085), (0.035, -0.024, 0.01), (0.085, -0.024, 0.06), (0.075, -0.024, -0.05), (-0.075, -0.024, -0.05)], [0.012] * 8, 8), bit("deep gold", "#c46a06", 0.3, metal=0.8))
    # A blossom by the ear.
    for i in range(5):
        a = i / 5 * math.tau + math.pi / 2
        add(o, ball((-0.225 + math.cos(a) * 0.062, -0.245, 1.235 + math.sin(a) * 0.062), (0.05, 0.02, 0.05)), bit("petal", "#ff9dbb", 0.45, sss=0.3))
    add(o, ball((-0.225, -0.268, 1.235), 0.026), bit("pollen", "#ffd34a", 0.4))
    return o, 6, (1, 0.62, 0.72)


def penguin():
    """Frost King: crown and staff of ice, a cape with a snow-fur collar."""
    o = crew.penguin("hello")
    for c in [x for x in bpy.data.objects if x.name.startswith("cap")]:
        for k in list(c.children):
            bpy.data.objects.remove(k)
        bpy.data.objects.remove(c)
    m, t = nodes("ice")
    p = N(t, "BsdfPrincipled", inp={"Base Color": lin("#6fd0ff"), "Roughness": 0.06, "Transmission Weight": 0.65, "IOR": 1.3, "Coat Weight": 1.0, "Emission Color": lin("#46b8ff"), "Emission Strength": 0.3})
    link(t, p.outputs[0], N(t, "OutputMaterial").inputs[0])
    # The cape: open at the front, falling in folds.
    aa, zz = np.linspace(-0.30, math.pi + 0.30, 90), np.linspace(0, 1, 40)
    def fall(a, t, out=0.0):
        w = 0.33 + 0.36 * t**0.8 + 0.035 * t * math.sin(a * 11) + out
        return (math.cos(a) * w, 0.03 + math.sin(a) * w * 0.7, 0.76 - 0.86 * t)
    v = [fall(a, t) for t in zz for a in aa]
    n = len(aa)
    f = [(k * n + i, k * n + i + 1, (k + 1) * n + i + 1, (k + 1) * n + i) for k in range(len(zz) - 1) for i in range(n - 1)]
    c = add(o, (np.array(v), f), surface("cape", "#2450c8", "#183a9c", 5, 0.55, 0.004, 90))
    c.modifiers.new("s", "SOLIDIFY").thickness = 0.02
    for a in (aa[0], aa[-1]):
        add(o, tube([fall(a, t, 0.004) for t in zz], [0.024] * len(zz), 8), gold())
    col = [ball((math.cos(a) * 0.345, 0.0 + math.sin(a) * 0.30, 0.725 + 0.045 * math.sin(a)), (0.085, 0.085, 0.075)) for a in np.linspace(0, math.tau, 26)[:-1]]
    f = Skin(col, paint("#f4faff"), tinted("snow fur skin"), 0.022, 6)
    f.o.parent = o
    f.fur(tinted("snow fur", 0.5, 0, fur=True), 60000, lambda p: np.full(len(p), 0.055))
    add(o, ball((0, -0.385, 0.67), (0.05, 0.03, 0.05)), gold())
    add(o, ball((0, -0.41, 0.67), (0.034, 0.02, 0.034)), m)
    # Crown of ice.
    ringed(o, 1.215, 0.225, 0.215, 0.026, gold(), -0.02)
    for i in range(11):
        a = i / 11 * math.tau - math.pi / 2
        h = 0.27 if i == 0 else 0.13 + 0.09 * (i % 2)
        add(o, cone((math.cos(a) * 0.222, -0.02 + math.sin(a) * 0.212, 1.21), 0.05, h, (-math.sin(a) * 12 * -1, math.cos(a) * 12, 0)), m, False)
    # Staff.
    add(o, tube([(0.60, -0.26, 0.1), (0.60, -0.26, 1.12)], [0.022, 0.024], 12), bit("staff", "#dfe9f5", 0.25, metal=0.9))
    ringed(o, 0, 0, 0, 0.001, gold())
    add(o, ball((0.60, -0.26, 1.12), (0.045, 0.045, 0.03)), gold())
    for i, (dx, h, tilt) in enumerate(((0, 0.34, 0), (-0.045, 0.22, -24), (0.045, 0.22, 24), (0, 0.18, 0))):
        add(o, cone((0.60 + dx, -0.26 - (0.04 if i == 3 else 0), 1.13), 0.055, h, (14 if i == 3 else 0, tilt, 0)), m, False)
    return o, 8, (0.45, 0.8, 1)


def turtle():
    """Magma Guardian: a shell of cooling lava, horns of obsidian, fire between the paws."""
    o = crew.turtle("hello")
    m, t = nodes("lava")
    tc = N(t, "TexCoord")
    vo = N(t, "TexVoronoi", feature="DISTANCE_TO_EDGE", inp={"Scale": 6.4, "Randomness": 0.7})
    link(t, tc.outputs["Object"], vo.inputs["Vector"])
    glow = N(t, "ValToRGB")
    e = glow.color_ramp.elements
    e[0].position, e[0].color, e[1].position, e[1].color = 0.02, lin("#ffc13a"), 0.13, (0, 0, 0, 1)
    mid = e.new(0.065)
    mid.color = lin("#ff3a06")
    link(t, vo.outputs[0], glow.inputs[0])
    b = N(t, "Bump", inp={"Strength": 0.9, "Distance": 0.04})
    link(t, vo.outputs[0], b.inputs["Height"])
    p = N(t, "BsdfPrincipled", inp={"Base Color": lin("#2b1d1d"), "Roughness": 0.45, "Coat Weight": 0.3, "Emission Strength": 7.0})
    link(t, glow.outputs[0], p.inputs["Emission Color"])
    link(t, b.outputs[0], p.inputs["Normal"])
    link(t, p.outputs[0], N(t, "OutputMaterial").inputs[0])
    for x in bpy.data.objects:
        if x.type == "MESH" and x.data.materials and x.data.materials[0] and x.data.materials[0].name in ("shell", "rim"):
            x.data.materials[0] = m if x.data.materials[0].name == "shell" else bit("obsidian", "#241a22", 0.18, coat=1.0)
    rock = bit("obsidian", "#241a22", 0.18, coat=1.0)
    hot = bit("ember", "#ff6a10", 0.4, glow=5.0)
    for i in range(13):
        a = math.radians(-32 + i * 244 / 12)
        at = (math.cos(a) * 0.45, 0.06, 0.46 + math.sin(a) * 0.49)
        add(o, cone(at, 0.06, 0.17 + 0.05 * (i % 2), (0, 90 - math.degrees(a), 0), 5), rock, False)
        add(o, ball(at, (0.045, 0.045, 0.045)), hot)
    # Horned circlet.
    ringed(o, 1.18, 0.25, 0.235, 0.03, rock, -0.10, -0.035)
    for s in (-1, 1):
        path = [(s * (0.22 + 0.20 * math.sin(k * 1.25)), -0.12 - 0.10 * k * k, 1.19 + 0.30 * k) for k in np.linspace(0, 1, 12)]
        add(o, tube(path, list(np.linspace(0.062, 0.006, 12)), 12), rock)
        for k in (2, 4, 6):
            q = path[k]
            r = np.linspace(0.062, 0.006, 12)[k]
            add(o, tube([(q[0] + math.cos(a) * r * 1.03, q[1] + math.sin(a) * r * 1.03, q[2] - s * math.cos(a) * r * 0.55) for a in np.linspace(0, math.tau, 17)], [0.007] * 17, 6), hot)
    add(o, ball((0, -0.345, 1.215), (0.045, 0.03, 0.06)), hot)
    # The magma ball.
    add(o, ball((0, -0.52, 0.60), 0.15, n=32), m)
    for s in (-1, 1):  # bracers
        hoop(o, (s * 0.325, -0.27, 0.505), 0.125, 0.034, rock, s * 8)
        hoop(o, (s * 0.325, -0.30, 0.505), 0.135, 0.009, hot, s * 8)
    light((0, -0.95, 0.35), 9, (1, 0.42, 0.1), 0.3)
    return o, -8, (1, 0.45, 0.15)


for name in args[4:]:
    who, _, feeling = name.partition('-')
    crew.FACE = feeling or None
    reset()
    crew.BITS.clear()
    sky(42, -140, 0.13, 0)
    sun(40, -150, 3.4, (1, 0.94, 0.85), 5)
    floor = obj(plane(-40, -40, 40, 40, -0.1), crew.plain("floor", "#c9b79c", 0.9))
    floor.visible_camera = False
    o, turn, rim = globals()[who]()
    o.rotation_euler = (0, 0, math.radians(turn))
    light((-1.7, 1.5, 1.8), 130, rim, 1.0)
    light((1.7, 1.5, 1.6), 130, rim, 1.0)
    dx, lens = dict(corgi=(0.0, 141), captain=(0.03, 131), cat=(0.09, 133), penguin=(0.07, 131), turtle=(0.0, 138))[who]
    camera((dx, -6.6, 1.0), (dx, 0, dict(penguin=0.9, captain=0.91).get(who, 0.86)), lens)
    bpy.context.scene.render.film_transparent = True
    render(f"{OUT}/{name}.png", W, H, SAMPLES, 0.12)
