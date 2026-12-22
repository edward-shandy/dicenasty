"""The United States, Mexico, Brazil, Argentina, and South Africa across the ocean."""
from extras import *  # noqa: F401,F403


# ================================================================== United States: the Golden Gate Bridge
def golden_gate():
    reset({"color": (0.74, 0.82, 0.94), "power": 0.8, "start": 700, "density": 0.00016})
    red = surface("international orange", "#d4452c", "#b83622", 0.02, 0.5, coat=0.2)
    concrete = surface("concrete", "#b9ada0", "#8d8176", 0.05, 0.9, 0.1, 1, dirt=(0.6, 0.1))
    road = surface("road", "#5b5d61", "#4a4c50", 0.1, 0.9)
    P = {"red": [], "concrete": [], "road": []}
    A, B, deck, top = 0.0, 1280.0, 68.0, 227.0
    hw = 13.7

    def cable(y):
        if y < A:
            t = (A - y) / 343
            return top - 4 - (top - 4 - deck - 4) * (t * 0.86 + t * t * 0.14)
        if y > B:
            t = (y - B) / 343
            return top - 4 - (top - 4 - deck - 4) * (t * 0.86 + t * t * 0.14)
        u = (y - 640) / 640
        return deck + 7 + (top - 11 - deck) * u * u

    for ty in (A, B):
        for s in (-1, 1):  # stepped art deco legs
            for z0, z1, w, d in ((8, 78, 10.6, 16.5), (78, 118, 9.4, 14.6), (118, 156, 8.4, 12.8), (156, 192, 7.4, 11.0), (192, 225, 6.4, 9.4)):
                P["red"].append(moved(box(w * 0.72, d, z1 - z0, 0.2), (s * hw, ty, z0)))
                P["red"].append(moved(box(w, d * 0.7, z1 - z0 - 1.4, 0.2), (s * hw, ty, z0)))
            P["red"].append(moved(box(5.2, 8, 3, 0.4), (s * hw, ty, 224.5)))
            P["concrete"].append(moved(box(18, 30, 14, 1.2), (s * hw, ty, -4)))
        P["concrete"].append(moved(box(40, 26, 12, 1.0), (0, ty, -4)))
        for z, h in ((108, 11), (146, 9.5), (181, 8.5), (212, 8)):  # portal struts with fluted faces
            P["red"].append(moved(box(hw * 2, 7.4, h, 0.2), (0, ty, z)))
            for k in range(9):
                P["red"].append(moved(box(1.1, 8.4, h - 1.2, 0.1), ((k - 4) * 2.1, ty, z + 0.6)))
            for s in (-1, 1):
                P["red"].append((np.array([(s * (hw - 3.4), ty + q, z) for q in (-3, 3)] + [(s * (hw - 3.4), ty + q, z - 5) for q in (-3, 3)] + [(s * (hw - 8), ty + q, z) for q in (-3, 3)]), [(0, 2, 4), (1, 5, 3), (2, 3, 5, 4)]))
        for z0, z1 in ((14, 38), (38, 62)):  # crossed braces under the deck
            for q in (-1, 1):
                P["red"].append(beam((q * -hw, ty, z0), (q * hw, ty, z1), 3.0))
            P["red"].append(moved(box(hw * 2, 5, 3.4, 0.2), (0, ty, z0 - 1)))
    ys = np.arange(-340, 1621, 15.24)
    for s in (-1, 1):
        path = [(s * hw, y, cable(y)) for y in np.arange(-343, 1624, 9)]
        P["red"].append(tube(path, 0.72, 7))
        for a, b in zip(ys[:-1], ys[1:]):
            P["red"] += [beam((s * hw, a, deck), (s * hw, b, deck), 1.0), beam((s * hw, a, deck - 7.6), (s * hw, b, deck - 7.6), 1.0)]
            P["red"] += [beam((s * hw, a, deck - 7.6), (s * hw, (a + b) / 2, deck), 0.6), beam((s * hw, (a + b) / 2, deck), (s * hw, b, deck - 7.6), 0.6), beam((s * hw, a, deck - 7.6), (s * hw, a, deck), 0.5)]
            if min(abs(a - A), abs(a - B)) > 9:
                P["red"].append(beam((s * hw, a, deck), (s * hw, a, cable(a)), 0.22))
            P["red"].append(beam((s * 12.4, a, deck + 1.6), (s * 12.4, b, deck + 1.6), 0.2))
            P["red"] += [beam((s * 12.4, a + k * 3.05, deck), (s * 12.4, a + k * 3.05, deck + 1.6), 0.12) for k in range(5)]
        for y in np.arange(-320, 1600, 46):
            P["red"] += [beam((s * 11.6, y, deck), (s * 11.6, y, deck + 9), 0.3), beam((s * 11.6, y, deck + 9), (s * 9.4, y, deck + 9.6), 0.25)]
    for a in ys:
        P["red"].append(beam((-hw, a, deck - 7.6), (hw, a, deck - 7.6), 0.6))
    P["road"].append(moved(box(26, 1964, 1.0, 0.1), (0, 640, deck - 0.4)))
    # The approach steps ashore on the near headland.
    P["concrete"].append(moved(box(22, 40, 78, 1), (0, -366, -8)))
    P["road"].append(moved(box(26, 700, 1.0, 0.1), (0, -700, deck - 0.4)))
    at, turn = (118, 470, 0), 0.215
    put(P, dict(red=red, concrete=concrete, road=road), at, turn)
    c_, s_ = math.cos(turn), math.sin(turn)
    out = lambda x, y, z: (at[0] + x * c_ - y * s_, at[1] + x * s_ + y * c_, z)  # noqa: E731
    r = random.Random(3)
    tones = [surface(f"car{i}", c, None, 1, 0.3, coat=0.7) for i, c in enumerate(("#f2f2ee", "#c8ccd2", "#2b3a55", "#b5252c", "#f0c230", "#3b3d42"))]
    pane = glass_pane()
    for lane_ in (-8, -4.8, 4.8, 8):
        y = -320.0
        while y < 1500:
            y += r.uniform(16, 60)
            m = r.choice(tones)
            obj(join([box(1.9, 4.5, 0.95, 0.2), moved(box(1.7, 2.3, 0.75, 0.25), (0, 0.2, 0.85))]), m, out(lane_, y, deck + 0.75), turn)
            obj(box(1.74, 2.0, 0.5, 0.1), pane, out(lane_, y + 0.2, deck + 1.65), turn)

    # Headlands: golden Marin grass near by, wooded Presidio across the strait.
    n = Noise(12)
    hill = steep("headland", ("#a07f5c", "#6f5842"), ("#b9a24e", "#8a8a3c"), 0.012, 0.72, 0.16, 1.4)
    xs, ys2 = np.linspace(-220, 760, 330), np.linspace(-40, 560, 240)

    def near(X, Y):
        d = (X - 38 - Y * 0.30) / 150 + (n(X / 90, Y / 90, 1.0, 5) - 0.5) * 0.9 - smooth(Y, 250, 520) * 1.25
        e = (62 - Y) / 60 + (n(X / 30 + 4, Y / 30, 1.0, 4) - 0.5) * 0.7
        h = 120 * smooth(d, -0.15, 1.2) + 40 * np.clip(d, 0, 3) * (n(X / 60, Y / 60, 1.0, 4) - 0.2)
        g = 104 * smooth(e, 0.0, 0.85) * smooth(X, -190, -60)
        return np.maximum(h, g) - 6

    X, Y = np.meshgrid(xs, ys2, indexing="ij")
    Z = near(X, Y)
    # Keep the ground under the roadway.
    lx, ly = (X - at[0]) * c_ + (Y - at[1]) * s_, -(X - at[0]) * s_ + (Y - at[1]) * c_
    Z = np.where((np.abs(lx) < 40) & (ly < 60), np.minimum(Z, np.where(ly < -345, 66, 40 - 40 * smooth(ly, -330, -60)) + np.clip(np.abs(lx) - 16, 0, 99) * 1.6), Z)
    obj(grid(xs, ys2, Z), hill, smooth_=True)
    look = lane(xs, ys2, Z)
    sage = [make_tree(foliage(f"sage{i}", a, b), surface("bark", *BARK, 2, 0.9), 2.4, 2.0, 0.08, 3600, 0.17, 73 + i, 8) for i, (a, b) in enumerate((("#4c6a2c", "#8fa84a"), ("#6f7a3a", "#b7b765"), ("#c79a2a", "#ffe070")))]
    for i in range(700):
        x, y = r.uniform(-150, 330), r.uniform(6, 300)
        z = look(x, y)
        if z > 30 and n(x / 24, y / 24, 1.0, 3) > 0.42 and not (abs((x - at[0]) * c_ + (y - at[1]) * s_) < 20):
            instance(sage[0 if r.random() < 0.55 else r.choice((1, 2))], (x, y, z - 0.6), r.random() * 6, r.uniform(0.6, 1.7))
    far = steep("presidio", ("#a48c6c", "#77654c"), ("#5c7c34", "#35582a"), 0.004, 0.5, 0.16, 5.0)
    xs, ys3 = np.linspace(-4200, 3600, 420), np.linspace(1500, 7000, 220)
    X, Y = np.meshgrid(xs, ys3, indexing="ij")
    co = 1790 + 260 * (n(X / 700, X * 0, 1.0, 3) - 0.5) + np.clip(-X - 330, 0, 4000) * 0.42
    base = np.clip((Y - co) / 260, -1, 1)
    Z = 46 * smooth(base, 0, 0.8) + 170 * smooth(Y, 2300, 4600) * (n(X / 900 + 3, Y / 900, 1.0, 4) - 0.18) + (n(X / 160, Y / 160, 1.0, 4) - 0.4) * 24 * smooth(base, 0.1, 0.9) + 210 * np.exp(-(((X + 300) / 620) ** 2 + ((Y - 5600) / 560) ** 2)) - 6 + 14 * np.minimum(base, 0)
    obj(grid(xs, ys3, Z), far, smooth_=True)
    fz = lane(xs, ys3, Z)
    wood = [make_tree(foliage("euc", "#24481f", "#5f7f36"), surface("bark2", *BARK, 2, 0.9), 26, 13, 0.6, 2600, 1.5, 81, 9)]
    for i in range(1500):
        x, y = r.uniform(-1500, 900), r.uniform(1750, 3200)
        if fz(x, y) > 26 and n(x / 260, y / 260, 1.0, 3) > 0.46:
            instance(wood[0], (x, y, fz(x, y) - 4), r.random() * 6, r.uniform(0.6, 1.1))
    # The city beyond.
    mats = [city(f"sf{i}", w, g, 4, 4.4, 1.3) for i, (w, g) in enumerate((("#e9e0d0", "#6b7886"), ("#cfd6de", "#4f6277"), ("#d9b99a", "#5f5f66"), ("#f3efe6", "#7f8d9b")))]
    for i in range(520):
        x, y = r.uniform(-2500, 300), r.uniform(3300, 5200)
        core = math.exp(-(((x + 1560) / 420) ** 2 + ((y - 4300) / 700) ** 2))
        if fz(x, y) < 3:
            continue
        h = r.uniform(14, 34) + core * r.uniform(40, 230) * (r.random() < 0.62)
        obj(box(r.uniform(26, 46), r.uniform(26, 46), h + 30, 0.3), r.choice(mats), (x, y, fz(x, y) - 30), r.choice((0, 0.3)))
    pale = surface("pale tower", "#f2eee4", "#d9d5ca", 0.02, 0.5)
    obj(lathe([(38, 0), (2, 262)], 4, phase=0.6), pale, (-1420, 3900, 10))
    obj(join([moved(box(46, 46, 250, 9), (0, 0, 0)), moved(cyl(22, 15, 46, 24), (0, 0, 248))]), city("sales", "#c8d2dc", "#5e7a94", 3, 5, 0.8), (-1760, 4350, 10), 0.3)
    ripple_plane(-12000, -300, 12000, 16000, 0, "#1f5570", rough=0.09, bump=0.75, scale=0.045, stretch=(1, 1.6, 1), mirror=0.45)
    for x, y, s, a in ((-150, 620, 2.6, 0.9), (-330, 900, 2.6, 0.6), (-90, 1040, 2.4, 1.2), (-470, 1350, 2.6, 0.8), (-260, 760, 2.2, 1.0)):
        sail_boat((x, y, 0), s, a)
    # Fog rolling in under the far tower.
    m = mist("fog", 0.03, 2.4, 0.2)
    puff(m, (330, 1720, 34), (620, 150, 46), 0.1)
    puff(m, (-420, 1930, 26), (420, 130, 34), 0.05)
    sky(33, -118, 0.055, 0.55, 0.8, seed=31.5, dust=0.2, tint=(1.0, 0.95, 0.88), cloud_power=1.05)
    sun(30, -112, 5.0, (1, 0.88, 0.7))
    camera((0, 0, 128), (3, 470, 122), 23)
    shot("united-states", exposure=0.92)


# ================================================================== Mexico: the pyramid of Kukulcán
def chichen():
    reset({"color": (0.8, 0.86, 0.94), "power": 0.8, "start": 150, "density": 0.0007})
    stone = surface("limestone", "#cfc3a8", "#968a72", 0.28, 0.92, 0.05, 2.6, blocks=(1.3, 0.62, 0.035, 0.68), dirt=(0.6, 0.35))
    plain = surface("trim", "#dbd0b6", "#a89c82", 0.35, 0.9, 0.04, 3, dirt=(0.66, 0.5))
    dark = surface("shadow", "#4a4034", "#2e271f", 0.4, 0.95)
    P = {k: [] for k in ("stone", "plain", "dark")}
    W, H, lv = 55.3, 24.0, 9
    r = random.Random(8)
    step = H / lv
    side = lambda k: W - k * (W - 20.5) / lv  # noqa: E731
    for k in range(lv):
        w = side(k)
        v = np.array([(sx * (w / 2 - (0.75 if z else 0)), sy * (w / 2 - (0.75 if z else 0)), k * step + z * (step - 0.45)) for z in (0, 1) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        P["stone"].append((v, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)]))
        P["plain"].append(moved(box(w - 1.0, w - 1.0, 0.5, 0.08), (0, 0, (k + 1) * step - 0.5)))
        # Recessed panels: raised tablets leave shadowed gaps, fewer toward the top.
        n = 7 - (k // 3)
        ww = (w - 10.5) / 2
        for q in range(4):
            for s in (-1, 1):
                for i in range(n):
                    x = s * (5.6 + (i + 0.5) * ww / n)
                    p = rotz(np.array([[x, -(w / 2 - 0.22), 0]]), q * math.pi / 2)[0]
                    if abs(x) > w / 2 - 1.4:
                        continue
                    P["plain"].append(moved(box(ww / n * 0.66, 0.5, step * 0.5, 0.04), (p[0], p[1], k * step + step * 0.3), q * math.pi / 2))
    for q in range(4):  # 91 steps a side between broad balustrades
        a = q * math.pi / 2
        n = 91
        run = W / 2 + 1.4 - 9.6
        for i in range(n):
            z = (i + 1) * H / n
            y = -(W / 2 + 1.4 - run * i / n)
            P["plain"].append(moved(box(7.6, 2.6, H / n + 0.02, 0.012), rotz(np.array([[0, y + 1.3, z - H / n]]), a)[0], a))
        for s in (-1, 1):
            v = [(s * 4.4 + e, y, z) for e in (-0.62, 0.62) for y, z in ((-(W / 2 + 2.0), 0), (-9.2, 0), (-9.2, H + 0.5), (-(W / 2 + 2.0) + 0.3, 1.0))]
            P["stone"].append(moved((np.array(v), [(0, 1, 2, 3), (7, 6, 5, 4), (3, 2, 6, 7), (0, 3, 7, 4)]), (0, 0, 0), a))
            head = [moved(box(1.5, 2.6, 1.35, 0.3), (s * 4.4, -(W / 2 + 3.0), 0.1)), moved(box(1.3, 1.5, 0.42, 0.12), (s * 4.4, -(W / 2 + 4.3), 1.0)), moved(box(1.2, 1.3, 0.3, 0.1), (s * 4.4, -(W / 2 + 4.1), 0.12)), ball((s * 4.4 - 0.5, -(W / 2 + 3.4), 1.45), (0.25, 0.3, 0.25)), ball((s * 4.4 + 0.5, -(W / 2 + 3.4), 1.45), (0.25, 0.3, 0.25))]
            P["plain"] += [moved(m, (0, 0, 0), a) for m in head]
    # Temple on the summit.
    P["stone"].append(moved(box(13.6, 16.4, 3.6, 0.06), (0, 0, H)))
    P["plain"] += [moved(box(14.4, 17.2, 0.4, 0.05), (0, 0, H + 3.4)), moved(box(13.8, 16.6, 1.6, 0.05), (0, 0, H + 3.8)), moved(box(14.6, 17.4, 0.45, 0.05), (0, 0, H + 5.3))]
    P["plain"] += [moved(box(1.0, 0.3, 0.9, 0.05), (-5.8 + i * 2.32, sy * 8.6, H + 5.7)) for i in range(6) for sy in (-1, 1)]
    P["plain"] += [moved(box(0.3, 1.0, 0.9, 0.05), (sx * 7.2, -7.2 + i * 2.4, H + 5.7)) for i in range(7) for sx in (-1, 1)]
    P["dark"] += [moved(box(6.2, 0.4, 2.9, 0.02), (0, -8.15, H + 0.2)), moved(box(0.4, 2.0, 2.7, 0.02), (6.75, 0, H + 0.2)), moved(box(0.4, 2.0, 2.7, 0.02), (-6.75, 0, H + 0.2))]
    P["plain"] += [moved(column(0.42, 3.0, 12), (sx * 1.05, -8.4, H + 0.2)) for sx in (-1, 1)] + [moved(box(1.4, 0.4, 0.8, 0.03), (0, -8.3, H + 4.2))]
    put(P, dict(stone=stone, plain=plain, dark=dark), (0, 0, 0), 0.5)
    # A ruined colonnade to the right, for depth.
    Q = []
    for i in range(16):
        for j in range(3):
            if r.random() < 0.8:
                Q.append(moved(cyl(0.55, 0.52, r.uniform(1.6, 3.6), 14), (i * 3.4, j * 4, 0)))
    Q += [moved(box(1.6, 1.1, 0.8, 0.1), (r.uniform(-2, 54), r.uniform(-4, 10), 0), r.random() * 3) for _ in range(22)]
    Q.append(moved(box(58, 14, 0.8, 0.1), (26, 4, -0.5)))
    obj(join(Q), stone, (56, 44, 0), -0.1)
    # Lawn, worn paths, jungle.
    n = Noise(3)
    lawn = surface("lawn", "#86a63c", "#5e8a2c", 0.07, 0.95, 0.12, 5)
    dirt = surface("dirt", "#d8c49a", "#b99f72", 0.2, 0.95, 0.04, 4)
    obj(plane(-900, -200, 900, 900, 0), lawn)
    obj(lathe([(43, 0.02), (47, -0.05)], 60), dirt, (0, 0, 0))
    obj(plane(-3.4, -140, 3.4, -36, 0.03), dirt, (0, 0, 0), 0.5)
    blade = foliage("grass", "#6b9226", "#bcd650", trans=0.4)
    tuft = [make_grass(blade, 2.5, 8000, 0.14, 5), make_grass(blade, 2.5, 7000, 0.24, 6)]
    for i in range(800):
        y = r.uniform(-76, -30)
        x = r.uniform(-1, 1) * (y + 92) * 0.8
        lx = x * math.cos(0.5) + y * math.sin(0.5)
        if abs(lx) > 3.6 and math.hypot(x, y) > 46:
            instance(r.choice(tuft), (x, y, -0.02), r.random() * 6, r.uniform(0.7, 1.2))
    bark = surface("bark", *BARK, 2, 0.9, 0.05, 12)
    kinds = [make_tree(foliage("ceiba", "#2f6420", "#8fb53a"), bark, 13, 6.5, 0.4, 15000, 0.42, 91, 13), make_tree(foliage("ceiba b", "#44771f", "#b1c545"), bark, 10, 5.6, 0.35, 14000, 0.38, 92, 12)]
    palm = [make_palm(foliage("palm", "#3f7d22", "#a4c63e", trans=0.4), bark, 10, 1), make_palm(foliage("palm b", "#3f7d22", "#a4c63e", trans=0.4), bark, 13, 2)]
    flame = make_tree(foliage("flamboyant", "#d8351e", "#ff8a3a"), bark, 8, 6, 0.35, 14000, 0.36, 95, 12)
    for i in range(900):
        x, y = r.uniform(-420, 420), r.uniform(62, 420)
        if y < 62 + 34 * smooth(np.array(abs(x)), 0, 60) * -1 + 20:
            continue
        if x > 40 and y < 74:
            continue
        instance(r.choice(kinds), (x, y, -0.5), r.random() * 6, r.uniform(0.75, 1.25))
    for x, y, k, s in ((-62, 2, 0, 1.0), (-72, -14, 1, 1.05), (-58, 22, 1, 0.9), (-88, 6, 0, 1.2), (86, 6, 1, 1.0), (98, -8, 0, 1.1)):
        instance(kinds[k], (x, y, 0), x, s)
    for x, y, s in ((-54, -16, 0.95), (76, 0, 0.9)):
        instance(flame, (x, y, 0), x, s)
    for x, y, k in ((-48, 34, 0), (-66, 40, 1), (52, 34, 1), (60, 24, 0), (-80, -26, 0), (108, 18, 1)):
        plant(palm[k], (x, y, 0), x, r.uniform(0.95, 1.2))
    pts = []
    for i in range(34):
        t, w = r.uniform(33, 60), r.uniform(-3, 3)
        pts.append((w * math.cos(0.5) + t * math.sin(0.5), w * math.sin(0.5) - t * math.cos(0.5), 0.04))
    pts += [(r.uniform(-46, 46), r.uniform(-50, -38), 0.02) for _ in range(16)]
    crowd(pts)
    sky(40, -120, 0.055, 0.66, 0.75, seed=7.7, dust=0.2, cloud_power=1.08)
    sun(33, -112, 5.2, (1, 0.9, 0.74))
    camera((-4, -92, 4.0), (2.5, 0, 15.0), 31)
    shot("mexico", exposure=0.9)


# ================================================================== Brazil: Christ the Redeemer over Rio
def redeemer():
    reset({"color": (0.68, 0.8, 0.96), "power": 0.8, "start": 900, "density": 0.00007})
    soap = surface("soapstone", "#e4ddcf", "#c4bcab", 0.5, 0.75, 0.02, 9, dirt=(0.72, 0.9))
    parts = []
    # Robe: a long loft with folds pressed into it.
    rows = 64
    secs = []
    for i in range(rows):
        t = i / (rows - 1)
        z = 24.0 * t
        rx = float(np.interp(t, [0, 0.04, 0.35, 0.62, 0.8, 0.9, 0.955, 1.0], [2.75, 2.6, 2.4, 2.45, 2.7, 2.75, 2.1, 0.95]))
        ry = float(np.interp(t, [0, 0.04, 0.35, 0.62, 0.8, 0.9, 0.955, 1.0], [2.35, 2.2, 1.95, 1.9, 1.95, 1.8, 1.45, 0.95]))
        secs.append((z, 0, 0, rx, ry, 2.5))
    v, f = loft(secs, 160)
    a = np.arctan2(v[:, 1], v[:, 0])
    t = v[:, 2] / 24
    fold = np.sin(a * 13 + 1.4 * np.sin(t * 5)) * 0.075 * (1 - smooth(t, 0.62, 0.9)) + np.sin(a * 7 + 2 + t * 3) * 0.05 * (1 - smooth(t, 0.8, 1))
    v[:, :2] *= (1 + fold)[:, None]
    parts.append((v, f))
    # Mantle falling diagonally across the chest and over the left arm.
    for k in range(7):
        u = k / 6
        parts.append(tube([(-2.5 + 0.2 * k, -0.9, 20.6 - u * 3.8), (-0.9 + 0.1 * k, -1.95, 18.6 - u * 3.6), (1.1, -2.0, 16.8 - u * 3.4), (2.45, -0.9, 15.8 - u * 3.2)], [0.22, 0.27, 0.27, 0.2], 7))
    # Arms: wide sleeves with hanging cloth.
    for s in (-1, 1):
        for k in range(15):
            u = k / 14
            x = s * (1.8 + 9.4 * u)
            drop = 2.3 * math.sin(math.pi * min(1, u * 1.05)) ** 0.8 * (0.75 + 0.25 * math.cos(k * 1.7))
            top = 21.9 - 0.25 * u
            h = 1.45 - 0.45 * u + drop * 0.5
            parts.append(ball((x, 0.0, top - h), (0.62, 1.05 - 0.3 * u + 0.06 * (k % 2), h)))
        parts.append(tube([(s * 1.5, 0, 21.0), (s * 6, 0, 20.9), (s * 11.4, 0, 20.75), (s * 12.6, 0, 20.7)], [1.3, 0.95, 0.72, 0.46], 14))
        parts.append(ball((s * 13.0, 0, 20.75), (0.75, 0.24, 0.52)))
        for q in range(4):
            parts.append(tube([(s * 13.4, 0, 20.42 + q * 0.22), (s * 14.7, -0.04, 20.38 + q * 0.25)], [0.14, 0.09], 6))
        parts.append(tube([(s * 12.8, -0.05, 21.0), (s * 13.5, -0.2, 21.5)], [0.15, 0.1], 6))
    # Head bowed a little, long hair, beard.
    parts += [tube([(0, 0, 23.2), (0, -0.1, 24.9)], [0.95, 0.72], 14), ball((0, -0.18, 26.1), (1.0, 1.12, 1.42)), ball((0, 0.28, 26.35), (1.22, 1.18, 1.35)), ball((0, 0.42, 25.0), (1.18, 0.9, 1.35)), ball((0, -0.98, 25.15), (0.5, 0.42, 0.75)), tube([(0, -1.18, 26.55), (0, -1.45, 25.95)], [0.12, 0.2], 8), ball((0, -1.02, 26.75), (0.72, 0.3, 0.16))]
    parts += [tube([(s * 1.02, -0.35, 26.9), (s * 1.18, -0.3, 25.4), (s * 1.12, -0.42, 24.0)], [0.24, 0.3, 0.2], 8) for s in (-1, 1)]
    parts += [ball((s * 0.42, -1.18, 26.42), (0.16, 0.08, 0.09)) for s in (-1, 1)]
    st = carve(parts, soap, 0.085, 3)
    turn = 0.42
    px, py = 13.5, 62.0
    top = 690.0
    st.location, st.rotation_euler = (px, py, top + 8.2), (0, 0, turn)
    base = surface("pedestal", "#4d4a4a", "#2f2d2f", 0.6, 0.4, blocks=(1.2, 0.8, 0.02, 0.7))
    obj(join([box(7.4, 7.4, 7.6, 0.2), moved(box(8.4, 8.4, 0.7, 0.1), (0, 0, 7.5)), moved(box(8.6, 8.6, 0.8, 0.1), (0, 0, 0))]), base, (px, py, top), turn)
    terrace = surface("terrace", "#e6dac4", "#c9baa0", 0.3, 0.8, 0.02, 4, blocks=(1.4, 1.4, 0.03, 0.75))
    obj(join([box(25, 34, 9, 0.2), moved(box(18, 24, 2.4, 0.2), (0, -28, 3))]), terrace, (px, py, top - 9), turn)
    rail = []
    for x0, y0, x1, y1 in ((-12.2, -16.6, 12.2, -16.6), (-12.2, -16.6, -12.2, 16.6), (12.2, -16.6, 12.2, 16.6), (-12.2, 16.6, 12.2, 16.6)):
        m = int(math.hypot(x1 - x0, y1 - y0) / 0.55)
        rail += [moved(lathe([(0.1, 0), (0.17, 0.3), (0.08, 0.6), (0.14, 0.95)], 8), (x0 + (x1 - x0) * i / m, y0 + (y1 - y0) * i / m, 0)) for i in range(m + 1)]
        rail.append(moved(beam((x0, y0, 1.0), (x1, y1, 1.0), 0.34, 0.16)))
    obj(join(rail), terrace, (px, py, top), turn)
    r = random.Random(5)
    pts = []
    for i in range(44):
        x, y = r.uniform(-11, 11), r.uniform(-15.5, 14)
        if max(abs(x), abs(y)) > 5.4:
            pts.append((px + x * math.cos(turn) - y * math.sin(turn), py + x * math.sin(turn) + y * math.cos(turn), top))
    crowd(pts)

    # Corcovado itself, then Rio: bay, wooded hills, Sugarloaf, city between.
    n = Noise(17)
    rock = steep("granite", ("#7d7268", "#a3988a"), ("#5f9030", "#2f6426"), 0.05, 0.5, 0.15, 1.0, (0.08, "#5a524d"))
    xs, ys = np.linspace(-230, 260, 260), np.linspace(-10, 330, 190)
    X, Y = np.meshgrid(xs, ys, indexing="ij")
    d = np.hypot((X - px) * 0.95, (Y - py - 6)) + (n(X / 26, Y / 26, 1.0, 5) - 0.5) * 22
    Z = top - 7 - np.interp(d, [0, 17, 34, 60, 120, 300], [0, 0, 24, 66, 170, 420])
    obj(grid(xs, ys, Z), rock, smooth_=True)
    zz = lane(xs, ys, Z)
    bark = surface("bark", *BARK, 2, 0.9, 0.05, 12)
    kinds = [make_tree(foliage("mata", "#2f6420", "#8fb53a"), bark, 9, 5, 0.3, 9000, 0.42, 91, 12), make_tree(foliage("mata b", "#44771f", "#bccb48"), bark, 8, 4.4, 0.3, 8000, 0.4, 92, 11), make_tree(foliage("quaresmeira", "#8a3fae", "#d08aea"), bark, 7, 4, 0.25, 8000, 0.36, 93, 11)]
    for i in range(900):
        x, y = r.uniform(-150, 190), r.uniform(8, 210)
        z = zz(x, y)
        if z < top - 14:
            instance(kinds[2] if r.random() < 0.07 else r.choice(kinds[:2]), (x, y, z - 1), r.random() * 6, r.uniform(0.6, 1.2))
    far = steep("morros", ("#8d8074", "#6c6158"), ("#4f8430", "#2d5f28"), 0.004, 0.42, 0.13, 7.0, (0.006, "#5f5751"))
    xs, ys = np.linspace(-9000, 9000, 700), np.linspace(1300, 15000, 460)
    X, Y = np.meshgrid(xs, ys, indexing="ij")
    wob = (n(X / 900, Y / 900, 1.0, 5) - 0.5) * 1500
    coast = np.minimum(5200 - Y + wob * 0.6 + 0.30 * X + 900 * np.sin(X / 1500 + 1), 99999)
    bay = np.hypot((X + 1500) / 1.0, (Y - 4300)) - 900 + wob * 0.35  # Botafogo
    landm = np.minimum(coast, bay)
    Z = np.clip(landm * 0.02, -12, 9)

    def dome_(x, y, h, w, p=2.4, sx=1.0):
        q = np.hypot((X - x) / sx, Y - y) + (n(X / 260 + x, Y / 260, 1.0, 4) - 0.5) * w * 0.34
        return h * np.clip(1 - (np.clip(q, 0, None) / w) ** p, -0.05, 1) ** 0.8 if False else h * np.exp(-((np.clip(q, 0, None) / (w * 0.72)) ** p))

    for x, y, h, w, p, sx in ((-1050, 5550, 396, 330, 3.4, 1.0), (-1560, 5250, 215, 300, 3.0, 1.35), (-2500, 5900, 130, 420, 2, 1.6), (900, 3500, 300, 620, 2.0, 1.3), (2300, 3700, 380, 700, 2.0, 1.3), (-2700, 2900, 210, 520, 2.0, 1.2), (3700, 4700, 430, 720, 2.2, 1.2), (-4400, 3600, 260, 640, 2.0, 1.3), (180, 4850, 160, 330, 2.4, 1.2)):
        Z = np.maximum(Z, dome_(x, y, h, w, p, sx) - 12)
    # The other side of the bay.
    for x, y, h, w in ((-5600, 11800, 380, 1500), (-3300, 12600, 520, 1500), (-1200, 11600, 330, 1200), (900, 12300, 420, 1500), (3100, 12900, 480, 1800), (5600, 12400, 420, 1600), (-7800, 12800, 560, 1800)):
        Z = np.maximum(Z, dome_(x, y, h, w, 1.7, 1.3) * (0.7 + 0.6 * n(X / 700, Y / 700, 1.0, 5)) - 16)
    obj(grid(xs, ys, Z), far, smooth_=True)
    fz = lane(xs, ys, Z)
    ripple_plane(-150000, 900, 150000, 190000, 0, "#1d5f86", rough=0.12, bump=1.2, scale=0.02, stretch=(1, 1.4, 1), mirror=0.42)
    mats = [city(f"rio{i}", w, g, 5, 5, 1.8) for i, (w, g) in enumerate((("#f3ece0", "#7d8a96"), ("#e8d8c4", "#6b7480"), ("#ffffff", "#8d9aa6"), ("#dcc3a8", "#6a6c74")))]
    tops = 0
    for i in range(9000):
        x, y = r.uniform(-4600, 4200), r.uniform(1700, 5600)
        z = fz(x, y)
        if 3.0 < z < 16 and n(x / 420 + 9, y / 420, 1.0, 3) > 0.4:
            obj(box(r.uniform(26, 48), r.uniform(26, 48), r.uniform(18, 62), 0.3), r.choice(mats), (x, y, z - 4), r.choice((0, 0.4, 0.8)))
            tops += 1
            if tops > 2300:
                break
    m = mist("low cloud", 0.0035, 2.2, 0.16)
    puff(m, (2900, 5600, 470), (1500, 420, 130))
    puff(m, (-4300, 6900, 420), (1300, 420, 110))
    sky(38, -120, 0.055, 0.62, 0.75, seed=19.4, dust=0.2, cloud_power=1.06)
    sun(33, -118, 5.0, (1, 0.9, 0.74))
    camera((1, -18, top + 24), (6.0, py, top + 18.4), 27.5)
    shot("brazil", exposure=0.92)


# ================================================================== Argentina: the falls of Iguazú
def iguazu():
    reset({"color": (0.84, 0.9, 0.96), "power": 0.85, "start": 160, "density": 0.0012})
    n = Noise(29)
    # Plateau, a middle ledge and the river, along a curved cliff line.
    rim = lambda X: 205 + 62 * np.cos((X - 24) / 62) * np.exp(-((X - 24) / 240) ** 2) - 0.0011 * (X - 24) ** 2 + (n(X / 24, X * 0 + 3, 1.0, 4) - 0.5) * 34  # noqa: E731
    cliff = steep("basalt", ("#5f4636", "#3a2b24"), ("#5f9a2c", "#2f6a22"), 0.06, 0.55, 0.15, 0.8, (0.1, "#4a3a30"))
    xs, ys = np.linspace(-330, 330, 440), np.linspace(20, 620, 420)
    X, Y = np.meshgrid(xs, ys, indexing="ij")
    e = Y - rim(X) + (n(X / 9, Y / 9, 1.0, 4) - 0.5) * 5
    Z = -3 + 25 * smooth(e, -30, -26) + 34 * smooth(e, -1.5, 2.5) + (n(X / 14, Y / 14, 1.0, 4) - 0.5) * 4.5
    banks = smooth(np.abs(X + 4) - 40 - 0.30 * Y + (n(X / 20, Y / 20 + 8, 1.0, 4) - 0.5) * 30, 0, 38)
    Z = np.maximum(Z, -4 + 44 * banks * (1 - smooth(e, -46, -20)) * (0.7 + 0.6 * n(X / 30, Y / 30, 1.0, 3)))
    obj(grid(xs, ys, Z), cliff, smooth_=True)
    gz = lane(xs, ys, Z)
    ripple_plane(-200, 0, 200, 260, 0.2, "#5a6d52", rough=0.12, bump=0.5, scale=0.28)

    # Falling water: vertical streaks, thicker in the middle of each curtain.
    m, t = nodes("falls")
    tc = N(t, "TexCoord").outputs["Object"]
    mp = N(t, "Mapping")
    mp.inputs["Scale"].default_value = (1, 1, 0.05)
    link(t, tc, mp.inputs[0])
    a = noise_node(t, 0.7, 9.0, 0.7, mp.outputs[0])
    p = N(t, "BsdfPrincipled", inp={"Roughness": 0.55, "Specular IOR Level": 0.3})
    link(t, two(t, a, "#7fa0aa", "#ffffff", 0.36, 0.62), p.inputs["Base Color"])
    p.inputs["Emission Color"].default_value = (0.85, 0.94, 1, 1)
    p.inputs["Emission Strength"].default_value = 0.06
    b = N(t, "Bump", inp={"Strength": 0.7, "Distance": 0.8})
    link(t, a, b.inputs["Height"])
    link(t, b.outputs[0], p.inputs["Normal"])
    fine = noise_node(t, 1.5, 9.0, 0.75, mp.outputs[0])
    # Where the river runs thin the sheet parts into threads and the rock shows through.
    wide = N(t, "Mapping")
    wide.inputs["Scale"].default_value = (1, 1, 0.12)
    link(t, tc, wide.inputs[0])
    part = N(t, "Math", operation="MULTIPLY_ADD", inp={1: 1.5, 2: -0.75})
    link(t, noise_node(t, 0.085, 3.0, 0.55, wide.outputs[0]), part.inputs[0])
    amount = N(t, "Math", operation="ADD")
    link(t, fine, amount.inputs[0])
    link(t, part.outputs[0], amount.inputs[1])
    hole = N(t, "MapRange", inp={1: 0.40, 2: 0.56, 3: 0.0, 4: 1.0})
    link(t, amount.outputs[0], hole.inputs[0])
    mix = N(t, "MixShader")
    link(t, hole.outputs[0], mix.inputs[0])
    link(t, N(t, "BsdfTransparent").outputs[0], mix.inputs[1])
    link(t, p.outputs[0], mix.inputs[2])
    finish(t, mix.outputs[0])
    r = random.Random(4)
    sheets, feet = [], []

    def curtain(x0, x1, ztop, zbot, off):
        cols, rows = max(8, int((x1 - x0) / 0.7)), 18
        v, f = [], []
        for i in range(cols + 1):
            x = x0 + (x1 - x0) * i / cols
            y = float(rim(np.array([x]))[0]) + off
            edge = math.sin(math.pi * i / cols) ** 0.4
            for k in range(rows + 1):
                q = k / rows
                bulge = 5.5 * math.sqrt(q) * edge + (0.9 * math.sin(i * 0.9) + 0.6 * math.sin(i * 2.3 + 1)) * (0.3 + q)
                v.append((x, y - bulge + (3 if k == 0 else 0), ztop + (0.4 if k == 0 else 0) - (ztop - zbot) * q**1.25))
        for i in range(cols):
            for k in range(rows):
                f.append((i * (rows + 1) + k, (i + 1) * (rows + 1) + k, (i + 1) * (rows + 1) + k + 1, i * (rows + 1) + k + 1))
        sheets.append((np.array(v), f))
        feet.append(((x0 + x1) / 2, float(rim(np.array([(x0 + x1) / 2]))[0]) + off - 7, zbot, (x1 - x0) / 2))

    x = -205.0
    while x < 215:
        w = r.uniform(26, 60)
        if True:
            curtain(x, x + w, 57, 21, 0.6)
        x += w + r.uniform(0.5, 4)
    x = -150.0
    while x < 170:
        w = r.uniform(18, 44)
        if r.random() < 0.9:
            curtain(x, x + w, 23.5, 0, -27)
        x += w + r.uniform(3, 12)
    obj(join(sheets), m, smooth_=True)
    # Foam where it lands.
    foam = surface("foam", "#ffffff", "#dfeaf0", 0.2, 0.6, 0.5, 1.2)
    fo = []
    for x, y, z, w in feet:
        for k in range(int(w * 2.4)):
            s = r.uniform(0.7, 2.4)
            fo.append(moved((ico(s, 2, 0.2, k)[0] * np.array([1.4, 1, 0.5]), ico(s, 2, 0.2, k)[1]), (x + r.uniform(-w, w), y + r.gauss(0, 2.2), z + 0.2)))
    for i in range(320):  # streaks on the river
        y = r.uniform(40, 175)
        fo.append(moved((ico(1, 1)[0] * np.array([r.uniform(0.6, 3.6), r.uniform(0.3, 1.0), 0.12]), ico(1, 1)[1]), (r.uniform(-1, 1) * (26 + y * 0.28), y, 0.22), r.uniform(-0.4, 0.4)))
    obj(join(fo), foam, smooth_=True)
    fog = mist("spray", 0.085, 2.3, 0.26, 0.42)
    puff(fog, (24, 214, 22), (74, 24, 34))
    puff(fog, (-86, 176, 10), (60, 18, 17))
    puff(fog, (118, 172, 10), (60, 18, 17))
    # Rainbow in the spray.
    for k, c in enumerate(("#7a3bd0", "#2f6fe0", "#28b8c8", "#3fc04a", "#f2d22c", "#f08a24", "#e0342c")):
        mm, t = nodes(f"bow{k}")
        em = N(t, "Emission", inp={0: lin(c), 1: 1.15})
        mx = N(t, "MixShader", inp={0: 0.17})
        link(t, N(t, "BsdfTransparent").outputs[0], mx.inputs[1])
        link(t, em.outputs[0], mx.inputs[2])
        link(t, mx.outputs[0], N(t, "OutputMaterial").inputs[0])
        v, f = [], []
        for i in range(61):
            a = math.pi * (0.04 + 0.92 * i / 60)
            for q in (0, 1):
                v.append((math.cos(a) * (54 + k * 1.25 + q * 1.35), 0, math.sin(a) * (54 + k * 1.25 + q * 1.35)))
        for i in range(60):
            f.append((i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2))
        o = obj((np.array(v), f), mm, (-46, 150, -14))
        o.visible_shadow = False
    # Rainforest on the plateau, the islands and both banks.
    bark = surface("bark", *BARK, 2, 0.9, 0.05, 12)
    kinds = [make_tree(foliage("selva", "#2a5f1e", "#7fae34"), bark, 14, 6.5, 0.4, 8000, 0.6, 91, 12), make_tree(foliage("selva b", "#3f7a22", "#a9c945"), bark, 11, 5.6, 0.35, 7000, 0.55, 92, 11), make_tree(foliage("lapacho", "#d0447e", "#ffa0c4"), bark, 12, 5.4, 0.35, 8000, 0.45, 93, 11)]
    palm = [make_palm(foliage("palm", "#3f7d22", "#a4c63e", trans=0.4), bark, 13, 1), make_palm(foliage("palm b", "#3f7d22", "#a4c63e", trans=0.4), bark, 16, 2)]
    for i in range(5200):
        x, y = r.uniform(-325, 325), r.uniform(30, 610)
        z, q = gz(x, y), y - float(rim(np.array([x]))[0])
        if z < 6 or (-34 < q < -20 and r.random() < 0.7) or (-20 < q < 7 and r.random() < 0.55) or (7 < q < 26 and abs(x - 24) < 46):
            continue
        s = r.uniform(0.55, 1.05) * (0.5 if -30 < q < 6 else 1)
        k = r.random()
        if k < 0.1:
            plant(r.choice(palm), (x, y, z - 0.6), r.random() * 6, s * 1.1)
        else:
            instance(kinds[2] if k > 0.975 else r.choice(kinds[:2]), (x, y, z - 1.4), r.random() * 6, s)
    # Leaves close to the lens.
    big = foliage("near leaf", "#3f7d22", "#b4d24a", trans=0.5)
    bl = [((sx * (19 + 3 * k), 32 + 2 * k, 29.5 - k * 0.8), (4.2, 3, 2.6)) for sx in (-1, 1) for k in range(3)]
    obj(crown(bl, 7000, 0.85, 6, 0.1), big)
    sky(42, 122, 0.055, 0.6, 0.8, seed=27.0, dust=0.3, cloud_power=1.06)
    sun(37, 128, 5.0, (1, 0.93, 0.8))
    camera((0, 0, 44), (6, 210, 36), 26)
    shot("argentina", exposure=0.85)


# ================================================================== South Africa: Table Mountain across the bay
def table():
    reset({"color": (0.7, 0.8, 0.94), "power": 0.8, "start": 1200, "density": 0.00007})
    n = Noise(41)
    xs, ys = np.linspace(-6500, 6500, 720), np.linspace(2600, 9800, 420)
    X, Y = np.meshgrid(xs, ys, indexing="ij")
    wob = (n(X / 420, Y / 420, 1.0, 5) - 0.5) * 520
    gul = n.ridge(X / 340, Y / 1500, 1.0, 5) - 0.35
    # Distance into the massif from its long front edge.
    ex = np.minimum(X + 1750, 1650 - X) * 0.9
    d = np.minimum(Y - 6050 + 0.00006 * X**2, ex) + wob + gul * 330
    ledge = np.interp(d, [-2600, -1500, -700, -250, -60, 20, 120, 210, 420, 2000], [30, 90, 250, 430, 560, 800, 850, 1030, 1062, 1080])
    Z = ledge + (n(X / 90, Y / 90, 1.0, 4) - 0.5) * 34 * smooth(d, -1800, -500)

    def horn(x, y, h, w, sx=1.0, p=1.25):
        q = np.hypot((X - x) / sx, Y - y) + wob * 0.42 + gul * 150
        return h * np.exp(-((np.clip(q, 0, None) / w) ** p)) + 20

    Z = np.maximum(Z, horn(-2750, 6250, 1080, 780, 1.0, 1.35))  # Devil's Peak
    Z = np.maximum(Z, horn(2520, 5150, 760, 430, 1.0, 1.25))  # Lion's Head
    Z = np.maximum(Z, horn(2650, 4150, 330, 520, 0.8, 1.5))  # Signal Hill
    shore_ = Y - 3250 - 0.00003 * X**2 + (n(X / 260, X * 0, 1.0, 3) - 0.5) * 260
    Z = np.where(shore_ < 0, -14, np.minimum(Z, 4 + shore_ * 0.24 + np.clip(shore_ - 900, 0, None) * 0.8)) - 2
    mat = steep("sandstone", ("#a08a78", "#6b5b52"), ("#7d8b45", "#4f6d33"), 0.0026, 0.62, 0.14, 14.0, (0.01, "#6d6058"))
    obj(grid(xs, ys, Z), mat, smooth_=True)
    gz = lane(xs, ys, Z)
    # The tablecloth: cloud spilling over the edge.
    m = mist("tablecloth", 0.008, 2.6, 0.2, 0.44)
    puff(m, (-250, 6900, 1110), (1750, 620, 105))
    puff(m, (-900, 6330, 1010), (560, 200, 95))
    puff(m, (650, 6330, 1000), (460, 200, 90))
    # City bowl and harbour.
    r = random.Random(6)
    mats = [city(f"cpt{i}", w, g, 5, 5, 1.8) for i, (w, g) in enumerate((("#f6f0e4", "#7d8a96"), ("#e9dcc8", "#6b7480"), ("#ffffff", "#8d9aa6"), ("#d8bfa6", "#6a6c74")))]
    done = 0
    for i in range(9000):
        x, y = r.gauss(-100, 1500), r.uniform(3150, 5400)
        z = gz(x, y)
        if not 1 < z < 300 or r.random() < smooth(np.array(z), 90, 300):
            continue
        core = math.exp(-(((x + 150) / 420) ** 2 + ((y - 3650) / 300) ** 2))
        h = r.uniform(9, 22) + core * r.uniform(20, 120) * (r.random() < 0.5)
        obj(box(r.uniform(18, 44), r.uniform(18, 40), h, 0.3), r.choice(mats), (x, y, z - 3), r.choice((0, 0.3)))
        done += 1
        if done > 1900:
            break
    white = surface("stadium", "#f4f6f8", "#d8dee4", 0.02, 0.4)
    st = lathe([(120, 0), (150, 14), (156, 34), (142, 48), (96, 52), (90, 46)], 60, False)
    obj((st[0] * np.array([1, 0.85, 1]), st[1]), white, (1560, 3390, 6), smooth_=True)
    crane, red = surface("crane", "#e6edf2", None, 1, 0.5), surface("ship", "#b3362c", "#7a2620", 0.03, 0.5)
    for i in range(7):
        x = -1500 + i * 120
        obj(join([beam((sx * 13, sy * 9, 0), (sx * 11, sy * 8, 46), 2.6) for sx in (-1, 1) for sy in (-1, 1)] + [beam((0, 20, 48), (0, -60, 48), 4.0), beam((0, 0, 48), (0, 0, 74), 3.0), beam((0, 0, 74), (0, -58, 50), 1.4), beam((0, 0, 74), (0, 20, 50), 1.4)]), crane, (x, 3230, 2))
    obj(loft([(0, 0, 0, 120, 13, 4), (13, 0, 0, 128, 15, 4)], 40), red, (-1080, 3140, 0))
    boxes = [surface(f"box{i}", c, None, 1, 0.6) for i, c in enumerate(("#2f6fb5", "#d8a02c", "#c04a32", "#3f8a5a", "#e8e4da"))]
    for i in range(130):
        obj(box(12, 4, 5, 0.1), r.choice(boxes), (-1080 + r.randrange(-8, 6) * 12.6, 3140 + r.randrange(-3, 4) * 4.1, 13 + r.randrange(0, 4) * 5))
    ripple_plane(-30000, 20, 30000, 5000, 0, "#1c5c80", rough=0.1, bump=0.45, scale=0.09, stretch=(1, 2.4, 1), mirror=0.45)
    # Bloubergstrand: white sand, dark boulders, breakers and spring daisies.
    sand = surface("sand", "#f0e2c4", "#d8c49c", 0.25, 0.9, 0.05, 6)
    xs, ys = np.linspace(-90, 90, 300), np.linspace(2, 150, 260)
    X, Y = np.meshgrid(xs, ys, indexing="ij")
    edge = Y - 78 - 7 * np.sin(X / 15 + 0.7) - (n(X / 11, X * 0, 1.0, 3) - 0.5) * 9
    Zs = np.interp(edge, [-60, -30, -9, 0, 8, 60], [4.2, 3.0, 1.2, 0.15, -0.5, -4]) + (n(X / 6, Y / 6, 1.0, 4) - 0.5) * 0.35
    obj(grid(xs, ys, Zs), sand, smooth_=True)
    sz = lane(xs, ys, Zs)
    foam = surface("foam", "#ffffff", "#e4eef4", 0.6, 0.6, 0.3, 2)
    fo = []
    for row, (off, thick) in enumerate(((1.0, 0.05), (4.5, 0.07), (13, 0.16), (27, 0.2))):
        for i in range(900 if row else 700):
            x = r.uniform(-90, 90)
            y = 78 + 7 * math.sin(x / 15 + 0.7) + (float(n(np.array(x / 11), np.array(0.0), 1.0, 3)) - 0.5) * 9 + off + r.gauss(0, 1.0) + 1.6 * math.sin(x / 7 + row * 2)
            if row and n(x / 13 + row * 7, row * 3.3, 1.0, 3) < 0.5:
                continue
            s = r.uniform(0.12, 0.5)
            fo.append(moved((ico(1, 1)[0] * np.array([s * 2.2, s * 0.9, s * thick * 2]), ico(1, 1)[1]), (x, y, thick * 0.7)))
    obj(join(fo), foam, smooth_=True)
    rock = surface("boulder", "#5f554e", "#38312e", 0.5, 0.85, 0.12, 2.5)
    for i in range(70):
        x = r.gauss(r.choice((-30, 34, 8)), 9)
        y = 75 + 7 * math.sin(x / 15 + 0.7) + r.gauss(2, 5)
        s = r.uniform(0.5, 2.3)
        obj((ico(s, 3, 0.3, i, 0.62)), rock, (x, y, max(sz(x, y), -0.6) + s * 0.05), smooth_=True)
    bark = surface("bark", *BARK, 2, 0.9)
    leafy = [make_tree(foliage(f"daisy{i}", a, b), bark, 0.62, 0.62, 0.015, 1700, 0.085, 65 + i, 7) for i, (a, b) in enumerate((("#f5a71c", "#ffe05a"), ("#f0641e", "#ffb14a"), ("#ffffff", "#f6f0dc"), ("#d9478a", "#ffb0d0")))]
    tuft = [make_grass(foliage("dune grass", "#7d9a3a", "#d0d06a", trans=0.4), 1.2, 1800, 0.55, 5)]
    for i in range(1500):
        y = r.uniform(30, 66)
        x = r.uniform(-1, 1) * (y * 0.66 + 2)
        if n(x / 5, y / 5, 1.0, 3) > 0.5:
            instance(tuft[0], (x, y, sz(x, y) - 0.05), r.random() * 6, r.uniform(0.6, 1.1))
        elif n(x / 4 + 7, y / 4, 1.0, 3) > 0.45:
            instance(r.choice(leafy), (x, y, sz(x, y) - 0.2), r.random() * 6, r.uniform(0.6, 1.1))
    for x, y, s, a in ((-52, 250, 1.3, 1.1), (70, 330, 1.3, 0.8), (18, 480, 1.4, 1.2), (-130, 520, 1.5, 0.7)):
        sail_boat((x, y, 0), s, a)
    sky(36, -122, 0.055, 0.42, 0.8, seed=2.2, dust=0.15, cloud_power=1.05)
    sun(33, -116, 5.0, (1, 0.9, 0.74))
    camera((0, 0, 11.5), (0, 1000, 46), 30)
    shot("south-africa", exposure=0.92)


ALL = {"united-states": golden_gate, "mexico": chichen, "brazil": redeemer, "argentina": iguazu, "south-africa": table}
