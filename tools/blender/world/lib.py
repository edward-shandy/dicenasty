# Small mesh toolkit for the Dicenasty world dioramas.
# Author space: x = screen right, y = away from the camera, z = up. Exported as glTF (x, z, -y).
import json
import math
import random
import struct

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

MATTE, GLOSS, GOLD, GLOW, GROUND = 0, 1, 2, 3, 4
MAT_NAMES = ["matte", "gloss", "gold", "glow", "ground", "leaf", "roof"]
LEAFM, ROOF = 5, 6
# Leaf atlas cells (4 x 2), drawn at runtime in world.ts.
BROAD, BLOSSOM, NEEDLE, FROND, GRASS, FERN = 0, 1, 2, 3, 4, 5
# Sun direction in author space (front-left, high); the runtime light uses the same one.
SUN = np.array([-0.62, -0.34, 0.86])
SUN /= np.linalg.norm(SUN)


def hexc(h):
    h = h.lstrip("#")
    c = np.array([int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def smooth(x, a, b):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


class Noise:
    def __init__(self, seed):
        self.p = np.random.RandomState(seed).rand(256, 256)

    def value(self, x, y):
        i, j = np.floor(x).astype(int), np.floor(y).astype(int)
        fx, fy = x - i, y - j
        u, v = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
        p = self.p
        a, b = p[i % 256, j % 256], p[(i + 1) % 256, j % 256]
        c, d = p[i % 256, (j + 1) % 256], p[(i + 1) % 256, (j + 1) % 256]
        return lerp(lerp(a, b, u), lerp(c, d, u), v)

    def __call__(self, x, y, f=1.0, octaves=4):
        x, y = np.asarray(x, float) * f + 37.3, np.asarray(y, float) * f + 11.9
        s, amp, n = 0, 0.5, 0
        for _ in range(octaves):
            s = s + self.value(x, y) * amp
            n += amp
            amp *= 0.5
            x, y = x * 2.03 + 5.1, y * 2.03 + 9.7
        return s / n

    def ridge(self, x, y, f=1.0, octaves=5):
        x, y = np.asarray(x, float) * f + 71.3, np.asarray(y, float) * f + 23.9
        s, amp, n, w = 0, 0.5, 0, 1.0
        for _ in range(octaves):
            r = (1 - np.abs(self.value(x, y) * 2 - 1)) ** 2 * w
            w = np.clip(r * 1.6, 0, 1)
            s = s + r * amp
            n += amp
            amp *= 0.5
            x, y = x * 2.07 + 3.1, y * 2.07 + 8.7
        return s / n


def rotz(v, a):
    c, s = math.cos(a), math.sin(a)
    return np.stack([v[:, 0] * c - v[:, 1] * s, v[:, 0] * s + v[:, 1] * c, v[:, 2]], 1)


def rotx(v, a):
    c, s = math.cos(a), math.sin(a)
    return np.stack([v[:, 0], v[:, 1] * c - v[:, 2] * s, v[:, 1] * s + v[:, 2] * c], 1)


def roty(v, a):
    c, s = math.cos(a), math.sin(a)
    return np.stack([v[:, 0] * c + v[:, 2] * s, v[:, 1], -v[:, 0] * s + v[:, 2] * c], 1)


# ------------------------------------------------------------------ primitives: (verts, faces)
def box(w, d, h, b=None):
    """Chamfered box standing on z = 0."""
    if b is None:
        b = min(w, d, h) * 0.12
    b = min(b, w * 0.45, d * 0.45, h * 0.45)
    x, y, z = w / 2, d / 2, h / 2
    if b <= 0.0021:  # too small to see the chamfer: a plain box without its hidden base
        v = np.array([(sx * x, sy * y, zz) for zz in (0, h) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))], float)
        return v, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)]
    pts, idx = [], {}
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                for ax in range(3):
                    p = [sx * (x - b), sy * (y - b), sz * (z - b)]
                    p[ax] = (sx * x, sy * y, sz * z)[ax]
                    idx[(sx, sy, sz, ax)] = len(pts)
                    pts.append((p[0], p[1], p[2] + z))
    f = []
    for ax in range(3):
        o1, o2 = [(1, 2), (2, 0), (0, 1)][ax]
        for s in (-1, 1):
            q = []
            for a, c in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                k = [0, 0, 0]
                k[ax], k[o1], k[o2] = s, a, c
                q.append(idx[(*k, ax)])
            f.append(tuple(q) if s > 0 else tuple(q[::-1]))
    for ax in range(3):  # edges parallel to ax
        o1, o2 = [(1, 2), (2, 0), (0, 1)][ax]
        for a in (-1, 1):
            for c in (-1, 1):
                k0, k1 = [0, 0, 0], [0, 0, 0]
                k0[ax], k1[ax] = -1, 1
                k0[o1] = k1[o1] = a
                k0[o2] = k1[o2] = c
                f.append((idx[(*k0, o1)], idx[(*k1, o1)], idx[(*k1, o2)], idx[(*k0, o2)]))
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                f.append(tuple(idx[(sx, sy, sz, a)] for a in range(3)))
    v = np.array(pts, float)
    return v, orient(v, f, np.array([0, 0, z]))


def orient(v, faces, centre):
    """Winds the faces of a convex solid outward."""
    out = []
    for f in faces:
        a, b, c = v[f[0]], v[f[1]], v[f[2]]
        n = np.cross(b - a, c - a)
        out.append(f if np.dot(n, v[list(f)].mean(0) - centre) >= 0 else tuple(f[::-1]))
    return out


def lathe(profile, n=12, cap=True, phase=0.0):
    """Surface of revolution from (radius, z) points, bottom to top."""
    v, f = [], []
    for r, z in profile:
        for i in range(n):
            a = phase + i / n * math.tau
            v.append((math.cos(a) * r, math.sin(a) * r, z))
    for k in range(len(profile) - 1):
        for i in range(n):
            j = (i + 1) % n
            f.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
    if cap:
        f.append(tuple(reversed(range(n))))
        t = (len(profile) - 1) * n
        f.append(tuple(range(t, t + n)))
    return np.array(v, float), f


def cyl(r1, r2, h, n=10):
    return lathe([(r1, 0), (r2, h)], n)


def roof(w, d, h, ends=0.12, upturn=0.0, curve=1.0, seg=4, top=0.0):
    """Four-sided roof with optional concave curve and lifted corners. `ends` is the ridge length factor (0 = point)."""
    v, f = [], []
    rows = 5 if curve != 1 or upturn else 2
    for k in range(rows):
        t = k / (rows - 1)
        sx = lerp(w / 2, max(w - d, 0) / 2 + w / 2 * ends * 0.0 + top, t)
        sy = lerp(d / 2, max(d - w, 0) / 2 + top, t)
        z = h * t**curve
        for side in range(4):
            for i in range(seg):
                u = i / seg * 2 - 1
                x, y = [(u * sx, -sy), (sx, u * sy), (-u * sx, sy), (-sx, -u * sy)][side]
                v.append((x, y, z + upturn * abs(u) ** 3 * (1 - t) ** 2))
    n = seg * 4
    for k in range(rows - 1):
        for i in range(n):
            j = (i + 1) % n
            f.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
    f.append(tuple(reversed(range(n))))
    f.append(tuple(range((rows - 1) * n, rows * n)))
    return np.array(v, float), f


def gable(w, d, h, t=0.02, sag=0.0, seg=1):
    """Gable roof with thickness; the ridge runs along x. `sag` lifts the ridge ends (saddle roof)."""
    v, f = [], []
    for i in range(seg + 1):
        u = i / seg * 2 - 1
        lift = sag * abs(u) ** 2.2
        flare = 1 + (0.35 * abs(u) ** 2 if sag else 0)
        x = u * w / 2 * (1 + (0.12 if sag else 0))
        ring = [(-d / 2, 0), (0, h * flare + lift), (d / 2, 0), (d / 2, -t), (0, h * flare + lift - t * 1.4), (-d / 2, -t)]
        for y, z in ring:
            v.append((x, y * (1 - (0.12 * abs(u) if sag else 0)), z + (lift * 0.55 if y else 0)))
    for i in range(seg):
        for k in range(6):
            a, b = i * 6 + k, i * 6 + (k + 1) % 6
            f.append((a, b, b + 6, a + 6))
    f.append((0, 5, 4, 1))
    f.append((1, 4, 3, 2))
    e = seg * 6
    f.append((e + 1, e + 4, e + 5, e))
    f.append((e + 2, e + 3, e + 4, e + 1))
    f = [tuple(q[::-1]) for q in f]
    return np.array(v, float), f


def prism(w, d, h):
    """Triangular gable wall (ridge along x)."""
    v = np.array([(-w / 2, -d / 2, 0), (w / 2, -d / 2, 0), (w / 2, d / 2, 0), (-w / 2, d / 2, 0), (-w / 2, 0, h), (w / 2, 0, h)], float)
    return v, [(0, 3, 2, 1), (0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5)]


_ICO = {}


def ico(r=1.0, sub=1, amp=0.0, seed=0, squash=1.0):
    if sub not in _ICO:
        t = (1 + 5**0.5) / 2
        v = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]
        v = [np.array(p, float) / np.linalg.norm(p) for p in v]
        f = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
        for _ in range(sub):
            mid, nf = {}, []

            def m(a, b):
                k = (min(a, b), max(a, b))
                if k not in mid:
                    p = v[a] + v[b]
                    mid[k] = len(v)
                    v.append(p / np.linalg.norm(p))
                return mid[k]

            for a, b, c in f:
                x, y, z = m(a, b), m(b, c), m(c, a)
                nf += [(a, x, z), (b, y, x), (c, z, y), (x, y, z)]
            f = nf
        _ICO[sub] = (np.array(v), f)
    v, f = _ICO[sub]
    v = v.copy()
    if amp:
        s = seed * 1.7
        n = np.sin(v[:, 0] * 3.1 + s) * np.sin(v[:, 1] * 2.7 + s * 1.3) + np.sin(v[:, 2] * 3.7 + s * 0.7) * np.cos(v[:, 0] * 2.3 - s)
        n += 0.5 * np.sin(v[:, 0] * 7.1 + v[:, 1] * 6.3 + s) * np.cos(v[:, 2] * 6.7 - s)
        v *= (1 + n * amp)[:, None]
    v *= r
    v[:, 2] *= squash
    return v, list(f)


def tube(path, radii, n=6):
    """Tube along 3D points."""
    path = [np.array(p, float) for p in path]
    v, f = [], []
    for i, p in enumerate(path):
        d = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]
        d /= np.linalg.norm(d) + 1e-9
        a = np.cross(d, [0, 0, 1.0] if abs(d[2]) < 0.9 else [1.0, 0, 0])
        a /= np.linalg.norm(a)
        b = np.cross(d, a)
        r = radii[i] if hasattr(radii, "__len__") else radii
        for k in range(n):
            t = k / n * math.tau
            v.append(p + (a * math.cos(t) + b * math.sin(t)) * r)
    for i in range(len(path) - 1):
        for k in range(n):
            j = (k + 1) % n
            f.append((i * n + k, (i + 1) * n + k, (i + 1) * n + j, i * n + j))
    f.append(tuple(range(n)))
    f.append(tuple(reversed(range((len(path) - 1) * n, len(path) * n))))
    f = [tuple(q[::-1]) for q in f]
    return np.array(v, float), f


# ------------------------------------------------------------------ builder
class Builder:
    def __init__(self, seed=1):
        self.parts = []
        self.pivots = {"static": np.zeros(3)}
        self.rnd = random.Random(seed)
        self.H = None
        self.cards = []

    def pivot(self, node, p):
        self.pivots[node] = np.array(p, float)

    def add(self, mesh, color, at=(0, 0, 0), rot=0.0, scale=1.0, mat=MATTE, angle=42, sway=None, node="static", vary=0.05, tilt=None, grad=None, ao=True):
        v, f = mesh
        v = np.array(v, float) * scale
        if tilt:
            v = rotx(v, tilt[0])
            v = roty(v, tilt[1])
        if rot:
            v = rotz(v, rot)
        base = hexc(color) if isinstance(color, str) else np.asarray(color, float)
        cols = np.broadcast_to(base, (len(v), 3)).copy()
        if grad is not None:  # (bottom multiplier, top multiplier) over the part's height
            z = v[:, 2]
            t = (z - z.min()) / max(np.ptp(z), 1e-6)
            cols *= lerp(grad[0], grad[1], t)[:, None]
        cols *= 1 + (self.rnd.random() * 2 - 1) * vary
        v = v + np.array(at, float)
        sw = np.zeros(len(v)) if sway is None else np.ones(len(v)) if isinstance(sway, str) else np.asarray(sway, float)
        self.parts.append((v, f, cols, mat, angle, sw, node, ao))
        return self

    def quad(self, corners, normals, color, cell, sway=0.25, flip=False, shades=None):
        """One leaf card: 4 corners (bottom-left, bottom-right, top-right, top-left) with their own shading normals."""
        self.cards.append((np.array(corners, float), np.array(normals, float), color, cell, sway, flip, shades))

    def clump(self, c, rad, count, color, cell, size, sway=0.25, lift=0.35, core=0.72):
        """Leaves around an ellipsoid: a dark core hidden by outward facing cards, shaded as one soft volume."""
        r = self.rnd
        c, rad = np.array(c, float), np.array(rad, float)
        color = hexc(color) if isinstance(color, str) else np.asarray(color, float)
        v, f = ico(1.0, 0)
        self.add((v * rad * core, f), color * 0.42, at=c, sway=np.full(len(v), 0.05), angle=180, vary=0, ao=False)
        g = math.pi * (3 - 5**0.5)
        ph = r.random() * 9
        for i in range(count):
            z = 1 - (i + 0.5) / count * 1.72
            q = math.sqrt(max(0, 1 - z * z))
            d = np.array([q * math.cos(g * i + ph), q * math.sin(g * i + ph), z])
            p = c + d * rad * 0.8
            n = d / rad
            n = n / np.linalg.norm(n) + np.array([r.random() - 0.5, r.random() - 0.5, r.random() - 0.2]) * 0.7
            n /= np.linalg.norm(n)
            t = np.cross([0, 0, 1.0], n)
            t = t / (np.linalg.norm(t) + 1e-9)
            u = np.cross(n, t)
            a = r.random() * math.tau
            t, u = t * math.cos(a) + u * math.sin(a), u * math.cos(a) - t * math.sin(a)
            w = size * (0.8 + r.random() * 0.45)
            cs = [p - t * w - u * w, p + t * w - u * w, p + t * w + u * w, p - t * w + u * w]
            ns = [(k - c) / rad**1.0 + np.array([0, 0, lift]) for k in cs]
            ns = [k / np.linalg.norm(k) for k in ns]
            tone = (0.62 + 0.5 * (z * 0.5 + 0.5)) * (0.86 + r.random() * 0.3)
            self.quad(cs, ns, color * tone, cell, sway, r.random() < 0.5)

    # -------------------------------------------------------------- finishing
    def finish(self, path, ao_dist=0.9, ao_strength=0.85, max_rays=36):
        allv, allp, off = [], [], 0
        for v, f, *_ in self.parts:
            allv.append(v)
            allp += [tuple(i + off for i in q) for q in f]
            off += len(v)
        bvh = BVHTree.FromPolygons([Vector(p) for p in np.concatenate(allv)], allp)
        dirs = []
        g = math.pi * (3 - 5**0.5)
        for i in range(max_rays):
            z = 1 - (i + 0.5) / max_rays * 1.35
            r = math.sqrt(max(0, 1 - z * z))
            dirs.append((r * math.cos(g * i), r * math.sin(g * i), z))
        dirs = np.array(dirs)
        vdirs = [Vector(d) for d in dirs]
        t1 = np.cross(SUN, [0, 0, 1.0])
        t1 /= np.linalg.norm(t1)
        t2 = np.cross(SUN, t1)
        sun_dirs = [Vector(SUN + t1 * a + t2 * b).normalized() for a, b in ((0, 0), (0.05, 0.02), (-0.05, 0.03), (0.02, -0.05), (-0.03, -0.04))]
        buckets = {}
        for v, f, cols, mat, angle, sw, node, ao in self.parts:
            P, N, C, S, tris = shade(v, f, cols, sw, angle)
            light = np.ones(len(P))
            if ao and mat != GLOW:
                w = np.clip(N @ dirs.T, 0, 1)
                for i in range(len(P)):
                    o = Vector(P[i] + N[i] * 0.012)
                    tot = hit = 0.0
                    for k in np.nonzero(w[i] > 0.08)[0]:
                        wk = w[i, k]
                        tot += wk
                        h = bvh.ray_cast(o, vdirs[k], ao_dist)
                        if h[0] is not None:
                            hit += wk * (1 - 0.6 * h[3] / ao_dist)
                    occ = hit / tot if tot else 0
                    # Props have few vertices, so a buried corner must not blacken a whole wall.
                    light[i] = 1 - ao_strength * occ if mat == GROUND or len(P) > 400 else 1 - 0.62 * min(occ, 0.62)
                if mat == GROUND:
                    # Sun shadows are baked on the ground only: it is dense enough to hold their shape.
                    for i in range(len(P)):
                        if N[i] @ SUN < 0.02:
                            continue
                        o = Vector(P[i] + N[i] * 0.015)
                        s = sum(bvh.ray_cast(o, d, 6)[0] is not None for d in sun_dirs) / 5
                        light[i] *= 1 - 0.5 * s
            # Occluded colour drifts to a cool, saturated tone instead of grey.
            cool = np.array([0.8, 0.9, 1.1])
            C = C * light[:, None] * lerp(cool, np.ones(3), light[:, None])
            b = buckets.setdefault((node, mat), [[], [], [], [], [], 0])
            b[0].append(P)
            b[1].append(N)
            b[2].append(np.clip(C, 0, 1))
            b[3].append(np.clip(S, 0, 1))
            b[4].append(tris + b[5])
            b[5] += len(P)
        if self.cards:
            P, N, C, S, UV, T = [], [], [], [], [], []
            for k, (cs, ns, col, cell, sway, flip, shades) in enumerate(self.cards):
                mid, mn = cs.mean(0), ns.mean(0)
                mn /= np.linalg.norm(mn) + 1e-9
                # Only occluders beyond the plant itself count, or every leaf would shade its own bush.
                hits = sum(bvh.ray_cast(Vector(mid + dirs[j] * 0.16), vdirs[j], 0.8)[0] is not None for j in range(0, max_rays, 3) if dirs[j] @ mn > 0)
                shade_ = 1 - 0.5 * min(1, hits / 6)
                if bvh.ray_cast(Vector(mid + SUN / np.linalg.norm(SUN) * 0.2), sun_dirs[0], 6)[0] is not None:
                    shade_ *= 0.74
                exact = cell[1] if isinstance(cell, tuple) else None
                u0, v0 = (0, 0) if exact else ((cell % 4) / 4, (cell // 4) / 2)
                uv = [(0, 1), (1, 1), (1, 0), (0, 0)]
                if flip:
                    uv = [(1 - a, b_) for a, b_ in uv]
                for i in range(4):
                    P.append(cs[i])
                    N.append(ns[i])
                    C.append(np.clip(np.asarray(col) * shade_ * (1 if shades is None else shades[i]), 0, 1))
                    S.append(min(1, sway if np.isscalar(sway) else sway[i]))
                    e = 0.004
                    UV.append(exact[i] if exact else (u0 + (e + uv[i][0] * (1 - 2 * e)) / 4, v0 + (e + uv[i][1] * (1 - 2 * e)) / 2))
                T += [(k * 4, k * 4 + 1, k * 4 + 2), (k * 4, k * 4 + 2, k * 4 + 3)]
            buckets[("static", LEAFM)] = [[np.array(P)], [np.array(N)], [np.array(C)], [np.array(S)], [np.array(T)], len(P), np.array(UV)]
        write_glb(path, buckets, self.pivots)
        nv = sum(b[5] for b in buckets.values())
        nt = sum(sum(len(t) for t in b[4]) for b in buckets.values())
        print(f"== {path.split('/')[-1]}: {nv} verts, {nt} tris, {len(buckets)} meshes")


def shade(v, faces, cols, sw, angle):
    """Splits vertices where faces meet at more than `angle` degrees and triangulates."""
    tri, tri_face = [], []
    for fi, q in enumerate(faces):
        for k in range(1, len(q) - 1):
            tri.append((q[0], q[k], q[k + 1]))
            tri_face.append(fi)
    tri = np.array(tri)
    fn = np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]])
    keep = np.linalg.norm(fn, axis=1) > 1e-12
    tri, fn = tri[keep], fn[keep]
    un = fn / np.linalg.norm(fn, axis=1)[:, None]
    if angle >= 180:
        n = np.zeros_like(v)
        for k in range(3):
            np.add.at(n, tri[:, k], fn)
        n /= np.linalg.norm(n, axis=1)[:, None] + 1e-12
        used = np.unique(tri)
        remap = -np.ones(len(v), int)
        remap[used] = np.arange(len(used))
        return v[used], n[used], cols[used], sw[used], remap[tri]
    cos = math.cos(math.radians(angle))
    around = [[] for _ in range(len(v))]
    for t, q in enumerate(tri):
        for i in q:
            around[i].append(t)
    P, N, C, S, out, seen = [], [], [], [], [], {}
    for t, q in enumerate(tri):
        ids = []
        for i in q:
            near = np.array(around[i])
            near = near[un[near] @ un[t] > cos]
            n = fn[near].sum(0)
            n = n / (np.linalg.norm(n) + 1e-12)
            key = (int(i), *np.round(n, 2))
            if key not in seen:
                seen[key] = len(P)
                P.append(v[i])
                N.append(n)
                C.append(cols[i])
                S.append(sw[i])
            ids.append(seen[key])
        out.append(ids)
    return np.array(P), np.array(N), np.array(C), np.array(S), np.array(out)


def write_glb(path, buckets, pivots):
    nodes, meshes, accessors, views, blob = [], [], [], [], bytearray()

    def view(data, target):
        while len(blob) % 4:
            blob.append(0)
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(data), "target": target})
        blob.extend(data)
        return len(views) - 1

    by_node = {}
    for (node, mat), b in buckets.items():
        by_node.setdefault(node, []).append((mat, b))
    for node, items in by_node.items():
        piv = pivots.get(node, np.zeros(3))
        prims = []
        for mat, b in items:
            P = np.concatenate(b[0]) - piv
            P = np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1).astype("<f4")
            N = np.concatenate(b[1])
            N = np.stack([N[:, 0], N[:, 2], -N[:, 1], np.zeros(len(N))], 1)
            N = np.round(np.clip(N, -1, 1) * 127).astype("i1")
            C = np.concatenate([np.concatenate(b[2]), np.concatenate(b[3])[:, None]], 1)
            C = np.round(C * 65535).astype("<u2")
            I = np.concatenate(b[4]).astype("<u4").ravel()
            a0 = len(accessors)
            accessors.append({"bufferView": view(P.tobytes(), 34962), "componentType": 5126, "count": len(P), "type": "VEC3", "min": P.min(0).tolist(), "max": P.max(0).tolist()})
            views.append({"buffer": 0, "byteOffset": 0, "byteLength": 0, "byteStride": 4, "target": 34962})
            while len(blob) % 4:
                blob.append(0)
            views[-1].update(byteOffset=len(blob), byteLength=N.nbytes)
            blob.extend(N.tobytes())
            accessors.append({"bufferView": len(views) - 1, "componentType": 5120, "normalized": True, "count": len(N), "type": "VEC3"})
            accessors.append({"bufferView": view(C.tobytes(), 34962), "componentType": 5123, "normalized": True, "count": len(C), "type": "VEC4"})
            accessors.append({"bufferView": view(I.tobytes(), 34963), "componentType": 5125, "count": len(I), "type": "SCALAR"})
            prims.append({"attributes": {"POSITION": a0, "NORMAL": a0 + 1, "COLOR_0": a0 + 2}, "indices": a0 + 3, "material": mat})
            if mat == LEAFM:
                UV = np.round(np.clip(b[6], 0, 1) * 65535).astype("<u2")
                accessors.append({"bufferView": view(UV.tobytes(), 34962), "componentType": 5123, "normalized": True, "count": len(UV), "type": "VEC2"})
                prims[-1]["attributes"]["TEXCOORD_0"] = len(accessors) - 1
        meshes.append({"name": node, "primitives": prims})
        nodes.append({"name": node, "mesh": len(meshes) - 1, "translation": [float(piv[0]), float(piv[2]), float(-piv[1])]})
    rough = [0.92, 0.22, 0.3, 0.6, 0.95, 0.8, 0.8]
    metal = [0, 0.0, 0.85, 0, 0, 0, 0]
    materials = [{"name": MAT_NAMES[i], "pbrMetallicRoughness": {"roughnessFactor": rough[i], "metallicFactor": metal[i]}} for i in range(7)]
    materials[GLOW]["emissiveFactor"] = [1, 1, 1]
    doc = {
        "asset": {"version": "2.0", "generator": "dicenasty world builder"},
        "extensionsUsed": ["KHR_mesh_quantization"],
        "extensionsRequired": ["KHR_mesh_quantization"],
        "scene": 0,
        "scenes": [{"nodes": list(range(len(nodes)))}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": materials,
        "accessors": accessors,
        "bufferViews": views,
        "buffers": [{"byteLength": len(blob)}],
    }
    while len(blob) % 4:
        blob.append(0)
    doc["buffers"][0]["byteLength"] = len(blob)
    js = json.dumps(doc, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    with open(path, "wb") as fh:
        fh.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)))
        fh.write(struct.pack("<II", len(js), 0x4E4F534A) + js)
        fh.write(struct.pack("<II", len(blob), 0x004E4942) + bytes(blob))


# ------------------------------------------------------------------ terrain
def inside(x, y, lobes, noise, warp=0.35, k=3.5, freq=0.9):
    """Distance inland from the coast (negative at sea) of blended circles with a noisy edge."""
    wx = x + (noise(x, y, freq, 3) - 0.5) * warp * 2
    wy = y + (noise(x + 40, y + 17, freq, 3) - 0.5) * warp * 2
    s = 0
    for cx, cy, r in lobes:
        s = s + np.exp(k * (r - np.hypot(wx - cx, wy - cy)))
    return np.log(s) / k


def shore(d, noise_v=0.5, beach=0.3, top=0.075):
    """Sea bed, wet sand and beach profile."""
    sea = np.maximum(d * 0.55 - 0.02, -1.4)
    b = np.clip(d / beach, 0, 1)
    return np.where(d < 0, sea, b**0.8 * top)


def terrain(b, height, paint, half, n=150):
    """Builds the ground grid, keeps a fast height lookup on the builder and returns the height map."""
    xs = np.linspace(-half, half, n + 1)
    X, Y = np.meshgrid(xs, xs, indexing="ij")
    Z = height(X, Y)
    gx, gy = np.gradient(Z, xs, xs)
    slope = np.hypot(gx, gy)
    C = paint(X, Y, Z, slope)
    v = np.stack([X.ravel(), Y.ravel(), Z.ravel()], 1)
    f = []
    for i in range(n):
        for j in range(n):
            a, c = i * (n + 1) + j, (i + 1) * (n + 1) + j
            if max(Z[i, j], Z[i + 1, j], Z[i, j + 1], Z[i + 1, j + 1]) < -0.32:
                continue
            # Split each cell along the diagonal that follows the shape better.
            if abs(Z[i, j] - Z[i + 1, j + 1]) < abs(Z[i + 1, j] - Z[i, j + 1]):
                f += [(a, c, c + 1), (a, c + 1, a + 1)]
            else:
                f += [(a, c, a + 1), (c, c + 1, a + 1)]
    b.parts.append((v, f, C.reshape(-1, 3), GROUND, 180, np.zeros(len(v)), "static", True))

    def H(x, y):
        u, w = (np.clip(x, -half, half - 1e-6) + half) / (2 * half) * n, (np.clip(y, -half, half - 1e-6) + half) / (2 * half) * n
        i, j = int(u), int(w)
        fu, fw = u - i, w - j
        return lerp(lerp(Z[i, j], Z[i + 1, j], fu), lerp(Z[i, j + 1], Z[i + 1, j + 1], fu), fw)

    def slope_at(x, y):
        i = int(np.clip((x + half) / (2 * half) * n, 0, n))
        j = int(np.clip((y + half) / (2 * half) * n, 0, n))
        return slope[i, j]

    b.H, b.slope, b.half = H, slope_at, half
    return Z


def mixc(c, d, t):
    return c + (d - c) * np.asarray(t)[..., None]


def paint_ground(X, Y, Z, S, n, sand="#f7e3b4", wet="#d8b77f", grass="#6fb52b", deep="#3b8a25", rock="#b59a7c", rock2="#8a7361", beach=0.085, rock_at=1.0, bed="#e8d7a0"):
    """Shared recipe: sea bed, wet sand, beach, patchy grass and banded cliffs."""
    j = n(X, Y, 3.2, 3)
    c = np.broadcast_to(hexc(bed), (*Z.shape, 3)).copy()
    c = mixc(c, hexc(wet), smooth(Z, -0.03, 0.005))
    c = mixc(c, hexc(sand), smooth(Z + (j - 0.5) * 0.02, 0.012, 0.035))
    g = mixc(np.broadcast_to(hexc(grass), c.shape).copy(), hexc(deep), smooth(n(X, Y, 1.3, 4), 0.42, 0.62))
    g = mixc(g, hexc("#a3cc3a"), smooth(n(X + 9, Y, 2.1, 3), 0.6, 0.78) * 0.7)
    c = mixc(c, g, smooth(Z + (j - 0.5) * 0.05, beach, beach + 0.02))
    band = 0.5 + 0.5 * np.sin(Z * 46 + n(X, Y, 1.6, 3) * 9)
    r = mixc(np.broadcast_to(hexc(rock), c.shape).copy(), hexc(rock2), band * 0.7)
    r = mixc(r, hexc("#d8c3a0"), smooth(j, 0.6, 0.8) * 0.5)
    c = mixc(c, r, smooth(S + (j - 0.5) * 0.5, rock_at, rock_at + 0.35) * smooth(Z, 0.02, 0.07))
    return c


# ------------------------------------------------------------------ props
LEAF = ["#3f9427", "#59a82a", "#2f8232", "#74b52c", "#4a9a2b"]


def scatter(b, count, fn, ok, tries=60, gap=0.1, taken=None):
    """Rejection-samples points on the island and calls fn(x, y, h)."""
    pts = b.taken if taken is None else taken
    placed = 0
    for _ in range(count * tries):
        if placed >= count:
            break
        x, y = (b.rnd.random() * 2 - 1) * b.half, (b.rnd.random() * 2 - 1) * b.half
        h = b.H(x, y)
        if not ok(x, y, h) or any((x - p[0]) ** 2 + (y - p[1]) ** 2 < (gap + p[2]) ** 2 for p in pts):
            continue
        pts.append((x, y, gap * 0.4))
        fn(x, y, h)
        placed += 1


def window(b, x, y, z, w, h, a, dist, color="#5fb4d8", frame="#fff8ea", node="static"):
    """A framed pane on a wall whose outward normal has angle a, `dist` from (x, y)."""
    nx, ny = math.cos(a), math.sin(a)
    b.add(box(w * 1.35, 0.012, h * 1.3, 0.002), frame, at=(x + nx * dist, y + ny * dist, z - h * 0.15), rot=a + math.pi / 2, vary=0, node=node, ao=False)
    # Alpha 1 marks panes that light up at night.
    b.add(box(w, 0.018, h, 0.001), color, at=(x + nx * dist, y + ny * dist, z), rot=a + math.pi / 2, mat=GLOSS, sway=[1] * 8, vary=0.05, node=node, ao=False)


def local(x, y, a, u, v):
    """Point (u right, v back) of an object at (x, y) turned by a."""
    return x + math.cos(a) * u - math.sin(a) * v, y + math.sin(a) * u + math.cos(a) * v


def cottage(b, x, y, w=0.26, d=0.2, h=0.17, rot=0.0, wall="#fff1da", tiles="#e2603c", z=None, roof_h=None, timber=None, chimney=True, floors=1, trim="#fff8ea"):
    """House with its long side facing -y (turned by rot)."""
    z = (min(b.H(*local(x, y, rot, u, v)) for u in (-w / 2, w / 2) for v in (-d / 2, d / 2)) if z is None else z) - 0.01
    H = h * floors
    b.add(box(w + 0.03, d + 0.03, 0.03, 0.006), "#b7a48b", at=(x, y, z), rot=rot)
    b.add(box(w, d, H, 0.008), wall, at=(x, y, z + 0.02), rot=rot)
    rh = roof_h or d * 0.62
    b.add(prism(w * 0.98, d, rh * 0.95), wall, at=(x, y, z + 0.018 + H), rot=rot)
    b.add(gable(w + 0.07, d + 0.08, rh + 0.02, 0.022), tiles, mat=ROOF, at=(x, y, z + 0.018 + H - 0.018), rot=rot, angle=25, grad=(0.85, 1.12))
    for fl in range(floors):
        zz = z + 0.02 + h * fl + h * 0.36
        for u in ((-0.3, 0.3) if fl == 0 else (-0.3, 0, 0.3)):
            window(b, *local(x, y, rot, u * w, 0), zz, w * 0.15, h * 0.36, rot - math.pi / 2, d / 2)
        for side in (0, math.pi):
            window(b, x, y, zz, d * 0.2, h * 0.36, rot + side, w / 2)
    dx, dy = local(x, y, rot, 0, -d / 2 - 0.004)
    b.add(box(w * 0.18, 0.016, h * 0.62, 0.003), "#8a4f2c", at=(dx, dy, z + 0.02), rot=rot)
    if timber:
        for u in (-0.49, -0.17, 0.17, 0.49):
            px, py = local(x, y, rot, u * w, -d / 2 - 0.002)
            b.add(box(0.014, 0.012, H, 0.001), timber, at=(px, py, z + 0.02), rot=rot, ao=False)
        for zz in (h * 0.98, H * 0.99):
            px, py = local(x, y, rot, 0, -d / 2 - 0.002)
            b.add(box(w, 0.012, 0.014, 0.001), timber, at=(px, py, z + 0.012 + zz), rot=rot, ao=False)
    if chimney:
        px, py = local(x, y, rot, w * 0.27, d * 0.12)
        b.add(box(0.034, 0.034, 0.1, 0.004), "#c98a6a", at=(px, py, z + H + rh * 0.55), rot=rot)
        b.add(box(0.044, 0.044, 0.014, 0.003), "#8f5f48", at=(px, py, z + H + rh * 0.55 + 0.095), rot=rot)


def parasol(b, x, y, color="#ff6b57", s=1.0, z=None):
    z = b.H(x, y) if z is None else z
    b.add(cyl(0.005 * s, 0.005 * s, 0.13 * s, 5), "#fff8ea", at=(x, y, z))
    n = 10
    v, f = lathe([(0.075 * s, 0), (0.05 * s, 0.026 * s), (0.003, 0.042 * s)], n)
    cols = np.array([hexc(color if i % 2 else "#fffdf6") for _ in range(3) for i in range(n)])
    b.add((v, f), "#ffffff", at=(x, y, z + 0.105 * s), angle=30)
    b.parts[-1] = (*b.parts[-1][:2], cols, *b.parts[-1][3:])
    b.add(box(0.035 * s, 0.09 * s, 0.014 * s, 0.003), b.rnd.choice(["#ffffff", "#ffd66b", "#6fd0d8"]), at=(x + 0.05 * s, y - 0.045 * s, z), rot=0.3)


def jetty(b, x0, y0, x1, y1, w=0.12, z=0.09, color="#b5814f"):
    L = math.hypot(x1 - x0, y1 - y0)
    a = math.atan2(y1 - y0, x1 - x0)
    n = max(3, int(L / 0.055))
    for i in range(n):
        t = (i + 0.5) / n
        b.add(box(L / n * 0.86, w * (0.96 + b.rnd.random() * 0.08), 0.018, 0.003), color, at=(lerp(x0, x1, t), lerp(y0, y1, t), z), rot=a, vary=0.14, ao=False)
    for i in range(int(L / 0.2) + 1):
        t = min(1, i * 0.2 / L + 0.04)
        for s in (-1, 1):
            px, py = lerp(x0, x1, t) - math.sin(a) * s * w * 0.46, lerp(y0, y1, t) + math.cos(a) * s * w * 0.46
            b.add(cyl(0.011, 0.011, z + 0.45, 6), "#7a5333", at=(px, py, -0.4), vary=0.1)


def rowboat(b, x, y, a, s=1.0, color="#e2553d", node="static"):
    """Small open boat, bow along local +x."""
    vs, fs = [], []
    seg = 8
    for i in range(seg + 1):
        t = i / seg * 2 - 1
        w = 0.055 * (1 - abs(t) ** 2.6) + 0.002
        lift = 0.03 * abs(t) ** 2.5
        for q, zz in ((-w, 0.045), (-w * 0.6, 0.0), (w * 0.6, 0.0), (w, 0.045), (w * 0.82, 0.043), (w * 0.5, 0.014), (-w * 0.5, 0.014), (-w * 0.82, 0.043)):
            vs.append((t * 0.17, q, zz + lift))
    for i in range(seg):
        for k in range(8):
            j = (k + 1) % 8
            fs.append((i * 8 + k, i * 8 + j, (i + 1) * 8 + j, (i + 1) * 8 + k))
    v = np.array(vs)
    fs = [q[::-1] for q in fs]
    b.add((v, fs), color, at=(x, y, 0.0), rot=a, scale=s, node=node, angle=50, grad=(1.1, 0.95))
    for t in (-0.06, 0.05):
        px, py = local(x, y, a, t * s, 0)
        b.add(box(0.022, 0.085, 0.008, 0.002), "#d9a869", at=(px, py, 0.032 * s), rot=a, scale=s, node=node)


def dome(r, n=16, rows=6, squash=1.0):
    return lathe([(r * math.cos(t / rows * math.pi / 2), r * squash * math.sin(t / rows * math.pi / 2)) for t in range(rows)] + [(0.002, r * squash)], n)


def lighthouse(b, x, y, z, s=1.0, red="#e5484d"):
    b.add(lathe([(0.15, -0.5), (0.13, 0.04)], 12), "#a99c8a", at=(x, y, z), scale=s)
    n = 5
    for k in range(n):
        r0, r1 = lerp(0.085, 0.055, k / n), lerp(0.085, 0.055, (k + 1) / n)
        b.add(cyl(r0, r1, 0.1, 16), red if k % 2 == 0 else "#fffaf0", at=(x, y, z + (0.04 + k * 0.1) * s), scale=s, vary=0)
    top = z + (0.04 + n * 0.1) * s
    b.add(cyl(0.082, 0.082, 0.018, 16), "#3b4a63", at=(x, y, top), scale=s)
    b.add(cyl(0.042, 0.042, 0.07, 10), "#ffe9a0", at=(x, y, top + 0.018 * s), scale=s, mat=GLOW)
    b.add(dome(0.06, 12, 4), red, at=(x, y, top + 0.088 * s), scale=s, mat=GLOSS)
    b.add(cyl(0.005, 0.003, 0.05, 5), "#3b4a63", at=(x, y, top + 0.14 * s), scale=s)


# ------------------------------------------------------------------ detailed plants (leaf cards)
def card(b, p, along, side, w, L, color, cell, sway=0.3, n=None, shades=(0.8, 0.8, 1.15, 1.15), flip=False):
    """A leaf card growing from p in direction `along`."""
    p, along, side = (np.array(k, float) for k in (p, along, side))
    n = np.cross(side, along) if n is None else np.array(n, float)
    n = n / (np.linalg.norm(n) + 1e-9)
    if n[2] < 0:
        n = -n
    b.quad([p - side * w, p + side * w, p + side * w + along * L, p - side * w + along * L], [n] * 4, hexc(color) if isinstance(color, str) else color, cell, sway if not np.isscalar(sway) else [sway * 0.4, sway * 0.4, sway, sway], flip, shades)


def palm(b, x, y, s=1.0, z=None, lean=None):
    r = b.rnd
    z = b.H(x, y) if z is None else z
    a = r.random() * math.tau if lean is None else lean
    s *= 0.82
    h = 0.56 * s * (0.85 + r.random() * 0.35)
    bend = h * (0.18 + r.random() * 0.25)
    ts = np.linspace(0, 1, 8)
    path = [(x + math.cos(a) * bend * t**2, y + math.sin(a) * bend * t**2, z - 0.02 + h * t) for t in ts]
    rad = [0.03 * s] + [lerp(0.02, 0.0135, t) * s * (1.12 if i % 2 else 0.95) for i, t in enumerate(ts[1:])]
    v, f = tube(path, rad, 6)
    b.add((v, f), "#a98458", sway=np.clip((v[:, 2] - z) / h, 0, 1) ** 2 * 0.09, grad=(0.75, 1.1), angle=60)
    tip = np.array(path[-1])
    n = 13 + r.randrange(3)
    green = hexc(r.choice(["#3f9a34", "#54a838", "#34903c", "#6bb43a"]))
    for i in range(n):
        ang = i * 2.39996 + r.random() * 0.3
        young = i / n
        L = 0.34 * s * (0.85 + r.random() * 0.3) * (1 - 0.2 * young)
        rise = lerp(0.05, 1.05, young) + r.random() * 0.15
        w = 0.075 * s
        out = np.array([math.cos(ang), math.sin(ang), 0])
        side = np.array([-math.sin(ang), math.cos(ang), 0])
        tone = green * (0.82 + r.random() * 0.36) * lerp(0.85, 1.15, young)
        seg = 4
        pts = [tip + out * L * t * (1 - 0.2 * t) + np.array([0, 0, L * (rise * t - 1.0 * t * t)]) for t in np.linspace(0, 1, seg + 1)]
        u0, v0 = (FROND % 4) / 4, (FROND // 4) / 2
        for half in (-1, 1):
            for k in range(seg):
                e0 = pts[k] + side * half * w - np.array([0, 0, w * 0.5])
                e1 = pts[k + 1] + side * half * w - np.array([0, 0, w * 0.5])
                up = np.cross(pts[k + 1] - pts[k], side)
                up = up / np.linalg.norm(up)
                up = up if up[2] > 0 else -up
                nn = up + side * half * 0.35 + np.array([0, 0, 0.5])
                nn = nn / np.linalg.norm(nn)
                t0, t1 = k / seg, (k + 1) / seg
                b.quad([pts[k], e0, e1, pts[k + 1]], [nn] * 4, tone, ("uv", [(u0 + 0.125, v0 + 0.5 - t0 * 0.498), (u0 + 0.125 + half * 0.123, v0 + 0.5 - t0 * 0.498), (u0 + 0.125 + half * 0.123, v0 + 0.5 - t1 * 0.498), (u0 + 0.125, v0 + 0.5 - t1 * 0.498)]), [0.5 + t0 * 0.5] * 2 + [0.5 + t1 * 0.5] * 2, False, [0.75 + t0 * 0.4] * 2 + [0.75 + t1 * 0.4] * 2)
    for i in range(4):
        ang = i / 4 * math.tau + 0.4
        b.add(ico(0.02 * s, 1), "#8a5a2a" if i % 2 else "#7f9a35", at=tip + np.array([math.cos(ang) * 0.026 * s, math.sin(ang) * 0.026 * s, -0.024 * s]), sway=[0.09] * 42, angle=180, ao=False)


def tree(b, x, y, s=1.0, z=None, colors=LEAF, trunk="#7d5a3e", sub=1):
    r = b.rnd
    z = b.H(x, y) if z is None else z
    h = 0.17 * s
    v, f = tube([(x, y, z - 0.02), (x + 0.012 * s, y, z + h * 0.6), (x, y, z + h * 1.2)], [0.026 * s, 0.016 * s, 0.011 * s], 6)
    b.add((v, f), trunk, angle=80)
    col = hexc(r.choice(colors))
    blossom = colors is not LEAF and col[0] > col[1] * 1.05
    cell = BLOSSOM if blossom else BROAD
    n = r.choice([3, 4, 4])
    a0 = r.random() * math.tau
    for i in range(n):
        a = a0 + i * math.tau / max(1, n - 1)
        d = 0 if i == 0 else 0.078 * s
        rr = (0.105 if i == 0 else 0.078) * s * (0.88 + r.random() * 0.26)
        c = (x + math.cos(a) * d, y + math.sin(a) * d, z + h + (0.062 if i == 0 else r.random() * 0.045) * s)
        b.clump(c, (rr, rr, rr * 0.86), 18 if i == 0 else 12, col * (0.92 + r.random() * 0.16), cell, rr * 0.6)


def pine(b, x, y, s=1.0, z=None, colors=("#2f7a4a", "#3b8a4c", "#27694a"), snow=0.0):
    r = b.rnd
    z = b.H(x, y) if z is None else z
    H = 0.36 * s * (0.9 + r.random() * 0.2)
    b.add(lathe([(0.017 * s, 0), (0.004 * s, H * 0.95)], 5), "#5f4330", at=(x, y, z - 0.02), ao=False)
    col = hexc(r.choice(list(colors)))
    b.add(lathe([(0.055 * s, H * 0.16), (0.003, H * 0.96)], 6), col * 0.4, at=(x, y, z), ao=False, vary=0)
    rows = 6
    for k in range(rows):
        t = k / (rows - 1)
        zz = z + H * lerp(0.2, 0.84, t)
        L = lerp(0.115, 0.034, t) * s
        n = 8 - k if k < 4 else 4
        for i in range(n):
            a = i / n * math.tau + k * 1.7 + r.random() * 0.25
            out = np.array([math.cos(a), math.sin(a), 0])
            al = out * 0.86 + np.array([0, 0, -0.42 + t * 0.3])
            tone = lerp(col * (0.78 + 0.5 * t + r.random() * 0.2), hexc("#f6fbff"), min(1, snow * (0.55 + r.random() * 0.5)))
            card(b, (x, y, zz), al, (-math.sin(a), math.cos(a), 0), L * 0.62, L * 1.2, tone, NEEDLE, 0.1 + t * 0.2, n=out * 0.8 + np.array([0, 0, 0.75]), shades=(0.6, 0.6, 1.25, 1.25), flip=r.random() < 0.5)
    for i in range(2):
        a = i * math.pi / 2 + r.random()
        card(b, (x, y, z + H * 0.82), (0, 0, 1), (math.cos(a), math.sin(a), 0), 0.018 * s, H * 0.26, lerp(col * 1.3, hexc("#f6fbff"), snow), NEEDLE, 0.3, n=(-math.sin(a) * 0.5, -0.4, 0.8), shades=(1, 1, 1.2, 1.2))


def cypress(b, x, y, s=1.0, z=None):
    r = b.rnd
    z = b.H(x, y) if z is None else z
    col = hexc(r.choice(["#38743f", "#437f42", "#2f683c"]))
    for k, (h, w) in enumerate(((0.08, 0.044), (0.17, 0.042), (0.26, 0.032), (0.33, 0.02))):
        b.clump((x, y, z + h * s), (w * s, w * s, 0.075 * s), 7 if k < 3 else 5, col * (0.85 + k * 0.1), BROAD, 0.03 * s, sway=0.1 + k * 0.06, core=0.8)


def bush(b, x, y, s=1.0, z=None, colors=LEAF):
    r = b.rnd
    z = b.H(x, y) if z is None else z
    col = hexc(r.choice(colors))
    if col[0] > col[1] * 1.05 or col[2] > col[1]:  # flowering bush: blossoms over green
        b.clump((x, y, z + 0.012 * s), (0.044 * s, 0.044 * s, 0.036 * s), 6, "#4f9a35", BROAD, 0.032 * s, core=0.6)
        b.clump((x, y, z + 0.02 * s), (0.044 * s, 0.044 * s, 0.036 * s), 7, col, BLOSSOM, 0.026 * s, core=0.1)
    elif r.random() < 0.35:
        for i in range(7):
            a = i / 7 * math.tau + r.random() * 0.4
            out = np.array([math.cos(a), math.sin(a), 0])
            card(b, (x, y, z), out * 0.75 + np.array([0, 0, 0.62]), (-math.sin(a), math.cos(a), 0), 0.026 * s, 0.088 * s, col * (0.85 + r.random() * 0.35), FERN, 0.35, n=(out[0] * 0.3, out[1] * 0.3, 1))
    else:
        b.clump((x, y, z + 0.012 * s), (0.048 * s, 0.048 * s, 0.04 * s), 9, col, BROAD, 0.034 * s, core=0.7)


def tuft(b, x, y, h=None, s=1.0, color=None):
    r = b.rnd
    z = b.H(x, y) if h is None else h
    col = hexc(color or r.choice(["#7dbb35", "#5fa52f", "#93c63e", "#4d9630"])) * (0.9 + r.random() * 0.25)
    a = r.random() * 3
    for i in range(2):
        q = a + i * 1.45
        card(b, (x, y, z - 0.004), (0, 0, 1), (math.cos(q), math.sin(q), 0), 0.034 * s, 0.05 * s, col, GRASS, 0.3, n=(0, -0.2, 1), shades=(0.7, 0.7, 1.25, 1.25), flip=r.random() < 0.5)


def rock(b, x, y, s=0.1, z=None, color="#a08f7c", squash=0.7, sub=2):
    z = b.H(x, y) if z is None else z
    v, f = ico(s, sub, 0.22, b.rnd.random() * 60, squash)
    b.add((v, f), color, at=(x, y, z + s * 0.12), rot=b.rnd.random() * 6, angle=30, grad=(0.8, 1.15), mat=GROUND)


def grass(b, count, ok=None, colors=None, s=1.0):
    """Tufts over the lawns; they do not reserve space."""
    r = b.rnd
    k = 0
    for _ in range(count * 40):
        if k >= count:
            break
        x, y = (r.random() * 2 - 1) * b.half, (r.random() * 2 - 1) * b.half
        h = b.H(x, y)
        if h < 0.1 or b.slope(x, y) > 1.6 or (ok and not ok(x, y, h)) or any((x - p[0]) ** 2 + (y - p[1]) ** 2 < (p[2] * 0.9) ** 2 for p in b.taken):
            continue
        tuft(b, x, y, h, s * (0.8 + r.random() * 0.6), r.choice(colors) if colors else None)
        k += 1


def airliner(b, x, y, z, a, s=1.0, stripe="#2f7fd6", node="static"):
    prof = [(0.004, -0.36), (0.022, -0.32), (0.042, -0.22), (0.05, -0.1), (0.05, 0.16), (0.044, 0.24), (0.028, 0.3), (0.006, 0.325)]
    v, f = lathe(prof, 14)
    v = np.stack([v[:, 2], v[:, 1], v[:, 0]], 1)
    v[:, 2] += np.clip(-v[:, 0] - 0.14, 0, 1) * 0.12
    f = [q[::-1] for q in f]
    b.add((v, f), "#ffffff", at=(x, y, z + 0.085 * s), rot=a, scale=s, mat=GLOSS, node=node, angle=60, vary=0)
    # Window line and belly stripe as thin shells.
    for off, zz, h, col in ((0.049, 0.012, 0.012, "#2b3d5c"), (0.0495, -0.014, 0.014, stripe)):
        for sd in (-1, 1):
            p = local(x, y, a, 0.0, sd * off * s)
            b.add(box(0.42, 0.006, h, 0.001), col, at=(*p, z + (0.085 + zz - h / 2) * s), rot=a, scale=s, node=node, vary=0, ao=False)
    p = local(x, y, a, 0.262 * s, 0)
    b.add(box(0.04, 0.052, 0.018, 0.003), "#2b3d5c", at=(*p, z + 0.1 * s), rot=a, scale=s, mat=GLOSS, node=node, vary=0, ao=False)

    def wing(root, tip, x0, sweep, span, zz, th=0.009, col="#f4f7fb"):
        for sd in (-1, 1):
            pts = [(x0 + root / 2, 0.03 * sd, zz), (x0 - root / 2, 0.03 * sd, zz), (x0 - sweep - tip / 2, span * sd, zz + span * 0.12), (x0 - sweep + tip / 2, span * sd, zz + span * 0.12)]
            v = np.array(pts + [(q[0], q[1], q[2] + th) for q in pts], float)
            f = orient(v, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], v.mean(0))
            b.add((v, f), col, at=(x, y, z + 0.085 * s), rot=a, scale=s, node=node, vary=0, mat=GLOSS)

    wing(0.15, 0.05, 0.03, 0.15, 0.34, -0.03)
    wing(0.075, 0.035, -0.29, 0.06, 0.13, 0.03)
    v = np.array([(-0.2, -0.005, 0.045), (-0.33, -0.005, 0.045), (-0.37, -0.005, 0.19), (-0.31, -0.005, 0.19), (-0.2, 0.005, 0.045), (-0.33, 0.005, 0.045), (-0.37, 0.005, 0.19), (-0.31, 0.005, 0.19)], float)
    f = orient(v, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], v.mean(0))
    b.add((v, f), stripe, at=(x, y, z + 0.085 * s), rot=a, scale=s, node=node, vary=0, mat=GLOSS)
    for sd in (-1, 1):
        p = local(x, y, a, 0.04 * s, sd * 0.13 * s)
        v, f = lathe([(0.012, -0.045), (0.02, -0.02), (0.021, 0.035), (0.015, 0.04)], 10)
        v = np.stack([v[:, 2], v[:, 1], v[:, 0]], 1)
        b.add((v, [q[::-1] for q in f]), stripe, at=(*p, z + 0.052 * s), rot=a, scale=s, node=node, vary=0, mat=GLOSS)
    if node == "static":
        for u, w in ((0.22, 0), (-0.03, 0.05), (-0.03, -0.05)):
            p = local(x, y, a, u * s, w * s)
            b.add(cyl(0.012, 0.012, 0.05, 6), "#2b2f3a", at=(*p, z), scale=s)
