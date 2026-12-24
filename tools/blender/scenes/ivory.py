"""Ivory: a warm lagoon in the morning, where every voyage starts."""

import math

import numpy as np

import lib
from flora import *
from lib import *
from sakura import box


def palm(root, height, lean, bark, leaf, nuts, fronds=15, seed=0, trunk=True):
    r = np.random.default_rng(seed)
    root = np.array(root, float)
    pts = [root + np.array([lean[0] * t**1.7, lean[1] * t**1.7, height * t]) for t in np.linspace(0, 1, 26)]
    if trunk:
        tube(pts, [0.17 * (1.35 - 0.65 * t) * (1 + 0.09 * (i % 2)) + (0.12 if i == 0 else 0) for i, t in enumerate(np.linspace(0, 1, 26))], bark, sides=10)
    top = pts[-1]
    v, f = [], []
    for k in range(fronds):
        a = k * 2.4 + r.random() * 0.4
        up, length = r.uniform(-0.15, 0.85), r.uniform(2.3, 3.0)
        out = np.array([math.cos(a), math.sin(a), 0])
        side = np.array([-math.sin(a), math.cos(a), 0])
        rib = []
        for i in range(24):
            t = i / 23
            rib.append(top + out * length * t * (1 - 0.16 * t) + np.array([0, 0, up * length * 0.62 * t - (1.25 + 0.4 * up) * length * 0.5 * t * t]))
        for i in range(2, 24):
            t = i / 23
            d = rib[i] - rib[i - 1]
            d /= np.linalg.norm(d)
            l = 0.78 * math.sin(math.pi * min(1, 0.16 + 0.84 * t)) ** 0.6 * (1.12 - 0.5 * t)
            for s in (-1, 1):
                b = len(v)
                tip = rib[i] + (side * s * 0.85 + d * 0.62) * l + np.array([0, 0, -0.42 * l * r.uniform(0.6, 1.4)])
                mid = rib[i] + (side * s * 0.85 + d * 0.5) * l * 0.5 + np.array([0, 0, 0.03])
                w = d * 0.052
                v += [rib[i] - w, rib[i] + w, mid + w, mid - w, tip]
                f += [(b, b + 1, b + 2), (b, b + 2, b + 3), (b + 3, b + 2, b + 4)]
        tube(rib, [0.026 * (1 - 0.8 * i / 23) for i in range(24)], leaf[1], sides=4)
    mesh('fronds', v, f, leaf[0], False)
    for k in range(5 if trunk else 0):
        a = k * 1.3
        blob(top + np.array([math.cos(a) * 0.2, math.sin(a) * 0.2, -0.2]), (0.13, 0.13, 0.15), nuts, 0.02, 2)


def hut(place, s, wood, straw, glow):
    """A thatched hut over the water."""
    x, y, z = place
    for a in (-1, 1):
        for b in (-1, 1):
            tube([(x + a * s, y + b * s * 0.8, -0.5), (x + a * s, y + b * s * 0.8, z + s * 1.2)], [0.06 * s] * 2, wood)
    box((x, y, z), (s * 1.35, s * 1.15, 0.05 * s), wood)
    box((x, y, z + 0.62 * s), (s * 0.92, s * 0.72, 0.58 * s), wood)
    box((x - 0.25 * s, y - 0.74 * s, z + 0.55 * s), (0.2 * s, 0.02, 0.45 * s), glow)
    box((x + 0.45 * s, y - 0.74 * s, z + 0.72 * s), (0.2 * s, 0.02, 0.2 * s), glow)
    for i in range(16):  # rails
        tube([(x + (i / 7.5 - 1) * 1.33 * s, y - 1.13 * s, z), (x + (i / 7.5 - 1) * 1.33 * s, y - 1.13 * s, z + 0.34 * s)], [0.018 * s] * 2, wood, sides=4)
    tube([(x - 1.35 * s, y - 1.13 * s, z + 0.35 * s), (x + 1.35 * s, y - 1.13 * s, z + 0.35 * s)], [0.025 * s] * 2, wood)
    # The thatch, straw by straw.
    v, f = [], []
    n = 5200
    ridge_, eave, low, high = 0.62, 1.55, z + 0.95 * s, z + 2.25 * s
    for _ in range(n):
        q, u, t = rng.integers(0, 4), rng.uniform(-1, 1), rng.random()
        def on(t, u):
            wx, wy = s * (eave + (ridge_ - eave) * t), s * (1.3 * (1 - t) + 0.02)
            h = low + (high - low) * t ** 1.15
            return np.array([(u * wx, -wy, h), (wx, u * wy, h), (u * wx, wy, h), (-wx, u * wy, h)][q]) + np.array([x, y, 0])
        a, b = on(min(1, t + 0.17), u), on(t - 0.05, u + rng.normal() * 0.025)
        w = np.array([0.02, 0.02, 0.0]) * s
        o = rng.normal(size=3) * 0.014 * s
        k = len(v)
        v += [a - w + o, a + w + o, b + w + o, b - w + o]
        f.append((k, k + 1, k + 2, k + 3))
    mesh('thatch', v, f, straw, False)


def boat(px, d, s, hull, sail):
    x, y, _ = at(px, HZ, d)
    v, f = [], []
    for i in range(13):
        t = i / 12 * 2 - 1
        w = 0.34 * (1 - abs(t) ** 2.4)
        z = 0.34 + 0.22 * t * t
        v += [(x + t * 1.7 * s, y - w * s, z * s), (x + t * 1.45 * s, y, -0.1), (x + t * 1.7 * s, y + w * s, z * s)]
    for i in range(12):
        for q in range(2):
            f.append((i * 3 + q, i * 3 + q + 1, i * 3 + 4 + q, i * 3 + 3 + q))
    mesh('hull', v, f, hull)
    tube([(x, y, 0), (x, y, 4.3 * s)], [0.045 * s, 0.03 * s], hull)
    for side, wide, tall in ((1, 1.75, 4.0), (-1, 1.25, 3.4)):
        v, f = [], []
        for i in range(9):
            for j in range(9):
                a, b = i / 8, j / 8
                w = wide * (1 - a) * b
                v.append((x + side * (w + 0.05) * s, y - math.sin(math.pi * b) * 0.32 * (1 - a) * s, (0.62 + a * (tall - 0.62)) * s))
        for i in range(8):
            for j in range(8):
                f.append((i * 9 + j, i * 9 + j + 1, i * 9 + j + 10, i * 9 + j + 9))
        mesh('sail', v, f, sail)


def build():
    sc = begin()
    lib.AIR.update(color='#bfe4f2', far=520.0, low=0.0)

    def heaven(n, px, py):
        c = n.ramp(n.math('DIVIDE', py, HZ), [(0, '#1668c4'), (0.4, '#3fa3e6'), (0.75, '#9adcf2'), (0.93, '#fdeccb'), (1, '#ffdca0')]).outputs[0]
        d = n.math('SQRT', n.math('ADD', n.math('POWER', n.math('SUBTRACT', px, 560.0), 2.0), n.math('POWER', n.math('SUBTRACT', py, 330.0), 2.0)))
        c = n.mix(n.math('MULTIPLY', n.math('EXPONENT', n.math('MULTIPLY', d, -0.0065)), 0.75), c, lin('#fff0c0'))
        for scale, cover, seed, flat, much in ((0.0036, 0.55, 5.0, 4.2, 0.6), (0.0058, 0.50, 12.0, 1.5, 1.0)):
            amount, top = clouds(n, px, py, scale, flat, cover, 0.07 if flat < 2 else 0.2, seed)
            if flat < 2:  # the big ones pile up on the horizon
                amount = n.math('MULTIPLY', amount, n.math('SUBTRACT', 1.0, n.math('DIVIDE', n.math('ABSOLUTE', n.math('SUBTRACT', py, 310.0)), 170.0), True), True)
                amount = n.math('MULTIPLY', amount, 2.2, True)
            c = n.mix(n.math('MULTIPLY', amount, much), c, n.mix(top, lin('#9fbfe2'), lin('#fffdf5')))
        return c

    sky(heaven)
    sun('#fff0cc', 4.2, (-0.55, -0.35, 0.62), 0.02)
    sun('#8fd0ff', 0.8, (0.6, -0.6, 0.5), 0.6)
    green = lambda a, b, hz: mat('green', lambda n: n.ramp(n.noise(0.5, 9.0).outputs[0], [(0.32, a), (0.68, b)]), 0.95, haze=hz, spec=0.1, bump=lambda n: n.noise(0.9, 8.0).outputs[0])
    ridge(green('#4a8f7a', '#8cc79a', 1.0), 900, HZ, towers((760, 92, 90), (870, 60, 120), (620, 40, 90), (1120, 70, 160), (1300, 105, 110)), crag=6, seed=5)
    ridge(green('#1f7a4a', '#6cc05a', 0.55), 330, HZ, towers((1240, 62, 130), (1390, 100, 90), (1080, 26, 80), (420, 34, 120)), crag=5, seed=7)
    sand = mat('sand', lambda n: n.ramp(n.noise(2.4, 8.0).outputs[0], [(0.3, '#e2bf86'), (0.7, '#fff0cc')]), 0.95)
    rock = mat('rock', lambda n: n.ramp(n.noise(2.0, 9.0).outputs[0], [(0.3, '#5d5348'), (0.7, '#b3a28c')]), 0.9, bump=lambda n: n.noise(5.0, 8.0).outputs[0])
    bush = green('#1c7a3a', '#74c447', 0.4)
    for px, d, s, seed in ((1440, 29, (6.5, 4, 0.75), 1), (1290, 38, (6, 3, 0.6), 2)):
        x, y, _ = at(px, HZ, d)
        blob((x, y, -0.12), s, sand, 0.05, 5, seed=seed)
    for px, py, s, seed in ((1135, 484, 0.55, 3), (1165, 494, 0.36, 4), (1345, 548, 0.42, 5), (1378, 560, 0.7, 6), (600, 470, 0.7, 7), (566, 474, 0.4, 8)):
        d = EYE * FOCAL / (py - HZ)
        x, y, _ = at(px, py, d)
        blob((x, y, 0), (s, s * 0.8, s * 0.7), rock, 0.22, 4, seed=seed)
    bark = mat('palmbark', lambda n: n.ramp(n.noise(6.0, 6.0).outputs[0], [(0.3, '#7a5a3c'), (0.7, '#c09a6c')]), 0.9)
    leaf = (mat('frond', lambda n: n.ramp(n.noise(1.4, 4.0).outputs[0], [(0.3, '#1f8a34'), (0.7, '#a4dc3e')]), thin=0.5), mat('rib', '#9ac24a', 0.7))
    nuts = mat('nuts', '#7a4a22', 0.5)
    for px, d, h, lean, seed in ((1330, 27, 6.6, (-2.3, -0.6), 1), (1400, 25, 5.2, (-1.0, -1.0), 2), (1376, 31, 8.4, (0.8, 0.3), 3), (1232, 38, 6.4, (-2.0, 0.2), 4), (1275, 40, 8.0, (1.0, 0.2), 5)):
        x, y, _ = at(px, HZ, d)
        palm((x, y, 0.2), h, lean, bark, leaf, nuts, seed=seed)
    leafy = [mat(f'leafy{i}', c, thin=0.4) for i, c in enumerate(('#2c8a34', '#58b53c', '#93d24a'))]
    spots = np.array([(*at(px, HZ, d)[:2], 0.75) for px, d in ((1300, 39), (1340, 38), (1385, 30), (1430, 29), (1440, 27), (1255, 41), (1360, 34))])
    puffs(spots, 900, 1.15, 0.15, leafy, 0.7)
    wood = mat('wood', lambda n: n.ramp(n.noise(1.0, 6.0, n.add('Mapping', Vector=n.add('TexCoord').outputs['Object'], Scale=(3, 3, 26))).outputs[0], [(0.3, '#7a4c2a'), (0.7, '#c28a54')]), 0.8)
    straw = mat('straw', lambda n: n.ramp(n.noise(7.0, 3.0).outputs[0], [(0.3, '#a8803e'), (0.7, '#f0cf86')]), 0.95)
    warm = mat('warm', '#6a3a1a', glow='#ffb060', power=0.8)
    for px, d, s in ((1108, 40, 1.05), (1188, 47, 1.05), (1040, 58, 1.05)):
        x, y, _ = at(px, HZ, d)
        hut((x, y, 0.75), s, wood, straw, warm)
    boat(520, 62, 1.5, mat('hull', '#f7f1e2', 0.3, glow='#fff4e0', power=0.3), mat('sail', '#fffaf0', thin=0.5, glow='#fff4e0', power=0.42))
    boat(905, 170, 2.0, mat('hull2', '#c8553a', 0.4), mat('sail2', '#ffd9a0', thin=0.5, glow='#ffb870', power=0.4))

    def shoal(n):
        """Sand showing through shallow water, with nets of light on it."""
        p = n.add('NewGeometry').outputs['Position']
        w = n.add('Mapping', Vector=p, Scale=(1.0, 1.0, 1))
        bent = n.mix(0.22, w.outputs[0], n.noise(0.9, 3.0, p).outputs[1])
        net = n.add('TexVoronoi', {'feature': 'DISTANCE_TO_EDGE'}, Vector=bent, Scale=1.5).outputs[0]
        lines = n.math('POWER', n.math('SUBTRACT', 1.0, n.math('MULTIPLY', net, 3.2), True), 5.0)
        near = n.math('SUBTRACT', 1.15, n.math('DIVIDE', n.add('CameraData').outputs['View Distance'], 34.0), True)
        shallow = n.ramp(n.noise(0.11, 3.0, p).outputs[0], [(0.4, '#0b7f96'), (0.62, '#2fc4bd')])
        c = n.mix(n.math('MULTIPLY', lines, 0.5), shallow.outputs[0], lin('#c8fff0'))
        return n.add('Emission', Color=c, Strength=n.math('ADD', n.math('MULTIPLY', near, 0.62), 0.1))

    water('#0d6f8e', 1.1, 0.03, 0.42, glow=shoal)
    # Gulls.
    white = mat('gull', '#ffffff', 0.8, haze=0, glow='#ffffff', power=0.6)
    for px, py, s in ((560, 150, 1.0), (610, 128, 0.75), (520, 186, 0.6), (1010, 92, 0.8)):
        x, y, z = at(px, py, 40)
        for q in (-1, 1):
            mesh('wing', [(x, y, z), (x + q * 0.42 * s, y - 0.12, z + 0.2 * s), (x + q * 0.95 * s, y, z + 0.06 * s), (x + q * 0.42 * s, y + 0.14, z + 0.13 * s)], [(0, 1, 2, 3)], white, False)
    # A palm leaf close by, at the top.
    x, y, z = at(300, -170, 4.6)
    palm((x, y, z - 1), 1.0, (0, 0), bark, leaf, nuts, 11, 8, False)
    return sc


def finish(p):
    p.bloom(0.86, 0.22)
    p.glow(560, 330, 420, '#ffe9b0', 0.3)
    p.glow(CX, CY - 8, 420, '#fff2c8', 0.34, 0.26)
    p.rings('#ffffff', ((250, 3.2, 0.9), (322, 2.6, 0.65), (402, 2.2, 0.45), (490, 2, 0.25)), 0.6)
    p.sparks('#ffffff', 70, (440, 445, 1390, 680), (0.7, 3.0), 0.9)
    p.shade('#07304a', 0.93)
    p.grade(1.05, 1.12)
