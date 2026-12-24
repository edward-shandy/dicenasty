"""Behind the lobby: a town on a cliff by the sea under a floating castle, seen past a gate with cherry blossom.

The town is the game's own Olive Coast. LOBBY_TOWN points at its raw model, made with
`blender -b --factory-startup -P ../world/islands.py -- <dir> mediterranean`.
"""

import math
import os
import sys

import bpy
import numpy as np

import lib
from flora import *
from ivory import boat
from lib import *
from sakura import box
from star import palace

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'voyage'))
ours = sys.modules.pop('lib')  # the game's models have a lib of their own
from glb import load  # noqa: E402

sys.modules['lib'] = ours

TALL = H > W
# Where things stand, in pixels: (wide, tall).
pick = lambda wide, tall: tall if TALL else wide
TOWN = pick((925, 64), (520, 62))
CASTLE = pick((1122, 146, 172), (520, 372, 118))


def town(px, d, wide, z):
    """The model, its cliff, a waterfall and a row of arches below it."""
    x, y, _ = at(px, HZ, d)
    root = load(os.environ['LOBBY_TOWN'], 1.0, 1.0)
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ v.co for o in root.children_recursive if o.type == 'MESH' for v in o.data.vertices]
    lo, hi = np.min(pts, 0), np.max(pts, 0)
    s = wide / (hi[0] - lo[0])
    root.scale = (s, s, s)
    root.location = (x - (lo[0] + hi[0]) / 2 * s, y - (lo[1] + hi[1]) / 2 * s, z)
    print('== town', lo, hi, s)
    deep = (hi[1] - lo[1]) * s / 2

    stone = mat('cliff', lambda n: n.ramp(n.noise(0.9, 10.0, n.add('Mapping', Vector=n.add('NewGeometry').outputs['Position'], Scale=(1.0, 1.0, 0.4))).outputs[0], [(0.32, '#4c4a78'), (0.5, '#a08c98'), (0.7, '#ecd2b8')]), 0.9, bump=lambda n: n.noise(1.8, 9.0).outputs[0])
    g = np.random.default_rng(4)
    a = wide / 2
    for i in range(30):
        q = math.pi * (1.06 + 0.88 * i / 29)
        for k, (out, h) in enumerate(((0.80, z * 0.5), (0.93, z * 0.48), (1.02, z * 0.26))):
            c = (x + math.cos(q) * a * out * g.uniform(0.95, 1.05), y + math.sin(q) * deep * out, h - 0.6)
            blob(c, (g.uniform(1.0, 1.7), g.uniform(1.0, 1.6), h + 0.55 + g.uniform(-0.3, 0.2)), stone, 0.17, 4, 1.3, seed=i * 3 + k)
    leafy = [mat(f'leafy{i}', c, thin=0.4) for i, c in enumerate(('#2c7a3c', '#55a844', '#96cc58'))]
    edge = []
    for i in range(110):
        q = math.pi * g.uniform(1.03, 1.97)
        out, h = [(1.0, z * 0.98), (1.06, z * 0.72), (1.1, z * 0.42), (1.12, 0.5)][g.integers(0, 4)]
        edge.append((x + math.cos(q) * a * out, y + math.sin(q) * deep * out - 0.5, h + g.uniform(-0.3, 0.3)))
    for part, size in ((edge[:60], 0.6), (edge[60:], 0.95)):
        puffs(np.array(part), int(420 * size), size, 0.13, leafy, 0.8)

    # Water over the edge, white and long, and its spray.
    fall = mat('fall', lambda n: n.ramp(n.noise(1.0, 6.0, n.add('Mapping', Vector=n.add('NewGeometry').outputs['Position'], Scale=(9, 9, 0.3))).outputs[0], [(0.38, '#5f94d8'), (0.52, '#c4e0ff'), (0.62, '#ffffff')]), glow='#b8d8ff', power=0.14)
    fx, fy = x + a * 0.10, y - deep * 1.08
    tube([(fx, fy + 3.0, z + 0.05), (fx, fy + 0.2, z), (fx, fy - 0.9, z * 0.8), (fx, fy - 1.3, z * 0.4), (fx, fy - 1.5, -0.1)], [0.34, 0.38, 0.42, 0.5, 0.68], fall, sides=20)
    foam = mat('foam', '#ffffff', 0.9, glow='#e8f4ff', power=0.5, thin=0.5)
    puffs(np.array([(fx + g.uniform(-1.1, 1.1), fy - 1.8, 0.2) for _ in range(8)]), 120, 0.5, 0.09, [foam], 0.6)

    # Arches in front of the rock.
    pale = mat('arches', lambda n: n.ramp(n.noise(3.0, 8.0).outputs[0], [(0.35, '#b89a8a'), (0.65, '#f4dcc0')]), 0.85, bump=lambda n: n.noise(8.0, 6.0).outputs[0])
    bays, w, tall = 5, 1.75, z * 0.62
    ax, ay = x + a * 0.26, y - deep * 1.14
    for i in range(bays):
        l = ax + i * w
        r, mid, spring = w * 0.36, l + w / 2, tall - w * 0.62
        v = [(l, ay, -0.4), (l, ay, tall), (l + w, ay, tall), (l + w, ay, -0.4), (mid + r, ay, -0.4)]
        v += [(mid + math.cos(t) * r, ay, spring + math.sin(t) * r) for t in np.linspace(0, math.pi, 14)] + [(mid - r, ay, -0.4)]
        ob = mesh('bay', v, [tuple(range(len(v)))], pale, False)
        m = ob.modifiers.new('s', 'SOLIDIFY')
        m.thickness, m.offset = 0.9, 0
    box((ax + bays * w / 2, ay, tall + 0.12), (bays * w / 2 + 0.15, 0.62, 0.14), pale)


def gate(burning=True, shift=0):
    """Old timber close by on the left, with a lantern on it."""
    wood = mat('timber', lambda n: n.ramp(n.noise(1.0, 9.0, n.add('Mapping', Vector=n.add('TexCoord').outputs['Object'], Scale=(16, 16, 1.4)), Distortion=0.6).outputs[0], [(0.32, '#4a2238'), (0.68, '#b06a4c')]), 0.7, bump=lambda n: n.noise(1.0, 8.0, n.add('Mapping', Vector=n.add('TexCoord').outputs['Object'], Scale=(20, 20, 1.6))).outputs[0])
    dark, gold = mat('iron', '#3a2030', 0.5), mat('brass', '#e8a848', 0.3, 0.85, glow='#ff9a40', power=0.12)
    d = 6.0
    post, top, beam = pick((112, -60, 92), (18, -60, 196))
    p = lambda px, py, e=0.0: at(px + shift, py, d + e)
    tube([p(post, 1700 if TALL else 760), p(post, top)], [0.17, 0.15], wood, sides=24)
    tube([p(post - 130, beam + 14), p(post + pick(330, 250), beam - 26)], [0.115, 0.1], wood, sides=20)
    tube([p(post - 130, beam - 58, 0.3), p(post + pick(400, 330), beam - 104, 0.3)], [0.14, 0.12], wood, sides=20)
    tube([p(post + 6, beam + 150, -0.05), p(post + 128, beam - 8, -0.05)], [0.075, 0.075], wood, sides=16)
    for py in (beam + 175, beam + 60):
        tube([p(post, py), p(post, py + 14)], [0.185, 0.185], gold, sides=24)
    # The lantern: six panes in a frame, a roof with turned-up corners, a tassel.
    lx, ly = pick((262, 172), (150, 312))
    x, y, z = p(lx, ly, -0.15)
    s = 0.27
    if burning:
        lit = mat('pane', lambda n: n.ramp(n.add('SeparateXYZ', Vector=n.add('TexCoord').outputs['Generated']).outputs[2], [(0, '#ffb45a'), (0.5, '#fff0c0'), (1, '#ffb050')]), glow=lambda n: n.ramp(n.add('SeparateXYZ', Vector=n.add('TexCoord').outputs['Generated']).outputs[2], [(0.02, '#ff8a34'), (0.45, '#ffe6a4'), (0.98, '#ff9238')]), power=1.05, haze=0)
    else:
        lit = mat('pane', '#5a6488', 0.5, haze=0)
    six = lambda q, h, o=0.0: [(x + math.cos(i * math.pi / 3 + o) * q, y + math.sin(i * math.pi / 3 + o) * q, h) for i in range(6)]

    def shell(rings, m):
        v = [c for r in rings for c in r]
        mesh('shell', v, [(k * 6 + i, k * 6 + (i + 1) % 6, k * 6 + 6 + (i + 1) % 6, k * 6 + 6 + i) for k in range(len(rings) - 1) for i in range(6)], m, False)

    shell([six(s * 0.5, z - s * 0.75), six(s * 0.72, z - s * 0.1), six(s * 0.74, z + s * 0.62)], lit)
    for i in range(6):
        tube([six(s * 0.52, z - s * 0.78)[i], six(s * 0.74, z - s * 0.1)[i], six(s * 0.76, z + s * 0.66)[i]], [0.012] * 3, dark)
        j = (i + 1) % 6
        for q, h in ((0.52, -0.76), (0.74, -0.1), (0.75, 0.3), (0.76, 0.64)):
            tube([six(s * q, z + s * h)[i], six(s * q, z + s * h)[j]], [0.010] * 2, dark)
        tube([six(s * 1.18, z + s * 0.78)[i], six(s * 1.02, z + s * 0.68)[i], six(s * 0.5, z + s * 0.98)[i], six(s * 0.12, z + s * 1.24)[i]], [0.018, 0.016, 0.014, 0.012], gold)
    shell([six(s * 1.0, z + s * 0.64), six(s * 1.04, z + s * 0.7), six(s * 0.5, z + s * 0.96), six(s * 0.1, z + s * 1.22)], wood)
    shell([six(s * 0.62, z - s * 0.74), six(s * 0.56, z - s * 0.86), six(s * 0.05, z - s * 0.94)], gold)
    tube([(x, y, z + s * 1.2), (x, y, z + s * 1.9), (x, y, z + s * 3.4)], [0.02, 0.012, 0.012], gold)
    red = mat('tassel', '#b81f48', 0.8, glow='#c02050', power=0.15)
    blob((x, y, z - s * 1.08), (0.03, 0.03, 0.035), gold, 0, 3)
    for i in range(26):
        q, r = i * 2.4, 0.03 * math.sqrt(i / 26)
        tube([(x + math.cos(q) * r, y + math.sin(q) * r, z - s * 1.12), (x + math.cos(q) * r * 1.5, y + math.sin(q) * r * 1.5, z - s * 1.85)], [0.007, 0.006], red, sides=4)
    if burning:
        lamp('#ffb860', 34, (x + 0.1, y - 0.55, z), 0.2)
    return wood


def twig(path, d, size, petals, leaves, bark, per=9, radius=(0.16, 0.1, 0.12)):
    """A twig along the pixels of `path` with blossom all along it."""
    pts = [at(px, py, d + 0.15 * (i % 2)) for i, (px, py) in enumerate(path)]
    tube(pts, list(np.linspace(0.045, 0.01, len(pts))), bark)
    fine = [np.array(a) + (np.array(b) - np.array(a)) * t for a, b in zip(pts, pts[1:]) for t in (0, 0.33, 0.66)] + [np.array(pts[-1])]
    bush(fine, per, radius, size, petals, leaves)


def build():
    sc = begin()
    lib.AIR.update(color='#a8c0f4', far=560.0, low=0.0)
    sc.camera.data.dof.focus_distance = 40

    def heaven(n, px, py):
        c = n.ramp(n.math('DIVIDE', py, HZ), [(0, '#2446b0'), (0.35, '#4a7ee0'), (0.7, '#92bcf8'), (0.92, '#dcdcff'), (1, '#ffe2ea')]).outputs[0]
        for scale, cover, seed, flat, much in ((0.0040, 0.54, 5.0, 3.6, 0.55), (0.0062, 0.47, 14.0, 1.25, 1.0)):
            amount, top = clouds(n, px, py, scale * pick(1, 0.9), flat, cover, 0.06 if flat < 2 else 0.2, seed)
            if flat < 2:  # great heaps behind the town
                mid = HZ * pick(0.60, 0.70)
                amount = n.math('MULTIPLY', amount, n.math('SUBTRACT', 1.0, n.math('DIVIDE', n.math('ABSOLUTE', n.math('SUBTRACT', py, mid)), HZ * 0.42), True), True)
                amount = n.math('MULTIPLY', amount, 2.4, True)
            c = n.mix(n.math('MULTIPLY', amount, much), c, n.mix(top, lin('#a8aef0'), lin('#fff8fa')))
        return c

    sky(heaven)
    sun('#fff0d8', 4.0, (-0.5, -0.62, 0.6), 0.02)
    sun('#a8b8ff', 1.0, (0.6, -0.5, 0.5), 0.6)
    green = lambda a, b, hz: mat('green', lambda n: n.ramp(n.noise(0.5, 9.0).outputs[0], [(0.32, a), (0.68, b)]), 0.95, haze=hz, spec=0.1, bump=lambda n: n.noise(0.9, 8.0).outputs[0])
    if TALL:
        ridge(green('#4a7aa0', '#90b8c8', 1.0), 900, HZ, towers((80, 90, 110), (240, 60, 120), (420, 80, 160), (660, 96, 90)), crag=6, seed=5)
    else:
        ridge(green('#4a7aa0', '#90b8c8', 1.0), 900, HZ, towers((420, 60, 120), (600, 84, 100), (740, 70, 90), (1220, 80, 120), (1380, 96, 90)), crag=6, seed=5)
    town(*TOWN, pick(23.0, 20.0), pick(4.4, 7.0))

    cream = mat('wall', lambda n: n.ramp(n.noise(1.4, 8.0).outputs[0], [(0.35, '#f0d8d8'), (0.65, '#fffaf0')]), 0.6, haze=0.35)
    gold = mat('gold', '#ffc65a', 0.3, 0.8, glow='#ffa840', power=0.2, haze=0.3)
    roof = mat('roof', lambda n: n.ramp(n.noise(3.0, 6.0).outputs[0], [(0.35, '#e8a858'), (0.65, '#ffe0a0')]), 0.4, 0.3, haze=0.35)
    lit = mat('lit', '#ffe2a0', glow='#ffc870', power=0.8, haze=0)
    rock = mat('rock', lambda n: n.ramp(n.noise(0.8, 9.0).outputs[0], [(0.35, '#5a5a9a'), (0.7, '#c0b0d8')]), 0.85, haze=0.5, bump=lambda n: n.noise(1.6, 8.0).outputs[0])
    palace(*at(*CASTLE), cream, gold, roof, lit, rock, np.random.default_rng(6), 300)

    sail = lambda i, c: (mat(f'hull{i}', c, 0.45), mat(f'sail{i}', '#fff4e4', thin=0.5, glow='#ffeedc', power=0.4))
    for i, (px, d, s, c) in enumerate(pick(((1165, 38, 0.72, '#a85a34'), (1262, 58, 0.72, '#c87848'), (655, 70, 0.8, '#8a4a3a'), (560, 130, 0.9, '#b06a40')), ((640, 34, 0.7, '#a85a34'), (120, 96, 1.0, '#c87848'), (230, 130, 0.9, '#8a4a3a')))):
        boat(px, d, s, *sail(i, c))
    white = mat('gull', '#ffffff', 0.8, haze=0, glow='#ffffff', power=0.6)
    for px, py, s in pick(((688, 96, 1.0), (722, 112, 0.7), (640, 128, 0.6)), ((300, 330, 0.9), (352, 352, 0.6))):
        x, y, z = at(px, py, 46)
        for q in (-1, 1):
            mesh('wing', [(x, y, z), (x + q * 0.42 * s, y - 0.12, z + 0.2 * s), (x + q * 0.95 * s, y, z + 0.06 * s), (x + q * 0.42 * s, y + 0.14, z + 0.13 * s)], [(0, 1, 2, 3)], white, False)
    water('#23499c', 1.0, 0.04, 0.3)

    gate()
    near = pinks('#f583b2', '#ffe4ef', 0.22)
    bark = mat('bark', '#4a2838', 0.9)
    leaves = [mat(f'young{i}', c, thin=0.4) for i, c in enumerate(('#a83a62', '#c85a78'))]

    def spray(path, d, size, per=9, radius=(0.16, 0.1, 0.12)):
        twig(path, d, size, near, leaves, bark, per, radius)

    if TALL:
        spray(((-40, 150), (60, 176), (160, 150), (250, 178), (330, 160)), 5.4, 0.085)
        spray(((-30, 300), (30, 330), (62, 400), (80, 470)), 5.2, 0.085)
        spray(((740, 90), (660, 120), (590, 100), (520, 128)), 5.6, 0.085)
        spray(((740, 1010), (690, 1050), (640, 1110), (600, 1180)), 5.8, 0.09)
        spray(((-30, 1080), (30, 1110), (70, 1180), (110, 1250)), 5.6, 0.09)
    else:
        spray(((40, 60), (130, 20), (220, 42), (300, 14), (390, 34)), 5.6, 0.095)
        spray(((50, 110), (90, 160), (84, 230), (104, 290)), 5.4, 0.09, 7)
        spray(((300, 110), (350, 88), (400, 96)), 6.6, 0.08, 6)
        spray(((600, -20), (670, 8), (740, -2), (800, 14)), 5.8, 0.085, 8)
        spray(((1420, 470), (1350, 500), (1300, 540), (1262, 590)), 5.8, 0.095)
        spray(((1420, 640), (1330, 650), (1240, 672), (1150, 694)), 5.6, 0.095)
        spray(((40, 560), (90, 590), (130, 640), (190, 690)), 5.6, 0.095)
    fly = pinks('#ff9cc2', '#ffe8f2', 0.3)
    flying(70, (0, 0, W, H), 6, 16, 0.075, fly)
    flying(10, (0, H * 0.3, W, H), 3.4, 4.4, 0.06, fly)
    afloat(110, (0, HZ + 50, W, H), 0.06, fly)
    return sc


def finish(p):
    p.bloom(0.84, 0.24)
    x, y = CASTLE[:2]
    p.glow(x, y - 20, 150, '#ffe6c0', 0.4)
    p.trail(x, y - 38, 92, 22, -4, 100, 455, '#fff0c8', 0.8, 1.2)
    p.star(x - 26, y - 62, 34, '#fff0c8')
    p.star(x - 150, y - 6, 26, '#ffffff')
    p.star(x - 52, y + 34, 22, '#ffffff')
    lx, ly = pick((262, 172), (150, 312))
    p.glow(lx, ly, 170, '#ffb060', 0.42)
    p.glow(W * 0.12, H * 0.98, W * 0.6, '#9a6cf0', 0.4, 0.5)
    p.glow(W * 0.9, H * 1.0, W * 0.4, '#a070f0', 0.3, 0.5)
    p.sparks('#ffffff', 90, (0, HZ + 6, W, H), (0.6, 2.6), 0.85)
    p.sparks('#ffe6f4', 60, (0, 0, W, HZ), (0.6, 2.4), 0.8, 5)
    p.grade(1.06, 1.14)
