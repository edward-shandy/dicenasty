"""The four Wonders: Giza, Machu Picchu, the Great Wall and the moai."""
from extras import *  # noqa: F401,F403


def beast(kind):
    """Camel or llama standing, about 1 unit = 1 m, facing -y; returns parts for `carve`."""
    camel = kind == "camel"
    H = 1.85 if camel else 1.0
    B = 1.15 if camel else 0.62
    p = [ball((0, 0, H * 0.88), (B * 0.36, B * 0.82, B * 0.42)), ball((0, -B * 0.55, H * 0.88), (B * 0.32, B * 0.42, B * 0.42)), ball((0, B * 0.6, H * 0.88), (B * 0.33, B * 0.36, B * 0.38))]
    if camel:
        p.append(ball((0, 0.05, H * 1.12), (0.3, 0.42, 0.42)))
        p.append(tube([(0, -0.95, 1.6), (0, -1.45, 1.45), (0, -1.75, 1.85), (0, -1.82, 2.3)], [0.3, 0.22, 0.17, 0.15], 10))
        p.append(tube([(0, -1.75, 2.38), (0, -2.05, 2.34), (0, -2.32, 2.2)], [0.17, 0.15, 0.1], 10))
        ears = [((s * 0.12, -1.72, 2.5), (s * 0.17, -1.68, 2.62)) for s in (-1, 1)]
    else:
        p.append(tube([(0, -0.5, 0.95), (0, -0.72, 1.3), (0, -0.78, 1.66)], [0.22, 0.17, 0.14], 10))
        p.append(tube([(0, -0.74, 1.72), (0, -0.92, 1.7), (0, -1.06, 1.63)], [0.13, 0.11, 0.07], 10))
        ears = [((s * 0.07, -0.7, 1.8), (s * 0.09, -0.68, 2.0)) for s in (-1, 1)]
    p += [tube([a, b], [0.05, 0.02], 6) for a, b in ears]
    for s in (-1, 1):
        for y, k in ((-B * 0.62, 0.12), (B * 0.62, -0.14)):
            k *= s
            p.append(tube([(s * B * 0.2, y, H * 0.8), (s * B * 0.2, y + k * B, H * 0.42), (s * B * 0.2, y + k * B * 1.5, 0.08), (s * B * 0.2, y + k * B * 1.5 - 0.04, 0.0)], [B * 0.15, B * 0.085, B * 0.06, B * 0.09], 8))
    p.append(tube([(0, B * 0.92, H * 0.98), (0, B * 1.06, H * 0.72)], [0.05, 0.03], 6))
    return p


# ================================================================== the pyramids
def giza():
    reset({"color": (0.93, 0.82, 0.68), "power": 0.8, "start": 260, "density": 0.00042})
    stone = surface("limestone", "#dcb47a", "#b3854f", 0.05, 0.95, 0.25, 1.1, blocks=(3.4, 1.5, 0.12, 0.62), dirt=(0.72, 0.08))
    casing = surface("casing", "#ecd3a4", "#cfae78", 0.05, 0.75, 0.05, 1.5, blocks=(4.2, 1.6, 0.05, 0.85))
    r = random.Random(3)

    def pyramid(at, base, h, turn, cap=0.0, course=1.5, seed=1):
        rr = random.Random(seed)
        n = int(h / course)
        parts, smooth_cap = [], []
        for k in range(n):
            t = k / n
            w = base * (1 - t)
            if cap and t > 1 - cap:
                continue
            j = rr.uniform(-0.35, 0.35)
            v = np.array([(sx * (w / 2 + j), sy * (w / 2 + j), z) for z in (k * course, (k + 1) * course) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
            parts.append((v, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)]))
            # Loose and missing blocks break up every course.
            for _ in range(int(w / 9)):
                q = rr.randrange(4)
                u = rr.uniform(-w / 2, w / 2)
                p = rotz(np.array([[u, -(w / 2 + 0.2), 0]]), q * math.pi / 2)[0]
                s = rr.uniform(0.7, 1.6)
                parts.append(moved(box(s * 1.6, s * 1.4, s, 0.12), (p[0], p[1], k * course + (0 if rr.random() < 0.5 else course)), q * math.pi / 2 + rr.uniform(-0.2, 0.2)))
        if cap:
            z0 = h * (1 - cap) - 1
            w = base * cap + 3.2
            m = 34
            ring = []
            for q in range(4):  # ragged lower edge of the surviving casing
                for i in range(m):
                    u = -w / 2 + w * i / m
                    p = rotz(np.array([[u, -w / 2, 0]]), q * math.pi / 2)[0]
                    d = rr.uniform(-2.5, 3.4)
                    ring.append((p[0] * (1 - d / (h * cap)), p[1] * (1 - d / (h * cap)), z0 + d))
            v = np.array(ring + [(0, 0, h)])
            smooth_cap.append((v, [(i, (i + 1) % (4 * m), 4 * m) for i in range(4 * m)]))
            smooth_cap.append((v * np.array([0.985, 0.985, 1]) - np.array([0, 0, 1.0]), [(i, (i + 1) % (4 * m), 4 * m) for i in range(4 * m)]))
        obj(join(parts), stone, at, turn)
        if smooth_cap:
            obj(join(smooth_cap), casing, at, turn)

    turn = 0.72
    pyramid((-10, 520, -2), 215, 143, turn, 0.26, 1.45, 2)  # Khafre
    pyramid((250, 800, -4), 230, 139, turn, 0, 1.45, 3)  # Khufu
    pyramid((-222, 372, 0), 105, 65, turn, 0, 1.35, 4)  # Menkaure
    for i, (x, y) in enumerate(((-300, 300), (-262, 270), (-338, 334))):
        pyramid((x + 6, y - 6, 0), 40, 25, turn, 0, 1.6, 9 + i)
    # Desert with wind ripples and low dunes.
    n = Noise(13)
    m, t = nodes("dunes")
    tc = N(t, "TexCoord").outputs["Object"]
    big = noise_node(t, 0.02, coord=tc)
    p = N(t, "BsdfPrincipled", inp={"Roughness": 0.95, "Specular IOR Level": 0.15})
    link(t, two(t, big, "#e8b877", "#cf955a", 0.3, 0.7), p.inputs["Base Color"])
    mp = N(t, "Mapping")
    mp.inputs["Rotation"].default_value = (0, 0, 0.5)
    link(t, tc, mp.inputs[0])
    wv = N(t, "TexWave", inp={"Scale": 0.62, "Distortion": 5.5, "Detail": 3.0, "Detail Scale": 0.7})
    link(t, mp.outputs[0], wv.inputs["Vector"])
    b1 = N(t, "Bump", inp={"Strength": 0.55, "Distance": 0.16})
    link(t, wv.outputs["Fac"], b1.inputs["Height"])
    b2 = N(t, "Bump", inp={"Strength": 0.35, "Distance": 0.05})
    link(t, noise_node(t, 9.0, coord=tc), b2.inputs["Height"])
    link(t, b1.outputs[0], b2.inputs["Normal"])
    link(t, b2.outputs[0], p.inputs["Normal"])
    finish(t, p.outputs[0])
    xs = np.concatenate([-np.geomspace(3000, 122, 60), np.linspace(-120, 120, 300), np.geomspace(122, 3000, 60)])
    ys = np.concatenate([np.linspace(0, 220, 280), np.geomspace(222, 5000, 90)])

    def ground(X, Y):
        a = X * 0.88 + Y * 0.47
        w = a / 27 + (n(X / 60, Y / 60, 1.0, 3) - 0.5) * 2.4
        saw = w - np.floor(w)
        dune = np.where(saw < 0.74, saw / 0.74, (1 - saw) / 0.26) ** 1.3
        near = 3.6 * dune * smooth(Y, 6, 40) * (1 - smooth(Y, 120, 240)) * (0.35 + n(X / 45 + 9, Y / 45, 1.0, 2))
        return near + (n(X / 190, Y / 190, 1.0, 4) - 0.5) * 11 * smooth(Y, 30, 260) - 0.4

    X, Y = np.meshgrid(xs, ys, indexing="ij")
    Z = ground(X, Y)
    obj(grid(xs, ys, Z), m, smooth_=True)
    gz = lane(xs, ys, Z)
    for i in range(170):
        y = r.uniform(18, 330)
        x = r.uniform(-1, 1) * (y * 0.7 + 10)
        s = r.uniform(0.15, 0.7) * (1 + y / 160)
        obj(ico(s, 2, 0.22, i, 0.6), stone, (x, y, gz(x, y) - s * 0.1), r.random() * 6)
    # The caravan.
    hide = surface("camel", "#c79a62", "#a0713f", 1.2, 0.9, 0.02, 9)
    body = _hidden(carve(beast("camel"), hide, 0.045, 3))
    cloths = [("#c8282e", "#f2b632"), ("#1f6fae", "#f4efe2"), ("#d9701e", "#5a2a7a"), ("#2f8a5a", "#f2c230")]
    robe = [surface("robe a", "#f6f2e6", "#dfd6c2", 1, 0.9), surface("robe b", "#2f5f9a", "#234a78", 1, 0.9)]
    skin = surface("skin", "#a06b45", None, 1, 0.7)
    rope = surface("rope", "#6a4a30", None, 1, 0.9)
    seats = []
    for i, (x, y) in enumerate(((-11.6, 41), (-6.2, 42.5), (-0.8, 44.4), (4.6, 46.0), (10.0, 48.0))):
        z, a = gz(x, y) - 0.06, 1.32 + 0.05 * i
        instance(body, (x, y, z), a, 1.06)
        c1, c2 = (surface(f"cloth{i}{k}", c, None, 1, 0.9) for k, c in enumerate(cloths[i % 4]))
        P = [loft([(1.35, 0, 0.05, 0.47, 0.5, 3), (1.75, 0, 0.05, 0.46, 0.52, 3), (2.2, 0, 0.05, 0.36, 0.46, 3), (2.36, 0, 0.05, 0.2, 0.36, 3)], 24)]
        obj(join(P), c1, (x, y, z), a, 1.06, smooth_=True)
        obj(join([loft([(1.32, 0, 0.05, 0.485, 0.515, 3), (1.42, 0, 0.05, 0.485, 0.515, 3)], 24), loft([(1.68, 0, 0.05, 0.475, 0.535, 3), (1.76, 0, 0.05, 0.475, 0.535, 3)], 24)] + [ball((sx * 0.5, 0.05 + q * 0.16, 1.25), (0.05, 0.05, 0.09)) for sx in (-1, 1) for q in range(-2, 3)]), c2, (x, y, z), a, 1.06, smooth_=True)
        rb = robe[i % 2]
        if i in (0, 2, 3):
            obj(join([lathe([(0.3, 0), (0.3, 0.25), (0.24, 0.6), (0.12, 0.72)], 12), tube([(-0.2, 0, 0.1), (-0.42, -0.2, -0.3)], [0.13, 0.09], 7), tube([(0.2, 0, 0.1), (0.42, -0.2, -0.3)], [0.13, 0.09], 7), tube([(-0.22, 0, 0.55), (-0.25, -0.3, 0.3)], [0.08, 0.06], 6), tube([(0.22, 0, 0.55), (0.25, -0.3, 0.3)], [0.08, 0.06], 6)]), rb, (x, y, z + 2.42), a, 1.06, smooth_=True)
            obj(ball((0, 0, 0.86), (0.12, 0.13, 0.15)), skin, (x, y, z + 2.42), a, 1.06, smooth_=True)
            obj(ball((0, 0.02, 0.96), (0.18, 0.18, 0.11)), c1, (x, y, z + 2.42), a, 1.06, smooth_=True)
        seats.append((x, y, z))
    for (x0, y0, z0), (x1, y1, z1) in zip(seats[:-1], seats[1:]):
        obj(tube([(x0 + 1.0, y0, z0 + 1.6), ((x0 + x1) / 2 - 0.2, (y0 + y1) / 2, z0 + 1.2), (x1 - 2.2, y1 - 0.5, z1 + 2.25)], 0.03, 5), rope)
    x, y, z = 14.2, 49.2, gz(14.2, 49.2)
    obj(join([lathe([(0.36, 0), (0.3, 0.9), (0.24, 1.4), (0.1, 1.52)], 12), tube([(-0.22, 0, 1.36), (-0.6, 0.05, 1.2), (-0.95, 0, 1.45)], [0.09, 0.07, 0.05], 6)]), robe[1], (x, y, z), 0, smooth_=True)
    obj(ball((0, 0, 1.68), (0.12, 0.13, 0.15)), skin, (x, y, z), smooth_=True)
    obj(ball((0, 0.02, 1.78), (0.18, 0.18, 0.11)), robe[0], (x, y, z), smooth_=True)
    sky(26, -110, 0.06, 0.42, 0.7, seed=16.3, dust=1.1, tint=(1.0, 0.9, 0.78), cloud_power=1.02)
    sun(24, -104, 5.4, (1, 0.8, 0.55))
    camera((0, 0, 5.6), (0, 200, 22.5), 29)
    shot("pyramids", exposure=0.88)


def _hidden(o):
    o.location = (0, 0, -5000)
    return o


# ================================================================== Machu Picchu
def machu():
    reset({"color": (0.72, 0.82, 0.95), "power": 0.8, "start": 420, "density": 0.00026})
    n = Noise(21)
    xs, ys = np.linspace(-330, 330, 560), np.linspace(4, 1300, 900)
    X, Y = np.meshgrid(xs, ys, indexing="ij")
    mid = 6 + 22 * np.sin(Y / 190)
    half = np.interp(Y, [0, 90, 170, 330, 470, 600, 760, 1300], [70, 74, 82, 98, 80, 46, 40, 30])
    d = np.abs(X - mid) - half + (n(X / 50, Y / 50, 1.0, 4) - 0.5) * 26
    # The saddle: high ground at the viewer, dipping to the plaza, rising to the peaks.
    crest = np.interp(Y, [0, 60, 130, 210, 330, 460, 600, 1300], [74, 56, 26, 6, 0, 4, -14, -60])
    crest = crest + 17 * smooth(-(X - mid), 18, 62) * smooth(Y, 150, 220) * (1 - smooth(Y, 440, 540)) + 9 * smooth(X - mid, 34, 80) * smooth(Y, 170, 240) * (1 - smooth(Y, 440, 540))
    fall = np.where(d > 0, d * 1.15 + d * d * 0.0024, 0)
    raw = crest - fall
    zone = smooth(np.abs(X - mid), 22, 34) * (1 - smooth(d, 60, 96)) * (1 - smooth(Y, 520, 600)) + (1 - smooth(Y, 110, 170)) * (1 - smooth(d, 30, 70))
    zone = np.clip(zone, 0, 1)
    st = 3.4
    q = raw / st
    stepz = (np.floor(q) + smooth(q - np.floor(q), 0.8, 1.0)) * st
    Z = np.where(zone > 0.02, raw * (1 - zone) + stepz * zone, raw)
    Z = Z + (n(X / 16, Y / 16, 1.0, 4) - 0.5) * 12 * smooth(d, 66, 110)

    def spire(x, y, h, w, seed, p=1.45, sx=1.0):
        rr = np.hypot((X - x) / sx, Y - y)
        a = np.arctan2(Y - y, X - x)
        c, s = np.cos(a), np.sin(a)
        rr = rr * (1 + (n(c * 2 + seed, s * 2, 1.0, 4) - 0.5) * 0.75) + (n(X / 24, Y / 24 + seed, 1.0, 5) - 0.5) * 26
        return h * np.exp(-((np.clip(rr, 0, None) / w) ** p)) - 90

    Z = np.maximum(Z, spire(52, 900, 372, 122, 3, 1.5))
    Z = np.maximum(Z, spire(-78, 800, 210, 74, 7, 1.6))
    Z = np.maximum(Z, spire(176, 1010, 210, 120, 11, 1.4))
    mat = steep("andes", ("#8f8a80", "#625d57"), ("#7fae38", "#4b8328"), 0.05, 0.6, 0.12, 0.9, (0.09, "#5d5a55"))
    obj(grid(xs, ys, Z), mat, smooth_=True)
    gz = lane(xs, ys, Z)
    # Valley walls and far ranges.
    xs2, ys2 = np.linspace(-6000, 6000, 460), np.linspace(120, 9000, 300)
    X2, Y2 = np.meshgrid(xs2, ys2, indexing="ij")
    base = -520 + 1050 * n.ridge(X2 / 2300 + 1.7, Y2 / 2300, 1.0, 6) + 260 * smooth(np.abs(X2 - 100), 500, 2500) - 260 * np.exp(-(((X2 - 60) / 520) ** 2)) * (1 - smooth(Y2, 2000, 4200)) + 0.085 * (Y2 - 1200) - 900 * (1 - smooth(np.abs(X2), 330, 1700)) * (1 - smooth(Y2, 1250, 1900))
    far = steep("far andes", ("#7f7a72", "#5a564f"), ("#4f7c34", "#2f5a2a"), 0.003, 0.5, 0.15, 12)
    obj(grid(xs2, ys2, base), far, smooth_=True)
    # Houses: rough walls with gables, a few under thatch.
    wall = surface("granite walls", "#c9c2b4", "#8f887b", 0.6, 0.9, 0.05, 3, blocks=(0.8, 0.42, 0.05, 0.55), dirt=(0.7, 0.5))
    thatch = surface("thatch", "#b0925c", "#7c6238", 1.6, 0.95, 0.08, 8, stretch=(1, 1, 0.2))
    dark = surface("doors", "#40372e", "#2a241e", 1, 0.95)
    W, T, D = [], [], []
    r = random.Random(12)

    def house(x, y, w, dp, a, roofed):
        z = min(gz(x + math.cos(a) * u * w / 2 - math.sin(a) * v * dp / 2, y + math.sin(a) * u * w / 2 + math.cos(a) * v * dp / 2) for u in (-1, 1) for v in (-1, 1)) - 0.5
        top = gz(x, y) - z
        h = 3.0 + max(0, top)
        th = 0.75
        ps = [moved(box(w, th, h, 0.05), (0, s * (dp / 2 - th / 2), 0)) for s in (-1, 1)] + [moved(box(th, dp, h, 0.05), (s * (w / 2 - th / 2), 0, 0)) for s in (-1, 1)]
        ps += [moved(prism(dp, th, dp * 0.52), (s * (w / 2 - th / 2), 0, h - 0.05), math.pi / 2) if False else (np.array([(s * (w / 2 - th * u), v * dp / 2 * (1 - k), h - 0.05 + k * dp * 0.55) for u in (0, 1) for v, k in ((-1, 0), (1, 0), (0, 1))]), [(0, 1, 2), (5, 4, 3), (0, 2, 5, 3), (1, 4, 5, 2)]) for s in (-1, 1)]
        W.extend(moved(m_, (x, y, z), a) for m_ in ps)
        for k in range(max(1, int(w / 4))):
            u = -w / 2 + (k + 0.5) * w / max(1, int(w / 4))
            D.append(moved(box(1.0, 0.1, 1.9, 0.02), rotz(np.array([[u, -dp / 2 - 0.03, 0]]), a)[0] + np.array([x, y, z + h - 2.7]), a))
        if roofed:
            T.append(moved(gable(w + 1.0, dp + 1.6, dp * 0.6, 0.45), (x, y, z + h - 0.25), a))

    for row in range(9):  # east side quarters, in rows along the terraces
        for k in range(6):
            y = 200 + row * 27 + r.uniform(-3, 3)
            x = 6 + 22 * math.sin(y / 190) + 40 + k * 11.5 + r.uniform(-1.5, 1.5)
            if r.random() < 0.86 and x - 6 < 98:
                house(x, y, r.uniform(8, 13), r.uniform(6, 8), r.choice((0, 0, math.pi / 2)) + r.uniform(-0.06, 0.06), r.random() < 0.2)
    for row in range(8):  # west side, below the watch hill
        for k in range(4):
            y = 214 + row * 27 + r.uniform(-3, 3)
            x = 6 + 22 * math.sin(y / 190) - 36 - k * 12 + r.uniform(-1.5, 1.5)
            if r.random() < 0.8:
                house(x, y, r.uniform(8, 13), r.uniform(6, 8), r.choice((0, 0, math.pi / 2)) + r.uniform(-0.06, 0.06), r.random() < 0.14)
    house(-37, 96, 12, 7.5, 0.35, True)  # the watchman's hut above the terraces
    for i in range(150):  # low walls and stairs
        y = r.uniform(170, 470)
        x = 6 + 22 * math.sin(y / 190) + r.choice((-1, 1)) * r.uniform(30, 92)
        W.append(moved(box(r.uniform(5, 13), 0.7, 1.7, 0.05), (x, y, gz(x, y) - 0.4), r.choice((0, math.pi / 2)) + r.uniform(-0.05, 0.05)))
    obj(join(W), wall)
    obj(join(T), thatch)
    obj(join(D), dark)
    lawn = surface("plaza", "#86b93c", "#639c30", 0.08, 0.95, 0.1, 4)
    v = []
    for y in np.linspace(196, 474, 40):
        c = 6 + 22 * math.sin(y / 190)
        w = 25 * math.sin(math.pi * (y - 190) / 290) ** 0.35
        v += [(c - w, y, gz(c, y) + 0.35), (c + w, y, gz(c, y) + 0.35)]
    obj((np.array(v), [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(39)]), lawn)
    # Cloud forest on the steep flanks and the peaks' feet.
    bark = surface("bark", *BARK, 2, 0.9, 0.05, 12)
    kinds = [make_tree(foliage("yunga", "#2a5a20", "#6f9f34"), bark, 9, 5, 0.3, 5000, 0.55, 91, 11), make_tree(foliage("yunga b", "#3f7422", "#9fbf42"), bark, 7, 4.2, 0.3, 4500, 0.5, 92, 10)]
    for i in range(5000):
        x, y = r.uniform(-300, 300), r.uniform(90, 1150)
        k = abs(x - 6 - 22 * math.sin(y / 190)) - float(np.interp(y, [0, 90, 170, 330, 470, 600, 760, 1300], [70, 74, 82, 98, 80, 46, 40, 30]))
        if (k > 74 or y > 560) and gz(x, y) > -150 and gz(x, y) < 95:
            instance(r.choice(kinds), (x, y, gz(x, y) - 1), r.random() * 6, r.uniform(0.5, 1.0))
    # Llamas on the first terrace, grass and flowers round them.
    fleece = [surface("llama white", "#f6efe0", "#dccdb4", 2.2, 0.95, 0.03, 22), surface("llama brown", "#a8764a", "#7c5232", 2.2, 0.95, 0.03, 22)]
    pom = surface("tassel", "#d9304a", "#f29a2c", 6, 0.9)
    for i, (x, y, a, s) in enumerate(((-8.4, 27.0, 1.15, 1.15), (10.6, 30.0, -0.9, 1.1), (13.6, 32.4, -1.5, 1.0))):
        o = carve(beast("llama"), fleece[i % 2], 0.03, 3, 0.03, 0.1)
        z = gz(x, y)
        o.location, o.rotation_euler, o.scale = (x, y, z - 0.03), (0, 0, a), (s,) * 3
        obj(join([ball((sx * 0.1, -0.68, 2.0), (0.05, 0.05, 0.07)) for sx in (-1, 1)] + [tube([(math.cos(k) * 0.2, -0.7 + math.sin(k) * 0.2, 1.3) for k in np.linspace(0, math.tau, 13)], 0.035, 5)]), pom, (x, y, z - 0.03), a, s)
    blade = foliage("grass", "#5d8f26", "#bcd650", trans=0.4)
    tuft = [make_grass(blade, 1.6, 5200, 0.2, 5), make_grass(blade, 1.6, 4200, 0.34, 6)]
    fl = [make_tree(foliage(f"wild{i}", a, b), bark, 0.45, 0.45, 0.012, 900, 0.07, 65 + i, 6) for i, (a, b) in enumerate((("#f2b21c", "#ffe36a"), ("#d9478a", "#ffb0d0"), ("#8a4fc0", "#c79af0")))]
    for i in range(700):
        y = 7 + 34 * r.random() ** 1.2
        x = r.uniform(-1, 1) * (y * 0.72 + 2)
        instance(r.choice(tuft), (x, y, gz(x, y) - 0.04), r.random() * 6, r.uniform(0.7, 1.2))
        if r.random() < 0.25:
            instance(r.choice(fl), (x, y, gz(x, y) - 0.1), r.random() * 6, r.uniform(0.5, 1.0))
    m = mist("valley cloud", 0.007, 2.4, 0.2, 0.46)
    puff(m, (-300, 860, -40), (210, 300, 60))
    puff(m, (330, 900, -20), (200, 320, 66))
    puff(m, (120, 1180, 190), (260, 90, 42))
    sky(40, -118, 0.055, 0.62, 0.8, seed=23.4, dust=0.2, cloud_power=1.06)
    sun(35, -108, 5.0, (1, 0.92, 0.78))
    camera((0, 0, gz(0, 6) + 4.6), (14, 330, 78), 25)
    shot("machu-picchu", exposure=0.92)


# ================================================================== the Great Wall
def great_wall():
    reset({"color": (0.86, 0.84, 0.86), "power": 0.8, "start": 260, "density": 0.00055})
    n = Noise(33)
    # Control points of the wall along the ridge: x, y, height of the walkway.
    pts = np.array([(9, -34, 60), (6, 0, 56.5), (-3, 42, 55), (-20, 96, 56), (-30, 150, 64), (-18, 214, 58), (28, 270, 60), (72, 330, 84), (84, 400, 106), (44, 476, 104), (-28, 548, 118), (-92, 640, 150), (-104, 748, 178), (-30, 860, 186), (50, 980, 214), (60, 1120, 240), (90, 1300, 282), (150, 1520, 300)], float)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts[:, :2], axis=0), axis=1))])
    M = [np.zeros(len(s)) for _ in range(3)]

    def spline(c, q):  # Catmull-Rom by arc length
        i = np.clip(np.searchsorted(s, q) - 1, 0, len(s) - 2)
        p0, p1, p2, p3 = pts[np.maximum(i - 1, 0), c], pts[i, c], pts[i + 1, c], pts[np.minimum(i + 2, len(s) - 1), c]
        t = (q - s[i]) / (s[i + 1] - s[i])
        return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t**2 + (3 * p1 - p0 - 3 * p2 + p3) * t**3)

    q = np.arange(0, s[-1] - 1, 2.2)
    path = np.stack([spline(c, q) for c in range(3)], 1)
    # Ridge terrain falling away from the wall.
    xs = np.concatenate([np.linspace(-900, -262, 60), np.linspace(-260, 260, 330), np.linspace(262, 900, 60)])
    ys = np.concatenate([np.linspace(-34, 700, 420), np.linspace(703, 1900, 180)])
    X, Y = np.meshgrid(xs, ys, indexing="ij")
    best, hz = np.full(X.shape, 1e9), np.zeros(X.shape)
    wsum = np.zeros(X.shape)
    for p in path[::4]:
        d2 = (X - p[0]) ** 2 + (Y - p[1]) ** 2
        w = np.exp(-np.sqrt(d2 + 1) / 16)
        hz += w * p[2]
        wsum += w
        best = np.minimum(best, d2)
    dist = np.sqrt(best)
    hz = np.where(wsum > 1e-12, hz / np.maximum(wsum, 1e-300), 60)
    hills = 40 + 0.09 * np.maximum(Y, 0) + 170 * (n.ridge(X / 520 + 2.2, Y / 520, 1.0, 5) - 0.42) + 0.10 * np.abs(X) * smooth(Y, 300, 1500)
    k = np.exp(-((dist / 95) ** 1.5))
    Z = (hz - 6.4 - dist * 0.42) * k + hills * (1 - k) + (n(X / 22, Y / 22, 1.0, 4) - 0.5) * 9 * smooth(dist, 6, 40)
    Z = np.minimum(Z, np.where(dist < 8, hz - 4.6, 1e9))
    ground = surface("slope", "#7d8f3c", "#5a6f2c", 0.05, 0.95, 0.4, 0.8)
    obj(grid(xs, ys, Z), ground, smooth_=True)
    gz = lane(xs, ys, Z)
    far = steep("ranges", ("#8a8378", "#67625b"), ("#6f7f42", "#4c6334"), 0.0016, 0.5, 0.15, 14)
    xs2, ys2 = np.linspace(-9000, 9000, 420), np.linspace(1700, 11000, 220)
    X2, Y2 = np.meshgrid(xs2, ys2, indexing="ij")
    obj(grid(xs2, ys2, 60 + 1150 * (n.ridge(X2 / 3000 + 4, Y2 / 3000, 1.0, 6) - 0.2) * smooth(Y2, 1700, 5200)), far, smooth_=True)

    # The wall: battered sides, paved walk, crenellated parapets.
    brick = surface("wall brick", "#b9aa92", "#8d7f6b", 0.4, 0.92, 0.03, 4, blocks=(0.85, 0.3, 0.035, 0.6), dirt=(0.66, 0.4))
    foot = surface("wall stone", "#a89c88", "#7a6f60", 0.3, 0.92, 0.05, 3, blocks=(1.4, 0.6, 0.05, 0.6), dirt=(0.6, 0.3))
    pave = surface("paving", "#c4b69e", "#978a76", 0.5, 0.9, 0.02, 5, blocks=(0.6, 0.6, 0.05, 0.65))
    tan = np.gradient(path, axis=0)
    tan[:, 2] = 0
    tan /= np.linalg.norm(tan, axis=1)[:, None]
    nor = np.stack([-tan[:, 1], tan[:, 0], np.zeros(len(tan))], 1)
    hw = 2.9
    sides, walk, tops = [], [], []
    m = len(path)
    for sgn in (-1, 1):
        a = path + nor * sgn * hw
        b = path + nor * sgn * (hw + 0.95)
        b[:, 2] -= 9.5
        v = np.stack([a, b], 1).reshape(-1, 3)
        sides.append((v, [(i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1) for i in range(m - 1)]))
        # Parapet as a continuous low wall plus merlons.
        for off0, off1, z0, z1, dst in ((hw - 0.42, hw, -0.4, 1.0, tops), (hw - 0.02, hw + 0.16, -0.45, -0.2, tops)):
            c = [path + nor * sgn * o + np.array([0, 0, z]) for o, z in ((off0, z0), (off0, z1), (off1, z1), (off1, z0))]
            v = np.stack(c, 1).reshape(-1, 3)
            dst.append((v, [(i * 4 + e, i * 4 + e + 1, i * 4 + e + 5, i * 4 + e + 4) for i in range(m - 1) for e in range(3)] + [(0, 1, 2, 3)]))
    v = np.stack([path - nor * hw, path + nor * hw], 1).reshape(-1, 3)
    walk.append((v, [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(m - 1)]))
    dense = np.arange(0, s[-1] - 2, 1.75)
    pp = np.stack([spline(c, dense) for c in range(3)], 1)
    for i in range(len(pp) - 1):
        t_ = pp[i + 1] - pp[i]
        a = math.atan2(t_[1], t_[0])
        nn = np.array([-math.sin(a), math.cos(a), 0])
        if dense[i] > 900 and i % 2:
            continue
        for sgn in (-1, 1):
            at = pp[i] + nn * sgn * (hw - 0.21)
            tops.append(moved(box(1.12 if dense[i] < 900 else 1.7, 0.42, 0.85, 0.03), (at[0], at[1], at[2] + 0.98), a))
        if abs(t_[2]) > 0.32 and dense[i] < 420:  # stairs where it climbs
            for w in range(3):
                e = pp[i] + t_ * (w + 0.5) / 3
                walk.append(moved(box(0.62, hw * 2 - 0.9, 0.3, 0.02), (e[0], e[1], e[2] - 0.08), a))
    # Watchtowers.
    dark = surface("openings", "#3b3128", "#241e18", 0.6, 0.95)
    tile = surface("tiles", "#6f6a62", "#4c4842", 0.6, 0.8, 0.04, 4, blocks=(0.4, 0.4, 0.06, 0.5))
    wood = surface("lacquer", "#8f2f22", "#6d2219", 0.6, 0.6)
    D, TT, WW = [], [], []
    for u, house_ in ((160, True), (285, False), (432, True), (585, False), (770, True), (960, False), (1180, True), (1420, False)):
        i = min(int(u / 2.2), m - 2)
        c, a = path[i], math.atan2(tan[i][1], tan[i][0])
        w, h = 10.2, 8.4
        base = c + np.array([0, 0, -6.5])
        sides.append(moved((np.array([(sx * (w / 2 + (0.7 if z == 0 else 0)), sy * (w / 2 + (0.7 if z == 0 else 0)), z) for z in (0, 6.5 + h) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]), [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)]), base, a))
        for z in (6.5 + 3.9, 6.5 + h - 0.35):
            tops.append(moved(box(w + 0.5, w + 0.5, 0.35, 0.05), base + np.array([0, 0, z]), a))
        for q_ in range(4):
            b = a + q_ * math.pi / 2
            for j in range(3):
                g, fr = arched(1, 0, 1.15, 1.35)
                p_ = rotz(np.array([[(j - 1) * 2.9, -w / 2 - 0.05, 0]]), b)[0]
                D.append(moved(g[0], base + p_ + np.array([0, 0, 6.5 + 4.9]), b))
                tops += [moved(k_, base + p_ + np.array([0, 0, 6.5 + 4.9]), b) for k_ in fr]
            for j in range(6):
                p_ = rotz(np.array([[-w / 2 + 0.75 + j * (w - 1.5) / 5, -w / 2 + 0.2, 0]]), b)[0]
                tops.append(moved(box(1.15, 0.42, 1.7, 0.03), base + p_ + np.array([0, 0, 6.5 + h - 0.05]), b))
        for q_ in (0, math.pi):  # the walk passes through
            g, fr = arched(1, 0, 1.7, 1.7)
            p_ = rotz(np.array([[0, -w / 2 - 0.08, 0]]), a + math.pi / 2 + q_)[0]
            D.append(moved(g[0], base + p_ + np.array([0, 0, 6.5]), a + math.pi / 2 + q_))
        if house_:
            WW.append(moved(box(5.6, 4.4, 2.7, 0.05), base + np.array([0, 0, 6.5 + h]), a))
            TT.append(moved(gable(7.4, 6.4, 2.2, 0.3, 0.05, 6), base + np.array([0, 0, 6.5 + h + 2.6]), a))
    obj(join(sides), foot)
    obj(join(tops), brick)
    obj(join(walk), pave)
    obj(join(D), dark)
    obj(join(TT), tile)
    obj(join(WW), wood)
    # Forest in early autumn colours.
    r = random.Random(9)
    bark = surface("bark", *BARK, 2, 0.9, 0.05, 12)
    tones = (("#3f7022", "#93b23c"), ("#55801f", "#c0c848"), ("#c8541c", "#ffa23a"), ("#d8a020", "#ffe05a"), ("#b32a1e", "#f0603a"))
    kinds = [make_tree(foliage(f"wood{i}", a, b), bark, 9, 4.6, 0.3, 8000, 0.42, 91 + i, 12) for i, (a, b) in enumerate(tones)]
    pines = pine_kinds("#274a24", "#5f8038", bark)
    zd = lane(xs, ys, dist)
    placed = 0
    for i in range(16000):
        y = -10 + 1250 * r.random() ** 1.6
        x = r.uniform(-1, 1) * (y * 0.72 + 70)
        near = zd(x, y)
        if near < 7.5 or abs(x) > 850:
            continue
        t_ = n(x / 60, y / 60, 1.0, 3)
        z = gz(x, y)
        size = r.uniform(0.55, 1.0) * (0.62 if near < 14 else 1)
        if r.random() < 0.16:
            stamp(r.choice(pines), (x, y, z - 0.8), r.random() * 6, size * 0.75)
        else:
            c = r.choice((0, 0, 1)) if t_ > 0.46 else r.choice((0, 1, 2, 3, 4, 3, 1))
            instance(kinds[c], (x, y, z - 1.0), r.random() * 6, size)
        placed += 1
        if placed > 7000:
            break
    people = []
    for i in range(16):
        u = r.uniform(62, 260)
        j = int(u / 2.2)
        people.append(tuple(path[j] + nor[j] * r.uniform(-1.8, 1.8) + np.array([0, 0, 0.08])))
    crowd(people)
    m_ = mist("ridge mist", 0.004, 2.3, 0.18, 0.46)
    puff(m_, (-360, 980, 130), (330, 260, 46))
    puff(m_, (380, 900, 120), (300, 240, 44))
    sky(27, -112, 0.06, 0.62, 0.75, seed=13.9, dust=0.7, tint=(1.0, 0.9, 0.8), cloud_power=1.05)
    sun(24, -104, 5.2, (1, 0.82, 0.58))
    camera((12, -24, 66.5), (-6, 200, 69), 30)
    shot("great-wall", exposure=0.92)


# ================================================================== the moai
def statue(seed=0):
    """A moai about 8 m tall facing -y: brow, long nose, deep sockets, pursed lips, long ears, arms at the sides."""
    r = random.Random(seed)
    j = lambda a: 1 + r.uniform(-a, a)  # noqa: E731
    w = 1.0 * j(0.05)
    p = [loft([(-0.6, 0, 0.1, 1.62 * w, 0.95, 3), (0.6, 0, 0.05, 1.6 * w, 1.0, 2.8), (2.2, 0, -0.05, 1.72 * w, 1.05, 2.6), (3.2, 0, 0.0, 1.62 * w, 0.92, 2.6), (3.75, 0, 0.05, 1.15 * w, 0.75, 2.4), (4.2, 0, 0.0, 0.85, 0.72, 2.4)], 48)]
    # Head: tall block, broad at the jaw, leaning a little back, flat on top.
    h = 1.0 * j(0.06)
    p.append(loft([(3.55, 0, -0.42, 0.55, 0.34, 2.6), (3.75, 0, -0.32, 0.86, 0.62, 2.8), (4.2, 0, -0.16, 1.0, 0.8, 3), (5.3, 0, 0.0, 0.94, 0.8, 3), (6.2, 0, 0.12, 0.92, 0.8, 3.2), (6.35 + 0.9 * h, 0, 0.26, 0.86, 0.72, 3), (6.62 + 0.95 * h, 0, 0.3, 0.6, 0.5, 2.6)], 48))
    zb = 6.28
    p.append(loft([(zb - 0.12, 0, -0.62, 0.9, 0.3, 3.2), (zb + 0.12, 0, -0.62, 0.97, 0.36, 3.4), (zb + 0.42, 0, -0.42, 0.93, 0.36, 3), (zb + 0.75, 0, -0.26, 0.86, 0.3, 2.6)], 40))  # brow
    nose = np.array([(-0.17, -0.7, zb), (0.17, -0.7, zb), (0.4, -0.78, 4.78), (-0.4, -0.78, 4.78), (-0.1, -0.98, zb), (0.1, -0.98, zb), (0.24, -1.46, 4.86), (-0.24, -1.46, 4.86)], float)
    p.append((nose, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7), (3, 2, 1, 0)]))
    p += [ball((s_ * 0.34, -1.0, 4.94), (0.2, 0.26, 0.2)) for s_ in (-1, 1)]
    p += [ball((0, -0.98, 4.46), (0.52, 0.2, 0.12)), ball((0, -0.98, 4.2), (0.47, 0.19, 0.11)), ball((0, -0.86, 3.86), (0.5, 0.26, 0.24))]
    p += [ball((s_ * 0.55, -0.62, 5.2), (0.34, 0.3, 0.62)) for s_ in (-1, 1)]  # cheeks
    for s_ in (-1, 1):
        p.append(moved(box(0.24, 0.42, 2.1, 0.1), (s_ * 1.02, 0.02, 4.45)))
        p.append(ball((s_ * 1.05, 0.0, 4.5), (0.17, 0.25, 0.42)))
        p.append(tube([(s_ * 1.6, 0.05, 3.1), (s_ * 1.74, -0.1, 2.0), (s_ * 1.66, -0.35, 0.9), (s_ * 1.2, -0.86, 0.35), (s_ * 0.45, -1.06, 0.25)], [0.36, 0.33, 0.27, 0.2, 0.13], 12))
        p += [tube([(s_ * (0.75 - q * 0.02), -1.02, 0.34 - q * 0.13), (s_ * 0.16, -1.1, 0.28 - q * 0.13)], 0.07, 6) for q in range(4)]
    p.append(ball((0, -0.98, 0.95), (0.1, 0.1, 0.1)))
    return p


def moai():
    reset({"color": (0.72, 0.83, 0.96), "power": 0.8, "start": 260, "density": 0.0004})
    tuff = surface("volcanic tuff", "#a08d74", "#6a5b4c", 0.55, 0.95, 0.07, 5, dirt=(0.62, 0.7))
    lich = surface("tuff b", "#b09c7e", "#726350", 0.7, 0.95, 0.07, 5, dirt=(0.6, 0.7))
    scoria = surface("red scoria", "#a8482e", "#7a3020", 0.8, 0.95, 0.1, 4)
    kinds = [_hidden(carve(statue(i), tuff if i % 2 else lich, 0.055, 2, 0.12, 0.7, f"moai{i}")) for i in range(4)]
    hats = [_hidden(carve([lathe([(0.9, 0), (1.12, 0.12), (1.14, 0.85), (1.0, 1.0)], 28), moved(cyl(0.62, 0.55, 0.4, 20), (0, 0, 0.95))], scoria, 0.06, 1, 0.1, 0.5))]
    # The platform runs from near left to far right.
    a = math.radians(24)
    ux, uy = math.cos(a), math.sin(a)
    ox, oy = -21.5, 35.0
    r = random.Random(4)
    spots = [(0, 0, 1.06), (6.0, 1, 0.98), (11.6, 2, 1.04), (17.4, 3, 0.93), (22.8, 1, 1.0), (28.6, 2, 0.9), (34.0, 0, 1.0), (39.8, 3, 0.95), (45.4, 1, 0.9), (51.0, 2, 1.0), (57, 0, 0.94)]
    top = 2.35
    for i, (d, k, s) in enumerate(spots):
        x, y = ox + ux * d, oy + uy * d
        t = a + r.uniform(-0.05, 0.05)
        o = instance(kinds[k], (x, y, top + 0.45 * s), t, s)
        o.rotation_euler = (r.uniform(-0.015, 0.02), r.uniform(-0.015, 0.015), t)
        if i in (1, 4, 7):
            instance(hats[0], (x - 0.24 * math.sin(a) * s, y + 0.24 * s, top + 0.45 * s + 7.45 * s), t, s)
    stones = surface("basalt", "#6d6259", "#453d38", 0.7, 0.95, 0.08, 4)
    P = []
    for d in np.arange(-5, 63, 1.5):
        for row in range(3):
            w, h = r.uniform(1.2, 1.7), top / 3
            P.append(moved(box(w, 1.2, h * 1.04, 0.14), (ox + ux * (d + row * 0.7) + uy * 2.0, oy + uy * (d + row * 0.7) - ux * 2.0, row * h - 0.1), a + r.uniform(-0.05, 0.05)))
    P.append(moved(box(70, 4.6, top, 0.1), (ox + ux * 29, oy + uy * 29, -0.1), a))
    for i in range(900):  # cobbled ramp in front
        d, q = r.uniform(-6, 63), r.random()
        s = r.uniform(0.18, 0.5)
        x, y = ox + ux * d + uy * (2.6 + q * 5.2), oy + uy * d - ux * (2.6 + q * 5.2)
        P.append(moved(ico(s, 1, 0.2, i, 0.7), (x, y, 1.25 * (1 - q) ** 1.2 + 0.0)))
    obj(join(P), stones)
    # One fallen top hat in the grass.
    o = instance(hats[0], (9.5, 26.5, 0.75), 0.6, 1.0)
    o.rotation_euler = (1.4, 0.3, 0.6)
    # Grass slope, cliff edge, ocean, a volcano across the bay.
    n = Noise(6)
    xs = np.concatenate([np.linspace(-420, -72, 60), np.linspace(-70, 90, 260), np.linspace(92, 420, 60)])
    ys = np.concatenate([np.linspace(2, 90, 200), np.linspace(91, 220, 90)])
    X, Y = np.meshgrid(xs, ys, indexing="ij")
    back = Y - 74 - X * 0.42 + (n(X / 26, Y / 26, 1.0, 4) - 0.5) * 22
    Z = (n(X / 24, Y / 24, 1.0, 4) - 0.5) * 1.3 - 26 * smooth(back, 0, 34) - 0.1
    slope = steep("turf", ("#6a5445", "#4a3a32"), ("#8fae3e", "#66902f"), 0.09, 0.5, 0.15, 0.35)
    obj(grid(xs, ys, Z), slope, smooth_=True)
    gz = lane(xs, ys, Z)
    ripple_plane(-30000, 60, 30000, 60000, -18, "#165a86", rough=0.09, bump=0.6, scale=0.06, stretch=(1, 2.0, 1), mirror=0.45)
    xs2, ys2 = np.linspace(-700, 5200, 300), np.linspace(1500, 4800, 160)
    X2, Y2 = np.meshgrid(xs2, ys2, indexing="ij")
    q = np.hypot((X2 - 2300) / 1.7, Y2 - 3100) + (n(X2 / 420, Y2 / 420, 1.0, 5) - 0.5) * 340
    Z2 = np.interp(q, [0, 170, 330, 700, 1000, 1060, 1200], [330, 372, 360, 170, 70, -20, -60]) + (n(X2 / 160, Y2 / 160, 1.0, 5) - 0.5) * 50
    obj(grid(xs2, ys2, Z2 - 10), steep("poike", ("#7a6250", "#54443a"), ("#7f9a42", "#567a33"), 0.004, 0.5, 0.14, 6), smooth_=True)
    foam = surface("foam", "#ffffff", "#e4eef4", 0.4, 0.6, 0.3, 2)
    fo = []
    for i in range(700):
        x = r.uniform(-300, 300)
        y = 74 + x * 0.42 + 30 + r.gauss(4, 4)
        if y > 62:
            s = r.uniform(0.6, 2.2)
            fo.append(moved((ico(1, 1)[0] * np.array([s * 2, s, s * 0.35]), ico(1, 1)[1]), (x, y, -17.8)))
    obj(join(fo), foam, smooth_=True)
    blade = foliage("grass", "#6b9226", "#cddc5c", trans=0.4)
    tuft = [make_grass(blade, 1.8, 6200, 0.2, 5), make_grass(blade, 1.8, 5200, 0.36, 6)]
    bark = surface("bark", *BARK, 2, 0.9)
    fl = [make_tree(foliage(f"wild{i}", c, d), bark, 0.45, 0.45, 0.012, 900, 0.07, 65 + i, 6) for i, (c, d) in enumerate((("#f2b21c", "#ffe36a"), ("#ffffff", "#f4efd8"), ("#e0447e", "#ffb0c8")))]
    for i in range(1300):
        y = 5 + 48 * r.random() ** 1.1
        x = r.uniform(-1, 1) * (y * 0.74 + 3)
        lx = -(x - ox) * uy + (y - oy) * ux
        if lx > -4.6:
            continue
        instance(r.choice(tuft), (x, y, gz(x, y) - 0.05), r.random() * 6, r.uniform(0.7, 1.25))
        if r.random() < 0.2:
            instance(r.choice(fl), (x, y, gz(x, y) - 0.1), r.random() * 6, r.uniform(0.5, 1.1))
    rock = [ico(1, 3, 0.25, i, 0.65) for i in range(4)]
    for i in range(46):
        y = r.uniform(10, 40)
        x = r.uniform(-1, 1) * (y * 0.7 + 3)
        if -(x - ox) * uy + (y - oy) * ux < -8:
            s = r.uniform(0.15, 0.75)
            obj(rock[i % 4], stones, (x, y, gz(x, y)), r.random() * 6, s, smooth_=True)
    sky(38, -132, 0.055, 0.7, 0.75, seed=26.1, dust=0.2, tint=(1.0, 0.95, 0.88), cloud_power=1.08)
    sun(36, -130, 5.2, (1, 0.88, 0.68))
    camera((-3, -2, 6.4), (-1.5, 40, 7.0), 29)
    shot("moai", exposure=0.9)


ALL = {"pyramids": giza, "machu-picchu": machu, "great-wall": great_wall, "moai": moai}
