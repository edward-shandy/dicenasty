# What stands on the board's four corners: START's treasure gate, the castaway's beach, the fairground and the airport. Run:
#   blender -b --factory-startup --python corners.py -- <out_dir> [name ...]
# A corner is a diamond seen from the player's seat: |x| + |y| < 1.02 in board units, its near point at -y.
# Everything stands on the far half, so tokens and the name plate keep the near one.
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *  # noqa: F401,F403

argv = sys.argv[sys.argv.index("--") + 1 :]
OUT, ONLY = argv[0], argv[1:]
# On the board these are a few pixels wide, so round things get few faces. FINE=1 keeps them round for the popup pictures.
FINE = int(bool(os.environ.get("FINE")))
RING, ARCH, WHEEL, HUB = (57, 27, 49, 33) if FINE else (41, 19, 33, 21)
RED, CREAM, BRASS, INK = "#e0283c", "#fff8ea", "#ffcf4a", "#24305c"


def coin(b, x, y, z, r=0.036, tilt=None, node="static"):
    b.add(lathe([(r, 0), (r * 1.06, r * 0.1), (r * 1.06, r * 0.26), (r, r * 0.36), (r * 0.74, r * 0.36), (r * 0.7, r * 0.28), (0.001, r * 0.28)][0 if FINE else 1 :], 14 if FINE else 10), "#ffc93a", at=(x, y, z), mat=GOLD, tilt=tilt, node=node, angle=35, vary=0.05, ao=False)


def pile(b, x, y, z, n, r=0.036):
    for i in range(n):
        coin(b, x + (b.rnd.random() - 0.5) * r * 0.3, y + (b.rnd.random() - 0.5) * r * 0.3, z + i * r * 0.36, r)


def person(b, x, y, z, color, rot=0.0):
    b.add(lathe([(0.014, 0), (0.017, 0.018), (0.009, 0.042)], 7), color, at=(x, y, z), vary=0.1, ao=False)
    b.add(ico(0.0125, FINE), "#e8b48a", at=(x, y, z + 0.052), vary=0.1, angle=180, ao=False)


def bulbs(b, path, colors, r=0.011, wire="#6a4a2a"):
    """A string of lights along a path."""
    b.add(tube(path, [0.0026] * len(path), 4), wire, vary=0, ao=False)
    for i, p in enumerate(path):
        b.add(ico(r, FINE), colors[i % len(colors)], at=(p[0], p[1], p[2] - r), mat=GLOW, vary=0, ao=False, angle=180)


def hang(p, q, n, sag):
    return [tuple(lerp(np.array(p, float), np.array(q, float), t) - np.array([0, 0, sag * 4 * t * (1 - t)])) for t in np.linspace(0, 1, n)]


def flag(b, x, y, z, h, color, rot=0.0, size=0.11):
    b.add(cyl(0.007, 0.005, h, 6), CREAM, at=(x, y, z), vary=0, ao=False)
    b.add(ico(0.012, FINE), BRASS, at=(x, y, z + h), mat=GOLD, vary=0, ao=False, angle=180)
    vs, fs = [], []
    for i in range(6):
        t = i / 5
        for s in (1, -1):
            vs.append((t * size, math.sin(t * 5) * 0.012, h - 0.05 + s * size * 0.32 * (1 - t * 0.85)))
    for i in range(5):
        fs += [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2), (i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1)]
    b.add((np.array(vs), fs), color, at=(x, y, z), rot=rot, vary=0, ao=False, angle=60)


# ================================================================== START
def corner_start():
    """A triumphal gate with the game's dice and crown on it, and a chest of salary behind."""
    b = Builder(41)
    b.H = lambda x, y: 0.0
    cy = 0.3
    # Two round steps carry the gate.
    for r, z, h, col in ((0.58, 0.0, 0.03, "#e9d5ae"), (0.53, 0.03, 0.026, "#fff4dc")):
        v, f = lathe([(r, 0), (r, h * 0.7), (r - 0.012, h), (0.001, h)], 40)
        b.add((v * np.array([1, 0.52, 1]), f), col, at=(0, cy, z), angle=30, vary=0)
    ring = [(math.cos(a) * 0.525, cy + math.sin(a) * 0.525 * 0.52, 0.058) for a in np.linspace(0, math.tau, RING)]
    b.add(tube(ring, [0.007] * RING, 4 + 2 * FINE), BRASS, mat=GOLD, vary=0, ao=False)
    # The carpet runs down the steps toward the player.
    for y0, y1, z in ((-0.2, 0.06, 0.006), (0.0, 0.36, 0.0375), (0.03, 0.62, 0.063)):
        b.add(box(0.27, y1 - y0, 0.007, 0.002), RED, at=(0, (y0 + y1) / 2, z), vary=0)
        for s in (-1, 1):
            b.add(box(0.014, y1 - y0, 0.009, 0.002), BRASS, at=(s * 0.122, (y0 + y1) / 2, z), mat=GOLD, vary=0, ao=False)
    top = 0.5
    for s in (-1, 1):
        x = s * 0.31
        b.add(box(0.2, 0.2, 0.07, 0.012), "#f3e2bf", at=(x, cy, 0.056))
        b.add(box(0.215, 0.215, 0.016, 0.004), BRASS, at=(x, cy, 0.124), mat=GOLD, vary=0)
        # Fluted column: every other stave stands proud.
        n = 20
        v, f = [], []
        for z in (0.0, top - 0.2):
            for i in range(n):
                a = i / n * math.tau
                r = 0.073 if i % 2 else 0.062
                v.append((math.cos(a) * r, math.sin(a) * r, z))
        f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        b.add((np.array(v), f), CREAM, at=(x, cy, 0.138), angle=20, vary=0, grad=(0.86, 1.04))
        b.add(lathe([(0.07, 0), (0.086, 0.014), (0.074, 0.028), (0.074, 0.04), (0.1, 0.062), (0.1, 0.074)], 20), BRASS, at=(x, cy, top - 0.066), mat=GOLD, angle=35, vary=0)
        # Banner with a sun on it.
        b.add(box(0.1, 0.012, 0.23, 0.003), RED, at=(x, cy - 0.088, 0.2), vary=0)
        b.add((np.array([(-0.05, 0, 0), (0.05, 0, 0), (0, 0, -0.05), (-0.05, 0.012, 0), (0.05, 0.012, 0), (0, 0.012, -0.05)], float), [(0, 2, 1), (3, 4, 5), (0, 3, 5, 2), (1, 2, 5, 4)]), RED, at=(x, cy - 0.094, 0.2), vary=0)
        b.add(box(0.12, 0.018, 0.016, 0.004), BRASS, at=(x, cy - 0.09, 0.425), mat=GOLD, vary=0)
        disc = rotx(lathe([(0.027, 0), (0.024, 0.007), (0.001, 0.009)], 16)[0], math.pi / 2)
        b.add((disc, lathe([(0.027, 0), (0.024, 0.007), (0.001, 0.009)], 16)[1]), BRASS, at=(x, cy - 0.094, 0.32), mat=GOLD, vary=0, ao=False, angle=50)
        for k in range(8):
            a = k / 8 * math.tau
            b.add(box(0.007, 0.006, 0.014, 0.001), BRASS, at=(x + math.cos(a) * 0.038, cy - 0.096, 0.313 + math.sin(a) * 0.038), mat=GOLD, vary=0, ao=False)
    # Arch: wedge stones in red and cream, a gold rim inside and out.
    n, ri, ro, dp = 13, 0.225, 0.395, 0.09
    for i in range(n):
        a0, a1 = math.pi * i / n, math.pi * (i + 1) / n
        q = [(math.cos(a) * r, d, math.sin(a) * r) for d in (-dp, dp) for a, r in ((a0, ri), (a0, ro), (a1, ro), (a1, ri))]
        v = np.array(q, float)
        b.add((v, orient(v, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], v.mean(0))), RED if i % 2 else CREAM, at=(0, cy, top + 0.008), vary=0.02)
    for r, w in ((ro, 0.016), (ri, 0.013)):
        for d in (-dp, dp):
            b.add(tube([(math.cos(a) * r, cy + d, top + 0.008 + math.sin(a) * r) for a in np.linspace(0, math.pi, ARCH)], [w] * ARCH, 6 + 2 * FINE), BRASS, mat=GOLD, vary=0, ao=False)
    # The game's own arms: an ivory die on each column, the crown over the keystone.
    pips = {"front": [(0, 0)], "side": [(-0.3, -0.3), (0.3, 0.3)], "top": [(-0.3, -0.3), (-0.3, 0.3), (0, 0), (0.3, -0.3), (0.3, 0.3)]}
    for s in (-1, 1):
        w, x, z, rot = 0.135, s * 0.475, 0.012, s * 0.42
        b.add(cyl(0.085, 0.08, 0.075, 18), "#f3e2bf", at=(x, cy - 0.02, 0.05), vary=0)
        b.add(cyl(0.09, 0.09, 0.014, 18), BRASS, at=(x, cy - 0.02, 0.122), mat=GOLD, vary=0)
        z = 0.136
        b.add(box(w, w, w, w * 0.16), "#fffdf6", at=(x, cy - 0.02, z), rot=rot, mat=GLOSS, vary=0)
        for face, dots in pips.items():
            for u, v_ in dots:
                r = 0.024 if face == "front" else 0.0145
                if face == "top":
                    p = (*local(x, cy - 0.02, rot, u * w * 0.8, v_ * w * 0.8), z + w)
                    b.add((ico(r, FINE)[0] * np.array([1, 1, 0.2]), ico(r, FINE)[1]), INK, at=p, mat=GLOSS, vary=0, ao=False, angle=180)
                else:
                    a = rot if face == "front" else rot - s * math.pi / 2
                    p = local(x, cy - 0.02, a, u * w * 0.8, -w / 2)
                    b.add((ico(r, FINE)[0] * np.array([1, 0.2, 1]), ico(r, FINE)[1]), RED if face == "front" else INK, at=(*p, z + w / 2 + v_ * w * 0.8), rot=a, mat=GLOSS, vary=0, ao=False, angle=180)
    kz = top + ro + 0.012
    m, vs, fs = 50, [], []
    for i in range(m):
        a = i / m * math.tau - math.pi / 2
        peak = abs(((i / 10) % 1) - 0.5) * 2
        h = 0.06 + 0.085 * peak**1.7
        for r, zz in ((0.092, 0), (0.1 + 0.02 * peak, h), (0.092 + 0.02 * peak, h), (0.083, 0)):
            vs.append((math.cos(a) * r, math.sin(a) * r, zz))
    for i in range(m):
        j = (i + 1) % m
        fs += [(i * 4 + q, j * 4 + q, j * 4 + (q + 1) % 4, i * 4 + (q + 1) % 4) for q in range(4)]
    b.add((np.array(vs), fs), "#ffc93a", at=(0, cy, kz), mat=GOLD, vary=0, angle=50, ao=False)
    b.add(tube([(math.cos(a) * 0.095, cy + math.sin(a) * 0.095, kz + 0.01) for a in np.linspace(0, math.tau, 33)], [0.013] * 33, 6), "#ffc93a", mat=GOLD, vary=0, ao=False)
    for i in range(5):
        a = i / 5 * math.tau - math.pi / 2
        b.add(ico(0.018, 1 + FINE), "#ffd95e", at=(math.cos(a) * 0.12, cy + math.sin(a) * 0.12, kz + 0.155), mat=GOLD, vary=0, angle=180, ao=False)
        b.add(ico(0.017, 1 + FINE), [RED, "#2f8fff", "#25b36b", "#2f8fff", "#25b36b"][i], at=(math.cos(a) * 0.1, cy + math.sin(a) * 0.1, kz + 0.035), mat=GLOSS, vary=0, angle=180, ao=False)
    # The salary: an open chest behind the gate, spilling over.
    x, y, z = 0, 0.56, 0.03
    b.add(box(0.3, 0.18, 0.11, 0.012), "#8a4a22", at=(x, y, z))
    lid = lathe([(0.09, -0.15), (0.09, 0.15)], 20, False)
    v = lid[0][:, [2, 1, 0]] * np.array([1, 1, 0.8])
    keep = [q for q in lid[1] if v[list(q)][:, 2].mean() > -0.004]
    b.add((rotx(v, -1.05), keep + [q[::-1] for q in keep]), "#7a3f1c", at=(x, y + 0.13, z + 0.16), angle=50, vary=0)
    for u in (-0.12, 0, 0.12):
        b.add(box(0.024, 0.19, 0.116, 0.003), BRASS, at=(x + u, y, z), mat=GOLD, vary=0)
    v, f = ico(1.0, 2, 0.16, 4)
    b.add((v * np.array([0.13, 0.075, 0.06]), f), "#ffc93a", at=(x, y, z + 0.11), mat=GOLD, vary=0, angle=20)
    for i in range(18):
        a, q = b.rnd.random() * math.tau, math.sqrt(b.rnd.random())
        coin(b, x + math.cos(a) * q * 0.12, y + math.sin(a) * q * 0.06, z + 0.115 + 0.055 * (1 - q * q), 0.026, (b.rnd.random() - 0.5, b.rnd.random() - 0.5))
    for x, y, k in ((-0.2, 0.53, 6), (-0.26, 0.5, 3), (0.21, 0.54, 8), (0.265, 0.495, 4), (0.17, 0.485, 2), (-0.17, 0.48, 2)):
        pile(b, x, y, 0.03, k, 0.03)
    for s in (-1, 1):
        flag(b, s * 0.31, cy, top + 0.35, 0.18, "#ffb627" if s < 0 else "#22b3ab", 0 if s > 0 else math.pi, 0.1)
        bush(b, s * 0.63, 0.24, 0.62, 0.0, ["#e5484d", "#ffb627", "#5fa52f"])
    b.finish(os.path.join(OUT, "corner-start.glb"))


# ================================================================== Stranded Island
def corner_island():
    """A castaway's beach: a broken ship, a shelter, a fire, and a flag that asks for help."""
    b = Builder(43)
    nz = Noise(31)

    def land(x, y):
        d = math.hypot((x) / 0.74, (y - 0.3) / 0.44)
        edge = 1 + (nz(math.atan2(y - 0.3, x) * 1.4 + 9, 3.0, 1.0, 3) - 0.5) * 0.5
        rise = float(smooth(d / edge, 1.0, 0.55))
        return -0.03 + rise * (0.06 + 0.07 * nz(x * 2 + 5, y * 2, 1.4, 3)) + 0.055 * math.exp(-(((x + 0.3) / 0.2) ** 2) - ((y - 0.38) / 0.16) ** 2)

    b.H = land
    m = 62
    qx, qy = np.linspace(-0.95, 0.95, m), np.linspace(-0.22, 0.84, 38)
    v, c, idx, f = [], [], {}, []
    for i, x in enumerate(qx):
        for j, y in enumerate(qy):
            if abs(x) + abs(y) > 0.985:
                continue
            z = land(x, y)
            idx[(i, j)] = len(v)
            v.append((x, y, z))
            wet = float(smooth(z, 0.012, 0.045))
            tone = 0.9 + 0.2 * float(nz(x, y, 9, 3))
            sand = lerp(hexc("#cfa468"), hexc("#fbe2ab"), wet) * tone
            green = float(smooth(z + 0.03 * nz(x, y, 7, 2), 0.125, 0.15))
            c.append(lerp(sand, hexc("#7cb342") * tone, green * 0.85))
    for (i, j) in list(idx):
        q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
        # Sand only: the tile's own painting is the water around it.
        if all(p in idx for p in q) and max(v[idx[p]][2] for p in q) > 0.0:
            f.append(tuple(idx[p] for p in q))
    b.add((np.array(v), f), np.array(c), mat=GROUND, angle=80, vary=0)

    # The wreck: a hull broken in two, its bow driven up the beach.
    wood, dark = "#8f5a30", "#5a3519"
    ox, oy, a, s = 0.36, 0.33, 0.5, 1.0

    def ship(u, v_, w):
        """Ship space (u forward, v left, w up), heeled over and nose up."""
        p = np.array([u, v_, w], float) * s
        p = rotx(p[None], 0.34)[0]
        p = roty(p[None], -0.2)[0]
        p = rotz(p[None], a)[0]
        return p + np.array([ox, oy, 0.075])

    def width(t):
        return 0.135 * max(0.0, 1 - max(0, t) ** 2.2) ** 0.6

    # Planks: rows along the hull, with some missing toward the break.
    rows, seg = 7, 12
    for side_ in (-1, 1):
        for r in range(rows):
            h0, h1 = r / rows, (r + 0.86) / rows
            for k in range(seg):
                t0, t1 = lerp(-0.42, 1, k / seg), lerp(-0.42, 1, (k + 1) / seg)
                if t0 < -0.1 and b.rnd.random() < 0.55 + 0.1 * r - t0 * 0.3 - 0.35 * (side_ < 0) * 0:
                    continue
                pts = []
                for t in (t0, t1):
                    for h in (h0, h1):
                        w = width(t) * (0.25 + 0.75 * math.sin(h * math.pi / 2))
                        pts.append((t * 0.36, side_ * w, -0.05 + h * (0.17 + 0.06 * max(0, t) ** 2)))
                o = [ship(*p) for p in pts]
                i_ = [ship(p[0], p[1] - side_ * 0.012, p[2]) for p in pts]
                vv = np.array([o[0], o[2], o[3], o[1], i_[0], i_[2], i_[3], i_[1]])
                b.add((vv, orient(vv, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], vv.mean(0))), wood, vary=0.16, ao=True)
    for k in range(6):  # ribs show where the planks are gone
        t = lerp(-0.42, 0.6, k / 5)
        rib = []
        for h in np.linspace(-1, 1, 11):
            hh = abs(h)
            rib.append(ship(t * 0.36, np.sign(h) * (width(t) * (0.25 + 0.75 * math.sin(hh * math.pi / 2)) - 0.012 if hh > 0.02 else 0), -0.05 + hh * (0.185 + 0.06 * max(0, t) ** 2)))
        b.add(tube(rib, [0.0105] * 11, 5), dark, vary=0.1)
    b.add(tube([ship(t * 0.36, 0, -0.05 + 0.23 * max(0, t - 0.75) * 3) for t in np.linspace(-0.45, 1.02, 14)], [0.014] * 14, 6), dark, vary=0)
    b.add(tube([ship(0.33, 0, 0.17), ship(0.5, 0, 0.235)], [0.012, 0.006], 6), dark, vary=0)  # bowsprit
    for u in (0.1, 0.2):
        v_ = np.array([ship(u, sd * width(u / 0.36) * 0.9, 0.115 + e) for sd in (-1, 1) for e in (0, 0.012)] + [ship(u + 0.075, sd * width((u + 0.075) / 0.36) * 0.9, 0.12 + e) for sd in (-1, 1) for e in (0, 0.012)])
        b.add((v_, orient(v_, [(0, 1, 3, 2), (4, 5, 7, 6), (0, 1, 5, 4), (2, 3, 7, 6), (1, 3, 7, 5), (0, 2, 6, 4)], v_.mean(0))), "#a87040", vary=0.1)
    # Snapped mast with what is left of the sail.
    foot, head = ship(0.03, 0, 0.0), ship(-0.02, 0.0, 0.5)
    b.add(tube([foot, lerp(foot, head, 0.5), head], [0.018, 0.016, 0.013], 7), dark, vary=0)
    b.add(tube([ship(0.0, -0.17, 0.41), ship(0.0, 0.17, 0.43)], [0.009, 0.009], 6), dark, vary=0)
    n, vs, fs = 9, [], []
    for i in range(n + 1):
        for j in range(n + 1):
            u, w = i / n, j / n
            ragged = 0.27 * (0.72 + 0.28 * abs(math.sin(u * 7.3)) - 0.22 * (u > 0.62))
            vs.append(ship(0.012 + 0.05 * math.sin(w * math.pi) * (0.5 + 0.5 * math.sin(u * math.pi)), -0.155 + 0.31 * u, 0.415 - ragged * w))
    for i in range(n):
        for j in range(n):
            if (i, j) in ((6, 5), (6, 6), (2, 7)):
                continue
            q = (i * (n + 1) + j, (i + 1) * (n + 1) + j, (i + 1) * (n + 1) + j + 1, i * (n + 1) + j + 1)
            fs += [q, q[::-1]]
    stripes = np.array([hexc("#f4ead2") if (i // 2) % 2 else hexc("#c8473f") for i in range(n + 1) for _ in range(n + 1)])
    b.add((np.array(vs), fs), stripes, vary=0, angle=70)

    # Shelter: driftwood poles under a palm-leaf roof.
    hx, hy, hz = -0.36, 0.32, land(-0.36, 0.32)
    for u, v_, h in ((-0.12, -0.08, 0.17), (0.12, -0.08, 0.17), (-0.12, 0.09, 0.11), (0.12, 0.09, 0.11)):
        p = local(hx, hy, 0.25, u, v_)
        b.add(tube([(*p, hz - 0.04), (p[0] + 0.004, p[1], hz + h + 0.02)], [0.011, 0.009], 6), "#8a6238", vary=0.12)
    v, f = box(0.34, 0.26, 0.03, 0.008)
    b.add((rotx(v, -0.32), f), "#c99a45", at=(hx, hy, hz + 0.135), rot=0.25, mat=ROOF, vary=0)
    for i in range(16):
        p = local(hx, hy, 0.25, -0.16 + i * 0.0213, -0.135)
        b.add(roof(0.02, 0.012, 0.05 + b.rnd.random() * 0.025, top=0.002, seg=1), b.rnd.choice(["#b98a3a", "#d3a650", "#a87a30"]), at=(*p, hz + 0.2), tilt=(math.pi - 0.3, 0), rot=0.25, vary=0.1, ao=False)
    b.add(box(0.17, 0.085, 0.018, 0.005), "#3aa6a0", at=(*local(hx, hy, 0.25, 0.0, 0.01), hz + 0.004), rot=0.25, vary=0.05)
    b.add(box(0.035, 0.07, 0.026, 0.01), CREAM, at=(*local(hx, hy, 0.25, -0.06, 0.01), hz + 0.012), rot=0.25, vary=0)

    # Camp fire.
    fx, fy = -0.09, 0.12
    fz = land(fx, fy)
    for i in range(8):
        a_ = i / 8 * math.tau
        rock(b, fx + math.cos(a_) * 0.052, fy + math.sin(a_) * 0.052, 0.017, fz + 0.004, "#948876", sub=1 + FINE)
    for i in range(4):
        a_ = i / 4 * math.pi
        b.add(tube([(fx + math.cos(a_) * 0.045, fy + math.sin(a_) * 0.045, fz + 0.005), (fx - math.cos(a_) * 0.01, fy - math.sin(a_) * 0.01, fz + 0.045)], [0.008, 0.006], 5), "#5b3a20", vary=0.1)
    for r_, h_, c_ in ((0.034, 0.09, "#ff6a1f"), (0.023, 0.12, "#ffae2b"), (0.012, 0.135, "#fff0a0")):
        b.add(lathe([(r_ * 0.7, 0), (r_, h_ * 0.25), (r_ * 0.5, h_ * 0.65), (0.001, h_)], 8), c_, at=(fx, fy, fz + 0.012), node="fire", mat=GLOW, vary=0, ao=False)
    b.pivot("fire", (fx, fy, fz + 0.012))
    # A signal flag, stores washed ashore, a bottle with a letter, a crab.
    gx, gy = 0.05, 0.62
    gz = land(gx, gy)
    b.add(tube([(gx, gy, gz - 0.03), (gx + 0.012, gy, gz + 0.36)], [0.01, 0.007], 6), "#8a6238", vary=0)
    vs, fs = [], []
    for i in range(7):
        t = i / 6
        for e in (0, 1):
            vs.append((0.012 + t * 0.17, 0.018 * math.sin(t * 6), 0.35 - e * 0.115 + 0.012 * math.sin(t * 5 + 1)))
    for i in range(6):
        fs += [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2), (i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1)]
    b.add((np.array(vs), fs), "#ff5a4a", at=(gx, gy, gz), vary=0, angle=70, ao=False)
    b.add(box(0.075, 0.07, 0.065, 0.004), "#b07a42", at=(0.09, 0.13, land(0.09, 0.13) - 0.006), rot=0.5)
    b.add(box(0.08, 0.012, 0.012, 0.002), "#7d5228", at=(0.09, 0.13, land(0.09, 0.13) + 0.026), rot=0.5)
    for x, y, r_ in ((0.18, 0.13, 0.03),):
        b.add(lathe([(0.026, 0), (0.034, 0.035), (0.026, 0.075), (0.001, 0.075)], 12), "#8f5a30", at=(x, y, land(x, y) - 0.004), angle=40)
        for h in (0.014, 0.056):
            b.add(lathe([(0.031, 0), (0.033, 0.006), (0.031, 0.012)], 12, False), "#5e6672", at=(x, y, land(x, y) - 0.004 + h), vary=0, ao=False)
    bx, by = -0.42, 0.03
    b.add(lathe([(0.013, 0), (0.014, 0.034), (0.006, 0.046), (0.006, 0.06), (0.001, 0.061)], 10), "#3fc79a", at=(bx, by, land(bx, by) + 0.014), tilt=(1.1, 0.3), mat=GLOSS, vary=0, ao=False)
    cx, cy_ = 0.33, 0.06
    cz = land(cx, cy_)
    v, f = ico(0.022, 1 + FINE)
    b.add((v * np.array([1.25, 0.9, 0.7]), f), "#f0503c", at=(cx, cy_, cz + 0.014), mat=GLOSS, angle=180, vary=0, ao=False)
    for s_ in (-1, 1):
        b.add(ico(0.011, FINE), "#f0503c", at=(cx + s_ * 0.034, cy_ - 0.016, cz + 0.024), mat=GLOSS, angle=180, vary=0, ao=False)
        b.add(ico(0.005, FINE), INK, at=(cx + s_ * 0.008, cy_ - 0.014, cz + 0.036), mat=GLOSS, vary=0, ao=False)
    palm(b, -0.6, 0.2, 0.86, land(-0.6, 0.2), 2.7)
    palm(b, -0.13, 0.55, 1.0, land(-0.13, 0.55), 1.2)
    palm(b, -0.03, 0.62, 0.72, land(-0.03, 0.62), 0.2)
    for i in range(13):
        a_, q = b.rnd.random() * math.tau, 0.55 + 0.4 * b.rnd.random()
        x, y = math.cos(a_) * 0.68 * q, 0.3 + math.sin(a_) * 0.38 * q
        if abs(x) + abs(y) < 0.86 and land(x, y) > 0.01:
            rock(b, x, y, 0.012 + 0.02 * b.rnd.random(), land(x, y), "#a5947e", sub=1 + FINE)
    b.finish(os.path.join(OUT, "corner-island.glb"))


# ================================================================== Grand Festival
def corner_festival():
    """A fairground: a wheel that turns, a striped big top, stalls and strings of lights."""
    b = Builder(47)
    b.H = lambda x, y: 0.0
    hues = ["#ff4f6d", "#ffb627", "#22b3ab", "#6a63e8", "#ff7ac0", "#35a7ff", "#8ad04a", "#ff8a35"]
    # The wheel: two rims, spokes, lamps, eight cabins that stay upright.
    wx, wy, wz, R = 0.27, 0.44, 0.43, 0.33
    for d in (-0.05, 0.05):
        b.add(tube([(wx + math.cos(a) * R, wy + d, wz + math.sin(a) * R) for a in np.linspace(0, math.tau, WHEEL)], [0.0125] * WHEEL, 5 + 2 * FINE), "#ff4f86", node="wheel", mat=GLOSS, vary=0, ao=False)
        b.add(tube([(wx + math.cos(a) * R * 0.52, wy + d, wz + math.sin(a) * R * 0.52) for a in np.linspace(0, math.tau, HUB)], [0.007] * HUB, 4 + 2 * FINE), CREAM, node="wheel", vary=0, ao=False)
        for i in range(16):
            a = i / 16 * math.tau
            b.add(ico(0.0115, FINE), "#fff3b0" if i % 2 else "#ffcf3a", at=(wx + math.cos(a) * R, wy + d * 1.32, wz + math.sin(a) * R), node="wheel", mat=GLOW, vary=0, angle=180, ao=False)
    for i in range(8):
        a = i / 8 * math.tau + math.pi / 8
        for d in (-0.05, 0.05):
            b.add(tube([(wx, wy + d * 0.8, wz), (wx + math.cos(a) * R, wy + d, wz + math.sin(a) * R)], [0.0085, 0.006], 5), CREAM, node="wheel", vary=0, ao=False)
        b.add(tube([(wx + math.cos(a) * R, wy - 0.055, wz + math.sin(a) * R), (wx + math.cos(a) * R, wy + 0.055, wz + math.sin(a) * R)], [0.007, 0.007], 5), BRASS, node="wheel", mat=GOLD, vary=0, ao=False)
        # Cabins are their own nodes, so they can hang straight down while the wheel turns.
        p = (wx + math.cos(a) * R, wy, wz + math.sin(a) * R)
        node = f"cabin{i}"
        b.pivot(node, p)
        b.add(lathe([(0.018, -0.082), (0.036, -0.066), (0.039, -0.038), (0.034, -0.032)], 12), hues[i], at=p, node=node, mat=GLOSS, vary=0, angle=50, ao=False)
        for k in range(4):
            q = k * math.pi / 2 + 0.4
            b.add(cyl(0.0028, 0.0028, 0.034, 4), CREAM, at=(p[0] + math.cos(q) * 0.033, p[1] + math.sin(q) * 0.033, p[2] - 0.036), node=node, vary=0, ao=False)
        b.add(lathe([(0.046, -0.006), (0.034, 0.012), (0.004, 0.024)], 12), hues[i], at=p, node=node, mat=GLOSS, vary=0, angle=40, ao=False)
    b.pivot("wheel", (wx, wy, wz))
    v, f = lathe([(0.05, -0.075), (0.05, 0.075), (0.028, 0.09), (0.001, 0.092)], 20)
    b.add((rotx(v, math.pi / 2), f), BRASS, at=(wx, wy, wz), mat=GOLD, vary=0, ao=False)
    for d in (-0.09, 0.09):
        for s in (-1, 1):
            b.add(tube([(wx + s * 0.2, wy + d * 1.25, 0.0), (wx, wy + d, wz)], [0.018, 0.013], 7), "#4f5bd5", mat=GLOSS, vary=0)
        b.add(tube([(wx - 0.115, wy + d * 1.14, 0.18), (wx + 0.115, wy + d * 1.14, 0.18)], [0.008, 0.008], 6), "#4f5bd5", mat=GLOSS, vary=0)
    b.add(box(0.5, 0.3, 0.03, 0.008), "#f3e2bf", at=(wx, wy, 0.0))
    b.add(box(0.51, 0.31, 0.01, 0.003), BRASS, at=(wx, wy, 0.024), mat=GOLD, vary=0)

    # The big top.
    tx, ty = -0.34, 0.33
    n = 16
    prof = [(0.255, 0.0), (0.25, 0.15), (0.285, 0.158), (0.2, 0.215), (0.11, 0.3), (0.045, 0.385), (0.02, 0.42)]
    for i in range(n):
        a0, a1 = i / n * math.tau, (i + 1) / n * math.tau
        vs = [(math.cos(a) * r, math.sin(a) * r, z) for r, z in prof for a in (a0, a1)]
        fs = [(k * 2, k * 2 + 1, k * 2 + 3, k * 2 + 2) for k in range(len(prof) - 1)]
        b.add((np.array(vs), fs), "#f0334d" if i % 2 else "#fff8ea", at=(tx, ty, 0), angle=60, vary=0, grad=(0.82, 1.06))
        am = (a0 + a1) / 2
        w = 0.283 * math.pi / n * 1.02
        t_ = rotz(np.array([(-w, 0, 0), (w, 0, 0), (0, 0, -0.045), (-w, -0.006, 0), (w, -0.006, 0), (0, -0.006, -0.045)], float), am + math.pi / 2)
        b.add((t_, [(0, 1, 2), (3, 5, 4), (0, 2, 1), (3, 4, 5)]), "#ffb627" if i % 2 else "#22b3ab", at=(tx + math.cos(am) * 0.285, ty + math.sin(am) * 0.285, 0.161), vary=0, ao=False)
    b.add(lathe([(0.032, 0), (0.036, 0.014), (0.02, 0.03), (0.002, 0.045)], 12), BRASS, at=(tx, ty, 0.412), mat=GOLD, vary=0, ao=False)
    flag(b, tx, ty, 0.44, 0.15, "#6a63e8", 0, 0.13)
    d0 = -math.pi / 2 + 0.25
    p = (tx + math.cos(d0) * 0.246, ty + math.sin(d0) * 0.246)
    b.add(prism(0.13, 0.03, 0.15), "#3b2350", at=(*p, 0.0), rot=d0 + math.pi / 2, vary=0)
    for s in (-1, 1):
        b.add(prism(0.06, 0.016, 0.15), "#ffb627", at=(*local(*p, d0 + math.pi / 2, s * 0.058, -0.018), 0.0), rot=d0 + math.pi / 2, vary=0)

    # Stalls with striped awnings.
    for x, y, rot, h0, h1 in ((0.66, 0.12, -0.5, "#22b3ab", "#fff8ea"), (-0.02, 0.62, 0.0, "#ff8a35", "#fff8ea")):
        b.add(box(0.17, 0.1, 0.07, 0.006), "#c98a4a", at=(x, y, 0), rot=rot)
        b.add(box(0.185, 0.115, 0.012, 0.003), "#fff3dc", at=(x, y, 0.07), rot=rot, vary=0)
        for u in (-0.078, 0.078):
            b.add(cyl(0.006, 0.006, 0.17, 5), CREAM, at=(*local(x, y, rot, u, -0.045), 0), vary=0)
        for i in range(6):
            v, f = box(0.0335, 0.15, 0.01, 0.002)
            q = local(x, y, rot, -0.084 + i * 0.0336, -0.01)
            b.add((rotx(v, 0.38), f), h0 if i % 2 else h1, at=(*q, 0.18), rot=rot, vary=0, ao=False)
        for i in range(5):
            b.add(ico(0.0125, FINE), hues[(i * 3) % 8], at=(*local(x, y, rot, -0.06 + i * 0.03, -0.03), 0.092), vary=0, angle=180, ao=False)
    # Strings of lights, balloons, people.
    poles = [(-0.62, 0.1, 0.3), (0.0, 0.1, 0.36), (0.52, 0.02, 0.3)]
    for x, y, h in poles:
        b.add(cyl(0.009, 0.007, h, 6), "#7a4a2b", at=(x, y, 0), vary=0)
        b.add(ico(0.016, FINE), BRASS, at=(x, y, h), mat=GOLD, vary=0, angle=180, ao=False)
    lamp = ["#ffd84a", "#ff6f91", "#7be0ff", "#b8f36a"]
    bulbs(b, hang((-0.62, 0.1, 0.3), (0.0, 0.1, 0.36), 11, 0.05), lamp)
    bulbs(b, hang((0.0, 0.1, 0.36), (0.52, 0.02, 0.3), 9, 0.05), lamp)
    bulbs(b, hang((0.0, 0.1, 0.36), (tx, ty, 0.44), 7, 0.02), lamp)
    b.pivot("balloons", (-0.06, 0.2, 0.05))
    for i in range(7):
        a = i * 2.4
        q = 0.045 * math.sqrt(i)
        p = (-0.06 + math.cos(a) * q, 0.2 + math.sin(a) * q * 0.8, 0.3 + 0.03 * (6 - i) * 0.6)
        v, f = ico(0.033, 1 + FINE)
        b.add((v * np.array([1, 1, 1.18]), f), hues[i], at=p, node="balloons", mat=GLOSS, vary=0, angle=180, ao=False)
        b.add(tube([(p[0], p[1], p[2] - 0.036), (-0.06, 0.2, 0.05)], [0.0016, 0.0016], 3), "#ffffff", node="balloons", vary=0, ao=False)
    for x, y, c in ((-0.05, 0.19, "#2f80ed"), (0.1, 0.13, "#e5484d"), (0.15, 0.15, "#ffb627"), (0.33, 0.1, "#12a39a"), (0.4, 0.13, "#a66bd3"), (-0.2, 0.07, "#ffffff"), (-0.25, 0.09, "#ff7ac0"), (-0.52, 0.03, "#2f80ed"), (0.58, 0.05, "#ff8a35")):
        person(b, x, y, 0.0, c)
    b.finish(os.path.join(OUT, "corner-festival.glb"))


# ================================================================== Jet Travel
def corner_jet():
    """A little airport: tower, terminal, and the jet that takes players anywhere."""
    b = Builder(53)
    b.H = lambda x, y: 0.0
    glass, steel = "#4aa8d8", "#e9eef4"
    # Terminal: a glass hall under a sweeping white roof.
    x0, y0 = 0.02, 0.66
    b.add(box(0.5, 0.2, 0.03, 0.006), "#c9d3de", at=(x0, y0, 0), vary=0)
    b.add(box(0.46, 0.15, 0.15, 0.004), glass, at=(x0, y0, 0.03), mat=GLOSS, sway=[1] * len(box(0.46, 0.15, 0.15, 0.004)[0]), vary=0)
    for i in range(10):
        b.add(box(0.008, 0.156, 0.152, 0.001), steel, at=(x0 - 0.225 + i * 0.05, y0, 0.03), vary=0, ao=False)
    b.add(box(0.466, 0.156, 0.008, 0.001), steel, at=(x0, y0, 0.1), vary=0, ao=False)
    vs, fs, nn = [], [], 18
    for i in range(nn + 1):
        t = i / nn * 2 - 1
        z = 0.185 + 0.085 * math.cos(t * math.pi / 2) + 0.035 * t
        for d, e in ((-0.15, 0), (0.12, 0), (0.12, 0.016), (-0.15, 0.016)):
            vs.append((x0 + t * 0.29, y0 + d, z + e))
    for i in range(nn):
        for k in range(4):
            fs.append((i * 4 + k, i * 4 + (k + 1) % 4, i * 4 + 4 + (k + 1) % 4, i * 4 + 4 + k))
    fs += [(3, 2, 1, 0), tuple(nn * 4 + k for k in range(4))]
    b.add((np.array(vs), [q[::-1] for q in fs]), "#ffffff", angle=40, vary=0, mat=GLOSS)
    # Control tower: a waisted shaft, a glass cab, a dish that turns.
    tx, ty = -0.43, 0.38
    b.add(cyl(0.13, 0.12, 0.03, 20), "#c9d3de", at=(tx, ty, 0), vary=0)
    b.add(lathe([(0.075, 0), (0.05, 0.1), (0.042, 0.24), (0.05, 0.36), (0.085, 0.43)], 20), "#ffffff", at=(tx, ty, 0.03), angle=50, vary=0, grad=(0.85, 1.04))
    for h in (0.12, 0.2, 0.28):
        b.add(lathe([(0.0535 - 0.01 * (h > 0.15), 0), (0.0535 - 0.01 * (h > 0.15), 0.022)], 20, False), "#ff7a3d", at=(tx, ty, 0.03 + h), vary=0, ao=False)
    b.add(lathe([(0.1, 0), (0.105, 0.016), (0.1, 0.03)], 20), "#ff7a3d", at=(tx, ty, 0.458), vary=0, angle=40)
    cab = lathe([(0.088, 0), (0.115, 0.09)], 12, False)
    b.add(cab, glass, at=(tx, ty, 0.488), mat=GLOSS, sway=[1] * len(cab[0]), vary=0, angle=20)
    for i in range(12):
        a = i / 12 * math.tau
        b.add(tube([(tx + math.cos(a) * 0.089, ty + math.sin(a) * 0.089, 0.488), (tx + math.cos(a) * 0.117, ty + math.sin(a) * 0.117, 0.578)], [0.0045, 0.0045], 4), steel, vary=0, ao=False)
    b.add(lathe([(0.125, 0), (0.13, 0.014), (0.1, 0.03), (0.03, 0.042), (0.001, 0.042)], 20), "#ffffff", at=(tx, ty, 0.576), vary=0, angle=35)
    b.add(cyl(0.008, 0.008, 0.05, 6), steel, at=(tx, ty, 0.615), vary=0, ao=False)
    b.pivot("radar", (tx, ty, 0.66))
    dish = lathe([(0.004, 0), (0.04, 0.012), (0.066, 0.034)], 16, False)
    v = rotx(dish[0] * np.array([1.15, 0.72, 1]), math.pi / 2)
    b.add((v, dish[1] + [q[::-1] for q in dish[1]]), "#ff7a3d", at=(tx, ty + 0.012, 0.67), node="radar", vary=0, angle=70, ao=False)
    b.add(cyl(0.012, 0.012, 0.02, 8), INK, at=(tx, ty, 0.652), node="radar", vary=0, ao=False)
    b.add(cyl(0.003, 0.002, 0.13, 4), RED, at=(tx + 0.07, ty, 0.6), vary=0, ao=False)
    b.add(ico(0.01, FINE), "#ff3b3b", at=(tx + 0.07, ty, 0.735), mat=GLOW, vary=0, ao=False, angle=180)
    # The jet, nose toward the runway on the tile's painting.
    b.pivot("jet", (0.27, 0.3, 0.05))
    airliner(b, 0.27, 0.3, 0.03, -2.45, 1.12, "#ff7a3d", node="jet")
    for u, w in ((0.22, 0), (-0.03, 0.05), (-0.03, -0.05)):
        p = local(0.27, 0.3, -2.45, u * 1.12, w * 1.12)
        b.add(cyl(0.013, 0.013, 0.06, 8), "#2b2f3a", at=(*p, 0.0), node="jet", vary=0, ao=False)
    # Steps, a baggage train, a windsock, lamps along the runway.
    sx, sy, sr = 0.415, 0.24, -0.88
    for i in range(6):
        b.add(box(0.05, 0.02, 0.012 + i * 0.0125, 0.002), "#ffb627", at=(*local(sx, sy, sr, 0, 0.0 + i * 0.02), 0), rot=sr, vary=0.03, ao=False)
    for i, c in enumerate(("#ffb627", "#8fa3bb", "#8fa3bb")):
        p = local(-0.12, 0.33, 0.35, -i * 0.085, 0)
        b.add(box(0.066, 0.045, 0.022, 0.005), c, at=(*p, 0.01), rot=0.35, vary=0)
        for u in (-0.02, 0.02):
            for w in (-0.022, 0.022):
                q = local(*p, 0.35, u, w)
                b.add(ico(0.0095, FINE), "#22252e", at=(*q, 0.009), vary=0, angle=180, ao=False)
        if i:
            for k in range(3):
                q = local(*p, 0.35, -0.02 + k * 0.02, 0)
                b.add(box(0.017, 0.034, 0.018 + 0.008 * (k % 2), 0.003), ["#e5484d", "#2f80ed", "#8b5cd6", "#12a39a", "#ff8a35", "#5a3d2b"][(i * 3 + k) % 6], at=(*q, 0.03), rot=0.35, vary=0, ao=False)
        else:
            q = local(*p, 0.35, -0.014, 0)
            b.add(box(0.03, 0.036, 0.03, 0.004), "#4aa8d8", at=(*q, 0.03), rot=0.35, mat=GLOSS, vary=0, ao=False)
    wx, wy = 0.62, 0.24
    b.add(cyl(0.007, 0.006, 0.26, 6), steel, at=(wx, wy, 0), vary=0)
    for i in range(5):
        r0, r1 = 0.032 - i * 0.0036, 0.032 - (i + 1) * 0.0036
        v, f = lathe([(r0, i * 0.03), (r1, (i + 1) * 0.03)], 10, False)
        v = v[:, [2, 1, 0]]
        v[:, 2] -= v[:, 0] ** 2 * 1.4
        b.add((v, f + [q[::-1] for q in f]), "#ffffff" if i % 2 else "#ff7a3d", at=(wx, wy, 0.25), vary=0, ao=False, angle=60)
    for i in range(9):
        t = i / 8
        x = lerp(-0.74, 0.74, t)
        for y in (-0.065, 0.155):
            if abs(x) + abs(y) < 0.93:
                b.add(cyl(0.011, 0.009, 0.012, 8), INK, at=(x, y, 0), vary=0, ao=False)
                b.add(ico(0.0105, FINE), "#fff2b0" if y < 0 else "#7be0ff", at=(x, y, 0.017), mat=GLOW, vary=0, ao=False, angle=180)
    for x, y, c in ((0.36, 0.13, "#2f80ed"), (0.39, 0.12, "#e5484d"), (0.42, 0.13, "#12a39a"), (-0.21, 0.5, "#ff8a35"), (-0.17, 0.49, "#ffffff")):
        person(b, x, y, 0.0, c)
    for x in (-0.24, 0.31):
        bush(b, x, 0.6, 0.45, 0.0)
    b.finish(os.path.join(OUT, "corner-jet.glb"))


for fn in (corner_start, corner_island, corner_festival, corner_jet):
    if not ONLY or fn.__name__ in ONLY:
        fn()
