"""Behind the results of a match: the lobby's gate and town, after a win at dusk with every light on.

`storm.py` paints the same place after a defeat. The upright pictures, evening_tall and storm_tall, keep all that
matters in their upper part, as the numbers cover the rest. LOBBY_TOWN points at the town's raw model, as in lobby.py.
"""

import lib
from coast import dusk
from flora import *
from ivory import boat
from lib import *
from lobby import TALL, gate, pick, town, twig
from sakura import afloat_lantern, pagoda

STORM = getattr(lib, 'STORM', False)
SUN = pick((980, 424), (420, 560))


def shore(stone, petals, leaves, bark):
    """Wet rocks at the near edge, where the name plate stands."""
    for i, (px, py, d, a, b) in enumerate(((40, 660, 6.2, 0.85, 0.5), (190, 700, 6.0, 0.7, 0.34), (330, 716, 6.3, 0.75, 0.3), (460, 722, 6.6, 0.6, 0.22))):
        blob(at(px, py + 14, d), (a, 0.6, b), stone, 0.14, 5, 1.6, seed=i + 3)
    twig(((-20, 520), (40, 560), (96, 610), (150, 640)), 5.4, 0.095, petals, leaves, bark)
    twig(((500, 712), (560, 690), (620, 694)), 5.8, 0.075, petals, leaves, bark, 5)


def build():
    sc = begin()
    lib.AIR.update(color='#3a4668' if STORM else '#8a5cb8', far=230.0 if STORM else 380.0, low=8.0 if STORM else 5.0)
    sc.camera.data.dof.focus_distance = 40
    if STORM:
        stops = [(0, '#0c1226'), (0.4, '#1e2a4a'), (0.8, '#3c4c72'), (1, '#6a7c9c')]
        banks = ((0.0040, 0.40, 5.0, '#141c34', '#56668c', 1.0), (0.0072, 0.46, 12.0, '#20294a', '#7484a8', 0.8))
        sky(lambda n, px, py: dusk(n, px, py, stops, banks, (*SUN, '#8ea2c0')))
        sun('#a8bce0', 1.5, (-0.4, 0.3, 0.6), 0.5)
        sun('#7c90c8', 1.1, (0.5, -0.7, 0.5), 0.6)
    else:
        stops = [(0, '#0f0d3a'), (0.42, '#2a2070'), (0.68, '#643a98'), (0.88, '#d4709c'), (1, '#ffbe88')]
        banks = ((0.0042, 0.52, 3.0, '#241a60', '#7a58b4', 0.6), (0.0075, 0.55, 8.0, '#7a3a8a', '#f0a0a8', 0.65))
        sky(lambda n, px, py: dusk(n, px, py, stops, banks, (*SUN, '#ffe2a8')))
        sun('#ffc08c', 3.4, (-0.75, 0.05, 0.28), 0.05)
        sun('#a090ff', 1.7, (0.5, -0.7, 0.5), 0.5)

    hill = mat('hill', lambda n: n.ramp(n.noise(0.35, 9.0).outputs[0], [(0.35, '#2a3252' if STORM else '#44337e'), (0.7, '#46547c' if STORM else '#6a4ea4')]), 0.95, haze=0.8, spec=0.1)
    ridge(hill, 420, HZ, towers(*pick(((560, 40, 90), (690, 92, 120), (860, 60, 110), (1040, 70, 140)), ((60, 60, 90), (230, 104, 130), (420, 66, 90)))), crag=5, seed=4)
    px, d, z = pick((1262, 62, 5.0), (560, 84, 5.4))
    town(px, d, 25.0, z)
    if not STORM:
        s = 62 / d
        for dx, py, e in ((-90, -128, 900), (-30, -168, 900), (50, -130, 1000), (100, -100, 700), (0, -80, 600)):
            lamp('#ffa24a', e, at(px + dx * s, HZ + py * s, d - 13), 0.5)
    dark = mat('pagoda', '#2c3454' if STORM else '#4a2a5c', 0.7, haze=0.5)
    windows = mat('window', '#4a5474', haze=0.4) if STORM else mat('window', '#ffd890', glow='#ffb050', power=1.0, haze=0.1)
    # A pagoda on an islet of its own, in the gap between the hero and the numbers.
    ix, iy = pick((648, 66), (96, 84))
    x, y, _ = at(ix, HZ, iy)
    stone = mat('islet', lambda n: n.ramp(n.noise(0.9, 10.0).outputs[0], [(0.35, '#262c46' if STORM else '#4a3a6c'), (0.7, '#5a688c' if STORM else '#b08aa8')]), 0.9, bump=lambda n: n.noise(1.8, 9.0).outputs[0])
    for i, (dx, r, h) in enumerate(((0, 3.4, 1.3), (-2.6, 2.0, 0.8), (2.8, 2.2, 0.9))):
        blob((x + dx, y, 0), (r, 1.6, h), stone, 0.16, 4, 1.3, seed=i + 20)
    pagoda(ix, iy - 0.5, 9.0, dark, windows)

    if not STORM:
        sail = lambda i, c: (mat(f'hull{i}', c, 0.45), mat(f'sail{i}', '#ffe6d0', thin=0.5, glow='#ffb884', power=0.35))
        for i, (bx, bd, s, c) in enumerate(pick(((790, 44, 0.8, '#7a3a2a'), (560, 90, 0.9, '#7a4030')), ((360, 60, 0.8, '#7a3a2a'),))):
            boat(bx, bd, s, *sail(i, c))
        for q in pick(((590, 500), (700, 540), (640, 610), (1120, 640), (1300, 600), (1350, 520)), ((40, 650), (260, 700), (470, 640), (650, 730))):
            afloat_lantern(*q)
    water('#101a30' if STORM else '#1e1558', 1.9 if STORM else 1.0, 0.07 if STORM else 0.03, 0.2 if STORM else 0.14)

    # Further left than in the lobby, so the word has the dark sky to itself.
    gate(not STORM, pick(-130, 0))
    petals = pinks('#8a6a94', '#c8b4d0') if STORM else pinks('#e8689e', '#ffd4e8', 0.22)
    leaves = [mat(f'young{i}', c, thin=0.4) for i, c in enumerate(('#4a3454', '#64486a') if STORM else ('#8a2f5a', '#b04a70'))]
    bark = mat('bark', '#2a2034' if STORM else '#3a2030', 0.9)
    few = 3 if STORM else 9
    if TALL:
        for path in (((-40, 150), (60, 176), (160, 150), (250, 178), (330, 160)), ((-30, 300), (30, 330), (62, 400), (80, 470)), ((740, 90), (660, 120), (590, 100), (520, 128)), ((740, 330), (690, 350), (650, 400), (630, 460))):
            twig(path, 5.4, 0.085, petals, leaves, bark, few)
    else:
        for path, size in ((((-20, 40), (50, 12), (120, 36), (190, 10), (235, 24)), 0.095), (((-30, 110), (10, 150), (4, 210), (16, 262)), 0.08), (((1420, 470), (1370, 510), (1330, 560), (1300, 620)), 0.095), (((1420, 640), (1330, 650), (1240, 672), (1150, 694)), 0.095)):
            twig(path, 5.6, size, petals, leaves, bark, few)
        wet = mat('wet', lambda n: n.ramp(n.noise(1.4, 9.0).outputs[0], [(0.35, '#181c30' if STORM else '#2a1c48'), (0.7, '#3e4866' if STORM else '#6a4a86')]), 0.45, bump=lambda n: n.noise(2.4, 9.0).outputs[0], haze=0)
        shore(wet, petals, leaves, bark)
    if STORM:
        afloat(60, (0, HZ + 50, W, H), 0.06, petals)
    else:
        fly = pinks('#ff9cc2', '#ffe8f2', 0.3)
        flying(40, (0, 0, W, H), 6, 16, 0.075, fly)
        afloat(130, (0, HZ + 50, W, H), 0.06, fly)
    return sc


def finish(p):
    lx, ly = pick((132, 172), (150, 312))
    if STORM:
        p.bloom(0.9, 0.12)
        p.glow(*SUN, 420, '#8ca4cc', 0.24, 0.4)
        p.grade(1.08, 0.96)
        return
    p.bloom(0.70, 0.32)
    p.glow(*SUN, 460, '#ff9a6a', 0.3, 0.4)
    p.glow(*pick((1262, 300), (560, 450)), 260, '#ff9a50', 0.26)
    p.glow(lx, ly, 190, '#ffb060', 0.5)
    p.sparks('#ffe2b0', 90, (0, HZ * 0.5, W, H), (0.8, 3.0), 0.9)
    p.sparks('#ffe6f4', 50, (0, 0, W, HZ), (0.6, 2.4), 0.8, 5)
    p.grade(1.06, 1.14)
