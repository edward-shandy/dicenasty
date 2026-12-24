"""Jade: misty peaks and bamboo over a green river."""

import math

import numpy as np

import lib
from flora import *
from lib import *
from sakura import box


def bamboo(n, area, height, r, canes, leaves, seed=0):
    g = np.random.default_rng(seed)
    P, T, S = [], [], []
    for _ in range(n):
        px, d = g.uniform(*area[0]), g.uniform(*area[1])
        x, y, _z = at(px, HZ, d)
        h, lean, rad = height * g.uniform(0.75, 1.15), g.normal(size=2) * 0.09 + np.array([-0.07, 0]), r * g.uniform(0.75, 1.2)
        k = int(h / 0.42)
        pts, rs = [], []
        for i in range(k):
            t = i / k
            c = np.array([x + lean[0] * h * t**2, y + lean[1] * h * t**2, 0.05 + h * t])
            pts += [c, c + np.array([0, 0, 0.02]), c + np.array([0, 0, 0.05])]
            q = rad * (1 - 0.55 * t)
            rs += [q * 0.95, q * 1.16, q * 0.95]
            if t > 0.34:
                for _ in range(int(3 + 8 * t)):
                    a, l = g.random() * 6.3, g.uniform(0.25, 1.0)
                    P.append(c + np.array([math.cos(a) * l, math.sin(a) * l, g.uniform(-0.15, 0.25)]))
        tube(pts, rs, canes[g.integers(0, len(canes))], sides=8)
    k = len(P)
    v = [(0, 0, 0), (0.075, 0.3, 0.02), (0, 1, -0.12), (-0.075, 0.3, 0.02)]
    # Three leaves hang from every twig.
    P = np.repeat(np.array(P), 4, 0) + g.normal(size=(k * 4, 3)) * 0.08
    scatter('leaves', v, [(0, 1, 2), (0, 2, 3)], P, spins(len(P), 0.75), g.uniform(0.28, 0.5, len(P)), leaves, g.integers(0, len(leaves), len(P)))


def stone_lantern(place, s, stone, lit):
    x, y, z = place
    ring = lambda prof, m, sides=6: tube([(x, y, z + b * s) for _, b in prof], [r * s for r, _ in prof], m, sides=sides)
    ring([(0.42, 0), (0.42, 0.12), (0.3, 0.2)], stone, 12)
    ring([(0.15, 0.18), (0.13, 0.6), (0.15, 1.0)], stone, 12)
    ring([(0.16, 1.0), (0.36, 1.1), (0.36, 1.18)], stone, 12)
    box((x, y, z + 1.36 * s), (0.17 * s, 0.17 * s, 0.17 * s), lit)
    for a in (-1, 1):
        for b in (-1, 1):
            box((x + a * 0.18 * s, y + b * 0.18 * s, z + 1.36 * s), (0.035 * s, 0.035 * s, 0.18 * s), stone)
    ring([(0.5, 1.53), (0.5, 1.58), (0.2, 1.78), (0.06, 1.84), (0.1, 1.92), (0.02, 2.05)], stone, 12)


def sampan(px, py, wood, straw, lit):
    """A river boat with a woven roof and a lantern at the bow."""
    d = EYE * FOCAL / (py - HZ)
    x, y, _ = at(px, py, d)
    s, v, f = 1.0, [], []
    for i in range(17):
        t = i / 16 * 2 - 1
        w, z = 0.42 * (1 - abs(t) ** 3) + 0.05, 0.24 + 0.34 * abs(t) ** 2.4
        v += [(x + t * 2.2, y - w, z), (x + t * 1.9, y - w * 0.5, -0.08 + 0.3 * abs(t) ** 4), (x + t * 1.9, y + w * 0.5, -0.08 + 0.3 * abs(t) ** 4), (x + t * 2.2, y + w, z)]
    for i in range(16):
        for q in range(3):
            f.append((i * 4 + q, i * 4 + q + 1, i * 4 + 5 + q, i * 4 + 4 + q))
    mesh('sampan', v, f, wood)
    v, f = [], []
    for i in range(15):
        for j in range(11):
            a = math.pi * j / 10
            v.append((x + 0.1 + (i / 14 - 0.5) * 1.8, y - math.cos(a) * 0.46, 0.26 + math.sin(a) * (0.62 + 0.02 * (i % 2))))
    for i in range(14):
        for j in range(10):
            f.append((i * 11 + j, i * 11 + j + 1, i * 11 + j + 12, i * 11 + j + 11))
    mesh('roof', v, f, straw)
    tube([(x - 1.75, y, 0.3), (x - 1.75, y, 1.25), (x - 2.05, y, 1.3)], [0.025] * 3, wood)
    blob((x - 2.05, y, 1.08), (0.13, 0.13, 0.17), lit, 0, 3)
    lamp('#ffb050', 18, (x - 2.0, y - 0.5, 1.0), 0.1)


def build():
    sc = begin()
    lib.AIR.update(color='#a9dcc4', far=330.0, low=9.0)

    def heaven(n, px, py):
        c = n.ramp(n.math('DIVIDE', py, HZ), [(0, '#0f5a58'), (0.4, '#3a9a82'), (0.75, '#a6dcb4'), (1, '#f1f5cf')]).outputs[0]
        d = n.math('SQRT', n.math('ADD', n.math('POWER', n.math('SUBTRACT', px, 1010.0), 2.0), n.math('POWER', n.math('SUBTRACT', py, 150.0), 2.0)))
        c = n.mix(n.math('MULTIPLY', n.math('EXPONENT', n.math('MULTIPLY', d, -0.0055)), 0.9), c, lin('#fff6cf'))
        c = n.mix(n.math('SUBTRACT', 47.0, d, True), c, lin('#fffdf0'))
        for scale, cover, seed, much in ((0.0035, 0.5, 4.0, 0.55), (0.007, 0.55, 9.0, 0.5)):
            amount, top = clouds(n, px, py, scale, 3.4, cover, 0.2, seed)
            c = n.mix(n.math('MULTIPLY', amount, much), c, n.mix(top, lin('#6fb59c'), lin('#fbffe8')))
        return c

    sky(heaven)
    sun('#fff3c0', 3.4, (0.34, 0.75, 0.6), 0.04)
    sun('#c4ffe0', 1.3, (-0.6, -0.6, 0.6), 0.5)
    rockface = lambda a, b, hz: mat('karst', lambda n: n.ramp(n.noise(1.0, 10.0, n.add('Mapping', Vector=n.add('NewGeometry').outputs['Position'], Scale=(0.16, 0.16, 0.05))).outputs[0], [(0.36, a), (0.5, b), (0.62, '#a9b89a')]), 0.95, haze=hz, spec=0.1)
    peaks = lambda *t: towers(*t, power=3.2, rough=(4, 3))
    ridge(rockface('#1c6a58', '#4a9a78', 0.5), 520, HZ, peaks((560, 210, 60), (670, 285, 52), (760, 180, 48), (860, 120, 70), (1090, 230, 62), (1190, 160, 60), (430, 150, 70)), crag=7, seed=3, step=3)
    ridge(rockface('#125240', '#358a5c', 0.6), 230, HZ, peaks((610, 120, 52), (480, 170, 48), (720, 70, 60), (1150, 118, 50), (1250, 200, 56), (1340, 140, 60), (980, 34, 90)), crag=6, seed=6, step=3)
    sampan(655, 505, mat('hull', '#5a3a22', 0.7), mat('roof', lambda n: n.ramp(n.noise(14.0, 4.0).outputs[0], [(0.35, '#4f3f22'), (0.65, '#a08048')]), 0.95), mat('boatlight', '#ffd58a', glow='#ffb050', power=1.0))
    moss = mat('moss', lambda n: n.ramp(n.noise(1.7, 9.0).outputs[0], [(0.34, '#3d463c'), (0.5, '#3f7a34'), (0.7, '#8cc04c')]), 0.95, bump=lambda n: n.noise(6.0, 8.0).outputs[0])
    for px, d, s, seed in ((1440, 25, (5.0, 4, 0.9), 1), (1330, 32, (5, 3, 0.7), 2), (1235, 40, (4.5, 3, 0.6), 4)):
        x, y, _ = at(px, HZ, d)
        blob((x, y, -0.05), s, moss, 0.14, 5, seed=seed)
    for px, py, s, seed in ((1180, 505, 0.5, 3), (1214, 516, 0.32, 4), (1348, 566, 0.45, 5), (585, 492, 0.5, 6), (625, 500, 0.3, 7), (548, 498, 0.32, 8)):
        d = EYE * FOCAL / (py - HZ)
        x, y, _ = at(px, py, d)
        blob((x, y, 0), (s, s * 0.8, s * 0.62), moss, 0.18, 4, seed=seed)
    canes = [mat(f'cane{i}', c, 0.35) for i, c in enumerate(('#5fae3e', '#86c24a', '#3f8f3c'))]
    leaves = [mat(f'leaf{i}', c, thin=0.5) for i, c in enumerate(('#2f8f3a', '#5fbb45', '#a6df62'))]
    bamboo(26, ((1215, 1470), (25, 33)), 8.6, 0.075, canes, leaves, 1)
    bamboo(16, ((1180, 1420), (36, 44)), 9.0, 0.07, canes, leaves, 2)
    lit = mat('lit', '#ffd58a', glow='#ffb860', power=1.0)
    stone = mat('stone', lambda n: n.ramp(n.noise(6.0, 8.0).outputs[0], [(0.35, '#5f6a62'), (0.7, '#a9b3a4')]), 0.9, bump=lambda n: n.noise(16.0, 8.0).outputs[0])
    x, y, _ = at(1262, HZ, 24)
    blob((x, y, -0.1), (0.95, 0.8, 0.42), moss, 0.12, 4, seed=12)
    stone_lantern((x, y, 0.22), 1.05, stone, lit)
    lamp('#ffb860', 25, (x, y - 0.7, 1.6), 0.15)
    water('#0a4a3c', 0.8, 0.03, 0.2)
    # Lily pads and lotus.
    pads = [mat(f'pad{i}', c, 0.35) for i, c in enumerate(('#2c8a4a', '#58b052'))]
    p = [at(px, py, EYE * FOCAL / (py - HZ))[:2] + (0.015,) for px, py in ((520, 610), (580, 640), (470, 655), (1300, 640), (1340, 665), (1250, 672), (1180, 660), (610, 676), (1225, 540), (690, 520), (1375, 622))]
    v = [(0, 0, 0)] + [(math.cos(a), math.sin(a), 0.03 * math.sin(a * 3)) for a in np.linspace(0.25, 6.03, 22)]
    scatter('pads', v, [(0, i, i + 1) for i in range(1, 22)], p, spins(len(p), 0.02), rng.uniform(0.17, 0.3, len(p)), pads, rng.integers(0, 2, len(p)))
    lotus = pinks('#ff9ac0', '#fff3f7', 0.12)
    for px, py in ((548, 618), (1325, 650), (640, 668)):
        d = EYE * FOCAL / (py - HZ)
        x, y, _ = at(px, py, d)
        q = [(x, y, 0.05)] * 14
        turn = []
        for i in range(14):
            a, t = i * 2.4, 0.35 + 0.95 * (i / 14)
            rz = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]])
            rx = np.array([[1, 0, 0], [0, math.cos(t), -math.sin(t)], [0, math.sin(t), math.cos(t)]])
            turn.append(rz @ rx)
        scatter('lotus', PETAL, PETAL_F, q, np.array(turn), [0.17] * 14, lotus, rng.integers(0, 3, 14))
    # Bamboo leaves close by, at the top.
    g = np.random.default_rng(5)
    c = []
    for (x0, y0), (x1, y1) in (((210, -30), (520, 70)), ((330, -40), (700, 40)), ((560, -30), (850, 34))):
        a, b = np.array(at(x0, y0, 4.8)), np.array(at(x1, y1, 5.2))
        tube([a, (a + b) / 2 + np.array([0, 0, 0.09]), b], [0.022, 0.016, 0.006], canes[0])
        for t in g.random(34):
            c.append(a + (b - a) * t + np.array([0, 0, 0.09 * math.sin(math.pi * t)]))
    c = np.array(c)
    R = []
    for _ in c:
        a = g.uniform(-2.7, -0.6)
        roll = g.uniform(-0.9, 0.9)
        d = np.array([math.cos(a), g.uniform(-0.3, 0.3), math.sin(a)])
        d /= np.linalg.norm(d)
        s = np.cross(d, [math.sin(roll), 1, 0]); s /= np.linalg.norm(s)
        R.append(np.stack([s, d, np.cross(s, d)], 1))
    scatter('near', [(0, 0, 0), (0.085, 0.3, 0.02), (0, 1, 0.0), (-0.085, 0.3, 0.02)], [(0, 1, 2), (0, 2, 3)], c, np.array(R), g.uniform(0.3, 0.52, len(c)), leaves, g.integers(0, 3, len(c)))
    return sc


def finish(p):
    p.bloom(0.8, 0.26)
    p.rays(1010, 150, '#fffbd0', 0.26, reach=800)
    for x, y, r, o in ((620, 426, 330, 0.3), (1120, 428, 260, 0.24), (860, 434, 420, 0.2)):  # mist on the river
        p.glow(x, y, r, '#e8fff0', o, 0.1)
    p.glow(CX, CY - 8, 420, '#a8ffd0', 0.36, 0.26)
    p.rings('#e4ffe8', ((250, 3, 0.8), (322, 2.4, 0.6), (402, 2, 0.4), (490, 2, 0.22)), 0.6)
    p.sparks('#f6ffc0', 60, (420, 200, 1390, 660), (0.8, 3.0), 0.8)
    p.shade('#05291f', 0.94)
    p.grade(1.2, 1.3)
