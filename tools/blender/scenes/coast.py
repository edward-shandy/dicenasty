"""Olive Coast in the last light, behind Captain Kai's cards and the shop's shelves: the lobby's town at dusk.

LOBBY_TOWN points at the town's raw model, as in lobby.py.
"""

import lib
from flora import *
from ivory import boat
from lib import *
from lobby import town
from sakura import afloat_lantern


def dusk(n, px, py, stops, banks, light):
    """A sky from `stops` with stars on top, two banks of cloud, and the glow of a sun that has just gone."""
    c = n.ramp(n.math('DIVIDE', py, HZ), stops).outputs[0]
    v = n.add('CombineXYZ', X=px, Y=py)
    stars = n.add('TexVoronoi', {'feature': 'F1'}, Vector=v, Scale=0.05)
    s = n.math('SUBTRACT', 1.0, n.math('MULTIPLY', stars.outputs[0], 16.0), True)
    keep = n.math('GREATER_THAN', n.add('SeparateColor', Color=stars.outputs[1]).outputs[0], 0.55)
    fade = n.math('SUBTRACT', 1.0, n.math('DIVIDE', py, 270.0), True)
    c = n.mix(n.math('MULTIPLY', n.math('MULTIPLY', s, keep), fade), c, lin('#ffffff'))
    x, y, col = light
    dx, dy = n.math('MULTIPLY', n.math('SUBTRACT', px, x), 0.55), n.math('SUBTRACT', py, y)
    d = n.math('SQRT', n.math('ADD', n.math('MULTIPLY', dx, dx), n.math('MULTIPLY', dy, dy)))
    c = n.mix(n.math('MULTIPLY', n.math('EXPONENT', n.math('MULTIPLY', d, -0.009)), 0.9), c, lin(col))
    for scale, cover, seed, lo, hi, much in banks:
        amount, top = clouds(n, px, py, scale, 2.9, cover, 0.13, seed)
        c = n.mix(n.math('MULTIPLY', amount, much), c, n.mix(top, lin(lo), lin(hi)))
    return c


def build():
    sc = begin()
    lib.AIR.update(color='#8f62b8', far=330.0, low=6.0)
    sc.camera.data.dof.focus_distance = 40
    sky(lambda n, px, py: dusk(
        n, px, py,
        [(0, '#141245'), (0.32, '#3a2a86'), (0.62, '#8a4aa8'), (0.84, '#e88a86'), (1, '#ffd08a')],
        ((0.0042, 0.52, 3.0, '#4a2f86', '#d79ae0', 0.85), (0.0075, 0.55, 8.0, '#a04a90', '#ffc89a', 0.75)),
        (560, 415, '#ffe2a0'),
    ))
    sun('#ffc48a', 3.4, (-0.75, 0.05, 0.28), 0.05)
    sun('#8f8cff', 1.5, (0.5, -0.7, 0.5), 0.5)
    hill = lambda a, b, hz: mat('hill', lambda n: n.ramp(n.noise(0.35, 9.0).outputs[0], [(0.35, a), (0.7, b)]), 0.95, haze=hz, spec=0.1)
    ridge(hill('#3a2f7a', '#5a4a9a', 0.75), 420, HZ, wavy((34, 460, 1.1), (18, 170, 0.4), (5, 31, 0), (3, 13, 1)), crag=3, seed=2)
    town(985, 60, 24.0, 4.6)
    # Lights in the lanes, a lighthouse, and lanterns on the water below the town.
    for px, py, d, e in ((900, 300, 48, 900), (960, 262, 48, 900), (1040, 300, 47, 1000), (1100, 330, 46, 700), (985, 350, 45, 600)):
        lamp('#ffa24a', e, at(px, py, d), 0.5)
    sail = lambda i, c: (mat(f'hull{i}', c, 0.45), mat(f'sail{i}', '#ffe6d0', thin=0.5, glow='#ffb884', power=0.35))
    for i, (px, d, s, c) in enumerate(((1240, 34, 0.8, '#7a3a2a'), (735, 44, 0.8, '#5a2f4a'), (610, 80, 0.9, '#7a4030'))):
        boat(px, d, s, *sail(i, c))
    for px, py in ((1078, 560), (1130, 520), (1190, 596), (800, 520), (700, 492), (860, 612), (1290, 540), (990, 506)):
        afloat_lantern(px, py)
    water('#1c1450', 1.0, 0.03, 0.14)
    return sc


def finish(p):
    p.bloom(0.66, 0.32)
    p.glow(560, 415, 420, '#ff9a5a', 0.34, 0.4)
    p.glow(985, 330, 300, '#ff9a50', 0.26)
    p.sparks('#ffe2b0', 70, (420, 180, 1390, 660), (0.8, 3.0), 0.9)
    p.shade('#120b34')
    p.grade(1.06, 1.14)
