"""South Korea, the Philippines, Vietnam, Türkiye and Australia."""
from stage import *  # noqa: F401,F403
from lib import gable, prism  # noqa: E402


# ------------------------------------------------------------------ shared pieces
def grid(xs, ys, Z):
    X, Y = np.meshgrid(xs, ys, indexing="ij")
    n, m = len(xs), len(ys)
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m - 1), indexing="ij")
    a = (i * m + j).ravel()
    return np.stack([X.ravel(), Y.ravel(), Z.ravel()], 1), np.stack([a, a + m, a + m + 1, a + 1], 1).tolist()


def noise_node(t, scale, detail=8.0, rough=0.65, coord=None):
    n = N(t, "TexNoise", inp={"Scale": scale, "Detail": detail, "Roughness": rough})
    link(t, coord or N(t, "TexCoord").outputs["Object"], n.inputs["Vector"])
    return n.outputs["Fac"]


def two(t, fac, a, b, lo=0.32, hi=0.68):
    r = N(t, "ValToRGB")
    e = r.color_ramp.elements
    e[0].position, e[1].position, e[0].color, e[1].color = lo, hi, lin(a), lin(b)
    link(t, fac, r.inputs[0])
    return r.outputs[0]


def blend(t, fac, a, b):
    m = N(t, "Mix", data_type="RGBA")
    link(t, fac, m.inputs[0])
    link(t, a, m.inputs[6])
    link(t, b, m.inputs[7])
    return m.outputs[2]


def steep(name, rock, green, scale, limit=0.6, soft=0.14, bump=1.0, streak=None):
    """Rock on the steep parts, green on the rest."""
    m, t = nodes(name)
    tc = N(t, "TexCoord").outputs["Object"]
    big, small = noise_node(t, scale, coord=tc), noise_node(t, scale * 9, coord=tc)
    r = two(t, big, *rock)
    if streak:  # dark water marks running down the cliffs
        mp = N(t, "Mapping")
        mp.inputs["Scale"].default_value = (1, 1, 0.12)
        link(t, tc, mp.inputs[0])
        k = two(t, noise_node(t, streak[0], coord=mp.outputs[0]), streak[1], "#ffffff", 0.38, 0.6)
        mx = N(t, "Mix", data_type="RGBA", blend_type="MULTIPLY")
        mx.inputs[0].default_value = 0.8
        link(t, r, mx.inputs[6])
        link(t, k, mx.inputs[7])
        r = mx.outputs[2]
    g = two(t, small, *green)
    nz = N(t, "SeparateXYZ")
    link(t, N(t, "NewGeometry").outputs["Normal"], nz.inputs[0])
    j = N(t, "Math", operation="MULTIPLY_ADD", inp={1: 0.9, 2: -0.45})
    link(t, big, j.inputs[0])
    s = N(t, "Math", operation="ADD")
    link(t, nz.outputs[2], s.inputs[0])
    link(t, j.outputs[0], s.inputs[1])
    f = N(t, "MapRange", inp={1: limit - soft, 2: limit + soft})
    link(t, s.outputs[0], f.inputs[0])
    p = N(t, "BsdfPrincipled", inp={"Roughness": 0.88, "Specular IOR Level": 0.25})
    link(t, blend(t, f.outputs[0], r, g), p.inputs["Base Color"])
    b = N(t, "Bump", inp={"Strength": 0.8, "Distance": bump})
    link(t, small, b.inputs["Height"])
    link(t, b.outputs[0], p.inputs["Normal"])
    finish(t, p.outputs[0])
    return m


def sails(name, a, b):
    m, t = nodes(name)
    col = two(t, noise_node(t, 0.5), a, b)
    p = N(t, "BsdfPrincipled", inp={"Roughness": 0.8})
    tr = N(t, "BsdfTranslucent")
    link(t, col, p.inputs["Base Color"])
    link(t, col, tr.inputs[0])
    mix = N(t, "MixShader", inp={0: 0.4})
    link(t, p.outputs[0], mix.inputs[1])
    link(t, tr.outputs[0], mix.inputs[2])
    finish(t, mix.outputs[0])
    return m


def make_palm(leaf, bark, height=11.0, seed=1, fronds=20, spread=4.6):
    """Coconut palm: ringed leaning trunk and feathered fronds."""
    r = random.Random(seed)
    lean = r.uniform(0.6, 1.8)
    path = [(lean * (t / 9) ** 1.8, 0, height * t / 9 - 0.3) for t in range(10)]
    trunk = tube(path, [0.26 - 0.012 * i for i in range(10)], 9)
    top = np.array(path[-1])
    v, f = [], []
    for k in range(fronds):
        a = k * 2.4 + r.uniform(-0.2, 0.2)
        up = 1.15 - 1.5 * k / fronds + r.uniform(-0.1, 0.1)
        L = spread * r.uniform(0.85, 1.1)
        out = np.array([math.cos(a), math.sin(a), 0])
        side = np.array([-math.sin(a), math.cos(a), 0])
        pts = [top + out * L * (s * 0.95) * (1 - 0.25 * max(up, 0) * (1 - s)) + np.array([0, 0, L * (up * s * 0.75 - 0.95 * s * s * (0.65 + 0.3 * s))]) for s in np.linspace(0, 1, 34)]
        for i in range(2, 33):
            s = i / 33
            w = 0.95 * math.sin(math.pi * min(1, s * 0.88 + 0.13)) ** 0.7
            fw = pts[min(i + 1, 33)] - pts[i - 1]
            fw = fw / np.linalg.norm(fw)
            for sg in (-1, 1):
                d = side * sg * 0.86 + fw * 0.55 + np.array([0, 0, -0.5 - r.random() * 0.25])
                tip = pts[i] + d * w
                b = len(v)
                v += [pts[i] - fw * 0.05, pts[i] + fw * 0.05, pts[i] * 0.45 + tip * 0.55 + fw * 0.055, tip, pts[i] * 0.45 + tip * 0.55 - fw * 0.045]
                f += [(b, b + 1, b + 2, b + 4), (b + 4, b + 2, b + 3)]
    o = obj((np.array(v), f), leaf, name=f"palm{seed}")
    t = obj(trunk, bark, smooth_=True, name=f"trunk{seed}")
    for x in (o, t):
        x.location = (0, 0, -5000)
    return o, t


def plant(pair, at, rot, s):
    for o in pair:
        instance(o, at, rot, s)


# ================================================================== South Korea: N Seoul Tower above Bukchon
def giwa(w, d, h, over=1.0):
    """Korean tiled gable-and-hip roof: concave slopes, lifted corners, raised tile rows. Ridge along x."""
    W, D = w / 2 + over, d / 2 + over
    tiles, ridge, under = [], [], []

    def at(u, t, s):
        # u along the eave -1..1, t eave 0 .. ridge 1
        run = W * (1 - 0.1 * t)
        lift = 0.42 * abs(u) ** 3 * (1 - t) ** 1.5 + 0.16 * abs(u) ** 2 * t
        return np.array([u * run, s * D * (1 - t), h * (t * 0.62 + t * t * 0.38) + lift])

    us, ts = np.linspace(-1, 1, 25), np.linspace(0, 1, 9)
    for s in (-1, 1):
        v = [at(u, t, s) for u in us for t in ts]
        n = len(ts)
        f = [(i * n + j, (i + 1) * n + j, (i + 1) * n + j + 1, i * n + j + 1) for i in range(len(us) - 1) for j in range(n - 1)]
        tiles.append((np.array(v), f))
        under.append((np.array(v) - np.array([0, 0, 0.16]), f))
        count = int(W * 2 / 0.3)
        for i in range(count + 1):
            u = i / count * 2 - 1
            tiles.append(tube([at(u, t, s) + np.array([0, 0, 0.03]) for t in ts], [0.075] * len(ts), 6))
            e = at(u, 0, s)
            tiles.append(moved(cyl(0.095, 0.095, 0.07, 8), (0, 0, 0)))
            c = tiles.pop()
            tiles.append((np.array(c[0])[:, [0, 2, 1]] * np.array([1, -s, 1]) + e + np.array([0, 0, 0.02]), c[1]))
    ridge.append(tube([at(u, 1, 1) + np.array([0, 0, 0.18]) for u in np.linspace(-1.02, 1.02, 13)], [0.2] * 13, 8))
    for s in (-1, 1):
        for q in (-1, 1):
            ridge.append(tube([at(q * 0.985, t, s) + np.array([0, 0, 0.12]) for t in ts], [0.14] * len(ts), 8))
    return join(tiles), join(ridge), join(under)


def seoul():
    reset({"color": (0.66, 0.76, 0.92), "power": 0.74, "start": 300, "density": 0.0002})
    n = Noise(3)
    # Namsan: a long wooded hill.
    xs, ys = np.linspace(-2600, 2600, 170), np.linspace(900, 2700, 90)
    X, Y = np.meshgrid(xs, ys, indexing="ij")
    top = lambda X, Y: 122 * np.exp(-((X - 30) / 620) ** 2 - ((Y - 1650) / 420) ** 2) + 72 * np.exp(-((X + 760) / 520) ** 2 - ((Y - 1700) / 380) ** 2) + 58 * np.exp(-((X - 900) / 480) ** 2 - ((Y - 1750) / 380) ** 2)
    H = lambda X, Y: top(X, Y) * (0.86 + 0.28 * n(X / 210, Y / 210, 1.0, 4)) - 6
    obj(grid(xs, ys, H(X, Y)), surface("hill", "#5b6a2c", "#8a6a2c", 0.02, 0.95), smooth_=True)
    bark = surface("bark", "#5a4838", "#3a2e25", 2, 0.9, 0.05, 12)
    tones = [("#3f6b26", "#86a53d"), ("#a9531f", "#dd9440"), ("#a33a22", "#d0683a"), ("#b98a2a", "#e6c65a"), ("#5d7d2a", "#b0b445")]
    kinds = [make_tree(foliage(f"leaf{i}", a, b), bark, 14, 6.5, 0.4, 3600, 0.75, 50 + i, 10) for i, (a, b) in enumerate(tones)]
    r = random.Random(4)
    placed = 0
    while placed < 8500:
        x, y = r.gauss(30, 800), r.uniform(960, 1720)
        z = float(H(np.array(x), np.array(y)))
        if z < 12:
            continue
        pick = r.choices(range(5), (7, 1.8, 1.2, 1.8, 5))[0]
        instance(kinds[pick], (x, y, z - 1.5), r.random() * 6, r.uniform(0.8, 1.35))
        placed += 1

    # The tower: tapered concrete shaft, two-tier observatory, steel mast.
    z0 = float(H(np.array(30.0), np.array(1630.0))) - 4
    K = 2.25
    at = (30, 1630, z0)
    white = surface("concrete", "#f2efe8", "#dcd8ce", 0.08, 0.6, 0.02, 2, dirt=(0.86, 0.25))
    dark = plain_glass("pod glass", "#1d3346")
    steel = surface("steel", "#e9ecef", "#c5cbd1", 0.3, 0.35, metal=0.4)
    red = surface("mast red", "#d8402c", "#c23322", 0.3, 0.45)
    obj(lathe([(15, 0), (14.5, 7), (9, 8), (7.6, 14), (6.3, 40), (5.5, 80), (5.2, 104)], 48), white, at, 0, K)
    for i in range(12):  # vertical fins
        a = i / 12 * math.tau
        obj(beam((math.cos(a) * 7.7, math.sin(a) * 7.7, 12), (math.cos(a) * 5.5, math.sin(a) * 5.5, 104), 0.9), white, at, 0, K)
    obj(lathe([(5.2, 100), (9, 104), (15.5, 108), (17.5, 110), (17.5, 111.2)], 64, False), white, at, 0, K)
    obj(lathe([(17.2, 111.2), (17.6, 116.5)], 64, False), dark, at, 0, K)
    obj(lathe([(18.2, 116.5), (18.2, 118.4), (16.6, 118.4), (16.2, 119.2)], 64, False), white, at, 0, K)
    obj(lathe([(15.8, 119.2), (16.2, 124.6)], 64, False), dark, at, 0, K)
    obj(lathe([(16.9, 124.6), (16.9, 126.4), (13.5, 127.4), (12.5, 128.2)], 64, False), white, at, 0, K)
    obj(lathe([(11.6, 128.2), (11.2, 132.4)], 64, False), dark, at, 0, K)
    obj(lathe([(12.2, 132.4), (12.2, 133.8), (6, 135.4), (0.01, 135.6)], 64, False), white, at, 0, K)
    for z, rr, k in ((111.2, 17.5, 40), (119.2, 16.1, 40)):
        obj(join([moved(box(0.3, 0.3, 5.4), (math.cos(i / k * math.tau) * rr, math.sin(i / k * math.tau) * rr, z)) for i in range(k)]), steel, at, 0, K)
    seg = [(135, 160, 4.4, 3.2), (160, 184, 2.9, 2.2), (184, 208, 1.9, 1.2), (208, 238, 0.9, 0.35)]
    for i, (a, b, wa, wb) in enumerate(seg):
        parts, steps = [], 6
        for q in range(steps):
            za, zb = a + (b - a) * q / steps, a + (b - a) * (q + 1) / steps
            ra, rb = lerp(wa, wb, q / steps), lerp(wa, wb, (q + 1) / steps)
            ca = [np.array([sx * ra, sy * ra, za]) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            cb = [np.array([sx * rb, sy * rb, zb]) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            for c in range(4):
                d = (c + 1) % 4
                parts += [beam(ca[c], cb[c], 0.75), beam(ca[c], cb[d], 0.4), beam(ca[d], cb[c], 0.4), beam(cb[c], cb[d], 0.5)]
        parts.append(moved(cyl(wa * 0.55, wb * 0.55, b - a, 10), (0, 0, a)))
        obj(join(parts), red if i % 2 else steel, at, 0, K)
    obj(moved(lathe([(9, 0), (9, 1.4), (5, 1.6)], 32), (0, 0, 134.6)), steel, at, 0, K)

    # The city between the village and the hill.
    obj(plane(-3000, 318, 3000, 1200, -0.1), surface("town", "#8f9a7c", "#7b8470", 0.02, 0.95))
    skyline(-1100, 1100, 480, 930, 400, 5, 17, [("#d9d5cb", "#50647a"), ("#c4bdb0", "#46525e"), ("#e6e4de", "#6b8398"), ("#b69a86", "#4a4a52")], 12)

    # Bukchon: tiled houses either side of a lane that falls away toward the hill.
    G = lambda y: -0.12 * y * (1 - y / 320)
    ys2 = np.linspace(-6, 320, 60)
    obj(grid(np.linspace(-240, 240, 3), ys2, np.repeat(G(ys2)[None, :], 3, 0) - 0.1), surface("yard", "#a89a82", "#8b7d68", 0.3, 0.95))
    lane = surface("lane", "#b5aea3", "#938c82", 0.6, 0.85, 0.02, 5, blocks=(0.8, 0.4, 0.03, 0.6))
    obj(grid(np.linspace(-2.6, 2.6, 2), ys2, np.repeat(G(ys2)[None, :], 2, 0)), lane)
    tile = surface("giwa", "#707a84", "#4c555e", 1.3, 0.55, 0.01, 8)
    cap = surface("ridge", "#767e85", "#525a62", 2.0, 0.6)
    wood = surface("wood", "#7a4a2a", "#5b331b", 2.2, 0.55, 0.01, 9)
    plaster = surface("plaster", "#f4ecdc", "#e2d6c0", 0.8, 0.9)
    stone = surface("wall stone", "#b9ab98", "#94846f", 0.9, 0.9, 0.03, 5, blocks=(0.55, 0.32, 0.05, 0.62))
    paper = plain_glow("paper", "#ffe9bd", 0.25)
    dims = [(9.5, 5.6, 2.0), (7.6, 5.2, 1.9), (11.5, 6.2, 2.2)]
    roofs = [giwa(w, d, h) for w, d, h in dims]
    protos = []
    for (w, d, h), parts in zip(dims, roofs):
        g = [obj(parts[0], tile), obj(parts[1], cap, smooth_=True), obj(parts[2], wood)]
        wall = [moved(box(w, d, 2.7), (0, 0, 0))]
        g.append(obj(join(wall), plaster))
        posts, doors = [], []
        k = int(w / 1.6)
        for i in range(k + 1):
            for s in (-1, 1):
                posts.append(moved(box(0.2, 0.2, 2.8), (-w / 2 + w * i / k, s * d / 2, 0)))
        for i in range(4):
            for s in (-1, 1):
                posts.append(moved(box(0.2, 0.2, 2.8), (s * w / 2, -d / 2 + d * i / 3, 0)))
        for zz in (0.3, 1.05, 2.2, 2.68):
            posts += [moved(box(w + 0.14, d + 0.14, 0.13), (0, 0, zz))]
        for i in range(k):
            if i % 2:
                doors.append(moved(box(w / k - 0.35, d + 0.09, 1.0), (-w / 2 + w * (i + 0.5) / k, 0, 1.15)))
        for i in range(3):
            doors.append(moved(box(w + 0.09, d / 3 - 0.5, 0.95), (0, -d / 2 + d * (i + 0.5) / 3, 1.18)))
        g += [obj(join(posts), wood), obj(join(doors), paper)]
        zs = [2.72, 2.72, 2.72, 0, 0, 0]
        for o, z in zip(g, zs):
            o.location = (0, 0, -5000)
            o["dz"] = z
        protos.append(g)

    def house(kind, x, y, turn, lift=0.0):
        for o in protos[kind]:
            instance(o, (x, y, G(y) + 0.9 + lift + o["dz"]), turn)
        w, d, _ = dims[kind]
        obj(box(w + 0.8, d + 0.8, 1.6), stone, (x, y, G(y) - 0.7 + lift), turn)

    q = math.pi / 2
    for i in range(26):
        y = 13 + i * 11.5
        for s in (-1, 1):
            house((i + (s > 0)) % 3, s * (6.6 + 0.4 * (i % 2)), y + (3.5 if s > 0 else 0), q + r.uniform(-0.04, 0.04))
            for c in range(1, min(17, 5 + int(y * 0.055))):
                if r.random() < 0.9:
                    house(r.randrange(3), s * (7 + c * 11.5) + r.uniform(-1, 1), y + r.uniform(-2, 2), r.choice((0, q)) + r.uniform(-0.08, 0.08), r.uniform(-0.2, 0.5) + c * 0.1)
            obj(box(0.5, 11.4, 1.9), stone, (s * 2.9, y + 2, G(y + 2)))
            obj(box(0.75, 11.4, 0.16), tile, (s * 2.9, y + 2, G(y + 2) + 1.9))
    maple = [make_tree(foliage("maple", "#c23a17", "#ff9a3a"), bark, 7.5, 3.8, 0.22, 11000, 0.2, 61, 12), make_tree(foliage("ginkgo", "#e0a01e", "#ffe066"), bark, 8.5, 3.4, 0.24, 11000, 0.2, 62, 12)]
    for i in range(150):
        y = r.uniform(70, 315)
        instance(maple[r.randrange(2)], (r.uniform(-1, 1) * (y * 0.62 + 20), y, G(y)), r.random() * 6, r.uniform(0.7, 1.2))
    for x, y, k, s in ((-21, 36, 0, 0.95), (13.5, 33, 1, 0.9), (-9.5, 58, 1, 0.8), (30, 58, 0, 1.1), (-34, 60, 1, 1.1), (11, 74, 1, 0.9), (-24, 88, 0, 1.0), (40, 96, 1, 1.1), (-48, 100, 0, 1.1)):
        instance(maple[k], (x, y, G(y) + 0.2), x, s)
    sky(34, -130, 0.055, 0.62, 0.8, seed=3.7, dust=0.25, cloud_power=1.05)
    sun(30, -122, 5.0, (1, 0.88, 0.7))
    camera((0, -10, 5.4), (12, 600, 73), 27.5)
    shot("south-korea", exposure=0.95)


def plain_glass(name, colour):
    m, t = nodes(name)
    p = N(t, "BsdfPrincipled", inp={"Base Color": lin(colour), "Roughness": 0.08, "Specular IOR Level": 0.9, "Metallic": 0.35})
    finish(t, p.outputs[0])
    return m


def plain_glow(name, colour, power):
    m, t = nodes(name)
    p = N(t, "BsdfPrincipled", inp={"Base Color": lin(colour), "Roughness": 0.8})
    p.inputs["Emission Color"].default_value = lin(colour)
    p.inputs["Emission Strength"].default_value = power
    finish(t, p.outputs[0])
    return m


# ================================================================== Philippines: Mayon behind the Cagsawa belfry
def mayon():
    reset({"color": (0.62, 0.76, 0.94), "power": 0.75, "start": 700, "density": 0.000028})
    n = Noise(11)
    cx, cy, top = -900, 9600, 2820
    xs, ys = np.linspace(-13000, 13000, 420), np.linspace(1400, 20000, 380)
    X, Y = np.meshgrid(xs, ys, indexing="ij")
    dx, dy = X - cx, Y - cy
    d, a = np.hypot(dx, dy), np.arctan2(dy, dx)
    cone = top * 1.06 * np.exp(-((d / 2750) ** 0.9))
    cone = np.minimum(cone, top - 30 + 26 * np.sin(a * 3 + 1) - np.clip(170 - d, 0, 170) * 0.5)
    ca, sa = np.cos(a), np.sin(a)
    gully = n(ca * 5 + 20, sa * 5 + d / 9000, 1.0, 4) - 0.5
    fine = n(ca * 16 + 9, sa * 16 + d / 5200, 1.0, 4) - 0.5
    ridge = np.abs(n(ca * 10 + 40, sa * 10 + 3 + d / 8000, 1.0, 3) - 0.5) - 0.12
    body = smooth(d, 150, 1500) * np.exp(-d / 5200)
    cone = cone + (gully * 420 + fine * 210 + ridge * 420) * body
    hills = 190 * np.clip(n(X / 1500 + 5, Y / 1500, 1.0, 5) - 0.44, 0, 1) * 3 * smooth(Y, 1900, 3600) * (1 - smooth(Y, 6000, 8200))
    Z = np.maximum(cone - 130, -30) + hills - 20

    m, t = nodes("mayon")
    tc = N(t, "TexCoord").outputs["Object"]
    big, small = noise_node(t, 0.0012, coord=tc), noise_node(t, 0.011, coord=tc)
    sep = N(t, "SeparateXYZ")
    link(t, tc, sep.inputs[0])
    j = N(t, "Math", operation="MULTIPLY_ADD", inp={1: 1500.0, 2: -750.0})
    link(t, big, j.inputs[0])
    h = N(t, "Math", operation="ADD")
    link(t, sep.outputs[2], h.inputs[0])
    link(t, j.outputs[0], h.inputs[1])
    mr = N(t, "MapRange", inp={1: 0.0, 2: 2500.0})
    link(t, h.outputs[0], mr.inputs[0])
    ramp = N(t, "ValToRGB")
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0.05, lin("#3d6b24")
    e[1].position, e[1].color = 1.0, lin("#8d7466")
    for pos, c in ((0.3, "#47702a"), (0.48, "#6f7a3a"), (0.62, "#75604e"), (0.82, "#5d4c46")):
        x = ramp.color_ramp.elements.new(pos)
        x.color = lin(c)
    link(t, mr.outputs[0], ramp.inputs[0])
    mul = N(t, "Mix", data_type="RGBA", blend_type="MULTIPLY")
    mul.inputs[0].default_value = 1
    link(t, ramp.outputs[0], mul.inputs[6])
    link(t, two(t, small, "#8a8a8a", "#ffffff", 0.3, 0.62), mul.inputs[7])
    p = N(t, "BsdfPrincipled", inp={"Roughness": 0.9, "Specular IOR Level": 0.2})
    link(t, mul.outputs[2], p.inputs["Base Color"])
    b = N(t, "Bump", inp={"Strength": 0.8, "Distance": 38.0})
    link(t, small, b.inputs["Height"])
    link(t, b.outputs[0], p.inputs["Normal"])
    finish(t, p.outputs[0])
    obj(grid(xs, ys, Z), m, smooth_=True)

    # Steam drifting off the crater.
    m, t = nodes("steam")
    tc = N(t, "TexCoord")
    nn = noise_node(t, 3.2, 7.0, 0.62, tc.outputs["Object"])
    ln = N(t, "VectorMath", operation="LENGTH")
    link(t, tc.outputs["Object"], ln.inputs[0])
    edge = N(t, "MapRange", inp={1: 0.35, 2: 1.0, 3: 0.32, 4: -0.42})
    link(t, ln.outputs["Value"], edge.inputs[0])
    s = N(t, "Math", operation="ADD")
    link(t, nn, s.inputs[0])
    link(t, edge.outputs[0], s.inputs[1])
    den = N(t, "MapRange", inp={1: 0.46, 2: 0.75, 3: 0.0, 4: 0.011})
    link(t, s.outputs[0], den.inputs[0])
    vol = N(t, "VolumePrincipled", inp={"Color": (1, 1, 1, 1), "Anisotropy": 0.25})
    link(t, den.outputs[0], vol.inputs["Density"])
    vol.inputs["Emission Color"].default_value = (0.8, 0.88, 1, 1)
    em = N(t, "Math", operation="MULTIPLY", inp={1: 0.22})
    link(t, den.outputs[0], em.inputs[0])
    link(t, em.outputs[0], vol.inputs["Emission Strength"])
    link(t, vol.outputs[0], N(t, "OutputMaterial").inputs["Volume"])
    o = obj(ico(1.0, 3), m)
    o.location, o.scale, o.rotation_euler = (cx + 760, cy - 150, top - 70), (1150, 420, 270), (0, math.radians(-13), 0)

    # Flooded rice terraces between the ruin and the groves.
    obj(plane(-400, 98, 400, 168, -0.12), water("paddy", "#5f8f86", 0.03, 0.02, 1.5))
    bund = surface("bund", "#6f9a35", "#4c7c26", 0.4, 0.95, 0.1, 3)
    for y in (98, 124, 158):
        obj(box(800, 1.3, 0.35, 0.12), bund, (0, y, -0.2), 0.015 * (y % 3 - 1))
    for x in (-95, -38, 30, 88):
        obj(box(1.1, 70, 0.33, 0.12), bund, (x, 133, -0.2), 0.12)

    # Coconut groves on the plain.
    leaf = foliage("palm leaf", "#3f7d22", "#a4c63e", trans=0.4)
    bark = surface("palm bark", "#a08a6c", "#75624b", 3, 0.9, 0.03, 8, stretch=(1, 1, 5))
    palms = [make_palm(leaf, bark, 13, 1), make_palm(leaf, bark, 10.5, 2), make_palm(leaf, bark, 15, 3)]
    tree = [make_tree(foliage("tree", "#2f6420", "#86ac38"), bark, 10, 6, 0.35, 5200, 0.55, 71, 11), make_tree(foliage("tree b", "#44771f", "#b1c545"), bark, 8, 5, 0.3, 4600, 0.5, 72, 10)]
    r = random.Random(9)
    obj(plane(-14000, -60, 14000, 2600, -0.3), surface("plain", "#6f9a35", "#4c7c26", 0.012, 0.95, 0.3, 0.5))
    for i in range(3000):
        y = 172 + 1500 * r.random() ** 1.5
        x = r.uniform(-1, 1) * (y * 0.62 + 60)
        if r.random() < 0.45:
            plant(r.choice(palms), (x, y, -0.3), r.random() * 6, r.uniform(0.85, 1.25))
        else:
            instance(r.choice(tree), (x, y, -3.6), r.random() * 6, r.uniform(0.8, 1.3))
    for x, y, k, s, a in ((-31, 66, 0, 1.05, 3.4), (-36.5, 73, 2, 1.0, 2.4), (-25.5, 88, 1, 1.05, 0.3), (-43, 80, 1, 1.15, 1.0), (41, 82, 2, 1.0, 3.0), (47, 74, 0, 1.0, 0.5), (36, 96, 1, 1.1, 5.0), (54, 92, 2, 1.1, 2.0)):
        plant(palms[k], (x, y, -0.2), a, s)

    # The belfry: all that the 1814 eruption left of Cagsawa church.
    stone = surface("lava stone", "#a8977f", "#6a5d4e", 0.5, 0.95, 0.09, 3.2, blocks=(0.95, 0.5, 0.05, 0.6), dirt=(0.55, 0.45))
    moss = surface("moss", "#5d7f2c", "#3a5a1f", 1.6, 0.95, 0.1, 6)
    bx, by, turn = 12.5, 50, 0.42
    W = 5.6

    def storey(z, w, h, ow, oh, sill):
        """Hollow square storey with an arched opening in every face."""
        th = 0.95
        ps = []
        for q in range(4):
            seg = [moved(box((w - ow) / 2, th, h, 0.05), (s * (w + ow) / 4, -w / 2 + th / 2, 0)) for s in (-1, 1)]
            if sill:
                seg.append(moved(box(ow, th, sill, 0.03), (0, -w / 2 + th / 2, 0)))
            crown_ = []
            k = 10
            for i in range(k):
                a0, a1 = math.pi * i / k, math.pi * (i + 1) / k
                x0, x1 = -math.cos(a0) * ow / 2, -math.cos(a1) * ow / 2
                z0, z1 = oh + math.sin(a0) * ow / 2, oh + math.sin(a1) * ow / 2
                vv = [(x0, yy, zz) for yy in (-w / 2, -w / 2 + th) for zz in (z0, h)] + [(x1, yy, zz) for yy in (-w / 2, -w / 2 + th) for zz in (z1, h)]
                crown_.append((np.array(vv), [(0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]))
            ps += [moved(x, (0, 0, z), q * math.pi / 2) for x in seg + crown_]
        ps.append(moved(box(w + 0.6, w + 0.6, 0.42, 0.08), (0, 0, z + h - 0.1)))
        return ps

    ps = storey(0, W, 5.4, 1.7, 2.5, 0) + storey(5.7, W * 0.95, 4.6, 1.6, 2.2, 0.9) + storey(10.6, W * 0.88, 3.7, 1.7, 1.6, 0.7)
    ps += [moved(lathe([(3.1, 0), (2.85, 0.7), (2.0, 1.5), (0.7, 2.0), (0.01, 2.1)], 16), (0, 0, 14.5))]
    for q in range(4):
        for s in (-1, 1):
            ps.append(moved(box(0.7, 0.4, 10.4, 0.05), rotz(np.array([[s * 2.4, -W / 2 - 0.12, 0]]), q * math.pi / 2)[0], q * math.pi / 2))
    tower = obj(join(ps), stone, (bx, by, -0.2), turn)
    wreck = tower.modifiers.new("d", "DISPLACE")
    tex = bpy.data.textures.new("crumble", "CLOUDS")
    tex.noise_scale = 0.8
    wreck.texture, wreck.strength, wreck.mid_level = tex, 0.16, 0.5
    # Broken nave walls and tumbled blocks.
    rub = []
    for i in range(12):
        rub.append(moved(box(1.9, 1.0, 1.0 + 2.6 * abs(math.sin(i * 1.7)) * (1 - i / 14), 0.12), (bx + 4.6 + i * 1.75, by + 2.6 + i * 0.55, -0.2), 0.3 + r.uniform(-0.1, 0.1)))
    for i in range(46):
        s = r.uniform(0.25, 0.85)
        rub.append(moved(ico(s, 1, 0.16, i, 0.7), (bx + r.gauss(1, 6.5), by + r.uniform(-6.5, 2), s * 0.2 - 0.2)))
    obj(join(rub), stone)
    # Ferns and saplings rooted in the masonry.
    c, s_ = math.cos(turn), math.sin(turn)
    bl = []
    for x, y, z, q in ((-2.2, -2.6, 14.9, 0.8), (1.4, -1.2, 16.2, 0.95), (2.4, -2.7, 10.7, 0.6), (-2.7, -2.8, 6.0, 0.55), (2.8, 0.6, 14.6, 0.8), (-1.0, 0.8, 16.3, 0.75), (2.9, -2.7, 5.6, 0.4)):
        bl.append(((bx + x * c - y * s_, by + x * s_ + y * c, z), (q * 1.15, q * 1.15, q * 0.55)))
    obj(crown(bl, 2600, 0.26, 5, 0.0), foliage("fern", "#4c8424", "#b4d24a"))
    blade = foliage("grass", "#5d8f26", "#bcd650", trans=0.4)
    tuft = [make_grass(blade, 3.0, 9000, 0.32, 5), make_grass(blade, 3.0, 9000, 0.22, 6)]
    for i in range(520):
        y = r.uniform(17, 82)
        x = r.uniform(-1, 1) * (y * 0.62 + 6)
        instance(r.choice(tuft), (x, y, -0.32), r.random() * 6, r.uniform(0.9, 1.5))
    bush = [make_tree(foliage("bush", "#3f7a22", "#a3c53f"), bark, 2.6, 1.7, 0.08, 5200, 0.17, 73, 9)]
    petals = [make_tree(foliage(f"wild{i}", a, b), bark, 0.9, 0.75, 0.02, 1500, 0.11, 75 + i, 6) for i, (a, b) in enumerate((("#f2b21c", "#ffe36a"), ("#e0447e", "#ffb0c8"), ("#ffffff", "#f4efd8")))]
    for i in range(34):
        y, kind = r.uniform(22, 84), r.choice(petals)
        x = r.uniform(-1, 1) * (y * 0.62 + 3)
        for k in range(16):
            instance(kind, (x + r.gauss(0, 2.4), y + r.gauss(0, 1.4), -0.12), r.random() * 6, r.uniform(0.16, 0.36))
    for i in range(16):
        y = r.uniform(84, 97)
        instance(bush[0], (r.uniform(-1, 1) * (y * 0.62 + 4), y, -1.1), r.random() * 6, r.uniform(0.6, 1.2))
    sky(38, -128, 0.055, 0.6, 0.8, seed=6.6, dust=0.2, cloud_power=1.05)
    sun(34, -118, 5.0, (1, 0.9, 0.74))
    camera((0, 0, 7.2), (0, 50, 11.0), 32)
    shot("philippines", exposure=0.95)


# ================================================================== Vietnam: junk among the karsts of Hạ Long
def karst(n, R, h, seed, lean=0.0):
    """One limestone tower: undercut at the waterline, fluted cliffs, a rounded wooded top."""
    A, K = 150, 80
    th = np.linspace(0, math.tau, A, endpoint=False)
    tt = np.linspace(0, 1, K)
    T, A_ = np.meshgrid(tt, th, indexing="ij")
    prof = np.interp(T, [0, 0.03, 0.09, 0.2, 0.5, 0.72, 0.86, 0.95, 1.0], [0.9, 0.9, 1.0, 0.99, 0.86, 0.7, 0.5, 0.27, 0.0])
    c, s = np.cos(A_), np.sin(A_)
    big = n(c * 1.5 + seed * 3.7, s * 1.5 + T * 0.9 + seed, 1.0, 3) - 0.5
    flute = n(c * 6 + seed, s * 6 + T * 0.8 + 9, 1.0, 4) - 0.5
    crag = n(c * 13 + T * 6 + seed, s * 13 - T * 5, 1.0, 4) - 0.5
    ledge = n(c * 2.2 + seed * 2, T * 9 + s * 2.2, 1.0, 3) - 0.5
    r = R * prof * (1 + big * 0.95 + flute * 0.42 + crag * 0.2 + ledge * 0.2)
    z = h * T * (1 + 0.3 * (big + 0.1) * T)
    v = np.stack([c * r + lean * h * T**2, s * r * 0.85, z], -1).reshape(-1, 3)
    f = [(k * A + i, k * A + (i + 1) % A, (k + 1) * A + (i + 1) % A, (k + 1) * A + i) for k in range(K - 1) for i in range(A)]
    return v, f


def halong():
    reset({"color": (0.70, 0.82, 0.92), "power": 0.78, "start": 170, "density": 0.00062})
    n = Noise(21)
    rock = steep("karst", ("#a39a89", "#e6dac2"), ("#2c5a1c", "#6d9a34"), 0.035, 0.42, 0.12, 1.4, streak=(0.16, "#6b6a68"))
    bark = surface("bark", "#6a5a48", "#453a2e", 2, 0.9, 0.05, 12)
    scrub = [make_tree(foliage("scrub", "#2c5f1c", "#7fa838"), bark, 7, 4.6, 0.2, 3000, 0.52, 81, 8), make_tree(foliage("scrub b", "#3f7422", "#a8c044"), bark, 6, 4.2, 0.2, 2600, 0.5, 82, 8)]
    r = random.Random(12)

    def island(x, y, towers, wild=1.0):
        for dx, dy, R, h, sd in towers:
            v, f = karst(n, R, h, sd, r.uniform(-0.1, 0.1))
            o = obj((v, f), rock, (x + dx, y + dy, -1.5), smooth_=True)
            me = o.data
            nr = np.empty(len(me.vertices) * 3)
            me.vertices.foreach_get("normal", nr)
            nr = nr.reshape(-1, 3)
            z = v[:, 2]
            ok = np.where((nr[:, 2] > 0.36) & (z > h * 0.1) | ((nr[:, 2] > 0.16) & (z > h * 0.3) & (np.random.default_rng(sd).random(len(v)) < 0.18)))[0]
            count = min(len(ok), int(300 * wild * (R / 40) ** 1.3))
            for i in r.sample(list(ok), count):
                p = v[i]
                instance(r.choice(scrub), (x + dx + p[0], y + dy + p[1], p[2] - 3.4), r.random() * 6, r.uniform(0.55, 1.15) * (0.75 + R / 160))

    island(-150, 330, [(0, 0, 58, 128, 1), (60, 25, 42, 84, 2), (-75, 10, 50, 96, 3)])
    island(168, 380, [(0, 0, 50, 142, 4), (-52, 18, 34, 78, 5), (62, 22, 54, 104, 6)])
    island(16, 760, [(0, 0, 62, 128, 7), (-88, 20, 46, 88, 8), (84, 30, 48, 76, 9)], 0.8)
    island(-330, 820, [(0, 0, 80, 168, 10), (110, 30, 60, 110, 11)], 0.7)
    island(360, 900, [(0, 0, 82, 176, 12), (-120, 20, 56, 112, 13)], 0.7)
    for i in range(12):
        x, y = -1250 + i * 225 + r.uniform(-60, 60), r.uniform(1500, 2500)
        island(x, y, [(0, 0, r.uniform(80, 130), r.uniform(130, 235), 20 + i), (r.uniform(-130, 130), 30, r.uniform(60, 90), r.uniform(80, 140), 40 + i)], 0.25)
    obj(plane(-9000, -60, 9000, 16000, 0), water("bay", "#1f7f78", 0.05, 0.11, 0.42, (1, 0.45, 1), 0.5))

    # The junk: teak hull, two cabin decks, three battened sails.
    teak = surface("teak", "#8f5226", "#5f3114", 0.9, 0.45, 0.02, 5, stretch=(0.25, 3, 6), coat=0.3)
    deck = surface("deck", "#c48a4e", "#9d6936", 1.2, 0.6, 0.01, 6, stretch=(0.3, 4, 1))
    cream = surface("cabin", "#f3e4c6", "#dcc79f", 0.8, 0.6)
    glass = plain_glass("window", "#23404e")
    canvas = sails("canvas", "#b8411c", "#e0762c")
    rope = surface("spar", "#5a3a20", "#3f2814", 1, 0.7)
    parts = {k: [] for k in ("teak", "deck", "cream", "glass", "rope")}
    L = 15.0
    us, vs = np.linspace(-1, 1, 41), np.linspace(0, 1, 9)

    def hull(u, v, s):
        w = 3.7 * (1 - abs(u) ** (3.0 if u > 0 else 5)) ** 0.6 * (0.42 + 0.58 * v**0.55) if abs(u) < 1 else 0.0
        top = 2.7 + 1.9 * max(u, 0) ** 2.4 + 1.5 * max(-u, 0) ** 2.2
        return (u * L * (0.86 + 0.14 * v), s * max(w, 0.05), -0.9 + (top + 0.9) * v)

    for s in (-1, 1):
        v = np.array([hull(u, q, s) for u in us for q in vs])
        k = len(vs)
        f = [(i * k + j, (i + 1) * k + j, (i + 1) * k + j + 1, i * k + j + 1) for i in range(len(us) - 1) for j in range(k - 1)]
        parts["teak"].append((v, f))
        for q, rad in ((1.0, 0.13), (0.8, 0.08)):
            parts["teak"].append(tube([np.array(hull(u, q, s)) for u in us], [rad] * len(us), 8))
        for i in range(2, 38, 2):  # rail
            p = np.array(hull(us[i], 1, s))
            parts["deck"].append(beam(p, p + np.array([0, 0, 0.9]), 0.09))
        parts["deck"].append(tube([np.array(hull(u, 1, s)) + np.array([0, 0, 0.92]) for u in us[2:-2]], [0.07] * (len(us) - 4), 6))
    v = np.array([hull(u, 0.86, s) for u in us for s in (-1, 1)])
    parts["deck"].append((v, [(i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1) for i in range(len(us) - 1)]))
    for x0, x1, z, w, h in ((-11.5, 7.0, 2.1, 5.4, 2.5), (-10.5, 2.5, 4.85, 4.6, 2.2)):
        parts["cream"].append(moved(box(x1 - x0, w, h, 0.05), ((x0 + x1) / 2, 0, z)))
        parts["deck"].append(moved(box(x1 - x0 + 1.4, w + 1.2, 0.2, 0.04), ((x0 + x1) / 2, 0, z + h)))
        k = int((x1 - x0) / 1.5)
        for i in range(k):
            x = x0 + (i + 0.5) * (x1 - x0) / k
            parts["glass"].append(moved(box(0.95, w + 0.08, h * 0.5, 0.02), (x, 0, z + h * 0.32)))
            parts["teak"].append(moved(box(0.14, w + 0.16, h, 0.02), (x0 + i * (x1 - x0) / k, 0, z)))
        for i in range(k + 1):
            for s in (-1, 1):
                p = np.array([x0 + i * (x1 - x0) / k, s * (w / 2 + 0.5), z + h + 0.2])
                parts["deck"].append(beam(p, p + np.array([0, 0, 0.75]), 0.07))
        for s in (-1, 1):
            parts["deck"].append(beam((x0 - 0.5, s * (w / 2 + 0.5), z + h + 0.95), (x1 + 0.5, s * (w / 2 + 0.5), z + h + 0.95), 0.09))
    root = bpy.data.objects.new("junk", None)
    bpy.context.collection.objects.link(root)
    made = []
    for mx, foot, head, width in ((9.4, 4.6, 17.5, 6.2), (0.2, 8.0, 24.5, 8.6), (-9.6, 8.0, 18.5, 5.8)):
        parts["rope"].append(tube([(mx, 0, 0.5), (mx, 0, head + 1.6)], [0.2, 0.1], 8))
        rows, cols = 25, 13
        sv = []
        for i in range(rows):
            t = i / (rows - 1)
            z = foot + (head - foot) * t
            fore = -0.24 * width * (1 - 0.35 * t)
            aft = width * (0.76 + 0.1 * math.sin(math.pi * t) - 0.52 * t**2.6)
            rise = 0.9 + 2.0 * t
            sc = 0.13 * abs(math.sin(t * math.pi * 6))
            for j in range(cols):
                u = j / (cols - 1)
                x = fore + (aft - sc - fore) * u
                sv.append((mx - x, -0.75 * math.sin(math.pi * u) * (0.6 + 0.4 * math.sin(math.pi * t)) - 0.25, z + rise * u))
        sf = [(i * cols + j, i * cols + j + 1, (i + 1) * cols + j + 1, (i + 1) * cols + j) for i in range(rows - 1) for j in range(cols - 1)]
        made.append(obj((np.array(sv), sf), canvas, smooth_=True))
        for k in range(7):
            i = round(k * (rows - 1) / 6)
            parts["rope"].append(tube([np.array(sv[i * cols + j]) + np.array([0, -0.06, 0]) for j in range(cols)], [0.085] * cols, 6))
    parts["rope"].append(tube([(14.4, 0, 4.4), (19.5, 0, 6.6)], [0.16, 0.08], 8))
    for a, b in (((19.3, 0, 6.5), (9.4, 0, 18.6)), ((9.4, 0, 18.6), (0.2, 0, 25.6)), ((0.2, 0, 25.6), (-9.6, 0, 19.8)), ((-9.6, 0, 19.8), (-14.4, 0, 4.6))):
        parts["rope"].append(beam(a, b, 0.05))
    mats = dict(teak=teak, deck=deck, cream=cream, glass=glass, rope=rope)
    made += [obj(join(ps), mats[k]) for k, ps in parts.items()]
    for o in made:
        o.parent = root
    root.location, root.rotation_euler = (4, 92, 0.1), (0, 0, math.radians(-24))
    # Small fishing boats further out.
    for x, y, s in ((-58, 210, 0.3), (74, 260, 0.34), (-30, 420, 0.34)):
        for o in made:
            q = bpy.data.objects.new("far", o.data)
            q.location, q.scale, q.rotation_euler = (x, y, 0), (s * 2,) * 3, (0, 0, x)
            if y > 400:
                bpy.context.collection.objects.link(q)
    sky(34, -122, 0.06, 0.62, 0.8, seed=9.1, dust=0.7, tint=(1.0, 0.95, 0.88), cloud_power=1.05)
    sun(30, -112, 4.8, (1, 0.87, 0.68))
    camera((0, 0, 7.5), (0, 92, 14.6), 30)
    shot("vietnam", exposure=0.95)


# ================================================================== Türkiye: Hagia Sophia
def arched(w, h, ow, oh, n=1, gap=0.0, depth=0.6):
    """Dark round-headed windows as thin boxes with a half disc: (glass, frame) facing -y at y = 0, centred on x."""
    glass, frame = [], []
    for i in range(n):
        x = (i - (n - 1) / 2) * (ow + gap)
        k = 9
        ring = [(x - ow / 2, h), (x + ow / 2, h)] + [(x + ow / 2 * math.cos(a), h + oh + ow / 2 * math.sin(a)) for a in np.linspace(0, math.pi, k)]
        glass.append((np.array([(p, -0.04, q) for p, q in ring]), [tuple(range(len(ring)))]))
        out = [(x + (ow / 2 + 0.22) * math.cos(a), -0.02, h + oh + (ow / 2 + 0.22) * math.sin(a)) for a in np.linspace(0, math.pi, k)]
        path = [(x + ow / 2 + 0.22, -0.02, h)] + out + [(x - ow / 2 - 0.22, -0.02, h)]
        frame.append(tube(path, [0.2] * len(path), 5))
    return glass, frame


def sophia():
    reset({"color": (0.84, 0.82, 0.86), "power": 0.74, "start": 240, "density": 0.00045})
    wall = surface("plaster", "#e0b49a", "#cb9379", 0.09, 0.85, 0.03, 2.2, dirt=(0.8, 0.35))
    pale = surface("pale", "#e6c9a8", "#cfac88", 0.12, 0.85, 0.03, 2.4, blocks=(1.7, 0.75, 0.04, 0.72), dirt=(0.8, 0.4))
    lead = surface("lead", "#8d99a3", "#6b7781", 0.25, 0.42, 0.02, 2, metal=0.25)
    white = surface("minaret", "#f3ece0", "#dccfbb", 0.15, 0.7, 0.02, 3, blocks=(1.1, 0.6, 0.025, 0.8), dirt=(0.85, 0.5))
    brick = surface("brick", "#c08068", "#a2604a", 0.3, 0.85, 0.02, 4, blocks=(0.8, 0.3, 0.05, 0.7))
    dark = plain_glass("window", "#2a3440")
    trim = surface("trim", "#f1e2cb", "#dcc7a8", 0.4, 0.7)
    gold = surface("gold", "#ffc24a", "#e09a2a", 0.4, 0.25, metal=1.0)
    P = {k: [] for k in ("wall", "pale", "lead", "dark", "trim", "gold")}

    def windows(at, ang, *a, **k):
        g, f = arched(*a, **k)
        P["dark"] += [moved(x, at, ang) for x in g]
        P["trim"] += [moved(x, at, ang) for x in f]

    def block(x, y, w, d, h, z=0.0, mat="wall", cap=0.9):
        P[mat].append(moved(box(w, d, h, 0.15), (x, y, z)))
        P["trim"].append(moved(box(w + 0.7, d + 0.7, 0.5, 0.1), (x, y, z + h - 0.3)))
        P["lead"].append(moved(roof(w + 0.6, d + 0.6, cap, top=min(w, d) * 0.3), (x, y, z + h + 0.15)))

    def lead_dome(x, y, z, r, squash=1.0, ribs=24, drum=0.0):
        if drum:
            P["wall"].append(moved(cyl(r * 1.02, r * 1.02, drum, 40), (x, y, z)))
        k = 14
        pr = [(r * math.cos(a) + 0.01, r * squash * math.sin(a)) for a in np.linspace(0, math.pi / 2, k)]
        P["lead"].append(moved(lathe(pr, 64), (x, y, z + drum)))
        for i in range(ribs):
            a = i / ribs * math.tau
            P["lead"].append(moved(tube([(math.cos(a) * q, math.sin(a) * q, h + 0.03) for q, h in pr], [max(0.07, r * 0.011)] * k, 5), (x, y, z + drum)))

    def finial(x, y, z, s):
        P["gold"].append(moved(lathe([(0.12 * s, 0), (0.45 * s, 0.5 * s), (0.12 * s, 1.0 * s), (0.32 * s, 1.5 * s), (0.08 * s, 2.0 * s), (0.03, 3.4 * s)], 12), (x, y, z)))

    # Aisles and galleries: the broad lower body.
    block(0, 0, 76, 70, 17.5, cap=2.4)
    for i in range(13):
        windows((-33 + i * 5.5, -35.05, 0), 0, 3, 11.3, 2.0, 1.9)
        if i % 2 == 0:
            windows((-33 + i * 5.5, -35.05, 0), 0, 3, 4.0, 2.3, 2.6)
    for s in (-1, 1):
        for i in range(10):
            windows((s * 38.05, -27 + i * 6, 0), s * math.pi / 2, 3, 11.3, 2.0, 1.9)
    # Low chapels and buttresses along the near side.
    for x, w, h in ((-31, 9, 12), (-9.6, 6.5, 14.2), (9.6, 6.5, 14.2), (31, 9, 12)):
        block(x, -40, w, 11, h, cap=2.0)
        windows((x, -45.55, 0), 0, 3, h * 0.55, 1.7, 1.6)
    # Nave: central cube, east and west half domes, tympanum under the great arch.
    block(0, 0, 37, 40, 34.5, cap=0.6)
    for s in (-1, 1):
        # The massive paired piers.
        for sy in (-1, 1):
            P["wall"].append(moved(box(8.2, 17.5, 36.5, 0.2), (s * 15.6, sy * 20.5, 0)))
            P["trim"].append(moved(box(9.0, 18.3, 0.6, 0.1), (s * 15.6, sy * 20.5, 36.3)))
            P["lead"].append(moved(gable(17.9, 8.8, 3.0, 0.12), (s * 15.6, sy * 20.5, 36.8), math.pi / 2))
            P["wall"].append(moved(prism(17.3, 8.3, 2.8), (s * 15.6, sy * 20.5, 36.8), math.pi / 2))
            for z in (20.5, 27, 32):
                windows((s * 15.6, sy * 20.5 - 8.8, 0), 0, 3, z, 1.2, 1.3)
        # Half domes stepping down to the ends, each with two apses.
        P["wall"].append(moved(cyl(16.4, 16.4, 25.5, 48), (s * 18.5, 0, 0)))
        lead_dome(s * 18.5, 0, 25.5, 16.6, 0.62, 28)
        for i in range(9):
            a = (i - 4) * 0.27
            windows((s * (18.5 + 16.45 * math.cos(a)), 16.45 * math.sin(a), 0), s * math.pi / 2 + a * s, 3, 20.8, 1.7, 1.9)
        for sy in (-1, 1):
            P["wall"].append(moved(cyl(8.4, 8.4, 20.5, 32), (s * 29, sy * 14.5, 0)))
            lead_dome(s * 29, sy * 14.5, 20.5, 8.6, 0.68, 18)
        # Little domes over the stair towers.
        for sy in (-1, 1):
            P["wall"].append(moved(cyl(3.0, 3.0, 5.0, 20), (s * 34, sy * 30.5, 17)))
            lead_dome(s * 34, sy * 30.5, 22, 3.2, 0.9, 12)
            finial(s * 34, sy * 30.5, 24.8, 0.5)
    k = 24
    for sy in (-1,):  # great arch over the tympanum
        path = [(11.4 * math.cos(a), -20.5, 21.5 + 12.2 * math.sin(a)) for a in np.linspace(0, math.pi, k)]
        P["trim"].append(tube([(11.4, -20.5, 17)] + path + [(-11.4, -20.5, 17)], [0.75] * (k + 2), 8))
    windows((0, -20.2, 0), 0, 3, 18.7, 1.7, 2.7, n=7, gap=1.05)
    windows((0, -20.2, 0), 0, 3, 25.2, 1.7, 2.4, n=5, gap=1.05)
    # Drum with forty windows between short buttresses, then the dome.
    P["wall"].append(moved(cyl(17.8, 17.8, 2.4, 64), (0, 0, 34.5)))
    P["wall"].append(moved(cyl(16.2, 15.9, 5.6, 80), (0, 0, 36.5)))
    for i in range(40):
        a = (i + 0.5) / 40 * math.tau
        P["pale"].append(moved(box(1.05, 2.3, 4.9, 0.08), (math.sin(a) * 16.9, -math.cos(a) * 16.9, 36.6), a))
        P["lead"].append(moved(prism(1.1, 2.3, 0.9), (math.sin(a) * 16.9, -math.cos(a) * 16.9, 41.5), a))
        b = i / 40 * math.tau
        windows((math.sin(b) * 16.1, -math.cos(b) * 16.1, 0), b, 3, 37.6, 1.25, 2.5)
    P["trim"].append(moved(cyl(16.6, 16.6, 0.5, 80), (0, 0, 42.0)))
    lead_dome(0, 0, 42.3, 16.3, 0.82, 40)
    finial(0, 0, 55.5, 1.6)
    mats = dict(wall=wall, pale=pale, lead=lead, dark=dark, trim=trim, gold=gold)
    for name, ps in P.items():
        o = obj(join(ps), mats[name], name=name)
        if name in ("lead", "gold", "trim"):
            o.data.shade_smooth()
            o.modifiers.new("e", "EDGE_SPLIT").split_angle = math.radians(35)

    # Four minarets; the south-eastern one is brick.
    for x, y, R, h, m in ((-45, -36, 1.95, 47, white), (45, -36, 2.15, 46, brick), (-49, 38, 1.95, 49, white), (49, 38, 1.95, 49, white)):
        obj(box(R * 3.2, R * 3.2, 13, 0.2), m, (x, y, 0))
        obj(lathe([(R * 1.5, 13), (R * 1.05, 17), (R, 18), (R * 0.92, h - 6), (R * 1.0, h - 5.4), (R * 1.65, h - 2.8), (R * 1.7, h - 2.6)], 16, False), m, (x, y, 0))
        obj(lathe([(R * 1.72, h - 2.7), (R * 1.72, h - 1.3), (R * 1.6, h - 1.3), (R * 1.6, h - 2.5)], 16, False), trim, (x, y, 0))
        obj(cyl(R * 0.78, R * 0.74, 8.5, 16), m, (x, y, h - 2.6))
        obj(lathe([(R * 0.98, 0), (R * 0.9, 0.4), (0.12, 11.5)], 24), lead, (x, y, h + 5.8), smooth_=False)
        obj(lathe([(0.1, 0), (0.42, 0.5), (0.1, 1.0), (0.28, 1.5), (0.03, 3.4)], 10), gold, (x, y, h + 17.2))

    # The park in front: paving, lawns, a round fountain, flower beds, trees.
    obj(plane(-3000, -800, 3000, 4000, -0.05), surface("ground", "#8a9160", "#6c774c", 0.01, 0.95))
    obj(plane(-140, -260, 140, 60, 0.0), surface("pave", "#d6c5a8", "#bda98a", 0.2, 0.85, 0.02, 4, blocks=(1.6, 1.6, 0.03, 0.75)))
    lawn = surface("lawn", "#6f9e36", "#4f8128", 0.1, 0.9, 0.12, 6)
    hedge = foliage("hedge", "#2f6420", "#75a035", trans=0.3)
    r = random.Random(6)
    reds = [foliage("tulip red", "#d3212c", "#ff6a4a"), foliage("tulip yellow", "#f2b21c", "#ffe36a"), foliage("tulip pink", "#e0447e", "#ffb0c8")]
    for s in (-1, 1):
        obj(box(52, 50, 0.4, 0.1), lawn, (s * 39, -84, 0))
        for i in range(3):
            bl = [((s * (15 + k * 2.1), -112 + i * 1.7, 0.75), (1.3, 0.8, 0.5)) for k in range(24)]
            obj(crown(bl, 9000, 0.24, 7 + i, 0.2), reds[(i + (s > 0)) % 3])
        bl = [((s * (15 + k * 1.6), -106.4, 0.8), (1.2, 0.9, 0.8)) for k in range(32)]
        obj(crown(bl, 12000, 0.22, 3, 0.5), hedge)
    obj(lathe([(9.0, 0), (9.2, 0.9), (8.6, 0.95), (8.5, 0.3)], 56, False), trim, (0, -86, 0))
    obj(cyl(8.5, 8.5, 0.02, 56), water("pool", "#2c7f8c", 0.03, 0.03, 1.2), (0, -86, 0.7))
    # Jets of the fountain, as fine droplets.
    drop = plain_glow("spray", "#ffffff", 0.5)
    ds = []
    rng = random.Random(2)
    for j in range(16):
        a = j / 16 * math.tau
        for i in range(60):
            t = rng.random()
            rr = 7.4 * (1 - t) + 1.4 * t
            ds.append(moved(ico(rng.uniform(0.03, 0.075), 0), (math.cos(a) * rr + rng.gauss(0, 0.07), math.sin(a) * rr + rng.gauss(0, 0.07), 0.8 + 4 * 3.1 * t * (1 - t) + rng.gauss(0, 0.08))))
    for i in range(420):
        t = rng.random()
        ds.append(moved(ico(rng.uniform(0.03, 0.09), 0), (rng.gauss(0, 0.12 + 0.5 * (1 - t)), rng.gauss(0, 0.12 + 0.5 * (1 - t)), 0.8 + 6.5 * t)))
    obj(join(ds), drop, (0, -86, 0))
    bark = surface("bark", "#6a5540", "#453728", 2, 0.9, 0.05, 12)
    leaf = [foliage("leaf", "#3f7426", "#a0c24a"), foliage("leaf b", "#507f2a", "#bccb55")]
    kinds = [make_tree(leaf[0], bark, 14, 6.5, 0.4, 15000, 0.42, 91, 13), make_tree(leaf[1], bark, 11, 5.6, 0.35, 14000, 0.38, 92, 12)]
    cyp = make_cypress(foliage("cy", "#1f4a22", "#4f7f33", trans=0.3), 15, 1.5, 12000, 0.24)
    for x, y, k, s in ((-60, -72, 0, 1.05), (-72, -88, 1, 1.15), (-50, -60, 1, 0.8), (60, -74, 1, 1.05), (74, -88, 0, 1.1), (52, -60, 0, 0.75), (-86, -66, 0, 1.2), (88, -64, 1, 1.25), (-64, -52, 1, 1.0), (68, -50, 0, 1.0), (-100, -40, 0, 1.2), (102, -42, 0, 1.2)):
        instance(kinds[k], (x, y, 0), x, s)
    for x, y in ((-34, -58), (-28.5, -59), (28.5, -59), (34, -58)):
        instance(cyp, (x, y, 0), x, r.uniform(0.75, 0.9))
    for i in range(420):
        x, y = r.uniform(-420, 420), r.uniform(-30, 420)
        if abs(x) > 66 + max(0, y) * 0.02:
            instance(r.choice(kinds), (x, y, 0), r.random() * 6, r.uniform(0.8, 1.3))
    skyline(-700, 700, 430, 760, 160, 8, 26, [("#e2cfb4", "#6b6a6c"), ("#d8b79a", "#5f5f66"), ("#efe4d0", "#7c8088")], 31)
    sky(30, -126, 0.055, 0.6, 0.75, seed=14.2, dust=0.4, tint=(1.0, 0.92, 0.84), cloud_power=1.05)
    sun(27, -124, 5.0, (1, 0.83, 0.62))
    camera((-24, -222, 9.5), (0, 0, 32.5), 39)
    shot("turkey", exposure=0.95)


# ================================================================== Australia: Sydney Opera House
def shell(P, front, back, R=75.0, ribs=15, rows=22, seam=0.1):
    """One vault: two mirrored spherical triangles meeting in a ridge above the hall's axis (y = 0).

    P = (x, half width) of its foot; front and back = (x, z) of the ridge's ends.
    Returns tiles, seams and the outline of the mouth (foot, ridge front, foot).
    """
    p, a, b = np.array([P[0], P[1], 0.0]), np.array([front[0], 0, front[1]]), np.array([back[0], 0, back[1]])
    # Sphere of radius R through the three points, its centre below and across the axis.
    ab, ac = a - p, b - p
    nrm = np.cross(ab, ac)
    cc = p + (np.cross(nrm, ab) * ac.dot(ac) + np.cross(ac, nrm) * ab.dot(ab)) / (2 * nrm.dot(nrm))
    h = math.sqrt(max(R * R - (cc - p).dot(cc - p), 0))
    unit = nrm / np.linalg.norm(nrm)
    c = min((cc + unit * h, cc - unit * h), key=lambda q: q[1] * 1.0 + q[2] * 0.5)
    a0, b0 = math.atan2(a[2] - c[2], a[0] - c[0]), math.atan2(b[2] - c[2], b[0] - c[0])
    rr = math.sqrt(R * R - c[1] ** 2)

    def rib(t):
        an = a0 + (b0 - a0) * t
        q = np.array([c[0] + rr * math.cos(an), 0, c[2] + rr * math.sin(an)])
        u, w = (p - c) / R, (q - c) / R
        om = math.acos(np.clip(u.dot(w), -1, 1))
        return np.array([c + R * (math.sin((1 - s) * om) * u + math.sin(s * om) * w) / math.sin(om) for s in np.linspace(0, 1, rows)])

    tiles, seams = [], []
    f = [(j, j + 1, rows + j + 1, rows + j) for j in range(rows - 1)]
    for i in range(ribs):
        t0, t1 = i / ribs, (i + 1) / ribs
        g = seam / ribs
        for side in (1, -1):
            m = np.array([1, side, 1])
            tiles.append((np.concatenate([rib(t0 + g), rib(t1 - g)]) * m, f))
            seams.append((np.concatenate([rib(t1 - g), rib(min(1, t1 + g))]) * m, f))
    edge = rib(0)
    mouth = np.concatenate([edge, (edge * np.array([1, -1, 1]))[::-1][1:]])
    rim = [tube(list(mouth), [0.5] * len(mouth), 6)]
    ridge = [np.array([c[0] + rr * math.cos(q), 0, c[2] + rr * math.sin(q)]) for q in np.linspace(a0, b0, 14)]
    rim.append(tube(ridge, [0.42] * 14, 6))
    return tiles, seams + rim, mouth


def opera():
    reset({"color": (0.62, 0.76, 0.94), "power": 0.74, "start": 420, "density": 0.00022})
    tile = surface("tiles", "#fbf7ec", "#eee6d4", 0.12, 0.42, 0.008, 1.6, coat=0.15, dirt=(0.93, 0.25))
    seam = surface("seams", "#d5cbb6", "#c0b49c", 0.3, 0.5)
    granite = surface("granite", "#d3b9a2", "#b89a83", 0.12, 0.8, 0.02, 3, blocks=(4.5, 1.8, 0.05, 0.72), dirt=(0.85, 0.3))
    glass = plain_glass("glass", "#4a3a2c")
    bronze = surface("bronze", "#7b5a3c", "#5a402a", 0.6, 0.5, metal=0.3)
    P = {k: [] for k in ("tile", "seam", "glass", "bronze")}

    def vault(at, turn, k, flip, P_, front, back):
        t, s, mouth = shell((P_[0] * k, P_[1] * k), (front[0] * k, front[1] * k), (back[0] * k, back[1] * k))
        fl = np.array([-1 if flip else 1, 1, 1])
        put = lambda m: moved((np.array(m[0]) * fl, m[1]), at, turn)
        P["tile"] += [put(m) for m in t]
        P["seam"] += [put(m) for m in s]
        # Glass wall hung in the mouth, folding out toward the harbour.
        n = len(mouth)
        inner = mouth - np.array([1.6 * k, 0, 0.8])
        inner[:, 2] = np.maximum(inner[:, 2], 0)
        foot = np.array([[mouth[0][0] + 7.5 * k * math.sin(math.pi * i / (n - 1)), lerp(mouth[0][1], mouth[-1][1], i / (n - 1)) * 0.96, 0] for i in range(n)])
        mid = inner * 0.42 + foot * 0.58 + np.array([2.6 * k, 0, 0]) * np.sin(np.linspace(0, math.pi, n))[:, None]
        g = np.concatenate([inner, mid, foot])
        P["glass"].append(put((g, [(r * n + i, r * n + i + 1, (r + 1) * n + i + 1, (r + 1) * n + i) for r in range(2) for i in range(n - 1)])))
        for i in range(1, n - 1, 2):
            P["bronze"] += [put(beam(inner[i], mid[i], 0.3)), put(beam(mid[i], foot[i], 0.3))]

    podium = 12.0
    for at, turn, k in (((0, 34, podium), -0.07, 1.0), ((4, -10, podium), 0.09, 0.83)):
        vault(at, turn, k, False, (-6, 23), (24, 55), (-30, 27))
        vault(at, turn, k, False, (28, 19), (53, 39), (6, 24))
        vault(at, turn, k, False, (58, 13), (77, 23), (40, 13))
        vault(at, turn, k, True, (24, 17), (47, 33), (14, 25))
    # Bennelong restaurant, apart at the landward end.
    vault((-78, -22, podium), 0.05, 0.42, False, (-6, 23), (22, 46), (-26, 24))
    vault((-88, -22, podium), 0.05, 0.42, True, (0, 20), (24, 40), (-14, 24))
    mats = dict(tile=tile, seam=seam, glass=glass, bronze=bronze)
    for name, ps in P.items():
        o = obj(join(ps), mats[name], name=name)
        if name == "tile":
            o.data.shade_smooth()

    # Podium: stepped granite with a dark window band, sea wall and broadwalk.
    def slab(pts, z0, z1, m):
        k = len(pts)
        v = [(x, y, z) for z in (z0, z1) for x, y in pts]
        obj((np.array(v, float), [(i, (i + 1) % k, k + (i + 1) % k, k + i) for i in range(k)] + [tuple(range(k, 2 * k))]), m)

    slab([(-118, -42), (62, -42), (88, -26), (98, 10), (90, 52), (62, 66), (-118, 66)], 4.5, podium + 0.1, granite)
    slab([(-116, -42.2), (62, -42.2), (88.2, -26.1), (88.2, -25), (60, -41), (-116, -41)], 7.4, 9.2, glass)
    slab([(-170, -54), (70, -54), (102, -32), (112, 12), (102, 62), (70, 78), (-170, 78)], -4, 4.6, surface("quay", "#bfae98", "#9d8b76", 0.15, 0.85, 0.03, 3, blocks=(3, 1.2, 0.05, 0.6), dirt=(0.65, 0.3)))
    people = random.Random(3)
    dots = [surface(f"p{i}", c, c, 1, 0.8) for i, c in enumerate(("#d8433a", "#f3efe6", "#2f5fa8", "#2b2b30", "#efb43a"))]
    crowd = [[] for _ in dots]
    for i in range(150):
        x = people.uniform(-150, 66)
        crowd[i % 5].append(moved(lathe([(0.24, 0), (0.3, 0.7), (0.26, 1.35), (0.12, 1.45), (0.15, 1.7), (0.01, 1.82)], 7), (x, people.uniform(-52.5, -44), 4.6)))
    for d, c in zip(dots, crowd):
        obj(join(c), d)
    lamp = surface("lamp", "#ece8de", "#d8d2c4", 1, 0.5)
    obj(join([moved(cyl(0.12, 0.09, 5, 6), (x, -52.5, 4.6)) for x in range(-160, 70, 14)] + [moved(ico(0.5, 2), (x, -52.5, 9.8)) for x in range(-160, 70, 14)]), lamp)

    # Harbour Bridge behind.
    iron = surface("iron", "#77838c", "#5a656e", 0.05, 0.6, metal=0.2)
    parts, n, span = [], 28, 503.0
    lo = lambda t: 8 + 104 * (1 - (2 * t - 1) ** 2)
    hi = lambda t: 62 + 74 * (1 - abs(2 * t - 1) ** 2.2)
    for side in (-15, 15):
        for i in range(n):
            t0, t1 = i / n, (i + 1) / n
            a0, a1 = np.array([(t0 - 0.5) * span, side, lo(t0)]), np.array([(t1 - 0.5) * span, side, lo(t1)])
            b0, b1 = np.array([(t0 - 0.5) * span, side, hi(t0)]), np.array([(t1 - 0.5) * span, side, hi(t1)])
            parts += [beam(a0, a1, 3.0), beam(b0, b1, 2.6), beam(a0, b0, 1.6), beam(a0 if i < n / 2 else a1, b1 if i < n / 2 else b0, 1.5)]
            if lo(t0) > 54:
                parts.append(beam(a0, (a0[0], side, 52), 0.9))
            elif 0 < i:
                parts.append(beam(a0, (a0[0], side, 52), 1.4))
    for i in range(0, n + 1):
        t = i / n
        parts.append(beam(((t - 0.5) * span, -15, hi(t)), ((t - 0.5) * span, 15, hi(t)), 1.2))
    parts.append(moved(box(1150, 48, 4.5, 0.2), (0, 0, 50)))
    for i in range(9):
        for s in (-1, 1):
            parts.append(moved(box(6, 34, 50, 0.4), (s * (330 + i * 32), 0, 0)))
    stone = surface("pylon", "#d9c8ac", "#bda98a", 0.05, 0.85, blocks=(6, 3, 0.1, 0.75), dirt=(0.85, 0.05))
    turn, at = math.radians(-13), (-40, 760, 0)
    obj(join(parts), iron, at, turn)
    py = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            py += [moved(box(20, 15, 78, 0.6), (sx * 268, sy * 27, 0)), moved(box(16, 11.5, 11, 0.5), (sx * 268, sy * 27, 78))]
    obj(join(py), stone, at, turn)
    # North shore and the city's western edge.
    land = surface("shore", "#5b7a3c", "#48642f", 0.02, 0.95)
    nz = Noise(8)
    xs, ys = np.linspace(-2600, 2600, 120), np.linspace(1150, 2600, 30)
    X, Y = np.meshgrid(xs, ys, indexing="ij")
    obj(grid(xs, ys, 46 * smooth(Y, 1150, 1500) * (0.4 + nz(X / 330, Y / 330, 1, 4)) - 2), land, smooth_=True)
    skyline(-1900, 1900, 1240, 1900, 330, 14, 90, [("#e3ded2", "#5d7388"), ("#cdbfaa", "#4e5a66"), ("#f0ece2", "#7a93a8"), ("#b98d74", "#4a4a52")], 17)
    skyline(-1000, -330, 330, 800, 44, 70, 235, [("#c8ccd2", "#4a6a86"), ("#b9b2a6", "#3d4c5c"), ("#dfe3e6", "#6d8ea6"), ("#8a98a6", "#30465a")], 23)
    bark = surface("bark", "#6a5540", "#453728", 2, 0.9, 0.05, 12)
    kinds = [make_tree(foliage("leaf", "#37691f", "#8fb040"), bark, 14, 7, 0.4, 5200, 0.7, 95, 11)]
    r = random.Random(5)
    for i in range(700):
        x, y = r.uniform(-1900, 1900), r.uniform(1160, 1330)
        instance(kinds[0], (x, y, 6), r.random() * 6, r.uniform(0.9, 1.5))
    for i in range(130):
        instance(kinds[0], (r.uniform(-520, -176), r.uniform(-20, 330), 2), r.random() * 6, r.uniform(0.8, 1.4))
    obj(plane(-1200, -60, -168, 1000, 1.8), land)
    obj(plane(-9000, -900, 9000, 16000, 0), water("harbour", "#155f86", 0.06, 0.16, 0.3, (1, 0.5, 1), 0.5))

    # A green-and-cream ferry and two yachts.
    green, cream = surface("ferry", "#1f6b45", "#185637", 1, 0.4, coat=0.4), surface("ferry top", "#fff2cf", "#f0dfb2", 1, 0.5)
    hull_ = []
    k = 24
    for z, q in ((-1, 0.82), (3.2, 1.0)):
        hull_ += [(21 * math.copysign(abs(math.cos(a)) ** 0.7, math.cos(a)) * q, 5.2 * math.copysign(abs(math.sin(a)) ** 0.75, math.sin(a)) * q, z) for a in np.linspace(0, math.tau, k, endpoint=False)]
    ferry = [(( np.array(hull_), [(i, (i + 1) % k, k + (i + 1) % k, k + i) for i in range(k)] + [tuple(range(k, 2 * k))]), green)]
    ferry += [(moved(box(30, 8.6, 2.8, 0.3), (0, 0, 3.2)), cream), (moved(box(27, 8.7, 1.2, 0.05), (0, 0, 4.2)), glass), (moved(box(20, 7.2, 2.4, 0.3), (0, 0, 6.1)), cream), (moved(box(18, 7.3, 1.0, 0.05), (0, 0, 6.9)), glass), (moved(cyl(1.0, 0.9, 3.4, 16), (0, 0, 8.4)), green), (moved(box(32, 9.2, 0.3, 0.05), (0, 0, 5.95)), green)]
    for m, mt in ferry:
        obj(m, mt, (72, -118, 0), math.radians(6))
    sailc = sails("sailcloth", "#ffffff", "#f3efe4")
    for x, y, s in ((139, 190, 1.2), (176, 330, 1.4)):
        obj(moved(ico(1, 2), (0, 0, 0)), cream, (x, y, 0.4), 0.2).scale = (5.2 * s, 1.4 * s, 1.0 * s)
        obj(join([(np.array([(0.2, 0, 1.6), (-4.4, -0.7, 1.7), (-2.0, -0.55, 7.6), (0.1, 0, 13.5)]), [(0, 1, 2, 3)]), (np.array([(0.5, 0, 1.4), (4.6, -0.2, 1.3), (0.4, 0, 11.0)]), [(0, 1, 2)])]), sailc, (x, y, 0.3), 0.2, s)
        obj(cyl(0.09 * s, 0.05 * s, 14 * s, 6), lamp, (x, y, 0.4))
    sky(38, -124, 0.055, 0.6, 0.8, seed=17.3, dust=0.2, cloud_power=1.05)
    sun(34, -132, 5.0, (1, 0.92, 0.78))
    camera((26, -330, 13), (4, 20, 34.5), 42)
    shot("australia", exposure=0.95)


ALL = {"south-korea": seoul, "philippines": mayon, "vietnam": halong, "turkey": sophia, "australia": opera}
