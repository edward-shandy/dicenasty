"""Dynasty Star: a golden palace under a galaxy, for the one who rules the board."""

import math

import numpy as np

import lib
from flora import *
from lib import *
from sakura import box


def tower(x, y, z, h, r, wall, gold, roof, lit, g):
    s = lambda pts, m, n=20: tube([(x, y, z + b) for _, b in pts], [a for a, _ in pts], m, sides=n)
    s([(r * 1.12, -0.6), (r * 1.06, 0), (r, h * 0.12), (r * 0.94, h * 0.86), (r * 1.12, h * 0.93), (r * 1.16, h)], wall)
    for q in (0.12, 0.5, 0.9):
        s([(r * 1.06, h * q), (r * 1.06, h * q + r * 0.12)], gold)
    s([(r * 1.32, h), (r * 1.3, h + r * 0.1), (r * 0.8, h + r * 1.1), (r * 0.4, h + r * 2.3), (r * 0.12, h + r * 3.4), (r * 0.02, h + r * 4.0)], roof)
    s([(r * 1.36, h - r * 0.04), (r * 1.36, h + r * 0.07)], gold)
    s([(r * 0.05, h + r * 3.8), (r * 0.03, h + r * 5.0)], gold, 6)
    blob((x, y, z + h + r * 4.3), (r * 0.17,) * 3, gold, 0, 3)
    for row in np.arange(0.24, 0.86, max(0.13, 0.75 * r / h * 1.6)):
        for a in (-2.35, -1.75, -1.15):
            a += 0.18 * (int(row * 10) % 2)
            c = (x + math.cos(a) * r * 0.985, y + math.sin(a) * r * 0.985, z + h * row)
            u = np.array([-math.sin(a), math.cos(a), 0]) * r * 0.13
            o = np.array([math.cos(a), math.sin(a), 0]) * r * 0.05
            pts = [np.array(c) + o + u * q + np.array([0, 0, k * r * 0.24]) for q, k in ((-1, -1), (1, -1), (1, 0.6), (0, 1.3), (-1, 0.6))]
            mesh('window', pts, [(0, 1, 2, 3, 4)], lit, False)


def palace(X0, D, Z0, wall, gold, roof, lit, rock, g, power=900):
    """Towers and walls some ten metres wide, on a rock that floats."""
    F = 62 / 1361
    at0 = lambda px, dy=0.0: (X0 + (px - 1262) * F, D + dy)
    for dx, z, k, seed in ((0, -1.1, (7.4, 5, 1.8), 1), (-2.4, -3.2, (4.4, 4, 2.6), 2), (2.4, -3.8, (4.2, 4, 3.0), 3), (0.3, -6.4, (2.9, 3, 3.6), 4), (0.6, -9.4, (1.3, 1.5, 2.8), 5)):
        blob((X0 + dx, D + 1.5, Z0 + z), k, rock, 0.2, 5, seed=seed)
    for px, dy, z, h, r in ((1262, 3, 0.2, 9.2, 1.15), (1222, 1.5, 0.2, 6.0, 0.8), (1303, 1.5, 0.2, 6.6, 0.85), (1186, 0, 0, 3.9, 0.66), (1342, 0, 0, 4.6, 0.72), (1376, 2, -0.4, 3.4, 0.6), (1152, 1, -0.6, 2.8, 0.5), (1245, 5, 0.2, 7.6, 0.6), (1283, 5, 0.2, 8.2, 0.6)):
        x, y = at0(px, dy)
        tower(x, y, Z0 + z, h, r, wall, gold, roof, lit, g)
    for a, b, z, h, dy in ((1152, 1186, -0.4, 1.7, 0.7), (1186, 1222, 0.0, 2.6, 0.7), (1222, 1303, 0.0, 4.4, 1.9), (1303, 1342, 0.0, 3.0, 0.8), (1342, 1376, -0.2, 2.0, 1.2)):
        (x0, y0), (x1, _) = at0(a, dy), at0(b, dy)
        z += Z0
        box(((x0 + x1) / 2, y0, z + h / 2), ((x1 - x0) / 2, 0.55, h / 2), wall)
        box(((x0 + x1) / 2, y0 - 0.06, z + h * 0.94), ((x1 - x0) / 2, 0.58, 0.07), gold)
        k = int((x1 - x0) / 0.5)
        for i in range(k):
            box((x0 + (i + 0.5) * (x1 - x0) / k, y0 - 0.42, z + h + 0.12), (0.12, 0.12, 0.14), wall)
            if i % 2:
                box((x0 + (i + 0.5) * (x1 - x0) / k, y0 - 0.56, z + h * 0.55), (0.1, 0.02, 0.26), lit)
    box((X0, D + 1.2, Z0 + 1.1), (0.52, 0.2, 0.95), lit)  # the gate
    for dx in (-4, 0, 4):
        lamp('#ffa850', power, (X0 + dx, D - 5, Z0 + 1.5), 0.6)


def build():
    sc = begin()
    lib.AIR.update(color='#6a3ac0', far=420.0, low=7.0)
    g = np.random.default_rng(6)

    def heaven(n, px, py):
        c = n.ramp(n.math('DIVIDE', py, HZ), [(0, '#070320'), (0.4, '#1a0b52'), (0.75, '#4a1f9c'), (1, '#b45ad8')]).outputs[0]
        # The galaxy lies across the sky as a band with a bright heart and dark lanes.
        a = math.radians(-24)
        qx, qy = n.math('SUBTRACT', px, 820.0), n.math('SUBTRACT', py, 178.0)
        u = n.math('ADD', n.math('MULTIPLY', qx, math.cos(a)), n.math('MULTIPLY', qy, math.sin(a)))
        v = n.math('SUBTRACT', n.math('MULTIPLY', qy, math.cos(a)), n.math('MULTIPLY', qx, math.sin(a)))
        w = n.noise(1.0, 9.0, n.add('CombineXYZ', X=n.math('MULTIPLY', u, 0.0062), Y=n.math('MULTIPLY', v, 0.012), Z=4.0), Distortion=0.9).outputs[0]
        fil = n.noise(1.0, 9.0, n.add('CombineXYZ', X=n.math('MULTIPLY', u, 0.011), Y=n.math('MULTIPLY', v, 0.024), Z=9.0), Distortion=1.4).outputs[0]
        far = n.math('DIVIDE', n.math('ADD', v, n.math('MULTIPLY', n.math('SUBTRACT', w, 0.5), 170.0)), 96.0)
        band = n.math('EXPONENT', n.math('MULTIPLY', n.math('MULTIPLY', far, far), -1.0))
        heart = n.math('EXPONENT', n.math('MULTIPLY', n.math('ABSOLUTE', u), -0.0034))
        gas = n.ramp(n.math('MULTIPLY', band, n.math('ADD', w, 0.12)), [(0, '#000000'), (0.25, '#4a1aa8'), (0.45, '#b43ad8'), (0.62, '#ff9ad0'), (0.8, '#fff0dc')])
        c = n.mix(n.math('ADD', 0.35, n.math('MULTIPLY', heart, 0.7), True), c, n.mix(0.72, gas.outputs[0], lin('#000000')), 'ADD')
        lane = n.math('MULTIPLY', n.math('DIVIDE', n.math('SUBTRACT', fil, 0.5), 0.16, True), n.math('MULTIPLY', band, 0.72))
        c = n.mix(lane, c, lin('#1c0838'))
        p = n.add('CombineXYZ', X=px, Y=py)
        for scale, keep_, size in ((0.055, 0.45, 13.0), (0.13, 0.35, 9.0)):
            stars = n.add('TexVoronoi', {'feature': 'F1'}, Vector=p, Scale=scale)
            s = n.math('SUBTRACT', 1.0, n.math('MULTIPLY', stars.outputs[0], size), True)
            keep = n.math('GREATER_THAN', n.add('SeparateColor', Color=stars.outputs[1]).outputs[0], keep_)
            c = n.mix(n.math('MULTIPLY', n.math('MULTIPLY', s, keep), n.math('SUBTRACT', 1.1, n.math('DIVIDE', py, HZ), True)), c, lin('#fff4ff'))
        # A spiral, seen from the side.
        a = math.radians(-17)
        qx, qy = n.math('SUBTRACT', px, 1030.0), n.math('SUBTRACT', py, 108.0)
        u = n.math('ADD', n.math('MULTIPLY', qx, math.cos(a)), n.math('MULTIPLY', qy, math.sin(a)))
        v = n.math('MULTIPLY', n.math('SUBTRACT', n.math('MULTIPLY', qy, math.cos(a)), n.math('MULTIPLY', qx, math.sin(a))), 2.5)
        r = n.math('SQRT', n.math('ADD', n.math('ADD', n.math('MULTIPLY', u, u), n.math('MULTIPLY', v, v)), 16.0))
        turn = n.math('SUBTRACT', n.math('MULTIPLY', n.math('ARCTAN2', v, u), 2.0), n.math('MULTIPLY', n.math('LOGARITHM', r, math.e), 5.2))
        dust = n.noise(1.0, 8.0, n.add('CombineXYZ', X=n.math('MULTIPLY', u, 0.045), Y=n.math('MULTIPLY', v, 0.045), Z=2.0)).outputs[0]
        arm = n.math('POWER', n.math('ADD', 0.5, n.math('MULTIPLY', n.math('SINE', turn), 0.5)), 1.7)
        arm = n.math('MULTIPLY', arm, n.math('MULTIPLY', n.math('SUBTRACT', dust, 0.2), 3.0))
        light = n.math('ADD', n.math('MULTIPLY', arm, n.math('EXPONENT', n.math('MULTIPLY', r, -0.0062))), n.math('MULTIPLY', n.math('EXPONENT', n.math('MULTIPLY', r, -0.04)), 1.5))
        light = n.math('MULTIPLY', light, n.math('SUBTRACT', 1.0, n.math('DIVIDE', r, 290.0), True))
        c = n.mix(1.0, c, n.ramp(light, [(0, '#000000'), (0.2, '#3f1c9c'), (0.42, '#8a4af0'), (0.68, '#e0a8ff'), (1, '#fff6e8')]).outputs[0], 'ADD')
        amount, top = clouds(n, px, py, 0.0046, 3.0, 0.52, 0.16, 5.0)
        amount = n.math('MULTIPLY', amount, n.math('DIVIDE', n.math('SUBTRACT', py, 230.0), 170.0, True))
        return n.mix(n.math('MULTIPLY', amount, 0.85), c, n.mix(top, lin('#4a2096'), lin('#e79af0')))

    sky(heaven)
    sun('#c79aff', 2.4, (0.2, 0.55, 0.8), 0.06)
    sun('#ffc890', 2.2, (-0.6, -0.65, 0.42), 0.3)
    wall = mat('wall', lambda n: n.ramp(n.noise(1.4, 8.0).outputs[0], [(0.35, '#b9a4e8'), (0.65, '#fbf2ff')]), 0.55, haze=0.6)
    gold = mat('gold', '#ffbe4a', 0.25, 0.92, glow='#ff9a30', power=0.18, haze=0.5)
    roof = mat('roof', lambda n: n.ramp(n.noise(3.0, 6.0).outputs[0], [(0.35, '#2a1290'), (0.65, '#5a34e0')]), 0.32, 0.3, haze=0.6)
    lit = mat('lit', '#ffd58a', glow='#ffb04a', power=1.0, haze=0)
    rock = mat('rock', lambda n: n.ramp(n.noise(0.8, 9.0).outputs[0], [(0.35, '#241352'), (0.7, '#6a4ab8')]), 0.85, haze=0.7, bump=lambda n: n.noise(1.6, 8.0).outputs[0])
    # The palace, on a rock high in the clouds.
    X0, D, Z0 = at(664, 172, 100)
    palace(X0, D, Z0, wall, gold, roof, lit, rock, g)

    # Pillars of the hall close by, with banners between them.
    pale = mat('pale', lambda n: n.ramp(n.noise(1.6, 9.0, Distortion=1.4).outputs[0], [(0.4, '#5a3aa8'), (0.6, '#a88ae8')]), 0.3)
    cloth = mat('cloth', lambda n: n.ramp(n.noise(1.0, 3.0, n.add('Mapping', Vector=n.add('TexCoord').outputs['Object'], Scale=(9, 9, 0.6))).outputs[0], [(0.35, '#3a1690'), (0.65, '#7a3ae0')]), 0.7, glow='#5a20c0', power=0.12)

    def pillar(px, d, r):
        x, y, _ = at(px, HZ, d)
        v, m = [], 40
        for z in (0, 14):
            for i in range(m):
                a = i * 2 * math.pi / m
                q = r * (1 if i % 2 else 0.88)
                v.append((x + math.cos(a) * q, y + math.sin(a) * q, z))
        mesh('pillar', v, [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)], pale, False)
        for z, q, h in ((0, 1.55, 0.35), (0.35, 1.3, 0.22), (1.6, 1.08, 0.09), (4.0, 1.08, 0.09), (6.4, 1.12, 0.14)):
            tube([(x, y, z), (x, y, z + h)], [r * q] * 2, gold, sides=24)

    def banner(px, py, d, w, h):
        x, y, z = at(px, py, d)
        v, f, k = [], [], 10
        for i in range(k + 1):
            for j in range(17):
                u, t = i / k * 2 - 1, j / 16
                low = h - 0.22 * h * abs(u)  # a pointed foot
                v.append((x + u * w, y + 0.05 * math.sin(u * 5 + t * 4), z - low * t))
        for i in range(k):
            for j in range(16):
                f.append((i * 17 + j, i * 17 + j + 1, i * 17 + j + 18, i * 17 + j + 17))
        mesh('banner', v, f, cloth)
        tube([(x - w * 1.15, y - 0.05, z), (x + w * 1.15, y - 0.05, z)], [0.05, 0.05], gold)
        for s in (-1, 1):
            tube([v[(0 if s < 0 else k) * 17 + j] for j in range(17)], [0.022] * 17, gold, sides=4)
            tube([v[(0 if s < 0 else k) * 17 + 16], v[k // 2 * 17 + 16]], [0.022] * 2, gold, sides=4)
        cz, cw = z - h * 0.42, w * 0.56  # a crown on it
        pts = [(-1, -0.6), (1, -0.6), (1.15, 0.6), (0.5, 0.0), (0, 0.9), (-0.5, 0.0), (-1.15, 0.6)]
        mesh('crown', [(x + a * cw, y - 0.09, cz + b * cw) for a, b in pts], [(0, 1, 3), (1, 2, 3), (0, 3, 4), (0, 4, 5), (0, 5, 6)], gold, False)

    pillar(1392, 17, 0.62)
    pillar(1322, 23, 0.55)
    pillar(1268, 30, 0.5)
    pillar(548, 24, 0.55)
    banner(1330, -4, 16.5, 0.38, 2.1)
    banner(1254, 14, 22, 0.36, 2.1)
    banner(588, -4, 22, 0.36, 2.1)
    podium(mat('floor', lambda n: n.ramp(n.noise(0.9, 9.0, Distortion=1.6).outputs[0], [(0.4, '#1c0a56'), (0.6, '#4a1f9c')]), 0.1), gold)
    for px, d in ((1360, 15), (560, 21)):
        x, y, _ = at(px, HZ, d)
        lamp('#ffb060', 130, (x - 0.6, y - 1.5, 1.2), 0.3)
    # A planet with a ring, and a smaller moon.
    def planet(px, py, d, r, a, b, ring=None):
        c = at(px, py, d)
        def bands(n):
            q = n.add('SeparateXYZ', Vector=n.add('TexCoord').outputs['Object'])
            w = n.noise(2.0, 6.0).outputs[0]
            return n.ramp(n.noise(1.0, 4.0, n.add('CombineXYZ', X=0.0, Y=n.math('ADD', n.math('MULTIPLY', q.outputs[2], 5.5), n.math('MULTIPLY', w, 0.8)))).outputs[0], [(0.36, a), (0.64, b)]).outputs[0]
        bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=1, location=c)
        ob = bpy.context.object
        ob.scale = (r, r, r)
        ob.rotation_euler = (0.35, 0.42, 0)
        ob.data.materials.append(mat('planet', bands, 0.8, haze=0))
        ob.data.shade_smooth()
        if ring:
            v, f, idx = [], [], []
            rs = [1.36, 1.44, 1.5, 1.66, 1.7, 1.86]
            for q in rs:
                v += [(math.cos(t) * q, math.sin(t) * q, 0) for t in np.linspace(0, 2 * math.pi, 128, endpoint=False)]
            for k, m in ((0, 0), (2, 1), (4, 0)):
                f += [(k * 128 + i, k * 128 + (i + 1) % 128, (k + 1) * 128 + (i + 1) % 128, (k + 1) * 128 + i) for i in range(128)]
                idx += [m] * 128
            o = mesh('ring', v, f, mats=[mat('ring0', '#c98ad0', glow='#c98ae0', power=0.3, haze=0), mat('ring1', '#ffe0c0', glow='#ffd0b0', power=0.4, haze=0)], index=idx)
            o.scale, o.location, o.rotation_euler = (r, r, r), c, (-0.22, 0.42, 0)

    planet(470, 200, 600, 9, '#3a62d8', '#a8e0ff')
    ridge(mat('far', '#2c1668', 0.95, haze=0.8), 330, HZ, wavy((30, 420, 2.0), (16, 130, 0.4), (6, 37, 0)), crag=6, seed=4)
    water('#12073c', 0.9, 0.03, 0.12)
    # Gold lights drifting on the water, and gems on the shore.
    glowing = mat('orb', '#ffe0a0', glow='#ffbe5a', power=1.0)
    for px, py in ((620, 480), (1120, 478), (520, 520), (1230, 490), (470, 610)):
        d = EYE * FOCAL / (py - HZ)
        x, y, _ = at(px, py, d)
        blob((x, y, 0.16), (0.12, 0.12, 0.12), glowing, 0, 3)
        tube([(x, y, 0.0), (x, y, 0.05)], [0.2, 0.24], gold, sides=16)
    return sc


def finish(p):
    p.bloom(0.64, 0.34)
    for x, y, r, o in ((620, 430, 330, 0.3), (1180, 434, 330, 0.26), (640, 300, 230, 0.5), (760, 345, 200, 0.4), (560, 640, 220, 0.36), (1310, 640, 200, 0.36), (800, 690, 260, 0.3)):
        p.glow(x, y, r, '#b070f0', o, 0.1 if y > 400 and y < 500 else 0.32)
    p.glow(CX, CY - 8, 420, '#a45cff', 0.5, 0.26)
    p.trail(985, 112, 215, 74, -4, 90, 449, '#ffd890', 0.55, 1.3)
    p.trail(1000, 118, 270, 96, 6, 200, 420, '#ffd890', 0.4, 1.1)
    for x, y, r in ((938, 30, 74), (818, 56, 40), (1112, 40, 40), (500, 90, 26), (930, 640, 60), (1210, 210, 22)):
        p.star(x, y, r)
    p.sparks('#ffe2a8', 170, (400, 30, 1400, 690), (0.7, 3.2), 0.95)
    p.shade('#0d082a')
    p.grade(1.07, 1.12)
