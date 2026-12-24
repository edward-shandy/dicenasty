"""Ice: northern lights over a frozen lake and its crystals."""

import math

import numpy as np

import lib
from flora import *
from lib import *


def crystal(root, toward, l, r, material, g):
    """A six-sided shard with a crooked point."""
    d = np.array(toward, float)
    d /= np.linalg.norm(d)
    s = np.cross(d, [0.3, 1, 0.1]); s /= np.linalg.norm(s)
    t = np.cross(d, s)
    v, f = [], []
    k = [g.uniform(0.75, 1.25) for _ in range(6)]
    for h, w in ((-0.1, 0.85), (g.uniform(0.62, 0.74), 1.0)):
        for i in range(6):
            a = i * math.pi / 3
            v.append(np.array(root) + d * l * (h + (0.05 * math.sin(a * 2 + k[0]) if h > 0 else 0)) + (s * math.cos(a) + t * math.sin(a)) * r * w * k[i])
    v.append(np.array(root) + d * l + s * r * g.uniform(-0.4, 0.4))
    for i in range(6):
        j = (i + 1) % 6
        f += [(i, j, 6 + j), (i, 6 + j, 6 + i), (6 + i, 6 + j, 12)]
    mesh('crystal', v, f, material, False)


def pine(x, y, h, trunk, needles, snow, g):
    tube([(x, y, 0), (x, y, h)], [0.05 * h, 0.01], trunk)
    P, k = [], []
    for i in range(int(850)):
        t = g.random() ** 0.8
        r = h * 0.27 * (1 - t) * (0.55 + 0.45 * ((t * 8.5) % 1 < 0.75)) * (1 - ((t * 8.5) % 1) * 0.55)
        a, q = g.random() * 6.3, g.random() ** 0.4
        P.append((x + math.cos(a) * r * q, y + math.sin(a) * r * q, h * (0.1 + 0.9 * t) - r * q * 0.35))
        k.append(1 if g.random() < 0.52 else 0)
    scatter('pine', [(-1, -0.6, 0), (1, -0.6, 0), (0, 1, 0.2)], [(0, 1, 2)], P, spins(len(P), 0.5), g.uniform(0.035, 0.07, len(P)) * h, [needles, snow], np.array(k))


def build():
    sc = begin()
    lib.AIR.update(color='#5f9ade', far=420.0, low=9.0)
    g = np.random.default_rng(11)

    def heaven(n, px, py):
        c = n.ramp(n.math('DIVIDE', py, HZ), [(0, '#050c2e'), (0.4, '#0f2f6e'), (0.75, '#2a72b8'), (1, '#a8e2f6')]).outputs[0]
        v = n.add('CombineXYZ', X=px, Y=py)
        stars = n.add('TexVoronoi', {'feature': 'F1'}, Vector=v, Scale=0.06)
        s = n.math('SUBTRACT', 1.0, n.math('MULTIPLY', stars.outputs[0], 15.0), True)
        keep = n.math('GREATER_THAN', n.add('SeparateColor', Color=stars.outputs[1]).outputs[0], 0.5)
        c = n.mix(n.math('MULTIPLY', n.math('MULTIPLY', s, keep), n.math('SUBTRACT', 1.0, n.math('DIVIDE', py, 340.0), True)), c, lin('#ffffff'))
        # Curtains of light: a wandering lower edge, rays that fade upwards.
        for base, amp, seed, tall, lo, hi, power in ((262.0, 90.0, 2.0, 190.0, '#3dffb0', '#3a7cff', 1.0), (170.0, 120.0, 7.0, 150.0, '#4dffd8', '#a45cff', 0.75), (335.0, 60.0, 5.0, 110.0, '#8affc8', '#2fb4ff', 0.5)):
            e = n.noise(1.0, 2.0, n.add('CombineXYZ', X=n.math('MULTIPLY', px, 0.0034), Y=seed)).outputs[0]
            edge = n.math('ADD', base, n.math('MULTIPLY', n.math('SUBTRACT', e, 0.5), amp * 2))
            up = n.math('DIVIDE', n.math('SUBTRACT', edge, py), tall)
            foot = n.math('DIVIDE', n.math('ADD', up, 0.16), 0.42, True)
            fade = n.math('MULTIPLY', foot, n.math('EXPONENT', n.math('MULTIPLY', n.math('MAXIMUM', up, 0.0), -2.4)))
            streak = n.noise(1.0, 5.0, n.add('CombineXYZ', X=n.math('MULTIPLY', px, 0.045), Y=n.math('MULTIPLY', py, 0.0016), Z=seed)).outputs[0]
            a = n.math('MULTIPLY', fade, n.math('MULTIPLY', n.math('SUBTRACT', streak, 0.22), 1.9 * power), True)
            c = n.mix(a, c, n.mix(n.math('MULTIPLY', up, 1.15, True), lin(lo), lin(hi)), 'ADD')
        return c

    sky(heaven)
    sun('#d4ecff', 3.0, (-0.5, -0.25, 0.7), 0.05)
    sun('#58ffc0', 0.7, (0.4, 0.6, 0.8), 0.6)

    def alp(n):
        p = n.add('NewGeometry')
        up = n.add('SeparateXYZ', Vector=p.outputs['Normal']).outputs[2]
        z = n.noise(1.0, 9.0, n.add('Mapping', Vector=p.outputs['Position'], Scale=(0.03, 0.03, 0.012))).outputs[0]
        return n.ramp(n.math('ADD', n.math('ABSOLUTE', up), n.math('MULTIPLY', n.math('SUBTRACT', z, 0.5), 1.5)), [(0.34, '#27467e'), (0.5, '#eaf6ff')]).outputs[0]

    peaks = lambda *t: lambda x: (lambda q: q - 3 + min(1, q / 30) * (9 * abs(math.sin(x * 0.045)) + 5 * abs(math.sin(x * 0.13 + 1)) + 2 * math.sin(x * 0.37)))(max(h * max(0, 1 - abs((x - c) / w)) ** 1.15 for c, h, w in t))
    ridge(mat('alps', alp, 0.8, haze=0.16), 1200, HZ, peaks((560, 215, 210), (700, 165, 170), (860, 120, 200), (1100, 205, 210), (1260, 150, 180), (390, 130, 160)), crag=17, depth=0.5, step=3, seed=5)
    ridge(mat('alps2', alp, 0.8, haze=0.25), 420, HZ, peaks((470, 74, 190), (760, 40, 170), (1340, 128, 190), (1180, 60, 120)), crag=10, depth=0.5, step=3, seed=8)
    snow = mat('snow', lambda n: n.ramp(n.noise(1.2, 8.0).outputs[0], [(0.3, '#b5d6f4'), (0.7, '#ffffff')]), 0.7, bump=lambda n: n.noise(1.5, 7.0).outputs[0])
    for px, d, s, seed in ((1440, 27, (6, 4, 0.9), 1), (1310, 36, (6.5, 3, 0.7), 2), (1180, 60, (9, 4, 0.8), 3), (560, 62, (9, 4, 0.6), 4)):
        x, y, _ = at(px, HZ, d)
        blob((x, y, -0.15), s, snow, 0.06, 5, seed=seed)
    trunk, needles = mat('trunk', '#2a2430', 0.9), mat('needles', '#1e5a64', 0.8, thin=0)
    white = mat('white', '#f2faff', 0.6, thin=0.3)
    for px, d, h in ((1395, 38, 5.6), (1350, 42, 6.8), (1300, 41, 4.6), (1440, 34, 6.2), (1215, 62, 6.2), (1165, 64, 5.0), (1250, 66, 7.4), (530, 64, 5.4), (575, 66, 6.8), (612, 63, 4.4), (1130, 66, 3.8), (490, 66, 4.2)):
        x, y, _ = at(px, HZ, d)
        pine(x, y, h, trunk, needles, white, g)

    def frozen(m):
        n = N(m.node_tree)
        facing = n.add('LayerWeight', Blend=0.42).outputs['Facing']
        z = n.add('SeparateXYZ', Vector=n.add('TexCoord').outputs['Generated']).outputs[2]
        veins = n.math('POWER', n.noise(5.0, 6.0, Distortion=1.2).outputs[0], 3.0)
        c = n.ramp(n.math('ADD', n.math('MULTIPLY', facing, 0.62), n.math('ADD', n.math('MULTIPLY', z, 0.22), veins)), [(0.08, '#1466c4'), (0.4, '#45b8f0'), (0.68, '#b8f2ff'), (1, '#ffffff')])
        e = n.add('Emission', Color=c.outputs[0], Strength=0.62)
        gl = n.add('BsdfGlossy', Color=(1, 1, 1, 1), Roughness=0.08)
        n.add('OutputMaterial', Surface=n.add('MixShader', _0=0.38, _1=e, _2=gl))

    shard = bpy.data.materials.new('shard')
    frozen(shard)
    for px, py, big, n_, lean in ((1262, 520, 3.5, 11, -0.10), (1375, 556, 2.5, 8, 0.1), (1150, 487, 1.7, 7, -0.1), (640, 480, 1.7, 7, 0.1), (545, 500, 1.2, 6, -0.1)):
        d = EYE * FOCAL / (py - HZ)
        x, y, _ = at(px, py, d)
        for i in range(n_):
            a = i * 2.4
            t = (0.12 + 0.62 * (i / n_)) if i else 0.05
            l = big * (1 - 0.68 * i / n_) * g.uniform(0.85, 1.1)
            crystal((x + math.cos(a) * 0.1 * big * t * 2, y + math.sin(a) * 0.1 * big * t, 0), (math.cos(a) * t + lean, math.sin(a) * t * 0.6 - 0.05, 1), l, l * 0.105 + 0.03, shard, g)
        blob((x, y, -0.05), (big * 0.33, big * 0.28, 0.16), snow, 0.1, 4, seed=int(px))
        lamp('#5fd0ff', 9 * big, (x - 0.3, y - 1.0, 0.5), 0.3)

    def cracks(n):
        p = n.add('NewGeometry').outputs['Position']
        bent = n.mix(0.16, p, n.noise(1.1, 5.0, p).outputs[1])
        out = 0.0
        for scale, thin, power in ((0.42, 60.0, 0.85), (1.15, 42.0, 0.4)):
            e = n.add('TexVoronoi', {'feature': 'DISTANCE_TO_EDGE'}, Vector=bent, Scale=scale).outputs[0]
            out = n.math('ADD', out, n.math('MULTIPLY', n.math('SUBTRACT', 1.0, n.math('MULTIPLY', e, thin), True), power))
        frost = n.math('MULTIPLY', n.math('SUBTRACT', n.noise(0.7, 9.0, p).outputs[0], 0.52, True), 1.5)
        far = n.math('EXPONENT', n.math('DIVIDE', n.add('CameraData').outputs['View Distance'], -30.0))
        return n.add('Emission', Color=lin('#a6e6ff'), Strength=n.math('MULTIPLY', n.math('ADD', out, frost), far))

    water('#0c3f86', 0.18, 0.06, 0.25, glow=cracks)
    return sc


def finish(p):
    p.bloom(0.7, 0.3)
    p.glow(700, 428, 700, '#d8f4ff', 0.34, 0.08)
    p.glow(CX, CY - 8, 420, '#8fe4ff', 0.44, 0.26)
    p.rings('#e2faff', ((250, 3, 0.9), (322, 2.4, 0.6), (402, 2, 0.4), (490, 2, 0.22)), 0.55)
    p.sparks('#ffffff', 190, (380, 20, 1400, 690), (0.7, 3.6), 0.85)
    p.shade('#061638')
    p.grade(1.06, 1.12)
