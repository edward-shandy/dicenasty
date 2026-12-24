"""Shared kit for the landmark renders: physically based sky, haze, procedural materials, plants and mesh helpers."""
import math
import os
import random
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "world"))
from lib import Noise, box, cyl, dome, hexc, ico, lathe, lerp, roof, rotz, smooth, tube  # noqa: E402,F401

R = random.Random(7)
HAZE = {"color": (0.62, 0.74, 0.9), "power": 0.9, "start": 100.0, "density": 0.0}


def reset(haze=None):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    HAZE.update(haze or {})
    R.seed(7)


# ------------------------------------------------------------------ materials
def nodes(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    return m, t


def link(t, a, b):
    t.links.new(a, b)


def N(t, kind, **kw):
    n = t.nodes.new("ShaderNode" + kind)
    for k, v in kw.items():
        if k == "inp":
            for i, x in v.items():
                n.inputs[i].default_value = x
        else:
            setattr(n, k, v)
    return n


def finish(t, shader):
    """Aerial perspective: distance fades every surface toward the horizon colour."""
    out = N(t, "OutputMaterial")
    if not HAZE["density"]:
        link(t, shader, out.inputs[0])
        return
    cam = N(t, "CameraData")
    sub = N(t, "Math", operation="SUBTRACT", inp={1: HAZE["start"]})
    mx = N(t, "Math", operation="MAXIMUM", inp={1: 0.0})
    mul = N(t, "Math", operation="MULTIPLY", inp={1: -HAZE["density"]})
    ex = N(t, "Math", operation="EXPONENT")
    inv = N(t, "Math", operation="SUBTRACT", inp={0: 1.0})
    link(t, cam.outputs["View Distance"], sub.inputs[0])
    link(t, sub.outputs[0], mx.inputs[0])
    link(t, mx.outputs[0], mul.inputs[0])
    link(t, mul.outputs[0], ex.inputs[0])
    link(t, ex.outputs[0], inv.inputs[1])
    em = N(t, "Emission", inp={0: (*HAZE["color"], 1), 1: HAZE["power"]})
    mix = N(t, "MixShader")
    link(t, inv.outputs[0], mix.inputs[0])
    link(t, shader, mix.inputs[1])
    link(t, em.outputs[0], mix.inputs[2])
    link(t, mix.outputs[0], out.inputs[0])


def lin(c):
    return (*hexc(c), 1) if isinstance(c, str) else (*c, 1)


def surface(name, a, b=None, scale=1.0, rough=0.7, bump=0.0, bscale=20.0, metal=0.0, spec=0.5, blocks=None, stretch=(1, 1, 1), dirt=None, coat=0.0):
    """Two-tone weathered surface. blocks=(width, height, mortar, dark) draws masonry on axis-aligned walls."""
    m, t = nodes(name)
    tc = N(t, "TexCoord")
    mp = N(t, "Mapping")
    mp.inputs["Scale"].default_value = stretch
    link(t, tc.outputs["Object"], mp.inputs[0])
    n1 = N(t, "TexNoise", inp={"Scale": scale, "Detail": 9.0, "Roughness": 0.62})
    link(t, mp.outputs[0], n1.inputs["Vector"])
    ramp = N(t, "ValToRGB")
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.34, 0.66
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = lin(a), lin(b or a)
    link(t, n1.outputs["Fac"], ramp.inputs[0])
    col = ramp.outputs[0]
    height = None
    p = N(t, "BsdfPrincipled", inp={"Roughness": rough, "Metallic": metal, "Specular IOR Level": spec, "Coat Weight": coat})
    if blocks:
        w, h, mortar, dark = blocks
        sep = N(t, "SeparateXYZ")
        add = N(t, "Math", operation="ADD")
        cmb = N(t, "CombineXYZ")
        link(t, tc.outputs["Object"], sep.inputs[0])
        link(t, sep.outputs[0], add.inputs[0])
        link(t, sep.outputs[1], add.inputs[1])
        link(t, add.outputs[0], cmb.inputs[0])
        link(t, sep.outputs[2], cmb.inputs[1])
        br = N(t, "TexBrick", inp={"Color1": (1, 1, 1, 1), "Color2": (0.86, 0.86, 0.86, 1), "Mortar": (dark, dark, dark, 1), "Scale": 1.0, "Mortar Size": mortar, "Brick Width": w, "Row Height": h, "Mortar Smooth": 0.3})
        link(t, cmb.outputs[0], br.inputs["Vector"])
        mx = N(t, "Mix", data_type="RGBA", blend_type="MULTIPLY")
        mx.inputs[0].default_value = 1
        link(t, col, mx.inputs[6])
        link(t, br.outputs[0], mx.inputs[7])
        col = mx.outputs[2]
    if dirt:  # streaks running down from ledges
        ms = N(t, "Mapping")
        ms.inputs["Scale"].default_value = (dirt[1], dirt[1], dirt[1] * 0.06)
        link(t, tc.outputs["Object"], ms.inputs[0])
        n3 = N(t, "TexNoise", inp={"Scale": 1.0, "Detail": 5.0})
        link(t, ms.outputs[0], n3.inputs["Vector"])
        r3 = N(t, "ValToRGB")
        r3.color_ramp.elements[0].position, r3.color_ramp.elements[1].position = 0.35, 0.62
        r3.color_ramp.elements[0].color, r3.color_ramp.elements[1].color = (dirt[0],) * 3 + (1,), (1, 1, 1, 1)
        link(t, n3.outputs["Fac"], r3.inputs[0])
        mx = N(t, "Mix", data_type="RGBA", blend_type="MULTIPLY")
        mx.inputs[0].default_value = 1
        link(t, col, mx.inputs[6])
        link(t, r3.outputs[0], mx.inputs[7])
        col = mx.outputs[2]
    link(t, col, p.inputs["Base Color"])
    if bump:
        n2 = N(t, "TexNoise", inp={"Scale": bscale, "Detail": 8.0, "Roughness": 0.65})
        link(t, mp.outputs[0], n2.inputs["Vector"])
        bp = N(t, "Bump", inp={"Strength": 0.6, "Distance": bump})
        link(t, n2.outputs["Fac"], bp.inputs["Height"])
        link(t, bp.outputs[0], p.inputs["Normal"])
    finish(t, p.outputs[0])
    return m


def foliage(name, a, b, scale=0.4, trans=0.45):
    """Leaves: diffuse in front, light glowing through from behind; tone varies per plant and per leaf."""
    m, t = nodes(name)
    info = N(t, "ObjectInfo")
    geo = N(t, "NewGeometry")
    add = N(t, "Math", operation="ADD")
    mul = N(t, "Math", operation="MULTIPLY", inp={1: 0.5})
    link(t, info.outputs["Random"], add.inputs[0])
    link(t, geo.outputs["Random Per Island"], add.inputs[1])
    link(t, add.outputs[0], mul.inputs[0])
    ramp = N(t, "ValToRGB")
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.15, 0.85
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = lin(a), lin(b)
    link(t, mul.outputs[0], ramp.inputs[0])
    p = N(t, "BsdfPrincipled", inp={"Roughness": 0.5, "Specular IOR Level": 0.35})
    link(t, ramp.outputs[0], p.inputs["Base Color"])
    tr = N(t, "BsdfTranslucent")
    br = N(t, "Mix", data_type="RGBA", blend_type="MULTIPLY")
    br.inputs[0].default_value = 1
    br.inputs[7].default_value = (1.5, 1.5, 0.9, 1)
    link(t, ramp.outputs[0], br.inputs[6])
    link(t, br.outputs[2], tr.inputs[0])
    mix = N(t, "MixShader", inp={0: trans})
    link(t, p.outputs[0], mix.inputs[1])
    link(t, tr.outputs[0], mix.inputs[2])
    finish(t, mix.outputs[0])
    return m


def water(name, deep="#1d4a5c", rough=0.04, bump=0.05, scale=1.0, stretch=(1, 1, 1), mirror=0.5):
    m, t = nodes(name)
    tc = N(t, "TexCoord")
    mp = N(t, "Mapping")
    mp.inputs["Scale"].default_value = stretch
    link(t, tc.outputs["Object"], mp.inputs[0])
    n = N(t, "TexNoise", inp={"Scale": scale, "Detail": 6.0, "Roughness": 0.55})
    link(t, mp.outputs[0], n.inputs["Vector"])
    bp = N(t, "Bump", inp={"Strength": 0.5, "Distance": bump})
    link(t, n.outputs["Fac"], bp.inputs["Height"])
    p = N(t, "BsdfPrincipled", inp={"Base Color": lin(deep), "Roughness": rough, "Specular IOR Level": mirror, "IOR": 1.33})
    link(t, bp.outputs[0], p.inputs["Normal"])
    finish(t, p.outputs[0])
    return m


def city(name, wall, glass="#33475a", w=3.2, h=3.6, gap=0.9, lit=0.0):
    """Facade with a window grid."""
    m, t = nodes(name)
    tc = N(t, "TexCoord")
    sep = N(t, "SeparateXYZ")
    add = N(t, "Math", operation="ADD")
    cmb = N(t, "CombineXYZ")
    link(t, tc.outputs["Object"], sep.inputs[0])
    link(t, sep.outputs[0], add.inputs[0])
    link(t, sep.outputs[1], add.inputs[1])
    link(t, add.outputs[0], cmb.inputs[0])
    link(t, sep.outputs[2], cmb.inputs[1])
    info = N(t, "ObjectInfo")
    br = N(t, "TexBrick", offset=0.0, inp={"Color1": lin(glass), "Color2": (*(hexc(glass) * 1.7), 1), "Mortar": lin(wall), "Scale": 1.0, "Mortar Size": gap / 2, "Brick Width": w, "Row Height": h})
    link(t, cmb.outputs[0], br.inputs["Vector"])
    p = N(t, "BsdfPrincipled", inp={"Roughness": 0.35, "Specular IOR Level": 0.5})
    link(t, br.outputs[0], p.inputs["Base Color"])
    finish(t, p.outputs[0])
    return m


# ------------------------------------------------------------------ meshes
def obj(mesh, mat, at=(0, 0, 0), rot=0.0, scale=1.0, smooth_=False, name="o"):
    v, f = mesh
    v = np.array(v, float) * scale
    if rot:
        v = rotz(v, rot)
    v = v + np.array(at, float)
    me = bpy.data.meshes.new(name)
    me.from_pydata(v.tolist(), [], [tuple(int(i) for i in q) for q in f])
    me.materials.append(mat)
    if smooth_:
        me.shade_smooth()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    return o


def join(parts):
    """Merges [(verts, faces), ...] into one mesh."""
    vs, fs, off = [], [], 0
    for v, f in parts:
        vs.append(np.array(v, float))
        fs += [tuple(int(i) + off for i in q) for q in f]
        off += len(v)
    return np.concatenate(vs), fs


def moved(mesh, at=(0, 0, 0), rot=0.0, scale=1.0):
    v = np.array(mesh[0], float) * scale
    return (rotz(v, rot) if rot else v) + np.array(at, float), mesh[1]


_BEAM = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (3, 2, 1, 0), (4, 5, 6, 7)]


def beam(p, q, w, d=None):
    p, q = np.array(p, float), np.array(q, float)
    a = q - p
    a /= np.linalg.norm(a) + 1e-9
    s = np.cross(a, [0, 0, 1.0]) if abs(a[2]) < 0.95 else np.cross(a, [0, 1.0, 0])
    s /= np.linalg.norm(s)
    u = np.cross(s, a)
    d = d or w
    c = [-s * w / 2 - u * d / 2, s * w / 2 - u * d / 2, s * w / 2 + u * d / 2, -s * w / 2 + u * d / 2]
    return np.array([p + k for k in c] + [q + k for k in c]), _BEAM


def plane(x0, y0, x1, y1, z=0.0, n=1):
    xs, ys = np.linspace(x0, x1, n + 1), np.linspace(y0, y1, n + 1)
    v = [(x, y, z) for x in xs for y in ys]
    f = [(i * (n + 1) + j, (i + 1) * (n + 1) + j, (i + 1) * (n + 1) + j + 1, i * (n + 1) + j + 1) for i in range(n) for j in range(n)]
    return np.array(v, float), f


def instance(src, at, rot=0.0, scale=1.0):
    o = bpy.data.objects.new(src.name, src.data)
    o.location = at
    o.rotation_euler = (0, 0, rot)
    o.scale = (scale,) * 3 if np.isscalar(scale) else scale
    bpy.context.collection.objects.link(o)
    return o


# ------------------------------------------------------------------ plants
def leaves(centres, normals, size, aspect=1.7):
    """One bent leaf (4 triangles) per centre."""
    n = len(centres)
    rng = np.random.default_rng(3)
    t = np.cross(normals, rng.normal(size=(n, 3)))
    t /= np.linalg.norm(t, axis=1)[:, None] + 1e-9
    u = np.cross(normals, t)
    s = size * (0.7 + rng.random(n) * 0.6)[:, None]
    tip, base = centres + t * s * aspect / 2, centres - t * s * aspect / 2
    l, r = centres - u * s / 2 + normals * s * 0.18, centres + u * s / 2 + normals * s * 0.18
    v = np.stack([base, r, tip, l], 1).reshape(-1, 3)
    f = [(i * 4, i * 4 + 1, i * 4 + 2) for i in range(n)] + [(i * 4, i * 4 + 2, i * 4 + 3) for i in range(n)]
    return v, f


def crown(blobs, count, size, seed=1, inner=0.55):
    """Leaves scattered through ellipsoids [(centre, radii), ...], denser toward the outside."""
    rng = np.random.default_rng(seed)
    vol = np.array([np.prod(r) ** (2 / 3) for _, r in blobs])
    pick = rng.choice(len(blobs), count, p=vol / vol.sum())
    d = rng.normal(size=(count, 3))
    d /= np.linalg.norm(d, axis=1)[:, None]
    q = inner + (1.12 - inner) * rng.random(count) ** 0.75
    c = np.array([b[0] for b in blobs])[pick]
    r = np.array([b[1] for b in blobs])[pick]
    pts = c + d * r * q[:, None]
    nn = d * 0.7 + rng.normal(size=(count, 3)) * 0.6 + np.array([0, 0, 0.35])
    nn /= np.linalg.norm(nn, axis=1)[:, None]
    return leaves(pts, nn, size)


def make_tree(leaf_mat, bark, height=12.0, spread=5.0, trunk=0.35, count=9000, leaf=0.32, seed=1, blobs=11, flat=0.62):
    count, leaf = int(count * 2.4), leaf * 0.72
    """Broadleaf tree with a branching trunk; returns a source object (hidden far below) for instancing."""
    rng = random.Random(seed)
    parts, bl = [], []
    top = height * (1 - flat * 0.5)
    parts.append(tube([(0, 0, -0.5), (0.1, 0, height * 0.25), (0, 0.15, height * 0.5), (0, 0, top)], [trunk, trunk * 0.75, trunk * 0.5, trunk * 0.12], 8))
    blobs = blobs * 2
    for i in range(blobs):
        a = i * 2.4 + rng.random() * 0.6
        q = spread * (0.2 + 0.62 * math.sqrt((i + 0.4) / blobs))
        z = height * (0.46 + 0.36 * (1 - (q / spread) ** 1.6) + rng.random() * 0.17)
        c = (math.cos(a) * q, math.sin(a) * q, z)
        rr = spread * (0.22 + rng.random() * 0.2)
        bl.append((c, (rr, rr, rr * 0.72)))
        parts.append(tube([(0, 0, height * (0.25 + 0.2 * rng.random())), (c[0] * 0.5, c[1] * 0.5, (z + height * 0.3) / 2), c], [trunk * 0.4, trunk * 0.25, trunk * 0.06], 5))
    o = obj(crown(bl, count, leaf, seed), leaf_mat, name=f"tree{seed}")
    tr = join(parts)
    base = len(o.data.vertices)
    me = o.data
    v = np.concatenate([np.array([x.co for x in me.vertices]), tr[0]])
    f = [tuple(p.vertices) for p in me.polygons] + [tuple(int(i) + base for i in q) for q in tr[1]]
    k = len(me.polygons)
    m2 = bpy.data.meshes.new(o.name)
    m2.from_pydata(v.tolist(), [], f)
    m2.materials.append(leaf_mat)
    m2.materials.append(bark)
    idx = np.zeros(len(f), int)
    idx[k:] = 1
    m2.polygons.foreach_set("material_index", idx)
    o.data = m2
    o.location = (0, 0, -5000)
    return o


def make_cypress(leaf_mat, height=8.0, width=1.1, count=6000, leaf=0.16, seed=4):
    bl = [((0, 0, height * (0.1 + 0.8 * i / 9)), (width * (0.55 + 0.45 * math.sin(math.pi * (0.25 + 0.68 * i / 9))),) * 2 + (height * 0.1,)) for i in range(10)]
    o = obj(crown(bl, count, leaf, seed, 0.6), leaf_mat, name="cypress")
    o.location = (0, 0, -5000)
    return o


def make_grass(mat, radius=2.5, count=5000, h=0.13, seed=2):
    rng = np.random.default_rng(seed)
    p = (rng.random((count, 2)) * 2 - 1) * radius
    a = rng.random(count) * 6.28
    lean = rng.normal(size=(count, 2)) * h * 0.45
    hh = h * (0.6 + rng.random(count) * 0.7)
    w = 0.006 + h * 0.02
    v = np.zeros((count, 3, 3))
    v[:, 0, 0], v[:, 0, 1] = p[:, 0] - np.cos(a) * w, p[:, 1] - np.sin(a) * w
    v[:, 1, 0], v[:, 1, 1] = p[:, 0] + np.cos(a) * w, p[:, 1] + np.sin(a) * w
    v[:, 2, 0], v[:, 2, 1], v[:, 2, 2] = p[:, 0] + lean[:, 0], p[:, 1] + lean[:, 1], hh
    o = obj((v.reshape(-1, 3), [(i * 3, i * 3 + 1, i * 3 + 2) for i in range(count)]), mat, name="grass")
    o.location = (0, 0, -5000)
    return o


# ------------------------------------------------------------------ light, camera, render
def sky(elevation=38, azimuth=-50, strength=0.1, clouds=0.5, cloud_scale=1.0, air=1.0, dust=0.6, seed=0.0, cloud_power=1.0, tint=None):
    """Physical sun and sky with a layer of fair-weather cloud. Azimuth 0 = behind the subject (+y)."""
    w = bpy.data.worlds.new("w")
    bpy.context.scene.world = w
    w.use_nodes = True
    t = w.node_tree
    t.nodes.clear()
    s = N(t, "TexSky", sky_type="MULTIPLE_SCATTERING", sun_disc=False)
    s.sun_elevation, s.sun_rotation = math.radians(elevation), math.radians(azimuth)
    s.air_density, s.aerosol_density = air, dust
    bg = N(t, "Background", inp={1: strength})
    link(t, s.outputs[0], bg.inputs[0])
    final = bg.outputs[0]
    if clouds:
        tc = N(t, "TexCoord")
        sep = N(t, "SeparateXYZ")
        link(t, tc.outputs["Generated"], sep.inputs[0])
        z = N(t, "Math", operation="ADD", inp={1: 0.16})
        mx = N(t, "Math", operation="MAXIMUM", inp={1: 0.02})
        link(t, sep.outputs[2], mx.inputs[0])
        link(t, mx.outputs[0], z.inputs[0])
        dx, dy = N(t, "Math", operation="DIVIDE"), N(t, "Math", operation="DIVIDE")
        cmb = N(t, "CombineXYZ", inp={2: seed})
        for i, d in ((0, dx), (1, dy)):
            link(t, sep.outputs[i], d.inputs[0])
            link(t, z.outputs[0], d.inputs[1])
            link(t, d.outputs[0], cmb.inputs[i])
        n1 = N(t, "TexNoise", inp={"Scale": 1.5 * cloud_scale, "Detail": 12.0, "Roughness": 0.56, "Distortion": 0.25})
        link(t, cmb.outputs[0], n1.inputs["Vector"])
        # The same field sampled a little toward the sun gives lit and shaded sides.
        off = N(t, "VectorMath", operation="ADD")
        off.inputs[1].default_value = (math.sin(math.radians(azimuth)) * 0.1 / cloud_scale, math.cos(math.radians(azimuth)) * 0.1 / cloud_scale, 0.04)
        link(t, cmb.outputs[0], off.inputs[0])
        n2 = N(t, "TexNoise", inp={"Scale": 1.5 * cloud_scale, "Detail": 7.0, "Roughness": 0.5, "Distortion": 0.25})
        link(t, off.outputs[0], n2.inputs["Vector"])
        cov = N(t, "MapRange", inp={1: 0.62 - clouds * 0.16, 2: 0.76 - clouds * 0.12, 3: 0.0, 4: 1.0})
        cov.interpolation_type = "SMOOTHSTEP"
        link(t, n1.outputs["Fac"], cov.inputs[0])
        d = N(t, "Math", operation="SUBTRACT")
        link(t, n1.outputs["Fac"], d.inputs[0])
        link(t, n2.outputs["Fac"], d.inputs[1])
        sh = N(t, "MapRange", inp={1: -0.1, 2: 0.09, 3: 0.0, 4: 1.0})
        link(t, d.outputs[0], sh.inputs[0])
        ramp = N(t, "ValToRGB")
        ramp.color_ramp.elements[0].color = (0.5, 0.58, 0.7, 1)
        ramp.color_ramp.elements[1].color = (*(tint or (1.0, 0.97, 0.93)), 1)
        link(t, sh.outputs[0], ramp.inputs[0])
        cl = N(t, "Background", inp={1: cloud_power})
        link(t, ramp.outputs[0], cl.inputs[0])
        fade = N(t, "MapRange", inp={1: 0.01, 2: 0.12, 3: 0.0, 4: 0.95})
        link(t, sep.outputs[2], fade.inputs[0])
        fac = N(t, "Math", operation="MULTIPLY")
        link(t, cov.outputs[0], fac.inputs[0])
        link(t, fade.outputs[0], fac.inputs[1])
        mix = N(t, "MixShader")
        link(t, fac.outputs[0], mix.inputs[0])
        link(t, bg.outputs[0], mix.inputs[1])
        link(t, cl.outputs[0], mix.inputs[2])
        final = mix.outputs[0]
    out = N(t, "OutputWorld")
    link(t, final, out.inputs[0])


def sun(elevation=38, azimuth=-50, power=4.0, color=(1, 0.93, 0.82), size=0.9):
    l = bpy.data.lights.new("sun", "SUN")
    l.energy, l.color, l.angle = power, color, math.radians(size)
    o = bpy.data.objects.new("sun", l)
    e, a = math.radians(elevation), math.radians(azimuth)
    d = Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)))
    o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    bpy.context.collection.objects.link(o)


def camera(at, look, lens=50, shift=(0, 0), dof=None):
    c = bpy.data.cameras.new("cam")
    c.lens, c.clip_end, c.clip_start = lens, 200000, 0.05
    c.shift_x, c.shift_y = shift
    o = bpy.data.objects.new("cam", c)
    o.location = at
    o.rotation_euler = (Vector(look) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    if dof:
        c.dof.use_dof, c.dof.focus_distance, c.dof.aperture_fstop = True, dof[0], dof[1]
    bpy.context.collection.objects.link(o)
    bpy.context.scene.camera = o


def render(path, w=1120, h=440, samples=96, exposure=0.0, look="AgX - Punchy", saturation=1.12):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    pr = bpy.context.preferences.addons["cycles"].preferences
    try:
        pr.compute_device_type = "METAL"
        pr.get_devices()
        for d in pr.devices:
            d.use = d.type == "METAL"
        s.cycles.device = "GPU"
    except TypeError:  # no Mac: the processor does it, only slower
        s.cycles.device = "CPU"
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.cycles.adaptive_threshold = 0.02
    s.cycles.max_bounces, s.cycles.diffuse_bounces, s.cycles.transmission_bounces = 6, 3, 4
    s.cycles.sample_clamp_indirect = 6
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100
    s.view_settings.view_transform = "AgX"
    s.view_settings.look = look
    s.view_settings.exposure = exposure
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA" if s.render.film_transparent else "RGB"
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
    grade(path)
    print("==", path)


def grade(path, contrast=1.24, sat=1.32, warm=0.035, pivot=0.5, lift=1.06):
    """Postcard grade: contrast around mid grey, richer colour, warm lights with cool shadows, soft bloom, vignette."""
    im = bpy.data.images.load(path)
    w, h = im.size
    a = np.empty(w * h * 4, "f")
    im.pixels.foreach_get(a)
    a = a.reshape(h, w, 4)
    c = a[..., :3] * lift
    g = c @ np.array([0.3, 0.59, 0.11])
    c = g[..., None] + (c - g[..., None]) * sat
    c = pivot + (c - pivot) * contrast
    t = np.clip(g, 0, 1)[..., None] - 0.45
    c = c + t * np.array([warm, warm * 0.25, -warm * 1.4])
    hot = np.clip(c - 0.8, 0, 1)
    for k in (2, 5, 9):
        hot = (hot + np.roll(hot, k, 0) + np.roll(hot, -k, 0) + np.roll(hot, k, 1) + np.roll(hot, -k, 1)) / 5
    c = c + hot * 0.35
    y, x = np.mgrid[0:h, 0:w]
    v = 1 - 0.16 * np.clip(((x / w - 0.5) ** 2 * 2.2 + (y / h - 0.5) ** 2 * 1.4), 0, 1)
    a[..., :3] = np.clip(c * v[..., None], 0, 1)
    out = bpy.data.images.new("g", w, h, alpha=True)
    out.pixels.foreach_set(a.ravel())
    out.filepath_raw, out.file_format = path, "PNG"
    out.save()
