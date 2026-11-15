"""Builds the player's hands in Blender, as a GLB: two bare human hands, a studded leather bracer at each wrist and
a red cloth sleeve, on a skeleton the game poses from code (as in the design's mockup).

How the hand is made:
- Its shape is built from overlapping parts (a palm, the pads of the thumb and the heel of the hand, knuckles,
  tendons on the back, the finger and thumb segments, fingertip pads), then fused into one smooth skin with Blender's
  voxel remesh, smoothed, and lightened.
- Each vertex is weighted to the bones nearest it, blended across the joints, so fingers bend smoothly.
- The skin's look (colour, roughness, and fine relief: pores, creases over the knuckles, veins) is a procedural
  material baked into images. Nails are separate, glossy, and ride on the fingertips.
- The bracer (leather with brass studs) and the sleeve (red cloth with a cream band, in folds) ride on the forearm.

Only the right hand is built; the left is its mirror image, sharing its textures.

Run it headless:

    blender -b --factory-startup --python tools/blender/hands.py -- public/models/hands.glb [preview.png]

The optional second path renders previews (preview-front.png, preview-back.png, preview-palm.png).

Blender's axes: x right, y forward (away from the eyes), z up. Each hand is built palm down, fingers along +y and
the forearm back along -y; the right hand's wrist is at x = +HAND_X, the left's at -HAND_X.

Bones, for each side S (R or L): forearm_S (elbow to wrist), hand_S (wrist to the middle knuckle), thumb_S_1..3
(the thumb's metacarpal, then its two segments), and F_S_1..3 for each finger F (index, middle, ring, little).
"""

import math
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

# ---------- The hand's shape (metres, right hand, wrist at the origin) ----------

HAND_X = 0.2
FOREARM = 0.3

# The fingers: knuckle (x, y), splay (degrees, + toward the little finger), segment lengths, radius at the knuckle.
FINGERS = {
    "index": ((-0.0255, 0.0865), -6.0, (0.043, 0.025, 0.021), 0.0094),
    "middle": ((-0.0065, 0.0915), -1.0, (0.047, 0.029, 0.023), 0.0097),
    "ring": ((0.0125, 0.0875), 4.0, (0.044, 0.027, 0.022), 0.0092),
    "little": ((0.0295, 0.0775), 10.0, (0.034, 0.02, 0.0185), 0.0079),
}
FINGER_Z = -0.0012
# Taper along a finger: the radius at each joint, as a part of the radius at the knuckle.
TAPER = (1.0, 0.9, 0.83, 0.74)

# The thumb: its base (the joint at the wrist), then its three joints and tip.
THUMB = [
    Vector((-0.017, 0.008, -0.008)),
    Vector((-0.046, 0.04, -0.017)),
]
THUMB_DIR = Vector((-0.24, 0.86, -0.44)).normalized()
THUMB.append(THUMB[1] + THUMB_DIR * 0.031)
THUMB.append(THUMB[2] + Vector((-0.12, 0.9, -0.42)).normalized() * 0.026)
THUMB_R = (0.0128, 0.0108, 0.0098, 0.0084)
# The way the thumbnail faces.
THUMB_UP = Vector((-0.62, 0.05, 0.78)).normalized()

# The fused skin: the voxel size it is rebuilt at, and how many triangles it is lightened to.
VOXEL = 0.0013
SKIN_TRIANGLES = 9000


def mix(a, b, t):
    return a + (b - a) * t


def smoothstep(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def finger_points(name):
    """A finger's joints from its knuckle to its tip (before the tip's rounding)."""
    (x, y), splay, lengths, _ = FINGERS[name]
    a = math.radians(splay)
    d = Vector((math.sin(a), math.cos(a), 0.0))
    pts = [Vector((x, y, FINGER_Z))]
    for i, L in enumerate(lengths):
        # A slight natural droop toward the tip.
        step = d.copy()
        step.z -= 0.04 * (i + 1)
        pts.append(pts[-1] + step.normalized() * L)
    return pts


def forearm_profile(y):
    """The forearm's half width and half height at y (0 at the wrist, -FOREARM at the elbow)."""
    t = min(1.0, max(0.0, -y / 0.14))
    return mix(0.0285, 0.035, t), mix(0.0205, 0.029, t)


# ---------- Building closed shapes ----------


class Shapes:
    """A bmesh of closed shapes, to be fused by the voxel remesh."""

    def __init__(self):
        self.bm = bmesh.new()

    def loft(self, a, b, up, profile, rings=16, around=24, power=2.0, cap=True):
        """A closed tube from a to b: profile(t) is the half width and half height at t; a superellipse section."""
        a, b, up = Vector(a), Vector(b), Vector(up)
        f = (b - a).normalized()
        u = (up - f * up.dot(f)).normalized()
        r = f.cross(u)
        grid = []
        for j in range(rings + 1):
            t = j / rings
            rx, rz = profile(t)
            c = a.lerp(b, t)
            row = []
            for i in range(around):
                th = 2 * math.pi * i / around
                cs, sn = math.cos(th), math.sin(th)
                e = 2.0 / power
                row.append(
                    self.bm.verts.new(
                        c + u * (math.copysign(abs(cs) ** e, cs) * rz) + r * (math.copysign(abs(sn) ** e, sn) * rx)
                    )
                )
            grid.append(row)
        for j in range(rings):
            for i in range(around):
                self.bm.faces.new((grid[j][i], grid[j][(i + 1) % around], grid[j + 1][(i + 1) % around], grid[j + 1][i]))
        if cap:
            for row, reverse in ((grid[0], True), (grid[-1], False)):
                centre = self.bm.verts.new(sum((v.co for v in row), Vector()) / len(row))
                for i in range(around):
                    tri = (row[i], row[(i + 1) % around], centre)
                    self.bm.faces.new(tuple(reversed(tri)) if reverse else tri)
        return grid

    def capsule(self, a, b, ra, rb, up=(0, 0, 1), flat=0.9, around=20):
        """A rounded segment from a to b, its ends domed; flat squashes it top to bottom."""
        a, b = Vector(a), Vector(b)
        L = (b - a).length
        f = (b - a).normalized()
        total = L + ra + rb

        def profile(t):
            s = t * total - ra
            if s < 0:
                r = math.sqrt(max(0.0, ra * ra - s * s))
            elif s > L:
                r = math.sqrt(max(0.0, rb * rb - (s - L) ** 2))
            else:
                r = mix(ra, rb, s / L)
            r = max(r, 1e-5)
            return r, r * flat

        self.loft(a - f * ra, b + f * rb, up, profile, rings=18, around=around)

    def ellipsoid(self, centre, radii, rot=None, segs=20, rings=12):
        made = bmesh.ops.create_uvsphere(self.bm, u_segments=segs, v_segments=rings, radius=1.0)
        for v in made["verts"]:
            p = Vector((v.co.x * radii[0], v.co.y * radii[1], v.co.z * radii[2]))
            if rot is not None:
                p = rot @ p
            v.co = p + Vector(centre)


def build_hand_shapes():
    s = Shapes()
    up = (0, 0, 1)

    # The forearm's skin, from inside the bracer to the wrist.
    s.loft((0, -0.14, 0.0), (0, 0.006, 0.0), up, lambda t: forearm_profile(mix(-0.14, 0.006, t)), rings=12, around=28)

    # The palm: narrow at the wrist, broad at the knuckles; flatter on the back than the front.
    def palm(t):
        w = mix(0.029, 0.0425, smoothstep(0.0, 0.75, t))
        h = mix(0.0135, 0.0125, t)
        return w, h

    s.loft((0, -0.008, -0.0025), (0, 0.084, -0.0025), up, palm, rings=14, around=32, power=2.2)
    # The heel of the hand and the pad of the thumb, on the palm's side.
    s.ellipsoid((0.022, 0.035, -0.0115), (0.013, 0.03, 0.009), Matrix.Rotation(math.radians(-6), 3, "Z"))
    s.ellipsoid((-0.023, 0.026, -0.0125), (0.017, 0.027, 0.0115), Matrix.Rotation(math.radians(32), 3, "Z"))
    # A pad across the base of the fingers, on the palm side.
    s.ellipsoid((0.002, 0.079, -0.0105), (0.036, 0.011, 0.0075))

    # Tendons on the back of the hand, from the wrist to each knuckle.
    for name in FINGERS:
        (x, y), _, _, r = FINGERS[name]
        s.capsule((x * 0.35, 0.006, 0.0085), (x, y - 0.008, 0.0095), 0.0028, 0.0034, flat=0.7, around=10)

    # The fingers: segments, knuckles on the back, and pads under the fingertips.
    for name in FINGERS:
        pts = finger_points(name)
        r0 = FINGERS[name][3]
        for seg in range(3):
            ra, rb = r0 * TAPER[seg], r0 * TAPER[seg + 1]
            s.capsule(pts[seg], pts[seg + 1], ra, rb, flat=0.86)
        # The big knuckle, and a slight swelling at each finger joint.
        s.ellipsoid(pts[0] + Vector((0, -0.002, 0.0035)), (r0 * 1.0, r0 * 0.95, r0 * 0.85))
        for seg in (1, 2):
            rj = r0 * TAPER[seg]
            s.ellipsoid(pts[seg] + Vector((0, 0, 0.0008)), (rj * 1.06, rj * 0.9, rj * 0.92))
        tip = pts[3]
        d = (pts[3] - pts[2]).normalized()
        s.ellipsoid(tip - d * 0.007 + Vector((0, 0, -0.002)), (r0 * 0.76, r0 * 0.95, r0 * 0.62))

    # The thumb: its metacarpal sinks into the thumb's pad; then two segments and a fingertip pad.
    for seg in range(3):
        s.capsule(THUMB[seg], THUMB[seg + 1], THUMB_R[seg], THUMB_R[seg + 1], up=THUMB_UP, flat=0.88)
    s.ellipsoid(THUMB[2] + THUMB_UP * 0.001, (THUMB_R[2] * 1.05, THUMB_R[2] * 1.0, THUMB_R[2] * 0.95))
    return s.bm


# ---------- The skeleton ----------


def bone_segments():
    """Every bone of the right hand, as (head, tail), in the hand's own space (wrist at the origin)."""
    b = {
        "forearm": (Vector((0, -FOREARM, 0)), Vector((0, 0, 0))),
        "hand": (Vector((0, 0, 0)), Vector((-0.0065, 0.0915, FINGER_Z))),
    }
    for name in FINGERS:
        pts = finger_points(name)
        for seg in range(3):
            b[f"{name}_{seg + 1}"] = (pts[seg], pts[seg + 1])
    for seg in range(3):
        b[f"thumb_{seg + 1}"] = (THUMB[seg], THUMB[seg + 1])
    return b


def full_name(name, side="R"):
    """A bone's full name: "hand" becomes "hand_R", "index_2" becomes "index_R_2"."""
    base, _, joint = name.rpartition("_")
    return f"{base}_{side}_{joint}" if joint.isdigit() else f"{name}_{side}"


PARENTS = {"forearm": None, "hand": "forearm"}
for _n in FINGERS:
    PARENTS[f"{_n}_1"] = "hand"
    PARENTS[f"{_n}_2"] = f"{_n}_1"
    PARENTS[f"{_n}_3"] = f"{_n}_2"
PARENTS["thumb_1"] = "hand"
PARENTS["thumb_2"] = "thumb_1"
PARENTS["thumb_3"] = "thumb_2"


def build_armature():
    data = bpy.data.armatures.new("hands")
    arm = bpy.data.objects.new("hands", data)
    bpy.context.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    eb = data.edit_bones
    segs = bone_segments()
    for side in (1, -1):
        S = "R" if side > 0 else "L"

        def at(p):
            return Vector((p.x * side + side * HAND_X, p.y, p.z))

        for name, (head, tail) in segs.items():
            e = eb.new(full_name(name, S))
            e.head = at(head)
            e.tail = at(tail)
        for name, parent in PARENTS.items():
            if parent:
                e = eb[full_name(name, S)]
                e.parent = eb[full_name(parent, S)]
                e.use_connect = (e.head - e.parent.tail).length < 1e-6
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


def segment_distance(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-12)))
    return (p - (a + ab * t)).length


def weight_skin(obj):
    """Weight each vertex to the bones nearest it, blended across the joints (up to four bones a vertex)."""
    segs = bone_segments()
    names = list(segs)
    groups = {n: obj.vertex_groups.new(name=full_name(n)) for n in names}
    for v in obj.data.vertices:
        p = v.co
        if p.y < -0.1:
            groups["forearm"].add([v.index], 1.0, "REPLACE")
            continue
        scored = []
        for n in names:
            d = segment_distance(p, *segs[n])
            # The forearm reaches only to the wrist: past it, it should give way to the hand quickly.
            if n == "forearm":
                d += max(0.0, p.y) * 1.5
            scored.append((1.0 / (d**6 + 1e-18), n))
        scored.sort(reverse=True)
        top = scored[:4]
        total = sum(w for w, _ in top)
        for w, n in top:
            if w / total > 0.01:
                groups[n].add([v.index], w / total, "REPLACE")


# ---------- Rigid parts: the nails, the bracer and its studs, the sleeve ----------


class Rigid:
    """A bmesh whose every vertex is bound to one bone."""

    def __init__(self):
        self.bm = bmesh.new()
        self.deform = self.bm.verts.layers.deform.verify()
        self.groups = {}

    def vert(self, p, bone):
        v = self.bm.verts.new(Vector(p))
        v[self.deform][self.groups.setdefault(full_name(bone), len(self.groups))] = 1.0
        return v

    def face(self, verts):
        self.bm.faces.new(verts).smooth = True

    def shell(self, a, b, up, radius, bone, lift, thick, half, t0=0.0, t1=1.0, rings=6, around=16, bulge=None):
        """
        A curved solid plate round the axis a-b: radius(t, th) is the surface's distance from the axis at t (along
        it) and angle th (0 toward `up`); the plate stands `lift` off it, `thick` thick, `half` radians either side of
        `up` (pi: all the way round). bulge(t, th) adds to its outer surface (folds, a nail's curve).
        """
        a, b, up = Vector(a), Vector(b), Vector(up)
        f = (b - a).normalized()
        u = (up - f * up.dot(f)).normalized()
        r = f.cross(u)
        full = half >= math.pi - 1e-6
        n = around if full else around + 1

        def ring(t, outer):
            c = a.lerp(b, t)
            pts = []
            for i in range(n):
                th = (2 * math.pi * i / around) if full else (-half + 2 * half * i / around)
                rr = radius(t, th) + (lift if outer else lift - thick)
                if outer and bulge:
                    rr += bulge(t, th)
                pts.append(self.vert(c + u * (math.cos(th) * rr) + r * (math.sin(th) * rr), bone))
            return pts

        ts = [mix(t0, t1, j / rings) for j in range(rings + 1)]
        outer = [ring(t, True) for t in ts]
        inner = [ring(t, False) for t in ts]
        for j in range(rings):
            for i in range(around):
                i1 = (i + 1) % n
                self.face((outer[j][i], outer[j][i1], outer[j + 1][i1], outer[j + 1][i]))
                self.face((inner[j][i1], inner[j][i], inner[j + 1][i], inner[j + 1][i1]))
        if not full:
            for j in range(rings):
                self.face((outer[j][0], outer[j + 1][0], inner[j + 1][0], inner[j][0]))
                self.face((outer[j + 1][-1], outer[j][-1], inner[j][-1], inner[j + 1][-1]))
        for i in range(around):
            i1 = (i + 1) % n
            self.face((outer[0][i1], outer[0][i], inner[0][i], inner[0][i1]))
            self.face((outer[-1][i], outer[-1][i1], inner[-1][i1], inner[-1][i]))

    def dome(self, centre, normal, radius, height, bone, around=12, rings=4):
        """A stud: a low dome on a surface."""
        centre, normal = Vector(centre), Vector(normal).normalized()
        side = normal.orthogonal().normalized()
        other = normal.cross(side)
        rows = []
        for j in range(rings):
            ph = (math.pi / 2) * j / rings
            rr = radius * math.cos(ph)
            hh = height * math.sin(ph)
            rows.append(
                [
                    self.vert(
                        centre + normal * hh + (side * math.cos(2 * math.pi * k / around) + other * math.sin(2 * math.pi * k / around)) * rr,
                        bone,
                    )
                    for k in range(around)
                ]
            )
        top = self.vert(centre + normal * height, bone)
        for j in range(rings - 1):
            for k in range(around):
                self.face((rows[j][k], rows[j][(k + 1) % around], rows[j + 1][(k + 1) % around], rows[j + 1][k]))
        for k in range(around):
            self.face((rows[-1][k], rows[-1][(k + 1) % around], top))
        base = self.vert(centre - normal * 0.001, bone)
        for k in range(around):
            self.face((rows[0][(k + 1) % around], rows[0][k], base))


def build_nails():
    n = Rigid()
    for name in FINGERS:
        pts = finger_points(name)
        r0 = FINGERS[name][3]
        a, b = pts[2], pts[3]
        ra, rb = r0 * TAPER[2], r0 * TAPER[3]
        n.shell(
            a,
            b + (b - a).normalized() * rb * 0.35,
            (0, 0, 1),
            lambda t, th, ra=ra, rb=rb: mix(ra, rb, t) * 0.86,
            f"{name}_3",
            lift=0.0006,
            thick=0.0015,
            half=math.radians(58),
            t0=0.45,
            t1=1.0,
            rings=5,
            around=10,
            bulge=lambda t, th: 0.0004 * math.cos(th),
        )
    a, b = THUMB[2], THUMB[3]
    ra, rb = THUMB_R[2], THUMB_R[3]
    n.shell(
        a,
        b + (b - a).normalized() * rb * 0.35,
        THUMB_UP,
        lambda t, th: mix(ra, rb, t) * 0.88,
        "thumb_3",
        lift=0.0006,
        thick=0.0015,
        half=math.radians(58),
        t0=0.42,
        t1=1.0,
        rings=5,
        around=10,
        bulge=lambda t, th: 0.0004 * math.cos(th),
    )
    return n


BRACER = (-0.112, -0.012)


def ellipse_radius(y, th):
    """The forearm's surface distance from its axis at y and angle th (0 at the top)."""
    w, h = forearm_profile(y)
    return 1.0 / math.sqrt((math.sin(th) / w) ** 2 + (math.cos(th) / h) ** 2)


def build_bracer():
    """A thick leather cuff round the wrist, rolled at both edges, flaring a little toward the hand; brass studs."""
    leather = Rigid()
    studs = Rigid()
    y0, y1 = BRACER

    def radius(t, th):
        return ellipse_radius(mix(y0, y1, t), th)

    leather.shell((0, y0, 0), (0, y1, 0), (0, 0, 1), radius, "forearm", lift=0.0045, thick=0.0045, half=math.pi,
                  rings=10, around=40, bulge=lambda t, th: 0.0022 * t * t)
    for y, t in ((y0 + 0.002, 0.0), (y1 - 0.002, 1.0)):
        flare = 0.0022 * t * t

        def edge_radius(tt, th, y=y):
            return ellipse_radius(y, th)

        leather.shell((0, y - 0.0025, 0), (0, y + 0.0025, 0), (0, 0, 1), edge_radius, "forearm",
                      lift=0.0058 + flare, thick=0.003, half=math.pi, rings=3, around=40,
                      bulge=lambda tt, th: 0.0012 * math.sin(math.pi * tt))
    # Brass studs in two rows along the outer side.
    for row_th in (math.radians(55), math.radians(95)):
        for k in range(6):
            t = 0.14 + 0.72 * k / 5
            y = mix(y0, y1, t)
            rr = ellipse_radius(y, row_th) + 0.0045 + 0.0022 * t * t
            normal = Vector((math.sin(row_th), 0, math.cos(row_th)))
            studs.dome(Vector((math.sin(row_th) * rr, y, math.cos(row_th) * rr)), normal, 0.0028, 0.0018, "forearm")
    return leather, studs


SLEEVE = (-0.34, -0.104)


def build_sleeve():
    """A loose red cloth sleeve over the forearm, gathered under the bracer, in soft folds."""
    cloth = Rigid()
    y0, y1 = SLEEVE

    def radius(t, th):
        # Loose over the forearm, gathered in toward its end under the bracer.
        return ellipse_radius(mix(y0, y1, t), th) + mix(0.012, 0.003, smoothstep(0.55, 1.0, t))

    def folds(t, th):
        gather = smoothstep(0.5, 1.0, t)
        f = 0.0026 * math.sin(6 * th + 5 * t) + 0.0016 * math.sin(11 * th - 9 * t + 1.3)
        f += 0.0022 * gather * math.sin(17 * th + 3.1)
        f += 0.0018 * math.sin(t * 38.0 + 2 * th) * (1 - gather)
        return f

    cloth.shell((0, y0, 0), (0, y1, 0), (0, 0, 1), radius, "forearm", lift=0.0, thick=0.003, half=math.pi,
                rings=22, around=44, bulge=folds)
    return cloth


# ---------- Materials ----------


class Nodes:
    """Small helpers to wire a shader (as in Unwielded's scripts)."""

    def __init__(self, mat):
        self.mat = mat
        self.n = mat.node_tree.nodes
        self.l = mat.node_tree.links

    def link(self, sock, val):
        if isinstance(val, (int, float)):
            sock.default_value = val
        elif isinstance(val, tuple):
            sock.default_value = val if len(val) == 4 else (*val, 1.0)
        else:
            self.l.new(val, sock)

    def math(self, op, a, b=None, clamp=False):
        m = self.n.new("ShaderNodeMath")
        m.operation = op
        m.use_clamp = clamp
        self.link(m.inputs[0], a)
        if b is not None:
            self.link(m.inputs[1], b)
        return m.outputs[0]

    def ramp(self, value, lo, hi, out_lo=0.0, out_hi=1.0):
        m = self.n.new("ShaderNodeMapRange")
        m.clamp = True
        self.link(m.inputs["Value"], value)
        m.inputs["From Min"].default_value = lo
        m.inputs["From Max"].default_value = hi
        m.inputs["To Min"].default_value = out_lo
        m.inputs["To Max"].default_value = out_hi
        return m.outputs[0]

    def mix(self, a, b, fac):
        m = self.n.new("ShaderNodeMix")
        m.data_type = "RGBA"
        self.link(m.inputs[0], fac)
        self.link(m.inputs[6], a)
        self.link(m.inputs[7], b)
        return m.outputs[2]

    def noise(self, vec, scale, detail=4.0, rough=0.55):
        t = self.n.new("ShaderNodeTexNoise")
        t.inputs["Scale"].default_value = scale
        t.inputs["Detail"].default_value = detail
        t.inputs["Roughness"].default_value = rough
        self.l.new(vec, t.inputs["Vector"])
        return t.outputs[0]

    def voronoi(self, vec, scale, feature="F1", output="Distance"):
        t = self.n.new("ShaderNodeTexVoronoi")
        t.feature = feature
        t.inputs["Scale"].default_value = scale
        self.l.new(vec, t.inputs["Vector"])
        return t.outputs[output]

    def wave(self, vec, scale, distortion=0.0, axis="Y"):
        t = self.n.new("ShaderNodeTexWave")
        t.wave_type = "BANDS"
        t.bands_direction = axis
        t.inputs["Scale"].default_value = scale
        t.inputs["Distortion"].default_value = distortion
        self.l.new(vec, t.inputs["Vector"])
        return t.outputs["Fac"]

    def attr(self, name):
        a = self.n.new("ShaderNodeAttribute")
        a.attribute_name = name
        return a.outputs["Fac"]

    def bump(self, height, strength, distance):
        b = self.n.new("ShaderNodeBump")
        b.inputs["Strength"].default_value = strength
        b.inputs["Distance"].default_value = distance
        self.l.new(height, b.inputs["Height"])
        return b.outputs[0]


def new_material(name):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    k = Nodes(mat)
    k.n.clear()
    out = k.n.new("ShaderNodeOutputMaterial")
    bsdf = k.n.new("ShaderNodeBsdfPrincipled")
    k.l.new(bsdf.outputs[0], out.inputs[0])
    coord = k.n.new("ShaderNodeTexCoord")
    geo = k.n.new("ShaderNodeNewGeometry")
    return mat, k, bsdf, coord.outputs["Object"], geo


# Skin, in linear colour: sun-tanned, warm.
SKIN = (0.40, 0.205, 0.125)
SKIN_DARK = (0.30, 0.145, 0.088)
SKIN_RED = (0.47, 0.17, 0.11)
SKIN_PALM = (0.52, 0.30, 0.2)
VEIN = (0.27, 0.16, 0.14)


def skin_material():
    mat, k, bsdf, obj, geo = new_material("hands_skin")
    sep = k.n.new("ShaderNodeSeparateXYZ")
    k.l.new(geo.outputs["Normal"], sep.inputs[0])
    nz = sep.outputs[2]
    psep = k.n.new("ShaderNodeSeparateXYZ")
    k.l.new(obj, psep.inputs[0])
    y = psep.outputs[1]
    knuckle = k.attr("knuckle")
    tip = k.attr("tip")
    joint = k.attr("joint")

    big = k.noise(obj, 40.0, 3.0)
    mid = k.noise(obj, 160.0, 4.0)
    fine = k.noise(obj, 700.0, 2.0)
    # Mottled tan, redder over the knuckles and toward the fingertips, lighter and yellower on the palm.
    colour = k.mix(SKIN, SKIN_DARK, k.ramp(big, 0.38, 0.68, 0.0, 0.6))
    colour = k.mix(colour, SKIN_RED, k.ramp(mid, 0.4, 0.7, 0.0, 0.25))
    colour = k.mix(colour, SKIN_RED, k.math("MULTIPLY", knuckle, 0.55))
    colour = k.mix(colour, SKIN_RED, k.math("MULTIPLY", tip, 0.5))
    palm = k.ramp(nz, 0.15, -0.55)
    colour = k.mix(colour, SKIN_PALM, k.math("MULTIPLY", palm, 0.75))
    # Veins over the back of the hand: soft, branching, a little blue-grey.
    lines = k.n.new("ShaderNodeTexWave")
    lines.wave_type = "BANDS"
    lines.bands_direction = "X"
    lines.wave_profile = "SIN"
    lines.inputs["Scale"].default_value = 30.0
    lines.inputs["Distortion"].default_value = 9.0
    lines.inputs["Detail"].default_value = 2.0
    lines.inputs["Detail Scale"].default_value = 1.5
    k.l.new(obj, lines.inputs["Vector"])
    vein = k.ramp(lines.outputs["Fac"], 0.86, 0.97)
    vein = k.math("MULTIPLY", vein, k.ramp(k.noise(obj, 25.0, 2.0), 0.45, 0.6))
    back = k.math("MULTIPLY", k.ramp(nz, 0.3, 0.8), k.math("MULTIPLY", k.ramp(y, -0.03, 0.01), k.ramp(y, 0.085, 0.06)))
    vein = k.math("MULTIPLY", vein, back)
    colour = k.mix(colour, VEIN, k.math("MULTIPLY", vein, 0.3))
    k.l.new(colour, bsdf.inputs["Base Color"])

    rough = k.math("ADD", 0.48, k.math("MULTIPLY", k.ramp(mid, 0.3, 0.7), 0.12))
    rough = k.math("ADD", rough, k.math("MULTIPLY", palm, 0.08))
    rough = k.math("SUBTRACT", rough, k.math("MULTIPLY", tip, 0.08))
    k.l.new(rough, bsdf.inputs["Roughness"])

    # Relief: pores, fine creases over the finger joints, the veins standing a little.
    pores = k.math("SUBTRACT", 1.0, k.ramp(k.voronoi(obj, 1400.0), 0.0, 0.35))
    creases = k.math("MULTIPLY", k.ramp(k.wave(obj, 520.0, 3.0, "Y"), 0.6, 0.9), joint)
    height = k.math("ADD", k.math("MULTIPLY", pores, 0.25), k.math("MULTIPLY", fine, 0.25))
    height = k.math("SUBTRACT", height, k.math("MULTIPLY", creases, 0.35))
    height = k.math("ADD", height, k.math("MULTIPLY", vein, 0.35))
    k.l.new(k.bump(height, 0.5, 0.00035), bsdf.inputs["Normal"])
    return mat


def leather_material():
    mat, k, bsdf, obj, geo = new_material("hands_leather")
    sep = k.n.new("ShaderNodeSeparateXYZ")
    k.l.new(obj, sep.inputs[0])
    y = sep.outputs[1]
    grain = k.noise(obj, 900.0, 3.0)
    wear = k.noise(obj, 90.0, 4.0)
    scratch = k.ramp(k.noise(obj, 260.0, 6.0, 0.8), 0.62, 0.7)
    # Dark oiled brown, worn lighter in patches and at the edges.
    colour = k.mix((0.085, 0.036, 0.016), (0.2, 0.095, 0.042), k.ramp(wear, 0.42, 0.7))
    edge = k.math("MAXIMUM", k.ramp(y, BRACER[0] + 0.009, BRACER[0] + 0.003), k.ramp(y, BRACER[1] - 0.009, BRACER[1] - 0.003))
    colour = k.mix(colour, (0.26, 0.13, 0.06), k.math("MULTIPLY", edge, 0.6))
    colour = k.mix(colour, (0.3, 0.17, 0.09), k.math("MULTIPLY", scratch, 0.5))
    # Stitching just inside each edge: a dashed pale thread.
    stitch_band = k.math(
        "MAXIMUM",
        k.ramp(k.math("ABSOLUTE", k.math("SUBTRACT", y, BRACER[0] + 0.0105)), 0.0012, 0.0004),
        k.ramp(k.math("ABSOLUTE", k.math("SUBTRACT", y, BRACER[1] - 0.0105)), 0.0012, 0.0004),
    )
    dash = k.ramp(k.wave(obj, 700.0, 0.0, "X"), 0.45, 0.6)
    stitch = k.math("MULTIPLY", stitch_band, dash)
    colour = k.mix(colour, (0.45, 0.33, 0.2), stitch)
    k.l.new(colour, bsdf.inputs["Base Color"])
    k.l.new(k.math("ADD", 0.5, k.math("MULTIPLY", k.ramp(wear, 0.4, 0.7), 0.25)), bsdf.inputs["Roughness"])
    height = k.math("ADD", k.math("MULTIPLY", grain, 0.5), k.math("MULTIPLY", scratch, -0.4))
    height = k.math("ADD", height, k.math("MULTIPLY", stitch, 0.6))
    k.l.new(k.bump(height, 0.6, 0.0006), bsdf.inputs["Normal"])
    return mat


def cloth_material():
    mat, k, bsdf, obj, geo = new_material("hands_cloth")
    sep = k.n.new("ShaderNodeSeparateXYZ")
    k.l.new(obj, sep.inputs[0])
    y = sep.outputs[1]
    weave = k.math("MULTIPLY", k.wave(obj, 1600.0, 0.0, "X"), k.wave(obj, 1600.0, 0.0, "Y"))
    shade = k.noise(obj, 60.0, 3.0)
    # Deep red, with a cream band and a thin gold line near the cuff.
    colour = k.mix((0.3, 0.022, 0.018), (0.2, 0.012, 0.012), k.ramp(shade, 0.4, 0.7))
    band = k.math("MULTIPLY", k.ramp(y, -0.152, -0.148), k.ramp(y, -0.128, -0.132))
    colour = k.mix(colour, (0.62, 0.5, 0.33), band)
    line = k.math("MULTIPLY", k.ramp(y, -0.166, -0.164), k.ramp(y, -0.16, -0.162))
    colour = k.mix(colour, (0.7, 0.48, 0.16), line)
    k.l.new(colour, bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.85
    bsdf.inputs["Sheen Weight"].default_value = 0.4
    k.l.new(k.bump(k.math("MULTIPLY", weave, 0.6), 0.35, 0.0004), bsdf.inputs["Normal"])
    return mat


def plain_material(name, colour, metallic, roughness, coat=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*colour, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if coat:
        bsdf.inputs["Coat Weight"].default_value = coat
    return mat


# ---------- Making objects, baking ----------


def select_only(obj):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)


def apply_modifier(obj, kind, **settings):
    mod = obj.modifiers.new(kind.lower(), kind)
    for key, value in settings.items():
        setattr(mod, key, value)
    select_only(obj)
    bpy.ops.object.modifier_apply(modifier=mod.name)


def make_skin():
    mesh = bpy.data.meshes.new("hands_skin")
    bm = build_hand_shapes()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("hands_skin", mesh)
    bpy.context.collection.objects.link(obj)
    select_only(obj)
    mesh.remesh_voxel_size = VOXEL
    mesh.remesh_voxel_adaptivity = 0.0
    bpy.ops.object.voxel_remesh()
    print("remeshed:", len(obj.data.polygons), "faces", flush=True)
    apply_modifier(obj, "SMOOTH", factor=0.6, iterations=9)
    tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    apply_modifier(obj, "DECIMATE", ratio=min(1.0, SKIN_TRIANGLES / max(1, tris)))
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def skin_attributes(obj):
    """Where the knuckles, finger joints and fingertips are, on each vertex, for the skin's look."""
    knuckles, joints, tips = [], [], []
    for name in FINGERS:
        pts = finger_points(name)
        r0 = FINGERS[name][3]
        knuckles.append(pts[0] + Vector((0, -0.002, r0 * 0.9)))
        for seg in (1, 2):
            knuckles.append(pts[seg] + Vector((0, 0, r0 * TAPER[seg] * 0.85)))
            joints.append(pts[seg])
        joints.append(pts[0])
        tips.append(pts[3])
    knuckles.append(THUMB[2] + THUMB_UP * THUMB_R[2] * 0.85)
    joints.append(THUMB[2])
    tips.append(THUMB[3])
    mesh = obj.data
    values = {"knuckle": [], "tip": [], "joint": []}
    for v in mesh.vertices:
        p = v.co
        values["knuckle"].append(max(math.exp(-((p - q).length / 0.0075) ** 2) for q in knuckles))
        back = 1.0 if v.normal.z > 0.2 else max(0.0, (v.normal.z + 0.3) / 0.5)
        values["joint"].append(back * max(math.exp(-((p - q).length / 0.0065) ** 2) for q in joints))
        values["tip"].append(max(math.exp(-((p - q).length / 0.014) ** 2) for q in tips))
    for name, vals in values.items():
        attr = mesh.attributes.new(name, "FLOAT", "POINT")
        attr.data.foreach_set("value", vals)


def rigid_object(rigid, name, mat):
    bmesh.ops.recalc_face_normals(rigid.bm, faces=rigid.bm.faces)
    mesh = bpy.data.meshes.new(name)
    rigid.bm.to_mesh(mesh)
    rigid.bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for group, index in sorted(rigid.groups.items(), key=lambda g: g[1]):
        assert obj.vertex_groups.new(name=group).index == index
    obj.data.materials.append(mat)
    return obj


def unwrap(obj):
    select_only(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.003)
    bpy.ops.object.mode_set(mode="OBJECT")


def bake(obj, mat, colour_size, rough_size):
    """Bake the procedural look into colour, roughness and normal images, and use those instead."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 2
    nodes = mat.node_tree.nodes
    bsdf = next(n for n in nodes if n.bl_idname == "ShaderNodeBsdfPrincipled")
    keep = {s: bsdf.inputs[s].default_value for s in ("Metallic", "Sheen Weight", "Coat Weight")}
    images = {}
    select_only(obj)

    def run(kind, name, size, non_color, **kw):
        img = bpy.data.images.new(name, size, size)
        if non_color:
            img.colorspace_settings.name = "Non-Color"
        node = nodes.new("ShaderNodeTexImage")
        node.image = img
        nodes.active = node
        node.select = True
        bpy.ops.object.bake(type=kind, margin=12, use_clear=True, **kw)
        img.pack()
        nodes.remove(node)
        images[name] = img
        print("baked", name, flush=True)

    run("DIFFUSE", f"{mat.name}_base_color", colour_size, False, pass_filter={"COLOR"})
    run("ROUGHNESS", f"{mat.name}_roughness", rough_size, True)
    run("NORMAL", f"{mat.name}_normal", colour_size, True, normal_space="TANGENT")
    nodes.clear()
    links = mat.node_tree.links
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    links.new(bsdf.outputs[0], out.inputs[0])

    def tex(name):
        t = nodes.new("ShaderNodeTexImage")
        t.image = images[f"{mat.name}_{name}"]
        return t

    links.new(tex("base_color").outputs[0], bsdf.inputs["Base Color"])
    links.new(tex("roughness").outputs[0], bsdf.inputs["Roughness"])
    nmap = nodes.new("ShaderNodeNormalMap")
    links.new(tex("normal").outputs[0], nmap.inputs["Color"])
    links.new(nmap.outputs[0], bsdf.inputs["Normal"])
    for socket, value in keep.items():
        bsdf.inputs[socket].default_value = value


def place_right(obj):
    """Move a right-hand object from the hand's own space (wrist at the origin) to where the right hand is."""
    for v in obj.data.vertices:
        v.co.x += HAND_X


def mirror_left(obj):
    """A copy of a right-hand object, mirrored into the left hand, bound to the left hand's bones."""
    left = obj.copy()
    left.data = obj.data.copy()
    left.name = obj.name + "_left"
    bpy.context.collection.objects.link(left)
    bm = bmesh.new()
    bm.from_mesh(left.data)
    for v in bm.verts:
        v.co.x = -v.co.x
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(left.data)
    bm.free()
    for g in left.vertex_groups:
        g.name = g.name.replace("_R", "_L")
    return left


def bind(obj, arm):
    obj.parent = arm
    mod = obj.modifiers.new("skin", "ARMATURE")
    mod.object = arm


def triangles(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


# ---------- Previews ----------


def preview(arm, path):
    """Render the hands from where the player's eyes are and from close by, the fingers a little curled."""
    base = path.rsplit(".", 1)[0]
    for pb in arm.pose.bones:
        pb.rotation_mode = "XYZ"
    for S in ("R", "L"):
        for name in FINGERS:
            for seg, c in ((1, 0.25), (2, 0.4), (3, 0.25)):
                arm.pose.bones[f"{name}_{S}_{seg}"].rotation_euler = (-c, 0, 0)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.view_settings.view_transform = "AgX"
    world = bpy.data.worlds.new("dusk")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.42, 0.36, 0.55, 1)
    bg.inputs[1].default_value = 0.8
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 4.5
    sun.data.color = (1.0, 0.8, 0.6)
    sun.rotation_euler = (math.radians(55), math.radians(-20), math.radians(40))
    bpy.context.collection.objects.link(sun)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.lens = 30
    cam.data.clip_start = 0.005
    bpy.context.collection.objects.link(cam)
    scene.camera = cam
    views = {
        "front": ((0.0, -0.25, 0.2), (0.0, 0.06, -0.01)),
        "back": ((0.24, 0.0, 0.17), (0.2, 0.06, 0.0)),
        "palm": ((0.25, 0.08, -0.16), (0.2, 0.06, 0.0)),
    }
    for name, (eye, target) in views.items():
        cam.location = Vector(eye)
        cam.rotation_euler = (Vector(target) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = f"{base}-{name}.png"
        bpy.ops.render.render(write_still=True)
        print("rendered", scene.render.filepath, flush=True)


# ---------- Main ----------


def main():
    args = sys.argv[sys.argv.index("--") + 1 :]
    out_path = args[0]
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    arm = build_armature()

    skin = make_skin()
    weight_skin(skin)
    skin_attributes(skin)
    skin_mat = skin_material()
    skin.data.materials.append(skin_mat)
    unwrap(skin)
    bake(skin, skin_mat, 2048, 1024)

    nails = rigid_object(build_nails(), "hands_nails", plain_material("hands_nails", (0.5, 0.3, 0.24), 0.0, 0.25, coat=0.2))
    leather_parts, stud_parts = build_bracer()
    leather_mat = leather_material()
    bracer = rigid_object(leather_parts, "hands_leather", leather_mat)
    unwrap(bracer)
    bake(bracer, leather_mat, 1024, 512)
    studs = rigid_object(stud_parts, "hands_brass", plain_material("hands_brass", (0.62, 0.42, 0.18), 1.0, 0.32))
    cloth_mat = cloth_material()
    sleeve = rigid_object(build_sleeve(), "hands_cloth", cloth_mat)
    unwrap(sleeve)
    bake(sleeve, cloth_mat, 1024, 256)

    parts = []
    for obj in (skin, nails, bracer, studs, sleeve):
        place_right(obj)
        left = mirror_left(obj)
        bind(obj, arm)
        bind(left, arm)
        parts += [obj, left]
    for o in parts:
        print(o.name, triangles(o), "triangles", flush=True)
    print(f"hands: {sum(triangles(o) for o in parts)} triangles", flush=True)

    for o in bpy.context.selected_objects:
        o.select_set(False)
    arm.select_set(True)
    for o in parts:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_skins=True,
        export_animations=False,
        export_image_format="JPEG",
        export_apply=False,
    )
    print("exported", out_path, flush=True)
    if len(args) > 1:
        preview(arm, args[1])


main()
