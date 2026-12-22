# The board's frame and the four Wonders that stand on it. Run:
#   blender -b --factory-startup --python board.py -- <out_dir> [name ...]
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *  # noqa: F401,F403

argv = sys.argv[sys.argv.index("--") + 1 :]
OUT, ONLY = argv[0], argv[1:]

# ================================================================== Board frame
HALF = 10.38 / 2  # BOARD_SIZE in layout.ts
LAGOON = HALF - 1.45  # inner edge of the ring of tiles
ROUND = 0.24  # corner radius where the frame meets the tiles; it grows outward
ARC = 9


def contour(o):
    """The rounded square `o` outside the tiles: points anticlockwise, starting at the front-left corner."""
    r, c = ROUND + o, HALF - ROUND
    pts = []
    for k, (sx, sy) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
        for i in range(ARC):
            a = math.pi + k * math.pi / 2 + i / (ARC - 1) * math.pi / 2
            pts.append((sx * c + math.cos(a) * r, sy * c + math.sin(a) * r))
    return pts


def side(k, s, o):
    """Point `s` along side k (0 is the front), `o` outside the tiles."""
    return local(0, 0, k * math.pi / 2, s, -(HALF + o))


def frame():
    """A harbour terrace: marble arches over a wet stone foot, a gold rail and a lacquer band in the world's colour."""
    b = Builder(29)

    def sweep(profile, mat=MATTE, angle=30, node="static"):
        """Profile points (offset, height, colour), swept around the board."""
        vs, cs, fs, m, n = [], [], [], len(profile), ARC * 4
        rings = [contour(o) for o, _, _ in profile]
        for i in range(n):
            for (o, z, c), ring in zip(profile, rings):
                vs.append((*ring[i], z))
                cs.append(hexc(c))
        for i in range(n):
            j = (i + 1) % n
            for q in range(m - 1):
                fs.append((i * m + q, j * m + q, j * m + q + 1, i * m + q + 1))
        b.add((np.array(vs), fs), np.array(cs), mat=mat, angle=angle, vary=0, ao=False, node=node)

    # Bottom-up on the outside, over the top and down to the tiles.
    sweep([(0.62, -0.8, "#3f4038"), (0.62, -0.42, "#5d5a4c"), (0.61, -0.37, "#a3937a"), (0.57, -0.345, "#d9c6a4")], angle=50)
    sweep([(0.57, -0.345, "#d9c6a4"), (0.5, -0.335, "#c3ac86"), (0.5, -0.32, "#cdb894"), (0.5, -0.075, "#f4e6cb")])
    sweep([(0.5, -0.075, "#ffcf4a"), (0.545, -0.06, "#ffcf4a"), (0.575, -0.025, "#ffd75c"), (0.575, 0.01, "#ffd75c"), (0.545, 0.045, "#ffdc6a"), (0.515, 0.055, "#ffdc6a")], GOLD, 70)
    sweep([(0.515, 0.055, "#fff4dd"), (0.505, 0.095, "#fffaf0"), (0.475, 0.112, "#fffaf0"), (0.42, 0.112, "#f7e9cd")], angle=60)
    sweep([(0.42, 0.112, "#ffd257"), (0.415, 0.128, "#ffdc6a"), (0.39, 0.128, "#ffdc6a"), (0.385, 0.1, "#e0a530")], GOLD)
    sweep([(0.385, 0.1, "#ffffff"), (0.11, 0.1, "#ffffff")], GLOSS, node="lacquer")
    sweep([(0.11, 0.1, "#e0a530"), (0.105, 0.135, "#ffdc6a"), (0.075, 0.135, "#ffdc6a"), (0.055, 0.12, "#ffd257"), (0.03, 0.02, "#b8862a")], GOLD)

    # The bed the tiles are set in: its colour shows as thin joints between them.
    def ring(inner, outer, z, color, mat=MATTE):
        v = [(sx * h, sy * h, z) for h in (inner, outer) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        b.add((np.array(v, float), [(k, 4 + k, 4 + (k + 1) % 4, (k + 1) % 4) for k in range(4)][::1]), color, mat=mat, vary=0, ao=False)

    ring(LAGOON - 0.02, HALF + 0.05, 0.13, "#c98f34")

    # The quay around the pool: marble with a gold lip, one step down to the water.
    def quay(profile, mat=MATTE, angle=30):
        vs, cs, fs, m = [], [], [], len(profile)
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            for o, z, c in profile:
                vs.append((sx * (LAGOON - o), sy * (LAGOON - o), z))
                cs.append(hexc(c))
        for k in range(4):
            j = (k + 1) % 4
            for q in range(m - 1):
                fs.append((k * m + q, j * m + q, j * m + q + 1, k * m + q + 1))
        b.add((np.array(vs), fs), np.array(cs), mat=mat, angle=angle, vary=0, ao=False)

    quay([(-0.02, 0.05, "#b8862a"), (0.0, 0.135, "#ffd257"), (0.035, 0.135, "#ffdc6a"), (0.04, 0.09, "#e0a530")], GOLD)
    quay([(0.04, 0.09, "#fff4dd"), (0.115, 0.085, "#f9ecd2"), (0.13, 0.06, "#e6d2ab"), (0.13, -0.02, "#8f8a6e"), (0.13, -0.12, "#5a6a5a")])

    # A golden running wave inlaid in the lacquer.
    pitch = 0.33
    n = int(2 * (HALF - 0.2) / pitch)
    curl = [(-0.165, -0.055)]
    for i in range(15):  # up the back of the wave and round into its curl
        t = i / 14
        a = math.radians(250 - 560 * t)
        r = lerp(0.098, 0.018, t**0.8)
        curl.append((0.005 + math.cos(a) * r, 0.018 + math.sin(a) * r * 0.86))
    width = [0.012] + [lerp(0.017, 0.009, i / 14) for i in range(15)]
    vs, fs = [], []
    for i, (x, y) in enumerate(curl):
        p, q = curl[max(i - 1, 0)], curl[min(i + 1, len(curl) - 1)]
        d = np.array([q[0] - p[0], q[1] - p[1]])
        d /= np.linalg.norm(d)
        for s in (-1, 1):
            vs.append((x - d[1] * s * width[i], y + d[0] * s * width[i], 0.0))
        if i:
            k = i * 2
            fs.append((k - 2, k, k + 1, k - 1))
    wave = (np.array(vs), fs)
    if np.cross(wave[0][fs[0][1]] - wave[0][fs[0][0]], wave[0][fs[0][2]] - wave[0][fs[0][0]])[2] < 0:
        wave = (wave[0], [f[::-1] for f in fs])
    line = box(2 * (HALF - 0.12), 0.014, 0.006, 0.0)
    # One side only from here to the rocks: the game turns the "side" part four times (board3d.ts), which saves half the download.
    k = a = 0
    for i in range(n):
        x, y = side(k, (i - (n - 1) / 2) * pitch, 0.245)
        b.add(wave, "#ffdc6a", at=(x, y, 0.108), rot=a, mat=GOLD, vary=0, ao=False, node="side")
    for o in (0.15, 0.345):
        b.add(line, "#ffd257", at=(*side(k, 0, o), 0.1), rot=a, mat=GOLD, vary=0, ao=False, node="side")

    # Arches: a dark vault behind each, gold keystones, marble piers with lamps between them.
    bays = 13
    step = 2 * (HALF - 0.22) / bays
    w, h, z0 = step * 0.62, 0.2, -0.325
    hood = [(-w / 2, 0), (w / 2, 0)] + [(math.cos(t) * w / 2, h * 0.42 + math.sin(t) * h * 0.58) for t in np.linspace(0, math.pi, 9)]
    for i in range(bays):
        s = (i - (bays - 1) / 2) * step
        x, y = side(k, s, 0.503)
        b.add((np.array([(px, 0, pz) for px, pz in hood]), [tuple(range(len(hood)))]), "#24496b", at=(x, y, z0), rot=a, mat=GLOSS, sway="lit", vary=0.12, ao=False, node="side")
        edge = [(px * 1.06, -0.004, pz * 1.05) for px, pz in [(-w / 2, 0)] + hood[2:][::-1] + [(w / 2, 0)]]
        b.add(tube(edge, 0.014, 4), "#fff6e2", at=(x, y, z0), rot=a, angle=80, vary=0, ao=False, node="side")
        b.add(box(0.05, 0.035, 0.055, 0.004), "#ffd257", at=(*side(k, s, 0.51), z0 + h * 0.96), rot=a, mat=GOLD, vary=0, ao=False, node="side")
    for i in range(bays + 1):
        s = (i - bays / 2) * step
        b.add(box(0.1, 0.05, 0.25, 0.006), "#fff1d6", at=(*side(k, s, 0.51), -0.33), rot=a, vary=0.02, ao=False, node="side")
        b.add(box(0.13, 0.075, 0.03, 0.005), "#ffd257", at=(*side(k, s, 0.515), -0.115), rot=a, mat=GOLD, vary=0, ao=False, node="side")
        b.add(ico(0.026, 1), "#ffc65c", at=(*side(k, s, 0.548), -0.19), mat=GLOW, vary=0, ao=False, node="side")
    # Rocks and weed at the waterline, where the swell works on the foot.
    clusters = [((q + 0.2 + b.rnd.random() * 0.6) / 5 * 2 - 1) * HALF for q in range(5)]
    for i in range(24):
        first = i < 5
        s = clusters[i % 5] + (0 if first else (b.rnd.random() - 0.5) * 0.55)
        size = 0.13 + b.rnd.random() * 0.05 if first else 0.045 + b.rnd.random() * 0.07
        x, y = side(k, s, 0.62 + b.rnd.random() * (0.03 if first else 0.13))
        v, f = ico(size, 1, 0.2, b.rnd.random() * 60, 0.75)
        b.add((v, f), b.rnd.choice(["#6d6a5c", "#7f7a69", "#57604a", "#8a8069"]), at=(x, y, -0.47), rot=b.rnd.random() * 6, angle=30, grad=(0.55, 1.25), ao=False, node="side")

    # A gold compass boss with a jewel on every corner.
    for k in range(4):
        r = (ROUND + 0.25) / math.sqrt(2)
        c = HALF - ROUND
        a = -3 * math.pi / 4 + k * math.pi / 2
        x, y = [(-1, -1), (1, -1), (1, 1), (-1, 1)][k]
        x, y = x * (c + r), y * (c + r)
        b.add(lathe([(0.19, 0), (0.19, 0.03), (0.165, 0.05), (0.14, 0.05), (0.13, 0.035)], 28), "#ffdc6a", at=(x, y, 0.095), mat=GOLD, angle=50, vary=0, ao=False)
        b.add(lathe([(0.135, 0), (0.12, 0.004)], 24), "#ffffff", at=(x, y, 0.128), mat=GLOSS, node="lacquer", vary=0, ao=False)
        star = []
        for i in range(16):
            t = a + i * math.pi / 8
            R = 0.03 if i % 2 else (0.125 if i % 4 == 0 else 0.08)
            star.append((math.cos(t) * R, math.sin(t) * R, 0.0))
        star.append((0, 0, 0.022))
        b.add((np.array(star), [(i, (i + 1) % 16, 16) for i in range(16)]), "#ffe27a", at=(x, y, 0.134), mat=GOLD, angle=5, vary=0, ao=False)
        b.add(lathe([(0.036, 0), (0.03, 0.016), (0.014, 0.028), (0.001, 0.031)], 12), "#ff5a5f", at=(x, y, 0.147), mat=GLOSS, angle=60, vary=0, ao=False)
    b.finish(os.path.join(OUT, "frame.glb"))


# ================================================================== Wonders
# Each stands on a round plot (radius 0.46) and has four stages: node "static" is always there, "t2", "t3" and "t4" join
# it as the owner collects more Wonders. "owner" and "owner3" are white and take the owner's colour in the game.
G = 0.075  # height of the ground


def plot(b, ground, rim="#d9ccb2", seed=0):
    b.add(lathe([(0.47, 0), (0.475, 0.03), (0.455, 0.05), (0.44, 0.05)], 36), rim, angle=50, vary=0)
    b.add(lathe([(0.482, 0.012), (0.49, 0.02), (0.482, 0.036)], 36, False), "#ffffff", node="owner", mat=GLOSS, angle=60, vary=0, ao=False)
    v, f = [], []
    rings = [0, 0.09, 0.18, 0.27, 0.36, 0.445]
    n = Noise(seed)
    for r in rings:
        for i in range(30):
            a = i / 30 * math.tau
            x, y = math.cos(a) * r, math.sin(a) * r
            v.append((x, y, G - (0.028 if r > 0.44 else 0) + (float(n(x * 6, y * 6)) - 0.5) * 0.03 * (r < 0.4)))
    for k in range(len(rings) - 1):
        for i in range(30):
            j = (i + 1) % 30
            f.append((k * 30 + i, (k + 1) * 30 + i, (k + 1) * 30 + j, k * 30 + j))
    b.add((np.array(v), f), ground, mat=GROUND, angle=60, vary=0)
    # Stage 2: a gold band. Stage 3: banners in the owner's colour. Stage 4: a second band and lamps all round.
    b.add(lathe([(0.476, 0.034), (0.482, 0.052), (0.47, 0.062), (0.452, 0.052)], 36, False), "#ffd257", node="t2", mat=GOLD, angle=70, vary=0, ao=False)
    for i, a in enumerate((-2.62, -0.52)):
        x, y = math.cos(a) * 0.4, math.sin(a) * 0.4
        b.add(cyl(0.009, 0.007, 0.44, 6), "#ffd257", at=(x, y, 0.05), node="t3", mat=GOLD, vary=0, ao=False)
        b.add(ico(0.018, 1), "#ffdc6a", at=(x, y, 0.5), node="t3", mat=GOLD, vary=0, ao=False)
        cloth = np.array([(0, 0, 0), (0.12, -0.012, 0), (0.12, -0.012, -0.2), (0.06, 0.012, -0.155), (0, 0, -0.2), (0.06, 0.012, 0)], float)
        cloth[:, 0] *= -1 if i == 0 else 1
        b.add((cloth, [(0, 4, 3, 5), (5, 3, 2, 1)] if i == 0 else [(0, 4, 3, 5), (5, 3, 2, 1)]), "#ffffff", at=(x, y, 0.47), node="owner3", vary=0, ao=False, sway=np.array([0, 0.5, 0.9, 0.7, 0.3, 0.3]))
    for i in range(10):
        a = i / 10 * math.tau + 0.3
        x, y = math.cos(a) * 0.463, math.sin(a) * 0.463
        b.add(lathe([(0.014, 0), (0.007, 0.012), (0.007, 0.05), (0.016, 0.056)], 6), "#ffd257", at=(x, y, 0.045), node="t4", mat=GOLD, vary=0, ao=False)
        b.add(ico(0.021, 1), "#ffd98a", at=(x, y, 0.118), node="t4", mat=GLOW, vary=0, ao=False)
    b.H = lambda x, y: G


def person(b, x, y, color, node, z=G):
    b.add(lathe([(0.011, 0), (0.013, 0.014), (0.007, 0.032)], 6), color, at=(x, y, z), node=node, vary=0.1, ao=False)
    b.add(ico(0.0095, 1), "#e8b48a", at=(x, y, z + 0.04), node=node, vary=0.1, angle=180, ao=False)


def crowd(b, spots, node):
    for i, (x, y) in enumerate(spots):
        person(b, x, y, ["#e5484d", "#2f80ed", "#ffb627", "#12a39a", "#a66bd3", "#ffffff"][i % 6], node)


def pyramids():
    b = Builder(3)
    plot(b, "#efcf8c", seed=4)

    def pyramid(x, y, w, h, node, rot=0.0):
        n = max(5, int(h / 0.027))
        for i in range(n):
            t = i / n
            tone = hexc("#e6bd76") * (0.93 + 0.13 * (i % 2)) * (0.92 + b.rnd.random() * 0.12)
            ww = w * (1 - t)
            b.add(box(ww, ww, h / n + 0.004, 0.003), tone, at=(x, y, G - 0.012 + h * t), rot=rot, node=node, vary=0.02)
        top = w / n
        b.add(roof(top * 1.3, top * 1.3, h / n * 1.5, top=0.001, seg=1), "#fff0cc", at=(x, y, G - 0.012 + h * (1 - 1 / n)), rot=rot, node=node, angle=20)

    def cap(x, y, w, h, rot=0.0):
        k = 0.36
        b.add(roof(w * k * 1.12, w * k * 1.12, h * k * 1.1, top=0.001, seg=1), "#ffd34d", at=(x, y, G + h * (1 - k) - 0.01), rot=rot, node="t4", mat=GOLD, angle=20, vary=0, ao=False)

    big, mid, small = (-0.03, 0.12, 0.5, 0.42), (0.27, -0.08, 0.27, 0.22), (-0.3, -0.05, 0.19, 0.15)
    pyramid(*big, "static", 0.5)
    b.add(box(0.05, 0.02, 0.06, 0.003), "#5a3d24", at=(-0.12, -0.115, G), rot=0.5)
    pyramid(*mid, "t2", 0.42)
    pyramid(*small, "t3", 0.6)
    # The Sphinx, lying in front of the great pyramid.
    sx, sy = -0.06, -0.27
    skin, dark = "#dba95f", "#b98242"
    b.add(box(0.22, 0.085, 0.06, 0.018), skin, at=(sx + 0.035, sy, G), node="t2")
    b.add(ico(0.05, 2, 0, 0, 0.9), skin, at=(sx + 0.13, sy, G + 0.045), node="t2", angle=180)
    for s in (-1, 1):
        b.add(box(0.12, 0.026, 0.028, 0.008), skin, at=(sx - 0.12, sy + s * 0.03, G), node="t2")
    b.add(box(0.07, 0.07, 0.06, 0.014), skin, at=(sx - 0.055, sy, G + 0.045), node="t2")
    b.add(lathe([(0.052, 0), (0.058, 0.03), (0.045, 0.07), (0.018, 0.085)], 10), "#4d7fb0", at=(sx - 0.05, sy, G + 0.085), node="t2", angle=50)
    b.add(lathe([(0.053, 0.012), (0.0595, 0.03), (0.0555, 0.045)], 10, False), "#ffd257", at=(sx - 0.05, sy, G + 0.085), node="t2", mat=GOLD, vary=0)
    b.add(ico(0.034, 2), "#e7b871", at=(sx - 0.077, sy, G + 0.12), node="t2", angle=180)
    b.add(box(0.012, 0.012, 0.03, 0.003), dark, at=(sx - 0.112, sy, G + 0.075), node="t2")
    # Obelisks, palms and visitors.
    for x, y, h in ((0.1, -0.36, 0.2), (0.21, -0.32, 0.17)):
        b.add(box(0.05, 0.05, 0.02, 0.004), "#c89a58", at=(x, y, G - 0.005), node="t3")
        b.add(roof(0.036, 0.036, h, top=0.011, seg=1), "#e2b470", at=(x, y, G + 0.012), node="t3", angle=20)
        b.add(roof(0.024, 0.024, 0.026, top=0.001, seg=1), "#ffd34d", at=(x, y, G + 0.011 + h), node="t3", mat=GOLD, angle=20, vary=0)
    palm(b, 0.38, 0.14, 0.42, G - 0.01, 0.4)
    palm(b, -0.36, 0.2, 0.46, G - 0.01, 2.6)
    crowd(b, [(-0.2, -0.3), (-0.17, -0.34), (0.02, -0.39), (0.31, -0.26), (-0.28, -0.24)], "t3")
    for p, r in ((big, 0.5), (mid, 0.42), (small, 0.6)):
        cap(*p, r)
    for i in range(5):
        a = b.rnd.random() * 6.3
        rock(b, math.cos(a) * 0.38, math.sin(a) * 0.38, 0.018, G, "#d1a562")
    b.finish(os.path.join(OUT, "pyramids.glb"))


def machu_picchu():
    b = Builder(5)
    plot(b, "#6cab3c", "#b9b0a0", seed=9)
    n = Noise(12)

    def crag(x, y, r, h, node, seed, squash=1.0):
        """A steep green peak with bare rock where it is steepest."""
        v, f, c = [], [], []
        rings, seg = 13, 22
        for k in range(rings):
            t = k / (rings - 1)
            for i in range(seg):
                a = i / seg * math.tau
                q = float(n(math.cos(a) * 1.6 + seed, math.sin(a) * 1.6 + t * 2.2, 1.0, 3))
                rad = r * (1 - t) ** 0.72 * (0.72 + q * 0.62) + 0.004
                v.append((x + math.cos(a) * rad, y + math.sin(a) * rad * squash, h * t**0.94))
                c.append(hexc("#4b8c34") * (0.75 + q * 0.55) if q > 0.47 or t < 0.12 else hexc("#8d877b") * (0.72 + q * 0.6))
        for k in range(rings - 1):
            for i in range(seg):
                j = (i + 1) % seg
                f.append((k * seg + i, k * seg + j, (k + 1) * seg + j, (k + 1) * seg + i))
        b.add((np.array(v), f), np.array(c), at=(0, 0, G - 0.02), node=node, mat=GROUND, angle=50, vary=0)

    crag(0.09, 0.24, 0.24, 0.62, "static", 2.0, 0.75)
    crag(-0.27, 0.22, 0.17, 0.32, "t2", 6.0, 0.8)
    crag(0.36, 0.12, 0.13, 0.26, "t3", 11.0, 0.9)
    # Farming terraces: green steps behind dry-stone walls, curving with the hill.
    levels = 5
    for k in range(levels):
        r0 = lerp(0.36, 0.17, k / (levels - 1))
        z = G + k * 0.036
        prof = [(r0, 0), (r0, 0.036), (r0 - 0.012, 0.04), (0.01, 0.04)]
        for (o0, h0), (o1, h1), col in ((prof[0], prof[1], "#b9ad96"), (prof[1], prof[2], "#d8cdb4"), (prof[2], prof[3], "#7cbf45")):
            vs, fs = [], []
            seg = 26
            for i in range(seg):
                a = i / seg * math.tau
                wob = 1 + 0.05 * math.sin(a * 3 + k)
                for o, hh in ((o0, h0), (o1, h1)):
                    vs.append((math.cos(a) * o * wob * 1.02, 0.02 + math.sin(a) * o * wob * 0.86, z + hh))
            for i in range(seg):
                j = (i + 1) % seg
                fs.append((i * 2, j * 2, j * 2 + 1, i * 2 + 1))
            b.add((np.array(vs), fs), col, mat=MATTE, angle=40, vary=0.06)
    top = G + levels * 0.036

    def stone_house(x, y, z, node, rot=0.0, s=1.0, roofed=True):
        b.add(box(0.1 * s, 0.07 * s, 0.055 * s, 0.003), "#cbbfa6", at=(x, y, z), rot=rot, node=node, vary=0.08)
        b.add(box(0.02 * s, 0.075 * s, 0.03 * s, 0.001), "#4a3b2c", at=(x, y, z), rot=rot, node=node, vary=0)
        if roofed:
            b.add(gable(0.115 * s, 0.1 * s, 0.062 * s, 0.012), "#cf9a3f", at=(x, y, z + 0.052 * s), rot=rot, node=node, mat=ROOF, sway="thatch", vary=0.1)
        for q in (-1, 1):
            px, py = local(x, y, rot, q * 0.047 * s, 0)
            b.add(prism(0.008, 0.07 * s, 0.05 * s), "#cbbfa6", at=(px, py, z + 0.05 * s), rot=rot, node=node, ao=False)

    stone_house(-0.05, -0.02, top, "static", 0.2, 1.15)
    stone_house(0.09, 0.0, top, "static", -0.15, 1.0)
    for x, y, k, r_ in ((-0.17, -0.12, 2, 0.3), (0.02, -0.17, 2, 0.0), (0.18, -0.11, 2, -0.35)):
        stone_house(x, y, G + (k + 1) * 0.036, "t2", r_, 0.95)
    for x, y, k, r_ in ((-0.26, -0.1, 0, 0.5), (-0.1, -0.27, 0, 0.1), (0.13, -0.26, 0, -0.2), (0.28, -0.12, 0, -0.5)):
        stone_house(x, y, G + (k + 1) * 0.036, "t3", r_, 0.85)
    # The stairway down the middle, llamas, and clouds that hang on the peak.
    for i in range(9):
        b.add(box(0.05, 0.026, 0.02, 0.002), "#e3d9c2", at=(-0.045 + i * 0.004, -0.33 + i * 0.024, G + i * 0.0195 - 0.004), vary=0.05)

    def llama(x, y, z, rot, node, color):
        def at(u, v, w):
            return (*local(x, y, rot, u, v), z + w)

        b.add(box(0.05, 0.024, 0.024, 0.008), color, at=at(0, 0, 0.022), rot=rot, node=node, vary=0)
        b.add(box(0.013, 0.013, 0.045, 0.004), color, at=at(0.024, 0, 0.035), rot=rot, node=node, vary=0)
        b.add(box(0.024, 0.014, 0.014, 0.004), color, at=at(0.032, 0, 0.072), rot=rot, node=node, vary=0)
        b.add(box(0.026, 0.028, 0.006, 0.002), "#e5484d", at=at(-0.002, 0, 0.044), rot=rot, node=node, vary=0)
        for u in (-0.018, 0.018):
            for v in (-0.008, 0.008):
                b.add(box(0.006, 0.006, 0.026, 0.001), color, at=at(u, v, 0), rot=rot, node=node, vary=0)

    llama(0.24, -0.33, G, 2.8, "t2", "#f3ead8")
    llama(-0.27, -0.3, G, 0.4, "t3", "#c99b6a")
    crowd(b, [(0.08, -0.36), (0.12, -0.34), (-0.12, -0.36)], "t3")
    for x, y, z, s in ((0.24, 0.12, 0.42, 1.0), (-0.1, 0.12, 0.5, 0.75)):
        for i in range(5):
            b.add(ico(0.045 * s * (1 - abs(i - 2) * 0.22), 2, 0, 0, 0.72), "#ffffff", at=(x + (i - 2) * 0.042 * s, y, z + (0.01 if i % 2 else 0)), node="t3", angle=180, vary=0, ao=False)
    # Stage 4: the golden sun of the Incas over the citadel.
    b.add(cyl(0.013, 0.01, 0.15, 6), "#ffd257", at=(0.02, 0.02, top + 0.04), node="t4", mat=GOLD, vary=0, ao=False)
    cz = top + 0.27
    v, f = [(0, -0.018, 0)], []
    for i in range(32):
        a = i / 32 * math.tau
        R = 0.072 if i % 2 else 0.115
        v.append((math.cos(a) * R, 0, math.sin(a) * R))
        f.append((0, 1 + i, 1 + (i + 1) % 32))
        f.append((0, 1 + (i + 1) % 32, 1 + i))
    b.add((np.array(v), f), "#ffd34d", at=(0.02, 0.02, cz), node="t4", mat=GOLD, angle=10, vary=0, ao=False)
    disc = rotx(lathe([(0.062, 0), (0.05, 0.02), (0.02, 0.03), (0.001, 0.031)], 20)[0], math.pi / 2)
    b.add((disc, lathe([(0.062, 0), (0.05, 0.02), (0.02, 0.03), (0.001, 0.031)], 20)[1]), "#ffe27a", at=(0.02, 0.008, cz), node="t4", mat=GOLD, angle=50, vary=0, ao=False)
    b.finish(os.path.join(OUT, "machu-picchu.glb"))


def great_wall():
    b = Builder(7)
    plot(b, "#74ad42", "#c9bda5", seed=15)
    nz = Noise(21)

    def land(x, y):
        return G + 0.17 * math.exp(-(((x + 0.2) / 0.2) ** 2) - ((y - 0.12) / 0.17) ** 2) + 0.13 * math.exp(-(((x - 0.22) / 0.2) ** 2) - ((y - 0.08) / 0.2) ** 2) + 0.05 * math.exp(-((x / 0.15) ** 2) - ((y + 0.16) / 0.13) ** 2)

    N_ = 34
    q = np.linspace(-0.42, 0.42, N_)
    v, f, c, idx = [], [], [], {}
    for i, x in enumerate(q):
        for j, y in enumerate(q):
            if math.hypot(x, y) < 0.42:
                idx[(i, j)] = len(v)
                t = float(nz(x, y, 9, 3))
                v.append((x, y, land(x, y) + 0.004 - 0.05 * smooth(math.hypot(x, y), 0.36, 0.43)))
                c.append(hexc("#5f9c37") * (0.75 + t * 0.6))
    for i in range(N_ - 1):
        for j in range(N_ - 1):
            quad = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            if all(p in idx for p in quad):
                f.append(tuple(idx[p] for p in quad))
    b.add((np.array(v), f), np.array(c), mat=GROUND, angle=80, vary=0)

    def tower(x, y, node, s=1.0, rot=0.0):
        z = land(x, y) - 0.03
        b.add(roof(0.17 * s, 0.17 * s, 0.17 * s, top=0.068 * s, seg=1), "#c8b795", at=(x, y, z), rot=rot, node=node, angle=20)
        b.add(box(0.165 * s, 0.165 * s, 0.018 * s, 0.003), "#e4d6b8", at=(x, y, z + 0.165 * s), rot=rot, node=node)
        for k in range(4):
            for u in (-0.066, -0.022, 0.022, 0.066):
                px, py = local(x, y, rot + k * math.pi / 2, u * s, -0.075 * s)
                b.add(box(0.026 * s, 0.014 * s, 0.026 * s, 0.002), "#d6c6a4", at=(px, py, z + 0.182 * s), rot=rot + k * math.pi / 2, node=node, vary=0.06, ao=False)
            for u in (-0.036, 0.036):
                px, py = local(x, y, rot + k * math.pi / 2, u * s, -0.077 * s)
                b.add(box(0.026 * s, 0.012, 0.038 * s, 0.001), "#4b3a2a", at=(px, py, z + 0.095 * s), rot=rot + k * math.pi / 2, node=node, vary=0, ao=False)
        b.add(box(0.1 * s, 0.1 * s, 0.055 * s, 0.004), "#b5432f", at=(x, y, z + 0.183 * s), rot=rot, node=node)
        b.add(roof(0.17 * s, 0.17 * s, 0.075 * s, upturn=0.016 * s, curve=1.4, top=0.012 * s, seg=4), "#4f7268", at=(x, y, z + 0.235 * s), rot=rot, node=node, mat=ROOF, angle=35)
        b.add(lathe([(0.012, 0), (0.016, 0.012), (0.004, 0.024), (0.001, 0.045)], 8), "#ffd257", at=(x, y, z + 0.3 * s), scale=s, node=node, mat=GOLD, vary=0, ao=False)
        return z

    def wall(points, node):
        """A crenellated wall that follows the hills through the given points."""
        p = np.array(points, float)
        d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        n_ = max(4, int(d[-1] / 0.028))
        t = np.linspace(0, d[-1], n_)
        # Catmull-Rom would do; a smoothed polyline is enough at this size.
        xs, ys = np.interp(t, d, p[:, 0]), np.interp(t, d, p[:, 1])
        for _ in range(6):
            xs[1:-1] = (xs[:-2] + xs[1:-1] * 2 + xs[2:]) / 4
            ys[1:-1] = (ys[:-2] + ys[1:-1] * 2 + ys[2:]) / 4
        for i in range(n_ - 1):
            x, y = (xs[i] + xs[i + 1]) / 2, (ys[i] + ys[i + 1]) / 2
            a = math.atan2(ys[i + 1] - ys[i], xs[i + 1] - xs[i])
            L = math.hypot(ys[i + 1] - ys[i], xs[i + 1] - xs[i])
            z = land(x, y)
            b.add(box(L * 1.12, 0.062, 0.125, 0.002), "#cdbd9b", at=(x, y, z - 0.05), rot=a, node=node, vary=0.05)
            for s in (-1, 1):
                px, py = local(x, y, a, 0, s * 0.03)
                b.add(box(L * (0.6 if i % 2 else 1.1), 0.011, 0.03 if i % 2 else 0.014, 0.001), "#e0d2b2", at=(px, py, z + 0.074), rot=a, node=node, vary=0.04, ao=False)

    tower(-0.19, 0.12, "static", 1.12, 0.35)
    wall([(-0.44, 0.17), (-0.32, 0.19), (-0.19, 0.12), (-0.08, 0.0)], "static")
    wall([(-0.08, 0.0), (0.03, -0.09), (0.13, -0.03), (0.22, 0.1)], "t2")
    tower(0.22, 0.1, "t2", 1.02, -0.3)
    wall([(0.22, 0.1), (0.33, 0.05), (0.38, -0.06), (0.3, -0.2), (0.16, -0.28), (0.02, -0.32)], "t3")
    tower(0.02, -0.31, "t3", 0.86, 0.15)
    for i, (x, y, s, node) in enumerate(((-0.33, 0.0, 0.5, "static"), (-0.27, -0.12, 0.42, "static"), (0.03, 0.27, 0.55, "static"), (0.36, 0.2, 0.42, "static"), (-0.18, -0.24, 0.46, "static"), (0.12, 0.3, 0.42, "static"), (-0.05, -0.17, 0.34, "static"))):
        pine(b, x, y, s, land(x, y) - 0.01)
    crowd(b, [(-0.12, -0.34), (-0.16, -0.32), (0.16, -0.38), (0.22, -0.34)], "t3")
    # Stage 4: a golden dragon that winds over the wall.
    path = []
    for i in range(44):
        t = i / 43
        x = lerp(0.34, -0.3, t)
        y = -0.02 + 0.1 * math.sin(t * math.tau * 1.5)
        path.append((x, y, land(x, y) + 0.17 + 0.05 * math.sin(t * math.tau * 2.5) + 0.1 * t))
    rad = [0.006 + 0.022 * math.sin(math.pi * min(1, (i / 43) * 0.94 + 0.02)) ** 0.7 for i in range(44)]
    b.add(tube(path, rad, 8), "#ffd34d", node="t4", mat=GOLD, angle=80, vary=0, ao=False)
    for i in range(2, 42, 2):
        p = np.array(path[i]) + np.array([0, 0, rad[i] * 0.8])
        b.add(roof(0.016, 0.006, 0.02, top=0.001, seg=1), "#ff7a2f", at=p, node="t4", mat=GLOSS, vary=0, ao=False)
    h = np.array(path[-1])
    b.add(ico(0.034, 2, 0, 0, 0.8), "#ffd34d", at=h + np.array([-0.012, 0, 0.004]), node="t4", mat=GOLD, angle=180, vary=0, ao=False)
    b.add(box(0.05, 0.034, 0.02, 0.006), "#ffd34d", at=h + np.array([-0.045, 0, -0.012]), node="t4", mat=GOLD, vary=0, ao=False)
    for s in (-1, 1):
        b.add(tube([h + np.array([0.0, s * 0.014, 0.02]), h + np.array([0.02, s * 0.022, 0.05]), h + np.array([0.045, s * 0.02, 0.066])], [0.007, 0.005, 0.002], 5), "#fff0c0", node="t4", mat=GOLD, vary=0, ao=False)
        b.add(ico(0.0075, 1), "#c81e2c", at=h + np.array([-0.032, s * 0.021, 0.014]), node="t4", mat=GLOSS, vary=0, ao=False)
    b.add(ico(0.024, 2), "#ff5a3c", at=h + np.array([-0.11, 0.0, 0.0]), node="t4", mat=GLOW, vary=0, ao=False)
    b.finish(os.path.join(OUT, "great-wall.glb"))


def moai():
    b = Builder(9)
    plot(b, "#86b84a", "#9a9285", seed=22)
    # Height, half width, half depth and how far the section leans forward (toward -y), from the chest to the crown.
    BODY = [(0, 0.082, 0.055, 0), (0.05, 0.088, 0.06, 0), (0.12, 0.084, 0.056, 0), (0.165, 0.062, 0.046, 0), (0.18, 0.052, 0.044, 0.004), (0.196, 0.058, 0.055, 0.012), (0.22, 0.064, 0.056, 0.012), (0.3, 0.061, 0.05, 0.004), (0.345, 0.062, 0.05, 0.004), (0.375, 0.057, 0.045, 0.002), (0.388, 0.04, 0.03, 0)]

    def statue(x, y, s, node, rot=0.0, hat=False, z=G, tone="#8f887c"):
        base = hexc(tone)

        def at(u, v, w):
            return (*local(x, y, rot, u * s, v * s), z + w * s)

        vs, fs, m = [], [], 18
        for h, w, d, lean in BODY:
            for i in range(m):
                a = i / m * math.tau
                ca, sa = math.cos(a), math.sin(a)
                k = (abs(ca) ** 3.2 + abs(sa) ** 3.2) ** (-1 / 3.2)
                vs.append((ca * k * w, sa * k * d - lean, h))
        for r in range(len(BODY) - 1):
            for i in range(m):
                j = (i + 1) % m
                fs.append((r * m + i, r * m + j, (r + 1) * m + j, (r + 1) * m + i))
        fs.append(tuple(range((len(BODY) - 1) * m, len(BODY) * m)))
        b.add((np.array(vs), fs), base, at=(x, y, z), rot=rot, scale=s, node=node, angle=55, vary=0.06, grad=(0.82, 1.12))
        stone = lambda mesh, u, v, w, tone_=1.0, tilt=None: b.add(mesh, base * tone_, at=at(u, v, w), rot=rot, scale=s, node=node, vary=0.03, tilt=tilt)
        stone(box(0.112, 0.03, 0.026, 0.008), 0, -0.052, 0.318, 1.08)  # brow
        stone(roof(0.044, 0.05, 0.088, top=0.009, seg=1), 0, -0.056, 0.243, 1.1)  # nose
        stone(box(0.062, 0.018, 0.011, 0.004), 0, -0.064, 0.222, 1.02)  # lips
        stone(box(0.056, 0.018, 0.01, 0.004), 0, -0.063, 0.208, 0.98)
        for q in (-1, 1):
            stone(box(0.03, 0.012, 0.018, 0.003), q * 0.032, -0.049, 0.298, 0.42)  # eye sockets
            stone(box(0.014, 0.034, 0.088, 0.005), q * 0.065, 0.0, 0.24, 1.0)  # ears
            stone(box(0.02, 0.05, 0.1, 0.007), q * 0.088, -0.012, 0.03, 0.96)  # arms
        if hat:
            b.add(lathe([(0.056, 0), (0.062, 0.012), (0.06, 0.05), (0.03, 0.056), (0.026, 0.074)], 16), "#b4492f", at=at(0, 0, 0.385), rot=rot, scale=s, node=node, angle=40)
        return at

    # Stage 1: one giant. Stage 2: a platform with two more. Stage 3: a full row with its fires.
    statue(0.0, 0.07, 1.2, "static", hat=False, z=G + 0.02)
    b.add(box(0.27, 0.19, 0.03, 0.006), "#6f695f", at=(0, 0.07, G - 0.005))
    b.add(box(0.78, 0.2, 0.045, 0.006), "#7c766a", at=(0, 0.075, G - 0.012), node="t2")
    for i in range(12):
        b.add(box(0.058, 0.03, 0.03, 0.004), b.rnd.choice(["#8d867a", "#79736a", "#9a9387"]), at=(-0.355 + i * 0.0645, -0.032, G - 0.006), node="t2", vary=0.1)
    statue(-0.215, 0.08, 0.92, "t2", 0.08, True, G + 0.03, "#9b9487")
    statue(0.215, 0.08, 0.92, "t2", -0.08, True, G + 0.03, "#857e73")
    statue(-0.31, -0.13, 0.62, "t3", 0.3, True, G, "#8d867a")
    statue(0.31, -0.13, 0.62, "t3", -0.3, True, G, "#a09889")
    b.add(lathe([(0.07, 0), (0.077, 0.015), (0.075, 0.062), (0.037, 0.07), (0.031, 0.094)], 16), "#b4492f", at=(0, 0.07, G + 0.02 + 0.385 * 1.2), node="t2", angle=40)
    for x, y in ((-0.13, -0.26), (0.13, -0.26)):
        b.add(lathe([(0.03, 0), (0.016, 0.012), (0.016, 0.05), (0.034, 0.066), (0.03, 0.07)], 10), "#6d665c", at=(x, y, G), node="t3")
        for i, (r_, h_, c_) in enumerate(((0.024, 0.06, "#ff7a2f"), (0.016, 0.085, "#ffb627"), (0.008, 0.1, "#fff0a0"))):
            b.add(lathe([(r_, 0), (r_ * 1.05, h_ * 0.25), (r_ * 0.45, h_ * 0.7), (0.001, h_)], 7), c_, at=(x, y - i * 0.006, G + 0.064), node="t3", mat=GLOW, vary=0, ao=False)
    crowd(b, [(-0.03, -0.33), (0.02, -0.35), (0.24, -0.29), (-0.24, -0.31)], "t3")
    palm(b, 0.36, 0.2, 0.5, G - 0.01, 0.5)
    palm(b, -0.34, 0.24, 0.42, G - 0.01, 2.4)
    for i in range(7):
        a = b.rnd.random() * math.tau
        x, y = math.cos(a) * 0.36, math.sin(a) * 0.36
        if y < 0.1 and abs(x) > 0.05:
            bush(b, x, y, 0.6, G - 0.005, ["#e5484d", "#ffb627", "#5fa52f"])
    # Stage 4: crowns and necklaces of gold.
    for x, y, s, z, rot in ((0, 0.07, 1.2, G + 0.02, 0), (-0.215, 0.08, 0.92, G + 0.03, 0.08), (0.215, 0.08, 0.92, G + 0.03, -0.08), (-0.31, -0.13, 0.62, G, 0.3), (0.31, -0.13, 0.62, G, -0.3)):
        b.add(lathe([(0.066, 0), (0.07, 0.008), (0.068, 0.026), (0.062, 0.028)], 18, False), "#ffd34d", at=(x, y, z + 0.383 * s), scale=s, node="t4", mat=GOLD, angle=60, vary=0, ao=False)
        for i in range(9):
            a = i / 9 * math.tau
            b.add(roof(0.024, 0.012, 0.034, top=0.001, seg=1), "#ffe27a", at=(x + math.cos(a) * 0.066 * s, y + math.sin(a) * 0.066 * s, z + 0.408 * s), rot=a + math.pi / 2, scale=s, node="t4", mat=GOLD, vary=0, ao=False)
        ring = [((math.cos(t) * 0.072) * s, (math.sin(t) * 0.062 - 0.004) * s, (0.166 - 0.022 * max(0, -math.sin(t))) * s) for t in np.linspace(0, math.tau, 19)]
        ring = [(*local(x, y, rot, p[0], p[1]), z + p[2]) for p in ring]
        b.add(tube(ring, 0.008 * s, 5), "#ffd34d", node="t4", mat=GOLD, angle=80, vary=0, ao=False)
    b.finish(os.path.join(OUT, "moai.glb"))


for fn in (frame, pyramids, machu_picchu, great_wall, moai):
    if not ONLY or fn.__name__ in ONLY:
        fn()
