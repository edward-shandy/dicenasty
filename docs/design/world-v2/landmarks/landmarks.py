# blender -b --factory-startup --python landmarks.py -- out_dir quality(draft|final) name...
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scene import *  # noqa: F401,F403

argv = sys.argv[sys.argv.index("--") + 1 :]
OUT, QUALITY, ONLY = argv[0], argv[1], argv[2:]


def shot(name, **kw):
    if QUALITY == "draft":
        render(os.path.join(OUT, f"{name}-draft.png"), 784, 308, 40, **kw)
    else:
        render(os.path.join(OUT, f"{name}.png"), 1120, 440, 140, **kw)


def skyline(x0, x1, y0, y1, count, hmin, hmax, tones, seed=1, avoid=None):
    r = random.Random(seed)
    mats = [city(f"tower{i}", w, g, 3.0 + i * 0.6, 3.6, 0.8 + 0.25 * i) for i, (w, g) in enumerate(tones)]
    for i in range(count):
        x, y = r.uniform(x0, x1), r.uniform(y0, y1)
        if avoid and avoid(x, y):
            continue
        h = hmin + (hmax - hmin) * r.random() ** 2.4
        w, d = r.uniform(22, 48), r.uniform(20, 40)
        parts = [moved(box(w, d, h), (0, 0, 0))]
        parts.append(moved(box(w * 0.7, d * 0.7, h * 0.14), (0, 0, h - 0.1)))
        if h > hmax * 0.5:
            parts.append(moved(box(w * 0.22, d * 0.22, h * 0.1), (0, 0, h * 1.12)))
            parts.append(moved(cyl(0.7, 0.2, h * 0.2, 6), (0, 0, h * 1.2)))
        obj(join(parts), r.choice(mats), (x, y, 0), r.choice([0, 0.12, -0.2]))


# ================================================================== Indonesia: Monas
def monas():
    reset({"color": (0.5, 0.68, 0.92), "power": 0.72, "start": 320, "density": 0.0003})
    marble = surface("marble", "#f4efe4", "#dcd3c2", 0.12, 0.38, 0.02, 3, blocks=(2.4, 1.6, 0.03, 0.72), dirt=(0.84, 0.5))
    pave = surface("pave", "#c9bfae", "#aca08d", 0.08, 0.6, 0.02, 4)
    dark = surface("dark", "#4a4038", "#2f2a26", 0.5, 0.5)
    gold = surface("gold", "#ffc24a", "#f0a02a", 0.4, 0.2, 0.05, 1.4, metal=1.0)
    lawn = surface("lawn", "#5b8a2c", "#3f6f22", 0.06, 0.9, 0.12, 6)

    # Obelisk: square shaft with sunken faces, sweeping in from a broad foot.
    def shaft(z):
        t = z / 112
        return 3.1 + 5.2 * (1 - t) ** 3.2 + 1.1 * (1 - t)

    rings, k = [], 24
    for z in np.linspace(0, 112, 44):
        w = shaft(z)
        g = w * 0.13
        # Each side: corner fillet, sunken panel, corner fillet.
        side = [(-w, -w), (-w * 0.72, -w), (-w * 0.66, -w + g), (0, -w + g * 1.25), (w * 0.66, -w + g), (w * 0.72, -w)]
        ring = []
        for q in range(4):
            c, s = [(1, 0), (0, 1), (-1, 0), (0, -1)][q]
            ring += [(c * a - s * b, s * a + c * b, z) for a, b in side]
        rings.append(ring)
    v = np.array(rings).reshape(-1, 3)
    f = [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(len(rings) - 1) for j in range(k)]
    obj((v, f), marble, (0, 0, 3))

    # The goblet: an inverted, curved pyramid carrying a square terrace.
    prof = [(7.6, 3), (7.9, 6), (9.0, 9), (11.6, 12), (16.0, 14.6), (22.5, 16.4), (22.5, 18.0), (21.9, 18.0), (21.9, 17.0), (8.2, 17.0)]
    vs, fs = [], []
    for w, z in prof:
        vs += [(-w, -w, z), (w, -w, z), (w, w, z), (-w, w, z)]
    for i in range(len(prof) - 1):
        for j in range(4):
            fs.append((i * 4 + j, i * 4 + (j + 1) % 4, (i + 1) * 4 + (j + 1) % 4, (i + 1) * 4 + j))
    obj((np.array(vs), fs), marble)
    rail = []
    for q in range(4):
        for i in range(30):
            a = -21.9 + 43.8 * i / 29
            p = rotz(np.array([[a, -22.1, 18.0]]), q * math.pi / 2)[0]
            rail.append(moved(box(0.18, 0.18, 1.1), p))
        rail.append(moved(box(44.2, 0.25, 0.16), rotz(np.array([[0, -22.1, 19.1]]), q * math.pi / 2)[0], q * math.pi / 2))
    obj(join(rail), dark)
    # Viewing platform, lantern and flame.
    top = [moved(box(8.2, 8.2, 1.0), (0, 0, 114.6)), moved(box(11, 11, 0.9), (0, 0, 115.6)), moved(box(11, 11, 0.5), (0, 0, 119.6)), moved(box(6.6, 6.6, 3.4), (0, 0, 116.4))]
    top += [moved(box(0.5, 0.5, 3.4), (a, b, 116.4)) for a in (-5, -2.5, 0, 2.5, 5) for b in (-5, 5)] + [moved(box(0.5, 0.5, 3.4), (b, a, 116.4)) for a in (-2.5, 0, 2.5) for b in (-5, 5)]
    obj(join(top), marble)
    obj(moved(lathe([(4.6, 0), (4.9, 0.8), (3.2, 2.0), (0.5, 2.2)], 32), (0, 0, 120.1)), gold, smooth_=True)
    fv, ff = lathe([(0.8, 0), (2.5, 1.2), (3.35, 3.4), (3.1, 6.0), (2.2, 8.6), (1.2, 11.2), (0.45, 13.2), (0.02, 14.6)], 40)
    a = np.arctan2(fv[:, 1], fv[:, 0])
    tw = 1 + 0.13 * np.sin(a * 6 + fv[:, 2] * 0.55) + 0.06 * np.sin(a * 11 - fv[:, 2] * 0.9)
    fv[:, 0] = fv[:, 0] * tw + 0.5 * np.sin(fv[:, 2] * 0.33)
    fv[:, 1] *= tw
    obj((fv, ff), gold, (0, 0, 121.4), smooth_=True)

    # Plaza, sunken court walls, steps, lamps.
    obj(plane(-2500, -900, 2500, 3500, -0.05), surface("ground", "#6d8a45", "#55753a", 0.01, 0.95))
    obj(plane(-75, -170, 75, 75, 0.0), pave)
    obj(plane(-9, -420, 9, -170, 0.02), pave)
    for i in range(6):
        obj(box(60 - i * 3.2, 60 - i * 3.2, 0.5), pave, (0, 0, i * 0.5))
    for s in (-1, 1):
        obj(plane(12 * s, -400, 130 * s, -172, 0.03), lawn)
        obj(plane(78 * s, -170, 260 * s, 75, 0.03), lawn)
        for y in range(-390, -30, 24):
            obj(join([cyl(0.12, 0.08, 6.5, 8), moved(ico(0.42, 2), (0, 0, 6.7))]), dark, (10.6 * s, y, 0))
            obj(box(1.6, 14, 0.9), surface("hedge", "#3e6b26", "#2c5520", 1.0, 0.9, 0.3, 2.5) if y == -390 and s == -1 else bpy.data.materials["hedge"], (13.4 * s, y + 12, 0))
    leaf = foliage("leaf", "#3f7424", "#9cc04a")
    leaf2 = foliage("leaf2", "#4d7f2a", "#b2c853")
    bark = surface("bark", "#6a5540", "#453728", 2, 0.9, 0.05, 12)
    kinds = [make_tree(leaf, bark, 15, 7.5, 0.45, 15000, 0.5, 11, 13), make_tree(leaf2, bark, 12, 6, 0.35, 12000, 0.46, 12, 11), make_tree(leaf, bark, 18, 7, 0.5, 15000, 0.5, 13, 13)]
    r = random.Random(5)
    for i in range(330):
        y = r.uniform(-330, 420)
        x = r.uniform(30, 330) * r.choice((-1, 1))
        if y < 85 and abs(x) < 82 + max(0, -y - 170) * -0.15:
            if not (y < -178 and abs(x) > 34):
                continue
        instance(r.choice(kinds), (x, y, 0), r.random() * 6, r.uniform(0.75, 1.2))
    skyline(-900, 900, 620, 1500, 190, 40, 215, [("#c8ccd2", "#4a6a86"), ("#b9b2a6", "#3d4c5c"), ("#dfe3e6", "#6d8ea6"), ("#8a98a6", "#30465a")], 9, lambda x, y: abs(x) < 60 and y < 1000)
    sky(40, -140, 0.055, 0.72, 0.8, seed=2.3, dust=0.25, cloud_power=1.05)
    sun(36, -128, 5.0, (1, 0.9, 0.74))
    camera((-26, -250, 7), (0, 0, 61.5), 24.5)
    shot("indonesia", exposure=0.95)


# ================================================================== France: Eiffel Tower
def eiffel():
    reset({"color": (0.72, 0.78, 0.88), "power": 0.72, "start": 700, "density": 0.0003})
    iron = surface("iron", "#7a5a40", "#5d4330", 0.05, 0.5, metal=0.25)
    hs = [0, 57.6, 115.7, 276, 300]

    def outer(z):
        return float(np.interp(z, [0, 15, 30, 45, 57.6, 75, 95, 115.7, 150, 190, 230, 276, 300], [62.5, 53.5, 45.6, 38.8, 33.8, 27.8, 22.6, 18.6, 13.6, 9.8, 7.1, 5.0, 4.2]))

    def leg(z):
        return float(np.interp(z, [0, 57.6, 115.7, 150, 190], [25, 14.6, 10.2, 9.6, 9.8]))

    parts = []
    levels = list(np.linspace(0, 53, 9)) + list(np.linspace(62, 111, 9)) + list(np.linspace(120, 272, 27))
    for sx in (-1, 1):
        for sy in (-1, 1):
            for a, b in zip(levels[:-1], levels[1:]):
                if b - a > 8.9 and a < 115:
                    pass
                ca, cb = [], []
                for z, c in ((a, ca), (b, cb)):
                    o, w = outer(z), min(leg(z), outer(z))
                    for ux, uy in ((0, 0), (1, 0), (1, 1), (0, 1)):
                        c.append(np.array([sx * (o - ux * w), sy * (o - uy * w), z]))
                size = float(np.interp(a, [0, 115, 276], [1.9, 1.3, 0.7]))
                for i in range(4):
                    parts.append(beam(ca[i], cb[i], size))
                    j = (i + 1) % 4
                    if a > 185 and i in (1, 2):
                        continue
                    parts.append(beam(ca[i], ca[j], size * 0.45))
                    # Double lattice: a main cross and finer crosses between.
                    parts.append(beam(ca[i], cb[j], size * 0.42))
                    parts.append(beam(ca[j], cb[i], size * 0.42))
                    m0, m1 = (ca[i] + ca[j]) / 2, (cb[i] + cb[j]) / 2
                    mid0, mid1 = (ca[i] + cb[i]) / 2, (ca[j] + cb[j]) / 2
                    for p, q in ((m0, mid0), (m0, mid1), (m1, mid0), (m1, mid1), (mid0, mid1)):
                        parts.append(beam(p, q, size * 0.22))
    # Platforms with arcaded railings.
    for z, w, h in ((56, 36.5, 5.2), (114, 20.6, 4.2), (274, 8.6, 5)):
        parts += [moved(box(w * 2, w * 2, 0.9), (0, 0, z)), moved(box(w * 2 + 1.6, w * 2 + 1.6, 0.6), (0, 0, z + h * 0.55))]
        n = int(w * 1.1)
        for q in range(4):
            for i in range(n + 1):
                a = -w + 2 * w * i / n
                p = rotz(np.array([[a, -w, z], [a, -w, z + h]]), q * math.pi / 2)
                parts.append(beam(p[0], p[1], 0.35))
            for zz in (z + h, z - 2.6):
                e = rotz(np.array([[-w, -w, zz], [w, -w, zz]]), q * math.pi / 2)
                parts.append(beam(e[0], e[1], 0.5))
            for i in range(n):
                a, b = -w + 2 * w * i / n, -w + 2 * w * (i + 1) / n
                e = rotz(np.array([[a, -w, z], [b, -w, z - 2.6], [b, -w, z], [a, -w, z - 2.6]]), q * math.pi / 2)
                parts += [beam(e[0], e[1], 0.25), beam(e[2], e[3], 0.25)]
    # Great arches between the feet.
    for q in range(4):
        prev = None
        for i in range(37):
            a = math.pi * i / 36
            ring = []
            for rr in (37.5, 41.5):
                z = 11 + rr * math.sin(a) * 1.0
                ring.append(np.array([math.cos(a) * rr, -outer(max(0, z)) + 0.6, z]))
            ring = rotz(np.array(ring), q * math.pi / 2)
            parts.append(beam(ring[0], ring[1], 0.4))
            if prev is not None:
                parts += [beam(prev[0], ring[0], 0.8), beam(prev[1], ring[1], 0.8), beam(prev[0], ring[1], 0.3), beam(prev[1], ring[0], 0.3)]
            prev = ring
    parts += [moved(box(7.5, 7.5, 9), (0, 0, 279)), moved(lathe([(4.4, 0), (4.2, 3), (2.4, 6), (1.2, 9), (0.6, 12), (0.5, 26), (0.1, 30)], 12), (0, 0, 288))]
    tower = obj(join(parts), iron)
    print("tower faces", len(tower.data.polygons))
    stone = surface("stone", "#d8ccb4", "#bfb196", 0.05, 0.8, blocks=(3, 1.2, 0.05, 0.6))
    for sx in (-1, 1):
        for sy in (-1, 1):
            obj(box(30, 30, 4), stone, (sx * 50, sy * 50, 0))

    lawn = surface("lawn", "#6f9a35", "#4d7f29", 0.05, 0.9, 0.15, 5)
    path = surface("path", "#d9c9a6", "#c4b18b", 0.06, 0.95, 0.04, 6)
    obj(plane(-3000, -900, 3000, 4000, -0.05), surface("ground", "#7c8c5c", "#66794a", 0.01, 0.95))
    obj(plane(-70, -760, 70, 60, 0.0), path)
    obj(plane(-27, -720, 27, -92, 0.05), lawn)
    leaf = foliage("leaf", "#4d7c27", "#aac94c")
    leaf2 = foliage("leaf2", "#5c8429", "#c0cc56")
    bark = surface("bark", "#6a5844", "#48392b", 2, 0.9, 0.05, 12)
    kinds = [make_tree(leaf, bark, 16, 6.2, 0.45, 15000, 0.5, 21, 13), make_tree(leaf2, bark, 15, 5.8, 0.42, 14000, 0.48, 22, 12)]
    r = random.Random(5)
    for s in (-1, 1):
        for row, x in enumerate((44, 56, 68, 80, 94)):
            for y in range(-560, -78, 11):
                instance(kinds[(row + y) % 2], (s * (x + r.uniform(-1, 1)), y + r.uniform(-1.5, 1.5), 0), r.random() * 6, r.uniform(0.82, 1.08))
    for i in range(150):
        x, y = r.uniform(-420, 420), r.uniform(-60, 420)
        if math.hypot(x, y) > 105:
            instance(r.choice(kinds), (x, y, 0), r.random() * 6, r.uniform(0.8, 1.15))
    # Haussmann blocks: cream facades under zinc mansards.
    front = city("haussmann", "#e4d8bf", "#5b6470", 3.4, 3.7, 1.7)
    zinc = surface("zinc", "#7d8894", "#66717e", 0.1, 0.45, metal=0.2)
    for s in (-1, 1):
        for i in range(24):
            y, x = -420 + i * 46 + r.uniform(-4, 4), s * (138 + r.uniform(0, 14) + (i > 14) * 60)
            h = r.uniform(19, 24)
            obj(box(36, 43, h), front, (x, y, 0))
            obj(roof(37.4, 44.5, 7.5, top=11), zinc, (x, y, h))
            for k in range(3):
                obj(box(5, 1.6, 4), stone, (x + r.uniform(-8, 8), y - 14 + k * 14, h + 6))
    for i in range(160):
        x, y = r.uniform(-1300, 1300), r.uniform(520, 1700)
        h = r.uniform(17, 27)
        obj(join([box(40, 40, h)]), front, (x, y, 0), r.uniform(-0.5, 0.5))
    sky(28, -128, 0.06, 0.74, 0.75, seed=5.1, dust=0.3, tint=(1.0, 0.93, 0.84), cloud_power=1.05)
    sun(25, -120, 5.2, (1, 0.82, 0.6))
    camera((-24, -585, 8), (0, 0, 152), 24.5)
    shot("france", exposure=0.95)


# ================================================================== Japan: Mount Fuji
def fuji():
    reset({"color": (0.62, 0.75, 0.93), "power": 0.75, "start": 900, "density": 0.000036})
    n = Noise(5)
    G = 460
    xs, ys = np.linspace(-15000, 15000, G), np.linspace(2200, 26000, G)
    X, Y = np.meshgrid(xs, ys, indexing="ij")
    cx, cy = 0, 15500
    dx, dy = X - cx, Y - cy
    r = np.hypot(dx, dy)
    a = np.arctan2(dy, dx)
    peak = 3700 * np.exp(-r / 4300) * 1.12
    crater = 3560 + 90 * np.sin(a * 5 + 1) + 60 * np.sin(a * 9)
    peak = np.minimum(peak, crater - np.clip(420 - r, 0, 420) * 0.45)
    # Ravines run straight down the cone and widen below.
    gully = n(a * 9 + 30, r / 5200, 1.0, 4) - 0.5
    fine = n(a * 26 + 9, r / 2300, 1.0, 4) - 0.5
    peak = peak + (gully * 330 + fine * 150) * smooth(r, 250, 2200) * np.exp(-r / 7000)
    hills = 330 * np.clip(n(X / 2600 + 7, Y / 2600, 1.0, 5) - 0.42, 0, 1) * 3 * smooth(Y, 3400, 5600) * (1 - smooth(Y, 8000, 10500) * 0.8)
    hills = hills * (0.45 + 0.55 * smooth(np.abs(X), 500, 3500))
    Z = peak + hills - 150 * (1 - smooth(Y, 3500, 4100)) - 130
    idx = lambda i, j: i * G + j
    faces = [(idx(i, j), idx(i + 1, j), idx(i + 1, j + 1), idx(i, j + 1)) for i in range(G - 1) for j in range(G - 1)]
    m, t = nodes("mountain")
    tc = N(t, "TexCoord")
    sep = N(t, "SeparateXYZ")
    link(t, tc.outputs["Object"], sep.inputs[0])
    geo = N(t, "NewGeometry")
    nz = N(t, "SeparateXYZ")
    link(t, geo.outputs["Normal"], nz.inputs[0])
    big = N(t, "TexNoise", inp={"Scale": 0.0011, "Detail": 10.0, "Roughness": 0.68})
    link(t, tc.outputs["Object"], big.inputs["Vector"])
    rock = N(t, "ValToRGB")
    rock.color_ramp.elements[0].position, rock.color_ramp.elements[1].position = 0.35, 0.68
    rock.color_ramp.elements[0].color, rock.color_ramp.elements[1].color = lin("#4b4a58"), lin("#7d6f70")
    link(t, big.outputs["Fac"], rock.inputs[0])
    wood = N(t, "ValToRGB")
    wood.color_ramp.elements[0].position, wood.color_ramp.elements[1].position = 0.3, 0.7
    wood.color_ramp.elements[0].color, wood.color_ramp.elements[1].color = lin("#1f3a24"), lin("#4e6a32")
    fineN = N(t, "TexNoise", inp={"Scale": 0.012, "Detail": 8.0, "Roughness": 0.7})
    link(t, tc.outputs["Object"], fineN.inputs["Vector"])
    link(t, fineN.outputs["Fac"], wood.inputs[0])

    def level(lo, hi, jitter, steep):
        j = N(t, "Math", operation="MULTIPLY_ADD", inp={1: jitter, 2: -jitter / 2})
        link(t, big.outputs["Fac"], j.inputs[0])
        h = N(t, "Math", operation="ADD")
        link(t, sep.outputs[2], h.inputs[0])
        link(t, j.outputs[0], h.inputs[1])
        s = N(t, "Math", operation="MULTIPLY_ADD", inp={1: steep})
        link(t, nz.outputs[2], s.inputs[0])
        link(t, h.outputs[0], s.inputs[2])
        mr = N(t, "MapRange", inp={1: lo + steep, 2: hi + steep, 3: 0.0, 4: 1.0})
        mr.interpolation_type = "SMOOTHSTEP"
        link(t, s.outputs[0], mr.inputs[0])
        return mr.outputs[0]

    m1 = N(t, "Mix", data_type="RGBA")
    link(t, level(1150, 1500, 900, 0), m1.inputs[0])
    link(t, wood.outputs[0], m1.inputs[6])
    link(t, rock.outputs[0], m1.inputs[7])
    m2 = N(t, "Mix", data_type="RGBA")
    m2.inputs[7].default_value = (0.86, 0.9, 0.97, 1)
    link(t, level(1500, 1660, 1500, 2600), m2.inputs[0])
    link(t, m1.outputs[2], m2.inputs[6])
    p = N(t, "BsdfPrincipled", inp={"Roughness": 0.85})
    bp = N(t, "Bump", inp={"Strength": 0.7, "Distance": 45.0})
    link(t, fineN.outputs["Fac"], bp.inputs["Height"])
    link(t, bp.outputs[0], p.inputs["Normal"])
    link(t, m2.outputs[2], p.inputs["Base Color"])
    finish(t, p.outputs[0])
    obj((np.stack([X.ravel(), Y.ravel(), Z.ravel()], 1), faces), m, smooth_=True)
    obj(plane(-16000, 200, 16000, 5200, -130), water("lake", "#1d4a66", 0.08, 0.05, 0.05, (1, 0.35, 1)))

    # Lakeside town at the far shore.
    r = random.Random(3)
    wall = city("house", "#e6e0d4", "#4d5a66", 3.2, 3.2, 1.6)
    tile = surface("tile", "#4b5866", "#39444f", 0.1, 0.5)
    for i in range(420):
        x = r.gauss(0, 1500)
        y = 3880 + r.random() * 420 + abs(x) * 0.05
        gx, gy = np.clip((x + 15000) / 30000 * (G - 1), 0, G - 1), np.clip((y - 2200) / 23800 * (G - 1), 0, G - 1)
        z = max(-128, Z[int(gx), int(gy)])
        w = r.uniform(12, 30)
        h = r.uniform(7, 30 if r.random() < 0.15 else 12)
        obj(join([box(w, w * 0.8, h + 14)]), wall, (x, y, z - 14))
        obj(roof(w * 1.15, w * 0.95, 4, top=1), tile, (x, y, z + h))

    # Five-storey pagoda on the near hillside.
    red = surface("red", "#c93a22", "#a82c1a", 0.6, 0.45, coat=0.3)
    white = surface("white", "#f3eee2", "#e2dbcb", 0.8, 0.8)
    tiles = surface("tiles", "#59646e", "#3e4850", 1.2, 0.45, 0.02, 6)
    goldm = surface("gold", "#ffc24a", "#e09a2a", 0.4, 0.25, metal=1.0)
    px, py, pz = 13.2, 47, -9.5
    z = 0
    P = {"red": [], "white": [], "tiles": [], "gold": [], "stone": []}
    P["stone"].append(moved(box(9.6, 9.6, 1.4), (0, 0, -0.9)))
    for k in range(5):
        w = 5.4 - k * 0.52
        h = 2.5 if k == 0 else 1.55
        P["white"].append(moved(box(w * 0.96, w * 0.96, h), (0, 0, z + 0.4)))
        for q in range(4):
            for i in range(4):
                p0 = rotz(np.array([[-w / 2 + w * i / 3, -w / 2, z + 0.3]]), q * math.pi / 2)[0]
                P["red"].append(moved(box(0.24, 0.24, h + 0.2), p0))
            for zz, dd in ((0.55, 0.16), (h * 0.62, 0.14), (h + 0.2, 0.26)):
                P["red"].append(moved(box(w + 0.2, 0.2, dd), rotz(np.array([[0, -w / 2 - 0.02, z + zz]]), q * math.pi / 2)[0], q * math.pi / 2))
            if k:
                b = w / 2 + 0.72
                for zz in (0.42, 0.62, 0.86):
                    P["red"].append(moved(box(b * 2, 0.07, 0.07), rotz(np.array([[0, -b, z + zz]]), q * math.pi / 2)[0], q * math.pi / 2))
                for i in range(9):
                    P["red"].append(moved(box(0.07, 0.07, 0.62), rotz(np.array([[-b + 2 * b * i / 8, -b, z + 0.3]]), q * math.pi / 2)[0]))
            # Rafter ends under the eaves.
            e = w / 2 + 1.55
            for i in range(26):
                aa = -e + 2 * e * i / 25
                s = rotz(np.array([[aa * 0.72, -w / 2, z + h + 0.62], [aa, -e, z + h + 0.44 + 0.2 * abs(aa / e) ** 3]]), q * math.pi / 2)
                P["red"].append(beam(s[0], s[1], 0.09, 0.12))
            for i in range(5):
                aa = -w / 2 + w * i / 4
                P["red"].append(moved(box(0.42, 0.7, 0.36), rotz(np.array([[aa, -w / 2 - 0.3, z + h + 0.22]]), q * math.pi / 2)[0], q * math.pi / 2))
        if k:
            P["red"].append(moved(box(w + 1.5, w + 1.5, 0.12), (0, 0, z + 0.24)))
        rw = w + 3.4
        rv, rf = roof(rw, rw, 1.75 if k < 4 else 2.6, upturn=0.55, curve=1.6, seg=14, top=(w * 0.33 if k < 4 else 0.2))
        P["tiles"].append(moved((rv, rf), (0, 0, z + h + 0.55)))
        # Raised tile ribs.
        for q in range(4):
            for i in range(27):
                u = i / 26 * 2 - 1
                line = []
                H = 1.75 if k < 4 else 2.6
                topw = w * 0.33 if k < 4 else 0.2
                for tt in np.linspace(0, 1, 6):
                    sx = rw / 2 + (topw - rw / 2) * tt
                    line.append((u * sx, -sx, z + h + 0.58 + H * tt**1.6 + 0.55 * abs(u) ** 3 * (1 - tt) ** 2))
                line = rotz(np.array(line), q * math.pi / 2)
                P["tiles"].append(tube([tuple(c) for c in line], 0.055, 5))
        z += h + 1.45
    P["gold"].append(moved(lathe([(0.35, 0), (0.45, 0.2), (0.12, 0.5), (0.1, 4.6), (0.02, 5.0)], 12), (0, 0, z + 1.3)))
    for i in range(9):
        P["gold"].append(moved(lathe([(0.12, 0), (0.42 - i * 0.02, 0.05), (0.12, 0.12)], 16), (0, 0, z + 2.0 + i * 0.32)))
    mats = {"red": red, "white": white, "tiles": tiles, "gold": goldm, "stone": surface("base", "#a7a199", "#86807a", 0.7, 0.85)}
    for k, ps in P.items():
        obj(join(ps), mats[k], (px, py, pz), 0.35)

    # Cherry trees around the pagoda and a branch across the top left.
    pink = foliage("blossom", "#f4a9c4", "#fff0f5", trans=0.4)
    green = foliage("green", "#2f5d1c", "#7da238")
    bark = surface("bark", "#4a3a34", "#2f2522", 3, 0.9, 0.03, 14)
    cherry = [make_tree(pink, bark, 7.5, 4.4, 0.28, 30000, 0.17, 31, 14, 0.7), make_tree(pink, bark, 6.4, 4.0, 0.25, 27000, 0.17, 32, 13, 0.7)]
    broad = make_tree(green, bark, 9, 4.5, 0.3, 20000, 0.26, 33, 13)
    hill = surface("hill", "#5d7d33", "#476526", 0.2, 0.95, 0.2, 3)
    hx, hy = np.meshgrid(np.linspace(-70, 70, 60), np.linspace(6, 130, 60), indexing="ij")
    hz = -10.4 - 0.0009 * (hy - 45) ** 2 + 0.09 * np.abs(hx - 6) * np.where(hx > 6, 0.45, -0.75) + n(hx / 9, hy / 9, 1, 3) * 0.8
    obj((np.stack([hx.ravel(), hy.ravel(), hz.ravel()], 1), [(i * 60 + j, (i + 1) * 60 + j, (i + 1) * 60 + j + 1, i * 60 + j + 1) for i in range(59) for j in range(59)]), hill, smooth_=True)
    for x, y, k, s in ((4.6, 41, 0, 0.8), (22.5, 43, 1, 1.0), (26.5, 50, 0, 1.15), (19, 38, 1, 0.75), (8.4, 36.5, 1, 0.66), (31, 46, 0, 1.0), (-1.5, 47, 1, 0.8), (-7, 52, 0, 0.75), (13, 35, 0, 0.62), (28, 39, 0, 0.8), (-13, 56, 1, 0.8), (36, 52, 1, 1.1), (-19.5, 60, 0, 0.8), (-27, 64, 1, 0.85)):
        zz = -10.4 - 0.0009 * (y - 45) ** 2 + 0.09 * abs(x - 6) * (0.45 if x > 6 else -0.75)
        instance(cherry[k], (x, y, zz), x * 1.7, s)
    for x, y, s in ((34, 58, 1.0), (24, 61, 0.8), (-34, 60, 0.7), (40, 47, 0.9)):
        instance(broad, (x, y, -10.8), x, s)
    bl, tw = [], []
    for i in range(15):
        t0 = i / 14
        c = (-9.5 + 9.6 * t0, 13 + 0.6 * math.sin(i), 4.25 - 1.05 * t0**1.5 + 0.22 * math.sin(i * 2.1))
        bl.append((c, (0.62 - 0.22 * t0, 0.5, 0.34 - 0.1 * t0)))
        tw.append(c)
    obj(tube(tw, [lerp(0.09, 0.015, i / 14) for i in range(15)], 7), bark)
    obj(crown(bl, 5200, 0.085, 8, 0.2), pink)
    sky(38, -130, 0.055, 0.42, 0.75, seed=8.2, dust=0.15, cloud_power=1.05)
    sun(32, -118, 5.0, (1, 0.9, 0.78))
    camera((0, 0, 0.6), (0, 47, 3.7), 32)
    shot("japan", exposure=0.95)


# ================================================================== India: Taj Mahal
def arch_wall(w, h, aw, ah, spring, depth, frame=0.5):
    """Wall panel (front at y=0, x centred, z from 0) with a pointed arch niche, returns (wall, niche)."""
    m = 14
    ol = [(-aw / 2, 0), (-aw / 2, spring)]
    for i in range(1, m):
        t = i / m
        ang = t * math.pi / 2
        ol.append((-aw / 2 * math.cos(ang) ** 0.86, spring + (ah - spring) * math.sin(ang) ** 1.12))
    ol.append((0, ah))
    ol += [(-x, z) for x, z in ol[:-1][::-1]]
    k = len(ol)
    rect = []
    for x, z in ol:  # matching points on the panel edge
        if z <= spring:
            rect.append((math.copysign(w / 2, x), z))
        else:
            u = x / (aw / 2)
            rect.append((u * w / 2, h) if abs(u) < 0.9 else (math.copysign(w / 2, x), spring + (h - spring) * min(1, (z - spring) / ((ah - spring) * 0.45))))
    v = [(x, 0, z) for x, z in rect] + [(x, 0, z) for x, z in ol]
    f = [(i, i + 1, k + i + 1, k + i) for i in range(k - 1)]
    # Corners cut by the matching are filled with two triangles.
    c0 = len(v)
    v += [(-w / 2, 0, h), (w / 2, 0, h)]
    for i in range(k - 1):
        if rect[i][0] <= -w / 2 + 1e-6 and rect[i + 1][0] > -w / 2 + 1e-6:
            f.append((i, c0, i + 1))
        if rect[i][0] < w / 2 - 1e-6 and rect[i + 1][0] >= w / 2 - 1e-6:
            f.append((i, c0 + 1, i + 1))
    nv = [(x, 0, z) for x, z in ol] + [(x * 0.86, depth * 0.75, z * 0.985) for x, z in ol] + [(x * 0.6, depth, z * 0.93) for x, z in ol]
    nf = [(j * k + i, j * k + i + 1, (j + 1) * k + i + 1, (j + 1) * k + i) for j in range(2) for i in range(k - 1)]
    nf.append(tuple(range(2 * k, 3 * k)))
    return (np.array(v, float), f), (np.array(nv, float), nf), ol


def onion(r, h, n=48):
    prof = [(0.94, 0), (1.0, 0.1), (1.055, 0.24), (1.06, 0.36), (1.0, 0.5), (0.86, 0.63), (0.66, 0.75), (0.42, 0.86), (0.2, 0.935), (0.07, 0.98), (0.02, 1.0)]
    zz = np.linspace(0, 1, 40)
    return lathe([(r * float(np.interp(z, [p[1] for p in prof], [p[0] for p in prof])) , h * z) for z in zz], n)


def taj():
    reset({"color": (0.86, 0.83, 0.86), "power": 0.72, "start": 260, "density": 0.0004})
    marble = surface("marble", "#f6f1ea", "#e4dcd2", 0.09, 0.32, 0.01, 4, blocks=(1.9, 0.95, 0.018, 0.8), dirt=(0.88, 0.4))
    plain = surface("plain", "#f7f2ec", "#e9e2d8", 0.12, 0.3, 0.01, 3, dirt=(0.9, 0.5))
    shade = surface("shade", "#e9e0d6", "#d5cabd", 0.3, 0.5)
    inlay = surface("inlay", "#6f6a62", "#54504a", 0.8, 0.5)
    door = surface("door", "#5a4b40", "#3b322b", 0.8, 0.6)
    goldm = surface("gold", "#ffc24a", "#e09a2a", 0.4, 0.25, metal=1.0)
    red = surface("sandstone", "#b0654a", "#93503a", 0.1, 0.8, 0.02, 3, blocks=(1.6, 0.8, 0.03, 0.65))
    P = {k: [] for k in ("marble", "plain", "shade", "inlay", "door", "gold")}
    base = 7.0
    half, cut, H = 28.5, 7.2, 24.0

    def panel(cx, cy, ang, z, w, h, aw, ah, spring, depth, thick=0.35, band=True):
        wall, niche, ol = arch_wall(w, h, aw, ah, spring, depth)
        P["marble"].append(moved(wall, (cx, cy, z), ang))
        P["shade"].append(moved(niche, (cx, cy, z), ang))
        # Inner doorway with a lattice screen.
        dw, dh = aw * 0.42, ah * 0.52
        w2, n2, _ = arch_wall(aw * 0.62, ah * 0.7, dw, dh, dh * 0.62, 0.5)
        P["plain"].append(moved((w2[0] + np.array([0, depth - 0.12, 0]), w2[1]), (cx, cy, z), ang))
        P["door"].append(moved((n2[0] + np.array([0, depth - 0.13, 0]), n2[1]), (cx, cy, z), ang))
        if band:  # calligraphy band: a dark line framing the arch
            m, tk = 0.42 * min(1, w / 14), 0.16 * min(1.5, w / 10)
            for a, b in (((-w / 2 + m, 0.3), (-w / 2 + m, h - m)), ((w / 2 - m, 0.3), (w / 2 - m, h - m)), ((-w / 2 + m, h - m), (w / 2 - m, h - m))):
                P["inlay"].append(moved(beam((a[0], -0.03, a[1]), (b[0], -0.03, b[1]), tk, 0.06), (cx, cy, z), ang))
            for a, b in zip(ol[1:-2], ol[2:-1]):
                P["inlay"].append(moved(beam((a[0] * 1.05, -0.03, a[1] * 1.02), (b[0] * 1.05, -0.03, b[1] * 1.02), tk * 0.8, 0.06), (cx, cy, z), ang))

    def place(lx, ly, q):
        p = rotz(np.array([[lx, ly, 0]]), q * math.pi / 2)[0]
        return p[0], p[1], q * math.pi / 2

    for q in range(4):
        # Great portal, standing proud of the wall and rising above the roof.
        x, y, a = place(0, -half - 1.4, q)
        panel(x, y, a, base, 19.5, 31.0, 13.6, 25.0, 15.5, 6.5)
        P["marble"].append(moved(box(19.5, 8, 0.8), (*place(0, -half + 2.6, q)[:2], base + 31.0), a))
        for s in (-1, 1):
            P["marble"].append(moved(box(0.02, 9.0, 31.0), (*place(s * 9.75, -half + 3.1, q)[:2], base), a))
            for lv in (0, 1):  # side niches in two storeys
                x, y, a = place(s * 15.5, -half, q)
                panel(x, y, a, base + lv * 12.0, 11.6, 12.0, 6.6, 9.4, 5.6, 3.0)
            # Slim corner shafts with buds.
            sx, sy, _ = place(s * 9.9, -half - 1.5, q)
            P["plain"].append(moved(cyl(0.42, 0.36, 36.5, 10), (sx, sy, base)))
            P["plain"].append(moved(onion(0.7, 1.8, 12), (sx, sy, base + 36.3)))
            P["gold"].append(moved(cyl(0.1, 0.02, 1.6, 6), (sx, sy, base + 38)))
        # Chamfered corner.
        c = half - cut / 2
        x, y, _ = place(c, -c, q)
        for lv in (0, 1):
            panel(x, y, q * math.pi / 2 + math.pi / 4, base + lv * 12.0, cut * math.sqrt(2) - 0.6, 12.0, 5.6, 9.2, 5.4, 2.4)
        for u in (-1, 1):
            ex, ey, _ = place(half - (0 if u > 0 else cut), -(half - (cut if u > 0 else 0)), q)
            P["plain"].append(moved(cyl(0.45, 0.4, H + 5.2, 10), (ex, ey, base)))
            P["plain"].append(moved(onion(0.68, 1.7, 12), (ex, ey, base + H + 5)))
    # Roof, parapet, plinth.
    oct_ = [(half, -half + cut), (half, half - cut), (half - cut, half), (-half + cut, half), (-half, half - cut), (-half, -half + cut), (-half + cut, -half), (half - cut, -half)]
    P["plain"].append((np.array([(x, y, base + H) for x, y in oct_]), [tuple(range(8))]))
    for i in range(8):
        a, b = oct_[i], oct_[(i + 1) % 8]
        P["marble"].append(beam((*a, base + H + 0.7), (*b, base + H + 0.7), 0.5, 1.5))
        P["inlay"].append(beam((a[0] * 1.012, a[1] * 1.012, base + H + 0.35), (b[0] * 1.012, b[1] * 1.012, base + H + 0.35), 0.14, 0.2))
    P["marble"].append(box(95, 95, base))
    P["marble"].append(moved(box(96.2, 96.2, 0.5), (0, 0, base - 0.9)))
    for q in range(4):
        for i in range(17):
            x, y, a = place(-44 + i * 5.5, -47.55, q)
            w2, n2, _ = arch_wall(4.6, 5.4, 3.0, 4.5, 2.9, 0.5)
            P["shade"].append(moved(n2, (x, y, 0.4), a))
            P["marble"].append(moved(w2, (x, y, 0.4), a))
    # Drum, great dome with lotus cap and finial.
    P["marble"].append(moved(cyl(9.9, 9.9, 9.5, 48), (0, 0, base + H)))
    for zz, rr in ((base + H + 7.6, 10.15), (base + H + 9.2, 10.4)):
        P["inlay"].append(moved(cyl(rr, rr, 0.35, 48), (0, 0, zz)))
    P["plain"].append(moved(onion(9.9, 23.5, 72), (0, 0, base + H + 9.4)))
    P["plain"].append(moved(lathe([(3.3, 0), (3.6, 0.4), (2.0, 1.2), (0.7, 1.9), (0.3, 2.2)], 24), (0, 0, base + H + 30.6)))
    P["gold"].append(moved(lathe([(0.35, 0), (0.7, 0.8), (0.25, 1.6), (0.55, 2.4), (0.2, 3.2), (0.4, 4.0), (0.1, 5.0), (0.03, 7.4)], 16), (0, 0, base + H + 32.4)))
    # Four kiosks round the dome.
    for sx in (-1, 1):
        for sy in (-1, 1):
            cx, cy, zz = sx * 15.2, sy * 15.2, base + H
            for i in range(8):
                a = i * math.pi / 4 + math.pi / 8
                P["plain"].append(moved(cyl(0.38, 0.36, 5.6, 8), (cx + math.cos(a) * 3.6, cy + math.sin(a) * 3.6, zz + 1)))
                w2, n2, _ = arch_wall(2.95, 2.3, 2.2, 1.9, 0.5, 0.35)
                P["plain"].append(moved(w2, (cx + math.cos(a + math.pi / 8) * 3.45, cy + math.sin(a + math.pi / 8) * 3.45, zz + 4.8), a + math.pi / 8 + math.pi / 2))
            P["marble"] += [moved(cyl(4.5, 4.5, 1.1, 24), (cx, cy, zz)), moved(cyl(5.4, 4.2, 0.45, 24), (cx, cy, zz + 7.0))]
            P["plain"].append(moved(onion(4.1, 7.4, 36), (cx, cy, zz + 7.4)))
            P["gold"].append(moved(lathe([(0.15, 0), (0.32, 0.4), (0.1, 0.9), (0.02, 2.6)], 10), (cx, cy, zz + 14.6)))
            # Minarets on the plinth corners.
            mx, my = sx * 44, sy * 44
            P["marble"].append(moved(cyl(2.75, 1.85, 33, 28), (mx, my, base)))
            for z in (11, 22, 32.6):
                P["plain"].append(moved(lathe([(2.2, 0), (3.5, 1.0), (3.5, 1.5), (2.0, 1.5)], 28), (mx, my, base + z)))
                P["inlay"].append(moved(cyl(2.55 - z * 0.02, 2.55 - z * 0.02, 0.2, 28), (mx, my, base + z - 0.9)))
                for i in range(20):
                    a = i / 20 * math.tau
                    P["plain"].append(moved(box(0.16, 0.16, 1.0), (mx + math.cos(a) * 3.35, my + math.sin(a) * 3.35, base + z + 1.5)))
                P["plain"].append(moved(lathe([(3.45, 0), (3.45, 0.15), (3.2, 0.15)], 28), (mx, my, base + z + 2.4)))
            for i in range(8):
                a = i * math.pi / 4
                P["plain"].append(moved(cyl(0.2, 0.2, 3.6, 8), (mx + math.cos(a) * 1.9, my + math.sin(a) * 1.9, base + 34)))
            P["plain"] += [moved(cyl(2.9, 2.3, 0.3, 24), (mx, my, base + 37.6)), moved(onion(2.1, 3.9, 28), (mx, my, base + 37.9))]
            P["gold"].append(moved(cyl(0.12, 0.02, 2, 6), (mx, my, base + 41.6)))
    mats = dict(marble=marble, plain=plain, shade=shade, inlay=inlay, door=door, gold=goldm)
    for k, ps in P.items():
        o = obj(join(ps), mats[k], name=k)
        if k in ("plain", "gold"):
            o.data.shade_smooth()
            md = o.modifiers.new("e", "EDGE_SPLIT")
            md.split_angle = math.radians(35)

    # Garden: long pool, sandstone paths, cypress rows, lawns.
    obj(plane(-3000, -800, 3000, 4000, -0.6), surface("ground", "#7f8c56", "#66774a", 0.01, 0.95))
    obj(box(130, 116, 0.8), red, (0, 0, -0.4))
    lawn = surface("lawn", "#6a9634", "#4c7c28", 0.06, 0.9, 0.12, 6)
    obj(plane(-5.4, -300, 5.4, -66, -0.35), water("pool", "#16323a", 0.02, 0.012, 0.8, (1, 0.5, 1)))
    for s in (-1, 1):
        obj(box(1.5, 234, 0.5), plain, (s * 6.1, -183, -0.5))
        obj(plane(s * 6.8, -300, s * 13.5, -60, -0.1), red)
        obj(plane(s * 13.5, -300, s * 130, -60, -0.12), lawn)
        obj(plane(s * 9.0, -300, s * 11.6, -60, -0.05), lawn)
    leaf = foliage("leaf", "#3f7426", "#93b946")
    dark = foliage("cy", "#1f4a22", "#4f7f33", trans=0.3)
    bark = surface("bark", "#6a5540", "#453728", 2, 0.9, 0.05, 12)
    cyp = make_cypress(dark, 5.2, 0.85, 9000, 0.13)
    kinds = [make_tree(leaf, bark, 13, 7, 0.45, 16000, 0.42, 41, 13), make_tree(leaf, bark, 10, 5.5, 0.35, 14000, 0.4, 42, 12)]
    r = random.Random(8)
    for s in (-1, 1):
        for y in range(-292, -66, 9):
            instance(cyp, (s * 10.3, y, 0), r.random() * 6, r.uniform(0.85, 1.05))
    for i in range(170):
        x, y = r.uniform(34, 230) * r.choice((-1, 1)), r.uniform(-280, 160)
        if abs(x) > 72 or y < -80:
            if abs(x) < 34 + (y + 280) * 0.17 and y < -70:
                continue
            instance(r.choice(kinds), (x, y, 0), r.random() * 6, r.uniform(0.7, 1.05))
    sky(26, -122, 0.055, 0.6, 0.75, seed=11.4, dust=0.5, tint=(1.0, 0.9, 0.82), cloud_power=1.05)
    sun(23, -122, 5.0, (1, 0.8, 0.58))
    camera((0, -222, 5.2), (0, 0, 35.5), 33)
    shot("india", exposure=0.95)


ALL = dict(indonesia=monas, france=eiffel, japan=fuji, india=taj)
for name in ONLY or ALL:
    ALL[name]()
