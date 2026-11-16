"""A small signed-distance modeller for Blender scripts: shapes are written as distance functions, blended smoothly,
carved, and turned into a watertight mesh with OpenVDB (bundled with Blender).

Why: an organic statue (a dragon's head growing out of its neck, brows and cheeks melting into the skull, sockets
and nostrils cut into it) is easy to describe as distances and hard to build from lofted rings. Smooth union gives
the carved, all-of-one-block look; subtraction gives the sockets and the open mouth.

How:
- Every shape is a `Shape`: a distance function in its own local space, placed in the model by a `Frame` (origin and
  axes), optionally mirrored across its local x (one call makes both sides of a face), with a bounding box so a
  block of space only evaluates the shapes near it.
- A `Model` is a list of steps: add (smooth union), carve (smooth subtraction). Each step has a blend radius `k`
  and a `group` (skin, horn, tooth...) that the colouring reads later.
- `Model.mesh` evaluates the distances on a sparse grid, block by block (blocks far from the surface are skipped or
  filled as inside), and meshes the zero level with OpenVDB. It returns numpy arrays of points and quads.
- `Model.groups` says, for any points (say a mesh's vertices), which group's surface is nearest: the colouring.

All maths is numpy, float32, on (N, 3) arrays of points.
"""

import math

import numpy as np
import openvdb as vdb

F = np.float32


# ---------- Small vector helpers ----------


def vec(*v):
    return np.array(v, dtype=F)


def norm(v):
    v = np.asarray(v, dtype=F)
    n = float(np.linalg.norm(v))
    return v / n if n > 1e-9 else v


def length(p):
    return np.sqrt(np.einsum("ij,ij->i", p, p))


def smin(a, b, k):
    """Smooth minimum (polynomial): a union whose seam is rounded over about k."""
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0.0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k):
    if k <= 0:
        return np.maximum(a, b)
    h = np.maximum(k - np.abs(a - b), 0.0) / k
    return np.maximum(a, b) + h * h * k * 0.25


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


# ---------- Frames ----------


class Frame:
    """A place in the model: an origin and three axes (x, y, z as columns). Points go into it with `local`."""

    def __init__(self, origin=(0, 0, 0), x=(1, 0, 0), y=(0, 1, 0), z=(0, 0, 1)):
        self.origin = np.asarray(origin, dtype=F)
        self.axes = np.stack([norm(x), norm(y), norm(z)], axis=1).astype(F)

    @staticmethod
    def looking(origin, forward, up=(0, 0, 1)):
        """A frame at `origin` whose +y looks along `forward`, with +z as near `up` as it can be."""
        f = norm(forward)
        r = norm(np.cross(f, np.asarray(up, dtype=F)))
        u = np.cross(r, f)
        return Frame(origin, r, f, u)

    def local(self, p):
        return (p - self.origin) @ self.axes

    def world(self, q):
        """A point (or points) of this frame, in the model."""
        q = np.asarray(q, dtype=F)
        return self.origin + q @ self.axes.T

    def dir(self, d):
        return np.asarray(d, dtype=F) @ self.axes.T

    def then(self, inner):
        """A frame given in this frame's own coordinates, as a frame of the model."""
        return Frame(self.world(inner.origin), self.dir(inner.axes[:, 0]), self.dir(inner.axes[:, 1]), self.dir(inner.axes[:, 2]))


def rot_x(deg):
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    return Frame((0, 0, 0), (1, 0, 0), (0, c, s), (0, -s, c))


def rot_y(deg):
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    return Frame((0, 0, 0), (c, 0, -s), (0, 1, 0), (s, 0, c))


def rot_z(deg):
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    return Frame((0, 0, 0), (c, s, 0), (-s, c, 0), (0, 0, 1))


def moved(frame, offset):
    return Frame(frame.world(offset), frame.axes[:, 0], frame.axes[:, 1], frame.axes[:, 2])


# ---------- Shapes ----------


class Shape:
    """
    A distance function in its own space (`dist`). `frame` places a space in the model (a head, a jaw); `at`
    places the shape inside that space. With `mirror`, the shape stands on both sides of the frame's x = 0 (a pair
    of eyes from one call).
    """

    def __init__(self, frame, mirror, lo, hi, at=None):
        self.frame = frame or Frame()
        self.at = at
        self.mirror = mirror
        self.local_lo = np.asarray(lo, dtype=F)
        self.local_hi = np.asarray(hi, dtype=F)
        self.lo, self.hi = self._model_box()

    def _model_box(self):
        lo, hi = self.local_lo, self.local_hi
        corners = np.array([[x, y, z] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])], dtype=F)
        if self.at is not None:
            corners = self.at.world(corners)
        if self.mirror:
            flipped = corners.copy()
            flipped[:, 0] *= -1
            corners = np.concatenate([corners, flipped])
        w = self.frame.world(corners)
        return w.min(0), w.max(0)

    def __call__(self, p):
        q = self.frame.local(p)
        if self.mirror:
            q[:, 0] = np.abs(q[:, 0])
        if self.at is not None:
            q = self.at.local(q)
        return self.dist(q)


class Ellipsoid(Shape):
    """An ellipsoid of radii r, centred on the frame's origin (iq's bound, good near the surface)."""

    def __init__(self, r, at=None, frame=None, mirror=False):
        self.r = np.asarray(r, dtype=F)
        super().__init__(frame, mirror, -self.r, self.r, at)

    def dist(self, q):
        k0 = length(q / self.r)
        k1 = length(q / (self.r * self.r))
        return k0 * (k0 - 1.0) / np.maximum(k1, 1e-6)


class Box(Shape):
    """A box of half-size b with rounded edges (radius `round`), centred on the frame's origin."""

    def __init__(self, b, round=0.0, at=None, frame=None, mirror=False):
        self.b = np.asarray(b, dtype=F) - round
        self.round = round
        full = np.asarray(b, dtype=F)
        super().__init__(frame, mirror, -full, full, at)

    def dist(self, q):
        d = np.abs(q) - self.b
        out = length(np.maximum(d, 0.0))
        inside = np.minimum(d.max(1), 0.0)
        return out + inside - self.round


class Torus(Shape):
    """A ring of radius R and thickness r round the frame's z axis."""

    def __init__(self, R, r, at=None, frame=None, mirror=False):
        self.R, self.r = R, r
        e = R + r
        super().__init__(frame, mirror, (-e, -e, -r), (e, e, r), at)

    def dist(self, q):
        a = np.sqrt(q[:, 0] ** 2 + q[:, 1] ** 2) - self.R
        return np.sqrt(a * a + q[:, 2] ** 2) - self.r


def round_cone(p, a, b, r1, r2):
    """Distance to a cone from a (radius r1) to b (radius r2) with round ends (iq's exact round cone)."""
    ba = b - a
    l2 = float(ba @ ba)
    rr = r1 - r2
    a2 = l2 - rr * rr
    il2 = 1.0 / l2
    pa = p - a
    y = pa @ ba
    z = y - l2
    w = pa * l2 - np.outer(y, ba)
    x2 = np.einsum("ij,ij->i", w, w)
    y2 = y * y * l2
    z2 = z * z * l2
    k = math.copysign(1.0, rr) * rr * rr * x2
    d_end = np.sqrt(x2 + z2) * il2 - r2
    d_start = np.sqrt(x2 + y2) * il2 - r1
    d_side = (np.sqrt(np.maximum(x2 * a2 * il2, 0.0)) + y * rr) * il2 - r1
    return np.where(np.sign(z) * a2 * z2 > k, d_end, np.where(np.sign(y) * a2 * y2 < k, d_start, d_side))


class Chain(Shape):
    """
    A tube through points (local space), its radius at each point, optionally flattened: `flat` (0 to 1) squashes it
    along `thin` (a direction at each point, or one for all), so a lock of hair or a fin is a flat ribbon. Made of
    round cones point to point, so it bends smoothly when the points are close.
    """

    def __init__(self, points, radii, frame=None, mirror=False, flat=1.0, thin=None):
        self.p = np.asarray(points, dtype=F)
        self.r = np.asarray(radii, dtype=F)
        self.flat = flat
        if thin is None:
            self.thin = None
        else:
            t = np.asarray(thin, dtype=F)
            self.thin = np.tile(t, (len(self.p), 1)) if t.ndim == 1 else t
            self.thin = np.array([norm(v) for v in self.thin], dtype=F)
        m = self.r.max()
        super().__init__(frame, mirror, self.p.min(0) - m, self.p.max(0) + m)
        # Each segment's own box, to skip those far from a point.
        self.seg_lo = np.minimum(self.p[:-1], self.p[1:]) - np.maximum(self.r[:-1], self.r[1:])[:, None]
        self.seg_hi = np.maximum(self.p[:-1], self.p[1:]) + np.maximum(self.r[:-1], self.r[1:])[:, None]

    def dist(self, q):
        d = np.full(len(q), 1e9, dtype=F)
        qlo, qhi = q.min(0), q.max(0)
        for i in range(len(self.p) - 1):
            if np.any(self.seg_lo[i] > qhi + 2.0) or np.any(self.seg_hi[i] < qlo - 2.0):
                continue
            a, b = self.p[i], self.p[i + 1]
            if self.thin is not None and self.flat < 1.0:
                n = norm(self.thin[i] + self.thin[i + 1])
                # Stretch space along the thin direction, round the segment's start: the tube looks flatter.
                pa = q - a
                along = pa @ n
                qq = q + np.outer(along, n) * (1.0 / self.flat - 1.0)
                di = round_cone(qq, a, b, self.r[i], self.r[i + 1]) * self.flat
            else:
                di = round_cone(q, a, b, self.r[i], self.r[i + 1])
            np.minimum(d, di, out=d)
        return d


# ---------- Curves, for chains ----------


def catmull(points, per=8):
    """Points along a Catmull-Rom curve through `points`, `per` to each span."""
    pts = [np.asarray(p, dtype=F) for p in points]
    out = []
    n = len(pts)
    for i in range(n - 1):
        p0 = pts[max(i - 1, 0)]
        p1, p2 = pts[i], pts[i + 1]
        p3 = pts[min(i + 2, n - 1)]
        for s in range(per):
            t = s / per
            out.append(
                0.5
                * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3)
            )
    out.append(pts[-1])
    return np.array(out, dtype=F)


def taper(n, r0, r1, power=1.0, swell=0.0):
    """Radii for n points: r0 to r1, eased by `power`, with an optional swell in the middle."""
    t = np.linspace(0, 1, n)
    r = r0 + (r1 - r0) * t ** power
    return (r * (1 + swell * np.sin(np.pi * t))).astype(F)


def curve_frames(pts, up=(0, 0, 1)):
    """Along a curve: the tangent, and a side and up kept as steady as can be (parallel transport from `up`)."""
    tangents = np.gradient(pts, axis=0)
    tangents = np.array([norm(t) for t in tangents], dtype=F)
    u = np.asarray(up, dtype=F)
    side = norm(np.cross(tangents[0], u))
    if np.linalg.norm(side) < 1e-4:
        side = norm(np.cross(tangents[0], vec(1, 0, 0)))
    sides, ups = [], []
    for t in tangents:
        side = norm(side - t * float(side @ t))
        upv = np.cross(side, t)
        sides.append(side)
        ups.append(upv)
    return tangents, np.array(sides, dtype=F), np.array(ups, dtype=F)


# ---------- The model ----------


class Model:
    """Steps of add (smooth union) and carve (smooth subtraction), evaluated in order."""

    def __init__(self):
        self.steps = []

    def add(self, shape, k=0.0, group="skin"):
        self.steps.append(("add", shape, k, group))
        return shape

    def carve(self, shape, k=0.0, group=None):
        self.steps.append(("carve", shape, k, group))
        return shape

    def bounds(self):
        los = [s[1].lo for s in self.steps if s[0] == "add"]
        his = [s[1].hi for s in self.steps if s[0] == "add"]
        return np.min(los, 0), np.max(his, 0)

    def evaluate(self, p, band, lo=None, hi=None):
        """The distance at points p, exact within `band` of the surface (clamped beyond it)."""
        if lo is None:
            lo, hi = p.min(0), p.max(0)
        d = np.full(len(p), band, dtype=F)
        for kind, shape, k, _ in self.steps:
            reach = band + k + 0.05
            if np.any(shape.lo > hi + reach) or np.any(shape.hi < lo - reach):
                continue
            ds = shape(p)
            d = smin(d, ds, k) if kind == "add" else smax(d, -ds, k)
        return np.clip(d, -band, band)

    def mesh(self, h, block=40, band_voxels=3, log=print):
        """
        The surface at voxel size h, as (points, quads). Blocks of `block` voxels are evaluated only near the
        surface; blocks well inside are filled as inside without evaluating them voxel by voxel.
        """
        lo, hi = self.bounds()
        lo = lo - 4 * h
        hi = hi + 4 * h
        dims = np.ceil((hi - lo) / h).astype(int) + 1
        band = band_voxels * h
        grid = vdb.FloatGrid(band)
        grid.gridClass = vdb.GridClass.LEVEL_SET
        nb = np.ceil(dims / block).astype(int)
        size = block * h
        half_diag = 0.5 * math.sqrt(3) * size
        # Classify blocks by the distance at their centres (the distances are bounded by true distance).
        centres = np.array(
            [[lo[0] + (i + 0.5) * size, lo[1] + (j + 0.5) * size, lo[2] + (k + 0.5) * size] for i in range(nb[0]) for j in range(nb[1]) for k in range(nb[2])],
            dtype=F,
        )
        dc = self.evaluate(centres, half_diag * 2 + band, centres.min(0) - size, centres.max(0) + size)
        near = np.abs(dc) < half_diag * 1.35 + band
        inside = dc < -(half_diag * 1.35 + band)
        log(f"sdf: {dims.tolist()} voxels, {near.sum()} of {len(dc)} blocks near the surface, {inside.sum()} inside")
        idx = 0
        done = 0
        axis = np.arange(block, dtype=F) * h
        for i in range(nb[0]):
            for j in range(nb[1]):
                for k in range(nb[2]):
                    n, ins = near[idx], inside[idx]
                    idx += 1
                    ijk = (i * block, j * block, k * block)
                    if ins:
                        grid.fill(ijk, (ijk[0] + block - 1, ijk[1] + block - 1, ijk[2] + block - 1), -band, False)
                        continue
                    if not n:
                        continue
                    o = lo + np.array(ijk, dtype=F) * h
                    gx, gy, gz = np.meshgrid(o[0] + axis, o[1] + axis, o[2] + axis, indexing="ij")
                    p = np.stack([gx.ravel(), gy.ravel(), gz.ravel()], axis=1)
                    d = self.evaluate(p, band, o, o + size).reshape(block, block, block)
                    grid.copyFromArray(np.ascontiguousarray(d), ijk=ijk, tolerance=band * 1e-3)
                    done += 1
                    if done % 200 == 0:
                        log(f"sdf: {done} of {near.sum()} blocks")
        grid.prune()
        points, quads = grid.convertToQuads(isovalue=0.0)
        points = lo + points.astype(F) * h
        log(f"sdf: {len(points)} points, {len(quads)} quads")
        return points, quads

    def groups(self, p, names, chunk=200000):
        """For each point, the index (in `names`) of the group whose surface is nearest."""
        best = np.full(len(p), 1e9, dtype=F)
        which = np.zeros(len(p), dtype=np.int32)
        index = {n: i for i, n in enumerate(names)}
        for start in range(0, len(p), chunk):
            q = p[start : start + chunk]
            b = best[start : start + chunk]
            w = which[start : start + chunk]
            qlo, qhi = q.min(0), q.max(0)
            for kind, shape, k, group in self.steps:
                if group is None or group not in index:
                    continue
                if np.any(shape.lo > qhi + 1.0) or np.any(shape.hi < qlo - 1.0):
                    continue
                sel = np.all((q >= shape.lo - 1.0) & (q <= shape.hi + 1.0), axis=1)
                if not sel.any():
                    continue
                d = np.abs(shape(q[sel]))
                bs = b[sel]
                closer = d < bs
                bs[closer] = d[closer]
                b[sel] = bs
                ws = w[sel]
                ws[closer] = index[group]
                w[sel] = ws
        return which


# ---------- Placing and roughening ----------


def at(origin, rx=0.0, ry=0.0, rz=0.0):
    """A placement inside a frame: turned about x, then y, then z (degrees), then moved to `origin`."""
    ax, ay, az = (math.radians(v) for v in (rx, ry, rz))
    mx = np.array([[1, 0, 0], [0, math.cos(ax), -math.sin(ax)], [0, math.sin(ax), math.cos(ax)]])
    my = np.array([[math.cos(ay), 0, math.sin(ay)], [0, 1, 0], [-math.sin(ay), 0, math.cos(ay)]])
    mz = np.array([[math.cos(az), -math.sin(az), 0], [math.sin(az), math.cos(az), 0], [0, 0, 1]])
    m = mz @ my @ mx
    return Frame(origin, m[:, 0], m[:, 1], m[:, 2])


def wobble(p, freq, seed=0.0):
    """A cheap, smooth, roughly -1..1 noise from crossed sines (two octaves), for lumpy rock."""
    x, y, z = p[:, 0] * freq + seed, p[:, 1] * freq - seed * 0.7, p[:, 2] * freq + seed * 1.3
    a = np.sin(x + 1.7 * np.sin(0.71 * z)) * np.sin(1.13 * y + 1.3 * np.sin(0.93 * x)) * np.sin(0.89 * z + 1.1 * np.sin(1.21 * y))
    x2, y2, z2 = 2.13 * x + 4.1, 2.31 * y + 1.7, 1.97 * z + 2.9
    b = np.sin(x2 + 1.5 * np.sin(z2)) * np.sin(y2 + 1.2 * np.sin(x2)) * np.sin(z2 + 1.4 * np.sin(y2))
    return (a * 0.7 + b * 0.3).astype(F)


class Lumpy(Shape):
    """Another shape with its surface pushed in and out by `amp` (in the model's space), like broken rock."""

    def __init__(self, inner, amp, freq, seed=0.0):
        self.inner, self.amp, self.freq, self.seed = inner, amp, freq, seed
        Shape.__init__(self, None, False, inner.lo - amp, inner.hi + amp)

    def __call__(self, p):
        return self.inner(p) + self.amp * wobble(p, self.freq, self.seed)
