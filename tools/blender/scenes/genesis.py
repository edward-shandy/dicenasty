"""Genesis: the first sunrise, over a temple in the clouds."""

import math

import numpy as np

import lib
from flora import *
from lib import *
from sakura import box


def column(x, y, z, h, r, marble, gold, broken=False, g=None):
    n = 20
    v, f = [], []
    top = h * (0.62 if broken else 1)
    rows = 12
    for j in range(rows + 1):
        t = j / rows
        q = r * (1 - 0.16 * t**1.6)
        for i in range(n * 2):
            a = i * math.pi / n
            rr = q * (1 if i % 2 else 0.9)
            zz = z + top * t + (g.uniform(-0.12, 0.12) * h if broken and j == rows else 0)
            v.append((x + math.cos(a) * rr, y + math.sin(a) * rr, zz))
    m = n * 2
    f = [(j * m + i, j * m + (i + 1) % m, (j + 1) * m + (i + 1) % m, (j + 1) * m + i) for j in range(rows) for i in range(m)] + [tuple(rows * m + i for i in range(m))]
    mesh('column', v, f, marble, False)
    disc = lambda a, b, q, mt: tube([(x, y, z + a), (x, y, z + b)], [r * q] * 2, mt, sides=20)
    disc(-0.18 * r, 0.28 * r, 1.28, gold)
    disc(-0.7 * r, -0.18 * r, 1.5, marble)
    if not broken:
        disc(h, h + 0.26 * r, 1.05, gold)
        disc(h + 0.26 * r, h + 0.62 * r, 1.34, gold)
        box((x, y, z + h + 0.85 * r), (r * 1.55, r * 1.55, r * 0.22), marble)


def isle(px, py, d, s, rock, grass, marble, gold, seed):
    """A piece of land in the air with a small ring of columns."""
    x, y, z = at(px, py, d)
    ob = blob((0, 0, 0), (s, s * 0.8, s * 0.9), rock, 0.24, 5, seed=seed)
    me = ob.data
    v = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', v)
    v = v.reshape(-1, 3)
    up = v[:, 2] > 0
    v[up, 2] *= 0.1
    w = np.clip(1 + v[:, 2] / (s * 1.15), 0.05, 1)
    v[~up, 0] *= w[~up] ** 0.8
    v[~up, 1] *= w[~up] ** 0.8
    me.vertices.foreach_set('co', v.ravel())
    me.update()
    ob.location = (x, y, z)
    blob((x, y, z + 0.05 * s), (s * 0.95, s * 0.76, s * 0.1), grass, 0.08, 4, seed=seed)
    for k in range(6):
        a = k * math.pi / 3 + 0.3
        column(x + math.cos(a) * s * 0.42, y + math.sin(a) * s * 0.34, z + 0.14 * s, s * 0.62, s * 0.05, marble, gold)
    tube([(x, y, z + 0.8 * s), (x, y, z + 0.86 * s)], [s * 0.54] * 2, marble, sides=32)
    tube([(x, y, z + s * q) for q in (0.86, 0.98, 1.08, 1.14, 1.17)], [s * q for q in (0.46, 0.42, 0.29, 0.14, 0.02)], gold, sides=32)
    leafs = [mat(f'tree{i}', c, thin=0.4) for i, c in enumerate(('#7a9a3a', '#c9c050', '#e8a84a'))]
    c = np.array([(x + dx * s, y - 0.3 * s, z + 0.22 * s) for dx in (-0.72, -0.6, 0.66, 0.78)])
    puffs(c, 260, s * 0.16, s * 0.026, leafs, 0.9)


def build():
    sc = begin()
    lib.AIR.update(color='#f09a62', far=620.0, low=4.0)

    def heaven(n, px, py):
        c = n.ramp(n.math('DIVIDE', py, HZ), [(0, '#2c1c52'), (0.32, '#63387c'), (0.62, '#c06a6c'), (0.86, '#ffb060'), (1, '#ffe0a0')]).outputs[0]
        dx, dy = n.math('SUBTRACT', px, 930.0), n.math('SUBTRACT', py, 322.0)
        d = n.math('SQRT', n.math('ADD', n.math('MULTIPLY', dx, dx), n.math('MULTIPLY', dy, dy)))
        c = n.mix(n.math('MULTIPLY', n.math('EXPONENT', n.math('MULTIPLY', d, -0.0085)), 0.9), c, lin('#ffd47a'))
        for scale, cover, seed, flat, much in ((0.0032, 0.48, 7.0, 3.0, 0.8), (0.0055, 0.48, 3.0, 1.7, 0.95)):
            amount, top = clouds(n, px, py, scale, flat, cover, 0.11, seed)
            if flat < 2:
                amount = n.math('MULTIPLY', n.math('MULTIPLY', amount, n.math('DIVIDE', n.math('SUBTRACT', py, 130.0), 170.0, True)), 1.5, True)
            shade = n.mix(n.math('EXPONENT', n.math('MULTIPLY', d, -0.003)), lin('#5c3a7c'), lin('#d87a58'))
            c = n.mix(n.math('MULTIPLY', amount, much), c, n.mix(top, shade, lin('#ffd2a0')))
        return n.mix(n.math('MULTIPLY', n.math('SUBTRACT', 66.0, d), 0.25, True), c, lin('#fffbe6'))

    sky(heaven)
    sun('#ffd08a', 3.8, (0.12, 0.8, 0.42), 0.05)
    sun('#ffb8b0', 1.9, (-0.55, -0.7, 0.5), 0.4)
    marble = mat('marble', lambda n: n.ramp(n.noise(2.2, 9.0, Distortion=1.6).outputs[0], [(0.4, '#fff4e4'), (0.56, '#e9cdb4'), (0.62, '#fff0dc')]), 0.35)
    gold = mat('gold', '#ffbe4a', 0.22, 0.95, glow='#ff9a30', power=0.12)
    rock = mat('rock', lambda n: n.ramp(n.noise(1.2, 9.0).outputs[0], [(0.35, '#6a3a4a'), (0.7, '#c98a78')]), 0.9, bump=lambda n: n.noise(2.4, 8.0).outputs[0])
    grass = mat('grass', lambda n: n.ramp(n.noise(1.5, 8.0).outputs[0], [(0.35, '#7a8a34'), (0.7, '#dcc85a')]), 0.95)
    ruby = mat('ruby', '#d0143a', 0.1, glow='#ff2048', power=0.35)
    isle(1120, 96, 230, 7.5, rock, grass, marble, gold, 5)
    # Two broken columns on the left, still joined at the top.
    g = np.random.default_rng(3)
    x, y, _ = at(556, HZ, 30)
    blob((x, y, -0.3), (2.6, 1.6, 0.75), rock, 0.2, 5, seed=11)
    for dx, h in ((-0.75, 6.6), (0.75, 6.6)):
        column(x + dx, y, 0.6, h, 0.36, marble, gold, g=g)
    box((x, y, 7.78), (1.6, 0.55, 0.2), marble)
    box((x, y, 8.02), (1.7, 0.6, 0.06), gold)
    column(x - 2.5, y + 2, 0.4, 6.5, 0.34, marble, gold, True, g)
    # A cliff on the right with a temple on it and water falling into the sea.
    face = mat('cliff', lambda n: n.ramp(n.noise(1.0, 10.0, n.add('Mapping', Vector=n.add('NewGeometry').outputs['Position'], Scale=(0.6, 0.6, 0.2))).outputs[0], [(0.34, '#3f2440'), (0.6, '#a06a6a'), (0.72, '#d8a080')]), 0.9, bump=lambda n: n.noise(1.4, 9.0).outputs[0])
    for px, d, z, s, seed in ((1400, 44, 2.6, (4.6, 4, 5.4), 1), (1325, 46, 1.2, (3.0, 3, 3.5), 2), (1440, 40, 5.0, (3.6, 3, 5.4), 3)):
        x, y, _ = at(px, HZ, d)
        blob((x, y, z), s, face, 0.17, 5, 1.1, seed)
    fall = mat('fall', lambda n: n.ramp(n.noise(1.0, 6.0, n.add('Mapping', Vector=n.add('NewGeometry').outputs['Position'], Scale=(7, 7, 0.35))).outputs[0], [(0.35, '#e8b8a8'), (0.6, '#ffffff')]), glow='#ffe0c8', power=0.5)
    x, y, _ = at(1338, HZ, 41)
    tube([(x, y + 0.6, 4.3), (x, y - 0.1, 4.1), (x, y - 0.4, 3.2), (x, y - 0.5, -0.1)], [0.34, 0.36, 0.38, 0.52], fall, sides=16)
    x, y, _ = at(1378, HZ, 41)
    for k in range(5):
        a = k * 1.25 + 0.5
        column(x + math.cos(a) * 1.15, y + math.sin(a) * 0.9, 7.6, 3.0, 0.2, marble, gold, broken=k == 1, g=g)
    tube([(x, y, 10.85), (x, y, 11.1)], [1.55, 1.55], marble, sides=32)
    tube([(x, y, z) for z in (11.1, 11.7, 12.2, 12.5)], [1.4, 1.2, 0.7, 0.05], gold, sides=32)
    x, y = podium(mat('floor', lambda n: n.ramp(n.noise(0.9, 9.0, Distortion=1.6).outputs[0], [(0.4, '#8a5a6e'), (0.55, '#c98a7a'), (0.62, '#94627a')]), 0.12), gold)
    # Red blossom in the corners, close by.
    red = [mat(f'red{i}', c, thin=0.45, glow='#ff2a50', power=0.10) for i, c in enumerate(('#8e1238', '#c4244c', '#ec5a72'))]
    leaves = [mat(f'leaf{i}', c, thin=0.4) for i, c in enumerate(('#5a2430', '#8a3a34'))]
    bark = mat('bark', '#3a1c20', 0.9)
    tube([at(330, -40, 5.0), at(430, 8, 5.0), at(530, 26, 5.1), at(600, 52, 5.2)], [0.05, 0.035, 0.02, 0.008], bark)
    bush([at(px, py, 5) for px, py in ((350, -14), (400, 0), (445, 12), (480, 30), (520, 22), (555, 40), (598, 54), (420, 38))], 9, (0.1, 0.08, 0.075), 0.075, red, leaves)
    tube([at(1460, 380, 6.4), at(1400, 400, 6.3), at(1345, 440, 6.2)], [0.05, 0.03, 0.01], bark)
    bush([at(px, py, 6.2) for px, py in ((1400, 385), (1380, 410), (1350, 432), (1395, 450), (1335, 448))], 9, (0.1, 0.08, 0.1), 0.09, red, leaves)
    stone = mat('ledge', lambda n: n.ramp(n.noise(3.0, 9.0).outputs[0], [(0.35, '#5a3038'), (0.7, '#c08a6a')]), 0.85, bump=lambda n: n.noise(6.0, 8.0).outputs[0])
    x, y, _ = at(1395, 700, 7.6)
    blob((x, y, -0.05), (1.0, 0.8, 0.55), stone, 0.16, 5, seed=31)
    bush([at(px, py, 7.0) for px, py in ((1395, 590), (1360, 622), (1330, 660), (1385, 650), (1300, 690), (1360, 690))], 10, (0.13, 0.08, 0.11), 0.105, red, leaves)
    bush([at(px, py, 7.0) for px, py in ((330, 690), (380, 672), (430, 694), (280, 660))], 10, (0.13, 0.08, 0.11), 0.105, red, leaves)
    white = mat('dove', '#ffffff', 0.8, haze=0, glow='#fff0d8', power=0.7)
    for px, py, s in ((480, 128, 0.9), (535, 104, 0.7), (1110, 74, 0.8), (440, 172, 0.55)):
        x, y, z = at(px, py, 40)
        for q in (-1, 1):
            mesh('wing', [(x, y, z), (x + q * 0.4 * s, y - 0.12, z + 0.3 * s), (x + q * 0.92 * s, y, z + 0.2 * s), (x + q * 0.4 * s, y + 0.14, z + 0.12 * s)], [(0, 1, 2, 3)], white, False)
        mesh('body', [(x - 0.07 * s, y, z), (x, y, z + 0.07 * s), (x + 0.07 * s, y, z), (x, y, z - 0.16 * s)], [(0, 1, 2, 3)], white, False)
    water('#5a3450', 0.8, 0.03, 0.16)
    petals = [mat(f'gilt{i}', c, thin=0.4, glow='#ffb050', power=0.25) for i, c in enumerate(('#ffd070', '#ff8a70', '#fff0c0'))]
    afloat(130, (400, 480, 1400, 700), 0.12, petals)
    flying(60, (380, 60, 1400, 480), 7, 18, 0.09, petals)
    return sc


def finish(p):
    p.bloom(0.88, 0.16)
    p.rays(930, 322, '#ffe08a', 0.4, seed=6, reach=900)
    # Two gold hoops of light behind the dice.
    d = np.hypot(p.x - 930, p.y - 322)
    for r, w, a in ((262, 2.0, 0.6), (276, 1.0, 0.45), (330, 1.2, 0.35)):
        p.add(np.exp(-(((d - r) / w) ** 2)) * a * (p.y < HZ), '#fff0b0')
    for x, y, r, o in ((560, 430, 380, 0.28), (980, 434, 420, 0.2)):
        p.glow(x, y, r, '#fff0d0', o, 0.11)
    p.glow(CX, CY - 8, 420, '#ffd070', 0.34, 0.26)
    p.star(930, 60, 130, '#ffe9b0')
    p.trail(800, 360, 330, 120, 8, 110, 250, '#ffe08a', 0.9, 2.6)
    p.trail(1075, 330, 330, 120, -6, -70, 95, '#ffe08a', 0.9, 2.6)
    p.trail(760, 330, 245, 160, -30, 170, 330, '#fff0b8', 0.75, 1.6)
    for x, y, r, o in ((560, 640, 190, 0.4), (1290, 560, 170, 0.32), (760, 676, 230, 0.3), (1120, 690, 210, 0.3)):
        p.glow(x, y, r, '#ffd9b8', o, 0.3)
    p.sparks('#fff4c8', 160, (400, 40, 1400, 690), (0.7, 3.8), 0.95)
    p.shade('#4a162c')
    p.grade(1.14, 1.18)
