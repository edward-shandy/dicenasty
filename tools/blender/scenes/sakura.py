"""Sakura Bloom: a gate in the water on a moonlit spring night."""

import math

import numpy as np

import lib
from flora import *
from lib import *


def torii(place, turn, h):
    """A gate of the Myojin kind: leaning pillars, a curved double lintel, a rope with paper streamers."""
    from mathutils import Matrix

    before = set(bpy.data.objects)

    def lacquer(n):
        p = n.add('TexCoord').outputs['Object']
        grain = n.noise(1.0, 8.0, n.add('Mapping', Vector=p, Scale=(26, 26, 1.6)))
        worn = n.noise(1.3, 6.0, p)
        red = n.ramp(grain.outputs[0], [(0.3, '#a81f12'), (0.55, '#d8391d'), (0.75, '#ee5a30')])
        z = n.add('SeparateXYZ', Vector=p).outputs[2]
        damp = n.math('MULTIPLY', n.math('SUBTRACT', 1.0, n.math('DIVIDE', z, 1.5), True), n.math('ADD', n.math('MULTIPLY', worn.outputs[0], 1.3), 0.15), True)
        flakes = n.ramp(worn.outputs[0], [(0.60, '#000000'), (0.68, '#ffffff')])
        c = n.mix(n.math('MULTIPLY', flakes, 0.45), red.outputs[0], lin('#7a1d14'))
        return n.mix(damp, c, lin('#2c1a1c'))

    def grain(n):
        p = n.add('TexCoord').outputs['Object']
        return n.noise(1.0, 8.0, n.add('Mapping', Vector=p, Scale=(30, 30, 1.4))).outputs[0]

    red = mat('lacquer', lacquer, 0.42, bump=grain)
    dark = mat('roof', lambda n: n.ramp(n.noise(9.0, 6.0).outputs[0], [(0.3, '#15101c'), (0.7, '#3a3044')]), 0.5)
    gold = mat('gold', '#e8b04a', 0.25, 0.9)
    stone = mat('stone', lambda n: n.ramp(n.noise(5.0, 8.0).outputs[0], [(0.3, '#3b3640'), (0.7, '#7c7480')]), 0.85, bump=lambda n: n.noise(12.0, 8.0).outputs[0])
    straw = mat('straw', '#d8b878', 0.9)
    paper = mat('paper', '#ffffff', thin=0.4, glow='#ffffff', power=0.12)

    half, lean = 0.36 * h, 0.05
    leg = lambda s, z: s * (half - lean * z)
    for s in (-1, 1):
        zs = np.linspace(-0.6, 0.86 * h, 9)
        tube([(leg(s, z), 0, z) for z in zs], [0.052 * h * (1 - 0.16 * max(z, 0) / h) for z in zs], red, sides=16)
        tube([(leg(s, z), 0, z) for z in (-0.6, 0.0, 0.34)], [0.066 * h, 0.066 * h, 0.061 * h], dark, sides=16)
        tube([(leg(s, z), 0, z) for z in (0.335, 0.37)], [0.0635 * h] * 2, gold, sides=16)
        tube([(leg(s, z), 0, z) for z in (0.815 * h, 0.85 * h)], [0.06 * h] * 2, dark, sides=16)
        # Small bracing pillars before and behind, as at Itsukushima.
        for q in (-1, 1):
            tube([(leg(s, z), q * 0.2 * h, z) for z in (-0.6, 0.44 * h)], [0.026 * h, 0.022 * h], red, sides=12)
            tube([(leg(s, z), q * 0.2 * h, z) for z in (0.44 * h, 0.475 * h)], [0.034 * h, 0.012 * h], dark, sides=12)
        for z in (0.17 * h, 0.34 * h):
            box((leg(s, z), 0, z), (0.017 * h, 0.235 * h, 0.017 * h), red)
        blob((leg(s, 0), 0, -0.1), (0.5, 0.5, 0.24), stone, 0.12, seed=3 + s)

    def beam(z, w, t, hgt, curve, over, material, taper=0.0):
        """A lintel that rises towards its ends."""
        n = 40
        v, f = [], []
        for i in range(n + 1):
            u = i / n * 2 - 1
            lift = curve * abs(u) ** 2.6
            end = u * (w + taper * 0)
            for y, dz, dx in ((-t, 0, 0), (t, 0, 0), (t * over, hgt, taper), (-t * over, hgt, taper)):
                v.append((end * (1 + dx), y, z + dz + lift))
        for i in range(n):
            for q in range(4):
                f.append((i * 4 + q, i * 4 + (q + 1) % 4, i * 4 + 4 + (q + 1) % 4, i * 4 + 4 + q))
        f += [(3, 2, 1, 0), (n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 3)]
        ob = mesh('beam', v, f, material, False)
        m = ob.modifiers.new('b', 'BEVEL')
        m.width, m.segments = 0.02, 2
        return ob

    beam(0.62 * h, 0.485 * h, 0.021 * h, 0.066 * h, 0, 1, red)
    beam(0.85 * h, 0.60 * h, 0.05 * h, 0.06 * h, 0.05 * h, 1.05, red, 0.012)
    beam(0.905 * h, 0.645 * h, 0.066 * h, 0.05 * h, 0.066 * h, 1.12, red, 0.02)
    beam(0.955 * h, 0.67 * h, 0.092 * h, 0.022 * h, 0.075 * h, 1.1, dark, 0.012)
    beam(0.977 * h, 0.68 * h, 0.075 * h, 0.03 * h, 0.077 * h, 0.35, dark, 0.012)
    for s in (-1, 1):  # gold caps and wedges
        box((s * 0.488 * h, 0, 0.653 * h), (0.006 * h, 0.0235 * h, 0.036 * h), gold)
        box((s * 0.683 * h, 0, 1.066 * h), (0.006 * h, 0.05 * h, 0.012 * h), gold)
        for q in (-1, 1):
            box((leg(s, 0.7 * h) + q * 0.062 * h, 0, 0.695 * h), (0.017 * h, 0.03 * h, 0.012 * h), dark)
    # The name board.
    box((0, 0, 0.77 * h), (0.045 * h, 0.018 * h, 0.085 * h), red)
    box((0, -0.03 * h, 0.775 * h), (0.066 * h, 0.012 * h, 0.082 * h), gold)
    box((0, -0.041 * h, 0.775 * h), (0.054 * h, 0.006 * h, 0.07 * h), dark)
    for k in range(5):  # a blossom on it
        q = k * math.pi * 0.4
        blob((math.sin(q) * 0.022 * h, -0.047 * h, 0.777 * h + math.cos(q) * 0.022 * h), (0.0135 * h, 0.004 * h, 0.0135 * h), gold, 0, 2)
    # The rope, twisted from three strands, sagging between the pillars.
    a = leg(1, 0.58 * h) - 0.03 * h
    sag = lambda u: 0.575 * h - 0.075 * h * (1 - u * u)
    for k in range(3):
        pts, rs = [], []
        for i in range(140):
            u = i / 139 * 2 - 1
            r = 0.014 * h * (1.35 - 0.75 * u * u)
            q = u * 34 + k * 2.094
            pts.append((u * a, -0.055 * h + math.cos(q) * r * 0.8, sag(u) + math.sin(q) * r * 0.8))
            rs.append(r)
        tube(pts, rs, straw, sides=8)
    for u in (-0.6, -0.2, 0.2, 0.6):
        x, z = u * a, sag(u) - 0.012 * h
        for j in range(4):
            sx = (j % 2) * 0.02 * h
            w, l = 0.021 * h, 0.042 * h
            z0 = z - j * l * 0.8
            y = -0.06 * h - 0.003 * h * j
            mesh('shide', [(x + sx - w, y, z0), (x + sx + w, y - 0.012 * h, z0), (x + sx + w, y - 0.012 * h, z0 - l), (x + sx - w, y, z0 - l)], [(0, 1, 2, 3)], paper, False)
    for u in (-0.4, 0, 0.4):
        x, z = u * a, sag(u)
        for q in range(10):
            g = rng.normal(size=2) * 0.008 * h
            tube([(x, -0.06 * h, z), (x + g[0] * 0.6, -0.06 * h + g[1] * 0.5, z - 0.045 * h), (x + g[0] * 1.5, -0.06 * h + g[1], z - 0.09 * h)], [0.004 * h, 0.004 * h, 0.002 * h], straw, sides=4)
    # Paper lanterns under the lower beam.
    lit = mat('lantern', lambda n: n.ramp(n.add('SeparateXYZ', Vector=n.add('TexCoord').outputs['Generated']).outputs[2], [(0, '#ff9a3c'), (0.5, '#ffd58a'), (1, '#ff8a30')]), thin=0.5, glow=lambda n: n.ramp(n.add('SeparateXYZ', Vector=n.add('TexCoord').outputs['Generated']).outputs[2], [(0.05, '#e0581a'), (0.45, '#ffc566'), (0.95, '#e0601c')]), power=1.05)
    spots = []
    for s in (-1, 1):
        x, z = s * 0.445 * h, 0.53 * h
        tube([(x, 0, 0.62 * h), (x, 0, z + 0.05 * h)], [0.004 * h] * 2, dark, sides=4)
        prof = [(0.018, 0.052), (0.036, 0.045), (0.046, 0.02), (0.048, 0), (0.046, -0.02), (0.036, -0.045), (0.018, -0.052)]
        tube([(x, 0, z + b * h) for _, b in prof], [r * h for r, _ in prof], lit, sides=16)
        for b in (0.056, -0.056):
            tube([(x, 0, z + (b - 0.006) * h), (x, 0, z + (b + 0.006) * h)], [0.021 * h] * 2, dark, sides=12)
        spots.append((x, -0.02 * h, z))
    m = Matrix.Translation(place) @ Matrix.Rotation(turn, 4, 'Z')
    for ob in set(bpy.data.objects) - before:
        ob.matrix_world = m @ ob.matrix_world
    return [tuple(m @ __import__('mathutils').Vector(p)) for p in spots]


def box(c, s, material):
    x, y, z = s
    v = [(c[0] + a * x, c[1] + b * y, c[2] + d * z) for a in (-1, 1) for b in (-1, 1) for d in (-1, 1)]
    ob = mesh('box', v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], material, False)
    m = ob.modifiers.new('b', 'BEVEL')
    m.width, m.segments = min(s) * 0.25, 2
    return ob


def afloat_lantern(px, py, size=0.19):
    d = EYE * FOCAL / (py - HZ)
    x, y, _ = at(px, py, d)
    wood = mat('float', '#3a2018', 0.7)
    lit = mat('floatlight', lambda n: n.ramp(n.add('SeparateXYZ', Vector=n.add('TexCoord').outputs['Generated']).outputs[2], [(0, '#ffe0a0'), (1, '#ff9a4c')]), glow=lambda n: n.ramp(n.add('SeparateXYZ', Vector=n.add('TexCoord').outputs['Generated']).outputs[2], [(0, '#ffcf70'), (1, '#e8742c')]), power=1.05)
    box((x, y, 0.02), (size * 1.25, size * 1.25, 0.035), wood)
    box((x, y, 0.05 + size), (size * 0.8, size * 0.8, size), lit)
    for a in (-1, 1):
        for b in (-1, 1):
            box((x + a * size * 0.82, y + b * size * 0.82, 0.05 + size), (0.014, 0.014, size * 1.06), wood)
    lamp('#ffa050', 14, (x, y - 0.4, 0.5), 0.15)


def pagoda(px, d, h, material, lit):
    """Five roofs, far away."""
    x, y, _ = at(px, HZ, d)
    for i in range(5):
        w = h * 0.17 * (1 - 0.13 * i)
        z = h * (0.05 + 0.155 * i)
        box((x, y, z + h * 0.055), (w * 0.55, w * 0.55, h * 0.06), material)
        box((x, y - w * 0.56, z + h * 0.05), (w * 0.34, w * 0.02, h * 0.026), lit)
        v = []
        for r, zz, up in ((w * 1.25, 0.1, 0.03), (w * 0.5, 0.165, 0)):
            for k in range(8):
                a = k * math.pi / 4 + math.pi / 4
                q = r * (1.414 if k % 2 == 0 else 1.0)
                v.append((x + math.cos(a) * q, y + math.sin(a) * q, z + h * (zz + (up if k % 2 == 0 else 0))))
        f = [(k, (k + 1) % 8, 8 + (k + 1) % 8, 8 + k) for k in range(8)] + [tuple(range(7, -1, -1))]
        mesh('roof', v, f, material, False)
    tube([(x, y, h * 0.8), (x, y, h * 1.05)], [h * 0.012, h * 0.003], material)


def build():
    sc = begin()
    lib.AIR.update(color='#7d5ab8', far=300.0, low=14.0)

    def heaven(n, px, py):
        c = n.ramp(n.math('DIVIDE', py, HZ), [(0, '#0b1038'), (0.35, '#26216b'), (0.66, '#6a3f9e'), (0.88, '#c069b4'), (1, '#f2a0bf')]).outputs[0]
        v = n.add('CombineXYZ', X=px, Y=py)
        stars = n.add('TexVoronoi', {'feature': 'F1'}, Vector=v, Scale=0.055)
        s = n.math('SUBTRACT', 1.0, n.math('MULTIPLY', stars.outputs[0], 16.0), True)
        keep = n.math('GREATER_THAN', n.add('SeparateColor', Color=stars.outputs[1]).outputs[0], 0.62)
        fade = n.math('SUBTRACT', 1.0, n.math('DIVIDE', py, 330.0), True)
        c = n.mix(n.math('MULTIPLY', n.math('MULTIPLY', s, keep), fade), c, lin('#ffffff'))
        # The moon, with its seas and a halo.
        dx, dy = n.math('SUBTRACT', px, 1128.0), n.math('SUBTRACT', py, 88.0)
        d = n.math('SQRT', n.math('ADD', n.math('MULTIPLY', dx, dx), n.math('MULTIPLY', dy, dy)))
        halo = n.math('EXPONENT', n.math('MULTIPLY', d, -0.0075))
        c = n.mix(n.math('MULTIPLY', halo, 0.8), c, lin('#8f9cf0'))
        seas = n.ramp(n.noise(0.028, 5.0, v, Distortion=0.4).outputs[0], [(0.44, '#f3f1ea'), (0.62, '#aab0d8')])
        moon = n.math('SUBTRACT', 61.0, d, True)
        c = n.mix(moon, c, n.mix(0.0, seas.outputs[0], seas.outputs[0]))
        # Two banks of cloud, silver above and rose below.
        for scale, cover, seed, lo, hi, much in ((0.0042, 0.53, 3.0, '#4a3288', '#b7a6ee', 0.85), (0.0075, 0.56, 8.0, '#8a4aa0', '#ffc6dc', 0.7)):
            amount, top = clouds(n, px, py, scale, 2.9, cover, 0.13, seed)
            c = n.mix(n.math('MULTIPLY', amount, much), c, n.mix(top, lin(lo), lin(hi)))
        return c

    sky(heaven)
    sun('#b9c4ff', 3.0, (0.32, 0.62, 0.75), 0.03)  # the moon, behind the gate
    sun('#ffb6b0', 1.7, (-0.7, -0.6, 0.35), 0.4)  # rosy light from this side
    # Fuji, far away.
    def snow(n):
        p = n.add('NewGeometry').outputs['Position']
        z = n.add('SeparateXYZ', Vector=p).outputs[2]
        edge = n.math('ADD', n.math('DIVIDE', z, 470.0), n.math('MULTIPLY', n.math('SUBTRACT', n.noise(0.018, 8.0, n.add('Mapping', Vector=p, Scale=(1, 1, 0.22))).outputs[0], 0.5), 0.75))
        return n.ramp(edge, [(0.5, '#4a4596'), (0.58, '#f1efff')]).outputs[0]

    fuji = mat('fuji', snow, 0.9, haze=0.09)
    peak = lambda x: 268 * max(0.0, 1 - (abs(x - 655) / 430)) ** 1.75 if abs(x - 655) > 26 else 268 * (1 - 26 / 430) ** 1.75 - 1.5 * math.sin(x * 0.17)
    ridge(fuji, 2600, HZ, peak, 180, 1130, depth=0.16, step=3, crag=5, seed=4)
    wood = lambda c, hz: mat('hill', lambda n: n.ramp(n.noise(0.35, 9.0).outputs[0], [(0.35, c[0]), (0.7, c[1])]), 0.95, haze=hz, spec=0.1)
    ridge(wood(('#2b2266', '#4a3a94'), 0.55), 420, HZ, wavy((40, 520, 2.1), (22, 170, 0.4), (5, 31, 0), (3, 13, 1)), crag=3, seed=2)
    ridge(wood(('#1b1a4a', '#3a2f7a'), 0.7), 230, HZ, wavy((26, 330, 4.0), (12, 120, 1.0), (5, 19, 0), (4, 9, 1)), crag=3, seed=3)
    far = mat('pagoda', '#2c1d4c', 0.8, haze=0.6)
    window = mat('window', '#ffb45c', glow='#ff9a3c', power=1.0, haze=0)
    pagoda(1010, 190, 21, far, window)
    x, y, _ = at(1010, HZ, 190)
    blob((x, y, -0.6), (13, 8, 2.6), far, 0.1, 5, seed=9)

    # The shore on the right with its cherry trees.
    ground = mat('shore', lambda n: n.ramp(n.noise(1.6, 9.0).outputs[0], [(0.35, '#1c1a30'), (0.65, '#4a4258')]), 0.95, bump=lambda n: n.noise(4.0, 8.0).outputs[0])
    for px, d, s, seed in ((1465, 40, (7, 4, 1.5), 1), (1330, 47, (7, 3, 0.9), 2), (1560, 30, (4.5, 4, 1.6), 5), (1205, 58, (8, 3, 0.7), 8)):
        x, y, _ = at(px, HZ, d)
        blob((x, y, -0.1), s, ground, 0.16, 5, seed=seed)
    bark = mat('bark', lambda n: n.ramp(n.noise(5.0, 8.0).outputs[0], [(0.3, '#1d1020'), (0.7, '#4e3040')]), 0.9)
    bloom = pinks('#d9649c', '#ffcadd', 0.10)
    for px, d, l in ((1418, 42, 3.3), (1235, 58, 3.4), (1322, 50, 3.0), (1500, 33, 3.2)):
        x, y, _ = at(px, HZ, d)
        tips = grow((x, y, 0.5), (rng.uniform(-0.25, 0.1), 0, 1), l, 0.4, bark, 4, 0.75, 0.15)
        puffs(tips, 150, 1.0, 0.115, bloom, 0.75)
        lamp('#ff9a58', 260, (x - 1.5, y - 3.5, 1.6), 0.5)
    spots = torii(at(1238, HZ, 24.5)[:2] + (0.0,), math.radians(-27), 5.6)
    for p in spots:
        lamp('#ffa050', 70, (p[0], p[1] - 0.4, p[2]), 0.2)
    for px, py in ((1078, 500), (1122, 484), (1180, 512), (705, 492), (640, 478), (1010, 474)):
        afloat_lantern(px, py)
    water('#140d3c', 1.0, 0.03, 0.12)
    afloat(260, (380, 470, 1400, 700), 0.13, bloom)

    # Rocks with blossom in the corner, and the branch close by, a little out of focus.
    near = pinks('#f7a3c4', '#fff0f6', 0.24)
    rock = mat('rock', lambda n: n.ramp(n.noise(2.2, 9.0).outputs[0], [(0.35, '#231a3e'), (0.7, '#7c6a9c')]), 0.8, bump=lambda n: n.noise(5.0, 8.0).outputs[0])
    for px, py, s, seed in ((1392, 668, 1.15, 21), (1262, 648, 0.5, 22), (1330, 700, 0.6, 23)):
        d = EYE * FOCAL / (py - HZ)
        x, y, _ = at(px, py, d)
        blob((x, y, 0), (s, s * 0.8, s * 0.72), rock, 0.2, 5, seed=seed)
    twig = [at(1440, 560, 8.3), at(1385, 535, 8.2), at(1330, 548, 8.1), at(1292, 572, 8.0)]
    tube(twig, [0.05, 0.04, 0.025, 0.01], bark)
    bush([at(px, py, 8.1) for px, py in ((1390, 520), (1350, 540), (1395, 560), (1318, 560), (1296, 578), (1375, 668), (1398, 640), (1325, 676))], 10, (0.13, 0.08, 0.1), 0.115, near)
    centre = mat('stamen', '#ffd56a', glow='#ffc040', power=0.4)
    for pts, r in (([(235, -30), (330, 26), (440, 52), (560, 44), (680, 66), (800, 48), (905, 76)], 0.05), ([(440, 52), (500, 92), (560, 112), (640, 122)], 0.026), ([(330, 26), (372, 80), (430, 126)], 0.026), ([(680, 66), (735, 20), (820, 2)], 0.024)):
        d = [5.0 + 0.12 * math.sin(i * 1.7) for i in range(len(pts))]
        P = np.array([at(x, y, q) for (x, y), q in zip(pts, d)])
        tube(P, [r * (1 - 0.62 * i / len(P)) for i in range(len(P))], bark, sides=8)
        n = int(15 * len(P))
        t = rng.random(n) * (len(P) - 1)
        i = np.minimum(t.astype(int), len(P) - 2)
        c = P[i] + (P[i + 1] - P[i]) * (t - i)[:, None] + rng.normal(size=(n, 3)) * np.array([0.1, 0.1, 0.095])
        # Most of them look this way.
        R = spins(n, 0.75) @ np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)
        q = rng.integers(0, 3, n)
        s = rng.uniform(0.075, 0.115, n)
        scatter('near', *flower(), c, R, s, near, q)
        scatter('stamens', *stamens(), c, R, s, [centre])
    flying(70, (380, 90, 1400, 470), 7, 18, 0.09, near)
    lamp('#ffd0e8', 60, (-0.6, 2.2, 3.4), 0.6)
    return sc


def finish(p):
    p.bloom(0.62, 0.36)
    p.glow(CX, CY - 8, 420, '#ff7cc8', 0.42, 0.26)
    p.rings('#ffc4e4', ((250, 3, 0.8), (322, 2.4, 0.6), (402, 2, 0.4), (490, 2, 0.22)), 0.55)
    p.trail(800, 330, 215, 190, -12, 75, 300, '#ffc4e8', 0.85, 1.8)
    p.trail(1065, 230, 190, 150, 20, 175, 330, '#ffd8f0', 0.8, 1.6)
    p.sparks('#ffe2b0', 60, (420, 240, 1390, 660), (0.8, 3.2), 0.9)
    p.shade('#170b2e')
    p.grade(1.06, 1.14)
