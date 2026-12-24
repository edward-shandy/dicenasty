"""Lava: a mountain on fire above a lake of cooling rock."""

import math

import numpy as np

import lib
from flora import *
from lib import *


def build():
    sc = begin()
    lib.AIR.update(color='#8a2a22', far=520.0, low=16.0)
    top = (700, 150)  # the crater, in pixels
    D = 900
    cx, _, cz = at(top[0], top[1], D)

    def heaven(n, px, py):
        c = n.ramp(n.math('DIVIDE', py, HZ), [(0, '#12060f'), (0.4, '#3d0f1e'), (0.75, '#a8321c'), (1, '#ff9a3a')]).outputs[0]
        dx = n.math('SUBTRACT', px, float(top[0]))
        d = n.math('SQRT', n.math('ADD', n.math('POWER', dx, 2.0), n.math('POWER', n.math('SUBTRACT', py, float(top[1])), 2.0)))
        heat = n.math('EXPONENT', n.math('MULTIPLY', d, -0.0072))
        c = n.mix(n.math('MULTIPLY', heat, 0.85), c, lin('#ff6a20'))
        for scale, cover, seed, flat, much in ((0.0036, 0.46, 2.0, 2.0, 0.95), (0.008, 0.52, 6.0, 1.7, 0.8)):
            amount, up = clouds(n, px, py, scale, flat, cover, 0.16, seed)
            under = n.mix(n.math('SUBTRACT', 1.0, up, True), lin('#1a0b14'), lin('#c2401c'))
            c = n.mix(n.math('MULTIPLY', amount, much), c, n.mix(n.math('MULTIPLY', heat, 1.1, True), under, lin('#ff8a38')))
        # The plume, leaning with the wind.
        rise = n.math('SUBTRACT', float(top[1]) + 6, py)
        mid = n.math('SUBTRACT', dx, n.math('MULTIPLY', n.math('POWER', n.math('MAXIMUM', rise, 0.0), 1.35), 0.17))
        wide = n.math('ADD', 24.0, n.math('MULTIPLY', n.math('MAXIMUM', rise, 0.0), 0.62))
        lump = n.noise(1.0, 9.0, n.add('CombineXYZ', X=n.math('MULTIPLY', px, 0.02), Y=n.math('MULTIPLY', py, 0.02), Z=3.0), Roughness=0.42)
        lump2 = n.noise(1.0, 9.0, n.add('CombineXYZ', X=n.math('MULTIPLY', n.math('ADD', px, 5.0), 0.02), Y=n.math('MULTIPLY', n.math('SUBTRACT', py, 9.0), 0.02), Z=3.0), Roughness=0.42)
        body = n.math('SUBTRACT', n.math('ADD', 1.0, n.math('MULTIPLY', n.math('SUBTRACT', lump.outputs[0], 0.5), 1.3)), n.math('DIVIDE', n.math('ABSOLUTE', mid), wide))
        body = n.math('MULTIPLY', n.math('MULTIPLY', body, 5.0, True), n.math('GREATER_THAN', rise, 0.0))
        lit = n.math('ADD', n.math('MULTIPLY', n.math('SUBTRACT', lump.outputs[0], lump2.outputs[0]), 5.0), n.math('EXPONENT', n.math('MULTIPLY', rise, -0.02)), True)
        return n.mix(body, c, n.mix(lit, lin('#6a2a20'), lin('#ff7a2c')))

    sky(heaven)
    sun('#ff7a3a', 2.6, (-0.35, 0.8, 0.45), 0.2)
    sun('#ffb08a', 1.1, (-0.6, -0.6, 0.6), 0.4)
    lamp('#ff5a1c', 2.6e6, (cx, D - 120, cz + 60), 30)

    def rivers(n):
        """Lava running down from the crater, thinner and more branched further down."""
        p = n.add('SeparateXYZ', Vector=n.add('NewGeometry').outputs['Position'])
        down = n.math('MAXIMUM', n.math('SUBTRACT', cz + 14, p.outputs[2]), 1.0)
        way = n.math('DIVIDE', n.math('SUBTRACT', p.outputs[0], cx), n.math('ADD', n.math('MULTIPLY', down, 1.15), 26.0))
        w = n.noise(1.0, 6.0, n.add('CombineXYZ', X=n.math('MULTIPLY', way, 1.8), Y=n.math('MULTIPLY', down, 0.011))).outputs[0]
        bent = n.math('ADD', way, n.math('MULTIPLY', n.math('SUBTRACT', w, 0.5), 0.8))
        out = 0.0
        for at_, wide in ((-0.62, 0.03), (-0.2, 0.05), (0.06, 0.034), (0.36, 0.045), (0.78, 0.028)):
            g = n.math('DIVIDE', n.math('ABSOLUTE', n.math('SUBTRACT', bent, at_)), wide)
            out = n.math('ADD', out, n.math('EXPONENT', n.math('MULTIPLY', n.math('MULTIPLY', g, g), -1.0)))
        out = n.math('MULTIPLY', out, n.math('ADD', 0.35, n.math('EXPONENT', n.math('MULTIPLY', down, -0.012))), True)
        return n.ramp(out, [(0.05, '#000000'), (0.3, '#a81c06'), (0.62, '#ff6414'), (1, '#ffd070')]).outputs[0]

    basalt = lambda n: n.ramp(n.noise(0.05, 10.0).outputs[0], [(0.4, '#120a10'), (0.6, '#7a4a42')]).outputs[0]

    def cone(x):
        q = abs(x - top[0] - 6 * math.sin(x * 0.03))
        return (HZ - top[1]) * max(0.0, 1 - max(0, q - 34) / 470) ** 1.7 - (7 * (1 - q / 34) ** 0.5 * (1 + 0.4 * math.sin(x)) if q < 34 else 0) + 1.6 * math.sin(x * 0.19) + math.sin(x * 0.43)

    ridge(mat('volcano', basalt, 0.95, glow=rivers, power=1.25, haze=0.13, spec=0.1), D, HZ, cone, 150, 1260, depth=0.12, step=2, crag=9, seed=4)
    black = mat('rock', lambda n: n.ramp(n.noise(1.4, 10.0).outputs[0], [(0.35, '#120a0e'), (0.7, '#54383a')]), 0.8, haze=0.5, bump=lambda n: n.noise(3.0, 9.0).outputs[0])
    spikes = lambda *t: lambda x: max(h * max(0, 1 - abs((x - c) / w)) ** 0.8 for c, h, w in t) + 5 * abs(math.sin(x * 0.11)) + 3 * abs(math.sin(x * 0.29))
    ridge(black, 240, HZ, spikes((1330, 190, 90), (1240, 120, 70), (1420, 150, 80), (1150, 54, 70), (430, 60, 90), (520, 34, 70), (1060, 22, 90)), crag=8, depth=0.3, step=3, seed=9)
    # Columns of basalt with glowing joints.
    hot = mat('hot', '#ff6a1c', glow='#ff7a20', power=1.1, haze=0)
    g = np.random.default_rng(4)
    for px0, d0, n_, tall in ((1290, 26, 30, 3.6), (1400, 21, 22, 2.7), (1175, 38, 18, 2.4), (585, 42, 14, 1.9)):
        x0, y0, _ = at(px0, HZ, d0)
        for i in range(n_):
            a, r = i * 2.4, 0.3 * math.sqrt(i + 0.3)
            x, y = x0 + math.cos(a) * r, y0 + math.sin(a) * r
            h = tall * math.exp(-((r / 1.5) ** 2)) * g.uniform(0.7, 1.1) + 0.12
            v = [(x + math.cos(k * math.pi / 3) * 0.275, y + math.sin(k * math.pi / 3) * 0.275, z + (0.06 * math.sin(k + i) if z else 0)) for z in (-0.3 + 0, h) for k in range(6)]
            f = [(k, (k + 1) % 6, 6 + (k + 1) % 6, 6 + k) for k in range(6)] + [tuple(range(6, 12))]
            ob = mesh('column', v, f, black, False)
            b = ob.modifiers.new('b', 'BEVEL')
            b.width, b.segments = 0.03, 2
        lamp('#ff5a18', 260, (x0 - 0.8, y0 - 2.2, 0.35), 0.4)
        blob((x0, y0, -0.2), (1.9, 1.4, 0.34), black, 0.25, 4, seed=px0)
    for px, py, s in ((1120, 502, 0.42), (1090, 494, 0.28), (650, 505, 0.4), (700, 497, 0.25), (1345, 574, 0.42), (520, 540, 0.42)):
        d = EYE * FOCAL / (py - HZ)
        x, y, _ = at(px, py, d)
        blob((x, y, 0), (s, s * 0.8, s * 0.8), black, 0.3, 4, seed=py)

    def crust(n):
        p = n.add('NewGeometry').outputs['Position']
        bent = n.mix(0.2, p, n.noise(0.8, 6.0, p).outputs[1])
        hot_ = 0.0
        for scale, thin, power in ((0.36, 10.0, 1.0), (1.0, 9.0, 0.45)):
            e = n.add('TexVoronoi', {'feature': 'DISTANCE_TO_EDGE'}, Vector=bent, Scale=scale).outputs[0]
            hot_ = n.math('ADD', hot_, n.math('MULTIPLY', n.math('POWER', n.math('SUBTRACT', 1.0, n.math('MULTIPLY', e, thin), True), 2.2), power))
        hot_ = n.math('MULTIPLY', hot_, n.math('ADD', 0.1, n.noise(0.22, 3.0, p).outputs[0]), True)
        c = n.ramp(hot_, [(0.02, '#0c0508'), (0.2, '#5a1006'), (0.52, '#f04a0e'), (0.85, '#ffb040'), (1, '#ffe8a0')])
        return n.add('Emission', Color=c.outputs[0], Strength=1.0)

    water('#0a0406', 0.7, 0.2, 0.75, glow=crust)
    return sc


def finish(p):
    p.bloom(0.66, 0.26, (5, 20, 55))
    # The fountain at the crater, thrown up in arcs.
    r = np.random.default_rng(8)
    light = np.zeros(p.a.shape[:2])
    for _ in range(170):
        vx, vy, size = r.normal() * 26, r.uniform(50, 118), r.uniform(0.7, 1.9)
        for t in np.linspace(0.1, 1.5, 34):
            x, y = 700 + vx * t, 154 - vy * t + 52 * t * t
            if y > 200:
                break
            i, j = int(y * p.k), int(x * p.k)
            q = int(5 * p.k)
            if i < q:
                continue
            sl = np.s_[i - q : i + q, j - q : j + q]
            light[sl] += np.exp(-((np.hypot(p.x[sl] - x, p.y[sl] - y) / size) ** 2)) * (1.1 - 0.6 * t) * 0.26
    p.add(np.clip(light, 0, 1), '#ffb050')
    p.add(np.clip((light - 0.8) * 0.6, 0, 1), '#ffffff')
    p.glow(700, 135, 150, '#ff7a28', 0.62)
    p.glow(700, 425, 620, '#ff8a3c', 0.36, 0.1)
    p.glow(CX, CY - 8, 420, '#ff7a2c', 0.4, 0.26)
    p.rings('#ffc070', ((250, 3.4, 0.9), (322, 2.8, 0.6), (402, 2.2, 0.4), (490, 2, 0.2)), 0.5)
    p.sparks('#ffa648', 260, (380, 40, 1400, 690), (0.7, 3.2), 0.95)
    p.shade('#240709')
    p.grade(1.08, 1.08)
