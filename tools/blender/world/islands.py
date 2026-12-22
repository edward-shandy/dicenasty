# Dicenasty world dioramas. Run:
#   blender -b --factory-startup --python islands.py -- <out_dir> [name ...]
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *  # noqa: F401,F403

argv = sys.argv[sys.argv.index("--") + 1 :]
OUT = argv[0]
ONLY = argv[1:]
HEIGHTS = {}


def save(b, name, Z=None, **kw):
    b.finish(os.path.join(OUT, f"{name}.glb"), **kw)
    if Z is not None:
        # Coarse height map for the sea shader and boat steering, 8 bits over -1.4..2.4.
        n = 110
        step = (Z.shape[0] - 1) / n
        # Evenly spaced bilinear samples: uneven ones would saw-tooth the waterline.
        q = np.arange(n + 1) * step
        i0 = np.minimum(q.astype(int), Z.shape[0] - 2)
        fr = q - i0
        A = Z[i0] * (1 - fr)[:, None] + Z[i0 + 1] * fr[:, None]
        H = A[:, i0] * (1 - fr) + A[:, i0 + 1] * fr
        HEIGHTS[name] = {"half": b.half, "n": n + 1, "h": np.round(np.clip((H + 1.4) / 3.8, 0, 1) * 255).astype(int).T.ravel().tolist()}


# ================================================================== 1. Nusantara
def merutower(b, x, y, z, tiers, s=1.0):
    """Balinese meru: a brick base and a tower of shrinking black-thatch roofs."""
    b.add(box(0.3, 0.3, 0.05, 0.008), "#a58d78", at=(x, y, z - 0.01), scale=s)
    b.add(box(0.22, 0.22, 0.05, 0.008), "#c1704a", at=(x, y, z + 0.035 * s), scale=s)
    b.add(box(0.13, 0.13, 0.12, 0.006), "#d98a4e", at=(x, y, z + 0.08 * s), scale=s)
    window(b, x, y, z + 0.1 * s, 0.045 * s, 0.075 * s, -math.pi / 2, 0.066 * s, "#ffcf5a", "#7c3b22")
    zz = z + 0.17 * s
    for k in range(tiers):
        t = k / (tiers - 1)
        w = lerp(0.3, 0.11, t) * s
        b.add(roof(w * 1.06, w * 1.06, w * 0.42, upturn=w * 0.05, curve=1.35, top=w * 0.2), "#5a4a42", at=(x, y, zz), angle=35, grad=(1.35, 0.85), vary=0.08, mat=ROOF, sway="thatch")
        b.add(box(w * 1.0, w * 1.0, 0.007 * s, 0.002), "#f2b93f", at=(x, y, zz - 0.006 * s), mat=GOLD, vary=0)
        zz += w * 0.36
        if k < tiers - 1:
            b.add(box(w * 0.36, w * 0.36, 0.05 * s, 0.003), "#c9552f", at=(x, y, zz), vary=0)
            zz += 0.032 * s
    b.add(lathe([(0.016, 0), (0.022, 0.015), (0.006, 0.03), (0.002, 0.07)], 8), "#ffc93c", at=(x, y, zz), scale=s, mat=GOLD)


def splitgate(b, x, y, z, s=1.0, rot=0.0):
    """Candi bentar: a tower cut down the middle, stepped outward on each side."""
    for side in (-1, 1):
        for k, (w, h, zz) in enumerate(((0.2, 0.1, 0), (0.17, 0.09, 0.1), (0.135, 0.08, 0.19), (0.1, 0.07, 0.27), (0.066, 0.06, 0.34), (0.035, 0.06, 0.4))):
            px, py = local(x, y, rot, side * (0.05 + w / 2) * s, 0)
            b.add(box(w, 0.13 - k * 0.012, h, 0.006), "#c8653f" if k % 2 == 0 else "#b3563a", at=(px, py, z + zz * s), rot=rot, scale=s)
            b.add(box(w + 0.022, 0.15 - k * 0.012, 0.018, 0.004), "#d9c9b0", at=(px, py, z + (zz + h - 0.012) * s), rot=rot, scale=s)
            ex, ey = local(x, y, rot, side * (0.05 + w) * s, 0)
            b.add(cyl(0.014, 0.002, 0.045, 5), "#d9c9b0", at=(ex, ey, z + (zz + h) * s), scale=s)


def gadang(b, x, y, z, s=1.0, rot=0.0):
    """Rumah gadang: a stilt hall under a sweeping horned roof."""
    for u in (-0.2, -0.07, 0.07, 0.2):
        for v in (-0.07, 0.07):
            px, py = local(x, y, rot, u * s, v * s)
            b.add(cyl(0.011, 0.011, 0.12, 6), "#6d4326", at=(px, py, z - 0.03), scale=s)
    b.add(box(0.5, 0.21, 0.02, 0.004), "#8c5a34", at=(x, y, z + 0.075 * s), rot=rot, scale=s)
    b.add(box(0.46, 0.17, 0.13, 0.004), "#c8432d", at=(x, y, z + 0.09 * s), rot=rot, scale=s)
    b.add(box(0.47, 0.18, 0.018, 0.003), "#f4b942", at=(x, y, z + 0.13 * s), rot=rot, scale=s, vary=0)
    b.add(box(0.47, 0.18, 0.014, 0.003), "#f4b942", at=(x, y, z + 0.2 * s), rot=rot, scale=s, vary=0)
    for u in (-0.17, -0.06, 0.06, 0.17):
        window(b, *local(x, y, rot, u * s, 0), z + 0.145 * s, 0.05 * s, 0.05 * s, rot - math.pi / 2, 0.088 * s, "#5a2a18", "#ffd67a")
    b.add(gable(0.54, 0.3, 0.17, 0.02, sag=0.17, seg=12), "#5b463c", at=(x, y, z + 0.215 * s), rot=rot, scale=s, angle=30, grad=(0.8, 1.5), mat=ROOF, sway="thatch")
    for k in (-1, 1):
        px, py = local(x, y, rot, k * 0.302 * s, 0)
        b.add(cyl(0.012, 0.001, 0.07, 6), "#ffc93c", at=(px, py, z + 0.6 * s), scale=s, mat=GOLD)
    for i in range(4):
        px, py = local(x, y, rot, 0, (-0.12 - i * 0.022) * s)
        b.add(box(0.09, 0.022, 0.018, 0.002), "#a9713f", at=(px, py, z + (0.062 - i * 0.022) * s), rot=rot, scale=s)


def nusantara():
    b = Builder(3)
    n = Noise(11)
    hill = (-0.45, 0.75)
    step = 0.155

    def height(x, y):
        d = inside(x, y, [(-0.45, 0.65, 1.45), (0.95, 0.25, 1.15), (-1.35, -0.25, 0.85), (0.35, -0.75, 0.85)], n)
        h = shore(d)
        land = smooth(d, 0.22, 0.6)
        h = h + land * 0.06
        q = np.clip(1.5 - np.hypot((x - hill[0]) * 0.95, (y - hill[1]) * 1.12) + (n(x, y, 1.0, 3) - 0.5) * 0.6, 0, None) * 1.02 * smooth(d, 0.25, 0.8)
        k = np.floor(q / step)
        fr = q / step - k
        t = k * step + step * smooth(fr, 0.62, 0.93)
        temple = smooth(1 - np.hypot((x - 1.05) / 0.72, (y - 0.42) / 0.55), 0.05, 0.25)
        h = h + t * (1 - temple)
        h = lerp(h, 0.34, temple * smooth(d, 0.1, 0.4))
        return h

    def paint(X, Y, Z, S):
        c = paint_ground(X, Y, Z, S, n, rock_at=1.6)
        q = np.clip(1.5 - np.hypot((X - hill[0]) * 0.95, (Y - hill[1]) * 1.12) + (n(X, Y, 1.0, 3) - 0.5) * 0.6, 0, None) * 1.02
        k = np.floor(q / step)
        fr = q / step - k
        on = smooth(q, step * 0.9, step * 1.1) * smooth(Z, 0.18, 0.22) * (1 - smooth(1 - np.hypot((X - 1.05) / 0.72, (Y - 0.42) / 0.55), 0.0, 0.1))
        kinds = np.stack([hexc(h) for h in ("#96d021", "#62b524", "#7fd8d0", "#c3dc2e", "#4aa326", "#90e0dc")])
        cell = (k * 7 + np.floor(np.arctan2(Y - hill[1], X - hill[0]) * 2.2 + k * 0.7)).astype(int) % len(kinds)
        field = kinds[cell]
        rows = 0.93 + 0.07 * np.sin(q / step * 40)
        field = field * rows[..., None]
        lip = mixc(np.broadcast_to(hexc("#3f8a2e"), c.shape), hexc("#8a6a3c"), smooth(n(X, Y, 5, 2), 0.45, 0.6) * 0.5)
        f = mixc(field, lip, smooth(fr, 0.56, 0.62))
        return mixc(c, f, on)

    Z = terrain(b, height, paint, 2.75, 200)
    b.taken = []
    keep = lambda x, y, r: b.taken.append((x, y, r))
    # Temple compound on its plateau.
    z = 0.335
    merutower(b, 1.12, 0.62, z, 7, 1.25)
    merutower(b, 0.76, 0.58, z, 5, 0.95)
    merutower(b, 1.44, 0.5, z, 3, 0.9)
    splitgate(b, 1.0, 0.06, z - 0.02, 0.95)
    for u in (-0.42, 0.42):
        b.add(box(0.44, 0.045, 0.1, 0.006), "#c8653f", at=(1.0 + u * 1.03, 0.07, z - 0.02))
        b.add(box(0.46, 0.065, 0.02, 0.004), "#d9c9b0", at=(1.0 + u * 1.03, 0.07, z + 0.075))
    for i in range(5):
        b.add(box(0.2 + i * 0.012, 0.055, 0.05, 0.004), "#d4c2a6", at=(1.0, -0.02 - i * 0.05, z - 0.07 - i * 0.045))
    keep(1.05, 0.4, 0.62)
    for u in (0.84, 1.16):  # temple umbrellas
        b.add(cyl(0.004, 0.004, 0.2, 5), "#8a5a34", at=(u, -0.02, z - 0.02))
        b.add(lathe([(0.05, 0), (0.04, 0.02), (0.003, 0.045)], 12), "#ffc93c", at=(u, -0.02, z + 0.17), angle=60)
        b.add(lathe([(0.052, 0), (0.05, 0.012)], 12), "#e5484d", at=(u, -0.02, z + 0.16), angle=60)
    # Village.
    gadang(b, -1.35, -0.42, b.H(-1.35, -0.42), 1.15, 0.28)
    gadang(b, -0.72, -0.62, b.H(-0.72, -0.62), 1.0, 0.05)
    keep(-1.35, -0.42, 0.34)
    keep(-0.72, -0.62, 0.3)
    for x, y, r in ((0.1, -0.78, -0.1), (0.5, -0.86, 0.1), (-0.15, -0.42, 0.0)):
        cottage(b, x, y, 0.25, 0.19, 0.12, r, "#e9c48d", "#c98f4a", roof_h=0.17, chimney=False)
        keep(x, y, 0.2)
    # Limestone karsts with green caps, out in the bay.
    for x, y, s in ((-2.2, -0.75, 0.85), (-2.42, -0.1, 1.15), (2.2, -0.42, 0.9), (2.35, 0.25, 1.2), (-2.05, 0.85, 0.7)):
        r = 0.19 * s
        v, f = lathe([(r * 0.8, -0.35), (r * 0.72, 0.02), (r * 0.98, 0.12 * s), (r * 0.92, 0.36 * s), (r * 0.74, 0.55 * s), (r * 0.4, 0.68 * s), (0.01, 0.72 * s)], 28)
        w = 1 + 0.16 * np.sin(np.arctan2(v[:, 1], v[:, 0]) * 3 + s * 9) + 0.1 * np.sin(v[:, 2] * 19 + np.arctan2(v[:, 1], v[:, 0]) * 5)
        v[:, 0] *= w
        v[:, 1] *= w
        b.add((v, f), "#b9a68c", at=(x, y, 0), angle=60, grad=(0.75, 1.15), mat=GROUND)
        for i in range(9):
            a = b.rnd.random() * 6.3
            q = r * 0.62 * b.rnd.random() ** 0.5
            bush(b, x + math.cos(a) * q, y + math.sin(a) * q, (1.1 + b.rnd.random() * 0.7) * s, z=(0.66 - q * 0.9) * s)
        for i in range(4):
            a = -math.pi / 2 + (b.rnd.random() - 0.5) * 2.6
            bush(b, x + math.cos(a) * r * 0.88, y + math.sin(a) * r * 0.88, 0.8 * s, z=(0.2 + b.rnd.random() * 0.25) * s)
    # Waterfront.
    jetty(b, -0.35, -1.25, -0.42, -2.0, 0.13)
    jetty(b, -0.62, -1.96, -0.2, -2.02, 0.12)
    for x, y in ((0.42, -1.3), (0.72, -1.24), (0.98, -1.1)):
        parasol(b, x, y, b.rnd.choice(["#ff6b57", "#ffb62e", "#25b7b0"]), 1.0, max(b.H(x, y), 0.03))
        keep(x, y, 0.1)
    for x, y, a, c in ((-0.72, -1.72, 0.5, "#e2553d"), (0.02, -1.85, -0.4, "#1f9fb5"), (0.7, -1.75, 0.2, "#f2b134")):
        rowboat(b, x, y, a, 1.0, c)
        for s in (-1, 1):  # outriggers
            p, q = local(x, y, a, -0.13, s * 0.12), local(x, y, a, 0.13, s * 0.12)
            b.add(tube([(*p, 0.012), (*q, 0.012)], 0.008, 5), "#fff3d8")
        for u in (-0.07, 0.07):
            p, q = local(x, y, a, u, -0.12), local(x, y, a, u, 0.12)
            b.add(tube([(*p, 0.02), (*local(x, y, a, u, 0), 0.055), (*q, 0.02)], 0.005, 4), "#c98f4a")
    scatter(b, 20, lambda x, y, h: palm(b, x, y, 0.85 + b.rnd.random() * 0.5, h), lambda x, y, h: 0.045 < h < 0.2 and b.slope(x, y) < 0.8 and not (-1.7 < x < 0.7 and -1.2 < y < -0.5), gap=0.13)
    scatter(b, 34, lambda x, y, h: tree(b, x, y, 0.8 + b.rnd.random() * 0.5, h), lambda x, y, h: 0.12 < h < 0.24 and y > -0.5, gap=0.1)
    scatter(b, 6, lambda x, y, h: palm(b, x, y, 0.7 + b.rnd.random() * 0.2, h), lambda x, y, h: h > 0.3 and x < 0.6 and y > 1.0, gap=0.25)
    scatter(b, 26, lambda x, y, h: bush(b, x, y, 0.8 + b.rnd.random() * 0.7, h), lambda x, y, h: 0.1 < h < 0.24, gap=0.05)
    for a in range(16):
        t = a / 16 * math.tau + b.rnd.random() * 0.3
        for d in np.arange(2.7, 0.5, -0.04):
            x, y = math.cos(t) * d, math.sin(t) * d
            if b.H(x, y) > -0.02:
                if b.rnd.random() < 0.6:
                    rock(b, x, y, 0.05 + b.rnd.random() * 0.06)
                break
    grass(b, 620, s=0.72)
    save(b, "nusantara", Z)


# ================================================================== 2. Volcano (Stranded Island)
def volcano():
    b = Builder(5)
    n = Noise(23)
    cx, cy, R = 0.05, 0.55, 1.45

    def height(x, y):
        d = inside(x, y, [(0.0, 0.45, 1.5), (-0.85, -0.45, 0.8), (0.9, -0.35, 0.75)], n, warp=0.4)
        h = shore(d) + smooth(d, 0.25, 0.7) * 0.1
        r = np.hypot(x - cx, y - cy)
        a = np.arctan2(y - cy, x - cx)
        gul = n.ridge(np.cos(a) * 2.2 + 5, np.sin(a) * 2.2 + r * 0.25, 1.3, 3)
        t = np.clip(1 - r / R, 0, 1)
        cone = 2.15 * t**1.55 * (1 - 0.24 * gul * smooth(t, 0.05, 0.4) * smooth(r, 0.32, 0.6)) * smooth(d, 0.1, 0.5)
        rim = 1.36 + 0.06 * np.sin(a * 3 + 1)
        cone = np.where(cone > rim, rim - (cone - rim) * 0.75, cone)
        return h + cone

    def paint(X, Y, Z, S):
        c = paint_ground(X, Y, Z, S, n, grass="#5b9e24", deep="#2f7420", rock="#8a7160", rock2="#5d4c46", rock_at=1.25)
        j = n(X, Y, 2.6, 4)
        basalt = mixc(np.broadcast_to(hexc("#6a5650"), c.shape), hexc("#40343a"), smooth(n.ridge(X, Y, 2.0, 4), 0.25, 0.6))
        c = mixc(c, basalt, smooth(Z + (j - 0.5) * 0.45, 0.5, 0.72))
        r = np.hypot(X - cx, Y - cy)
        c = mixc(c, hexc("#c0452a"), smooth(Z, 1.12, 1.3) * smooth(j, 0.42, 0.6) * 0.65)
        return mixc(c, hexc("#ff7a1a"), (1 - smooth(r, 0.18, 0.3)) * 0.9)

    Z = terrain(b, height, paint, 2.6, 150)
    b.taken = []
    keep = lambda x, y, r: b.taken.append((x, y, r))
    crater = min(b.H(cx + dx, cy + dy) for dx in (-0.05, 0, 0.05) for dy in (-0.05, 0, 0.05))
    b.add(lathe([(0.27, 0), (0.2, 0.012), (0.09, 0.02), (0.002, 0.022)], 20), "#ff6a10", at=(cx, cy, crater + 0.2), mat=GLOW, angle=180, grad=(0.6, 1.3))

    # Lava streams that follow the slope down the front.
    def lava(a0, length, w0):
        x, y = cx + math.cos(a0) * 0.37, cy + math.sin(a0) * 0.37
        vs, fs, cs, k, heading = [], [], [], 0, a0
        while k * 0.035 < length:
            e = 0.05
            gx = (b.H(x + e, y) - b.H(x - e, y)) / (2 * e)
            gy = (b.H(x, y + e) - b.H(x, y - e)) / (2 * e)
            want = math.atan2(-gy, -gx)
            heading += math.atan2(math.sin(want - heading), math.cos(want - heading)) * 0.25
            t = k * 0.035 / length
            w = w0 * (1 - t * 0.55) * (1 + 0.25 * math.sin(k * 0.9))
            for s, col in ((-1.25, "#5a120a"), (-0.7, "#e02f08"), (0, "#ff9a1a"), (0.7, "#e02f08"), (1.25, "#5a120a")):
                px, py = x - math.sin(heading) * w * s, y + math.cos(heading) * w * s
                vs.append((px, py, max(b.H(px, py), b.H(x, y) - 0.02) + (0.022 if abs(s) < 1 else 0.004)))
                cs.append(hexc(col) * (1.1 - t * 0.35))
            x += math.cos(heading) * 0.035
            y += math.sin(heading) * 0.035
            k += 1
        for i in range(k - 1):
            for m in range(4):
                p = i * 5 + m
                fs.append((p, p + 5, p + 6, p + 1))
        b.add((np.array(vs), fs), "#ffffff", mat=GLOW, angle=180, vary=0)
        b.parts[-1] = (*b.parts[-1][:2], np.array(cs), *b.parts[-1][3:])
        keep(x, y, 0.12)

    lava(-1.85, 1.0, 0.06)
    lava(-0.95, 0.72, 0.045)
    lava(-2.9, 0.6, 0.035)
    # The wreck: a ribbed hull leaning on the beach with a snapped mast and torn sail.
    wx, wy = 0.95, -1.08
    wz, wa = max(b.H(wx, wy), 0.02), 0.45
    seg = 10
    vs, fs = [], []
    for i in range(seg + 1):
        t = i / seg * 2 - 1
        w = 0.17 * (1 - abs(t + 0.1) ** 2.4 * 0.75) if t < 0.95 else 0.02
        lift = 0.12 * abs(t) ** 2.4
        prof = [(-w, 0.2), (-w * 0.92, 0.09), (-w * 0.45, 0.0), (0, -0.02), (w * 0.45, 0.0), (w * 0.92, 0.09), (w, 0.2)]
        for q, zz in prof:
            vs.append((t * 0.46, q, zz + lift))
    for i in range(seg):
        for m in range(6):
            if i in (3, 4) and m in (0, 1) or (i == 7 and m == 0):
                continue  # the breach
            p = i * 7 + m
            fs += [(p, p + 7, p + 8, p + 1), (p + 1, p + 8, p + 7, p)]
    v = np.array(vs)
    b.add((v, fs), "#94592f", at=(wx, wy, wz), rot=wa, tilt=(0.42, 0.06), angle=25, grad=(0.75, 1.15), vary=0.05)
    for i in range(1, seg, 1):
        ring = [np.array(vs[i * 7 + m]) for m in range(7)]
        v, f = tube(ring, 0.011, 5)
        b.add((v, f), "#6b3d20", at=(wx, wy, wz), rot=wa, tilt=(0.42, 0.06))
    mast = np.array([(0.02, 0.0, 0.05), (0.02, 0.0, 0.35), (0.05, 0.0, 0.62)])
    b.add(tube(mast, [0.017, 0.015, 0.012], 6), "#7d4a28", at=(wx, wy, wz), rot=wa, tilt=(0.42, 0.06))
    v = np.array([(-0.16, 0.0, 0.52), (0.2, 0.0, 0.55), (0.17, 0.03, 0.36), (0.04, 0.05, 0.22), (-0.02, 0.045, 0.32), (-0.13, 0.03, 0.26)], float)
    b.add((v, [(0, 1, 2, 3, 4, 5), (5, 4, 3, 2, 1, 0)]), "#fff4dc", at=(wx, wy, wz), rot=wa, tilt=(0.42, 0.06), sway=[0.05, 0.05, 0.4, 0.7, 0.5, 0.7])
    keep(wx, wy, 0.42)
    # Castaway camp: palm-thatch tent, fire, signal stones and a raft.
    tz = b.H(-0.62, -0.95)
    b.add(gable(0.24, 0.26, 0.2, 0.02), "#cf9f4a", at=(-0.62, -0.95, tz + 0.01), rot=1.25, grad=(0.75, 1.15), mat=ROOF, sway="thatch")
    b.add(tube([(-0.62 - 0.05, -1.11, tz + 0.21), (-0.62 + 0.05, -0.79, tz + 0.21)], 0.01, 5), "#7d4a28")
    fz = b.H(-0.3, -1.1)
    for i in range(7):
        a = i / 7 * math.tau
        rock(b, -0.3 + math.cos(a) * 0.06, -1.1 + math.sin(a) * 0.06, 0.018, fz)
    for i in range(4):
        b.add(tube([(-0.3 + math.cos(i * 1.6) * 0.045, -1.1 + math.sin(i * 1.6) * 0.045, fz), (-0.3, -1.1, fz + 0.06)], 0.008, 5), "#5e3a1f")
    b.add(lathe([(0.022, 0), (0.028, 0.02), (0.012, 0.055), (0.001, 0.085)], 8), "#ffb02e", at=(-0.3, -1.1, fz + 0.01), mat=GLOW)
    keep(-0.5, -1.0, 0.36)
    for i in range(6):
        b.add(tube([(-1.35 + i * 0.045, -1.42, 0.02), (-1.35 + i * 0.045, -1.12, 0.02)], 0.021, 6), "#b98048", rot=0.0, vary=0.15)
    for y in (-1.36, -1.18):
        b.add(tube([(-1.38, y, 0.045), (-1.1, y, 0.045)], 0.007, 5), "#f2e2bd")
    for x, y in ((0.35, -1.22), (0.44, -1.12), (1.5, -0.75)):
        b.add(box(0.075, 0.075, 0.075, 0.006), "#c08a4e", at=(x, y, max(b.H(x, y), 0) - 0.005), rot=b.rnd.random() * 2)
        b.add(box(0.08, 0.08, 0.012, 0.002), "#7d4a28", at=(x, y, max(b.H(x, y), 0) + 0.027), rot=0)
    scatter(b, 22, lambda x, y, h: palm(b, x, y, 0.85 + b.rnd.random() * 0.55, h), lambda x, y, h: 0.05 < h < 0.26 and b.slope(x, y) < 0.9, gap=0.13)
    scatter(b, 70, lambda x, y, h: tree(b, x, y, 0.75 + b.rnd.random() * 0.55, h, ["#4d9632", "#3b8230", "#5aa838", "#2f7434"]), lambda x, y, h: 0.17 < h < 0.62 and b.slope(x, y) < 1.7, gap=0.085)
    scatter(b, 40, lambda x, y, h: bush(b, x, y, 0.9 + b.rnd.random() * 0.8, h, ["#4d9632", "#3b8230", "#76b53a"]), lambda x, y, h: 0.12 < h < 0.7, gap=0.05)
    scatter(b, 18, lambda x, y, h: rock(b, x, y, 0.045 + b.rnd.random() * 0.06, h, "#5a4a48"), lambda x, y, h: 0.5 < h < 1.2 or -0.05 < h < 0.03, gap=0.1)
    grass(b, 260, lambda x, y, h: h < 0.6, s=0.9)
    save(b, "volcano", Z)


# ================================================================== 3. Mediterranean cliff town
def mediterranean():
    b = Builder(7)
    n = Noise(31)

    def height(x, y):
        d = inside(x, y, [(0.0, 0.5, 1.6), (-1.0, 0.1, 0.95), (1.05, 0.1, 0.9)], n, warp=0.3)
        h = shore(d, beach=0.16, top=0.06)
        j = (n(x, y, 1.1, 3) - 0.5) * 0.28
        q = (y + 0.72 + j) * smooth(d, 0.02, 0.2)
        for y0, up in ((0.0, 0.2), (0.38, 0.24), (0.76, 0.26), (1.14, 0.26)):
            h = h + up * smooth(q, y0, y0 + 0.07) * smooth(d, 0.06, 0.18)
        return h + smooth(d, 0.4, 1.2) * 0.05

    def paint(X, Y, Z, S):
        c = paint_ground(X, Y, Z, S, n, grass="#86b32c", deep="#5a8f28", rock="#ddb985", rock2="#b98a5e", rock_at=1.0)
        path = smooth(np.abs(n(X, Y, 1.4, 2) - 0.5), 0.0, 0.05)
        return mixc(hexc("#efd9b0") + 0 * c, c, np.maximum(path, 1 - smooth(Z, 0.15, 0.2)))

    Z = terrain(b, height, paint, 2.75, 160)
    b.taken = []
    keep = lambda x, y, r: b.taken.append((x, y, r))
    r = b.rnd
    # Church with a blue dome and a bell tower at the top of town.
    x, y = 0.1, 0.72
    z = b.H(x, y) - 0.01
    b.add(box(0.46, 0.34, 0.24, 0.012), "#fffaf0", at=(x, y, z))
    b.add(cyl(0.155, 0.155, 0.07, 20), "#fffaf0", at=(x, y, z + 0.235))
    b.add(cyl(0.165, 0.165, 0.05, 8), "#fffaf0", at=(x, y, z + 0.275))
    b.add(dome(0.165, 8, 7, 1.18), "#cf5f36", at=(x, y, z + 0.32), mat=ROOF, angle=30, vary=0, grad=(0.9, 1.1))
    for i in range(8):  # marble ribs of the octagonal dome
        a = i * math.pi / 4
        pts = [(x + math.cos(a) * 0.168 * math.cos(q), y + math.sin(a) * 0.168 * math.cos(q), z + 0.32 + 0.197 * math.sin(q)) for q in np.linspace(0, 1.45, 7)]
        b.add(tube(pts, 0.007, 4), "#fff6e6", ao=False)
    b.add(lathe([(0.03, 0), (0.03, 0.05), (0.036, 0.055), (0.001, 0.1)], 8), "#fffaf0", at=(x, y, z + 0.505))
    b.add(box(0.008, 0.008, 0.06, 0.001), "#ffc93c", at=(x, y, z + 0.6), mat=GOLD)
    b.add(box(0.034, 0.008, 0.008, 0.001), "#ffc93c", at=(x, y, z + 0.628), mat=GOLD)
    for u in (-0.15, 0.15):
        window(b, x + u, y, z + 0.08, 0.05, 0.1, -math.pi / 2, 0.174, "#4d6f86")
    b.add(cyl(0.05, 0.05, 0.012, 16), "#7a4a2a", at=(x, y - 0.168, z + 0.06), tilt=None)
    b.add(box(0.075, 0.02, 0.13, 0.004), "#7a4527", at=(x, y - 0.172, z))
    for zz in (0.05, 0.12, 0.19):  # green marble bands
        b.add(box(0.466, 0.346, 0.014, 0.001), "#5f8a72", at=(x, y, z + zz), vary=0, ao=False)
    tx, ty = x + 0.36, y + 0.02
    b.add(box(0.13, 0.13, 0.46, 0.008), "#fffaf0", at=(tx, ty, z))
    for a in range(4):
        window(b, tx, ty, z + 0.33, 0.05, 0.075, a * math.pi / 2, 0.066, "#7a5a3a", "#f1e3c8")
    b.add(box(0.15, 0.15, 0.02, 0.004), "#e8d5b5", at=(tx, ty, z + 0.455))
    b.add(roof(0.16, 0.16, 0.13, top=0.004), "#cf5f36", at=(tx, ty, z + 0.472), mat=ROOF)
    keep(x, y, 0.32)
    keep(tx, ty, 0.14)
    # Amphitheatre ruin: two arcaded rings with a broken side.
    ax, ay = 1.06, 0.5
    az = b.H(ax, ay) - 0.02
    for ring, (rad, floors) in enumerate(((0.36, 3), (0.27, 2))):
        m = 22
        for i in range(m):
            t = i / m * math.tau
            top = floors - (1 if 0.3 < (t / math.tau) < 0.55 else 0) - (1 if ring == 0 and 0.38 < t / math.tau < 0.5 else 0)
            for fl in range(top):
                p = (ax + math.cos(t) * rad, ay + math.sin(t) * rad * 0.9)
                b.add(box(0.03, 0.045, 0.085, 0.003), "#ecd2a4", at=(*p, az + fl * 0.105), rot=t + math.pi / 2, vary=0.08)
                t2 = t + math.tau / m / 2
                q = (ax + math.cos(t2) * rad, ay + math.sin(t2) * rad * 0.9)
                b.add(box(math.tau / m * rad * 1.04, 0.052, 0.026, 0.002), "#f7e2ba", at=(*q, az + 0.082 + fl * 0.105), rot=t2 + math.pi / 2, vary=0.06)
    b.add(cyl(0.2, 0.2, 0.012, 20), "#e6c78d", at=(ax, ay, az + 0.03))
    keep(ax, ay, 0.46)
    # Stacked houses along the terraces.
    walls = ["#fff6e6", "#ffd9a8", "#ffb48a", "#ffe9b8", "#f9c7b6", "#fffaf0", "#ffcf7a", "#f7a488"]
    tiles = ["#e07a4a", "#d9653c", "#e88f55", "#cf5d3a"]
    for y0, xs in ((-0.46, np.arange(-1.45, 1.6, 0.245)), (-0.1, np.arange(-1.35, 1.65, 0.25)), (0.28, np.arange(-0.6, 1.6, 0.25))):
        for x in xs:
            x += (r.random() - 0.5) * 0.06
            y = y0 + (r.random() - 0.5) * 0.06
            if any(math.hypot(x - p[0], y - p[1]) < p[2] + 0.1 for p in b.taken) or b.H(x, y) < 0.09:
                continue
            if r.random() < 0.08:
                cypress(b, x, y, 0.9 + r.random() * 0.3)
                keep(x, y, 0.06)
                continue
            w, fl = 0.2 + r.random() * 0.06, r.choice([1, 2, 2, 3])
            if r.random() < 0.3:  # flat-roofed cube with a pergola
                z = b.H(x, y) - 0.02
                wall = r.choice(["#f6c9a0", "#f3b38c", "#f7d98f", "#eda48c"])
                b.add(box(w, 0.2, 0.15 * fl + 0.04, 0.01), wall, at=(x, y, z))
                b.add(roof(w + 0.05, 0.25, 0.06, top=0.01), r.choice(tiles), at=(x, y, z + 0.15 * fl + 0.035), mat=ROOF)
                for k in range(fl):
                    for u in (-0.27, 0.27):
                        window(b, x + u * w, y, z + 0.07 + k * 0.15, 0.042, 0.06, -math.pi / 2, 0.101, "#4d6f86", "#5d8a5c")
                b.add(box(w * 0.8, 0.1, 0.012, 0.002), r.choice(["#ff7d63", "#35b7c0", "#ffc14a"]), at=(x, y - 0.13, z + 0.13), tilt=(0.35, 0))
            else:
                cottage(b, x, y, w, 0.2, 0.135, (r.random() - 0.5) * 0.16, r.choice(walls), r.choice(tiles), floors=fl, roof_h=0.085, chimney=r.random() < 0.5)
            keep(x, y, 0.12)
    # Harbour: stone quay, breakwater, lighthouse, moored boats.
    b.add(box(1.7, 0.16, 0.5, 0.015), "#d8c4a2", at=(0.05, -1.0, -0.4))
    b.add(box(1.72, 0.03, 0.03, 0.006), "#f3e2c6", at=(0.05, -1.08, 0.085))
    for i in range(9):
        x = -0.72 + i * 0.19
        b.add(cyl(0.014, 0.011, 0.04, 8), "#5b4a3d", at=(x, -1.05, 0.1))
    for i in range(12):
        t = i / 11
        rock(b, -1.0 - t * 0.75, -1.05 - 0.55 * math.sin(t * 1.7), 0.12 + r.random() * 0.05, -0.02, "#c9b292", 0.8)
    lighthouse(b, -1.83, -1.6, 0.09, 1.15)
    for i, (x, c) in enumerate(((-0.6, "#e2553d"), (-0.3, "#2f9fd0"), (0.0, "#f2b134"), (0.3, "#3aa76d"), (0.6, "#e2553d"))):
        rowboat(b, x, -1.3 - r.random() * 0.05, math.pi / 2 + (r.random() - 0.5) * 0.3, 0.95, c)
    for x in (1.75, 1.5, 1.25):
        yy = next((q for q in np.arange(-1.6, 0.6, 0.03) if b.H(x, q) > 0.035), None)
        if yy is not None:
            parasol(b, x, yy + 0.05, r.choice(["#2f9fd0", "#ff6b57", "#ffb62e"]))
            keep(x, yy, 0.1)
    scatter(b, 26, lambda x, y, h: cypress(b, x, y, 0.8 + r.random() * 0.5, h), lambda x, y, h: h > 0.4 and b.slope(x, y) < 0.7, gap=0.08)
    scatter(b, 26, lambda x, y, h: tree(b, x, y, 0.7 + r.random() * 0.4, h, ["#7fa33c", "#6a963a", "#94b548"]), lambda x, y, h: h > 0.22 and b.slope(x, y) < 0.8, gap=0.08)
    scatter(b, 46, lambda x, y, h: bush(b, x, y, 0.6 + r.random() * 0.5, h, ["#7fa33c", "#e05c8a", "#b04fc0", "#94b548", "#f28ab0"]), lambda x, y, h: h > 0.12, gap=0.035)
    grass(b, 260, colors=["#8fae3c", "#a9b84a", "#7a9c3a"])
    save(b, "mediterranean", Z)


# ================================================================== 4. Alpine Europe
def castle(b, x, y, z, s=1.0):
    W, R = "#e9ddc8", "#a8523a"

    def tower(u, v, r, h, rh, n=14):
        p = (x + u * s, y + v * s, z)
        b.add(lathe([(r * 1.12, -0.15), (r, 0.03), (r, h), (r * 1.22, h + 0.025), (r * 1.22, h + 0.06)], n), W, at=p, scale=s, angle=35)
        b.add(lathe([(r * 1.36, 0), (r * 0.62, rh * 0.45), (0.002, rh)], n), R, at=(p[0], p[1], z + (h + 0.055) * s), scale=s, angle=50, grad=(0.8, 1.25), vary=0.03)
        b.add(cyl(0.004, 0.002, 0.06, 4), "#ffc93c", at=(p[0], p[1], z + (h + rh + 0.04) * s), scale=s, mat=GOLD)
        for k in range(int(h / 0.13)):
            window(b, p[0], p[1], z + (0.09 + k * 0.13) * s, 0.02 * s, 0.045 * s, -math.pi / 2 + (k % 2 - 0.5) * 0.7, r * 1.0 * s, "#ffcf5a", "#d9c9b0")

    def hall(u, v, w, d, h, rh):
        p = (x + u * s, y + v * s, z)
        b.add(box(w, d, h, 0.006), W, at=p, scale=s)
        b.add(prism(w * 0.98, d, rh), W, at=(p[0], p[1], z + h * s), scale=s)
        b.add(gable(w + 0.03, d + 0.05, rh + 0.015, 0.018), R, at=(p[0], p[1], z + (h - 0.005) * s), scale=s, grad=(0.85, 1.2), mat=ROOF)
        for i in range(int(w / 0.07)):
            for k in range(int(h / 0.12)):
                window(b, p[0] + (i * 0.07 - (int(w / 0.07) - 1) * 0.035) * s, p[1], z + (0.06 + k * 0.12) * s, 0.02 * s, 0.045 * s, -math.pi / 2, d / 2 * s, "#ffcf5a", "#d9c9b0")

    hall(0, 0, 0.4, 0.18, 0.32, 0.13)
    hall(-0.24, -0.08, 0.2, 0.16, 0.2, 0.1)
    b.add(box(0.62, 0.02, 0.13, 0.004), W, at=(x + 0.02 * s, y - 0.2 * s, z - 0.02), scale=s)
    for i in range(12):
        b.add(box(0.026, 0.026, 0.024, 0.002), W, at=(x + (0.02 - 0.29 + i * 0.053) * s, y - 0.2 * s, z + 0.1 * s), scale=s)
    b.add(box(0.075, 0.03, 0.1, 0.004), "#7d4a28", at=(x + 0.02 * s, y - 0.21 * s, z - 0.02), scale=s)
    tower(0.24, 0.05, 0.062, 0.62, 0.24)
    tower(-0.12, 0.09, 0.05, 0.5, 0.2)
    tower(0.1, -0.1, 0.045, 0.38, 0.17)
    tower(-0.35, -0.12, 0.05, 0.28, 0.16)
    tower(-0.29, -0.2, 0.034, 0.16, 0.11)
    tower(0.33, -0.2, 0.04, 0.18, 0.12)


CABLE = {}


def station(b, x, y, z, rot, s=1.0):
    """Cable car station: an open concrete bay under a timber roof."""
    b.add(box(0.24, 0.2, 0.05, 0.006), "#b8b2a8", at=(x, y, z), rot=rot, scale=s)
    for u in (-0.1, 0.1):
        for v in (-0.08, 0.08):
            b.add(box(0.022, 0.022, 0.24, 0.002), "#7a5233", at=(*local(x, y, rot, u * s, v * s), z + 0.04 * s), rot=rot, scale=s)
    b.add(gable(0.3, 0.27, 0.09, 0.02), "#8a4b34", at=(x, y, z + 0.27 * s), rot=rot, scale=s, mat=ROOF)
    b.add(cyl(0.05, 0.05, 0.02, 14), "#d8432f", at=(x, y, z + 0.2 * s), scale=s)


def cow(b, x, y, z, rot, s=1.0):
    at = lambda u, v, w: (*local(x, y, rot, u * s, v * s), z + w * s)
    b.add(box(0.075, 0.034, 0.036, 0.008), "#fbf6ec", at=at(0, 0, 0.03), rot=rot, scale=s, ao=False)
    for u, v in ((-0.015, 0.0), (0.022, 0.0)):
        b.add(box(0.022, 0.0365, 0.024, 0.005), "#7a4a30", at=at(u, v, 0.043), rot=rot, scale=s, ao=False)
    b.add(box(0.026, 0.02, 0.024, 0.005), "#7a4a30", at=at(0.05, 0, 0.052), rot=rot, scale=s, ao=False)
    b.add(box(0.012, 0.016, 0.013, 0.003), "#f3c4b4", at=at(0.066, 0, 0.05), rot=rot, scale=s, ao=False)
    for u in (-0.028, 0.028):
        for v in (-0.011, 0.011):
            b.add(box(0.008, 0.008, 0.034, 0.001), "#efe6d6", at=at(u, v, 0), rot=rot, scale=s, ao=False)


def chalet(b, x, y, rot=0.0, s=1.0):
    """Swiss chalet: stone base, dark timber upper floor, broad shallow roof, balcony with red geraniums."""
    z = min(b.H(*local(x, y, rot, u, v)) for u in (-0.13, 0.13) for v in (-0.11, 0.11)) - 0.01
    p = lambda u, v: local(x, y, rot, u * s, v * s)
    wood = b.rnd.choice(["#8a5630", "#9a6238", "#7a4a2a"])
    b.add(box(0.25, 0.21, 0.1, 0.006), "#f4ecdd", at=(x, y, z), rot=rot, scale=s)
    b.add(box(0.27, 0.225, 0.11, 0.004), wood, at=(x, y, z + 0.1 * s), rot=rot, scale=s)
    # The gable faces the valley.
    b.add(prism(0.225, 0.265, 0.085), wood, at=(x, y, z + 0.21 * s), rot=rot + math.pi / 2, scale=s)
    b.add(gable(0.35, 0.37, 0.115, 0.024), "#6d5145", at=(x, y, z + 0.192 * s), rot=rot + math.pi / 2, scale=s, mat=ROOF, angle=25, grad=(0.85, 1.15))
    b.add(box(0.29, 0.045, 0.012, 0.002), "#6b4224", at=(*p(0, -0.135), z + 0.105 * s), rot=rot, scale=s)
    b.add(box(0.29, 0.008, 0.032, 0.001), "#a8703f", at=(*p(0, -0.156), z + 0.112 * s), rot=rot, scale=s)
    for i in range(9):
        b.add(ico(0.0105, 0), "#e8333f" if i % 3 else "#ff86a8", at=(*p(-0.12 + i * 0.03, -0.16), z + 0.15 * s), scale=s, angle=180, ao=False)
    for u in (-0.08, 0, 0.08):
        window(b, *p(u, 0), z + 0.145 * s, 0.036 * s, 0.045 * s, rot - math.pi / 2, 0.114 * s, "#5f93b5")
        for k in (-1, 1):
            b.add(box(0.011, 0.01, 0.05, 0.001), "#2f7d4f", at=(*p(u + k * 0.03, -0.118), z + 0.142 * s), rot=rot, scale=s, ao=False)
    for u in (-0.075, 0.075):
        window(b, *p(u, 0), z + 0.035 * s, 0.036 * s, 0.04 * s, rot - math.pi / 2, 0.107 * s, "#5f93b5")
    b.add(box(0.04, 0.012, 0.068, 0.002), "#5b3820", at=(*p(0, -0.106), z), rot=rot, scale=s)
    b.add(box(0.034, 0.034, 0.08, 0.003), "#b9aea2", at=(*p(0.07, 0.04), z + 0.265 * s), rot=rot, scale=s)


def alpine():
    b = Builder(9)
    n = Noise(47)
    peaks = [(-0.55, 1.05, 1.15, 1.75), (0.35, 1.25, 1.05, 1.45), (-1.35, 0.75, 0.8, 1.05), (1.15, 1.05, 0.7, 0.85)]

    def height(x, y):
        d = inside(x, y, [(0.0, 0.6, 1.65), (-1.1, 0.1, 0.95), (1.1, 0.1, 1.0), (0.0, -0.55, 0.85)], n, warp=0.3)
        h = shore(d, beach=0.18) + smooth(d, 0.16, 0.5) * 0.11
        m = 0
        for px, py, r, top in peaks:
            q = np.clip(1 - np.hypot(x - px, (y - py) * 1.1) / r, 0, 1)
            m = np.maximum(m, top * q**1.15)
        rg = n.ridge(x, y, 1.15, 5)
        m = m * (0.62 + 0.62 * rg)
        crag = smooth(1 - np.hypot((x - 0.78) / 0.62, (y + 0.22) / 0.46), 0.1, 0.55) * 0.3
        h = h + np.maximum(m * smooth(d, 0.12, 0.6), crag)
        river = np.abs(x + 0.02 - 0.1 * np.sin(y * 3)) / 0.085
        h = h - 0.07 * (1 - smooth(river, 0.6, 1.2)) * (1 - smooth(y, 0.2, 0.45)) * smooth(d, -0.1, 0.2)
        return h

    def paint(X, Y, Z, S):
        c = paint_ground(X, Y, Z, S, n, grass="#6fc02c", deep="#3f9a28", rock="#a7a3a6", rock2="#7f7c86", rock_at=1.35)
        j = n(X, Y, 2.4, 4)
        gray = mixc(np.broadcast_to(hexc("#a9a4a8"), c.shape), hexc("#77747f"), smooth(n.ridge(X, Y, 2.4, 4), 0.2, 0.6))
        c = mixc(c, gray, smooth(Z + (j - 0.5) * 0.25, 0.5, 0.66) * smooth(Y, 0.45, 0.65))
        snow = smooth(Z + (j - 0.5) * 0.55 - S * 0.1, 0.72, 0.8)
        c = mixc(c, mixc(np.broadcast_to(hexc("#ffffff"), c.shape), hexc("#d3e6ff"), smooth(j, 0.5, 0.75)), snow)
        river = np.abs(X + 0.02 - 0.1 * np.sin(Y * 3)) / 0.085
        return mixc(c, hexc("#5fc6e8"), (1 - smooth(river, 0.7, 1.0)) * (1 - smooth(Y, 0.2, 0.4)))

    Z = terrain(b, height, paint, 2.75, 165)
    b.taken = []
    keep = lambda x, y, r: b.taken.append((x, y, r))
    r = b.rnd
    # River surface and the waterfall that feeds it (animated at runtime as "falls").
    vs, fs = [], []
    mouth = next(q for q in np.arange(-1.9, 0, 0.02) if b.H(-0.02 + 0.1 * math.sin(q * 3), q) > -0.1)
    ys = np.linspace(mouth, 0.42, 30)
    for y in ys:
        cxr = -0.02 + 0.1 * math.sin(y * 3)
        for u in (-0.08, 0, 0.08):
            vs.append((cxr + u, y, b.H(cxr, y) + 0.035))
    for i in range(len(ys) - 1):
        for m in (0, 1):
            p = i * 3 + m
            fs.append((p, p + 1, p + 4, p + 3))
    b.add((np.array(vs), fs), "#58c8ee", mat=GLOSS, angle=180, vary=0, ao=False)
    top = None
    for y in np.arange(0.42, 1.0, 0.02):
        if b.H(0.07, y) > 0.62:
            top = y
            break
    top = top or 0.85
    vs, fs = [], []
    ys = np.linspace(top, 0.4, 10)
    for i, y in enumerate(ys):
        for u in (-0.05, 0, 0.05):
            vs.append((0.06 + u * (1 + i * 0.05), y - 0.02, b.H(0.06, y) + 0.05 + (0.012 if u == 0 else 0)))
    for i in range(len(ys) - 1):
        for m in (0, 1):
            p = i * 3 + m
            fs += [(p + 3, p + 4, p + 1, p)]
    b.add((np.array(vs), fs), "#dff6ff", mat=GLOW, angle=180, vary=0, ao=False)
    b.add(ico(0.08, 1, 0.2, 3, 0.4), "#ffffff", at=(0.05, 0.38, b.H(0.05, 0.38) + 0.03), angle=180)
    keep(0.0, 0.1, 0.1)
    for yy in np.arange(-1.6, 0.45, 0.16):
        keep(-0.02 + 0.1 * math.sin(yy * 3), yy, 0.1)
    castle(b, 0.8, -0.2, b.H(0.8, -0.2) - 0.02, 0.98)
    keep(0.8, -0.22, 0.46)
    # Cable car up to the col (cabins move at runtime).
    lo, hi = (-1.3, -0.35), (-0.72, 0.62)
    zl, zh = b.H(*lo), b.H(*hi)
    station(b, *lo, zl - 0.01, 0.5)
    station(b, *hi, zh - 0.02, 0.5, 0.8)
    b.pivot("cable", (0, 0, 0))
    pa, pb = np.array([*lo, zl + 0.24]), np.array([*hi, zh + 0.2])
    for off in (-0.03, 0.03):
        pts = [pa + (pb - pa) * q + np.array([off, 0, -0.1 * math.sin(math.pi * q)]) for q in np.linspace(0, 1, 9)]
        b.add(tube([tuple(p) for p in pts], 0.004, 4), "#3b4048", ao=False)
    CABLE["alpine"] = (pa.tolist(), pb.tolist())
    keep(*lo, 0.2)
    keep(*hi, 0.16)
    for q in np.linspace(0.1, 0.9, 7):
        keep(*(np.array(lo) + (np.array(hi) - np.array(lo)) * q), 0.07)
    # Cows on the alp.
    for x, y, a in ((-0.75, -0.42, 0.4), (-0.55, -0.55, 2.2), (-0.95, -0.6, 1.1), (0.28, -0.55, 2.9), (0.34, -0.72, 0.2)):
        cow(b, x, y, b.H(x, y), a, 0.95)
        keep(x, y, 0.07)
    for x, y, a in ((-0.42, -0.9, 0.15), (-0.8, -0.95, 0.05), (1.42, -0.32, -0.25), (0.9, -0.86, -0.05), (0.45, -0.98, 0.1), (1.35, 0.15, -0.3), (-0.34, 0.08, 0.1), (-1.62, -0.28, 0.3)):
        if b.H(x, y) < 0.06:
            continue
        chalet(b, x, y, a, 1.0 + r.random() * 0.12)
        keep(x, y, 0.2)
    # Stone bridge over the river.
    bx, by = 0.0, -0.7
    for i in range(9):
        t = i / 8 * 2 - 1
        b.add(box(0.045, 0.13, 0.05, 0.004), "#cdbb9d", at=(bx + t * 0.16, by, 0.13 + 0.06 * (1 - t * t)), vary=0.08)
        for s in (-1, 1):
            b.add(box(0.047, 0.02, 0.035, 0.003), "#b7a48b", at=(bx + t * 0.16, by + s * 0.058, 0.175 + 0.06 * (1 - t * t)), vary=0.08)
    scatter(b, 74, lambda x, y, h: pine(b, x, y, 0.95 + r.random() * 0.6, h, snow=float(smooth(h, 0.4, 0.8))), lambda x, y, h: 0.24 < h < 0.72 and b.slope(x, y) < 2.0, gap=0.075)
    scatter(b, 30, lambda x, y, h: tree(b, x, y, 0.75 + r.random() * 0.4, h, ["#7cc23f", "#5fae3a", "#98cf46"]), lambda x, y, h: 0.13 < h < 0.24 and b.slope(x, y) < 0.7, gap=0.09)
    scatter(b, 26, lambda x, y, h: bush(b, x, y, 0.6 + r.random() * 0.5, h, ["#7cc23f", "#5fae3a", "#5fae3a"]), lambda x, y, h: 0.12 < h < 0.3, gap=0.04)
    # Alpine wildflowers: edelweiss, gentian, alpenrose.
    grass(b, 150, lambda x, y, h: h < 0.3, colors=["#ffffff", "#5b6fd8", "#e8608f", "#ffd84a"], s=0.62)
    jetty(b, -1.05, -1.0, -1.15, -1.5, 0.11)
    rowboat(b, -0.95, -1.45, 1.4, 1.0, "#2f9fd0")
    grass(b, 420, lambda x, y, h: h < 0.42)
    save(b, "alpine", Z)


# ================================================================== 5. Sky Harbour (Jet Travel)
def airliner(b, x, y, z, a, s=1.0, stripe="#2f7fd6", node="static"):
    prof = [(0.004, -0.36), (0.022, -0.32), (0.042, -0.22), (0.05, -0.1), (0.05, 0.16), (0.044, 0.24), (0.028, 0.3), (0.006, 0.325)]
    v, f = lathe(prof, 14)
    v = np.stack([v[:, 2], v[:, 1], v[:, 0]], 1)
    v[:, 2] += np.clip(-v[:, 0] - 0.14, 0, 1) * 0.12
    f = [q[::-1] for q in f]
    b.add((v, f), "#ffffff", at=(x, y, z + 0.085 * s), rot=a, scale=s, mat=GLOSS, node=node, angle=60, vary=0)
    # Window line and belly stripe as thin shells.
    for off, zz, h, col in ((0.049, 0.012, 0.012, "#2b3d5c"), (0.0495, -0.014, 0.014, stripe)):
        for sd in (-1, 1):
            p = local(x, y, a, 0.0, sd * off * s)
            b.add(box(0.42, 0.006, h, 0.001), col, at=(*p, z + (0.085 + zz - h / 2) * s), rot=a, scale=s, node=node, vary=0, ao=False)
    p = local(x, y, a, 0.262 * s, 0)
    b.add(box(0.04, 0.052, 0.018, 0.003), "#2b3d5c", at=(*p, z + 0.1 * s), rot=a, scale=s, mat=GLOSS, node=node, vary=0, ao=False)

    def wing(root, tip, x0, sweep, span, zz, th=0.009, col="#f4f7fb"):
        for sd in (-1, 1):
            pts = [(x0 + root / 2, 0.03 * sd, zz), (x0 - root / 2, 0.03 * sd, zz), (x0 - sweep - tip / 2, span * sd, zz + span * 0.12), (x0 - sweep + tip / 2, span * sd, zz + span * 0.12)]
            v = np.array(pts + [(q[0], q[1], q[2] + th) for q in pts], float)
            f = orient(v, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], v.mean(0))
            b.add((v, f), col, at=(x, y, z + 0.085 * s), rot=a, scale=s, node=node, vary=0, mat=GLOSS)

    wing(0.15, 0.05, 0.03, 0.15, 0.34, -0.03)
    wing(0.075, 0.035, -0.29, 0.06, 0.13, 0.03)
    v = np.array([(-0.2, -0.005, 0.045), (-0.33, -0.005, 0.045), (-0.37, -0.005, 0.19), (-0.31, -0.005, 0.19), (-0.2, 0.005, 0.045), (-0.33, 0.005, 0.045), (-0.37, 0.005, 0.19), (-0.31, 0.005, 0.19)], float)
    f = orient(v, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], v.mean(0))
    b.add((v, f), stripe, at=(x, y, z + 0.085 * s), rot=a, scale=s, node=node, vary=0, mat=GLOSS)
    for sd in (-1, 1):
        p = local(x, y, a, 0.04 * s, sd * 0.13 * s)
        v, f = lathe([(0.012, -0.045), (0.02, -0.02), (0.021, 0.035), (0.015, 0.04)], 10)
        v = np.stack([v[:, 2], v[:, 1], v[:, 0]], 1)
        b.add((v, [q[::-1] for q in f]), stripe, at=(*p, z + 0.052 * s), rot=a, scale=s, node=node, vary=0, mat=GLOSS)
    if node == "static":
        for u, w in ((0.22, 0), (-0.03, 0.05), (-0.03, -0.05)):
            p = local(x, y, a, u * s, w * s)
            b.add(cyl(0.012, 0.012, 0.05, 6), "#2b2f3a", at=(*p, z), scale=s)


# ================================================================== 6. Sakura
def pagoda(b, x, y, z, tiers=5, s=1.0):
    b.add(box(0.44, 0.44, 0.05, 0.006), "#cfc3b0", at=(x, y, z - 0.015), scale=s)
    b.add(box(0.36, 0.36, 0.03, 0.005), "#e8dcc6", at=(x, y, z + 0.03 * s), scale=s)
    zz = z + 0.055 * s
    for k in range(tiers):
        w = (0.25 - k * 0.026) * s
        h = 0.105 * s
        b.add(box(w, w, h, 0.003), "#fff6e8", at=(x, y, zz), vary=0)
        for u in (-0.5, -0.17, 0.17, 0.5):
            for face in range(4):
                a = face * math.pi / 2
                px, py = local(x, y, a, u * w, -w / 2)
                b.add(box(0.016 * s, 0.016 * s, h, 0.001), "#d63a2c", at=(px, py, zz), rot=a, vary=0, ao=False)
        for face in range(4):
            a = face * math.pi / 2
            px, py = local(x, y, a, 0, -w / 2 - 0.003 * s)
            b.add(box(w * 1.22, 0.022 * s, 0.012 * s, 0.001), "#d63a2c", at=(px, py, zz + 0.022 * s), rot=a, vary=0, ao=False)
        zz += h
        rw = w * 1.92
        b.add(roof(rw * 0.94, rw * 0.94, 0.015 * s, top=rw * 0.4), "#d63a2c", at=(x, y, zz - 0.012 * s), vary=0)
        b.add(roof(rw, rw, 0.085 * s, upturn=0.045 * s, curve=1.7, seg=8, top=w * 0.3), "#3d5a70", at=(x, y, zz), angle=32, grad=(0.85, 1.35), vary=0.03, mat=ROOF)
        zz += 0.052 * s
    b.add(cyl(0.008, 0.003, 0.24, 6), "#ffc93c", at=(x, y, zz + 0.02 * s), scale=s, mat=GOLD)
    for k in range(5):
        b.add(lathe([(0.026 - k * 0.003, 0), (0.026 - k * 0.003, 0.009)], 10), "#ffc93c", at=(x, y, zz + (0.075 + k * 0.026) * s), scale=s, mat=GOLD)


def torii(b, x, y, z, s=1.0, rot=0.0):
    red = "#e8432e"
    for u in (-0.17, 0.17):
        px, py = local(x, y, rot, u * s, 0)
        b.add(tube([(px, py, z - 0.35), (px + (-0.016 if u > 0 else 0.016) * s, py, z + 0.4 * s)], [0.026 * s, 0.02 * s], 10), red, vary=0)
        b.add(cyl(0.034, 0.03, 0.05, 10), "#3a3438", at=(px, py, z + 0.0), scale=s)
    b.add(box(0.46, 0.03, 0.032, 0.004), red, at=(x, y, z + 0.29 * s), rot=rot, scale=s, vary=0)
    b.add(box(0.035, 0.034, 0.07, 0.003), "#3a3438", at=(x, y, z + 0.32 * s), rot=rot, scale=s)
    for w, d, h, zz, col, lift in ((0.52, 0.046, 0.03, 0.385, red, 0.03), (0.58, 0.066, 0.022, 0.413, "#3a3438", 0.036)):
        vs = []
        for i in range(9):
            u = i / 8 * 2 - 1
            for q in (-d / 2, d / 2):
                for t in (0, h):
                    vs.append((u * w / 2, q, zz + t + lift * abs(u) ** 2.2))
        fs = []
        for i in range(8):
            q = i * 4
            fs += [(q, q + 4, q + 5, q + 1), (q + 2, q + 3, q + 7, q + 6), (q + 1, q + 5, q + 7, q + 3), (q, q + 2, q + 6, q + 4)]
        fs += [(0, 1, 3, 2), (32, 34, 35, 33)]
        b.add((np.array(vs), fs), col, at=(x, y, z), rot=rot, scale=s, vary=0)


def shiro(b, x, y, z, s=1.0):
    """White hilltop keep on a battered stone base."""
    b.add(roof(0.62, 0.5, 0.2, curve=0.8, top=0.21), "#a59a8d", at=(x, y, z - 0.03), scale=s, angle=30)
    zz = z + 0.16 * s
    for k, (w, d) in enumerate(((0.42, 0.32), (0.33, 0.25), (0.24, 0.18))):
        b.add(box(w, d, 0.12, 0.004), "#fffdf6", at=(x, y, zz), scale=s, vary=0)
        for i in range(4 - k):
            window(b, x + (i - (3 - k) / 2) * 0.08 * s, y, zz + 0.04 * s, 0.025 * s, 0.04 * s, -math.pi / 2, d / 2 * s, "#3a3f4d", "#e6dccb")
        zz += 0.115 * s
        b.add(roof(w * 1.42, d * 1.5, 0.085, upturn=0.03, curve=1.5, seg=8, top=w * 0.12), "#4f6b7d", at=(x, y, zz), scale=s, angle=32, grad=(0.85, 1.3), vary=0.02, mat=ROOF)
        if k < 2:
            b.add(gable(0.13, 0.14, 0.07, 0.012), "#4f6b7d", at=(x, y - d * 0.62 * s, zz + 0.012 * s), rot=math.pi / 2, scale=s, mat=ROOF)
            b.add(prism(0.11, 0.11, 0.055), "#fffdf6", at=(x, y - d * 0.6 * s, zz + 0.008 * s), rot=math.pi / 2, scale=s)
        zz += 0.05 * s
    for u in (-0.07, 0.07):
        b.add(cyl(0.01, 0.003, 0.05, 6), "#ffc93c", at=(x + u * s, y, zz + 0.022 * s), scale=s, mat=GOLD)


PINK = ["#ff86b8", "#ff6fa8", "#ffa3c8", "#fb5c9b", "#ffb8d4"]


def sakura():
    b = Builder(17)
    n = Noise(71)
    fx, fy, FR = -0.72, 0.85, 1.6

    def height(x, y):
        d = inside(x, y, [(-0.45, 0.65, 1.55), (0.95, 0.15, 1.05), (-1.15, -0.05, 0.9), (0.2, -0.6, 0.75)], n, warp=0.3)
        islet = 0.38 - np.hypot(x - 1.75, y + 1.05) + (n(x, y, 2, 2) - 0.5) * 0.12
        d = np.maximum(d, islet)
        h = shore(d, beach=0.2) + smooth(d, 0.16, 0.45) * 0.09
        rr = np.hypot(x - fx, y - fy)
        a = np.arctan2(y - fy, x - fx)
        t = np.clip(1 - rr / FR, 0, 1)
        rib = n.ridge(np.cos(a) * 2.5 + 3, np.sin(a) * 2.5, 1.2, 3)
        cone = 1.95 * t**1.7 * (1 - 0.13 * rib * smooth(t, 0.1, 0.5))
        cone = np.minimum(cone, 1.5 + 0.03 * np.sin(a * 3 + 1) + 0.02 * np.sin(a * 7))
        h = h + cone * smooth(d, 0.1, 0.6)
        keep = smooth(1 - np.hypot((x - 1.25) / 0.5, (y - 0.62) / 0.42), 0.1, 0.45) * 0.42
        return np.where(d > 0.05, np.maximum(h, keep * smooth(d, 0.0, 0.25) + 0.12 * smooth(d, 0.2, 0.4)), h)

    def paint(X, Y, Z, S):
        c = paint_ground(X, Y, Z, S, n, grass="#7fc02f", deep="#52a02c", rock="#a89a92", rock2="#81757a", rock_at=1.5)
        j = n(X, Y, 2.2, 4)
        a = np.arctan2(Y - fy, X - fx)
        rr = np.hypot(X - fx, Y - fy)
        on = 1 - smooth(rr, 1.15, 1.35)
        rib = n.ridge(np.cos(a) * 2.5 + 3, np.sin(a) * 2.5, 1.2, 3)
        fine = n(np.cos(a) * 9 + 3, np.sin(a) * 9 + rr * 0.6, 1.0, 4)
        slope = mixc(np.broadcast_to(hexc("#535f7d"), c.shape), hexc("#7f8aa3"), smooth(rib, 0.2, 0.6))
        slope = mixc(slope, hexc("#7d6d68"), smooth(fine, 0.5, 0.7) * 0.6)
        slope = mixc(hexc("#4f7340") + 0 * c, slope, smooth(Z + (fine - 0.5) * 0.35, 0.62, 0.86))
        c = mixc(c, slope, smooth(Z + (j - 0.5) * 0.2, 0.5, 0.75) * on)
        # Snow lies low in the ravines and wears thin on the ribs.
        line = Z + (fine - 0.5) * 0.75 + (rib - 0.4) * 0.5 + (j - 0.5) * 0.18
        snow = smooth(line, 0.94, 1.1) * on
        c = mixc(c, mixc(hexc("#ffffff") + 0 * c, hexc("#dbe6f7"), smooth(rib, 0.25, 0.6)), snow)
        petals = smooth(n(X + 5, Y, 1.6, 3), 0.55, 0.66) * smooth(Z, 0.13, 0.17) * (1 - smooth(Z, 0.3, 0.4))
        return mixc(c, hexc("#ffc4dc"), petals * 0.75)

    Z = terrain(b, height, paint, 2.75, 190)
    b.taken = []
    keep = lambda x, y, r: b.taken.append((x, y, r))
    r = b.rnd
    pagoda(b, 0.42, -0.28, b.H(0.42, -0.28), 5, 1.22)
    keep(0.42, -0.28, 0.33)
    shiro(b, 1.25, 0.62, b.H(1.25, 0.6) - 0.02, 1.1)
    keep(1.25, 0.6, 0.4)
    torii(b, -0.98, -1.5, 0.0, 1.35, 0.12)
    # Arched red bridge to the islet, with a small shrine and lanterns.
    x0, y0, x1, y1 = 1.2, -0.62, 1.62, -0.95
    L, a = math.hypot(x1 - x0, y1 - y0), math.atan2(y1 - y0, x1 - x0)
    for i in range(13):
        t = i / 12
        px, py = lerp(x0, x1, t), lerp(y0, y1, t)
        zz = 0.09 + 0.13 * math.sin(t * math.pi)
        b.add(box(L / 12 * 0.95, 0.13, 0.016, 0.002), "#c98f4a", at=(px, py, zz), rot=a, tilt=(0, -math.cos(t * math.pi) * 0.42))
        for s in (-1, 1):
            q = local(px, py, a, 0, s * 0.066)
            if i % 2 == 0:
                b.add(box(0.014, 0.014, 0.075, 0.002), "#e8432e", at=(*q, zz), rot=a, vary=0)
    for s in (-1, 1):
        b.add(tube([(*local(lerp(x0, x1, i / 12), lerp(y0, y1, i / 12), a, 0, s * 0.066), 0.165 + 0.13 * math.sin(i / 12 * math.pi)) for i in range(13)], 0.009, 5), "#e8432e", vary=0)
    zi = b.H(1.78, -1.05)
    b.add(box(0.15, 0.13, 0.11, 0.004), "#fff6e8", at=(1.78, -1.05, zi))
    b.add(roof(0.27, 0.25, 0.09, upturn=0.03, curve=1.6, seg=6, top=0.02), "#3d5a70", at=(1.78, -1.05, zi + 0.11), angle=32, mat=ROOF)
    b.add(box(0.05, 0.02, 0.08, 0.002), "#d63a2c", at=(1.78, -1.117, zi))
    keep(1.78, -1.05, 0.14)
    keep(1.2, -0.62, 0.12)
    # Tea houses.
    for x, y, a in ((-0.55, -0.62, 0.1), (-1.05, -0.35, 0.25), (-0.2, -0.95, -0.05), (0.85, -0.72, -0.15), (-1.5, 0.0, 0.4)):
        z = b.H(x, y)
        if z < 0.08:
            continue
        b.add(box(0.27, 0.2, 0.035, 0.004), "#a9713f", at=(x, y, z - 0.01), rot=a)
        b.add(box(0.21, 0.145, 0.1, 0.003), "#fff3dc", at=(x, y, z + 0.022), rot=a)
        for u in (-0.33, 0, 0.33):
            window(b, *local(x, y, a, u * 0.21, 0), z + 0.035, 0.045, 0.065, a - math.pi / 2, 0.073, "#ffe3a0", "#7a4a2b")
        b.add(roof(0.34, 0.27, 0.115, upturn=0.022, curve=1.4, seg=6, top=0.008), "#5b6f7c", at=(x, y, z + 0.12), rot=a, angle=32, grad=(0.85, 1.3), mat=ROOF)
        keep(x, y, 0.2)
    for x, y in ((-0.72, -1.05), (-1.15, -0.95), (0.1, -0.72), (0.7, -0.62), (1.55, -0.88)):
        z = max(b.H(x, y), 0.03)
        b.add(cyl(0.016, 0.012, 0.05, 6), "#b7aea3", at=(x, y, z - 0.005))
        b.add(box(0.034, 0.034, 0.028, 0.003), "#ffdf8a", at=(x, y, z + 0.043), mat=GLOW)
        b.add(roof(0.062, 0.062, 0.028, upturn=0.006, curve=1.4, top=0.006), "#9c938a", at=(x, y, z + 0.071))
        keep(x, y, 0.05)
    scatter(b, 62, lambda x, y, h: tree(b, x, y, 0.95 + r.random() * 0.55, h, PINK, "#6b4636"), lambda x, y, h: 0.13 < h < 0.42 and b.slope(x, y) < 1.3, gap=0.1)
    scatter(b, 46, lambda x, y, h: pine(b, x, y, 0.85 + r.random() * 0.4, h, ("#3f8f55", "#4a9c52", "#357d55")), lambda x, y, h: 0.25 < h < 0.62 and y > 0.1, gap=0.07)
    scatter(b, 34, lambda x, y, h: bush(b, x, y, 0.6 + r.random() * 0.5, h, PINK + ["#7cc23f", "#5fae3a"]), lambda x, y, h: 0.12 < h < 0.35, gap=0.04)
    for i in range(26):
        t = i / 26 * math.tau
        for d in np.arange(2.6, 0.5, -0.04):
            x, y = math.cos(t) * d, math.sin(t) * d
            if b.H(x, y) > -0.02:
                if r.random() < 0.6:
                    rock(b, x, y, 0.045 + r.random() * 0.05, None, "#9b9198")
                break
    jetty(b, -0.35, -1.2, -0.38, -1.72, 0.11, color="#a9713f")
    rowboat(b, -0.18, -1.62, 1.5, 1.0, "#e8432e")
    grass(b, 420, lambda x, y, h: h < 0.36)
    grass(b, 60, lambda x, y, h: h < 0.3, colors=["#ff9cc4", "#ffd1e2"], s=0.7)
    save(b, "sakura", Z)


# ================================================================== 7. Lagoon resort (filler for far waters and tall phones)
# ================================================================== Supporting islets, two per theme
def karst(b, x, y, s, color="#b9a68c", green=LEAF):
    r = 0.19 * s
    v, f = lathe([(r * 0.8, -0.35), (r * 0.72, 0.02), (r * 0.98, 0.12 * s), (r * 0.92, 0.36 * s), (r * 0.74, 0.55 * s), (r * 0.4, 0.68 * s), (0.01, 0.72 * s)], 28)
    w = 1 + 0.16 * np.sin(np.arctan2(v[:, 1], v[:, 0]) * 3 + s * 9) + 0.1 * np.sin(v[:, 2] * 19 / s + np.arctan2(v[:, 1], v[:, 0]) * 5)
    v[:, 0] *= w
    v[:, 1] *= w
    b.add((v, f), color, at=(x, y, 0), angle=60, grad=(0.75, 1.15), mat=GROUND)
    for i in range(int(12 * s)):
        a, q = b.rnd.random() * 6.3, r * 0.66 * b.rnd.random() ** 0.5
        bush(b, x + math.cos(a) * q, y + math.sin(a) * q, 0.9 + b.rnd.random() * 0.7, z=(0.66 * s - q * 0.9), colors=green)
    for i in range(int(6 * s)):
        a = -math.pi / 2 + (b.rnd.random() - 0.5) * 2.6
        bush(b, x + math.cos(a) * r * 0.88, y + math.sin(a) * r * 0.88, 0.8, z=(0.2 + b.rnd.random() * 0.25) * s, colors=green)


def islet(name, seed, lobes, dress, rise=0.1, paintkw={}, half=1.7, bump=None, tint=None):
    b = Builder(seed)
    n = Noise(seed * 7 + 1)

    def height(x, y):
        d = inside(x, y, lobes, n, warp=0.3)
        h = shore(d, beach=0.17) + smooth(d, 0.12, 0.4) * rise
        return bump(x, y, h, d, n) if bump else h

    def paint(X, Y, Z, S):
        c = paint_ground(X, Y, Z, S, n, **paintkw)
        return tint(X, Y, Z, S, n, c) if tint else c

    Z = terrain(b, height, paint, half, 105)
    b.taken = []
    dress(b, lambda x, y, r: b.taken.append((x, y, r)), b.rnd)
    save(b, name, Z)


def shoreline(b, count, color="#a08f7c", s=1.0):
    for i in range(count):
        t = i / count * math.tau + b.rnd.random() * 0.4
        for d in np.arange(1.65, 0.2, -0.03):
            x, y = math.cos(t) * d, math.sin(t) * d
            if b.H(x, y) > -0.03:
                rock(b, x, y, (0.045 + b.rnd.random() * 0.06) * s, color=color)
                break


def nusantara_a():
    def dress(b, keep, r):
        for x, y, s in ((-0.75, 0.55, 1.7), (-0.25, 0.85, 1.25), (0.95, 0.75, 1.0), (1.3, 0.15, 0.7), (-1.25, 0.1, 0.8)):
            karst(b, x, y, s)
            keep(x, y, 0.2 * s)
        jetty(b, 0.15, -0.3, 0.05, -1.05, 0.11)
        for x, y in ((-0.2, -0.75), (0.32, -0.8), (-0.2, -1.05), (0.32, -1.1)):
            b.add(box(0.27, 0.22, 0.02, 0.003), "#b5814f", at=(x, y, 0.09))
            for u in (-0.1, 0.1):
                for v in (-0.08, 0.08):
                    b.add(cyl(0.01, 0.01, 0.45, 5), "#7a5333", at=(x + u, y + v, -0.35))
            b.add(box(0.17, 0.14, 0.09, 0.004), "#e9c48d", at=(x, y, 0.108))
            b.add(roof(0.28, 0.25, 0.16, curve=1.25, seg=4, top=0.006), "#c98f4a", at=(x, y, 0.19), angle=35, grad=(0.75, 1.25), mat=ROOF, sway="thatch")
            window(b, x, y, 0.125, 0.05, 0.05, -math.pi / 2, 0.072)
        rowboat(b, 0.75, -0.75, 0.5, 1.0, "#1f9fb5")
        rowboat(b, -0.7, -0.8, -0.6, 1.0, "#e2553d")
        scatter(b, 14, lambda x, y, h: palm(b, x, y, 0.85 + r.random() * 0.5, h), lambda x, y, h: h > 0.05, gap=0.1)
        scatter(b, 26, lambda x, y, h: bush(b, x, y, 0.8 + r.random() * 0.6, h), lambda x, y, h: h > 0.09, gap=0.05)
        grass(b, 120, s=0.72)

    islet("nusantara_a", 31, [(0.0, 0.3, 0.72), (-0.55, 0.4, 0.55), (0.65, 0.3, 0.45)], dress)


def nusantara_b():
    def dress(b, keep, r):
        merutower(b, 0.05, 0.2, b.H(0.05, 0.2) - 0.01, 5, 1.1)
        splitgate(b, 0.05, -0.28, b.H(0.05, -0.28) - 0.02, 0.7)
        keep(0.05, 0.1, 0.32)
        karst(b, 0.75, 0.45, 0.95)
        karst(b, -0.8, 0.35, 0.7)
        scatter(b, 9, lambda x, y, h: palm(b, x, y, 0.9 + r.random() * 0.4, h), lambda x, y, h: h > 0.05, gap=0.1)
        scatter(b, 20, lambda x, y, h: bush(b, x, y, 0.8 + r.random() * 0.6, h), lambda x, y, h: h > 0.09, gap=0.05)
        shoreline(b, 9)
        grass(b, 90, s=0.72)

    islet("nusantara_b", 37, [(0.05, 0.1, 0.62), (0.3, 0.3, 0.4)], dress)


def sakura_petals(X, Y, Z, S, n, c):
    return mixc(c, hexc("#ffc4dc"), smooth(n(X + 5, Y, 1.6, 3), 0.48, 0.62) * smooth(Z, 0.1, 0.14) * 0.75)


def sakura_a():
    def dress(b, keep, r):
        torii(b, -0.35, -0.95, 0.0, 1.7, 0.12)
        pagoda(b, 0.45, 0.25, b.H(0.45, 0.25), 3, 1.05)
        keep(0.45, 0.25, 0.27)
        for x, y, a in ((-0.3, 0.05, 0.1), (-0.65, 0.35, 0.3)):
            z = b.H(x, y)
            b.add(box(0.27, 0.2, 0.035, 0.004), "#a9713f", at=(x, y, z - 0.01), rot=a)
            b.add(box(0.21, 0.145, 0.1, 0.003), "#fff3dc", at=(x, y, z + 0.022), rot=a)
            for u in (-0.33, 0, 0.33):
                window(b, *local(x, y, a, u * 0.21, 0), z + 0.035, 0.045, 0.065, a - math.pi / 2, 0.073, "#ffe3a0", "#7a4a2b")
            b.add(roof(0.34, 0.27, 0.115, upturn=0.022, curve=1.4, seg=6, top=0.008), "#5b6f7c", at=(x, y, z + 0.12), rot=a, angle=32, grad=(0.85, 1.3), mat=ROOF)
            keep(x, y, 0.2)
        for i in range(6):  # stepping stones out to the gate
            b.add(cyl(0.045, 0.05, 0.05, 9), "#a39c94", at=(-0.3 + 0.02 * math.sin(i * 2), -0.38 - i * 0.09, -0.02))
        scatter(b, 26, lambda x, y, h: tree(b, x, y, 0.95 + r.random() * 0.5, h, PINK, "#6a4636"), lambda x, y, h: h > 0.08, gap=0.11)
        scatter(b, 12, lambda x, y, h: pine(b, x, y, 0.75 + r.random() * 0.4, h), lambda x, y, h: h > 0.09 and y > 0.2, gap=0.07)
        shoreline(b, 13, "#8f8a88")
        grass(b, 110, s=0.72)

    islet("sakura_a", 41, [(0.1, 0.3, 0.85), (-0.55, 0.25, 0.55), (0.75, 0.15, 0.4)], dress, tint=sakura_petals)


def sakura_b():
    def dress(b, keep, r):
        for x, y, s in ((-0.45, 0.3, 0.26), (0.5, 0.35, 0.2), (0.75, -0.05, 0.13)):
            rock(b, x, y, s, color="#8f8a88", squash=1.15)
        z = b.H(0.05, 0.0)
        b.add(box(0.2, 0.17, 0.13, 0.004), "#fff6e8", at=(0.05, 0.0, z))
        b.add(roof(0.35, 0.32, 0.12, upturn=0.035, curve=1.6, seg=6, top=0.02), "#3d5a70", at=(0.05, 0.0, z + 0.13), angle=32, mat=ROOF)
        b.add(box(0.065, 0.02, 0.095, 0.002), "#d63a2c", at=(0.05, -0.086, z))
        keep(0.05, 0.0, 0.18)
        torii(b, 0.05, -0.42, max(b.H(0.05, -0.42), 0.0), 0.85, 0.0)
        keep(0.05, -0.42, 0.16)
        scatter(b, 12, lambda x, y, h: tree(b, x, y, 0.95 + r.random() * 0.5, h, PINK, "#6a4636"), lambda x, y, h: h > 0.07, gap=0.11)
        scatter(b, 6, lambda x, y, h: pine(b, x, y, 0.8 + r.random() * 0.4, h), lambda x, y, h: h > 0.07, gap=0.07)
        shoreline(b, 9, "#8f8a88")
        grass(b, 60, s=0.72)

    islet("sakura_b", 43, [(0.0, 0.1, 0.62), (0.35, 0.2, 0.35)], dress, tint=sakura_petals)


def stack(b, x, y, r, h, color, seed):
    """A sea stack: weathered, layered rock."""
    prof = [(r * 1.25, -0.4), (r * 1.05, 0.0), (r * 0.98, h * 0.25), (r * 0.84, h * 0.5), (r * 0.62, h * 0.75), (r * 0.3, h * 0.93), (0.01, h)]
    v, f = lathe(prof, 26)
    a = np.arctan2(v[:, 1], v[:, 0])
    w = 1 + 0.18 * np.sin(a * 3 + seed) + 0.08 * np.sin(a * 7 + seed * 2) + 0.07 * np.sin(v[:, 2] * 24 + a * 2)
    v[:, 0] *= w
    v[:, 1] *= w
    v[:, 0] += np.clip(v[:, 2], 0, 9) * 0.12 * math.sin(seed)
    b.add((v, f), color, at=(x, y, 0), angle=45, grad=(0.78, 1.15), mat=GROUND)


def mediterranean_a():
    def dress(b, keep, r):
        for x, y, s, h, q in ((0.85, 0.1, 0.24, 0.95, 1.0), (1.2, -0.35, 0.17, 0.6, 2.2)):  # faraglioni
            stack(b, x, y, s, h, "#cdb08a", q)
            keep(x, y, s)
            for i in range(5):
                bush(b, x + (r.random() - 0.5) * s * 0.7, y + (r.random() - 0.5) * s * 0.7, 0.8, z=h * 0.84, colors=["#7fa33c", "#6a963a"])
        walls = ["#ffd9a8", "#ffb48a", "#f9c7b6", "#ffcf7a", "#f7a488"]
        tiles = ["#e07a4a", "#d9653c", "#cf5d3a"]
        for x, y, a, fl in ((-0.45, 0.35, 0.1, 3), (-0.12, 0.42, -0.05, 2), (-0.75, 0.2, 0.25, 2), (-0.3, 0.02, 0.0, 2), (0.08, 0.1, -0.1, 1)):
            cottage(b, x, y, 0.24, 0.2, 0.135, a, r.choice(walls), r.choice(tiles), floors=fl, roof_h=0.085)
            keep(x, y, 0.15)
        jetty(b, -0.35, -0.35, -0.38, -0.95, 0.1)
        rowboat(b, -0.62, -0.75, 1.3, 1.0, "#2f9fd0")
        rowboat(b, -0.12, -0.8, 1.7, 1.0, "#f2b134")
        for x in (0.1, 0.32):
            y = next((q for q in np.arange(-1.2, 0.5, 0.03) if b.H(x, q) > 0.035), None)
            if y is not None:
                parasol(b, x, y + 0.04, r.choice(["#2f9fd0", "#ff6b57", "#ffb62e"]))
        scatter(b, 16, lambda x, y, h: cypress(b, x, y, 0.8 + r.random() * 0.5, h), lambda x, y, h: h > 0.09, gap=0.08)
        scatter(b, 14, lambda x, y, h: tree(b, x, y, 0.7 + r.random() * 0.4, h, ["#7fa33c", "#6a963a", "#94b548"]), lambda x, y, h: h > 0.09, gap=0.09)
        scatter(b, 20, lambda x, y, h: bush(b, x, y, 0.7 + r.random() * 0.5, h, ["#7fa33c", "#e05c8a", "#b04fc0"]), lambda x, y, h: h > 0.08, gap=0.04)
        shoreline(b, 10, "#c9b292")
        grass(b, 90, colors=["#8fae3c", "#a9b84a"], s=0.72)

    islet("mediterranean_a", 47, [(-0.3, 0.2, 0.8), (0.2, 0.2, 0.5)], dress, rise=0.16, paintkw=dict(grass="#86b32c", deep="#5a8f28", rock="#ddb985", rock2="#b98a5e"))


def mediterranean_b():
    def dress(b, keep, r):
        lighthouse(b, 0.05, 0.15, b.H(0.05, 0.15), 1.35)
        cottage(b, -0.28, 0.02, 0.24, 0.18, 0.13, 0.1, "#ffcf7a", "#d9653c", roof_h=0.085)
        keep(0.05, 0.15, 0.16)
        keep(-0.28, 0.02, 0.17)
        scatter(b, 7, lambda x, y, h: cypress(b, x, y, 0.8 + r.random() * 0.4, h), lambda x, y, h: h > 0.08, gap=0.08)
        scatter(b, 12, lambda x, y, h: bush(b, x, y, 0.7 + r.random() * 0.5, h, ["#7fa33c", "#e05c8a", "#94b548"]), lambda x, y, h: h > 0.07, gap=0.04)
        shoreline(b, 22, "#c9b292", 1.5)
        grass(b, 50, colors=["#8fae3c", "#a9b84a"], s=0.72)

    islet("mediterranean_b", 53, [(0.0, 0.1, 0.55)], dress, rise=0.12, paintkw=dict(grass="#86b32c", deep="#5a8f28", rock="#ddb985", rock2="#b98a5e", rock_at=0.7))


def alpine_a():
    def dress(b, keep, r):
        for x, y, a in ((-0.35, -0.05, 0.1), (0.2, 0.02, -0.1)):
            chalet(b, x, y, a, 1.1)
            keep(x, y, 0.22)
        for x, y, a in ((0.55, -0.1, 0.4), (0.62, 0.12, 2.0), (-0.05, -0.28, 1.0)):
            cow(b, x, y, b.H(x, y), a, 0.95)
            keep(x, y, 0.07)
        jetty(b, -0.05, -0.42, -0.1, -0.95, 0.1)
        rowboat(b, 0.12, -0.8, 1.5, 1.0, "#d8342b")
        scatter(b, 46, lambda x, y, h: pine(b, x, y, 0.95 + r.random() * 0.7, h, snow=0.0), lambda x, y, h: h > 0.1 and (y > 0.18 or abs(x) > 0.72), gap=0.075)
        scatter(b, 14, lambda x, y, h: bush(b, x, y, 0.7 + r.random() * 0.5, h, ["#7cc23f", "#5fae3a"]), lambda x, y, h: h > 0.09, gap=0.04)
        shoreline(b, 14, "#a7a3a6")
        grass(b, 130, s=0.72)
        grass(b, 80, colors=["#ffffff", "#5b6fd8", "#e8608f", "#ffd84a"], s=0.6)

    islet("alpine_a", 59, [(0.0, 0.25, 0.85), (-0.55, 0.2, 0.5), (0.6, 0.15, 0.5)], dress, rise=0.13, paintkw=dict(grass="#6fc02c", deep="#3f9a28", rock="#a7a3a6", rock2="#7f7c86"))


def alpine_b():
    def crag(x, y, h, d, n):
        q = np.clip(1 - np.hypot(x + 0.05, (y - 0.3) * 1.1) / 0.75, 0, 1)
        return h + 0.95 * q**1.2 * (0.6 + 0.6 * n.ridge(x, y, 1.6, 4)) * smooth(d, 0.05, 0.35)

    def gray(X, Y, Z, S, n, c):
        j = n(X, Y, 2.4, 4)
        c = mixc(c, mixc(np.broadcast_to(hexc("#a9a4a8"), c.shape), hexc("#77747f"), smooth(n.ridge(X, Y, 2.4, 4), 0.2, 0.6)), smooth(Z + (j - 0.5) * 0.25, 0.3, 0.42))
        return mixc(c, hexc("#ffffff"), smooth(Z + (j - 0.5) * 0.45 - S * 0.08, 0.5, 0.58))

    def dress(b, keep, r):
        scatter(b, 26, lambda x, y, h: pine(b, x, y, 0.9 + r.random() * 0.6, h), lambda x, y, h: 0.09 < h < 0.4 and b.slope(x, y) < 1.8, gap=0.075)
        shoreline(b, 12, "#a7a3a6")
        grass(b, 60, lambda x, y, h: h < 0.3, s=0.72)

    islet("alpine_b", 61, [(0.0, 0.2, 0.72)], dress, bump=crag, tint=gray, paintkw=dict(grass="#6fc02c", deep="#3f9a28", rock="#a7a3a6", rock2="#7f7c86"))


JUNGLE = ["#2f8232", "#3f9427", "#59a82a", "#256f35"]


def volcano_a():
    def dress(b, keep, r):
        for x, y, s, h, q in ((-0.75, 0.5, 0.26, 0.95, 0.7), (-0.35, 0.75, 0.2, 0.7, 2.0), (0.95, 0.45, 0.2, 0.6, 4.0)):
            stack(b, x, y, s, h, "#6d5a55", q)
            keep(x, y, s)
            for i in range(8):
                bush(b, x + (r.random() - 0.5) * s * 0.8, y + (r.random() - 0.5) * s * 0.8, 0.9, z=h * 0.82, colors=JUNGLE)
        # Castaway camp: a lean-to, a signal fire and a raft.
        z = b.H(0.15, -0.1)
        b.add(box(0.26, 0.2, 0.02, 0.003), "#a9713f", at=(0.15, -0.1, z + 0.03))
        for u in (-0.11, 0.11):
            for v in (-0.08, 0.08):
                b.add(cyl(0.01, 0.009, 0.2, 5), "#7a5333", at=(0.15 + u, -0.1 + v, z))
        b.add(roof(0.33, 0.27, 0.12, curve=1.2, seg=4, top=0.02), "#c99a4e", at=(0.15, -0.1, z + 0.19), angle=35, grad=(0.75, 1.25), mat=ROOF, sway="thatch")
        keep(0.15, -0.1, 0.2)
        fx, fy = 0.5, -0.28
        z = max(b.H(fx, fy), 0.02)
        for i in range(5):
            b.add(tube([(fx + math.cos(i * 1.26) * 0.05, fy + math.sin(i * 1.26) * 0.05, z), (fx, fy, z + 0.07)], 0.009, 5), "#5d3f2b")
        b.add(lathe([(0.03, 0.02), (0.035, 0.05), (0.002, 0.13)], 7), "#ff9a2e", at=(fx, fy, z), mat=GLOW, vary=0, ao=False)
        for i in range(6):
            b.add(tube([(-0.55 + i * 0.045, -0.95, 0.015), (-0.55 + i * 0.045, -0.65, 0.015)], 0.021, 7), "#a87a4c", vary=0.1)
        b.add(cyl(0.007, 0.006, 0.3, 5), "#7a5333", at=(-0.44, -0.8, 0.03))
        b.add(box(0.17, 0.006, 0.16, 0.001), "#fff3d8", at=(-0.44, -0.795, 0.13))
        keep(0.5, -0.28, 0.1)
        scatter(b, 18, lambda x, y, h: palm(b, x, y, 0.9 + r.random() * 0.5, h), lambda x, y, h: h > 0.05, gap=0.1)
        scatter(b, 22, lambda x, y, h: tree(b, x, y, 0.8 + r.random() * 0.5, h, JUNGLE), lambda x, y, h: h > 0.09 and y > 0.1, gap=0.09)
        scatter(b, 26, lambda x, y, h: bush(b, x, y, 0.8 + r.random() * 0.6, h, JUNGLE), lambda x, y, h: h > 0.08, gap=0.05)
        shoreline(b, 14, "#6d5a55", 1.2)
        grass(b, 110, s=0.72)

    islet("volcano_a", 67, [(0.0, 0.25, 0.85), (-0.55, 0.3, 0.55), (0.65, 0.15, 0.45)], dress, paintkw=dict(grass="#5b9e24", deep="#2f7420", rock="#8a7160", rock2="#5d4c46"))


def volcano_b():
    def dress(b, keep, r):
        stack(b, -0.05, 0.3, 0.3, 1.15, "#6d5a55", 1.1)
        stack(b, 0.42, 0.12, 0.18, 0.6, "#75625b", 3.0)
        for i in range(12):
            bush(b, -0.02 + (r.random() - 0.5) * 0.25, 0.3 + (r.random() - 0.5) * 0.25, 1.0, z=0.96, colors=JUNGLE)
        keep(-0.05, 0.3, 0.3)
        keep(0.42, 0.12, 0.18)
        scatter(b, 8, lambda x, y, h: palm(b, x, y, 0.9 + r.random() * 0.4, h), lambda x, y, h: h > 0.05, gap=0.1)
        scatter(b, 14, lambda x, y, h: bush(b, x, y, 0.8 + r.random() * 0.6, h, JUNGLE), lambda x, y, h: h > 0.07, gap=0.05)
        shoreline(b, 11, "#6d5a55", 1.2)
        grass(b, 50, s=0.72)

    islet("volcano_b", 71, [(0.0, 0.15, 0.6), (0.3, 0.1, 0.35)], dress, paintkw=dict(grass="#5b9e24", deep="#2f7420", rock="#8a7160", rock2="#5d4c46"))


# ================================================================== Things that move
def vehicles():
    # Balloon: striped envelope with a wicker basket.
    b = Builder(21)
    n = 20
    prof = [(0.05, 0.0), (0.1, 0.06), (0.2, 0.2), (0.27, 0.36), (0.285, 0.48), (0.25, 0.61), (0.16, 0.71), (0.06, 0.755), (0.003, 0.765)]
    v, f = lathe(prof, n)
    hues = ["#ff5a4f", "#ffc62e", "#fffaf0", "#22b3ab"]
    cols = np.array([hexc(hues[(i // 1) % 4]) for _ in prof for i in range(n)])
    # Split the gores so stripes stay crisp.
    for i in range(n):
        j = (i + 1) % n
        vs = np.array([v[k * n + q] for k in range(len(prof)) for q in (i, j)])
        fs = [(k * 2, k * 2 + 1, k * 2 + 3, k * 2 + 2) for k in range(len(prof) - 1)]
        b.add((vs, fs), hues[i % 4], at=(0, 0, 0.2), angle=180, vary=0, grad=(0.72, 1.1), ao=False)
    b.add(box(0.1, 0.1, 0.08, 0.01), "#b5814f", at=(0, 0, 0))
    b.add(box(0.112, 0.112, 0.014, 0.004), "#7a4a2b", at=(0, 0, 0.074))
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.add(tube([(sx * 0.045, sy * 0.045, 0.08), (sx * 0.035, sy * 0.035, 0.21)], 0.0035, 4), "#5e3a1f")
    b.add(lathe([(0.012, 0), (0.018, 0.02), (0.002, 0.06)], 8), "#ffb02e", at=(0, 0, 0.12), mat=GLOW)
    save(b, "balloon")

    b = Builder(22)
    airliner(b, 0, 0, 0, 0, 1.25, "#ff7a3d", node="plane")
    save(b, "plane")

    # Cruise ship, bow along +x.
    b = Builder(23)
    vs, fs, seg = [], [], 16
    for i in range(seg + 1):
        t = i / seg * 2 - 1
        w = 0.15 * (1 - max(0, t - 0.25) ** 2 * 1.75) * (1 - max(0, -t - 0.8) * 1.2)
        flare = 1 + 0.25 * max(0, t - 0.3)
        for q, zz in ((-w * flare, 0.17), (-w * 0.93, 0.07), (-w * 0.7, -0.08), (w * 0.7, -0.08), (w * 0.93, 0.07), (w * flare, 0.17)):
            vs.append((t * 0.85 + (zz * 0.35 * max(0, t)), q, zz + 0.05 * max(0, t) ** 3))
    for i in range(seg):
        for m in range(5):
            p = i * 6 + m
            fs.append((p, p + 1, p + 7, p + 6))
        fs.append((i * 6, i * 6 + 6, i * 6 + 11, i * 6 + 5))
    fs = [q[::-1] for q in fs] + [(0, 1, 2, 3, 4, 5), tuple(seg * 6 + k for k in (5, 4, 3, 2, 1, 0))]
    v = np.array(vs)
    b.add((v, fs), "#ffffff", angle=40, vary=0, mat=GLOSS)
    cols = np.array([hexc("#1f3f78") if p[2] < 0.1 else hexc("#ffffff") for p in v])
    b.parts[-1] = (*b.parts[-1][:2], cols, *b.parts[-1][3:])
    for k, (L, W, x0) in enumerate(((1.25, 0.24, -0.08), (1.12, 0.22, -0.1), (0.98, 0.2, -0.13), (0.7, 0.17, -0.12))):
        z = 0.17 + k * 0.062
        b.add(box(L, W, 0.06, 0.012), "#ffffff", at=(x0, 0, z), vary=0)
        b.add(box(L * 0.985, W + 0.004, 0.022, 0.001), "#3d8fc9", at=(x0, 0, z + 0.02), mat=GLOSS, vary=0, ao=False)
        b.add(box(L + 0.02, W + 0.018, 0.006, 0.002), "#ffb62e" if k == 3 else "#e9edf2", at=(x0, 0, z + 0.058), vary=0)
    for x in (-0.28, -0.05):
        b.add(lathe([(0.055, 0), (0.05, 0.13), (0.056, 0.14)], 12), "#ff6b57", at=(x, 0, 0.42), tilt=(0, -0.15))
        b.add(lathe([(0.053, 0), (0.052, 0.03)], 12), "#1f3f78", at=(x - 0.016, 0, 0.535), tilt=(0, -0.15), vary=0)
    b.add(box(0.2, 0.11, 0.01, 0.002), "#35c3dc", at=(-0.55, 0, 0.36), mat=GLOSS)
    for i in range(9):
        for s in (-1, 1):
            b.add(box(0.06, 0.02, 0.022, 0.006), "#ff8a35", at=(-0.5 + i * 0.1, s * 0.132, 0.2), vary=0)
    b.add(cyl(0.006, 0.003, 0.14, 5), "#ffffff", at=(0.18, 0, 0.42))
    save(b, "cruise")

    # Sailing yacht.
    b = Builder(24)
    vs, fs, seg = [], [], 12
    for i in range(seg + 1):
        t = i / seg * 2 - 1
        w = 0.075 * (1 - max(0, t + 0.15) ** 2 * 0.74) * (1 - max(0, -t - 0.6) * 0.6)
        for q, zz in ((-w, 0.08), (-w * 0.8, 0.02), (0, -0.05), (w * 0.8, 0.02), (w, 0.08)):
            vs.append((t * 0.34, q, zz + 0.025 * max(0, t) ** 2))
    for i in range(seg):
        for m in range(4):
            p = i * 5 + m
            fs.append((p, p + 1, p + 6, p + 5))
        fs.append((i * 5, i * 5 + 5, i * 5 + 9, i * 5 + 4))
    fs = [q[::-1] for q in fs] + [(0, 1, 2, 3, 4)]
    v = np.array(vs)
    b.add((v, fs), "#ffffff", angle=40, vary=0, mat=GLOSS)
    b.parts[-1] = (*b.parts[-1][:2], np.array([hexc("#12a39a") if p[2] < 0.03 else hexc("#ffffff") for p in v]), *b.parts[-1][3:])
    b.add(box(0.2, 0.075, 0.03, 0.008), "#d9a869", at=(-0.04, 0, 0.075))
    b.add(cyl(0.008, 0.005, 0.72, 6), "#e9edf2", at=(0.03, 0, 0.08))
    for pts, col in (([(0.02, 0, 0.13), (-0.3, 0, 0.15), (0.025, 0, 0.78)], "#fffdf6"), ([(0.05, 0, 0.7), (0.34, 0, 0.13), (0.06, 0, 0.14)], "#ff8a5c")):
        vs, fs, N = [], [], 7
        a_, b_, c_ = [np.array(p, float) for p in pts]
        for i in range(N + 1):
            for j in range(N + 1 - i):
                u, w = i / N, j / N
                p = a_ + (b_ - a_) * u + (c_ - a_) * w
                p[1] += 0.07 * math.sin(math.pi * min(1, u + w) ** 0.8) * (0.3 + u)
                vs.append(p)
        idx = lambda i, j: i * (N + 1) - i * (i - 1) // 2 + j
        for i in range(N):
            for j in range(N - i):
                t = [(idx(i, j), idx(i + 1, j), idx(i, j + 1))]
                if j < N - i - 1:
                    t.append((idx(i + 1, j), idx(i + 1, j + 1), idx(i, j + 1)))
                for q in t:
                    fs += [q, q[::-1]]
        b.add((np.array(vs), fs), col, angle=60, vary=0, ao=False)
    save(b, "yacht")

    # Dolphin, nose along +x.
    b = Builder(25)
    path = [(-0.2, 0, 0), (-0.14, 0, 0.02), (-0.06, 0, 0.045), (0.03, 0, 0.05), (0.1, 0, 0.035), (0.14, 0, 0.022), (0.18, 0, 0.012)]
    v, f = tube(path, [0.01, 0.022, 0.04, 0.045, 0.034, 0.016, 0.006], 10)
    b.add((v, f), "#4f86b8", angle=80, vary=0, mat=GLOSS)
    b.parts[-1] = (*b.parts[-1][:2], np.array([hexc("#dcecf7") if p[2] < 0.022 and p[0] > -0.12 else hexc("#4f86b8") for p in v]), *b.parts[-1][3:])
    for pts in ([(0.0, 0, 0.085), (-0.06, 0, 0.09), (-0.055, 0, 0.14)], [(-0.18, 0, 0), (-0.26, 0.07, 0.0), (-0.22, 0, 0.006)], [(-0.18, 0, 0), (-0.26, -0.07, 0.0), (-0.22, 0, 0.006)], [(0.05, 0.03, 0.03), (0.0, 0.03, 0.03), (-0.01, 0.1, 0.0)], [(0.05, -0.03, 0.03), (0.0, -0.03, 0.03), (-0.01, -0.1, 0.0)]):
        b.add((np.array(pts, float), [(0, 1, 2), (2, 1, 0)]), "#3f74a6", vary=0)
    save(b, "dolphin")

    # Puffy cloud: overlapping soft lumps with a flat base.
    b = Builder(26)
    for x, y, rr in ((0, 0, 0.5), (0.48, 0.05, 0.36), (-0.5, -0.03, 0.38), (0.85, 0, 0.22), (-0.88, 0.04, 0.24), (0.2, -0.24, 0.34), (-0.22, 0.24, 0.36), (0.25, 0.22, 0.38)):
        v, f = ico(rr, 2, 0.035, x * 9 + 2, 0.82)
        v[:, 2] = np.where(v[:, 2] < -0.1, -0.1 + (v[:, 2] + 0.1) * 0.25, v[:, 2])
        b.add((v, f), "#ffffff", at=(x, y, 0), angle=180, vary=0, ao=False)
    save(b, "cloud")

    # Seagull with separate wings that flap.
    b = Builder(27)
    v, f = tube([(-0.07, 0, 0), (-0.03, 0, 0), (0.03, 0, 0.004), (0.06, 0, 0.012), (0.085, 0, 0.008)], [0.004, 0.014, 0.017, 0.01, 0.002], 8)
    b.add((v, f), "#ffffff", vary=0, angle=80)
    b.add(cyl(0.004, 0.0005, 0.018, 5), "#ffb02e", at=(0.08, 0, 0.008), tilt=(0, math.pi / 2), vary=0)
    for s, node in ((1, "wing_l"), (-1, "wing_r")):
        b.pivot(node, (0.01, 0.008 * s, 0.008))
        v = np.array([(0.03, 0.008 * s, 0.008), (-0.02, 0.008 * s, 0.008), (-0.005, 0.08 * s, 0.022), (0.03, 0.08 * s, 0.022), (-0.03, 0.16 * s, 0.012)], float)
        b.add((v, [(0, 1, 2, 3), (3, 2, 1, 0), (3, 2, 4), (4, 2, 3)]), "#ffffff", node=node, vary=0)
        b.parts[-1] = (*b.parts[-1][:2], np.array([hexc("#ffffff")] * 2 + [hexc("#dfe6ee")] * 2 + [hexc("#4a5263")]), *b.parts[-1][3:])
    save(b, "gull")


# ================================================================== Board frame
def gondola():
    b = Builder(2)
    b.add(box(0.075, 0.055, 0.06, 0.012), "#d8342b", at=(0, 0, -0.105), mat=GLOSS)
    b.add(box(0.077, 0.057, 0.026, 0.006), "#bfe4f5", at=(0, 0, -0.082), mat=GLOSS)
    b.add(box(0.08, 0.06, 0.01, 0.003), "#fff6e6", at=(0, 0, -0.045))
    b.add(box(0.006, 0.006, 0.05, 0.001), "#3b4048", at=(0, 0, -0.04))
    b.add(box(0.03, 0.01, 0.012, 0.002), "#3b4048", at=(0, 0, 0.0))
    save(b, "gondola")


def frame():
    """Carved stone-and-gold frame swept around the board square (BOARD_SIZE = 10.38)."""
    b = Builder(29)
    H = 10.38 / 2

    def sweep(profile, color, mat=MATTE, angle=30):
        vs, fs, m = [], [], len(profile)
        for cx_, cy_ in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            for o, z in profile:
                vs.append((cx_ * (H + o), cy_ * (H + o), z))
        for k in range(4):
            j = (k + 1) % 4
            for i in range(m - 1):
                fs.append((k * m + i, j * m + i, j * m + i + 1, k * m + i + 1))
        b.add((np.array(vs), fs), color, mat=mat, angle=angle, vary=0, ao=False)

    # Bottom-up on the outside, over the top and down to the tiles.
    sweep([(0.62, -0.75), (0.62, -0.34), (0.56, -0.28)], "#c9a878")
    sweep([(0.56, -0.28), (0.5, -0.26), (0.44, -0.2)], "#f0c23f", GOLD, 60)
    sweep([(0.44, -0.2), (0.42, -0.06), (0.46, 0.02)], "#fff0d2", angle=60)
    sweep([(0.46, 0.02), (0.5, 0.05), (0.47, 0.1), (0.4, 0.115)], "#f0c23f", GOLD, 70)
    sweep([(0.4, 0.115), (0.1, 0.115), (0.05, 0.09), (0.05, -0.05)], "#ffe9c2")
    # Studs along the rim and pedestals with globes at the corners.
    for side in range(4):
        a = side * math.pi / 2
        for i in range(-8, 9):
            p = local(0, 0, a, i * 0.58, -(H + 0.25))
            b.add(lathe([(0.05, 0), (0.045, 0.02), (0.02, 0.034), (0.001, 0.038)], 10), "#f0c23f" if i % 2 else "#22b3ab", at=(*p, 0.112), mat=GOLD if i % 2 else GLOSS, angle=60, vary=0, ao=False)
    save(b, "frame")


ALL = [nusantara, volcano, mediterranean, alpine, sakura, vehicles, gondola, frame, nusantara_a, nusantara_b, sakura_a, sakura_b, mediterranean_a, mediterranean_b, alpine_a, alpine_b, volcano_a, volcano_b]
for fn in ALL:
    if not ONLY or fn.__name__ in ONLY:
        fn()
for k, (p, q) in CABLE.items():
    print("== cable", k, np.round(p, 3).tolist(), np.round(q, 3).tolist())
for name, h in HEIGHTS.items():
    json.dump(h, open(os.path.join(OUT, f"{name}.json"), "w"), separators=(",", ":"))
