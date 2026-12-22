"""What every landmark scene shares: the command line, the picture size, and a hazy city skyline."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scene import *  # noqa: F401,F403,E402

argv = sys.argv[sys.argv.index("--") + 1 :]
OUT, QUALITY, ONLY = argv[0], argv[1], argv[2:]


def shot(name, **kw):
    if QUALITY == "draft":
        render(os.path.join(OUT, f"{name}-draft.png"), 784, 308, 40, **kw)
    else:
        render(os.path.join(OUT, f"{name}.png"), 1120, 440, 140, **kw)


def skyline(x0, x1, y0, y1, count, hmin, hmax, tones, seed=1, avoid=None):
    r = random.Random(seed)
    mats = [city(f"tower{i}", w, g, 3.0 + i * 0.6, 3.6, 0.8 + 0.25 * i) for i, (w, g) in enumerate(tones)]
    for i in range(count):
        x, y = r.uniform(x0, x1), r.uniform(y0, y1)
        if avoid and avoid(x, y):
            continue
        h = hmin + (hmax - hmin) * r.random() ** 2.4
        w, d = r.uniform(22, 48), r.uniform(20, 40)
        parts = [moved(box(w, d, h), (0, 0, 0))]
        parts.append(moved(box(w * 0.7, d * 0.7, h * 0.14), (0, 0, h - 0.1)))
        if h > hmax * 0.5:
            parts.append(moved(box(w * 0.22, d * 0.22, h * 0.1), (0, 0, h * 1.12)))
            parts.append(moved(cyl(0.7, 0.2, h * 0.2, 6), (0, 0, h * 1.2)))
        obj(join(parts), r.choice(mats), (x, y, 0), r.choice([0, 0.12, -0.2]))
