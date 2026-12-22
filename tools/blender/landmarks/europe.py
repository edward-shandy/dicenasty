"""The United Kingdom, Germany, the Netherlands, Switzerland, Italy and Spain."""
from extras import *  # noqa: F401,F403
from extras import _hide


# ================================================================== United Kingdom: Westminster from the Thames
def westminster():
    reset({"color": (0.74, 0.79, 0.88), "power": 0.72, "start": 330, "density": 0.0006})
    stone = surface("stone", "#d9bf8d", "#b3935f", 0.09, 0.85, 0.03, 3, dirt=(0.62, 0.35))
    dark = surface("tracery", "#a98957", "#8a6c42", 0.2, 0.9, dirt=(0.6, 0.4))
    glass = glass_pane()
    slate = surface("slate", "#4d5864", "#39424d", 0.2, 0.5, blocks=(0.9, 0.5, 0.05, 0.6), metal=0.1)
    gold = surface("gold", "#f0b83c", "#d08f22", 0.5, 0.3, metal=0.85)
    dial = surface("dial", "#fbf7e8", "#efe7cf", 0.4, 0.35)
    black = surface("hands", "#1c2433", None, 1, 0.4)
    mats = dict(stone=stone, dark=dark, glass=glass, slate=slate, gold=gold, dial=dial, black=black)

    # Elizabeth Tower.
    P = {k: [] for k in mats}
    W, H = 12.2, 53.0
    P["stone"].append(box(W, W, H, 0.1))
    P["stone"].append(box(W + 2, W + 2, 4, 0.2))
    for q in range(4):
        a = q * math.pi / 2
        on = lambda x, y, z: (*rotz(np.array([[x, y, 0]], float), a)[0][:2], z)  # noqa: E731
        for i in range(8):
            x = -W / 2 + 1.35 + i * (W - 2.7) / 7
            P["stone"].append(moved(box(0.34, 0.55, H - 4, 0.05), on(x, -W / 2 - 0.2, 4), a))
        for i in range(7):
            x = -W / 2 + 1.35 + (i + 0.5) * (W - 2.7) / 7
            for lv in range(7):
                g, fr = arched(1, 0, 0.62, 3.6)
                P["glass" if i in (2, 3, 4) else "dark"].append(moved(g[0], on(x, -W / 2 - 0.02, 6 + lv * 6.7), a))
        for lv in range(8):
            P["stone"].append(moved(box(W + 0.7, 0.5, 0.42, 0.08), on(0, -W / 2 - 0.12, 4.6 + lv * 6.7), a))
        # Clock stage.
        z = H
        P["stone"].append(moved(box(W + 1.9, 1.2, 1.3, 0.2), on(0, -W / 2 - 0.5, z - 0.6), a))
        P["gold"].append(moved(box(9.6, 0.5, 9.6, 0.1), on(0, -W / 2 - 0.65, z + 1.0), a))
        P["stone"].append(moved(box(8.9, 0.5, 8.9, 0.1), on(0, -W / 2 - 0.75, z + 1.35), a))
        face = rotx(cyl(3.75, 3.75, 0.3, 48)[0], math.pi / 2)
        P["dial"].append(moved((face, cyl(3.75, 3.75, 0.3, 48)[1]), on(0, -W / 2 - 0.85, z + 5.8), a))
        for rr, tk in ((3.8, 0.22), (2.5, 0.07)):
            ring = [(math.cos(t) * rr, -W / 2 - 1.2, z + 5.8 + math.sin(t) * rr) for t in np.linspace(0, math.tau, 49)]
            P["gold" if tk > 0.1 else "black"].append(moved(tube(ring, tk, 5), (0, 0, 0), a))
        for i in range(12):
            t = i / 12 * math.tau
            c, s = math.cos(t), math.sin(t)
            P["black"].append(moved(beam((c * 2.65, -W / 2 - 1.2, z + 5.8 + s * 2.65), (c * 3.35, -W / 2 - 1.2, z + 5.8 + s * 3.35), 0.3, 0.08), (0, 0, 0), a))
        for t, ln, tk in ((math.radians(60), 2.0, 0.42), (math.radians(-30), 3.2, 0.28)):
            P["black"].append(moved(beam((0, -W / 2 - 1.26, z + 5.8), (math.cos(t) * ln, -W / 2 - 1.26, z + 5.8 + math.sin(t) * ln), tk, 0.1), (0, 0, 0), a))
        # Belfry openings, gilt lantern.
        for i in range(7):
            x = (i - 3) * 1.62
            g, fr = arched(1, 0, 1.0, 3.0)
            P["glass"].append(moved(g[0], on(x, -W / 2 - 0.45, z + 12.4), a))
            P["stone"].append(moved(box(0.36, 0.5, 5.0, 0.05), on(x - 0.81, -W / 2 - 0.55, z + 12), a))
        P["gold"].append(moved(box(W + 2.2, 0.8, 0.8, 0.15), on(0, -W / 2 - 0.7, z + 16.6), a))
        for sx in (-1, 1):
            P["stone"].append(moved(cyl(0.95, 0.85, 19.5, 8), on(sx * (W / 2 + 0.3), -W / 2 - 0.3, z - 0.5)))
            P["gold"].append(moved(cyl(0.9, 0.02, 3.6, 8), on(sx * (W / 2 + 0.3), -W / 2 - 0.3, z + 19)))
        for i in range(5):  # dormers on the iron roof
            for lv in (0, 1):
                if lv and i in (0, 4):
                    continue
                k = 1 - (0.17 + lv * 0.3)
                P["gold"].append(moved(cyl(0.4, 0.02, 1.7, 4), on((i - 2) * 2.0 * k, -(W / 2 + 0.6) * k - 0.2, z + 18.6 + lv * 3.6), a))
        for i in range(5):
            g, fr = arched(1, 0, 0.75, 2.2)
            P["glass"].append(moved(g[0], on((i - 2) * 1.05, -2.95, z + 27.2), a))
            P["gold"].append(moved(box(0.22, 0.3, 3.6, 0.03), on((i - 2.5) * 1.05, -3.0, z + 27), a))
    P["stone"].append(moved(box(W + 0.9, W + 0.9, 17.4, 0.1), (0, 0, H)))
    P["slate"].append(moved(lathe([(9.4, 0), (4.2, 9.6)], 4, phase=math.pi / 4), (0, 0, H + 17.4)))
    P["gold"].append(moved(box(6.9, 6.9, 0.6, 0.1), (0, 0, H + 26.8)))
    P["stone"].append(moved(box(5.7, 5.7, 3.6, 0.1), (0, 0, H + 27)))
    P["gold"].append(moved(box(7.0, 7.0, 0.5, 0.1), (0, 0, H + 30.6)))
    P["slate"].append(moved(lathe([(4.8, 0), (0.3, 11.5)], 4, phase=math.pi / 4), (0, 0, H + 31)))
    P["gold"].append(moved(lathe([(0.3, 0), (0.7, 0.7), (0.2, 1.4), (0.5, 2.0), (0.1, 2.6), (0.04, 5)], 10), (0, 0, H + 42.3)))
    put(P, mats, (6, 6, 0))

    # The palace: one Gothic bay, repeated along the river.
    B = {k: [] for k in ("stone", "dark", "glass")}
    bay, h = 5.2, 21.0
    B["stone"].append(moved(box(bay, 1.0, h, 0.02), (0, 0.5, 0)))
    for z, wh in ((2.2, 2.4), (6.6, 6.0), (15.0, 2.2)):
        g, fr = arched(1, 0, 2.7, wh - 0.6)
        B["glass"] += [moved((g[0][0] * np.array([1, 1, 0.92]), g[0][1]), (0, -0.05, z))]
        for x in (-0.68, 0, 0.68):
            B["stone"].append(moved(box(0.14, 0.2, wh + 0.8, 0.02), (x, -0.1, z)))
        B["stone"].append(moved(box(2.9, 0.2, 0.16, 0.02), (0, -0.1, z + wh * 0.55)))
        B["stone"].append(moved(box(bay, 0.35, 0.36, 0.05), (0, -0.1, z - 0.6)))
    for x in np.linspace(-2.0, 2.0, 7):
        B["dark"].append(moved(box(0.34, 0.12, 1.1, 0.02), (x, -0.03, 13.2)))
        B["stone"].append(moved(box(0.36, 0.5, 0.9, 0.03), (x, 0.3, h + 0.1)))
    B["stone"] += [moved(box(0.95, 1.2, h + 1.4, 0.1), (-bay / 2, -0.2, 0)), moved(cyl(0.62, 0.02, 3.6, 4), (-bay / 2, -0.2, h + 1.3)), moved(box(bay, 0.5, 0.5, 0.05), (0, 0.2, h - 0.2))]
    unit = template(B, mats)
    for i in range(44):
        x = -9 - i * bay
        stamp(unit, (x, (-2.5 if i % 15 in (6, 7, 8) else 0), 0))
    obj(gable(232, 17, 8.5, 0.2), slate, (-122, 12, 21.4))
    obj(box(232, 16, 21), stone, (-122, 9.5, 0))
    R_ = {k: [] for k in ("stone", "slate", "gold", "glass")}

    def turret(x, y, w, h_, cap):
        R_["stone"].append(moved(box(w, w, h_, 0.1), (x, y, 0)))
        for sx in (-1, 1):
            for sy in (-1, 1):
                R_["stone"].append(moved(cyl(w * 0.11, w * 0.1, h_ + w * 0.32, 8), (x + sx * w / 2, y + sy * w / 2, 0)))
                R_["slate"].append(moved(cyl(w * 0.13, 0.02, w * 0.42, 8), (x + sx * w / 2, y + sy * w / 2, h_ + w * 0.3)))
        for lv in range(int(h_ / 11)):
            for i in (-1, 0, 1):
                g, fr = arched(1, 0, w * 0.17, 5.6)
                R_["glass"].append(moved(g[0], (x + i * w * 0.27, y - w / 2 - 0.02, 5 + lv * 11)))
            R_["stone"].append(moved(box(w * 1.04, w * 1.04, 0.6, 0.1), (x, y, 2.4 + lv * 11)))
        if cap:
            R_["slate"].append(moved(roof(w * 0.96, w * 0.96, cap, 0.35), (x, y, h_)))

    turret(-226, 24, 24, 92, 6)
    R_["gold"].append(moved(cyl(0.3, 0.05, 24, 6), (-226, 24, 96)))
    for x in (-10, -52, -88, -128, -166, -200):
        turret(x - 2, 0.5, 9.0, 27, 7)
    R_["stone"].append(moved(cyl(8, 7, 26, 8), (-112, 32, 30)))
    R_["stone"].append(moved(cyl(7, 0.3, 36, 8), (-112, 32, 56)))
    for i in range(9):
        R_["slate"].append(moved(cyl(1.1, 0.02, 9, 6), (-34 - i * 21, 14, 27)))
    put(R_, mats)

    # Embankment, terrace, river.
    wall = surface("wall", "#a79a80", "#7f745f", 0.15, 0.85, 0.02, 3, blocks=(2.2, 0.8, 0.04, 0.6), dirt=(0.5, 0.3))
    obj(box(520, 60, 9, 0.2), wall, (-200, 16, -8.4))
    obj(box(520, 1.0, 1.6, 0.1), stone, (-200, -13.6, 0.4))
    obj(plane(-3000, -900, 3000, 40, -5.6), water("thames", "#41574f", 0.05, 0.1, 0.32, (1, 1.9, 1)))
    obj(plane(-3000, 30, 3000, 4000, 0), surface("ground", "#7f8a66", "#66724f", 0.01, 0.95))
    awn = [surface("awning", "#b32a38", "#d9d2c4", 0.35, 0.8), surface("awning2", "#2f6a4c", "#d9d2c4", 0.35, 0.8)]
    for i in range(18):
        obj(gable(7.6, 5, 1.6, 0.1), awn[i > 8], (-24 - i * 8.4, -8.6, 3.2))
    lamp = surface("lamp", "#1f3b33", None, 1, 0.5)

    # Westminster Bridge in its green, with buses.
    green = surface("bridge", "#4f8a66", "#3c7253", 0.2, 0.5)
    G = {"green": [], "stone": [], "lamp": [], "glass": []}
    span, n = 34, 7
    for i in range(n):
        x = 17 + i * span
        for y in (-12.6, 12.6):
            v, f = [], []
            for k in range(15):
                u = k / 14 * 2 - 1
                z = -5.4 + 8.4 * math.sqrt(max(0, 1 - (u * 0.985) ** 2))
                v += [(x + u * (span / 2 - 1.6), y, z), (x + u * (span / 2 - 1.6), y, 4.2)]
            for k in range(14):
                f.append((k * 2, k * 2 + 2, k * 2 + 3, k * 2 + 1))
            G["green"].append((np.array(v), f))
            for k in range(-6, 7):
                G["green"].append(moved(box(0.24, 0.24, 6 * (1 - math.sqrt(max(0, 1 - (k / 7) ** 2))) + 0.4, 0.02), (x + k * (span - 3) / 13, y - 0.12, 4.0 - 6 * (1 - math.sqrt(max(0, 1 - (k / 7) ** 2))))))
        G["stone"].append(moved(box(3.4, 30, 13, 0.4), (x + span / 2, 0, -8)))
        G["lamp"].append(moved(cyl(0.16, 0.1, 4.6, 6), (x + span / 2, -13, 5.2)))
        G["lamp"] += [moved(ico(0.42, 1), (x + span / 2 + s * 0.7, -13, 9.6 + (s == 0) * 0.8)) for s in (-1, 0, 1)]
    G["green"] += [moved(box(span * n + 4, 0.5, 1.5, 0.1), (span * n / 2, y, 4.0)) for y in (-12.8, 12.8)]
    G["stone"].append(moved(box(span * n + 4, 25, 0.7, 0.1), (span * n / 2, 0, 3.6)))
    put(G, dict(green=green, stone=wall, lamp=lamp, glass=glass), (25, -18, 0), math.radians(-52))
    red = surface("bus red", "#d5202a", "#b9161f", 0.3, 0.3, coat=0.6)
    tyre, white = surface("tyre", "#1d1f24", None, 1, 0.8), surface("white", "#f2efe6", None, 1, 0.5)

    def bus(d, flip):
        Q = {"red": [box(11.2, 2.6, 4.2, 0.25)], "glass": [], "white": [], "tyre": []}
        for lv in (0.95, 2.75):
            Q["glass"].append(moved(box(10.6, 2.66, 0.95, 0.06), (0, 0, lv)))
            for i in range(7):
                Q["red"].append(moved(box(0.16, 2.7, 1.0, 0.02), (-4.6 + i * 1.53, 0, lv)))
        Q["white"].append(moved(box(6, 2.7, 0.5, 0.02), (0, 0, 2.1)))
        for x in (-3.6, 3.4):
            for y in (-1.2, 1.2):
                c = cyl(0.5, 0.5, 0.3, 14)
                Q["tyre"].append(moved((rotx(c[0], math.pi / 2), c[1]), (x, y + 0.15, 0.1)))
        a = math.radians(-52)
        c, s = math.cos(a), math.sin(a)
        y = -6 if flip else 6
        put(Q, dict(red=red, glass=glass, white=white, tyre=tyre), (25 + c * d - s * y, -18 + s * d + c * y, 4.7), a)

    for d, flip in ((24, True), (62, True), (43, False), (108, True), (92, False)):
        bus(d, flip)
    # A river boat.
    boat = {"white": [], "red": [], "glass": []}
    hull = [(-13, 0), (-12, 2.3), (6, 2.5), (11, 1.4), (14, 0)]
    v = [(x, s * y, z) for x, y in hull for s in (-1, 1) for z in (0, 1.7)]
    boat["red"].append((np.array(v), [(i * 4 + a, i * 4 + 4 + a, i * 4 + 4 + b, i * 4 + b) for i in range(4) for a, b in ((0, 1), (3, 2), (1, 3))]))
    boat["white"] += [moved(box(17, 4.0, 2.2, 0.2), (-2, 0, 1.6)), moved(box(10, 3.2, 0.2, 0.05), (-3, 0, 5.6))]
    boat["white"] += [moved(box(0.12, 0.12, 1.9, 0.01), (-7.5 + i * 3, s * 1.5, 3.8)) for i in range(4) for s in (-1, 1)]
    boat["glass"].append(moved(box(15.6, 4.06, 1.0, 0.1), (-2, 0, 2.3)))
    put(boat, dict(white=white, red=surface("hull", "#1f4f8a", None, 1, 0.4), glass=glass), (-52, -78, -5.7), 0.12)

    bark = surface("bark", *BARK, 2, 0.9, 0.05, 12)
    tree = [make_tree(foliage("leaf", "#3f7426", "#a0c24a"), bark, 14, 7, 0.4, 14000, 0.45, 51, 12)]
    r = random.Random(4)
    for i in range(26):
        instance(tree[0], (24 + i * 9 + r.uniform(-2, 2), 26 + r.uniform(0, 40), 0), r.random() * 6, r.uniform(0.8, 1.2))
    skyline(60, 520, 90, 420, 60, 16, 44, [("#d9cdb8", "#5d6570"), ("#c5a78a", "#51565f"), ("#e6e0d2", "#6b7683")], 9)
    skyline(-600, -260, 90, 420, 40, 14, 40, [("#d9cdb8", "#5d6570"), ("#c5a78a", "#51565f"), ("#e6e0d2", "#6b7683")], 5)
    sky(26, -126, 0.055, 0.72, 0.75, seed=3.3, dust=0.4, tint=(1.0, 0.92, 0.84), cloud_power=1.05)
    sun(24, -132, 5.0, (1, 0.82, 0.6))
    camera((38, -206, 5), (-28, 0, 43.5), 26)
    shot("united-kingdom", exposure=0.95)


# ================================================================== Germany: the Brandenburg Gate
def fluted(r0, r1, h, n=20):
    v, f, m = [], [], n * 4
    for z, r in ((0, r0), (h * 0.33, r0 * 0.985), (h, r1)):
        for i in range(m):
            a = i / m * math.tau
            v.append((math.cos(a) * r * (1 - 0.055 * (i % 4 in (1, 2, 3)) - 0.02 * (i % 4 == 2)), math.sin(a) * r * (1 - 0.055 * (i % 4 in (1, 2, 3)) - 0.02 * (i % 4 == 2)), z))
    for k in range(2):
        for i in range(m):
            j = (i + 1) % m
            f.append((k * m + i, k * m + j, (k + 1) * m + j, (k + 1) * m + i))
    return np.array(v), f


def brandenburg():
    reset({"color": (0.86, 0.8, 0.78), "power": 0.75, "start": 110, "density": 0.0009})
    sand = surface("sandstone", "#e2cf9f", "#c2a872", 0.16, 0.85, 0.02, 3, blocks=(2.4, 0.9, 0.018, 0.8), dirt=(0.72, 0.4))
    plain = surface("sand plain", "#e8d6a8", "#cdb57f", 0.2, 0.85, 0.02, 4, dirt=(0.74, 0.5))
    shade = surface("relief", "#c9b27c", "#a88f5c", 0.6, 0.9, 0.12, 2.4)
    copper = surface("copper", "#5fa58c", "#3b7d6b", 0.5, 0.45, 0.03, 5, metal=0.35, dirt=(0.6, 1.4))
    gilt = surface("gilt", "#f0b83c", "#d08f22", 0.5, 0.3, metal=0.85)
    P = {k: [] for k in ("sand", "plain", "shade", "copper", "gilt")}
    xs = [-23.6, -14.9, -7.1, 7.1 * 0 + 0.0, 7.1, 14.9, 23.6]
    xs = [-20.6, -11.6, -3.9, 3.9, 11.6, 20.6]
    for x in xs:
        for y in (-5.0, 5.0):
            P["plain"] += [moved(fluted(0.9, 0.74, 12.4), (x, y, 1.0)), moved(cyl(1.25, 1.1, 0.5, 24), (x, y, 0.55)), moved(cyl(0.78, 1.15, 0.5, 24), (x, y, 13.4)), moved(box(2.4, 2.4, 0.45, 0.04), (x, y, 13.85))]
        P["sand"].append(moved(box(1.5, 9.0, 13.6, 0.05), (x, 0, 0.6)))
        for lv in (1.2, 6.6):
            P["shade"].append(moved(box(1.56, 6.4, 4.4, 0.05), (x, 0, lv)))
    P["sand"].append(moved(box(46, 15.5, 0.6, 0.05), (0, 0, 0)))
    # Entablature with triglyphs, cornice, stepped attic with its long relief.
    z = 14.3
    P["plain"].append(moved(box(45.2, 12.6, 1.35, 0.03), (0, 0, z)))
    P["plain"].append(moved(box(45.0, 12.4, 1.5, 0.03), (0, 0, z + 1.35)))
    for i in range(23):
        x = -21.9 + i * 43.8 / 22
        for y in (-6.25, 6.25):
            for k in (-0.26, 0, 0.26):
                P["plain"].append(moved(box(0.18, 0.2, 1.4, 0.02), (x + k, y, z + 1.4)))
        if i < 22:
            P["shade"].append(moved(box(1.1, 0.1, 1.0, 0.02), (x + 1.0, -6.24, z + 1.6)))
    P["plain"].append(moved(box(47.0, 14.4, 0.55, 0.12), (0, 0, z + 2.85)))
    P["plain"].append(moved(box(46.2, 13.6, 0.35, 0.05), (0, 0, z + 3.4)))
    P["plain"].append(moved(box(40.0, 10.6, 3.6, 0.03), (0, 0, z + 3.7)))
    P["shade"].append(moved(box(20.0, 10.75, 2.3, 0.03), (0, 0, z + 4.4)))
    P["plain"].append(moved(box(41.0, 11.6, 0.45, 0.1), (0, 0, z + 7.2)))
    for i, w in enumerate((27, 25, 23, 21)):
        P["plain"].append(moved(box(w, 9.6 - i * 0.8, 0.42, 0.03), (0, 0, z + 7.65 + i * 0.42)))
    top = z + 9.33
    P["plain"].append(moved(box(12.0, 6.4, 1.1, 0.05), (0, 0, top)))
    top += 1.1
    # The Quadriga.
    for i, x in enumerate((-2.9, -1.0, 1.0, 2.9)):
        for m in horse(1.0 if i % 2 else 0.6):
            P["copper"].append(moved(m, (x, -1.2 + 0.25 * abs(x) * 0.4, top), x * 0.035, 1.18))
    P["copper"].append(moved(lathe([(1.35, 0.8), (1.5, 1.5), (1.45, 2.3), (1.3, 2.3), (1.3, 0.9)], 18, False), (0, 1.9, top)))
    for s in (-1, 1):
        w = lathe([(1.05, -0.09), (1.05, 0.09), (0.86, 0.09), (0.86, -0.09), (1.05, -0.09)], 24, False)
        P["copper"].append(moved((roty(w[0], math.pi / 2), w[1]), (s * 1.6, 2.0, top + 1.05)))
        for k in range(8):
            a = k / 8 * math.tau
            P["copper"].append(beam((s * 1.6, 2.0, top + 1.05), (s * 1.6, 2.0 + math.cos(a) * 0.95, top + 1.05 + math.sin(a) * 0.95), 0.09))
        fan = [(s * 0.25, 2.1, top + 4.3)]
        feathers = []
        for k in range(9):  # wings
            t = k / 8
            a = math.radians(78 - 105 * t)
            ln = 2.5 - 1.1 * t
            feathers.append(beam((s * 0.3, 2.15 + 0.05 * k, top + 4.35 - t * 0.7), (s * (0.3 + math.cos(a) * ln), 2.4 + 0.08 * k, top + 4.35 - t * 0.7 + math.sin(a) * ln), 0.34, 0.07))
        P["copper"] += feathers
    P["copper"] += [moved(lathe([(0.75, 0.9), (0.62, 2.0), (0.42, 2.9), (0.5, 3.4), (0.42, 3.9), (0.15, 4.2), (0.13, 4.35)], 14), (0, 1.9, top)), moved(ico(0.3, 2), (0, 1.9, top + 4.65))]
    P["copper"] += [tube([(0.4, 1.9, top + 3.8), (0.9, 1.4, top + 3.6), (1.15, 0.9, top + 4.2)], [0.14, 0.11, 0.09], 7), tube([(-0.4, 1.9, top + 3.8), (-0.8, 1.3, top + 3.2), (-0.6, 0.7, top + 3.0)], [0.14, 0.11, 0.09], 7)]
    P["copper"].append(tube([(1.15, 0.9, top + 1.6), (1.15, 0.9, top + 6.4)], 0.07, 7))
    ring = [(1.15 + math.cos(t) * 0.55, 0.9, top + 6.9 + math.sin(t) * 0.55) for t in np.linspace(0, math.tau, 25)]
    P["gilt"] += [tube(ring, 0.1, 6), beam((1.15, 0.86, top + 6.55), (1.15, 0.86, top + 7.3), 0.24, 0.07), beam((0.85, 0.86, top + 7.0), (1.45, 0.86, top + 7.0), 0.22, 0.07)]
    P["copper"] += [tube([(1.15, 0.9, top + 7.4), (1.15, 0.9, top + 8.1)], [0.16, 0.12], 7), beam((1.15, 0.9, top + 8.0), (0.2, 0.9, top + 8.5), 0.36, 0.06), beam((1.15, 0.9, top + 8.0), (2.1, 0.9, top + 8.5), 0.36, 0.06), moved(ico(0.15, 1), (1.15, 0.8, top + 8.3))]
    mats = dict(sand=sand, plain=plain, shade=shade, copper=copper, gilt=gilt)
    put(P, mats, soft=("copper",))
    # Guard houses beside the gate and the pale blocks on the square.
    G = {"plain": [], "sand": [], "shade": []}
    for s in (-1, 1):
        cx = s * 33.5
        G["sand"].append(moved(box(12, 13, 8.6, 0.05), (cx, 1.2, 0)))
        G["plain"].append(moved(box(14.6, 18.4, 0.9, 0.1), (cx, -0.8, 9.0)))
        G["plain"].append(moved(prism(18.4, 14.6, 3.0), (cx, -0.8, 9.9), math.pi / 2))
        for i in range(5):
            G["plain"] += [moved(column(0.5, 8.4, 18), (cx + (i - 2) * 3.0, -9.0, 0.6)), moved(column(0.5, 8.4, 18), (cx - s * 6.4, -6 + i * 3.0, 0.6))]
        G["plain"].append(moved(box(15, 19, 0.6, 0.05), (cx, -0.8, 0)))
    put(G, mats)
    block = city("berlin", "#e6dcc4", "#56626f", 3.4, 4.0, 1.5)
    roof_ = surface("roof", "#8a958f", "#6c7772", 0.2, 0.5, metal=0.2)
    for s in (-1, 1):
        for y, d, h in ((-24, 26, 22), (-54, 32, 21), (-90, 36, 23)):
            obj(box(30, d, h, 0.1), block, (s * 62, y, 0))
            obj(roof(31, d + 1, 4.5, 0.6), roof_, (s * 62, y, h))
    # Square: paving, flower beds, lamps, people.
    obj(plane(-3000, -400, 3000, 4000, -0.03), surface("ground", "#8d9468", "#717a50", 0.01, 0.95))
    obj(plane(-75, -160, 75, 60, 0.0), surface("setts", "#b9ad9a", "#93887a", 0.5, 0.8, 0.02, 4, blocks=(0.5, 0.5, 0.05, 0.55)))
    pale = surface("slabs", "#dccfb6", "#c4b495", 0.3, 0.8, 0.01, 4, blocks=(1.4, 1.4, 0.02, 0.75))
    obj(plane(-7, -160, 7, 30, 0.02), pale)
    lawn = surface("lawn", "#6f9e36", "#4f8128", 0.1, 0.9, 0.12, 6)
    for s in (-1, 1):
        obj(box(23, 30, 0.35, 0.08), lawn, (s * 24, -46, 0))
        for i, (a, b) in enumerate((("#d3212c", "#ff6a4a"), ("#f2b21c", "#ffe36a"))):
            bl = [((s * (13.4 + k * 0.92), -33 - i * 1.5, 0.55), (0.75, 0.75, 0.4)) for k in range(24)] + [((s * (13.4 + k * 0.92), -59.5 + i * 1.5, 0.55), (0.75, 0.75, 0.4)) for k in range(24)]
            obj(crown(bl, 15000, 0.17, 7 + i, 0.2), foliage(f"bed{i}{s}", a, b))
    lamp, glow = surface("lamp", "#2a3a33", None, 1, 0.5), plain_glow("bulb", "#ffe9b8", 1.4)
    for s in (-1, 1):
        for y in (-20,):
            obj(join([cyl(0.22, 0.09, 6.2, 10), moved(box(1.6, 0.1, 0.1, 0.02), (0, 0, 5.7))]), lamp, (s * 9.2, y, 0))
            obj(join([moved(ico(0.33, 2), (x, 0, z_)) for x, z_ in ((-0.8, 6.0), (0.8, 6.0), (0, 6.6))]), glow, (s * 9.2, y, 0))
    r = random.Random(12)
    pts = [(r.gauss(0, 9), r.uniform(-44, -9), 0.02) for _ in range(40)] + [(r.uniform(-30, 30), r.uniform(-26, -10), 0.02) for _ in range(20)]
    crowd([p for p in pts if p[1] > -40 or p[0] > 2])
    bark = surface("bark", *BARK, 2, 0.9, 0.05, 12)
    kinds = [make_tree(foliage("lime", "#4d7c27", "#b6cf52"), bark, 13, 6.2, 0.4, 15000, 0.42, 21, 13), make_tree(foliage("lime b", "#5c8429", "#c9cf58"), bark, 12, 5.8, 0.4, 14000, 0.42, 22, 12)]
    for s in (-1, 1):
        for i in range(7):
            instance(kinds[i % 2], (s * (42 + r.uniform(-1, 1)), -14 - i * 11, 0), r.random() * 6, r.uniform(0.6, 0.72))
    for i in range(300):
        x, y = r.uniform(-240, 240), r.uniform(22, 300)
        if abs(x) > 12 + y * 0.03:
            instance(r.choice(kinds), (x, y, 0), r.random() * 6, r.uniform(0.9, 1.35))
    # Seen through the middle passage: the avenue and the Victory Column.
    obj(plane(-9, 8, 9, 1500, 0.02), pale)
    obj(join([cyl(3.4, 3.0, 44, 20), moved(cyl(5, 5, 3, 20), (0, 0, 44)), moved(box(16, 16, 9, 0.2), (0, 0, 0))]), plain, (0, 620, 0))
    obj(join([moved(cyl(1.4, 0.4, 7, 10), (0, 0, 47)), beam((0, 0, 52), (-4, 0, 55), 1.4, 0.3), beam((0, 0, 52), (4, 0, 55), 1.4, 0.3)]), gilt, (0, 620, 0))
    sky(20, -112, 0.06, 0.7, 0.75, seed=8.7, dust=0.9, tint=(1.0, 0.86, 0.74), cloud_power=1.05)
    sun(19, -124, 5.2, (1, 0.77, 0.52))
    camera((-15, -73, 3.0), (-0.5, 0, 14.6), 28)
    shot("germany", exposure=0.95)


# ================================================================== the Netherlands: windmills and tulips
def tulip_patch(n, colour, seed, wide=0.62, long1=1.5):
    r = random.Random(seed)
    green, bloom = [], []
    for i in range(n):
        x, y, h = r.uniform(-wide / 2, wide / 2), r.uniform(-long1 / 2, long1 / 2), r.uniform(0.34, 0.46)
        lx, ly = r.gauss(0, 0.03), r.gauss(0, 0.03)
        green.append(tube([(x, y, 0), (x + lx, y + ly, h)], [0.007, 0.006], 4))
        for k in range(3):
            a = r.random() * 6.28
            c, s = math.cos(a), math.sin(a)
            L = r.uniform(0.2, 0.34)
            green.append((np.array([(x, y, 0), (x + c * 0.07 - s * 0.028, y + s * 0.07 + c * 0.028, L * 0.55), (x + c * 0.07 + s * 0.028, y + s * 0.07 - c * 0.028, L * 0.55), (x + c * 0.16, y + s * 0.16, L)]), [(0, 2, 1), (1, 2, 3)]))
        b = lathe([(0.006, 0), (0.03, 0.012), (0.041, 0.04), (0.036, 0.07), (0.026, 0.092)], 6, False, r.random())
        v = b[0].copy()
        v[-6::2, 2] += 0.016  # pointed petals
        bloom.append(moved((v, b[1]), (x + lx, y + ly, h - 0.01), 0, r.uniform(0.95, 1.25)))
    return template({"green": green, "bloom": bloom}, {"green": foliage(f"tl{seed}", "#4f8a34", "#93bf52"), "bloom": colour})


def kinderdijk():
    reset({"color": (0.72, 0.82, 0.95), "power": 0.78, "start": 130, "density": 0.0011})
    brick = surface("brick", "#a4553a", "#7d3b28", 0.7, 0.9, 0.01, 6, blocks=(0.5, 0.18, 0.02, 0.6))
    thatch = surface("thatch", "#8a7350", "#5f4d34", 1.5, 0.95, 0.09, 9, stretch=(1, 1, 0.16))
    cap = surface("cap", "#6d5b40", "#4b3e2b", 2.0, 0.95, 0.08, 9)
    wood = surface("white wood", "#f4efe2", "#dcd3c0", 0.8, 0.6)
    green = surface("green wood", "#2f6b46", "#235338", 0.8, 0.5)
    red = surface("red", "#c5392c", None, 1, 0.5)
    canvas_ = sails("sailcloth", "#f0e6cf", "#d8c8a6")
    rope = surface("rope", "#6a5844", None, 1, 0.9)
    pane = glass_pane()
    mats = dict(brick=brick, thatch=thatch, cap=cap, wood=wood, green=green, red=red, canvas=canvas_, rope=rope, pane=pane)

    def mill(at, turn, spin, s=1.0):
        P = {k: [] for k in mats}
        P["brick"].append(lathe([(5.6, -0.5), (5.3, 3.4)], 8, phase=math.pi / 8))
        P["wood"].append(moved(cyl(5.55, 5.5, 0.3, 8), (0, 0, 3.4)))
        prof = [(5.35, 3.6), (4.7, 6.5), (4.05, 9.5), (3.5, 12.5), (3.15, 15.2)]
        P["thatch"].append(lathe(prof, 8, phase=math.pi / 8))
        P["wood"].append(moved(cyl(3.4, 3.4, 0.35, 16), (0, 0, 15.1)))
        dome_ = lathe([(3.3, 0), (3.35, 0.7), (2.9, 1.9), (1.9, 2.9), (0.6, 3.4), (0.02, 3.5)], 18)
        P["cap"].append(moved((dome_[0] * np.array([0.95, 1.22, 1]), dome_[1]), (0, 0.2, 15.4)))
        P["wood"].append(moved(box(3.4, 0.3, 1.6, 0.05), (0, -3.75, 15.6)))
        P["red"].append(moved(box(2.2, 0.34, 0.5, 0.05), (0, -3.8, 16.1)))
        # Doors, windows, gallery.
        for a, z, w, h in ((0.0, 0.1, 1.4, 2.4), (0.9, 1.1, 0.9, 1.2), (-0.9, 1.1, 0.9, 1.2), (0.0, 6.4, 0.8, 1.1), (0.0, 10.0, 0.7, 1.0), (0.8, 6.8, 0.7, 1.0), (-0.8, 6.8, 0.7, 1.0)):
            rad = float(np.interp(z, [0, 3.4, 6.5, 9.5, 12.5], [5.2, 4.98, 4.4, 3.8, 3.3])) * (1 if a == 0 else 0.985)
            p = rotz(np.array([[0, -rad, 0]]), a)[0]
            P["green" if h > 2 else "pane"].append(moved(box(w, 0.16, h, 0.02), (p[0], p[1], z), a))
            P["wood"] += [moved(box(w + 0.24, 0.12, 0.13, 0.01), (p[0], p[1], z + q), a) for q in (-0.05, h)]
            for q in (-1, 1):
                P["wood"].append(moved(box(0.12, 0.14, h, 0.01), (p[0] + math.cos(a) * q * (w / 2 + 0.05), p[1] + math.sin(a) * q * (w / 2 + 0.05), z), a))
                if h < 2 and z < 3:
                    P["green"].append(moved(box(0.42, 0.1, h, 0.01), (p[0] + math.cos(a) * q * (w / 2 + 0.34), p[1] + math.sin(a) * q * (w / 2 + 0.34), z), a))
        # Tail pole.
        for sx in (-1, 1):
            P["rope"] += [beam((sx * 2.4, 4.0, 15.6), (0, 9.4, 1.2), 0.2), beam((sx * 0.6, 4.4, 17.0), (0, 9.4, 1.2), 0.24)]
        # Sails: spar, lattice and a strip of canvas on every arm.
        hub = np.array([0, -5.0, 16.9])
        P["wood"].append(moved(ico(0.55, 2), hub))
        P["rope"].append(tube([(0, -3, 16.7), hub], 0.3, 8))
        L = 12.6
        for k in range(4):
            a = spin + k * math.pi / 2
            d = np.array([math.cos(a), 0, math.sin(a)])
            e = np.array([-math.sin(a), 0, math.cos(a)])
            P["wood"].append(beam(hub, hub + d * L, 0.34, 0.3))
            for t in np.linspace(0.18, 1, 17):
                P["wood"].append(beam(hub + d * L * t - e * 0.42, hub + d * L * t + e * 1.95, 0.075, 0.06))
            for o in (-0.42, 0.75, 1.35, 1.95):
                P["wood"].append(beam(hub + d * L * 0.18 + e * o, hub + d * L + e * o, 0.075, 0.06))
            v = []
            for i in range(9):
                t = 0.2 + 0.78 * i / 8
                v += [hub + d * L * t + e * 0.2 + np.array([0, -0.08, 0]), hub + d * L * t + e * 1.9 + np.array([0, -0.08 - 0.12 * math.sin(i), 0])]
            P["canvas"].append((np.array(v), [(i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1) for i in range(8)]))
        put({k: v for k, v in P.items()}, mats, at, turn, s, soft=("cap",))

    mill((-15.5, 66, 0.5), 0.42, 0.6)
    mill((-35, 104, 0.4), 0.42, 1.05)
    mill((-60, 162, 0.4), 0.46, 0.2)
    mill((22, 178, 0.4), 0.3, 0.7)
    mill((62, 236, 0.4), 0.35, 1.2)

    grass = surface("meadow", "#7fa93d", "#5c8a2b", 0.12, 0.95, 0.12, 5)
    soil = surface("soil", "#6f5a42", "#54432f", 1.5, 0.95, 0.06, 7)
    n = Noise(4)

    def bank(x, y):  # the canal runs away to the left
        c = -6.2 - y * 0.052
        return np.abs(x - c) - (3.1 + y * 0.012)

    xs = np.concatenate([np.linspace(-600, -62, 40), np.linspace(-60, 60, 260), np.linspace(62, 600, 40)])
    ys = np.concatenate([np.linspace(-6, 120, 240), np.linspace(122, 1400, 90)])
    land(xs, ys, lambda X, Y: np.clip(bank(X, Y) * 0.55, -1.6, 0.42) + (n(X, Y, 0.25, 3) - 0.5) * 0.16, grass, "meadow")
    ripple_plane(-60, -10, 60, 900, -0.28, "#28484a", rough=0.03, bump=0.018, scale=1.3, stretch=(1, 0.6, 1))
    # The tulip field: rows of one colour, running away from the viewer.
    obj(plane(0.4, 2, 60, 128, 0.50, 1), soil)
    tones = [("#d3212c", "#ff5a40"), ("#f7b51e", "#ffe66a"), ("#e0447e", "#ffa9c6"), ("#fff4e2", "#ffe0cf"), ("#7a2f9e", "#c07ade"), ("#f0641e", "#ffb14a")]
    patches = []
    for i, (a, b) in enumerate(tones):
        m = foliage(f"tulip{i}", a, b, trans=0.4)
        patches.append([tulip_patch(46, m, 10 * i + k) for k in range(2)])
    r = random.Random(2)
    rows = 0
    x = 0.95
    while x < 52:
        band = patches[(rows // 5) % 6]
        far = 126
        y = max(2.4, (x - 4) * 1.15)
        while y < far:
            stamp(r.choice(band), (x + r.uniform(-0.03, 0.03), y, 0.5), r.choice((0, math.pi)), (1.0, 1.0, r.uniform(0.94, 1.1)))
            y += 1.42
        rows += 1
        x += 0.86 if rows % 5 else 1.35
    # Reeds along the water, grass, trees far off, cows.
    blade = foliage("reed", "#5d8f26", "#c5d25c", trans=0.4)
    tuft = [make_grass(blade, 1.5, 3600, 0.62, 5), make_grass(blade, 1.5, 3600, 0.3, 6)]
    for i in range(720):
        y = 3 + 110 * r.random() ** 1.6
        c, w = -6.2 - y * 0.052, 3.1 + y * 0.012
        s = r.choice((-1, 1))
        instance(tuft[0], (c + s * (w + r.uniform(0.0, 0.7)), y, -0.25), r.random() * 6, r.uniform(0.7, 1.25))
    for i in range(900):
        y = 4 + 100 * r.random() ** 1.5
        x = r.uniform(-46, -9 - y * 0.06) if r.random() < 0.75 else r.uniform(-1.5, 0.3)
        instance(tuft[1], (x, y, 0.35), r.random() * 6, r.uniform(0.7, 1.2))
    bark = surface("bark", *BARK, 2, 0.9, 0.05, 12)
    kinds = [make_tree(foliage("leaf", "#3f7426", "#a0c24a"), bark, 13, 6, 0.4, 9000, 0.5, 51, 12), make_tree(foliage("poplar", "#4d7c27", "#a9c44c"), bark, 19, 3, 0.35, 9000, 0.45, 52, 12)]
    for i in range(240):
        y = r.uniform(230, 520)
        instance(r.choice(kinds), (r.uniform(-1, 1) * y * 0.75, y, 0.2), r.random() * 6, r.uniform(0.7, 1.2))
    sky(34, -124, 0.055, 0.78, 0.7, seed=21.5, dust=0.25, cloud_power=1.08)
    sun(29, -122, 5.0, (1, 0.88, 0.7))
    camera((-1.4, -3.5, 4.3), (-2.2, 66, 13.6), 25.5)
    shot("netherlands", exposure=0.95)


# ================================================================== Switzerland: the Matterhorn over a mountain lake
def chalet(w=11, d=9, seed=0):
    """Timber chalet on a stone base, gable toward -y."""
    r = random.Random(seed)
    P = {k: [] for k in ("stone", "wood", "roof", "white", "pane", "red", "green")}
    P["stone"].append(box(w, d, 2.7, 0.08))
    P["wood"].append(moved(box(w, d, 4.4, 0.05), (0, 0, 2.7)))
    P["wood"].append(moved(prism(d, w, w * 0.27), (0, 0, 7.1), math.pi / 2))
    g = gable(d + 4.6, w + 3.8, (w + 3.8) * 0.27, 0.36)
    P["roof"].append(moved(g, (0, -0.6, 6.55), math.pi / 2))
    for i in range(int(4.4 / 0.42)):  # logs
        P["wood"].append(moved(box(w + 0.16, d + 0.16, 0.34, 0.1), (0, 0, 2.75 + i * 0.42)))
    for z, inset in ((4.6, 0), (7.15, 2.6)):  # balconies with geraniums
        ww = w + 0.8 - inset * 2
        P["wood"] += [moved(box(ww, 1.5, 0.16, 0.02), (0, -d / 2 - 0.75, z)), moved(box(ww, 0.12, 0.14, 0.02), (0, -d / 2 - 1.45, z + 1.05))]
        P["wood"] += [moved(box(0.2, 0.07, 0.95, 0.01), (-ww / 2 + 0.15 + k * 0.34, -d / 2 - 1.45, z + 0.1)) for k in range(int(ww / 0.34))]
        n = int(ww / 0.2)
        P["red"] += [moved(ico(r.uniform(0.09, 0.16), 1), (-ww / 2 + 0.2 + k * 0.2, -d / 2 - 1.62 - r.random() * 0.12, z + 1.0 + r.uniform(-0.12, 0.2))) for k in range(n)]
        P["green"] += [moved(ico(r.uniform(0.09, 0.17), 1), (-ww / 2 + 0.2 + k * 0.2, -d / 2 - 1.6, z + 0.85 + r.uniform(-0.14, 0.12))) for k in range(n)]
    for z, xs in ((0.8, (-3.4, 0, 3.4)), (3.1, (-3.6, -1.2, 1.2, 3.6)), (5.2, (-3.6, -1.2, 1.2, 3.6)), (7.6, (-1.0, 1.0))):
        for x in xs:
            x = x * w / 11
            P["pane"].append(moved(box(0.95, 0.12, 1.15, 0.01), (x, -d / 2 - 0.12, z)))
            P["white"] += [moved(box(1.12, 0.14, 0.1, 0.01), (x, -d / 2 - 0.14, z + q)) for q in (-0.08, 1.12)] + [moved(box(0.06, 0.15, 1.15, 0.01), (x + q, -d / 2 - 0.14, z)) for q in (-0.5, 0, 0.5)]
            if z > 1:
                P["green"] += [moved(box(0.4, 0.09, 1.15, 0.02), (x + q * 0.76, -d / 2 - 0.13, z)) for q in (-1, 1)]
        for y in (-d / 4, d / 4):
            for s in (-1, 1):
                if z < 7:
                    P["pane"].append(moved(box(0.12, 0.95, 1.15, 0.01), (s * (w / 2 + 0.12), y, z)))
    P["stone"].append(moved(box(1.1, 1.1, 2.6, 0.05), (w * 0.22, d * 0.15, 8.2)))
    return P


def matterhorn():
    reset({"color": (0.62, 0.76, 0.96), "power": 0.82, "start": 900, "density": 0.00005})
    n = Noise(23)
    cx, cy, top = 250, 7600, 3050
    xs, ys = np.linspace(-9000, 9000, 620), np.linspace(1500, 13500, 460)
    X, Y = np.meshgrid(xs, ys, indexing="ij")
    wx = (n(X / 900, Y / 900, 1.0, 5) - 0.5) * 420
    wy = (n(X / 900 + 30, Y / 900 + 7, 1.0, 5) - 0.5) * 420
    dx, dy = X - cx, Y - cy
    s = np.full_like(X, -1e9)
    # Four faces meeting in sharp ridges, the front one pointing at the viewer.
    for az, lean, off in ((-128, 1.0, 0), (-42, 1.02, 0), (48, 1.0, 0), (140, 1.05, 0)):
        a = math.radians(az)
        s = np.maximum(s, (dx * math.cos(a) + dy * math.sin(a)) * lean + off + (wx * math.cos(a + 1.2) + wy * math.sin(a + 1.2)) * smooth(np.hypot(dx, dy), 60, 900))
    s = np.maximum(s, 0)
    peak = np.interp(s, [0, 120, 330, 700, 1150, 1800, 2700, 4200, 9000], [top, 2790, 2330, 1700, 1130, 720, 430, 250, 120])
    ang = np.arctan2(dy, dx)
    rib = n.ridge(ang * 7 + 3, np.hypot(dx, dy) / 5200, 1.0, 5) - 0.4
    strata = n(X / 5000, (Y * 0.2 + peak * 1.0 + X * 0.12) / 95, 1.0, 3) - 0.5
    rough = n.ridge(X / 330, Y / 330, 1.0, 5) - 0.4
    mask = smooth(peak, 260, 900) * (1 - smooth(peak, top - 260, top) * 0.75)
    Z = peak + (rib * 300 + strata * 80 + rough * 230) * mask
    # Snowy neighbours to the sides, lower and further back.
    for px, py, ph, w in ((-4300, 10200, 1650, 1500), (-6900, 9800, 1900, 1700), (3900, 10600, 1500, 1400), (6500, 9700, 1850, 1700), (-2300, 11600, 1500, 1200)):
        q = np.hypot((X - px) * 1.0, Y - py) + (n(X / 700 + px, Y / 700, 1.0, 5) - 0.5) * 900
        Z = np.maximum(Z, ph * np.exp(-np.maximum(q, 0) / w) * 1.5 - 130 + (n.ridge(X / 800 + 5, Y / 800 + px, 1.0, 6) - 0.35) * 620 * np.exp(-np.maximum(q, 0) / (w * 2)))
    # The famous leaning horn, all of it lower in the frame, sinking out of sight before the valley.
    Z = (Z - 60) * 0.74 - 420 * (1 - smooth(Y, 1700, 4200))
    mat = steep("rock and snow", ("#5a5149", "#93877a"), ("#ffffff", "#e6eefb"), 0.0011, 0.62, 0.13, 26.0, (0.006, "#6d6a70"))
    v, f = grid(xs, ys, Z)
    v[:, 0] += 330 * smooth(v[:, 2], 1150, 2300) ** 1.4 * np.exp(-(np.hypot(v[:, 0] - cx, v[:, 1] - cy) / 1500) ** 2)
    obj((v, f), mat, smooth_=True)

    # Alpine valley sides with forest, then the meadow and the lake.
    def meadow(X, Y):
        side = np.abs(X - 30) / np.maximum(Y, 60)
        h = 330 * smooth(side, 0.28, 1.15) * smooth(Y, 150, 1300) + 70 * smooth(Y, 500, 2600) + (n(X / 210, Y / 210, 1.0, 5) - 0.4) * 90 * smooth(Y, 130, 900)
        shore = np.hypot((X - 4) / 1.65, (Y - 62)) - 33 + (n(X / 16, Y / 16, 1.0, 3) - 0.5) * 9
        near = np.clip(shore * 0.13, -1.4, 1.1) + (n(X / 7, Y / 7, 1.0, 4) - 0.5) * 0.5
        return np.where(Y < 130, near, near + h * smooth(Y, 130, 260)) + 0.2

    grass = surface("alp", "#7ba23a", "#54812b", 0.05, 0.95, 0.25, 2.5)
    xs2 = np.concatenate([-np.geomspace(2600, 72, 90), np.linspace(-70, 70, 180), np.geomspace(72, 2600, 90)])
    ys2 = np.concatenate([np.linspace(4, 130, 170), np.geomspace(132, 2700, 130)])
    Xm, Ym = np.meshgrid(xs2, ys2, indexing="ij")
    land(xs2, ys2, meadow, grass, "alp")
    at = lambda x, y: float(meadow(np.array([x]), np.array([y]))[0])  # noqa: E731
    ripple_plane(-70, 14, 78, 104, 0.02, "#20505e", rough=0.015, bump=0.006, scale=0.7)
    pines = pine_kinds("#1d4726", "#4c7d3a")
    r = random.Random(6)
    for i in range(3600):
        y = 118 + 2300 * r.random() ** 1.7
        x = r.uniform(-1, 1) * y * 1.05
        if n(x / 90, y / 90, 1.0, 3) < (0.4 if y > 190 else 0.52) or (abs(x - 10) < 12 + y * 0.12 and y < 900):
            continue
        stamp(r.choice(pines), (x, y, at(x, y) - 0.3), r.random() * 6, r.uniform(0.7, 1.25))
    mats = dict(stone=surface("stones", "#b8b0a2", "#8a8275", 0.8, 0.9, 0.05, 3, blocks=(0.8, 0.45, 0.06, 0.6)), wood=surface("larch", "#8a5531", "#5f3820", 0.7, 0.8, 0.02, 6, stretch=(0.2, 0.2, 2)), roof=surface("slates", "#7b7d80", "#56595e", 0.5, 0.8, 0.03, 5, blocks=(0.6, 0.45, 0.05, 0.6)), white=surface("white", "#f6f2e8", None, 1, 0.6), pane=glass_pane(), red=foliage("geranium", "#d3212c", "#ff6a5a"), green=surface("shutters", "#3f7a4a", "#2d6138", 1, 0.7))
    for x, y, a, s, k in ((-37, 104, 0.42, 1.0, 1), (-53, 121, 0.3, 1.1, 2), (-26, 124, 0.1, 0.9, 3), (47, 112, -0.5, 1.0, 4), (62, 132, -0.35, 1.1, 5)):
        put(chalet(11, 9, k), mats, (x, y, at(x, y) - 0.5), a, s)
    # Flowers, grass and boulders on the near shore.
    blade = foliage("grass", "#5d8f26", "#bcd650", trans=0.4)
    tuft = make_grass(blade, 2.0, 7000, 0.26, 5)
    bark = surface("bark", *BARK, 2, 0.9)
    flowers = [make_tree(foliage(f"alpine{i}", a, b), bark, 0.5, 0.5, 0.012, 1000, 0.075, 65 + i, 6) for i, (a, b) in enumerate((("#6a3fae", "#a98be6"), ("#f2b21c", "#ffe36a"), ("#ffffff", "#f0f0ff"), ("#d9478a", "#ffb0d0")))]
    for i in range(800):
        y = 7 + 24 * r.random() ** 1.2
        x = r.uniform(-1, 1) * (y * 0.72 + 3)
        if at(x, y) < 0.12:
            continue
        instance(tuft, (x, y, at(x, y) - 0.08), r.random() * 6, r.uniform(0.5, 1.0))
    for i in range(130):
        y = r.uniform(9, 30)
        x, k = r.uniform(-1, 1) * (y * 0.72 + 2), r.choice(flowers)
        for q in range(9):
            a, b = x + r.gauss(0, 0.7), y + r.gauss(0, 0.5)
            if at(a, b) > 0.15:
                instance(k, (a, b, at(a, b) - 0.12), r.random() * 6, r.uniform(0.5, 0.95))
    rock = surface("boulder", "#9b948a", "#6d675f", 0.7, 0.9, 0.08, 4)
    for i in range(46):
        a = r.random() * 6.28
        x, y = 4 + math.cos(a) * 54 * r.uniform(0.96, 1.06), 62 + math.sin(a) * 33 * r.uniform(0.94, 1.08)
        s = r.uniform(0.3, 1.2)
        obj(ico(s, 2, 0.2, i, 0.65), rock, (x, y, at(x, y) + s * 0.1), smooth_=False)
    sky(40, -118, 0.055, 0.5, 0.8, seed=17.2, dust=0.1, cloud_power=1.05)
    sun(35, -140, 5.0, (1, 0.93, 0.82))
    camera((0, 0, 4.2), (2.5, 100, 14.8), 31)
    shot("switzerland", exposure=0.9)


# ================================================================== Italy: the Leaning Tower
def pisa():
    reset({"color": (0.76, 0.82, 0.92), "power": 0.78, "start": 170, "density": 0.0008})
    marble = surface("marble", "#f6efe0", "#dfd3bc", 0.3, 0.6, 0.012, 5, blocks=(1.7, 0.62, 0.012, 0.88), dirt=(0.76, 0.5))
    plain = surface("marble plain", "#f8f2e6", "#e6dbc6", 0.5, 0.55, dirt=(0.8, 0.9))
    band = surface("grey bands", "#a9aca8", "#8d918f", 0.4, 0.6)
    dark = surface("shadow", "#5b5348", "#3f392f", 0.6, 0.9)
    lead = surface("lead", "#93a29a", "#738079", 0.2, 0.5, metal=0.25)
    tile = surface("tiles", "#c26d49", "#9b4d32", 0.5, 0.85, 0.03, 4, blocks=(0.5, 0.5, 0.05, 0.6))
    mats = dict(marble=marble, plain=plain, band=band, dark=dark, lead=lead, tile=tile)
    P = {k: [] for k in mats}
    # Ground storey with blind arches, six open galleries, the belfry.
    P["marble"].append(cyl(7.5, 7.5, 10.4, 60))
    cols, arches = arcade_row(1, 2 * math.pi * 7.85 / 15, 10.0, 0.36, 0.5, 0.36)
    P["plain"] += ring_of(cols[0], 7.85, 15, 0, 0.1)
    for a_ in ring_of(arches[0], 7.8, 15, 0, 0.1 + math.pi / 15):
        P["plain"].append(a_)
    P["band"] += [moved(cyl(7.53, 7.53, 0.35, 60), (0, 0, z)) for z in (2.0, 4.2)]
    P["dark"].append(moved(box(1.7, 0.5, 4.0, 0.02), (-2.2, -7.35, 0.2), -0.3))
    P["plain"].append(moved(lathe([(7.6, 0), (8.35, 0.15), (8.35, 0.5), (7.6, 0.6)], 60), (0, 0, 10.4)))
    z, n = 11.0, 30
    for lv in range(6):
        h = 5.55
        P["marble"].append(moved(cyl(5.9, 5.9, h, 48), (0, 0, z)))
        cols, arches = arcade_row(1, 2 * math.pi * 7.55 / n, h - 0.45, 0.17, 0.42, 0.2)
        P["plain"] += ring_of(cols[0], 7.55, n, z + 0.3, lv * 0.02)
        P["plain"] += ring_of(arches[0], 7.5, n, z + 0.3, lv * 0.02 + math.pi / n) + ring_of(arches[1], 7.72, n, z + 0.3, lv * 0.02 + math.pi / n)
        P["plain"].append(moved(lathe([(6, -0.05), (8.05, -0.05), (8.2, 0.2), (8.05, 0.36), (6, 0.36)], 60, False), (0, 0, z + h - 0.3)))
        P["dark"] += [moved(box(0.9, 0.3, 2.6, 0.02), (math.cos(a) * 5.85, math.sin(a) * 5.85, z + 0.6), a + math.pi / 2) for a in (-1.9 + lv, -0.9 + lv * 1.7, 0.6 + lv)]
        z += h
    P["plain"].append(moved(lathe([(5, 0), (8.0, 0), (8.0, 0.25), (5, 0.3)], 60, False), (0, 0, z)))
    for i in range(60):
        a = i / 60 * math.tau
        P["plain"].append(moved(box(0.05, 0.05, 1.0, 0.01), (math.cos(a) * 7.7, math.sin(a) * 7.7, z + 0.2)))
    P["plain"].append(moved(lathe([(7.76, 1.15), (7.76, 1.24), (7.64, 1.24), (7.64, 1.15)], 60, False), (0, 0, z)))
    cols, arches = arcade_row(1, 2 * math.pi * 5.4 / 12, 6.6, 0.28, 0.7, 0.3)
    P["plain"] += ring_of(cols[0], 5.45, 12, z + 0.3) + ring_of(arches[0], 5.4, 12, z + 0.3, math.pi / 12) + ring_of(arches[1], 5.5, 12, z + 0.3, math.pi / 12)
    P["dark"].append(moved(cyl(3.6, 3.6, 6.4, 24), (0, 0, z + 0.3)))
    P["marble"] += ring_of(moved(box(1.0, 1.2, 6.6, 0.05), (0, 0.3, 0)), 5.2, 12, z + 0.3)
    P["plain"].append(moved(lathe([(4, 0), (6.1, 0), (6.2, 0.35), (4, 0.9)], 48), (0, 0, z + 6.9)))
    P["tile"].append(moved(lathe([(5.4, 0), (0.2, 0.9)], 40), (0, 0, z + 7.7)))
    P["dark"].append(tube([(0, 0, z + 8), (0, 0, z + 14)], 0.09, 6))
    flag = surface("flag", "#c8202c", None, 1, 0.7)
    tilt = math.radians(5.0)
    made = put(P, mats, soft=("plain", "marble", "band"))
    fl = obj((np.array([(0.05 + i * 0.35, 0.12 * math.sin(i * 1.1), z + 11.9 + k * 1.9) for i in range(9) for k in (0, 1)]), [(i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1) for i in range(8)]), flag, smooth_=True)
    for o in made + [fl]:
        o.location, o.rotation_euler = (21, 4, -0.9), (0, tilt, 0)

    # The cathedral behind, its west front in rows of little columns.
    C = {k: [] for k in mats}
    W = 35.0
    C["marble"] += [moved(box(W, 92, 19, 0.05), (0, 46, 0)), moved(box(15.5, 92, 32, 0.05), (0, 46, 0)), moved(box(70, 17, 24, 0.05), (0, 70, 0))]
    for zz in np.arange(2.0, 18, 2.4):
        C["band"].append(moved(box(W + 0.05, 92.05, 0.3, 0.01), (0, 46, zz)))
    for zz in np.arange(20.5, 31, 2.4):
        C["band"].append(moved(box(15.55, 92.05, 0.28, 0.01), (0, 46, zz)))
    C["tile"] += [moved(gable(92, 17, 4.6, 0.2), (0, 46, 31.8), math.pi / 2), moved(gable(17.5, 72, 0.4, 0.2), (0, 70, 24), 0)]
    C["plain"].append(moved(prism(0.8, 16.4, 4.6), (0, -0.1, 32), math.pi / 2))
    for s in (-1, 1):
        v = np.array([(s * 7.7, 0, 24.6), (s * 17.6, 0, 19), (s * 17.6, 92, 19), (s * 7.7, 92, 24.6)])
        C["tile"].append((v, [(0, 1, 2, 3)]))
        C["marble"].append((np.array([(s * 7.7, -0.05, 19), (s * 17.5, -0.05, 19), (s * 7.7, -0.05, 24.6)]), [(0, 1, 2)]))
    c_, a_ = arcade_row(7, W / 7, 12.2, 0.42, 0.6, 0.4)
    C["plain"] += [moved(m, (0, -0.5, 0)) for m in c_ + a_]
    for x in (-10, 0, 10):
        C["dark"].append(moved(box(2.6 if x else 3.6, 0.2, 6.4 if x else 7.4, 0.02), (x, -0.12, 0.3)))
        g, fr = arched(1, 0, 2.6 if x else 3.6, 0.1)
        C["band"].append(moved(g[0], (x, -0.13, 7.1 if x else 8.0)))
    for lv, (nn, w, zz, hh) in enumerate(((18, W - 0.8, 12.7, 4.6), (16, 30, 17.6, 4.0), (8, 15.2, 22.0, 4.6), (8, 15.2, 26.8, 4.6))):
        c_, a_ = arcade_row(nn, w / nn, hh, 0.15, 0.4, 0.17)
        C["plain"] += [moved(m, (0, -0.75, zz)) for m in c_ + a_]
        C["plain"].append(moved(box(w + 0.8, 1.3, 0.35, 0.05), (0, -0.4, zz + hh)))
        C["dark"].append(moved(box(w - 0.4, 0.1, hh - 0.6, 0.01), (0, -0.05, zz + 0.2)) if lv == 9 else moved(box(0.9, 0.12, 2.2, 0.02), (0, -0.08, zz + 1)))
    C["plain"].append(moved(box(W + 0.8, 1.4, 0.5, 0.05), (0, -0.4, 12.2)))
    C["marble"].append(moved(cyl(7.4, 7.4, 6, 24), (0, 70, 34)))
    dome_ = lathe([(7.5, 0), (7.3, 3), (6.0, 6.5), (3.6, 9.2), (0.9, 10.6), (0.05, 11)], 28)
    C["lead"].append(moved((dome_[0] * np.array([1, 1.15, 1]), dome_[1]), (0, 70, 40)))
    c_, a_ = arcade_row(1, 2 * math.pi * 7.7 / 20, 4.6, 0.16, 0.4, 0.16)
    C["plain"] += [moved(m, (0, 70, 0)) for m in ring_of(c_[0], 7.9, 20, 35) + ring_of(a_[0], 7.9, 20, 35, math.pi / 20)]
    # The transept arm carries the same bands, pilasters and windows.
    for zz in np.arange(2.0, 23, 2.4):
        C["band"].append(moved(box(70.06, 17.06, 0.3, 0.01), (0, 70, zz)))
    C["plain"] += [moved(box(70.8, 17.8, 0.5, 0.05), (0, 70, zz)) for zz in (12.2, 23.8)]
    g, fr = arched(1, 0, 1.0, 4.0)
    for i in range(4):
        C["plain"].append(moved(box(0.5, 0.45, 23.6, 0.03), (18.2 + i * 5.4, 61.3, 0)))
        for zz in (5, 15):
            C["dark"] += [moved(g[0], (21 + i * 4.6, 61.4, zz)), moved(g[0], (35.05, 63.4 + i * 4.4, zz), math.pi / 2)]
    # Arcades and windows down the side that shows.
    for i in range(15):
        g, fr = arched(1, 0, 1.0, 4.0)
        C["dark"].append(moved(g[0], (W / 2 + 0.03, 4 + i * 6.0, 7), math.pi / 2))
        C["plain"].append(moved(box(0.5, 0.45, 18.4, 0.03), (W / 2 + 0.12, 1 + i * 6.0, 0)))
        C["dark"].append(moved(g[0], (7.8, 4 + i * 6.0, 25.6), math.pi / 2))
    put(C, mats, (-48, 26, 0), -0.36, soft=("lead", "plain"))

    # Lawns, paths, wall, trees, visitors.
    obj(plane(-3000, -500, 3000, 4000, -0.08), surface("ground", "#8a9a5c", "#6c7c44", 0.01, 0.95))
    lawn = surface("lawn", "#7cae3c", "#5a922c", 0.12, 0.9, 0.12, 6)
    path = surface("path", "#e2d6bf", "#cbbb9d", 0.4, 0.85, 0.02, 5, blocks=(1.2, 1.2, 0.02, 0.8))
    obj(plane(-130, -140, 130, 130, 0.0), lawn)
    for x0, y0, x1, y1 in ((-130, -13, 130, -8.4), (1, -140, 5.2, -8.4)):
        obj(plane(x0, y0, x1, y1, 0.03), path)
    obj(lathe([(11.6, 0), (11.6, 0.35), (9.3, 0.35), (9.3, -0.4)], 60, False), path, (21, 4, 0.02))
    wall = surface("city wall", "#c9b08a", "#a3875f", 0.3, 0.9, 0.04, 3, blocks=(1.6, 0.6, 0.04, 0.6))
    obj(box(500, 2, 8, 0.1), wall, (60, 150, 0))
    for i in range(110):
        obj(box(1.6, 2, 1.4, 0.05), wall, (-190 + i * 4.4, 150, 8))
    blade = foliage("grass", "#5d8f26", "#a9cc48", trans=0.4)
    tuft = make_grass(blade, 2.5, 8000, 0.11, 5)
    r = random.Random(3)
    for i in range(620):
        y = r.uniform(-62, -16)
        x = r.uniform(-1, 1) * (y + 78) * 0.75
        if not 0.2 < x < 6:
            instance(tuft, (x, y, 0), r.random() * 6, r.uniform(0.8, 1.2))
    dark_leaf = foliage("cy", "#1f4a22", "#4f7f33", trans=0.3)
    cyp = make_cypress(dark_leaf, 15, 1.5, 12000, 0.24)
    bark = surface("bark", "#7a5a44", "#533b2c", 2, 0.9, 0.05, 12)
    # Umbrella pines.
    pineleaf = foliage("stone pine", "#2c5a26", "#6f9a3c", trans=0.3)
    bl = [((math.cos(k * 2.4) * 5.2 * math.sqrt(k / 24), math.sin(k * 2.4) * 5.2 * math.sqrt(k / 24), 13.2 + 1.3 * (1 - k / 24)), (2.1, 2.1, 0.95)) for k in range(24)]
    up = obj(crown(bl, 30000, 0.26, 8, 0.3), pineleaf, name="umbrella")
    tr = obj(join([tube([(0, 0, -0.3), (0.3, 0.1, 6), (0.1, 0, 11)], [0.42, 0.32, 0.22], 8)] + [tube([(0.2, 0, 8 + k * 0.4), (math.cos(k * 1.3) * 2, math.sin(k * 1.3) * 2, 11), (math.cos(k * 1.3) * 4, math.sin(k * 1.3) * 4, 13)], [0.16, 0.12, 0.05], 5) for k in range(6)]), bark, name="umbtrunk")
    um = [_hide(up), _hide(tr)]
    leaf = make_tree(foliage("leaf", "#3f7426", "#a0c24a"), bark, 12, 6, 0.35, 14000, 0.42, 91, 12)
    for x, y, s in ((58, 46, 1.05), (72, 66, 1.2), (50, 84, 1.1), (90, 52, 1.0), (-92, 60, 1.2), (-78, 96, 1.2), (106, 92, 1.3)):
        stamp(um, (x, y, 0), x, s)
    for x, y, s in ((44, 60, 1.0), (47.5, 63, 1.1), (64, 40, 0.9), (82, 44, 1.0), (-70, 40, 1.0), (-74, 47, 1.1)):
        instance(cyp, (x, y, 0), x, s)
    for i in range(180):
        instance(leaf, (r.uniform(-260, 300), r.uniform(156, 330), 0), r.random() * 6, r.uniform(0.8, 1.3))
    pts = [(r.uniform(-40, 46), r.uniform(-12.6, -8.8), 0.03) for _ in range(26)] + [(r.uniform(1.4, 4.8), r.uniform(-44, -14), 0.03) for _ in range(9)] + [(r.uniform(8, 34), r.uniform(-30, -16), 0.0) for _ in range(8)]
    crowd(pts)
    sky(33, 122, 0.055, 0.5, 0.8, seed=12.8, dust=0.25, tint=(1.0, 0.95, 0.88), cloud_power=1.05)
    sun(29, 128, 5.0, (1, 0.86, 0.67))
    camera((3, -104, 3.4), (-3.0, 0, 28.6), 26)
    shot("italy", exposure=0.88)


# ================================================================== Spain: the Sagrada Família
def sagrada():
    reset({"color": (0.8, 0.82, 0.88), "power": 0.75, "start": 330, "density": 0.0006})
    stone = surface("stone", "#d9b98c", "#b08c60", 0.09, 0.85, 0.04, 2.4, dirt=(0.62, 0.3))
    pale = surface("new stone", "#ead8b8", "#cfb78f", 0.1, 0.8, 0.02, 3, dirt=(0.74, 0.3))
    old = surface("old stone", "#b3926a", "#7f6444", 0.12, 0.95, 0.35, 1.3, dirt=(0.55, 0.25))
    dark = surface("shadow", "#4d3f31", "#30271e", 0.4, 0.9)
    glass = surface("coloured glass", "#2f5a7a", "#a04a3a", 0.12, 0.15, spec=0.7)
    white = surface("white", "#fbf8ee", None, 1, 0.35)
    gold = surface("gold", "#f3bd3e", "#d99a26", 0.5, 0.3, metal=0.7)
    red = surface("red tiles", "#d8352c", "#ff7a2e", 0.4, 0.35)
    green = surface("green tiles", "#3f9a4a", "#8fcf4a", 0.4, 0.4)
    star = plain_glow("star", "#fff6d8", 2.2)
    mats = dict(stone=stone, pale=pale, old=old, dark=dark, glass=glass, white=white, gold=gold, red=red, green=green, star=star)
    P = {k: [] for k in mats}

    def bell(x, y, z0, h, r, body="stone", tip=0):
        """A hollow bell tower: parabolic ribs, rows of slanted louvres and a mosaic finial."""
        rad = lambda t: r * (1 - t**2.3 * 0.86)  # noqa: E731
        P["dark"].append(moved(lathe([(rad(t) * 0.8, h * t) for t in np.linspace(0, 0.98, 14)], 16), (x, y, z0)))
        P[body].append(moved(lathe([(rad(t), h * t) for t in np.linspace(0, 0.3, 5)], 20, False), (x, y, z0)))
        for k in range(12):
            a = k / 12 * math.tau
            P[body].append(tube([(x + math.cos(a) * rad(t), y + math.sin(a) * rad(t), z0 + h * t) for t in np.linspace(0, 1, 16)], [r * 0.15 * (1 - 0.6 * t) for t in np.linspace(0, 1, 16)], 5))
        rows = int(h * 0.7 / (r * 0.52))
        for i in range(rows):
            t = 0.3 + 0.68 * i / rows
            q = rad(t)
            P[body].append(moved(lathe([(q * 0.8, 0), (q * 1.02, -r * 0.1), (q * 1.02, r * 0.08), (q * 0.8, r * 0.16)], 12, False), (x, y, z0 + h * t)))
        # Finial: a bishop's crook and ring in bright mosaic.
        s, zt = r * 0.2, z0 + h
        P["red"].append(moved(lathe([(s * 1.1, -s), (s * 1.6, s), (s * 1.0, s * 3)], 8), (x, y, zt)))
        P["gold"].append(moved(lathe([(s * 1.0, 0), (s * 0.6, s * 5), (s * 0.9, s * 6)], 8), (x, y, zt + s * 2.6)))
        c = lathe([(s * 1.2, -s * 0.35), (s * 2.7, -s * 0.35), (s * 2.7, s * 0.35), (s * 1.2, s * 0.35), (s * 1.2, -s * 0.35)], 18, False)
        P["white" if tip % 2 else "gold"].append(moved((rotx(c[0], math.pi / 2), c[1]), (x, y, zt + s * 11)))
        for k in range(10):
            a = k / 10 * math.tau
            P["white"].append(moved(ico(s * 0.62, 1), (x + math.cos(a) * s * 3.0, y, zt + s * 11 + math.sin(a) * s * 3.0)))
        P["white"] += [moved(ico(s * 0.7, 1), (x + dx * s * 1.4, y, zt + s * 8 + dz * s)) for dx in (-1, 1) for dz in (0, 1.5)]

    # Nativity front, toward the viewer: four towers and three weathered portals.
    for i, (x, h) in enumerate(((-21, 84), (-8.4, 94), (8.4, 94), (21, 84))):
        bell(x, 0, 14, h, 5.0, "stone", i)
        P["stone"].append(moved(cyl(5.6, 5.0, 14.5, 16), (x, 0, 0)))
    r = random.Random(5)
    for x, w, h in ((-15.5, 13, 34), (0, 17, 49), (15.5, 13, 34)):
        v, f = [], []
        for k in range(17):  # jagged gable
            u = k / 16 * 2 - 1
            z = h * (1 - abs(u)) ** 0.62 * (0.94 + 0.06 * math.cos(k * 2.6))
            v += [(x + u * w / 2, -7.4 + abs(u) * 1.2, 0), (x + u * w / 2, -7.4 + abs(u) * 1.2, z + 2)]
        for k in range(16):
            f.append((k * 2, k * 2 + 2, k * 2 + 3, k * 2 + 1))
        P["old"].append((np.array(v), f))
        for k in range(150):  # carved foliage, figures and stone drips
            u = r.uniform(-1, 1)
            zt = h * (1 - abs(u)) ** 0.62
            z = r.uniform(0.32, 1.0) * zt
            if abs(u) < 0.42 and z < h * 0.36:
                continue
            P["old"].append(moved(ico(r.uniform(0.35, 1.05), 1, 0.25, k, r.uniform(0.8, 1.6)), (x + u * w / 2, -7.8 + abs(u) * 1.2 - r.random() * 0.5, z)))
        for k in range(26):
            u = r.uniform(-0.95, 0.95)
            zt = h * (1 - abs(u)) ** 0.62
            P["old"].append(moved(cyl(0.05, r.uniform(0.35, 0.6), r.uniform(1.5, 3.4), 6), (x + u * w / 2, -8.1 + abs(u) * 1.2, zt - r.uniform(0, 3))))
        ow = w * 0.52
        g, fr = arched(1, 0, ow, h * 0.17)
        P["dark"].append(moved(g[0], (x, -8.2, 0)))
        for q in range(3):
            P["old"].append(moved(round_arch(ow, ow / 2 + q * 0.5, 0.55, 0.8 + q * 0.3, 12, h * 0.17), (x, -8.3 - (2 - q) * 0.0, 0)))
            P["old"] += [moved(cyl(0.34, 0.3, h * 0.17, 8), (x + s * (ow / 2 + 0.3 + q * 0.5), -8.4, 0)) for s in (-1, 1)]
        P["glass"].append(moved(cyl(0.01, 0.01, 0.1), (x, 0, 0)))
        rose = cyl(w * 0.13, w * 0.13, 0.3, 24)
        P["glass"].append(moved((rotx(rose[0], math.pi / 2), rose[1]), (x, -8.6, h * 0.5)))
        P["old"].append(tube([(x + math.cos(t) * w * 0.14, -8.7, h * 0.5 + math.sin(t) * w * 0.14) for t in np.linspace(0, math.tau, 25)], 0.36, 6))
    # The cypress of life with its white doves.
    cy = make_cypress(foliage("life", "#2f7a3a", "#6fbf4f", trans=0.3), 13, 2.0, 12000, 0.3)
    instance(cy, (0, -7.8, 47.5), 0, 1.0)
    P["white"] += [moved(ico(0.42, 1), (r.uniform(-1.7, 1.7), -9.7, 49.5 + i * 0.95)) for i in range(11)]
    P["red"].append(moved(box(0.7, 0.7, 4.4, 0.1), (0, -7.8, 60.5)))
    P["red"].append(moved(box(3.0, 0.7, 0.7, 0.1), (0, -7.8, 62.8)))

    # Crossing towers: Jesus with the great cross, Mary with the star, four Evangelists.
    def great(x, y, z0, h, w):
        prof = [(w * (1 - t**1.7 * 0.93), h * t) for t in np.linspace(0, 1, 18)]
        P["pale"].append(moved(lathe(prof, 12), (x, y, z0)))
        for k in range(12):
            a = (k + 0.5) / 12 * math.tau
            c, s = math.cos(a), math.sin(a)
            for t in np.linspace(0.06, 0.88, int(h / (w * 0.62))):
                q = w * (1 - t**1.7 * 0.93) * 0.975
                e = w * 0.19 * (1 - t * 0.75)
                side = np.array([-s, c, 0])
                base = np.array([x + c * q, y + s * q, z0 + h * t])
                up = np.array([-c * 0.25 * e, -s * 0.25 * e, e * 2.2])
                out1 = np.array([c, s, 0]) * w * 0.03
                P["dark"].append((np.array([base - side * e + out1, base + side * e + out1, base + up + out1]), [(0, 1, 2)]))
                P["pale"].append(beam(base - side * e * 1.1 + out1, base + up * 1.1 + out1, w * 0.045))
                P["pale"].append(beam(base + side * e * 1.1 + out1, base + up * 1.1 + out1, w * 0.045))

    great(0, 46, 40, 112, 10.5)
    zt = 153
    P["white"] += [moved(box(3.0, 3.0, 17, 0.5), (0, 46, zt)), moved(box(13.5, 3.0, 3.0, 0.5), (0, 46, zt + 8.4)), moved(box(3.0, 13.5, 3.0, 0.5), (0, 46, zt + 8.4))]
    P["star"] += [moved(box(1.2, 3.1, 14, 0.1), (0, 46, zt + 1.5)), moved(box(11.5, 3.1, 1.2, 0.1), (0, 46, zt + 9.3))]
    great(0, 74, 40, 86, 8.6)
    for k in range(12):
        d = np.array(ico(1, 0)[0][k])
        P["star"].append(moved(cyl(0.01, 0.01, 0.1, 4), (0, 0, 0)))
        P["star"].append(tube([np.array([0, 74, 131]), np.array([0, 74, 131]) + d * 5.4], [1.3, 0.04], 5))
    for sx in (-1, 1):
        for sy in (-1, 1):
            great(sx * 15, 46 + sy * 15, 34, 92, 6.2)
            P["white"].append(moved(ico(1.7, 2), (sx * 15, 46 + sy * 15, 128)))
            P["gold"] += [beam((sx * 15, 46 + sy * 15, 128), (sx * 15 + q * 5.4, 46 + sy * 15, 130.5), 1.5, 0.4) for q in (-1, 1)]
    # Towers of the far fronts, and the nave with its gables and fruit.
    for i, x in enumerate((-66, -56, 56 + 20, 66 + 20)):
        bell(x if x < 0 else x, 52, 14, 78, 4.4, "pale", i)
    for s, L in ((-1, 50), (1, 58)):
        cx = s * (22 + L / 2)
        P["pale"] += [moved(box(L, 40, 34, 0.2), (cx, 46, 0)), moved(box(L, 22, 47, 0.2), (cx, 46, 0))]
        nb = int(L / 8.2)
        for i in range(nb):
            x = s * (24.5 + (i + 0.5) * L / nb)
            for y, zz, ww, hh in ((25.8, 5, 4.4, 8), (25.8, 19, 4.4, 7), (34.8, 36, 3.6, 5.6)):
                g, fr = arched(1, 0, ww, hh - ww / 2)
                P["glass"].append(moved(g[0], (x, y, zz)))
                P["pale"] += [moved(m, (x, y - 0.1, zz)) for m in fr] + [moved(box(0.28, 0.4, hh, 0.03), (x + q, y - 0.1, zz)) for q in (-ww / 6, ww / 6)]
            for y, zz, hh in ((25.6, 32, 9), (34.6, 45, 8)):
                P["pale"].append(moved(prism(L / nb * 0.94, 1.4, hh), (x, y, zz)))
                P["dark"].append(moved(cyl(0.9, 0.9, 0.1, 14), (0, 0, 0)))
                k = r.choice(("red", "gold", "green", "red"))
                P["pale"].append(moved(cyl(0.5, 0.35, 3.2, 8), (x, y, zz + hh - 0.8)))
                P[k] += [moved(ico(0.95, 2), (x, y, zz + hh + 2.9))] + [moved(ico(0.62, 1), (x + math.cos(q) * 1.05, y + math.sin(q) * 1.05, zz + hh + 2.3)) for q in np.linspace(0, math.tau, 6)[:-1]]
            P["pale"].append(moved(box(1.1, 2.4, 36, 0.1), (x + s * L / nb / 2, 25.2, 0)))
            P["pale"].append(moved(cyl(0.9, 0.05, 6, 6), (x + s * L / nb / 2, 25.2, 36)))
    put(P, mats, soft=("pale", "white", "gold", "red", "green"), split=38)

    # Plaça de Gaudí: the pond that mirrors the church, reeds, trees, palms.
    obj(plane(-3000, -900, 3000, 4000, -0.3), surface("ground", "#a8a288", "#8c8768", 0.01, 0.95))
    obj(plane(-120, -40, 140, -8.8, -0.02), surface("pave", "#d8c9b0", "#bcab90", 0.3, 0.85, 0.02, 4, blocks=(1.2, 1.2, 0.03, 0.75)))
    lawn = surface("lawn", "#7aa83c", "#588d2c", 0.12, 0.9, 0.12, 6)
    n = Noise(9)
    pond = lambda X, Y: np.hypot((X - 2) / 2.25, Y + 214) - 30 + (n(X / 12, Y / 12, 1.0, 3) - 0.5) * 9  # noqa: E731
    land(np.linspace(-140, 160, 280), np.linspace(-292, -34, 230), lambda X, Y: np.clip(pond(X, Y) * 0.2, -1.5, 0.7) + (n(X / 9, Y / 9, 1.0, 3) - 0.5) * 0.35, lawn)
    ripple_plane(-90, -270, 100, -160, -0.12, "#2c4a44", rough=0.02, bump=0.012, scale=0.9)
    bark = surface("bark", *BARK, 2, 0.9, 0.05, 12)
    kinds = [make_tree(foliage("leaf", "#3f7426", "#a0c24a"), bark, 12, 6, 0.36, 15000, 0.4, 91, 13), make_tree(foliage("leaf b", "#557f2a", "#c4cc55"), bark, 10, 5.4, 0.32, 14000, 0.38, 92, 12)]
    palm = [make_palm(foliage("palm", "#3f7d22", "#a4c63e", trans=0.4), bark, 9.5, 1), make_palm(foliage("palm b", "#3f7d22", "#a4c63e", trans=0.4), bark, 12, 2)]
    for i in range(46):
        x, y = r.uniform(30, 150) * r.choice((-1, 1)), r.uniform(-70, -22)
        if abs(x) > 34 + max(0, -y - 40) * 0.9:
            instance(kinds[i % 2], (x, y, 0.2), r.random() * 6, r.uniform(0.75, 1.15))
    for x, y, k, s in ((-46, -84, 0, 0.9), (52, -82, 1, 0.95), (-62, -98, 1, 1.05), (70, -96, 0, 1.1)):
        instance(kinds[k], (x, y, 0.4), x, s)
    for x, y, k in ((-28, -62, 0), (33, -60, 1), (-33, -66, 1), (39, -65, 0)):
        plant(palm[k], (x, y, 0.3), x, 1.0)
    reed = make_grass(foliage("reed", "#5d8f26", "#c5d25c", trans=0.4), 1.6, 3000, 0.9, 5)
    for i in range(760):
        x, y = r.uniform(-76, 80), r.uniform(-255, -172)
        if -0.6 < float(pond(np.array([x]), np.array([y]))[0]) < 2.6:
            instance(reed, (x, y, -0.1), r.random() * 6, r.uniform(0.5, 1.0))
    skyline(-900, -120, 60, 700, 170, 16, 30, [("#e6cfae", "#6b6a6c"), ("#d8b08a", "#5f5f66"), ("#efe4d0", "#7c8088")], 31)
    skyline(130, 900, 60, 700, 170, 16, 30, [("#e6cfae", "#6b6a6c"), ("#d8b08a", "#5f5f66"), ("#efe4d0", "#7c8088")], 33)
    sky(30, -122, 0.055, 0.55, 0.8, seed=5.9, dust=0.4, tint=(1.0, 0.93, 0.85), cloud_power=1.05)
    sun(28, -128, 5.0, (1, 0.83, 0.62))
    camera((-14, -290, 5.0), (3, 0, 71), 27)
    shot("spain", exposure=0.95)


ALL = {"united-kingdom": westminster, "germany": brandenburg, "netherlands": kinderdijk, "switzerland": matterhorn, "italy": pisa, "spain": sagrada}
