"""Blossoms, petals and trees for the paintings."""

import math

import numpy as np

from lib import *


def flower():
    """Five cupped petals with a notch: vertices, triangles."""
    v, f = [], []
    for k in range(5):
        a = k * 2 * math.pi / 5
        side = [(0.05, 0.0, 0.0), (0.42, -0.23, 0.10), (0.78, -0.27, 0.22), (1.0, -0.12, 0.27), (0.9, 0.0, 0.24), (1.0, 0.12, 0.27), (0.78, 0.27, 0.22), (0.42, 0.23, 0.10), (0.55, 0.0, 0.05)]
        b = len(v)
        for x, y, z in side:
            v.append((x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a), z))
        f += [(b + i, b + (i + 1) % 8, b + 8) for i in range(8)]
    return v, f


def stamens():
    v, f = [], []
    for k in range(9):
        a, r = k * 2.4, 0.2 + 0.05 * (k % 3)
        x, y = math.cos(a) * r, math.sin(a) * r
        b = len(v)
        v += [(0, 0, 0.02), (x - 0.03, y, 0.24), (x + 0.03, y, 0.24), (x, y + 0.04, 0.29)]
        f += [(b, b + 1, b + 2), (b + 1, b + 2, b + 3), (b, b + 2, b + 3)]
    return v, f


PETAL = [(0, 0, 0), (0.34, 0.4, 0.09), (0.3, 0.85, 0.16), (0, 0.74, 0.1), (-0.3, 0.85, 0.16), (-0.34, 0.4, 0.09)]
PETAL_F = [(0, 1, 2), (0, 2, 3), (0, 3, 4), (0, 4, 5)]


def pinks(deep='#e0709f', soft='#ffc4da', glow=0.0):
    out = []
    for i, t in enumerate((0.15, 0.5, 0.85)):
        c = lambda n, t=t: n.mix(t, lin(deep), lin(soft))
        out.append(mat(f'petal{i}', c, thin=0.45, glow='#ff9cc4' if glow else None, power=glow))
    return out


def grow(root, heading, length, radius, material, levels=4, spread=0.6, lift=0.25, wander=0.16):
    """A branching tree of tubes; returns the points where blossom sits."""
    tips = []
    todo = [(np.array(root, float), np.array(heading, float), length, radius, levels)]
    while todo:
        p, d, l, r, lv = todo.pop()
        pts, rs = [p], [r]
        for i in range(5):
            d = d + rng.normal(size=3) * wander + np.array([0, 0, lift * 0.25])
            d /= np.linalg.norm(d)
            p = p + d * l / 5
            pts.append(p)
            rs.append(r * (1 - 0.38 * (i + 1) / 5))
            if lv <= 2:
                tips.append(p)
        tube(pts, rs, material, sides=6)
        if lv > 1:
            for _ in range(3 if lv > 2 else 2):
                e = d + rng.normal(size=3) * spread
                todo.append((p, e / np.linalg.norm(e), l * rng.uniform(0.62, 0.86), r * 0.6, lv - 1))
    return np.array(tips)


def puffs(centres, per, radius, size, mats, flat=0.7, full=False):
    """Blossom in clouds around the given points."""
    k = len(centres) * per
    d = rng.normal(size=(k, 3))
    d /= np.linalg.norm(d, axis=1)[:, None]
    p = np.repeat(centres, per, 0) + d * (rng.random((k, 1)) ** 0.45) * radius * np.array([1, 1, flat])
    v, f = flower() if full else ([(-0.7, -0.7, 0), (0.7, -0.7, 0.1), (0.7, 0.7, 0), (-0.7, 0.7, 0.1)], [(0, 1, 2), (0, 2, 3)])
    return scatter('blossom', v, f, p, spins(k), rng.uniform(0.7, 1.25, k) * size, mats, rng.integers(0, len(mats), k))


def bush(places, per, radius, size, petals, leaves=None):
    """Whole flowers over a few points close by, looking this way, with some leaves between them."""
    c = np.repeat(np.asarray(places, float), per, 0)
    n = len(c)
    c = c + rng.normal(size=(n, 3)) * radius
    face = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)
    scatter('bush', *flower(), c, spins(n, 0.8) @ face, rng.uniform(0.75, 1.2, n) * size, petals, rng.integers(0, len(petals), n))
    if leaves:
        k = n // 2
        v = [(0, 0, 0), (0.4, 0.5, 0.05), (0, 1.3, 0), (-0.4, 0.5, 0.05)]
        scatter('leaf', v, [(0, 1, 2), (0, 2, 3)], c[:k] + rng.normal(size=(k, 3)) * radius * 0.6, spins(k, 1.2) @ face, rng.uniform(0.8, 1.3, k) * size, leaves, rng.integers(0, len(leaves), k))


def afloat(n, box, size, mats):
    """Petals lying on the water within a box of pixels."""
    p = []
    for _ in range(n):
        py = box[1] + (box[3] - box[1]) * rng.random()
        d = EYE * FOCAL / (py - HZ)
        x, y, _z = at(rng.uniform(box[0], box[2]), py, d)
        p.append((x, y, 0.012))
    return scatter('afloat', PETAL, PETAL_F, p, spins(n, 0.12), rng.uniform(0.7, 1.3, n) * size, mats, rng.integers(0, len(mats), n))


def flying(n, box, near, far, size, mats):
    d = rng.uniform(near, far, n)
    p = [at(rng.uniform(box[0], box[2]), rng.uniform(box[1], box[3]), q) for q in d]
    return scatter('flying', PETAL, PETAL_F, p, spins(n), rng.uniform(0.7, 1.4, n) * size, mats, rng.integers(0, len(mats), n))
