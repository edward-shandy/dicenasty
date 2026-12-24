"""What the paintings behind the dice share: camera, light, water, materials that fade into the air, and the finish.

Every painting is 1400 x 700. The horizon lies at y 430 and the dice stand on the water around (930, 590), where
the shop draws them live; the left is dark for the words.
"""

import math
import os
import sys

import bpy
import numpy as np

W, H, HZ, CX, CY = 1400, 700, 430, 930, 590
FOCAL = W * 35 / 36  # pixels per metre at one metre
EYE = 1.7
rng = np.random.default_rng(7)


def at(px, py, d):
    """The point that shows at pixel (px, py), d metres away."""
    return ((px - W / 2) * d / FOCAL, d, EYE + (HZ - py) * d / FOCAL)


def frame(w, h, hz, focal):
    """Another shape of picture; call it before a scene takes these names over."""
    globals().update(W=w, H=h, HZ=hz, FOCAL=focal)


def lin(c, a=1.0):
    """'#rrggbb' to linear RGBA."""
    v = [int(c[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v) + (a,)


# ---------------------------------------------------------------- nodes


class N:
    """A thin hand on a node tree: n.add('ShaderNodeX', input=value or socket)."""

    def __init__(self, tree):
        self.t = tree
        tree.nodes.clear()

    def add(self, kind, _set=None, **inputs):
        node = self.t.nodes.new(kind if kind.startswith('ShaderNode') else 'ShaderNode' + kind)
        for k, v in (_set or {}).items():
            setattr(node, k, v)
        for k, v in inputs.items():
            key = int(k[1:]) if k[0] == '_' and k[1:].isdigit() else k.replace('_', ' ')
            self.put(node.inputs[key], v)
        return node

    def put(self, socket, v):
        if hasattr(v, 'outputs'):
            v = v.outputs[0]
        if isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, socket)
        else:
            socket.default_value = v

    def math(self, op, a, b=0.0, clamp=False):
        return self.add('Math', {'operation': op, 'use_clamp': clamp}, _0=a, _1=b)

    def ramp(self, fac, stops, ease='LINEAR'):
        r = self.add('ValToRGB', Fac=fac)
        e = r.color_ramp
        e.interpolation = ease
        while len(e.elements) < len(stops):
            e.elements.new(0.5)
        for el, (p, c) in zip(e.elements, stops):
            el.position = p
            el.color = lin(c) if isinstance(c, str) else c
        return r

    def mix(self, fac, a, b, how='MIX'):
        m = self.add('Mix', {'data_type': 'RGBA', 'blend_type': how})
        self.put(m.inputs[0], fac)
        self.put(m.inputs[6], a)
        self.put(m.inputs[7], b)
        return m.outputs[2]

    def noise(self, scale=1.0, detail=4.0, vec=None, **kw):
        n = self.add('TexNoise', Scale=scale, Detail=detail, **kw)
        if vec is not None:
            self.put(n.inputs['Vector'], vec)
        return n


AIR = {'color': '#6a4a9a', 'far': 260.0, 'low': 0.0}


def mat(name, color, rough=0.6, metal=0.0, glow=None, power=1.0, bump=None, thin=0.0, haze=1.0, spec=0.5):
    """color: '#hex', or f(n) giving a socket. glow: '#hex' or f(n). bump: f(n) giving a height socket. thin: light passing through."""
    m = bpy.data.materials.new(name)
    n = N(m.node_tree)
    col = color(n) if callable(color) else lin(color)
    if thin:
        a = n.add('BsdfDiffuse', Color=col)
        b = n.add('BsdfTranslucent', Color=col)
        s = n.add('MixShader', _0=thin, _1=a, _2=b)
    else:
        s = n.add('BsdfPrincipled', Base_Color=col, Roughness=rough, Metallic=metal, Specular_IOR_Level=spec)
        if bump:
            n.put(s.inputs['Normal'], n.add('Bump', Strength=0.5, Distance=0.05, Height=bump(n)))
    if glow:
        e = n.add('Emission', Color=glow(n) if callable(glow) else lin(glow), Strength=power)
        s = n.add('AddShader', _0=s, _1=e)
    if haze:
        d = n.math('DIVIDE', n.add('CameraData').outputs['View Distance'], AIR['far'] / haze)
        f = n.math('SUBTRACT', 1.0, n.math('EXPONENT', n.math('MULTIPLY', d, -1.0)), True)
        if AIR['low']:  # mist lies low
            z = n.add('SeparateXYZ', Vector=n.add('NewGeometry').outputs['Position']).outputs[2]
            f = n.math('MULTIPLY', f, n.math('ADD', 1.0, n.math('EXPONENT', n.math('DIVIDE', z, -AIR['low']))), True)
        s = n.add('MixShader', _0=f, _1=s, _2=n.add('Emission', Color=lin(AIR['color'])))
    n.add('OutputMaterial', Surface=s)
    return m


# ---------------------------------------------------------------- shapes


def mesh(name, verts, faces, material=None, smooth=True, mats=None, index=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(int(i) for i in f) for f in faces])
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    for m in mats or ([material] if material else []):
        me.materials.append(m)
    if index is not None:
        me.polygons.foreach_set('material_index', np.asarray(index, dtype=np.int32))
    if smooth:
        me.shade_smooth()
    me.update()
    return ob


def spins(n, tilt=math.pi):
    """n turns: any heading, leaning up to `tilt`."""
    a, b, c = rng.random(n) * 2 * math.pi, (rng.random(n) - 0.5) * 2 * tilt, (rng.random(n) - 0.5) * 2 * tilt
    ca, sa, cb, sb, cc, sc = np.cos(a), np.sin(a), np.cos(b), np.sin(b), np.cos(c), np.sin(c)
    o, i = np.zeros(n), np.ones(n)
    rz = np.stack([ca, -sa, o, sa, ca, o, o, o, i], 1).reshape(-1, 3, 3)
    rx = np.stack([i, o, o, o, cb, -sb, o, sb, cb], 1).reshape(-1, 3, 3)
    ry = np.stack([cc, o, sc, o, i, o, -sc, o, cc], 1).reshape(-1, 3, 3)
    return rz @ rx @ ry


def scatter(name, verts, faces, places, turns, sizes, mats, pick=None):
    """One mesh out of many copies of a small one."""
    v, f = np.asarray(verts, float), np.asarray(faces)
    k = len(places)
    out = np.einsum('nij,vj->nvi', turns, v) * np.asarray(sizes).reshape(-1, 1, 1) + np.asarray(places)[:, None, :]
    fs = (f[None] + (np.arange(k) * len(v))[:, None, None]).reshape(-1, f.shape[1])
    idx = None if pick is None else np.repeat(pick, len(f))
    return mesh(name, out.reshape(-1, 3), fs, mats=mats, index=idx)


def tube(points, radii, material, name='tube', sides=6):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = 1.0
    cu.bevel_resolution = sides // 2
    cu.use_fill_caps = True
    sp = cu.splines.new('POLY')
    sp.points.add(len(points) - 1)
    for p, xyz, r in zip(sp.points, points, radii):
        p.co = (*xyz, 1)
        p.radius = r
    sp.use_smooth = True
    ob = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(ob)
    cu.materials.append(material)
    return ob


def blob(place, size, material, rough=0.25, detail=4, freq=1.4, seed=0):
    """A rock."""
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=detail, radius=1, location=place)
    ob = bpy.context.object
    me = ob.data
    v = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', v)
    v = v.reshape(-1, 3)
    r = np.random.default_rng(seed)
    d = np.zeros(len(v))
    for o in range(5):
        for _ in range(4):
            k = r.normal(size=3) * freq * 1.9**o
            d += np.abs(np.sin(v @ k + r.random() * 6)) * 0.5 / 1.8**o / 2
    v = v * (1 + (d - d.mean())[:, None] * rough * 2.4) * np.asarray(size)
    me.vertices.foreach_set('co', v.ravel())
    me.materials.append(material)
    me.shade_smooth()
    me.update()
    return ob


def ridge(material, d, base, heights, x0=-200, x1=1600, depth=0.25, step=4, crag=0.0, seed=1):
    """A range of hills at d metres: heights(px) in pixels above `base`; it leans back, so light finds its slopes."""
    xs = np.arange(x0, x1, step)
    r = np.random.default_rng(seed)
    hs = np.maximum(-4, np.array([heights(x) for x in xs], float))
    rows = 26
    verts, faces = [], []
    ph = r.random((6, 3)) * 6
    for j in range(rows):
        t = j / (rows - 1)
        for i, x in enumerate(xs):
            c = sum(np.abs(np.sin(x * 0.012 * 1.9**o + ph[o, 0] + t * 3.1 * 1.7**o + ph[o, 1])) / 1.7**o for o in range(6))
            off = crag * (c - 1.6) * math.sin(math.pi * min(1, t * 1.02)) 
            X, Y, Z = at(x, base - hs[i] * t + off * 0.4, d * (1 + depth * t) + off * d * 0.004)
            verts.append((X, Y, Z))
    n = len(xs)
    for j in range(rows - 1):
        for i in range(n - 1):
            a = j * n + i
            faces.append((a, a + 1, a + n + 1, a + n))
    return mesh('ridge', verts, faces, material)


def towers(*t, power=2.4, rough=(3, 2)):
    """Separate hills, each (px, height, half width); flat in between."""
    def f(x):
        h = max(a * math.exp(-abs((x - c) / w) ** power) for c, a, w in t)
        return h - 3 + min(1, h / 24) * (rough[0] * math.sin(x * 0.21) + rough[1] * math.sin(x * 0.47))
    return f


def wavy(*parts):
    """Sum of sines, each (amplitude, wavelength in px, phase)."""
    return lambda x: sum(a * (0.5 + 0.5 * math.sin(x / l * 2 * math.pi + p)) for a, l, p in parts)


# ---------------------------------------------------------------- the stage


def begin():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type != 'CPU'
        sc.cycles.device = 'GPU'
    except TypeError:
        pass
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    cam.location = (0, 0, EYE)
    cam.rotation_euler = (math.pi / 2, 0, 0)
    cam.data.lens, cam.data.sensor_width, cam.data.sensor_fit = 36 * FOCAL / W, 36, 'HORIZONTAL'
    cam.data.shift_y = (HZ - H / 2) / W
    cam.data.clip_end = 5000
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = 22
    cam.data.dof.aperture_fstop = 1.6
    sc.camera = cam
    sc.view_settings.view_transform = 'Standard'
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 6
    sc.cycles.sample_clamp_indirect = 6
    sc.cycles.caustics_reflective = sc.cycles.caustics_refractive = False
    return sc


def sky(paint):
    """paint(n, px, py) gives the colour of the sky at that pixel; it is also what the water mirrors."""
    w = bpy.data.worlds.new('sky')
    bpy.context.scene.world = w
    n = N(w.node_tree)
    v = n.add('SeparateXYZ', Vector=n.add('TexCoord').outputs['Generated'])
    y = n.math('MAXIMUM', v.outputs[1], 0.05)
    px = n.math('ADD', n.math('MULTIPLY', n.math('DIVIDE', v.outputs[0], y), FOCAL), W / 2)
    py = n.math('SUBTRACT', HZ, n.math('MULTIPLY', n.math('DIVIDE', n.math('ABSOLUTE', v.outputs[2]), y), FOCAL))
    n.add('OutputWorld', Surface=n.add('Background', Color=paint(n, px, py), Strength=1.0))


def clouds(n, px, py, scale=0.004, flat=2.6, cover=0.5, soft=0.18, seed=0.0, detail=9.0):
    """How much cloud there is, and how much of its upper side, the bright one: two sockets."""
    def layer(dy):
        c = n.add('CombineXYZ', X=n.math('MULTIPLY', px, scale), Y=n.math('MULTIPLY', n.math('ADD', py, dy), scale * flat), Z=seed)
        return n.noise(1.0, detail, c, Roughness=0.56, Distortion=0.25).outputs[0]
    a, b = layer(0.0), layer(-14.0)
    amount = n.math('DIVIDE', n.math('SUBTRACT', a, cover), soft, True)
    top = n.math('ADD', n.math('MULTIPLY', n.math('SUBTRACT', a, b), 7.0), 0.45, True)
    return amount, top


def sun(color, power, toward, soft=0.02):
    """toward: where the light comes from."""
    from mathutils import Vector

    l = bpy.data.lights.new('sun', 'SUN')
    l.color, l.energy, l.angle = lin(color)[:3], power, soft
    ob = bpy.data.objects.new('sun', l)
    ob.rotation_euler = Vector(toward).to_track_quat('Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(ob)


def lamp(color, power, place, size=0.3):
    l = bpy.data.lights.new('lamp', 'POINT')
    l.color, l.energy, l.shadow_soft_size = lin(color)[:3], power, size
    ob = bpy.data.objects.new('lamp', l)
    ob.location = place
    ob.visible_glossy = False  # what shines is the lantern, not the lamp in it
    bpy.context.scene.collection.objects.link(ob)


def water(deep, chop=1.0, rough=0.04, tint=0.25, glow=None):
    """A calm surface to the horizon that mirrors what stands on it."""
    def bump(n):
        p = n.add('NewGeometry').outputs['Position']
        a = n.noise(1.0, 3.0, n.add('Mapping', Vector=p, Scale=(0.5, 1.7, 1)))
        b = n.noise(1.0, 2.0, n.add('Mapping', Vector=p, Scale=(2.2, 6.5, 1)))
        return n.math('ADD', a.outputs[0], n.math('MULTIPLY', b.outputs[0], 0.3))

    m = bpy.data.materials.new('water')
    n = N(m.node_tree)
    normal = n.add('Bump', Strength=0.22 * chop, Distance=0.12, Height=bump(n))
    g = n.add('BsdfGlossy', Color=(1, 1, 1, 1), Roughness=rough, Normal=normal)
    d = n.add('Emission', Color=lin(deep))
    f = n.add('Fresnel', IOR=1.33, Normal=normal)
    s = n.add('MixShader', _0=n.math('ADD', n.math('MULTIPLY', f, 1.0 - tint), 0.32, True), _1=d, _2=g)
    if glow:
        s = n.add('AddShader', _0=s, _1=glow(n))
    n.add('OutputMaterial', Surface=s)
    return mesh('water', [(-3000, 2, 0), (3000, 2, 0), (3000, 4500, 0), (-3000, 4500, 0)], [(0, 1, 2, 3)], m, False)


def podium(floor, trim, r=4.2):
    """A round stage under the dice, inlaid with rings."""
    d = EYE * FOCAL / (CY - HZ)
    x, y, _ = at(CX, CY, d)
    n = 160
    ring = lambda q, z: [(x + math.cos(i * 2 * math.pi / n) * q * r, y + math.sin(i * 2 * math.pi / n) * q * r, z) for i in range(n)]

    def band(q0, z0, q1, z1, m):
        mesh('podium', ring(q0, z0) + ring(q1, z1), [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], m, False)

    band(1.09, -0.2, 1.09, 0.05, trim)
    band(1.09, 0.05, 1.07, 0.06, trim)
    band(1.07, 0.06, 1.0, 0.06, floor)
    band(1.0, 0.06, 1.0, 0.14, trim)
    edges = (1.0, 0.975, 0.83, 0.805, 0.785, 0.775, 0.4, 0.385, 0.37, 0.362)
    for i, (q0, q1) in enumerate(zip(edges, edges[1:])):
        band(q0, 0.14, q1, 0.14, floor if i % 2 else trim)
    mesh('podium', ring(0.362, 0.14), [tuple(range(n))], floor, False)
    # Rays of inlay between the rings.
    for i in range(24):
        a, w = i * math.pi / 12, 0.02 if i % 2 else 0.045
        v = [(x + math.cos(a + d) * q * r, y + math.sin(a + d) * q * r, 0.143) for q, d in ((0.42, 0), (0.56, w), (0.74, 0), (0.56, -w))]
        mesh('inlay', v, [(0, 1, 2, 3)], trim, False)
    return x, y


# ---------------------------------------------------------------- the finish, in numpy


def blur(a, r):
    """A soft, round blur of any size."""
    f = np.minimum(1, np.abs(np.fft.fftfreq(a.shape[0] * 2)[:, None])), np.abs(np.fft.rfftfreq(a.shape[1] * 2)[None])
    g = np.exp(-2 * (math.pi * r) ** 2 * (f[0] ** 2 + f[1] ** 2))
    out = np.empty_like(a)
    for c in range(a.shape[2]):
        p = np.pad(a[..., c], ((0, a.shape[0]), (0, a.shape[1])), 'symmetric')
        out[..., c] = np.fft.irfft2(np.fft.rfft2(p) * g, p.shape)[: a.shape[0], : a.shape[1]]
    return np.clip(out, 0, 8)


def rgb(c):
    return np.array([int(c[i : i + 2], 16) / 255 for i in (1, 3, 5)])


class Finish:
    """The rendered picture in the colours of the screen, from the top down."""

    def __init__(self, path, k):
        im = bpy.data.images.load(path)
        a = np.empty(len(im.pixels), np.float32)
        im.pixels.foreach_get(a)
        self.a = a.reshape(im.size[1], im.size[0], 4)[::-1, :, :3].astype(float)
        h, w = self.a.shape[:2]
        self.k = k
        self.y, self.x = np.mgrid[0:h, 0:w] / k

    def add(self, light, col):
        self.a = 1 - (1 - np.clip(self.a, 0, 1)) * (1 - np.clip(light[..., None] * rgb(col), 0, 1))

    def bloom(self, above=0.6, power=0.5, sizes=(6, 22, 60)):
        hot = np.clip(self.a - above, 0, 1) / (1 - above)
        for r in sizes:
            self.a = 1 - (1 - np.clip(self.a, 0, 1)) * (1 - np.clip(blur(hot, r * self.k) * power, 0, 1))

    def glow(self, x, y, r, col, power, flat=1.0):
        d = np.hypot(self.x - x, (self.y - y) / flat) / r
        self.add(np.exp(-(d**2) * 4) * power, col)

    def rings(self, col, radii, power=0.6):
        """Ripples around the dice."""
        d = np.hypot(self.x - CX, (self.y - CY) / 0.235)
        for r, wide, p in radii:
            wobble = 2.5 * np.sin(np.arctan2(self.y - CY, self.x - CX) * 9 + r)
            self.add(np.exp(-(((d - r + wobble) / wide) ** 2)) * p * power * (self.y > HZ + 30), col)

    def trail(self, x, y, rx, ry, tilt, start, end, col, power=0.8, wide=2.0):
        """A ribbon of light along part of an ellipse, brightest at its end; angles in degrees, clockwise from the right."""
        a = math.radians(tilt)
        u, v = (self.x - x) * math.cos(a) + (self.y - y) * math.sin(a), (self.y - y) * math.cos(a) - (self.x - x) * math.sin(a)
        q = np.hypot(u / rx, v / ry) + 1e-6
        slope = np.hypot(u / rx**2, v / ry**2) / q + 1e-9
        d = np.abs(q - 1) / slope
        t = ((np.degrees(np.arctan2(v / ry, u / rx)) - start) % 360) / (end - start)
        f = np.where(t <= 1, t**0.8 * np.clip((1 - t) * 14, 0, 1), 0)
        self.add((np.exp(-((d / (wide * (0.4 + 0.6 * f))) ** 2)) + 0.3 * np.exp(-d / (wide * 4))) * f * power, col)

    def star(self, x, y, r, col='#ffe2a0'):
        """A glint with four long points."""
        dx, dy = np.abs(self.x - x), np.abs(self.y - y)
        s = np.exp(-dx / (r * 0.34) - dy / (r * 0.03)) + np.exp(-dy / (r * 0.34) - dx / (r * 0.03)) + np.exp(-((dx + dy) / (r * 0.12)))
        self.add(np.clip(s, 0, 1), col)
        self.add(np.clip(s - 0.5, 0, 1), '#ffffff')

    def sparks(self, col, n, box, size=(0.6, 3.0), power=0.9, seed=3):
        r = np.random.default_rng(seed)
        light = np.zeros(self.a.shape[:2])
        for _ in range(n):
            x, y = r.uniform(box[0], box[2]), r.uniform(box[1], box[3])
            s = size[0] + (size[1] - size[0]) * r.random() ** 4
            q = int(s * 5 * self.k) + 2
            i, j = int(y * self.k), int(x * self.k)
            t, l = max(0, i - q), max(0, j - q)
            sl = np.s_[t : i + q, l : j + q]
            if self.a[sl].size:
                light[sl] += np.exp(-((np.hypot(self.x[sl] - x, self.y[sl] - y) / s) ** 2)) * r.uniform(0.4, 1)
        self.add(np.clip(light, 0, 1) * power, col)

    def rays(self, x, y, col, power, seed=2, reach=700):
        r = np.random.default_rng(seed)
        a, d = np.arctan2(self.y - y, self.x - x), np.hypot(self.x - x, self.y - y) / reach
        s = sum(np.sin(a * f + r.random() * 6) for f in (7, 13, 23, 31)) / 4
        self.add(np.clip(s, 0, 1) ** 1.5 * np.exp(-d * 2) * power, col)

    def shade(self, col, full=0.95):
        """Dark on the left, where the words go."""
        t = np.clip(self.x / 660, 0, 1)
        f = (full * (1 - t**1.7) ** 1.25)[..., None]
        self.a = self.a * (1 - f) + rgb(col) * f

    def grade(self, contrast=1.06, colour=1.12):
        self.a = np.clip(self.a, 0, 1)
        g = self.a @ np.array([0.3, 0.59, 0.11])
        self.a = np.clip((g[..., None] + (self.a - g[..., None]) * colour - 0.5) * contrast + 0.5, 0, 1)

    def tile(self, path):
        """The middle of it, small, for the list of dice."""
        s = int(720 * self.k) // 2 * 2
        x = int((CX + 20) * self.k) - s // 2
        a = self.a[: int(H * self.k) // 2 * 2, x : x + s]
        self.a = (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
        self.save(path)

    def save(self, path):
        h, w = self.a.shape[:2]
        im = bpy.data.images.new('out', w, h)
        out = np.ones((h, w, 4), np.float32)
        out[..., :3] = np.clip(self.a, 0, 1)[::-1]
        im.pixels.foreach_set(out.ravel())
        sc = bpy.context.scene
        sc.view_settings.view_transform = 'Standard'
        st = sc.render.image_settings
        st.file_format, st.quality, st.color_mode = 'WEBP' if path.endswith('webp') else 'JPEG', 84, 'RGB'
        im.save_render(path, scene=sc)


def render(sc, out, k, samples):
    raw = out.rsplit('.', 1)[0] + '-raw.png'
    if not samples:  # only the finish again
        return Finish(raw, k)
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, int(k * 100)
    sc.cycles.samples = samples
    sc.render.image_settings.file_format = 'PNG'
    sc.render.filepath = raw
    bpy.ops.render.render(write_still=True)
    return Finish(raw, k)
