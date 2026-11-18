"""Builds the obstacles on the serpent's back in Blender, as one GLB: parts of the statue itself.

- rib_ring: a rib carved in the statue itself, round the whole body, wide and thick enough to be a wall to the runner.
  Its front face (the one the runner sees) is laid with small worn stones like the road's setts, set in a dark core
  under a lip; the rest is a band of hewn stones with grooves between them. It rests on the belly underneath and
  arches over the road on top, high enough to slide under and too low to run under. An iron clamp holds it
  underneath, where it crosses a stub of the iron spine (seen only from below).
- gap_edge_near, gap_edge_far: the two broken faces of a gap in the body, a stretch GAP_LENGTH long where the statue
  has broken away and the player must jump. The game cuts the body away there (its shader); these fill the cut. Each
  one's outline is the body's own cross-section at that point (serpent.py's body_radius, on its own columns), with
  the road's setts and kerbs on top, so it meets the body without a seam; inside the outline, fresh broken rock bulges
  out into the gap, and a few broken setts lie on the lip, so the road does not end in a straight line. The near edge
  is where the body breaks off (its face looks toward the head), the far edge where it starts again.

- gap_iron: the statue's iron spine where it crosses a gap: one thin old bar of wrought iron running from inside the
  near face to inside the far one, the only thing joining the two halves, each end gripped by a riveted collar on the
  rock. It hangs IRON_Z above the body's centre line (well below the road). It is scenery: the player cannot land on
  it (the game steers a falling eye round it, Runner.keepInGap).

The stone is coloured on its corners here (shades, moss on what faces the sky, darker in the joints and underneath)
and baked with a fine grain and relief into textures (stone_bake.py), as the body is (serpent.py), so it matches.

Run it headless:

    blender -b --factory-startup --python tools/blender/obstacles.py -- public/models/obstacles.glb

Blender's axes: x right, y toward the head (the way the player runs), z up; each obstacle's origin is on the body's
centre line, so the game stands it at a point on the serpent's path the way the body is placed. The road's top is
RADIUS above the centre line, as in serpent.py.
"""

import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import serpent  # noqa: E402
from stone_bake import bake, baking_material, smart_unwrap  # noqa: E402

RADIUS = serpent.RADIUS

# A gap's length, in metres (must match OBSTACLE_GAP_LENGTH in the game). Gaps start where two segments meet, and
# this is a whole number of the near and far bodies' rings, so both cut faces fall exactly on a ring of the body.
GAP_LENGTH = 4.0
assert abs(GAP_LENGTH / (serpent.LENGTH / serpent.RINGS) - round(GAP_LENGTH / (serpent.LENGTH / serpent.RINGS))) < 1e-6
assert abs(GAP_LENGTH / (serpent.LENGTH / serpent.FAR_RINGS) - round(GAP_LENGTH / (serpent.LENGTH / serpent.FAR_RINGS))) < 1e-6
# How far the broken rock bulges out into the gap, at most, in metres.
BULGE = 0.4

# The ring: the gap under its crown over the road, its thickness (out from the body) and its width (along it).
RING_CLEARANCE = 1.2
RING_THICK = 1.0
RING_WIDTH = 1.5
# How far the ring's centre sits above the body's centre line, so it rests on the belly and arches over the road.
RING_LIFT = 0.45
# The rib is built of this many cut stones round it, with a groove between each of this width and depth (metres), and
# chipped at the grooves up to CHIP_DEPTH deep.
RING_BLOCKS = 24
JOINT_WIDTH = 0.05
JOINT_DEPTH = 0.055
CHIP_DEPTH = 0.09
TEXTURE_SIZE = 1024
# The ring's front stones are baked larger, as fine as the road's.
SETT_TEXTURE_SIZE = 1536

# The iron spine across a gap (must match IRON_* in constants/obstacles.ts): its height above the body's centre line,
# and the bar's half width and half height. How far it runs into the rock at each end.
IRON_Z = 0.5
IRON_HALF_WIDTH = 0.17
IRON_HALF_HEIGHT = 0.13
IRON_BURY = 1.0
# The collars gripping the bar at the faces: how far out from the bar they stand, and how long they are.
COLLAR_OUT = 0.09
COLLAR_LENGTH = 0.6
IRON = (0.05, 0.045, 0.042)
RUST = (0.17, 0.085, 0.05)

SHADES = (
    (0.27, 0.25, 0.22),
    (0.21, 0.205, 0.195),
    (0.31, 0.265, 0.2),
    (0.18, 0.185, 0.19),
    (0.24, 0.2, 0.16),
)
STONE_DARK = (0.08, 0.075, 0.065)
MOSS = (0.075, 0.12, 0.02)
GRASS = (0.15, 0.2, 0.03)


def mix(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def smoothstep(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def section(hw, ht, corner, per_corner=3):
    """A rounded rectangle, half sizes hw (along the run) by ht (out from the body), as (y, r) offsets."""
    corner = min(corner, hw * 0.9, ht * 0.9)
    pts = []
    for cx, cy, start in ((hw - corner, ht - corner, 0), (-(hw - corner), ht - corner, 1),
                          (-(hw - corner), -(ht - corner), 2), (hw - corner, -(ht - corner), 3)):
        for i in range(per_corner + 1):
            a = (start + i / per_corner) * math.pi / 2
            pts.append((cx + corner * math.cos(a), cy + corner * math.sin(a)))
    return pts


def worn(p, amount, seed, scale=3.0):
    """Nudge a point by noise, so the stone looks worn and chipped rather than machined."""
    off = Vector((seed * 7.1, seed * 3.3, seed * 5.7))
    q = p * scale + off
    return p + Vector((noise.noise(q), noise.noise(q + Vector((19, 0, 0))), noise.noise(q + Vector((0, 23, 0))))) * amount


def rib_top(dy):
    """How far out from the rib's mid line its outer surface stands at `dy` along the body: nearly flat, a shallow
    dome."""
    hw, t = RING_WIDTH / 2, RING_THICK / 2
    edge = 0.8 * t
    a = abs(dy) / hw
    return edge + (t - edge) * (1 - a ** 2.2) ** 0.5


def rib_profile():
    """The rib's cross-section as (dy, dr) offsets (along the body, out from the ring's mid line), going round it."""
    hw, t = RING_WIDTH / 2, RING_THICK / 2
    pts = []
    # Underside, flat, with its corners eased.
    for i in range(7):
        pts.append((-hw + FACE_RECESS + (2 * hw - FACE_RECESS - 0.04) * i / 6, -t))
    # Up the right flank in several points (so the hewn surface has geometry to roughen), then back across the top:
    # nearly flat, with a shallow dome, and down the left flank.
    flank = rib_top(hw) - 0.08
    low = -t + 0.04
    up = [low + (flank - low) * i / 3 for i in range(4)]
    pts += [(hw, r) for r in up]
    steps = 16
    for k in range(steps + 1):
        dy = hw - 2 * hw * k / steps
        pts.append((dy, rib_top(dy)))
    # The front flank sits FACE_RECESS back from the lip above it: the stones of the front face are laid in it.
    pts += [(-hw + FACE_RECESS, r) for r in reversed(up)]
    return pts


def strap(bm, phi_mid, arc, rng_seed):
    """An iron strap clamped round the rib at angle phi_mid (from the crown), `arc` metres long, with rivet heads."""
    hw, t = RING_WIDTH / 2, RING_THICK / 2
    inner = RADIUS + RING_CLEARANCE - RING_LIFT
    mid = inner + t
    centre = Vector((0, 0, RING_LIFT))
    rings = []
    for i in range(4):
        phi = phi_mid + (i / 3 - 0.5) * arc / mid
        out = Vector((math.sin(phi), 0, math.cos(phi)))
        ring = []
        for dx, dz in section(hw + 0.08, t + 0.08, 0.05):
            ring.append(bm.verts.new(worn(centre + out * (mid + dz) + Vector((0, dx, 0)), 0.004, rng_seed)))
        rings.append(ring)
    n = len(rings[0])
    for a in range(3):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((rings[a][i], rings[a][j], rings[a + 1][j], rings[a + 1][i]))
    for end, flip in ((rings[0], True), (rings[-1], False)):
        mid_v = bm.verts.new(sum((v.co for v in end), Vector()) / n)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((mid_v, end[j], end[i]) if flip else (mid_v, end[i], end[j]))
    # Rivet heads on the crown of the strap.
    for dy in (-hw * 0.55, 0.0, hw * 0.55):
        for dphi in (-0.3, 0.3):
            phi = phi_mid + dphi * arc / mid
            out = Vector((math.sin(phi), 0, math.cos(phi)))
            made = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.045)
            for v in made["verts"]:
                v.co = v.co * 0.9 + centre + out * (mid + t + 0.08) + Vector((0, dy, 0))


# The ring's front face is laid with small stones like the road's (serpent.py's setts): rows of them, the stones
# between SETT_WIDTH long along the arch, the face between the rim's lip and the foot split into SETT_ROWS rows. They
# are set in a core FACE_RECESS (metres) behind the lip, and cover the arch FACE_SPAN radians either side of its crown
# (the underside is not seen from the road).
FACE_RECESS = 0.07
SETT_WIDTH = (0.4, 0.75)
SETT_ROWS = 2
SETT_THICK = 0.16
SETT_JOINT = 0.03
SETT_CHIP = (0.01, 0.06)
FACE_SPAN = 2.2


def front_setts(rng):
    """The ring's front face laid with small worn stones, each chipped at the corners, with a rounded edge: its own
    object, so it gets a texture of its own as fine as the road's."""
    bm = bmesh.new()
    colour = bm.loops.layers.float_color.new("colour")
    rough = bm.loops.layers.float.new("rough")
    hw, t = RING_WIDTH / 2, RING_THICK / 2
    inner = RADIUS + RING_CLEARANCE - RING_LIFT
    mid = inner + t
    centre = Vector((0, 0, RING_LIFT))
    flank = rib_top(hw) - 0.08
    v_lo, v_hi = -t + 0.04 + 0.02, flank - 0.02
    heights = [(v_hi - v_lo) / SETT_ROWS] * SETT_ROWS

    def at(u, v, h):
        # u along the arch (metres at the mid line), v out from the mid line across the face, h out of the face.
        phi = u / mid
        return centre + Vector((math.sin(phi), 0, math.cos(phi))) * (mid + v) + Vector((0, -hw + 0.0 - h, 0))

    def paint(face, cols, r, smooth):
        face.smooth = smooth
        for loop, col in zip(face.loops, cols):
            loop[colour] = (*col, 1.0)
            loop[rough] = r

    count = 0
    v0 = v_lo
    for row in range(SETT_ROWS):
        v1 = v0 + heights[row]
        u = -FACE_SPAN * mid - rng.uniform(0, SETT_WIDTH[1])
        while u < FACE_SPAN * mid:
            w = rng.uniform(*SETT_WIDTH)
            corners = [(u, v0), (u + w, v0), (u + w, v1), (u, v1)]
            c = (u + w / 2, (v0 + v1) / 2)
            corners = [serpent.toward(p, c, SETT_JOINT * 0.71) for p in corners]
            outline = []
            for k in range(4):
                p, prev, nxt = corners[k], corners[k - 1], corners[(k + 1) % 4]
                chip = rng.uniform(*SETT_CHIP)
                outline.append(serpent.toward(p, prev, chip))
                outline.append(serpent.toward(p, nxt, chip))
            u += w
            if abs(c[0]) > FACE_SPAN * mid:
                continue
            count += 1
            top = -0.02 + rng.uniform(-0.008, 0.006)
            round_off = rng.uniform(0.01, 0.018)
            tilt_u, tilt_v = rng.uniform(-0.012, 0.012), rng.uniform(-0.012, 0.012)

            def ring(points, h):
                return [bm.verts.new(at(p[0], p[1], h + tilt_u * (p[0] - c[0]) + tilt_v * (p[1] - c[1]))) for p in points]

            flat = ring([serpent.toward(p, c, round_off + 0.03) for p in outline], top)
            rim = ring(outline, top - round_off)
            bottom = [bm.verts.new(at(p[0], p[1], -SETT_THICK)) for p in outline]
            middle = bm.verts.new(at(c[0], c[1], top))
            base = bm.verts.new(at(c[0], c[1], -SETT_THICK))
            shade = serpent.SETT_SHADES[int(rng.random() * len(serpent.SETT_SHADES))]
            shade = mix(shade, serpent.SETT_SHADES[int(rng.random() * len(serpent.SETT_SHADES))], rng.random() * 0.3)
            moss_here = smoothstep(0.5, 0.75, serpent.fbm(c[0], c[1] * 3.0, 1.3, 8) + 0.15)
            worn_col = mix(shade, (0.42, 0.4, 0.36), 0.12)
            edge_col = mix(mix(shade, serpent.STONE_DARK, 0.2), serpent.moss_colour(c[0], c[1] * 3.0), moss_here * 0.8)
            side_col = mix(shade, serpent.STONE_DARK, 0.45)
            n = len(outline)
            for i in range(n):
                j = (i + 1) % n
                paint(bm.faces.new((middle, flat[i], flat[j])), (worn_col, shade, shade), 0.86, True)
                paint(bm.faces.new((flat[i], rim[i], rim[j], flat[j])), (shade, edge_col, edge_col, shade), 0.88, True)
                paint(bm.faces.new((rim[i], bottom[i], bottom[j], rim[j])), (side_col, serpent.EARTH, serpent.EARTH, side_col), 0.92, False)
                paint(bm.faces.new((base, bottom[j], bottom[i])), (serpent.EARTH,) * 3, 0.95, False)
        v0 = v1
    print(count, "ring setts", flush=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("rib_setts")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("rib_setts", mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def rib_ring(rng):
    """The rib: a band of hewn stones with grooves between them, its front face laid with small stones (front_setts)."""
    bm = bmesh.new()
    colour = bm.loops.layers.float_color.new("colour")
    rough = bm.loops.layers.float.new("rough")
    inner = RADIUS + RING_CLEARANCE - RING_LIFT
    mid = inner + RING_THICK / 2
    centre = Vector((0, 0, RING_LIFT))
    profile = rib_profile()
    t = RING_THICK / 2
    # The section's middle, which "inward" points to (a joint, or a chip, bites toward it).
    mid_dr = (-t + 0.8 * t) / 2
    # Cut stones side by side round the ring, a groove between each. Each stone is made of rings of the section at
    # these fractions of its length: the groove (inset JOINT_DEPTH), its lip, the face, and the lip at the far end.
    span = 2 * math.pi / RING_BLOCKS
    lip = JOINT_WIDTH / mid / span
    marks = [0.0, lip] + [i / 6 for i in range(1, 6)] + [1.0 - lip]
    steps = RING_BLOCKS * len(marks)
    rings = []
    for k in range(RING_BLOCKS):
        # This stone: a little proud or sunk, and a little domed, as hand-cut stones are.
        level = rng.uniform(-0.012, 0.012)
        for m, x in enumerate(marks):
            phi = (k + x) * span
            out = Vector((math.sin(phi), 0, math.cos(phi)))
            if m == 0:
                inset = JOINT_DEPTH
            else:
                inset = level - 0.012 * math.sin(math.pi * x)
            ring = []
            for dy, dr in profile:
                # Chipped where a stone meets the next, more on its edges.
                chip = 0.0
                if m in (1, len(marks) - 1):
                    q = Vector((phi * 7.0, dy * 9.0, dr * 9.0 + k))
                    chip = max(0.0, noise.noise(q)) * CHIP_DEPTH
                inward = Vector((dy, dr - mid_dr))
                inward.normalize()
                d = inset + chip
                p = centre + out * (mid + dr - inward.y * d) + Vector((0, dy - inward.x * d, 0))
                # Hewn: a fine unevenness, and a broader swell.
                ring.append(bm.verts.new(worn(worn(p, 0.012, 11, 9.0), 0.012, 13)))
            rings.append(ring)
    n = len(profile)
    for a in range(steps):
        b = (a + 1) % steps
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((rings[a][i], rings[a][j], rings[b][j], rings[b][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.faces.ensure_lookup_table()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.faces.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    stone = len(bm.faces)
    # Iron: a clamp underneath where the rib crosses the statue's iron spine,
    # with a stub of that spine (it shows only from below).
    for phi in (math.pi,):
        strap(bm, phi, 0.5, 5)
    ring_bottom = RING_LIFT - (mid + RING_THICK / 2 + 0.08 + IRON_HALF_HEIGHT + 0.02)
    sweep(bm, [-2.5 + 5.0 * i / 8 for i in range(9)], IRON_HALF_WIDTH, IRON_HALF_HEIGHT, 0.04, ring_bottom, 3, 0.006)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    bm.faces.ensure_lookup_table()
    for f in bm.faces:
        f.smooth = True
        c = f.calc_center_median()
        up = f.normal.z
        if f.index >= stone:
            patch = smoothstep(0.45, 0.75, noise.noise(Vector((c.x * 4, c.y * 1.3, c.z * 4))) * 0.5 + 0.5)
            rust = min(0.5, patch * 0.4 + smoothstep(0.0, 0.8, up) * 0.15)
            col, r = mix(IRON, RUST, rust), 0.62 + 0.3 * rust
        else:
            # Old cut stone: each stone its own shade, darker and mossier in the grooves, darker underneath, moss on what
            # faces the sky.
            phi = math.atan2(c.x, c.z - RING_LIFT) % (2 * math.pi)
            k = int(phi / span) % RING_BLOCKS
            x = phi / span - int(phi / span)
            brng = random.Random(k * 31 + 7)
            col = mix(SHADES[int(brng.random() * len(SHADES))], SHADES[int(brng.random() * len(SHADES))], brng.random())
            col = mix(col, SHADES[2], smoothstep(0.55, 0.8, noise.noise(c * 1.3 + Vector((9, 0, 0))) * 0.5 + 0.5) * 0.4)
            # Stained where water ran and soaked in.
            col = mix(col, STONE_DARK, smoothstep(0.55, 0.8, noise.noise(Vector((c.x * 0.6, c.y * 0.3, c.z * 0.6)) + Vector((4, 2, 0))) * 0.5 + 0.5) * 0.35)
            at_joint = smoothstep(0.1, 0.0, min(x, 1.0 - x))
            col = mix(col, STONE_DARK, at_joint * 0.6 + smoothstep(0.2, -0.9, up) * 0.5)
            moss = smoothstep(0.3, 0.8, up) * smoothstep(0.4, 0.68, noise.noise(c * 1.1) * 0.5 + 0.5)
            moss = max(moss, at_joint * smoothstep(-0.2, 0.6, up) * 0.6)
            col = mix(col, mix(MOSS, GRASS, smoothstep(0.55, 0.8, noise.noise(c * 2.7) * 0.5 + 0.5)), moss)
            if f.normal.y < -0.6:
                col = mix(serpent.EARTH, STONE_DARK, 0.5)  # the dark core the front stones are laid in
            r = 0.86 + 0.1 * moss
        for loop in f.loops:
            loop[colour] = (*col, 1.0)
            loop[rough] = r
    mesh = bpy.data.meshes.new("rib_ring")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("rib_ring", mesh)
    bpy.context.collection.objects.link(obj)
    return obj


FRESH = (0.3, 0.285, 0.26)


def gap_edge(name, y_cut, facing, rng):
    """
    One broken face of a gap: the body's cross-section at `y_cut` along a segment, filled with broken rock bulging
    out `facing` (+1 toward the head, -1 toward the tail), placed with its cut at y = 0.
    """
    bm = bmesh.new()
    colour = bm.loops.layers.float_color.new("colour")
    rough = bm.loops.layers.float.new("rough")
    top_edge = serpent.ROAD + math.radians(6)
    # The outline: the body's own columns where it meets the body's surface, finer across the road, raised there to
    # the setts' tops and the kerbs'.
    thetas = [t for t in serpent.body_thetas()[:-1] if abs(t) > top_edge]
    steps = 60
    thetas += [-top_edge + 2 * top_edge * i / steps for i in range(steps + 1)]
    thetas.sort()
    kerb_mid = serpent.ROAD + (serpent.KERB_WIDTH / 2 + 0.05) / RADIUS
    kerb_half = serpent.KERB_WIDTH / 2 / RADIUS

    def outline_r(theta):
        r, _ = serpent.body_radius(theta, y_cut)
        if abs(theta) <= serpent.ROAD:
            r = max(r, RADIUS + 0.01)
        elif abs(abs(theta) - kerb_mid) < kerb_half:
            r = max(r, RADIUS + serpent.KERB_HEIGHT * (1 - (abs(abs(theta) - kerb_mid) / kerb_half) ** 4))
        return r

    fractions = (1.0, 0.9, 0.75, 0.55, 0.32, 0.1)
    rings = []
    for f in fractions:
        ring = []
        for theta in thetas:
            r = outline_r(theta) * f
            # Rock broken out of the face: none at the outline (it meets the body), more toward the middle.
            depth = 0.0 if f == 1.0 else BULGE * (0.35 + 0.65 * (noise.noise(Vector((theta * 3.1, f * 4.0, y_cut))) * 0.5 + 0.5))
            depth *= smoothstep(1.0, 0.85, f)
            ring.append(bm.verts.new(Vector((r * math.sin(theta), facing * depth, r * math.cos(theta)))))
        rings.append(ring)
    n = len(thetas)
    faces = []
    for k in range(len(rings) - 1):
        for i in range(n):
            j = (i + 1) % n
            quad = (rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i])
            faces.append(bm.faces.new(quad if facing > 0 else tuple(reversed(quad))))
    middle = bm.verts.new(Vector((0, facing * BULGE * 0.6, 0.4)))
    for i in range(n):
        j = (i + 1) % n
        tri = (rings[-1][i], rings[-1][j], middle)
        faces.append(bm.faces.new(tri if facing > 0 else tuple(reversed(tri))))
    # Broken setts on the lip, some hanging over the edge.
    for _ in range(9):
        theta = rng.uniform(-serpent.ROAD * 0.95, serpent.ROAD * 0.95)
        size = rng.uniform(0.18, 0.34)
        p = Vector((RADIUS * math.sin(theta), facing * rng.uniform(-0.05, 0.25), RADIUS * math.cos(theta) + size * 0.2))
        made = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=size)
        stretch = Vector((rng.uniform(0.9, 1.3), rng.uniform(0.8, 1.2), 0.55))
        # Broken flat on a few sides, like the stones in the author's other game (Unwielded): whatever sticks out past a plane is
        # pushed back onto it.
        cuts = [Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-0.3, 1))).normalized() for _ in range(3)]
        for v in made["verts"]:
            v.co = Vector((v.co.x * stretch.x, v.co.y * stretch.y, v.co.z * stretch.z))
        for d in cuts:
            cut = max(v.co.dot(d) for v in made["verts"]) * rng.uniform(0.55, 0.8)
            for v in made["verts"]:
                over = v.co.dot(d) - cut
                if over > 0:
                    v.co -= d * over
        for v in made["verts"]:
            v.co += p
    bm.normal_update()
    for f in bm.faces:
        f.smooth = False
        c = f.calc_center_median()
        out = Vector((c.x, 0, c.z)).normalized()
        up = f.normal.dot(out)
        shade = mix(FRESH, SHADES[int(rng.random() * len(SHADES))], 0.5)
        col = mix(shade, STONE_DARK, smoothstep(0.1, -0.9, f.normal.z) * 0.5 + rng.random() * 0.15)
        # Moss only where the old surface was (the lip), not on the fresh break.
        lip = smoothstep(RADIUS - 0.4, RADIUS, c.length) * smoothstep(0.3, 0.9, up)
        col = mix(col, MOSS, lip * 0.7)
        for loop in f.loops:
            loop[colour] = (*col, 1.0)
            loop[rough] = 0.9
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def sweep(bm, ys, half_w, half_h, corner, z, seed, wear):
    """A bar of rounded-rectangle section along y, at height z over the centre line, with closed ends."""
    rings = []
    for y in ys:
        ring = []
        for dx, dz in section(half_w, half_h, corner):
            p = Vector((dx, y, z + dz))
            ring.append(bm.verts.new(worn(p, wear, seed) if wear else p))
        rings.append(ring)
    n = len(rings[0])
    for a in range(len(rings) - 1):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((rings[a][j], rings[a][i], rings[a + 1][i], rings[a + 1][j]))
    for end, flip in ((rings[0], True), (rings[-1], False)):
        mid_v = bm.verts.new(sum((v.co for v in end), Vector()) / n)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((mid_v, end[j], end[i]) if flip else (mid_v, end[i], end[j]))


def gap_iron():
    bm = bmesh.new()
    colour = bm.loops.layers.float_color.new("colour")
    rough = bm.loops.layers.float.new("rough")
    # The bar, a little worn so it is not machined; its ends buried in the rock either side.
    steps = 24
    length = GAP_LENGTH + 2 * IRON_BURY
    ys = [-IRON_BURY + length * i / steps for i in range(steps + 1)]
    sweep(bm, ys, IRON_HALF_WIDTH, IRON_HALF_HEIGHT, 0.04, IRON_Z, 3, 0.006)
    # A collar at each face, clamped round the bar and half buried in the rock, with rivet heads along its top.
    for y0 in (-0.1, GAP_LENGTH - COLLAR_LENGTH + 0.1):
        collar = [y0 + COLLAR_LENGTH * i / 3 for i in range(4)]
        sweep(bm, collar, IRON_HALF_WIDTH + COLLAR_OUT, IRON_HALF_HEIGHT + COLLAR_OUT, 0.05, IRON_Z, 7, 0.004)
        for k in range(3):
            y = y0 + COLLAR_LENGTH * (k + 0.5) / 3
            made = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.045)
            for v in made["verts"]:
                v.co = Vector((v.co.x, v.co.y, v.co.z * 0.6)) + Vector((0, y, IRON_Z + IRON_HALF_HEIGHT + COLLAR_OUT))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    for f in bm.faces:
        f.smooth = True
        c = f.calc_center_median()
        # Old iron: dark, rust blooming in patches, and more of it where water lay on the top.
        patch = smoothstep(0.45, 0.75, noise.noise(Vector((c.x * 4, c.y * 1.3, c.z * 4))) * 0.5 + 0.5)
        rust = min(0.5, patch * 0.4 + smoothstep(0.0, 0.8, f.normal.z) * 0.15)
        col = mix(IRON, RUST, rust)
        for loop in f.loops:
            loop[colour] = (*col, 1.0)
            loop[rough] = 0.62 + 0.3 * rust
    mesh = bpy.data.meshes.new("gap_iron")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("gap_iron", mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def main():
    out_path = sys.argv[sys.argv.index("--") + 1 :][0]
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    rng = random.Random(5)
    parts = [
        rib_ring(rng),
        front_setts(rng),
        # The body breaks off at a segment's end (y = LENGTH, which is its y = 0) and starts again GAP_LENGTH on.
        gap_edge("gap_edge_near", 0.0, 1, rng),
        gap_edge("gap_edge_far", GAP_LENGTH, -1, rng),
        gap_iron(),
    ]
    for obj in parts:
        iron = obj.name == "gap_iron"
        ring = obj.name == "rib_ring"
        setts = obj.name == "rib_setts"
        # The rib is hewn stone: a coarser, deeper grain and relief than the gap faces.
        if setts:
            # The same fine grain and relief as the road's own setts (serpent.py), so they match.
            mat = baking_material(f"{obj.name}_stone", 0.12, 22.0, (0.93, 1.06))
        else:
            mat = baking_material(f"{obj.name}_stone", 0.1 if iron else 0.33 if ring else 0.22, 30.0 if iron else 9.0 if ring else 14.0, (0.8, 1.12) if ring else (0.9, 1.08))
        obj.data.materials.append(mat)
        smart_unwrap(obj)
        size = 512 if iron else SETT_TEXTURE_SIZE if setts else TEXTURE_SIZE
        bake(obj, mat, (size, size), obj.name)
        print(obj.name, sum(len(p.vertices) - 2 for p in obj.data.polygons), "triangles", flush=True)
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for obj in parts:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_image_format="JPEG",
        export_apply=False,
    )
    print("exported", out_path, flush=True)


main()
