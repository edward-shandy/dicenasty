"""Pieces that several scenes share: arcades, people, horses, terrain, houses and hedges."""
from pacific import *  # noqa: F401,F403
from pacific import N, link  # noqa: F401
from lib import gable, prism, rotx, roty  # noqa: E402,F401

BARK = ("#6a5844", "#48392b")


def put(parts, mats, at=(0, 0, 0), rot=0.0, scale=1.0, soft=(), split=35):
    """One object per material from {material name: [meshes]}; names in `soft` are shaded smooth between sharp edges."""
    made = []
    for k, ps in parts.items():
        if not ps:
            continue
        o = obj(join(ps), mats[k], at, rot, scale, name=k)
        if k in soft:
            o.data.shade_smooth()
            md = o.modifiers.new("e", "EDGE_SPLIT")
            md.split_angle = math.radians(split)
        made.append(o)
    return made


def template(parts, mats, soft=()):
    """The same, hidden far below, for instancing with `stamp`."""
    return put(parts, mats, (0, 0, 0), soft=soft) and [_hide(o) for o in bpy.context.collection.objects[-len([1 for p in parts.values() if p]):]]


def _hide(o):
    o.location = (0, 0, -5000)
    return o


def stamp(group, at, rot=0.0, scale=1.0):
    return [instance(o, at, rot, scale) for o in group]


def place(mesh, at, a):
    return moved(mesh, at, a)


def ring_of(mesh, r, n, z=0.0, start=0.0):
    """Copies of a mesh that faces -y, set around a circle looking outward."""
    out = []
    for i in range(n):
        a = start + i / n * math.tau
        out.append(moved(mesh, (math.cos(a) * r, math.sin(a) * r, z), a + math.pi / 2))
    return out


def column(r, h, n=12, base=True):
    p = [(r * 1.45, 0), (r * 1.45, r * 0.5), (r * 1.1, r * 0.9)] if base else [(r, 0)]
    return lathe(p + [(r, r * 1.2), (r * 0.86, h - r * 2.2), (r * 1.1, h - r * 1.7), (r * 1.5, h - r * 0.6), (r * 1.55, h)], n)


def round_arch(w, r, t, d, n=9, z=0.0):
    """Half ring of masonry over an opening `w` wide: thickness t, depth d, springing at height z, facing -y."""
    v, f = [], []
    for i in range(n + 1):
        a = math.pi * i / n
        for rr in (r, r + t):
            for y in (-d / 2, d / 2):
                v.append((math.cos(a) * rr, y, z + math.sin(a) * rr))
    for i in range(n):
        a, b = i * 4, i * 4 + 4
        f += [(a, a + 2, b + 2, b), (a + 1, b + 1, b + 3, a + 3), (a + 2, a + 3, b + 3, b + 2), (a, b, b + 1, a + 1)]
    return np.array(v), f


def arcade_row(n, bay, h, r, d=0.6, t=0.35):
    """n arches on columns, centred on x, facing -y; returns columns, arches and the wall above them."""
    cols, arches = [], []
    rad = bay / 2 - r * 0.6
    spring = h - rad - t - 0.12
    for i in range(n + 1):
        cols.append(moved(column(r, spring, 10), ((i - n / 2) * bay, 0, 0)))
    for i in range(n):
        x = (i - (n - 1) / 2) * bay
        arches.append(moved(round_arch(bay, rad, t, d, 9, spring), (x, 0, 0)))
        # Spandrels fill the corners between the arch and the cornice.
        k = 8
        v, f = [], []
        for q in range(k + 1):
            a = math.pi * q / k
            v += [(x + math.cos(a) * (rad + t * 0.6), 0, spring + math.sin(a) * (rad + t * 0.6)), (x + math.cos(a) * bay / 2, 0, h)]
        for q in range(k):
            f.append((q * 2, q * 2 + 1, q * 2 + 3, q * 2 + 2))
        arches.append((np.array(v), f))
    return cols, arches


def person(seed=0):
    """A small standing figure about 1.75 m tall: (clothes, skin, trousers)."""
    r = random.Random(seed)
    s = r.uniform(0.0, 0.16)
    legs = [tube([(sx * 0.1, -s * sx, 0), (sx * 0.1, 0, 0.45), (sx * 0.09, 0, 0.88)], [0.07, 0.085, 0.1], 6) for sx in (-1, 1)]
    top = [lathe([(0.17, 0.82), (0.21, 1.05), (0.23, 1.35), (0.12, 1.5), (0.06, 1.54)], 8)]
    top += [tube([(sx * 0.24, 0, 1.4), (sx * 0.3, 0.03, 1.12), (sx * 0.27, -0.1, 0.86)], [0.065, 0.055, 0.045], 5) for sx in (-1, 1)]
    head = [moved(ico(0.12, 1), (0, 0, 1.66))]
    return top, head, legs


def crowd(points, seed=3):
    tones = ["#c8372d", "#f2c230", "#2f6fb5", "#f3efe6", "#3a7d4f", "#d9709a", "#35405a", "#e58a2f"]
    cloth = [surface(f"cloth{i}", c, None, 1, 0.85) for i, c in enumerate(tones)]
    skin, pants = surface("skin", "#d9a27c", "#8f5f43", 0.4, 0.7), surface("pants", "#2c3444", "#4a4f5a", 0.5, 0.9)
    r = random.Random(seed)
    for i, (x, y, z) in enumerate(points):
        top, head, legs = person(i)
        a = r.random() * 6.28
        for ps, m in ((top, cloth[r.randrange(len(cloth))]), (head, skin), (legs, pants)):
            obj(join(ps), m, (x, y, z), a, r.uniform(0.94, 1.06), smooth_=True)


def horse(prance=1.0):
    """A stepping horse about 2.4 long, facing -y."""
    p = [moved((ico(1, 2)[0] * np.array([0.33, 0.85, 0.4]), ico(1, 2)[1]), (0, 0, 1.35)), moved((ico(1, 2)[0] * np.array([0.34, 0.42, 0.44]), ico(1, 2)[1]), (0, -0.55, 1.42)), moved((ico(1, 2)[0] * np.array([0.36, 0.4, 0.43]), ico(1, 2)[1]), (0, 0.55, 1.4))]
    p.append(tube([(0, -0.62, 1.45), (0, -0.98, 1.95), (0, -1.1, 2.35)], [0.3, 0.2, 0.14], 9))
    p.append(tube([(0, -1.02, 2.42), (0, -1.3, 2.28), (0, -1.55, 2.02)], [0.15, 0.13, 0.08], 8))
    p += [tube([(s * 0.07, -1.04, 2.5), (s * 0.08, -1.03, 2.66)], [0.045, 0.01], 5) for s in (-1, 1)]
    for s in (-1, 1):  # one foreleg raised
        up = prance if s > 0 else 0
        p.append(tube([(s * 0.18, -0.6, 1.25), (s * 0.18, -0.68 - 0.32 * up, 0.75 + 0.25 * up), (s * 0.18, -0.62 - 0.1 * up, 0.12 + 0.42 * up), (s * 0.18, -0.68 - 0.1 * up, 0.0 + 0.4 * up)], [0.17, 0.09, 0.055, 0.08], 7))
        p.append(tube([(s * 0.18, 0.62, 1.25), (s * 0.18, 0.72, 0.75), (s * 0.18, 0.9 - 0.3 * up, 0.42), (s * 0.18, 0.8 - 0.3 * up, 0.0)], [0.2, 0.11, 0.06, 0.08], 7))
    p.append(tube([(0, 0.88, 1.55), (0, 1.12, 1.35), (0, 1.18, 0.7)], [0.08, 0.12, 0.03], 6))
    for i in range(9):  # mane
        t = i / 8
        p.append(moved(ico(0.09, 1), (0, -0.55 - 0.5 * t, 1.75 + 0.75 * t)))
    return p


def land(xs, ys, fn, mat, name="land"):
    X, Y = np.meshgrid(xs, ys, indexing="ij")
    return obj(grid(xs, ys, fn(X, Y)), mat, smooth_=True, name=name)


def pine_kinds(a="#1f4a22", b="#4f7f33", bark=None):
    m = foliage("pine", a, b, trans=0.25)
    bark = bark or surface("pine bark", "#5d4a38", "#3b2f25", 2, 0.9, 0.05, 12)
    out = []
    for k in range(3):
        h, w = 15 + k * 3, 3.0 + k * 0.35
        bl = []
        for i in range(15):
            t = i / 14
            for q in range(5 if t < 0.7 else 3):
                a_ = q * 1.26 + i * 0.7
                rr = w * (1 - t) ** 0.9 * 0.62
                bl.append(((math.cos(a_) * rr, math.sin(a_) * rr, h * (0.12 + 0.86 * t)), (w * (1 - t) * 0.5 + 0.22, w * (1 - t) * 0.5 + 0.22, h * 0.028)))
        o = obj(crown(bl, 9000, 0.34, 40 + k, 0.2), m, name=f"pine{k}")
        t_ = obj(cyl(0.28, 0.05, h * 0.95, 7), bark, name=f"pinet{k}")
        out.append([_hide(o), _hide(t_)])
    return out


def glass_pane(name="pane", a="#27394a", rough=0.12):
    return surface(name, a, "#3d5468", 0.4, rough, spec=0.7)


def ripple_plane(x0, y0, x1, y1, z, deep, **kw):
    return obj(plane(x0, y0, x1, y1, z), water("sea", deep, **kw))


# ------------------------------------------------------------------ carved figures and mist
def loft(sections, n=40):
    """Closed body through superellipses (z, cx, cy, rx, ry, squareness); 2 is an ellipse, 4 nearly a box."""
    v, f = [], []
    for z, cx, cy, rx, ry, q in sections:
        for i in range(n):
            a = i / n * math.tau
            c, s = math.cos(a), math.sin(a)
            v.append((cx + rx * math.copysign(abs(c) ** (2 / q), c), cy + ry * math.copysign(abs(s) ** (2 / q), s), z))
    for k in range(len(sections) - 1):
        for i in range(n):
            j = (i + 1) % n
            f.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
    f += [tuple(range(n))[::-1], tuple(range((len(sections) - 1) * n, len(sections) * n))]
    return np.array(v, float), f


def ball(at, r):
    m = ico(1, 2)
    return moved((m[0] * np.array(r, float), m[1]), at)


def carve(parts, mat, voxel, soften=6, rough=0.0, rscale=1.0, name="carved"):
    """Fuses overlapping solids into one skin and smooths the joins, as if cut from a single block."""
    o = obj(join(parts), mat, name=name)
    m = o.modifiers.new("r", "REMESH")
    m.mode, m.voxel_size, m.use_smooth_shade = "VOXEL", voxel, True
    if soften:
        m = o.modifiers.new("s", "SMOOTH")
        m.factor, m.iterations = 0.5, soften
    if rough:
        tex = bpy.data.textures.new("wear", "CLOUDS")
        tex.noise_scale, tex.noise_depth = rscale, 4
        m = o.modifiers.new("d", "DISPLACE")
        m.texture, m.strength, m.mid_level = tex, rough, 0.5
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear()
    o.data = me
    return o


def mist(name, density, scale=2.6, glow=0.16, cover=0.46):
    """Soft cloud for a unit ball that is then stretched; density is per metre."""
    m, t = nodes(name)
    tc = N(t, "TexCoord")
    nn = noise_node(t, scale, 7.0, 0.62, tc.outputs["Object"])
    ln = N(t, "VectorMath", operation="LENGTH")
    link(t, tc.outputs["Object"], ln.inputs[0])
    edge = N(t, "MapRange", inp={1: 0.3, 2: 1.0, 3: 0.3, 4: -0.42})
    link(t, ln.outputs["Value"], edge.inputs[0])
    s = N(t, "Math", operation="ADD")
    link(t, nn, s.inputs[0])
    link(t, edge.outputs[0], s.inputs[1])
    den = N(t, "MapRange", inp={1: cover, 2: cover + 0.3, 3: 0.0, 4: density})
    link(t, s.outputs[0], den.inputs[0])
    vol = N(t, "VolumePrincipled", inp={"Color": (1, 1, 1, 1), "Anisotropy": 0.25})
    link(t, den.outputs[0], vol.inputs["Density"])
    vol.inputs["Emission Color"].default_value = (0.8, 0.88, 1, 1)
    em = N(t, "Math", operation="MULTIPLY", inp={1: glow})
    link(t, den.outputs[0], em.inputs[0])
    link(t, em.outputs[0], vol.inputs["Emission Strength"])
    link(t, vol.outputs[0], N(t, "OutputMaterial").inputs["Volume"])
    return m


def puff(mat, at, size, rot=0.0):
    o = obj(ico(1.0, 3), mat, name="mist")
    o.location, o.scale, o.rotation_euler = at, size, (0, 0, rot)
    return o


def lane(xs, ys, Z):
    """Bilinear height lookup on a grid."""
    def at(x, y):
        i = min(max(np.searchsorted(xs, x) - 1, 0), len(xs) - 2)
        j = min(max(np.searchsorted(ys, y) - 1, 0), len(ys) - 2)
        u, v = (x - xs[i]) / (xs[i + 1] - xs[i]), (y - ys[j]) / (ys[j + 1] - ys[j])
        u, v = min(max(u, 0), 1), min(max(v, 0), 1)
        return float(Z[i, j] * (1 - u) * (1 - v) + Z[i + 1, j] * u * (1 - v) + Z[i, j + 1] * (1 - u) * v + Z[i + 1, j + 1] * u * v)
    return at


def sail_boat(at, s=1.0, rot=0.0, n=[0]):
    n[0] += 1
    w = surface(f"sail{n[0]}", "#fbf8f0", "#ece6da", 0.5, 0.7)
    h = surface(f"hull{n[0]}", "#f4f1ea", "#23507e", 0.9, 0.4)
    hull = loft([(0, 0, 0, 0.5, 2.6, 2.2), (0.8, 0, 0, 1.1, 4.0, 2.2), (1.0, 0, 0, 1.1, 4.1, 2.2)], 20)
    obj(join([hull, moved(cyl(0.07, 0.05, 11, 6), (0, -0.4, 1))]), h, at, rot, s)
    main = np.array([(0, -0.2, 2.0), (0.5, 3.6, 2.0), (0, -0.3, 11.5)])
    jib = np.array([(0, -0.6, 10.0), (0.4, -0.9, 1.6), (0, -3.8, 1.4)])
    obj(join([(main, [(0, 1, 2)]), (jib, [(0, 1, 2)])]), w, at, rot, s)
