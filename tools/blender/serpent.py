"""Builds one segment of the serpent's body in Blender, as a GLB.

The serpent is an ancient stone statue hanging in the sky, colossal: the player runs along its back, which is an old
paved road. The game repeats this segment along the serpent's path and bends it to the path on the GPU
(src/game/Serpent.ts), so the segment is built straight and made to tile: its two ends match exactly.

Everything is real geometry, in the way of the stone in the owner's other game (Unwielded's tools/blender):
- serpent_paving: the road's setts, small, roughly squared stones (30 to 60 cm) like an old cobbled road's, each its
  own block with a flat top, a worn, rounded edge and knocked-off corners, a little tilted, in rows that wander, with
  the joints filled nearly to the top; and rough kerb stones along both edges of the road.
- serpent_body: what the stones are laid on and what hangs below: a bed of earth and moss under the road (showing in
  the joints), a mossy verge each side, then broken rock down the flanks and a rough underside like a floating
  island's, with rocks hanging from it. The rock is flat shaded, so its broken faces show.

Colours are worked out here (weathered stone in many shades, moss on what faces the sky) and baked, with fine relief
from a noise bump, into one texture set per part: base colour, roughness and a tangent-space normal map.

Run it headless:

    blender -b --factory-startup --python tools/blender/serpent.py -- public/models/serpent-segment.glb [preview.png]

A second argument also renders a preview picture of a few segments (not part of the export).

Blender's axes: x right, y toward the head (the way the player runs), z up. The export turns y into the game's -z.
The segment's length and radius are written into the GLB (the body's extras), so the game reads them from here. The
road's top is at RADIUS from the centre line, curved across like a circle of that radius: the game's runner stands
on that circle.
"""

import math
import random
import sys

import bmesh
import bpy
from mathutils import Vector

# ---------- Size (metres) ----------

RADIUS = 5.5
LENGTH = 16.0
CIRCUMFERENCE = 2 * math.pi * RADIUS

# Across the top of the back: the paved road out to ROAD from the spine (an angle), its kerb stones just past it,
# and a mossy verge out to VERGE. Past that, rock.
ROAD = math.radians(46)
VERGE = math.radians(64)
# The bed the setts are sunk into, below the road's top.
BED = 0.015

# Setts: small, roughly squared stones like an old road's, in rows across the road. Rows along the road (their
# lengths), stones across each row (their widths), the joint between them, how deep they go into the bed, and how
# much their corners are knocked off. Each stone's sides lean a little, and the rows wander, so no two are alike.
ROW_LENGTH = (0.3, 0.46)
STONE_WIDTH = (0.32, 0.6)
JOINT = 0.03
STONE_THICK = 0.16
CHIP = (0.01, 0.07)
# Kerb stones along both edges.
KERB_LENGTH = (0.45, 0.8)
KERB_WIDTH = 0.42
KERB_HEIGHT = 0.3

# The body under the road: sides round it and rings along it.
SIDES = 96
RINGS = 48
# The far body (drawn past the near stretch, see the game's SERPENT_NEAR): the same sides, fewer rings along, so its
# end rings are the near body's and the two meet without a gap.
FAR_RINGS = 12
# The far road: a flat strip over the paving, this many pieces across and along, with the paving baked onto it.
STRIP_ACROSS = 24
STRIP_ALONG = 16
STRIP_SIZE = 1024
# How rough the rock is: on the flanks, and under the belly (where rocks hang down).
FLANK_ROUGH = 0.45
BELLY_ROUGH = 1.1
HANGING = 2.6

# Textures: the paving's (square), and the body's (across, along). The body's road and verges get BED_SHARE of it.
PAVING_SIZE = 2048
BODY_SIZE = (2048, 1024)
ROUGH_SCALE = 2
BED_SHARE = 0.45


def smoothstep(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    if isinstance(a, tuple):
        return tuple(x + (y - x) * t for x, y in zip(a, b))
    return a + (b - a) * t


def hash01(*ints):
    """A repeatable random number in [0, 1)."""
    h = 2166136261
    for i in ints:
        h = ((h ^ (i & 0xFFFFFFFF)) * 16777619) & 0xFFFFFFFF
    h ^= h >> 13
    h = (h * 1274126177) & 0xFFFFFFFF
    return (h & 0xFFFFFF) / float(0x1000000)


# ---------- Noise that tiles round the body and along the segment ----------


def value_noise(a, y, cell, seed):
    """Smooth noise over the surface, `a` metres round it and `y` along it, in cells about `cell` metres wide."""
    na = max(1, round(CIRCUMFERENCE / cell))
    ny = max(1, round(LENGTH / cell))
    fa = (a + CIRCUMFERENCE / 2) / CIRCUMFERENCE * na
    fy = y / LENGTH * ny
    ia, iy = math.floor(fa), math.floor(fy)
    ta, ty = fa - ia, fy - iy
    ta, ty = ta * ta * (3 - 2 * ta), ty * ty * (3 - 2 * ty)

    def at(i, j):
        return hash01(i % na, j % ny, seed)

    return mix(mix(at(ia, iy), at(ia + 1, iy), ta), mix(at(ia, iy + 1), at(ia + 1, iy + 1), ta), ty)


def fbm(a, y, cell, seed, octaves=4):
    total, amp, norm = 0.0, 1.0, 0.0
    for o in range(octaves):
        total += amp * value_noise(a, y, cell / (2**o), seed + o * 31)
        norm += amp
        amp *= 0.5
    return total / norm


# ---------- Colours (linear) ----------

# The setts' shades: each stone picks one.
SETT_SHADES = (
    (0.27, 0.25, 0.22),
    (0.21, 0.205, 0.195),
    (0.32, 0.27, 0.2),
    (0.17, 0.18, 0.19),
    (0.13, 0.12, 0.105),
    (0.36, 0.34, 0.3),
    (0.24, 0.2, 0.16),
)
STONE = (0.27, 0.25, 0.22)
STONE_COOL = (0.21, 0.205, 0.195)
STONE_WARM = (0.32, 0.27, 0.2)
STONE_PALE = (0.4, 0.38, 0.34)
STONE_DARK = (0.075, 0.07, 0.062)
ROCK = (0.17, 0.155, 0.135)
ROCK_DARK = (0.06, 0.055, 0.05)
EARTH = (0.035, 0.026, 0.016)
MOSS_DARK = (0.03, 0.055, 0.01)
MOSS = (0.085, 0.13, 0.018)
GRASS = (0.16, 0.21, 0.03)


def moss_colour(a, y):
    return mix(mix(MOSS_DARK, MOSS, fbm(a, y, 0.6, 61, 3)), GRASS, smoothstep(0.55, 0.8, fbm(a, y, 1.8, 62, 3)))


# ---------- Placing things on the body ----------


def ring_point(theta, y, r=RADIUS):
    """A point on the body: theta from the top, toward +x first."""
    return Vector((r * math.sin(theta), y, r * math.cos(theta)))


def on_back(a, y, h):
    """A point `a` metres across the back from the spine (along its curve), `y` along, `h` above the road's top."""
    return ring_point(a / RADIUS, y, RADIUS + h)


def rounded_rect(hx, hy, c, nx, ny, corner=2):
    """The outline of a rectangle with rounded corners, half sizes hx by hy, as (x, y) offsets, counter-clockwise.
    Its sides are cut into nx (across) and ny (along) pieces, so the outline can follow the back's curve; outlines with
    the same nx and ny have the same points, so one stone's outlines at different insets can be lofted together."""
    c = max(0.001, min(c, hx * 0.95, hy * 0.95))
    pts = []
    centres = ((hx - c, hy - c), (-(hx - c), hy - c), (-(hx - c), -(hy - c)), (hx - c, -(hy - c)))
    for k, (cx, cy) in enumerate(centres):
        start = k * math.pi / 2
        for i in range(corner + 1):
            t = start + (math.pi / 2) * i / corner
            pts.append((cx + c * math.cos(t), cy + c * math.sin(t)))
        # The straight side after this corner.
        ax, ay = pts[-1]
        nxt = centres[(k + 1) % 4]
        nt = start + math.pi / 2
        bx, by = nxt[0] + c * math.cos(nt), nxt[1] + c * math.sin(nt)
        n = ny if k % 2 == 1 else nx
        for i in range(1, n):
            f = i / n
            pts.append((ax + (bx - ax) * f, ay + (by - ay) * f))
    return pts


def cuts(half, step=0.6):
    """How many pieces to cut a side of this half size into."""
    return max(1, math.ceil(2 * half / step))


class Stones:
    """A bmesh of stones, each lofted through rounded outlines from its top down, with a colour on every corner."""

    def __init__(self):
        self.bm = bmesh.new()
        self.colour = self.bm.loops.layers.float_color.new("colour")
        self.rough = self.bm.loops.layers.float.new("rough")

    def stone(self, a, y, hx, hy, rings, rng, top_colour, side_colour, rough, wobble=0.015):
        """
        A stone centred `a` across and `y` along, half sizes hx by hy. `rings` is a list of (height, inset, corner):
        its outline from the top down. Each outline point is nudged the same way on every ring, so the sides stay
        straight while the stone is not quite square. `top_colour(a, y)` colours its top, `side_colour` its sides.
        """
        nx, ny = cuts(hx), cuts(hy)
        n = len(rounded_rect(hx, hy, 0.1, nx, ny))
        nudge = [(rng.uniform(-wobble, wobble), rng.uniform(-wobble, wobble)) for _ in range(n)]
        tilt_a, tilt_y = rng.uniform(-0.02, 0.02), rng.uniform(-0.02, 0.02)
        loops = []
        for h, inset, c in rings:
            pts = rounded_rect(hx - inset, hy - inset, c, nx, ny)
            ring = []
            for (px, py), (dx, dy) in zip(pts, nudge):
                lift = h + tilt_a * px / hx + tilt_y * py / hy if h > -0.1 else h
                ring.append(self.bm.verts.new(on_back(a + px + dx, y + py + dy, lift)))
            loops.append(ring)
        top_h = rings[0][0]
        centre = self.bm.verts.new(on_back(a, y, top_h + 0.008))
        faces = []
        for i in range(n):
            f = self.bm.faces.new((centre, loops[0][i], loops[0][(i + 1) % n]))
            faces.append((f, True))
        for k in range(len(loops) - 1):
            for i in range(n):
                j = (i + 1) % n
                f = self.bm.faces.new((loops[k][i], loops[k + 1][i], loops[k + 1][j], loops[k][j]))
                faces.append((f, k == 0))
        for f, upper in faces:
            f.smooth = True
            for loop in f.loops:
                p = loop.vert.co
                theta = math.atan2(p.x, p.z)
                pa, py = theta * RADIUS, p.y
                h = math.hypot(p.x, p.z) - RADIUS
                if h > top_h - 0.035:
                    col = top_colour(pa, py)
                else:
                    # Down the side: darker toward the joint, mossy at the foot.
                    col = mix(side_colour, EARTH, smoothstep(top_h - 0.05, top_h - 0.2, h) * 0.6)
                loop[self.colour] = (*col, 1.0)
                loop[self.rough] = rough


    def sett(self, outline, centre, top, shade, rng, half):
        """
        One sett: its outline (2D points across and along the back, counter-clockwise) lofted from a flat top with a
        worn, rounded edge down into the bed. The top and its edge are smooth shaded together, so the edge rounds off
        softly while the middle stays flat; the sides are their own faces, so they do not bend the top's shading.
        Worn paler in the middle, darker at the edge, moss creeping in from the joints (more toward the road's edges,
        where fewer feet pass).
        """
        round_off = rng.uniform(0.01, 0.018)
        tilt_a, tilt_y = rng.uniform(-0.012, 0.012), rng.uniform(-0.012, 0.012)

        def lift(p, h):
            return h + tilt_a * (p[0] - centre[0]) + tilt_y * (p[1] - centre[1])

        def ring(points, h):
            return [self.bm.verts.new(on_back(p[0], p[1], lift(p, h))) for p in points]

        flat = ring([toward(p, centre, round_off + 0.03) for p in outline], top)
        brow = ring([toward(p, centre, round_off * 0.45) for p in outline], top - round_off * 0.25)
        rim = ring(outline, top - round_off)
        side_top = ring(outline, top - round_off)
        bottom = [self.bm.verts.new(on_back(p[0], p[1], -STONE_THICK)) for p in outline]
        middle = self.bm.verts.new(on_back(centre[0], centre[1], lift(centre, top)))
        n = len(outline)
        toward_edge = smoothstep(half * 0.5, half, abs(centre[0]))
        moss_here = smoothstep(0.5, 0.75, fbm(centre[0], centre[1], 1.3, 8) + 0.3 * toward_edge)
        worn = mix(shade, (0.42, 0.4, 0.36), 0.12)
        edge_col = mix(shade, STONE_DARK, 0.2)
        edge_col = mix(edge_col, moss_colour(centre[0], centre[1]), moss_here * 0.8)
        side_col = mix(shade, STONE_DARK, 0.45)

        def paint(face, colours, rough, smooth):
            face.smooth = smooth
            for loop, col in zip(face.loops, colours):
                loop[self.colour] = (*col, 1.0)
                loop[self.rough] = rough

        for i in range(n):
            j = (i + 1) % n
            paint(self.bm.faces.new((middle, flat[i], flat[j])), (worn, shade, shade), 0.86, True)
            paint(self.bm.faces.new((flat[i], brow[i], brow[j], flat[j])), (shade, shade, shade, shade), 0.87, True)
            paint(self.bm.faces.new((brow[i], rim[i], rim[j], brow[j])), (shade, edge_col, edge_col, shade), 0.88, True)
            paint(self.bm.faces.new((side_top[i], bottom[i], bottom[j], side_top[j])), (side_col, EARTH, EARTH, side_col), 0.92, False)


# ---------- The road's setts and kerbs ----------


def wobble(row, a):
    """How far the joint at the start of row `row` strays from straight at `a` across, in metres."""
    i = math.floor(a / 0.35)
    t = a / 0.35 - i
    t = t * t * (3 - 2 * t)
    return 0.03 * (mix(hash01(row, i, 41), hash01(row, i + 1, 41), t) - 0.5) * 2


def toward(p, centre, d):
    """`p` moved `d` metres toward `centre` (2D points)."""
    dx, dy = centre[0] - p[0], centre[1] - p[1]
    n = math.hypot(dx, dy) or 1.0
    return (p[0] + dx / n * d, p[1] + dy / n * d)


def paving(rng):
    stones = Stones()
    half = ROAD * RADIUS
    # Rows whose lengths add up to the segment exactly, so the paving tiles (the first and last joint are the same
    # line, wandering the same way).
    rows = []
    while sum(rows) < LENGTH:
        rows.append(rng.uniform(*ROW_LENGTH))
    rows = [r * LENGTH / sum(rows) for r in rows]
    starts = [sum(rows[:i]) for i in range(len(rows) + 1)]
    n_rows = len(rows)
    count = 0
    for ri in range(n_rows):
        y0, y1 = starts[ri], starts[ri + 1]
        # Where the stones in this row meet: each joint a little slanted (its two ends placed apart).
        edges = [-half]
        while edges[-1] < half - 0.2:
            edges.append(edges[-1] + rng.uniform(*STONE_WIDTH))
        edges[-1] = half
        slant = [(0.0, 0.0)] + [(rng.uniform(-0.04, 0.04), rng.uniform(-0.04, 0.04)) for _ in edges[1:-1]] + [(0.0, 0.0)]
        for si in range(len(edges) - 1):
            a0b, a0t = edges[si] + slant[si][0], edges[si] + slant[si][1]
            a1b, a1t = edges[si + 1] + slant[si + 1][0], edges[si + 1] + slant[si + 1][1]
            corners = [
                (a0b, y0 + wobble(ri, a0b)),
                (a1b, y0 + wobble(ri, a1b)),
                (a1t, y1 + wobble((ri + 1) % n_rows, a1t)),
                (a0t, y1 + wobble((ri + 1) % n_rows, a0t)),
            ]
            centre = (sum(c[0] for c in corners) / 4, sum(c[1] for c in corners) / 4)
            corners = [toward(c, centre, JOINT * 0.71) for c in corners]
            # Knock the corners off: each corner becomes two points along its sides.
            outline = []
            for k in range(4):
                p, prev, nxt = corners[k], corners[k - 1], corners[(k + 1) % 4]
                chip = rng.uniform(*CHIP)
                outline.append(toward(p, prev, chip))
                outline.append(toward(p, nxt, chip))
            shade = SETT_SHADES[int(rng.random() * len(SETT_SHADES))]
            shade = mix(shade, SETT_SHADES[int(rng.random() * len(SETT_SHADES))], rng.random() * 0.3)
            stones.sett(outline, centre, rng.uniform(-0.005, 0.004), shade, rng, half)
            count += 1
    print(f"{count} setts", flush=True)

    # Kerb stones: a row along each edge of the road, rougher, taller, rounder.
    for side in (-1, 1):
        lengths = []
        while sum(lengths) < LENGTH:
            lengths.append(rng.uniform(*KERB_LENGTH))
        lengths = [k * LENGTH / sum(lengths) for k in lengths]
        y0 = 0.0
        for length in lengths:
            a = side * (half + KERB_WIDTH / 2 + 0.05)
            y = y0 + length / 2
            hx, hy = KERB_WIDTH / 2, (length - 0.06) / 2
            h = KERB_HEIGHT * rng.uniform(0.75, 1.15)
            shade = mix(mix(STONE_COOL, STONE, rng.random()), STONE_DARK, 0.2)

            def kerb_colour(pa, py, shade=shade):
                moss = smoothstep(0.45, 0.7, fbm(pa, py, 1.0, 9) + 0.15)
                return mix(shade, moss_colour(pa, py), moss)

            stones.stone(
                a, y, hx, hy,
                [(h, 0.1, 0.12), (h - 0.05, 0.03, 0.14), (h - 0.14, 0.0, 0.14), (-0.3, 0.0, 0.14)],
                rng, kerb_colour, mix(shade, STONE_DARK, 0.4), 0.9, wobble=0.04,
            )
            y0 += length
    stones.bm.normal_update()
    return stones.bm


# ---------- The body under the road ----------


def body_radius(theta, y):
    """How far the body's surface is from the centre line at a point, and what it is there."""
    a = theta * RADIUS
    side = abs(theta)
    if side <= ROAD + math.radians(4):
        return RADIUS - BED, "bed"
    if side <= VERGE:
        # The verge: a lumpy bank of moss and grass, rising to meet the kerb.
        lump = fbm(a, y, 0.7, 21, 3)
        rise = 1.0 - smoothstep(ROAD, VERGE, side)
        return RADIUS - BED + 0.05 + 0.18 * lump * (0.4 + 0.6 * rise), "verge"
    # Rock: broken and uneven down the flanks, rougher underneath, with rocks hanging from the belly.
    down = smoothstep(VERGE, math.pi, side)
    rough = mix(FLANK_ROUGH, BELLY_ROUGH, down)
    r = RADIUS + rough * (fbm(a, y, 3.0, 22) - 0.5) * 2
    # A ledge where the verge breaks off into rock.
    r -= 0.35 * smoothstep(VERGE, VERGE + math.radians(10), side)
    belly = smoothstep(math.radians(120), math.radians(160), side)
    hang = max(0.0, fbm(a, y, 4.5, 23) - 0.52) / 0.48
    r += HANGING * belly * hang * hang
    return r, "rock"


def u_of(theta):
    """The body texture's u round the body (0 and 1 under the belly): the bed and verges get BED_SHARE of it."""
    half = BED_SHARE / 2
    if abs(theta) <= VERGE:
        return 0.5 + theta / VERGE * half
    rest = (abs(theta) - VERGE) / (math.pi - VERGE)
    return 0.5 + math.copysign(half + rest * (0.5 - half), theta)


def body(rings=RINGS, colours=True):
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    colour = bm.loops.layers.float_color.new("colour")
    rough = bm.loops.layers.float.new("rough")
    # A column of vertices at exactly ±VERGE, so the texture's split (u_of) falls on an edge.
    thetas = []
    for i in range(SIDES + 1):
        thetas.append((i / SIDES - 0.5) * 2 * math.pi)
    # Pull the nearest columns onto ±VERGE.
    for sgn in (-1, 1):
        best = min(range(len(thetas)), key=lambda i: abs(thetas[i] - sgn * VERGE))
        thetas[best] = sgn * VERGE
    grid, kinds = [], []
    for j in range(rings + 1):
        y = LENGTH * j / rings
        row, krow = [], []
        for theta in thetas:
            r, kind = body_radius(theta, y)
            row.append(bm.verts.new(ring_point(theta, y, r)))
            krow.append(kind)
        grid.append(row)
        kinds.append(krow)
    us = [u_of(t) for t in thetas]
    for j in range(rings):
        for i in range(len(thetas) - 1):
            f = bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
            for loop, (ii, jj) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                loop[uv].uv = (us[ii], jj / rings)
            face_kinds = {kinds[j][i], kinds[j][i + 1], kinds[j + 1][i], kinds[j + 1][i + 1]}
            f.smooth = "rock" not in face_kinds
    bm.normal_update()
    if not colours:
        return bm
    for f in bm.faces:
        c = f.calc_center_median()
        theta = math.atan2(c.x, c.z)
        a, y = theta * RADIUS, c.y
        side = abs(theta)
        if f.smooth and side <= ROAD + math.radians(4):
            # The bed: earth and moss, seen in the joints.
            # Earth, grit and moss, not much darker than the stones, so the joints do not outline every one.
            col = mix(mix(EARTH, STONE_COOL, 0.45), moss_colour(a, y), smoothstep(0.35, 0.65, fbm(a, y, 0.8, 31)))
            rgh = 0.97
        elif f.smooth:
            col = moss_colour(a, y)
            rgh = 0.97
        else:
            # Rock: each broken face its own shade; moss on faces that look up at the sky, dark underneath.
            up = f.normal.z
            col = mix(ROCK, STONE_WARM, smoothstep(0.5, 0.85, fbm(a, y, 2.5, 32)) * 0.6)
            col = mix(col, STONE_COOL, hash01(f.index, 3) * 0.5)
            col = mix(col, ROCK_DARK, smoothstep(0.0, -0.8, up) * 0.6 + smoothstep(0.6, 0.85, fbm(a, y, 1.2, 33)) * 0.3)
            moss = smoothstep(0.45, 0.8, up) * smoothstep(0.35, 0.6, fbm(a, y, 1.5, 34))
            col = mix(col, moss_colour(a, y), moss)
            rgh = mix(0.9, 0.97, moss)
        for loop in f.loops:
            loop[colour] = (*col, 1.0)
            loop[rough] = rgh
    return bm


def strip():
    """
    The far road: a flat strip across the top of the back, over the paving and its kerbs, at the stones' height. The
    paving is baked onto it (see main), so from a distance it looks the same for a few hundred triangles.
    """
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    half = ROAD * RADIUS + KERB_WIDTH + 0.15
    grid = []
    for j in range(STRIP_ALONG + 1):
        y = LENGTH * j / STRIP_ALONG
        grid.append([bm.verts.new(on_back(-half + 2 * half * i / STRIP_ACROSS, y, 0.0)) for i in range(STRIP_ACROSS + 1)])
    for j in range(STRIP_ALONG):
        for i in range(STRIP_ACROSS):
            f = bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
            f.smooth = True
            for loop, (ii, jj) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                loop[uv].uv = (ii / STRIP_ACROSS, jj / STRIP_ALONG)
    bm.normal_update()
    return bm


# ---------- Materials and baking ----------


def baking_material(name, bump, grain_scale=6.0, grain_range=(0.82, 1.15)):
    """
    The look before baking: the stored colours and roughness, a grain over the colour (`grain_scale` cells a metre,
    darkening and lightening it over `grain_range`), and a bump of that grain and of pitting.
    """
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    links.new(bsdf.outputs[0], out.inputs[0])
    coord = nodes.new("ShaderNodeTexCoord")

    col = nodes.new("ShaderNodeAttribute")
    col.attribute_name = "colour"
    grain = nodes.new("ShaderNodeTexNoise")
    grain.inputs["Scale"].default_value = grain_scale
    grain.inputs["Detail"].default_value = 10.0
    links.new(coord.outputs["Object"], grain.inputs["Vector"])
    grain_amount = nodes.new("ShaderNodeMapRange")
    links.new(grain.outputs["Fac"], grain_amount.inputs["Value"])
    grain_amount.inputs["From Min"].default_value = 0.3
    grain_amount.inputs["From Max"].default_value = 0.7
    grain_amount.inputs["To Min"].default_value = grain_range[0]
    grain_amount.inputs["To Max"].default_value = grain_range[1]
    tint = nodes.new("ShaderNodeVectorMath")
    tint.operation = "SCALE"
    links.new(col.outputs["Color"], tint.inputs[0])
    links.new(grain_amount.outputs[0], tint.inputs["Scale"])
    links.new(tint.outputs[0], bsdf.inputs["Base Color"])

    rough = nodes.new("ShaderNodeAttribute")
    rough.attribute_name = "rough"
    links.new(rough.outputs["Fac"], bsdf.inputs["Roughness"])

    # Relief: pitted, chipped stone.
    pits = nodes.new("ShaderNodeTexVoronoi")
    pits.inputs["Scale"].default_value = grain_scale * 1.5
    links.new(coord.outputs["Object"], pits.inputs["Vector"])
    relief = nodes.new("ShaderNodeMath")
    relief.operation = "MULTIPLY_ADD"
    links.new(grain.outputs["Fac"], relief.inputs[0])
    relief.inputs[1].default_value = 1.0
    links.new(pits.outputs["Distance"], relief.inputs[2])
    b = nodes.new("ShaderNodeBump")
    b.inputs["Strength"].default_value = bump
    b.inputs["Distance"].default_value = 0.05
    links.new(relief.outputs[0], b.inputs["Height"])
    links.new(b.outputs[0], bsdf.inputs["Normal"])
    bsdf.inputs["Metallic"].default_value = 0.0
    return mat


def to_object(bm, name):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def select_only(obj):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def smart_unwrap(obj):
    select_only(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.003)
    bpy.ops.object.mode_set(mode="OBJECT")


def bake(obj, mat, size, prefix, sources=()):
    """
    Bake a look into images (colour, roughness, normals) in the object's own UVs, and use those. The look is the
    object's own material, or, given `sources`, those objects' as seen from the object's surface.
    """
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 2
    nodes = mat.node_tree.nodes
    select_only(obj)
    for o in sources:
        o.select_set(True)
    bake_from = {"use_selected_to_active": True, "cage_extrusion": 0.45, "max_ray_distance": 0.9} if sources else {}
    images = {}

    def run(kind, name, px, non_color, **kw):
        img = bpy.data.images.new(f"{prefix}_{name}", px[0], px[1])
        if non_color:
            img.colorspace_settings.name = "Non-Color"
        node = nodes.new("ShaderNodeTexImage")
        node.image = img
        nodes.active = node
        node.select = True
        bpy.ops.object.bake(type=kind, margin=8, use_clear=True, **bake_from, **kw)
        img.pack()
        nodes.remove(node)
        images[name] = img
        print("baked", img.name, flush=True)

    run("DIFFUSE", "base_color", size, False, pass_filter={"COLOR"})
    run("ROUGHNESS", "roughness", (size[0] // ROUGH_SCALE, size[1] // ROUGH_SCALE), True)
    run("NORMAL", "normal", size, True, normal_space="TANGENT")

    nodes.clear()
    links = mat.node_tree.links
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    links.new(bsdf.outputs[0], out.inputs[0])

    def tex(name):
        t = nodes.new("ShaderNodeTexImage")
        t.image = images[name]
        return t

    links.new(tex("base_color").outputs[0], bsdf.inputs["Base Color"])
    links.new(tex("roughness").outputs[0], bsdf.inputs["Roughness"])
    nmap = nodes.new("ShaderNodeNormalMap")
    links.new(tex("normal").outputs[0], nmap.inputs["Color"])
    links.new(nmap.outputs[0], bsdf.inputs["Normal"])
    bsdf.inputs["Metallic"].default_value = 0.0
    # The colours are in the textures now: the export must not carry them as vertex colours too.
    for attr in ("colour", "rough"):
        if attr in obj.data.attributes:
            obj.data.attributes.remove(obj.data.attributes[attr])


def triangles(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def preview(objs, path):
    """A few segments in a row, seen from where the runner stands, in a low sun."""
    scene = bpy.context.scene
    for k in (1, 2, 3):
        for o in objs:
            c = bpy.data.objects.new(f"{o.name}_{k}", o.data)
            bpy.context.collection.objects.link(c)
            c.location.y = k * LENGTH
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.5, 0.45, 0.6, 1)
    scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.6
    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy = 3.5
    sun.color = (1.0, 0.75, 0.5)
    sun_obj = bpy.data.objects.new("sun", sun)
    bpy.context.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = (math.radians(60), 0, math.radians(-150))
    cam = bpy.data.cameras.new("cam")
    cam.lens = 18
    cam_obj = bpy.data.objects.new("cam", cam)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = (0.4, 1.0, RADIUS + 1.7)
    cam_obj.rotation_euler = (math.radians(80), 0, 0)
    scene.camera = cam_obj
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("rendered", path, flush=True)


def main():
    args = sys.argv[sys.argv.index("--") + 1 :]
    out_path = args[0]
    rng = random.Random(11)

    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()

    print("laying the paving…", flush=True)
    stones = to_object(paving(rng), "serpent_paving")
    print("building the body…", flush=True)
    rock = to_object(body(), "serpent_body")

    # The setts: a fine, gentle grain; their look is in their own shapes and shades.
    paving_mat = baking_material("serpent_paving", 0.12, 22.0, (0.93, 1.06))
    stones.data.materials.append(paving_mat)
    smart_unwrap(stones)
    bake(stones, paving_mat, (PAVING_SIZE, PAVING_SIZE), "paving")

    body_mat = baking_material("serpent_body", 0.6)
    rock.data.materials.append(body_mat)
    bake(rock, body_mat, BODY_SIZE, "body")

    rock["length"] = LENGTH
    rock["radius"] = RADIUS
    print(f"near: paving {triangles(stones)} triangles, body {triangles(rock)} triangles", flush=True)

    # The far version: the road a flat strip with the paving (and the bed in its joints) baked onto it, and the body
    # with fewer rings along it, on the same texture.
    print("baking the far road…", flush=True)
    road = to_object(strip(), "serpent_paving_far")
    road_mat = bpy.data.materials.new("serpent_paving_far")
    road_mat.use_nodes = True
    road.data.materials.append(road_mat)
    bake(road, road_mat, (STRIP_SIZE, STRIP_SIZE), "paving_far", sources=(stones, rock))
    far_rock = to_object(body(FAR_RINGS, colours=False), "serpent_body_far")
    far_rock.data.materials.append(body_mat)
    print(f"far: road {triangles(road)} triangles, body {triangles(far_rock)} triangles", flush=True)

    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in (stones, rock, road, far_rock):
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_extras=True,
        export_image_format="JPEG",
        export_apply=False,
    )
    print("exported", out_path, flush=True)
    if len(args) > 1:
        preview([stones, rock], args[1])


main()
