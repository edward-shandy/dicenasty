"""Nusantara in the evening, behind Sari's and Corgi's cards: temples and rice terraces between palms.

ISLES_LAND points at the island's raw model, made with
`blender -b --factory-startup -P ../world/islands.py -- <dir> nusantara`.
"""

import os

import lib
from coast import dusk
from flora import *
from ivory import palm
from jade import sampan
from lib import *
from lobby import load
from sakura import afloat_lantern


def land(px, d, wide):
    x, y, _ = at(px, HZ, d)
    root = load(os.environ['ISLES_LAND'], 1.0, 1.0)
    bpy.context.view_layer.update()
    pts = np.array([o.matrix_world @ v.co for o in root.children_recursive if o.type == 'MESH' for v in o.data.vertices])
    lo, hi = pts.min(0), pts.max(0)
    s = wide / (hi[0] - lo[0])
    root.scale = (s, s, s)
    root.location = (x - (lo[0] + hi[0]) / 2 * s, y - (lo[1] + hi[1]) / 2 * s, 0.05)
    print('== land', lo, hi, s)


def build():
    sc = begin()
    lib.AIR.update(color='#c88a5a', far=300.0, low=8.0)
    sc.camera.data.dof.focus_distance = 34
    sky(lambda n, px, py: dusk(
        n, px, py,
        [(0, '#0c2a3e'), (0.34, '#1f5a5c'), (0.64, '#8a8a58'), (0.85, '#f0aa58'), (1, '#ffe09a')],
        ((0.0042, 0.52, 11.0, '#2a5560', '#e0c08a', 0.8), (0.0075, 0.55, 4.0, '#a8683a', '#ffe0a0', 0.75)),
        (1180, 400, '#fff0b8'),
    ))
    sun('#ffcf80', 3.6, (0.7, 0.25, 0.32), 0.05)
    sun('#8fd0c0', 1.5, (-0.5, -0.7, 0.5), 0.5)
    hill = lambda a, b, hz: mat('hill', lambda n: n.ramp(n.noise(0.35, 9.0).outputs[0], [(0.35, a), (0.7, b)]), 0.95, haze=hz, spec=0.1)
    ridge(hill('#1c4a44', '#3f7a5a', 0.8), 700, HZ, towers((640, 120, 170), (1060, 96, 260), (1330, 70, 120)), crag=2, seed=4)
    ridge(hill('#123a30', '#2f6a44', 0.6), 230, HZ, wavy((22, 330, 4.0), (12, 120, 1.0), (5, 19, 0), (4, 9, 1)), crag=1.5, seed=3)
    land(985, 46, 21.0)
    for px, py, d, e in ((900, 380, 40, 420), (1000, 350, 40, 520), (1100, 380, 40, 420)):
        lamp('#ffb050', e, at(px, py, d), 0.4)
    bark = mat('palmbark', lambda n: n.ramp(n.noise(6.0, 6.0).outputs[0], [(0.35, '#3a2418'), (0.65, '#8a6040')]), 0.9)
    leaf = (mat('frond', lambda n: n.ramp(n.noise(1.4, 4.0).outputs[0], [(0.35, '#17502e'), (0.7, '#5a9a3a')]), 0.6, thin=0.45), mat('rib', '#7a8a3a', 0.7))
    nuts = mat('nut', '#6a4420', 0.6)
    sand = mat('sand', lambda n: n.ramp(n.noise(2.0, 9.0).outputs[0], [(0.35, '#5a4430'), (0.65, '#b08a5a')]), 0.95)
    for px, d, h, lean, seed in ((1330, 17, 6.4, (-1.3, 0), 1), (1395, 14.5, 5.4, (-0.7, 0), 2), (1290, 21, 5.6, (0.9, 0), 3)):
        x, y, _ = at(px, HZ, d)
        palm((x, y, 0.1), h, lean, bark, leaf, nuts, seed=seed)
        blob((x, y, -0.1), (2.2, 1.6, 0.42), sand, 0.14, 4, seed=seed)
    wood, straw = mat('wood', '#5a3420', 0.7), mat('thatch', '#a8804a', 0.95)
    sampan(735, 500, wood, straw, mat('lamplit', '#ffd890', glow='#ffb050', power=1.0, haze=0))
    for px, py in ((1078, 580), (1130, 520), (1210, 606), (820, 540), (880, 632), (990, 506), (660, 540)):
        afloat_lantern(px, py)
    white = [mat('frangipani', '#fff6e0', 0.6, glow='#fff0d0', power=0.2, thin=0.4)]
    water('#0c3a3c', 1.0, 0.03, 0.14)
    afloat(120, (420, 480, 1400, 700), 0.12, white)
    flying(34, (420, 60, 1400, 480), 7, 18, 0.085, white)
    return sc


def finish(p):
    p.bloom(0.66, 0.32)
    p.glow(1180, 400, 420, '#ffc060', 0.36, 0.5)
    p.sparks('#fff0b8', 80, (420, 180, 1390, 660), (0.8, 3.0), 0.9)
    p.shade('#08201c')
    p.grade(1.06, 1.14)
