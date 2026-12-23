"""The four travellers as fluffy 3D characters, and the boat that carries them, for the loading screen."""
import math
import os
import random
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "landmarks"))
from scene import N, beam, box, finish, hexc, join, lathe, lin, link, moved, nodes, obj, smooth, surface, tube  # noqa: E402

# Characters face -y (the viewer), stand on z = 0 and are about 1.3 tall.


# ------------------------------------------------------------------ materials
def tinted(name, rough=0.6, sss=0.12, coat=0.0, fur=False, bump=0.0):
    m, t = nodes(name)
    a = N(t, "Attribute", attribute_name="tint")
    if fur:
        # Fine per-strand variation keeps the coat from looking like felt.
        info = N(t, "HairInfo")
        hsv = N(t, "HueSaturation")
        mr = N(t, "MapRange", inp={1: 0.0, 2: 1.0, 3: 0.9, 4: 1.14})
        link(t, info.outputs["Random"], mr.inputs[0])
        link(t, mr.outputs[0], hsv.inputs["Value"])
        link(t, a.outputs["Color"], hsv.inputs["Color"])
        col = hsv.outputs[0]
    else:
        col = a.outputs["Color"]
    p = N(t, "BsdfPrincipled", inp={"Roughness": rough, "Subsurface Weight": sss, "Subsurface Scale": 0.05, "Coat Weight": coat, "Specular IOR Level": 0.35})
    link(t, col, p.inputs["Base Color"])
    if fur:
        p.inputs["Sheen Weight"].default_value = 0.35
        p.inputs["Sheen Roughness"].default_value = 0.4
    if bump:
        tc = N(t, "TexCoord")
        v = N(t, "TexVoronoi", inp={"Scale": 26.0})
        link(t, tc.outputs["Object"], v.inputs["Vector"])
        b = N(t, "Bump", inp={"Strength": 0.4, "Distance": bump})
        link(t, v.outputs["Distance"], b.inputs["Height"])
        link(t, b.outputs[0], p.inputs["Normal"])
    link(t, p.outputs[0], N(t, "OutputMaterial").inputs[0])
    return m


def plain(name, colour, rough=0.4, coat=0.0, metal=0.0, glow=0.0, sss=0.0):
    m, t = nodes(name)
    p = N(t, "BsdfPrincipled", inp={"Base Color": lin(colour), "Roughness": rough, "Coat Weight": coat, "Metallic": metal, "Subsurface Weight": sss, "Subsurface Scale": 0.03})
    if glow:
        p.inputs["Emission Color"].default_value = lin(colour)
        p.inputs["Emission Strength"].default_value = glow
    link(t, p.outputs[0], N(t, "OutputMaterial").inputs[0])
    return m


# ------------------------------------------------------------------ soft bodies
def ball(at, r, rot=(0, 0, 0), n=24):
    """Ellipsoid as (verts, faces); rot in degrees."""
    pr = [(math.sin(math.pi * k / 16), -math.cos(math.pi * k / 16)) for k in range(17)]
    pr[0], pr[-1] = (1e-4, -1), (1e-4, 1)
    v, f = lathe(pr, n)
    m = Matrix.Rotation(math.radians(rot[2]), 3, "Z") @ Matrix.Rotation(math.radians(rot[1]), 3, "Y") @ Matrix.Rotation(math.radians(rot[0]), 3, "X")
    return (v * np.array(r if not np.isscalar(r) else (r,) * 3)) @ np.array(m).T + np.array(at, float), f


def limb(points, radii):
    """Chain of balls, close enough to melt together."""
    out = []
    for (p, q, a, b) in zip(points, points[1:], radii, radii[1:]):
        for k in range(5):
            t = k / 5
            out.append(ball(np.array(p) * (1 - t) + np.array(q) * t, a * (1 - t) + b * t, n=14))
    out.append(ball(points[-1], radii[-1], n=14))
    return out


class Skin:
    """Melts parts into one smooth body and colours it with a function of position."""

    def __init__(self, parts, colour, mat, voxel=0.022, soften=10):
        o = obj(join(parts), mat, name="skin")
        r = o.modifiers.new("r", "REMESH")
        r.mode, r.voxel_size = "VOXEL", voxel
        s = o.modifiers.new("s", "SMOOTH")
        s.factor, s.iterations = 0.6, soften
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(o)
        n = len(me.vertices)
        self.v = np.empty(n * 3)
        me.vertices.foreach_get("co", self.v)
        self.v = self.v.reshape(-1, 3)
        self.colour = colour
        a = me.color_attributes.new("tint", "FLOAT_COLOR", "POINT")
        a.data.foreach_set("color", np.c_[colour(self.v), np.ones(n)].ravel())
        me.materials.clear()
        me.materials.append(mat)
        me.shade_smooth()
        self.o = bpy.data.objects.new("skin", me)
        bpy.context.collection.objects.link(self.o)
        self.me = me
        self.bare = []
        self.tree = BVHTree.FromPolygons([Vector(p) for p in self.v], [tuple(p.vertices) for p in me.polygons])

    def front(self, x, z, out=0.0):
        """Point on the surface seen from the front at (x, z)."""
        p, n, *_ = self.tree.ray_cast(Vector((x, -4, z)), Vector((0, 1, 0)))
        return np.array(p) + np.array(n) * out, np.array(n)

    def fur(self, mat, count, length, comb=(0, 0.15, -0.55), width=0.0042, seed=1):
        """Short coat. `length(points)` in units; zero leaves the skin bare."""
        rng = np.random.default_rng(seed)
        me = self.me
        me.calc_loop_triangles()
        tri = np.empty(len(me.loop_triangles) * 3, "i")
        me.loop_triangles.foreach_get("vertices", tri)
        tri = tri.reshape(-1, 3)
        a, b, c = (self.v[tri[:, k]] for k in range(3))
        cr = np.cross(b - a, c - a)
        area = np.linalg.norm(cr, axis=1)
        pick = rng.choice(len(tri), count, p=area / area.sum())
        u, w = rng.random((2, count))
        flip = u + w > 1
        u[flip], w[flip] = 1 - u[flip], 1 - w[flip]
        root = a[pick] + (b - a)[pick] * u[:, None] + (c - a)[pick] * w[:, None]
        nrm = (cr / (area[:, None] + 1e-12))[pick]
        ln = length(root) * (0.65 + 0.6 * rng.random(count))
        for at, rad in self.bare:
            ln = ln * smooth(np.linalg.norm(root - at, axis=1), rad, rad * 1.7)
        keep = ln > 0.004
        root, nrm, ln = root[keep], nrm[keep], ln[keep][:, None]
        d = np.array(comb) - nrm * (nrm @ np.array(comb))[:, None]
        d += rng.normal(size=d.shape) * 0.16
        k = 4
        pts = np.stack([root + nrm * ln * t * (1 - 0.35 * t) + d * ln * t * t * 1.3 for t in np.linspace(0, 1, k)], 1)
        h = bpy.data.hair_curves.new("fur")
        h.add_curves([k] * len(root))
        h.attributes["position"].data.foreach_set("vector", pts.ravel().astype("f"))
        r = h.attributes.new("radius", "FLOAT", "POINT")
        r.data.foreach_set("value", np.tile(np.array([1, 0.85, 0.55, 0.1]) * width, len(root)).astype("f"))
        col = h.attributes.new("tint", "FLOAT_COLOR", "CURVE")
        col.data.foreach_set("color", np.c_[self.colour(root), np.ones(len(root))].ravel().astype("f"))
        h.materials.append(mat)
        o = bpy.data.objects.new("fur", h)
        bpy.context.collection.objects.link(o)
        o.parent = self.o


def paint(base, *layers):
    """Colour function: each layer is (colour, mask(x, y, z) in 0..1)."""

    def f(p):
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        c = np.tile(hexc(base), (len(p), 1))
        for colour, mask in layers:
            m = np.clip(mask(x, y, z), 0, 1)[:, None]
            c = c * (1 - m) + hexc(colour) * m
        return c

    return f


def blob(x0, z0, rx, rz, front=-0.02, soft=0.25):
    """Mask for a rounded patch on the front of the body."""
    return lambda x, y, z: (1 - smooth(np.sqrt(((x - x0) / rx) ** 2 + ((z - z0) / rz) ** 2), 1 - soft, 1 + soft)) * (1 - smooth(y, front - 0.05, front + 0.05))


def both(m):
    return lambda x, y, z: m(np.abs(x), y, z)


BITS = {}


def bit(name, *a, **k):
    if name not in BITS:
        BITS[name] = plain(name, *a, **k)
    return BITS[name]


def add(root, mesh, mat, soft=True):
    o = obj(mesh, mat, smooth_=soft)
    o.parent = root
    return o


# How each one feels: "hello" (the crew in the boat and on the cards), "win" or "lose" (the results screen).
def arms(pose, x, y=-0.08, r=0.12):
    """Both arms: held in front, thrown up in joy, or hanging."""
    way = {
        "hello": [(x, y, 0.58), (x + 0.02, -0.30, 0.50), (x - 0.01, -0.44, 0.52)],
        "win": [(x - 0.02, y + 0.02, 0.62), (x + 0.17, -0.14, 0.76), (x + 0.27, -0.18, 0.96), (x + 0.28, -0.20, 1.09)],
        "lose": [(x - 0.01, y + 0.02, 0.60), (x + 0.09, -0.10, 0.46), (x + 0.10, -0.17, 0.33)],
    }[pose]
    size = [r, r * 0.88, r * 0.82, r * 0.9][: len(way)]
    return [b for s in (-1, 1) for b in limb([(s * a, q, z) for a, q, z in way], size)]


def paws(pose):
    """Mask for the pale paws at the end of `arms`."""
    if pose == "win":
        return lambda x, y, z: smooth(z, 0.99, 1.05) * smooth(np.abs(x), 0.36, 0.42)
    if pose == "lose":
        return lambda x, y, z: (1 - smooth(z, 0.34, 0.40)) * smooth(np.abs(x), 0.25, 0.29) * (1 - smooth(y, -0.1, -0.04))
    return lambda x, y, z: (1 - smooth(y, -0.39, -0.33)) * (z < 0.66)


def crown(root, z, r=0.17, y=-0.02, tilt=0):
    """The winner's crown."""
    gold = bit("crown gold", "#ffab1c", 0.24, metal=1.0)
    c = bpy.data.objects.new("crown", None)
    bpy.context.collection.objects.link(c)
    c.parent, c.location, c.rotation_euler = root, (0, y, z), (math.radians(-4), math.radians(tilt), 0)
    n, v, f = 5, [], []
    m = n * 12
    for i in range(m):
        a = i / m * math.tau - math.pi / 2
        peak = abs(((i / 12) % 1) - 0.5) * 2  # 1 at each point of the crown
        top = 0.085 + 0.12 * peak**1.6
        for rr, h in ((r, 0), (r * 1.04 + 0.03 * top / 0.2, top), (r * 0.98 + 0.03 * top / 0.2, top), (r * 0.93, 0)):
            v.append((math.cos(a) * rr, math.sin(a) * rr, h))
    for i in range(m):
        j = (i + 1) % m
        for q in range(4):
            f.append((i * 4 + q, j * 4 + q, j * 4 + (q + 1) % 4, i * 4 + (q + 1) % 4))
    add(c, (np.array(v), f), gold)
    for h, w in ((0.012, 0.017), (0.066, 0.011)):
        add(c, tube([(math.cos(a) * r * 1.02, math.sin(a) * r * 1.02, h) for a in np.linspace(0, math.tau, 49)], [w] * 49, 8), gold)
    for i in range(n):
        a = i / n * math.tau - math.pi / 2
        add(c, ball((math.cos(a) * r * 1.2, math.sin(a) * r * 1.2, 0.222), 0.026), gold)
        g = ["#e3263a", "#2f8fff", "#25b36b", "#2f8fff", "#25b36b"][i]
        add(c, ball((math.cos(a) * r * 1.05, math.sin(a) * r * 1.05, 0.04), (0.026, 0.026, 0.022)), bit("gem" + g, g, 0.05, coat=1.0))


# A feeling for the small faces on the player cards and in emotes, over whatever the body does; None keeps the pose's own.
FACE = None
GLEE = ("happy", "laugh", "love")


def heart(at, r):
    """A plump heart facing the viewer."""
    v, f, n, rings = [], [], 40, 7
    for k in range(rings):
        a = k / (rings - 1) * math.pi / 2
        for i in range(n):
            t = i / n * math.tau
            x, z = math.sin(t) ** 3, (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 16
            v.append((at[0] + x * r * math.cos(a), at[1] - 0.55 * r * math.sin(a), at[2] + (z * math.cos(a) + 0.1) * r))
    for k in range(rings - 1):
        for i in range(n):
            j = (i + 1) % n
            f.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
    return np.array(v), f


def tear(s, x, z, r):
    well = bit("tear", "#8fdcff", 0.02, coat=1.0, glow=0.35)
    t, _ = s.front(x, z, 0.01)
    s.bare.append((t, r * 1.4))
    add(s.o, ball(t, (r, r * 0.85, r * 1.3)), well)
    add(s.o, tube([t, t + np.array([0, 0.002, r * 1.15]), t + np.array([0, 0.006, r * 2.4])], [r * 0.85, r * 0.5, 0.002], 10), well)


def mouth(s, x, z, w, h):
    """The mouth that goes with FACE; False leaves it to the pose."""
    if FACE is None:
        return False
    if FACE in GLEE:
        k = 1.3 if FACE == "laugh" else 1.15
        smile(s, x, z, w * k, h * k)
    elif FACE == "shock":
        smile(s, x, z - 0.01, w * 0.58, h * 0.95, tongue=False)
    else:
        frown(s, z + 0.01, w * 0.8, x)
    return True


def eyes(s, x, z, r, squash=1.12, pose="hello"):
    """Big glossy eyes with a warm ring and two highlights; joy closes them, sorrow wells up in them."""
    pose = {"happy": "win", "laugh": "win", "sad": "lose"}.get(FACE, FACE or pose)
    if pose == "shock":
        r *= 1.16
    for sx in (-1, 1):
        p, n = s.front(sx * x, z)
        if FACE == "laugh":
            tear(s, sx * (x + r * 1.35), z - r * 0.35, 0.026)
        if pose == "love":
            s.bare.append((p, r * 1.25))
            add(s.o, heart(p + np.array([0, -0.012, 0]), r * 1.3), bit("heart", "#ff2d55", 0.12, coat=1.0, glow=0.25))
            continue
        if pose in ("angry", "shock"):
            # Brows drawn together and down over the eyes, or flying up.
            lift = (lambda k: 1.12 + 0.52 * k) if pose == "angry" else (lambda k: 1.85 - 0.3 * k * k)
            # On a small head a raised brow would float off the top, so it settles just below the edge.
            up = 1.0
            while any(s.tree.ray_cast(Vector((sx * (x + k * r * 1.05), -4, z + r * lift(k) * up + 0.02)), Vector((0, 1, 0)))[0] is None for k in np.linspace(-1, 0.95, 9)):
                up -= 0.04
            brow = [s.front(sx * (x + k * r * 1.05), z + r * lift(k) * up, 0.016)[0] for k in np.linspace(-1, 0.95, 9)]
            for q in brow[1::3]:
                s.bare.append((q, r * 0.42))
            add(s.o, tube(brow, [0.012] + [0.02 if pose == "angry" else 0.014] * 7 + [0.009], 8), bit("brow", "#3a1f16", 0.6))
        if pose == "win":
            s.bare.append((p, r * 1.0))
            arc = []
            for a in np.linspace(-1.12, 1.12, 13):
                q, _ = s.front(sx * x + math.sin(a) * r * 1.0, z + (math.cos(a) - 0.62) * r * 0.95, 0.008)
                arc.append(q)
            add(s.o, tube(arc, [0.012] + [0.019] * 11 + [0.012], 8), bit("eye", "#120a08", 0.05, coat=1.0))
            continue
        if pose == "lose":
            brow = [s.front(sx * (x + k * r * 0.95), z + r * (1.62 - 0.5 * k), 0.012)[0] for k in np.linspace(-1, 0.9, 9)]
            s.bare.append((brow[4], r * 0.6))
            add(s.o, tube(brow, [0.008] + [0.014] * 7 + [0.007], 8), bit("brow", "#3a1f16", 0.6))
            tear(s, sx * (x + r * 0.45), z - r * 1.55, 0.026)
        c = p + np.array([0, 0.3 * r, 0])
        s.bare.append((p, r * 1.05))
        add(s.o, ball(c, (r, r * 0.8, r * squash)), bit("eye", "#120a08", 0.05, coat=1.0))
        add(s.o, ball(c + np.array([0.3 * r, -0.72 * r, 0.42 * r]), r * 0.27), bit("spark", "#ffffff", 0.3, glow=2.2))
        add(s.o, ball(c + np.array([-0.32 * r, -0.72 * r, -0.4 * r]), r * 0.13), bit("spark", "#ffffff"))


def frown(s, z, w, x=0.0):
    p, _ = s.front(x, z)
    s.bare.append((p, w * 1.1))
    arc = [s.front(x + math.sin(a) * w, z + (math.cos(a) - 1) * w * 0.75, 0.004)[0] for a in np.linspace(-1.15, 1.15, 13)]
    add(s.o, tube(arc, [0.006] + [0.0115] * 11 + [0.006], 8), bit("mouth", "#5b1520", 0.45))


def smile(s, x, z, w, h, tongue=True):
    p, _ = s.front(x, z)
    s.bare.append((p, w * 1.0))
    add(s.o, ball(p + np.array([0, 0.012, 0]), (w, 0.03, h)), bit("mouth", "#5b1520", 0.45))
    if tongue:
        add(s.o, ball(p + np.array([0, -0.004, -h * 0.42]), (w * 0.66, 0.03, h * 0.5)), bit("tongue", "#f2788a", 0.35, sss=0.3))


# ------------------------------------------------------------------ the crew
def corgi(pose="hello"):
    parts = [
        ball((0, 0.02, 0.36), (0.31, 0.27, 0.40)),
        ball((0, -0.08, 0.50), (0.24, 0.22, 0.26)),
        ball((0, -0.03, 1.00), (0.37, 0.32, 0.31)),
        ball((-0.17, -0.15, 0.91), (0.19, 0.18, 0.16)),
        ball((0.17, -0.15, 0.91), (0.19, 0.18, 0.16)),
        ball((0, -0.31, 0.90), (0.155, 0.18, 0.115)),
    ]
    for s in (-1, 1):
        if pose == "lose":  # ears down
            parts += [ball((s * 0.33, 0.0, 1.20), (0.105, 0.055, 0.19), (0, s * 72, 0)), ball((s * 0.46, 0.0, 1.14), (0.055, 0.04, 0.11), (0, s * 98, 0))]
        else:
            parts += [ball((s * 0.245, 0.0, 1.30), (0.115, 0.055, 0.20), (0, s * 14, 0)), ball((s * 0.285, 0.0, 1.43), (0.06, 0.04, 0.11), (0, s * 14, 0))]
    parts += arms(pose, 0.25)
    c = paint(
        "#e58a2f",
        ("#fff6e8", blob(0, 0.86, 0.27, 0.17, -0.1)),
        ("#fff6e8", blob(0, 1.12, 0.055, 0.22, -0.1, 0.4)),
        ("#fff6e8", blob(0, 0.45, 0.2, 0.34, -0.08)),
        ("#fff6e8", paws(pose)),
        ("#f3a9a0", lambda x, y, z: blob(0.262, 1.33, 0.06, 0.13, 0.0)(np.abs(x), y, z) * (pose != "lose")),
    )
    s = Skin(parts, c, tinted("corgi skin"))
    eyes(s, 0.158, 1.04, 0.074, pose=pose)
    p, _ = s.front(0, 0.955)
    s.bare.append((p, 0.06))
    add(s.o, ball(p + np.array([0, -0.005, 0.0]), (0.062, 0.05, 0.045)), bit("nose", "#1a1110", 0.18, coat=0.8))
    if mouth(s, 0, 0.835, 0.1, 0.078):
        pass
    elif pose == "lose":
        frown(s, 0.835, 0.062)
    else:
        smile(s, 0, 0.83, *((0.12, 0.092) if pose == "win" else (0.095, 0.072)))
    # A red scarf, its end blown back by the wind.
    ring = [(math.cos(a) * 0.285, math.sin(a) * 0.25 - 0.05, 0.735 + 0.02 * math.sin(a * 2)) for a in np.linspace(0, math.tau, 25)]
    red = surface("scarf", "#d9262e", "#b81c26", 30, 0.85, 0.01, 90)
    add(s.o, tube(ring, [0.062] * 25, 12), red)
    add(s.o, tube([(-0.2, -0.22, 0.73), (-0.36, -0.2, 0.70), (-0.52, -0.1, 0.76), (-0.68, -0.06, 0.70)], [0.05, 0.06, 0.055, 0.04], 10), red)
    if pose == "win":
        crown(s.o, 1.255, 0.165)
    s.fur(tinted("corgi fur", 0.55, 0, fur=True), 230000, lambda p: 0.046 * (1 - 0.55 * (1 - smooth(p[:, 1], -0.36, -0.2))) * np.where(p[:, 2] > 1.2, 0.6, 1))
    return s.o


def cat(pose="hello"):
    parts = [
        ball((0, 0.02, 0.36), (0.28, 0.25, 0.40)),
        ball((0, -0.03, 0.99), (0.37, 0.31, 0.30)),
        ball((-0.15, -0.18, 0.90), (0.17, 0.15, 0.13)),
        ball((0.15, -0.18, 0.90), (0.17, 0.15, 0.13)),
        ball((0, -0.29, 0.90), (0.12, 0.09, 0.08)),
    ]
    for s in (-1, 1):
        for k in range(6):
            t = k / 5
            wide = (0.125 * (1 - t) + 0.018, 0.06 * (1 - t) + 0.018, 0.06)
            # A sad cat's ears go flat to the sides.
            parts.append(ball((s * (0.25 + 0.24 * t), 0.02, 1.15 + 0.04 * t), wide, (0, s * 66, 0), 14) if pose == "lose" else ball((s * (0.215 + 0.075 * t), 0.0, 1.17 + 0.25 * t), wide, (0, s * 12, 0), 14))
    if pose == "hello":
        parts += limb([(-0.24, -0.08, 0.58), (-0.26, -0.30, 0.50), (-0.23, -0.44, 0.52)], [0.11, 0.095, 0.09])
        # The other paw waves hello.
        parts += limb([(0.24, -0.06, 0.60), (0.44, -0.16, 0.72), (0.52, -0.22, 0.98), (0.51, -0.24, 1.10)], [0.11, 0.095, 0.09, 0.105])
    else:
        parts += arms(pose, 0.24, r=0.11)
    stripe = lambda x, y, z: smooth(np.sin(z * 34 + np.abs(x) * 9), 0.35, 0.75) * smooth(np.abs(x) + y * 0.6, 0.16, 0.24) * (z < 1.16)
    c = paint(
        "#f7b52c",
        ("#d98514", stripe),
        ("#d98514", lambda x, y, z: smooth(np.cos(x * 58), 0.45, 0.8) * (np.abs(x) < 0.16) * smooth(z, 1.10, 1.15) * (1 - smooth(y, 0.0, 0.12))),
        ("#fffaf0", blob(0, 0.875, 0.22, 0.12, -0.1)),
        ("#fffaf0", blob(0, 0.42, 0.18, 0.32, -0.08)),
        ("#fffaf0", paws(pose)),
        ("#ffd5cd", blob(0.51, 1.10, 0.055, 0.06, -0.2)),
        ("#f59d98", lambda x, y, z: blob(0.25, 1.26, 0.07, 0.1, 0.0)(np.abs(x), y, z) * (pose != "lose")),
    )
    s = Skin(parts, c, tinted("cat skin"))
    eyes(s, 0.155, 1.02, 0.076, 1.2, pose)
    p, _ = s.front(0, 0.935)
    s.bare.append((p, 0.035))
    add(s.o, ball(p, (0.036, 0.03, 0.026)), bit("pink nose", "#ef7f86", 0.3, coat=0.5))
    if mouth(s, 0, 0.848, 0.074, 0.062):
        pass
    elif pose == "lose":
        frown(s, 0.868, 0.045)
    else:
        smile(s, 0, 0.853 if pose == "hello" else 0.84, *((0.092, 0.078) if pose == "win" else (0.062, 0.052)))
    for sx in (-1, 1):
        for k in (-1, 0, 1):
            q, _ = s.front(sx * 0.17, 0.90 + k * 0.022)
            e = q + np.array([sx * 0.27, -0.06, k * 0.06 + 0.01])
            add(s.o, tube([q, (q + e) / 2 + np.array([0, -0.02, 0.015]), e], [0.004, 0.0035, 0.0015], 5), bit("whisker", "#ffffff", 0.4))
    if pose == "win":
        crown(s.o, 1.225, 0.16)
    s.fur(tinted("cat fur", 0.55, 0, fur=True), 210000, lambda p: 0.038 * (1 - 0.5 * (1 - smooth(p[:, 1], -0.34, -0.2))) * np.where(p[:, 2] > 1.2, 0.55, 1))
    return s.o


def penguin(pose="hello"):
    parts = [
        ball((0, 0.0, 0.42), (0.36, 0.32, 0.46)),
        ball((0, -0.02, 0.98), (0.335, 0.30, 0.29)),
        ball((0, 0.0, 0.74), (0.30, 0.27, 0.2)),
    ]
    if pose == "win":
        parts += [ball((s * 0.47, -0.10, 0.86), (0.06, 0.13, 0.28), (8, s * 42, 0)) for s in (-1, 1)]
    elif pose == "lose":
        parts += [ball((s * 0.365, -0.08, 0.50), (0.06, 0.13, 0.28), (10, s * -8, 0)) for s in (-1, 1)]
    else:
        parts += [ball((-0.38, -0.10, 0.55), (0.06, 0.13, 0.27), (12, 24, 0)), ball((0.42, -0.10, 0.62), (0.06, 0.13, 0.27), (10, -46, 0))]
    c = paint(
        "#22304f",
        ("#ffffff", both(blob(0.115, 1.0, 0.165, 0.185, -0.02, 0.12))),
        ("#ffffff", blob(0, 0.42, 0.265, 0.40, -0.04, 0.12)),
        ("#ffb9b0", both(blob(0.21, 0.905, 0.05, 0.035, -0.05, 0.5))),
        ("#ffcf5a", blob(0, 0.735, 0.17, 0.05, -0.05, 0.6)),
    )
    s = Skin(parts, c, tinted("penguin skin"))
    eyes(s, 0.135, 1.035, 0.068, 1.15, pose)
    p, _ = s.front(0, 0.95)
    s.bare.append((p, 0.09))
    beak = bit("beak", "#ff9a1f", 0.3, coat=0.4, sss=0.2)
    add(s.o, ball(p + np.array([0, -0.03, 0.012]), (0.095, 0.12, 0.036)), beak)
    low = 0.035 if pose == "win" or FACE in GLEE or FACE == "shock" else 0.0  # beak open in a cheer
    add(s.o, ball(p + np.array([0, -0.02, -0.03 - low]), (0.07, 0.085, 0.028)), bit("beak low", "#e87c10", 0.35))
    if low:
        add(s.o, ball(p + np.array([0, -0.012, -0.022]), (0.066, 0.07, 0.036)), bit("mouth", "#5b1520", 0.45))
    down = tinted("penguin down", 0.5, 0, fur=True)
    if pose == "win":
        crown(s.o, 1.215, 0.165)
        s.fur(down, 210000, lambda p: np.full(len(p), 0.024))
        return s.o
    # Captain's cap; it slips when things go badly.
    felt = surface("cap", "#fbfaf5", "#efece2", 12, 0.8, 0.004, 80)
    navy = bit("cap band", "#1b2a52", 0.55)
    gold = bit("badge", "#ffc62e", 0.25, metal=0.9)
    tilt = -13 if pose == "lose" else 7
    cap = bpy.data.objects.new("cap", None)
    bpy.context.collection.objects.link(cap)
    cap.parent, cap.location, cap.rotation_euler = s.o, (0.02, -0.03, 1.2), (math.radians(8), math.radians(tilt), 0)
    add(cap, lathe([(0.235, 0), (0.245, 0.03), (0.245, 0.09)], 40, False), navy)
    add(cap, lathe([(0.24, 0.085), (0.31, 0.15), (0.32, 0.185), (0.28, 0.215), (0.12, 0.235), (1e-3, 0.24)], 40, False), felt)
    v, f = lathe([(1e-3, 0.0), (0.2, 0.0), (0.285, -0.022), (0.29, -0.014), (0.2, 0.014), (1e-3, 0.014)], 40, False)
    v[:, 1] = v[:, 1] * 0.75 - 0.16
    add(cap, (v, f), bit("peak", "#101a36", 0.15, coat=1.0))
    add(cap, tube([(math.cos(a) * 0.25, math.sin(a) * 0.25, 0.03) for a in np.linspace(math.pi * 1.15, math.pi * 1.85, 16)], [0.011] * 16, 8), gold)
    add(cap, ball((0, -0.255, 0.085), (0.045, 0.02, 0.045)), gold)
    s.fur(down, 210000, lambda p: np.full(len(p), 0.024))
    return s.o


def turtle(pose="hello"):
    parts = [
        ball((0, 0.0, 0.40), (0.30, 0.24, 0.40)),
        ball((0, -0.06, 0.74), (0.17, 0.16, 0.18)),
        ball((0, -0.12, 1.02), (0.325, 0.30, 0.27)),
        ball((0, -0.25, 0.94), (0.25, 0.2, 0.15)),
    ]
    if pose == "hello":
        for s in (-1, 1):
            parts += limb([(s * 0.24, -0.08, 0.56), (s * 0.33, -0.28, 0.50), (s * 0.29, -0.44, 0.53)], [0.115, 0.1, 0.1])
    else:
        parts += arms(pose, 0.27, r=0.115)
    spots = lambda x, y, z: smooth(np.sin(x * 31 + 1) * np.sin(y * 29) * np.sin(z * 33), 0.42, 0.6) * smooth(z, 0.95, 1.1)
    c = paint("#6cbf45", ("#3f8f33", spots), ("#c9e67f", blob(0, 0.86, 0.22, 0.08, -0.1, 0.5)), ("#f5e3a4", blob(0, 0.40, 0.235, 0.33, -0.1, 0.12)), ("#f59a7e", both(blob(0.235, 0.955, 0.05, 0.035, -0.05, 0.5))))
    s = Skin(parts, c, tinted("turtle skin", 0.42, 0.2, 0.15, bump=0.004))
    eyes(s, 0.15, 1.075, 0.076, 1.15, pose)
    grin = mouth(s, 0, 0.905, 0.095, 0.066)
    if pose == "win":
        smile(s, 0, 0.895, 0.115, 0.078)
        crown(s.o, 1.225, 0.165, -0.1)
    elif pose == "lose" and not grin:
        frown(s, 0.925, 0.085)
    w = [(math.sin(a) * 0.14, 0, -math.cos(a) * 0.055) for a in np.linspace(-1.15, 1.15, 13)]
    if pose == "hello" and not grin:
        add(s.o, tube([s.front(x, 0.955 + z, 0.0)[0] for x, _, z in w], [0.006] + [0.0095] * 11 + [0.006], 8), bit("mouth", "#5b1520", 0.45))
    for sx in (-1, 1):
        q, _ = s.front(sx * 0.03, 1.0)
        add(s.o, ball(q, (0.009, 0.006, 0.012)), bit("nostril", "#2f6b26", 0.6))
    # Shell: raised plates with a pale rim.
    m, t = nodes("shell")
    tc = N(t, "TexCoord")
    vo = N(t, "TexVoronoi", feature="DISTANCE_TO_EDGE", inp={"Scale": 5.2, "Randomness": 0.35})
    link(t, tc.outputs["Object"], vo.inputs["Vector"])
    ramp = N(t, "ValToRGB")
    e = ramp.color_ramp.elements
    e[0].position, e[0].color, e[1].position, e[1].color = 0.02, lin("#5a3716"), 0.12, lin("#b8752c")
    link(t, vo.outputs[0], ramp.inputs[0])
    b = N(t, "Bump", inp={"Strength": 0.8, "Distance": 0.03})
    link(t, vo.outputs[0], b.inputs["Height"])
    pr = N(t, "BsdfPrincipled", inp={"Roughness": 0.35, "Coat Weight": 0.4})
    link(t, ramp.outputs[0], pr.inputs["Base Color"])
    link(t, b.outputs[0], pr.inputs["Normal"])
    link(t, pr.outputs[0], N(t, "OutputMaterial").inputs[0])
    add(s.o, ball((0, 0.15, 0.46), (0.43, 0.27, 0.47), n=48), m)
    # Swept lying flat and then stood up: a tube along a vertical ring would twist where it runs straight up.
    v, f = tube([(math.cos(a) * 0.425, math.sin(a) * 0.465, 0) for a in np.linspace(0, math.tau, 49)], [0.052] * 49, 12)
    add(s.o, (np.stack([v[:, 0], 0.04 - v[:, 2], 0.46 + v[:, 1]], 1), f), bit("rim", "#f0cf7a", 0.45, coat=0.3))
    return s.o


# ------------------------------------------------------------------ the boat: bow toward +x, waterline at z = 0
LENGTH, BEAM, STRAKES = 2.55, 0.86, 7


def hull_point(u, v, out=0.0):
    """u -1 stern .. 1 bow, v 0 keel .. 1 rim, for the +y side."""
    w = BEAM * (1 - abs(u) ** (2.6 if u > 0 else 5.5) * (1 if u > 0 else 0.42)) ** 0.75
    top = 0.60 + 0.42 * max(u, 0) ** 2.2 + 0.16 * max(-u, 0) ** 2
    low = -0.34 + (0.5 * u**4 if u > 0 else 0.12 * u**4)
    a = v * math.pi / 2
    return (u * LENGTH + (0.32 * v * u**3 if u > 0 else -0.12 * v * abs(u) ** 3), max(w, 0.02) * math.sin(a) ** 0.62 * (0.86 + 0.14 * v) + out, low + (top - low) * (1 - math.cos(a)) ** 0.9)


def boat():
    root = bpy.data.objects.new("boat", None)
    bpy.context.collection.objects.link(root)
    wood = surface("planks", "#a9682f", "#7c4519", 2.2, 0.42, 0.012, 9, stretch=(0.35, 3, 5), coat=0.35)
    pale = surface("inner wood", "#c98c4d", "#a5672f", 2.6, 0.5, 0.01, 9, stretch=(0.35, 3, 5))
    teal = surface("paint", "#1f9c94", "#17837e", 3, 0.32, 0.006, 12, stretch=(0.4, 3, 4), coat=0.5)
    cream = surface("cream paint", "#fff3d6", "#f3dfb4", 3, 0.35, 0.006, 12, stretch=(0.4, 3, 4), coat=0.4)
    gold = plain("brass", "#ffbe3b", 0.22, metal=1.0)
    us = np.linspace(-1, 1, 61)
    for k in range(STRAKES):
        # Lapped planks: each stands proud of the one below.
        v0, v1 = 0.06 + 0.94 * k / STRAKES, 0.06 + 0.94 * (k + 1) / STRAKES
        for side in (-1, 1):
            v, f = [], []
            for u in us:
                fade = 1 - smooth(abs(u), 0.93, 1.0)
                for vv, out in ((v0, 0.045), (v1, 0.018), (v1, -0.03), (v0, -0.01)):
                    x, y, z = hull_point(u, vv, out * fade)
                    v.append((x, y * side, z - (0.012 if vv == v0 else 0)))
            for i in range(len(us) - 1):
                for q in range(4):
                    a, b = i * 4 + q, i * 4 + (q + 1) % 4
                    f.append((a, b, b + 4, a + 4) if side > 0 else (a, a + 4, b + 4, b))
            o = add(root, (np.array(v), f), teal if k == STRAKES - 1 else cream if k == STRAKES - 2 else wood, False)
            bv = o.modifiers.new("b", "BEVEL")
            bv.width, bv.segments = 0.008, 2
    # Transom, rim, stem and keel.
    st = [hull_point(-1, v) for v in np.linspace(0.02, 1, 14)]
    ring = [(x, y, z) for x, y, z in st] + [(x, -y, z) for x, y, z in reversed(st)]
    add(root, (np.array(ring), [tuple(range(len(ring)))]), teal, False)
    for side in (-1, 1):
        add(root, tube([(p[0], p[1] * side, p[2] + 0.02) for p in (hull_point(u, 1, 0.0) for u in us)], [0.052] * 61, 12), pale)
        add(root, tube([(p[0], p[1] * side, p[2]) for p in (hull_point(u, 1 - 1.0 / STRAKES, 0.05) for u in us[1:-2])], [0.017] * 58, 8), gold)
    add(root, tube([(p[0], p[1] * -1, p[2] + 0.02) for p in [hull_point(-1, 1)]] + [(p[0], p[1], p[2] + 0.02) for p in [hull_point(-1, 1)]], [0.055, 0.055], 12), pale)
    stem = [hull_point(1, v) for v in np.linspace(0.02, 1, 12)]
    add(root, tube([(x + 0.03, 0, z) for x, _, z in stem] + [(stem[-1][0] + 0.07, 0, stem[-1][2] + 0.16)], [0.055] * 12 + [0.06], 12), wood)
    add(root, ball((stem[-1][0] + 0.075, 0, stem[-1][2] + 0.22), 0.085), gold)
    # Floor and benches.
    add(root, moved(box(LENGTH * 1.3, BEAM * 1.1, 0.05), (-0.1, 0, 0.1)), pale, False)
    # A rope along the side, hung from brass rings, and a life ring.
    rope = surface("rope", "#e9d3a2", "#c7a86d", 40, 0.9, 0.02, 60)
    hang = [-0.86, -0.52, -0.18, 0.16, 0.5, 0.8]
    for a, b in zip(hang, hang[1:]):
        line = []
        for t in np.linspace(0, 1, 13):
            p = hull_point(a + (b - a) * t, 0.955 - 0.13 * math.sin(math.pi * t), 0.085)
            line.append((p[0], -p[1], p[2]))
        add(root, tube(line, [0.021] * 13, 8), rope)
    for a in hang:
        p = hull_point(a, 0.955, 0.075)
        add(root, ball((p[0], -p[1], p[2]), 0.035), gold)
    # Pennant at the stern with the crown of the logo.
    x = -LENGTH - 0.02
    add(root, tube([(x, 0.0, 0.5), (x - 0.12, 0, 1.95)], [0.03, 0.02], 10), wood)
    add(root, ball((x - 0.125, 0, 1.98), 0.05), gold)
    v, f = [], []
    for i in range(25):
        t = i / 24
        h = 0.25 * (1 - t * 0.55)
        for q in range(5):
            v.append((x - 0.115 - t * 0.5, 0.10 * math.sin(t * 7.5) * t**0.6, 1.66 + (q / 2 - 1) * h + 0.05 * math.sin(t * 6)))
    for i in range(24):
        for q in range(4):
            f.append((i * 5 + q, i * 5 + q + 1, i * 5 + q + 6, i * 5 + q + 5))
    add(root, (np.array(v), f), surface("flag", "#ffc930", "#f5ad17", 6, 0.7, 0.004, 60))
    # The game's own cargo: a big ivory die.
    die = add(root, box(0.62, 0.62, 0.62, 0.002), plain("ivory", "#fffaf0", 0.25, coat=0.6, sss=0.1), False)
    b = die.modifiers.new("b", "BEVEL")
    b.width, b.segments = 0.1, 7
    die.data.shade_smooth()
    pip, red = plain("pip", "#1d2b4f", 0.3), plain("red pip", "#e3001b", 0.3)
    q = 0.165
    faces = {"front": [(-q, -q), (q, q), (0, 0), (-q, q), (q, -q)], "side": [(-q, -q), (0, 0), (q, q)], "top": [(-q, 0), (q, 0)]}
    for side, spots in faces.items():
        for a, c in spots:
            at, r = {"front": ((a, -0.31, 0.31 + c), (0.062, 0.012, 0.062)), "side": ((0.31, a, 0.31 + c), (0.012, 0.062, 0.062)), "top": ((a, c, 0.62), (0.062, 0.062, 0.012))}[side]
            add(die, ball(at, r), red if (a, c) == (0, 0) else pip)
    die.location, die.rotation_euler = (-1.98, -0.05, 0.42), (0, math.radians(-6), math.radians(24))
    return root


def crew(facing=0.0):
    """The boat with everyone aboard. `facing` turns the crew toward the camera (degrees)."""
    root = boat()
    seats = [(cat, -1.2, 0.02, -8, 1.0), (turtle, -0.36, 0.05, 2, 0.97), (penguin, 0.48, 0.0, 6, 1.06), (corgi, 1.32, -0.02, 16, 1.02)]
    for make, x, y, turn, k in seats:
        c = make()
        c.parent, c.location, c.scale = root, (x, y, 0.22), (k * 1.13,) * 3
        c.rotation_euler = (0, 0, math.radians(facing + turn))
    return root
