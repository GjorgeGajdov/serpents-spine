"""Builds the player's hands in Blender, as a GLB: two armoured gauntlets on a skeleton the game poses from code.

The gauntlets wear the HUD's language, an Iron Man visor in the game's Chinese dress: plates of deep lacquer with
gold edges over a dark leather glove, a jade stone set in the back of each hand, cinnabar cord bound at the wrist,
and small gold claw tips on the fingers.

Run it headless:

    blender -b --factory-startup --python tools/blender/hands.py -- public/models/hands.glb [preview.png]

The optional second path renders previews after the export (the right hand gripping, the left relaxed), as
preview-first-person.png, preview-close.png and so on.

Blender's axes: x right, y forward (away from the eyes), z up. Each hand is built palm down with its fingers along
+y and its forearm back along -y; the right hand stands at x = +HAND_X, the left at -HAND_X. The game moves the
forearm bones to place the hands in front of the camera.

Bones, for each side S (R or L): forearm_S, hand_S, thumb_S_1..3, and for each finger F (index, middle, ring,
little) F_S_1..3. Every bone runs along its own y axis; fingers curl about their own x axis. Each part is bound
rigidly to one bone (armour does not stretch), so there are five meshes, one a material, for both hands.
"""

import math
import sys

import bmesh
import bpy
from mathutils import Vector

# ---------- Size (metres; a large adult hand) ----------

HAND_X = 0.2
FOREARM = 0.27
PALM = 0.095
# Fingers: knuckle x (for the right hand), how far back the knuckle sits, and the three segment lengths.
FINGERS = {
    "index": (-0.031, 0.004, (0.047, 0.028, 0.023)),
    "middle": (-0.009, 0.0, (0.052, 0.031, 0.025)),
    "ring": (0.013, 0.004, (0.049, 0.030, 0.023)),
    "little": (0.033, 0.015, (0.039, 0.023, 0.020)),
}
FINGER_R = (0.0098, 0.0088, 0.008)
THUMB_BASE = Vector((-0.03, 0.024, -0.016))
THUMB_DIR = Vector((-0.12, 0.84, -0.52)).normalized()
THUMB = (0.04, 0.03, 0.025)
THUMB_R = (0.0118, 0.0108, 0.0098)

# Armour: how thick the lacquer plates are.
THICK = 0.0018


def mix(a, b, t):
    return a + (b - a) * t


class Builder:
    """A bmesh for one material, every vertex bound to one bone."""

    def __init__(self):
        self.bm = bmesh.new()
        self.deform = self.bm.verts.layers.deform.verify()
        self.groups = {}
        self.side = 1

    def place(self, p):
        """Mirror a point built for the right hand to this builder's side, and move it to that side's place."""
        return Vector((p[0] * self.side + self.side * HAND_X, p[1], p[2]))

    def vert(self, p, bone):
        v = self.bm.verts.new(self.place(p))
        v[self.deform][self.groups.setdefault(bone, len(self.groups))] = 1.0
        return v

    def face(self, verts):
        f = self.bm.faces.new(verts)
        f.smooth = True
        return f

    # ----- Primitives (built for the right hand; the side flag mirrors them) -----

    def loft(self, a, b, up, profile, bone, rings=12, around=16, power=2.0):
        """
        A closed tube from a to b round its own axis: profile(t) gives the cross-section's half width and half
        height at t (0 at a, 1 at b), a superellipse of this power (2 is an ellipse, higher is squarer).
        """
        a, b = Vector(a), Vector(b)
        f = (b - a).normalized()
        u = (Vector(up) - f * Vector(up).dot(f)).normalized()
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
                x = math.copysign(abs(sn) ** e, sn) * rx
                z = math.copysign(abs(cs) ** e, cs) * rz
                row.append(self.vert(c + u * z + r * x, bone))
            grid.append(row)
        for j in range(rings):
            for i in range(around):
                self.face((grid[j][i], grid[j][(i + 1) % around], grid[j + 1][(i + 1) % around], grid[j + 1][i]))
        for row, end in ((grid[0], a), (grid[-1], b)):
            centre = self.vert(end, bone)
            centre.co = sum((v.co for v in row), Vector()) / len(row)
            for i in range(around):
                self.face((row[i], row[(i + 1) % around], centre))

    def capsule(self, a, b, ra, rb, bone, up=(0, 0, 1), around=12, flat=1.0):
        """A rounded tube from a to b, its ends domed (a finger's segment); flat squashes it top to bottom."""
        a, b = Vector(a), Vector(b)
        L = (b - a).length
        f = (b - a).normalized()
        start, end = a - f * ra, b + f * rb
        total = L + ra + rb

        def profile(t):
            s = t * total - ra
            if s < 0:
                r = math.sqrt(max(0.0, ra * ra - s * s))
            elif s > L:
                r = math.sqrt(max(0.0, rb * rb - (s - L) ** 2))
            else:
                r = mix(ra, rb, s / L)
            return max(r, 1e-4), max(r * flat, 1e-4)

        self.loft(start, end, up, profile, bone, rings=14, around=around)

    def torus(self, centre, axis, rx, rz, minor, bone, n=28, m=8, up=(0, 0, 1)):
        """A ring round `axis` (a cord, a rim): rx by rz across, its tube `minor` thick."""
        centre, axis = Vector(centre), Vector(axis).normalized()
        u = (Vector(up) - axis * Vector(up).dot(axis)).normalized()
        r = axis.cross(u)
        rings = []
        for i in range(n):
            th = 2 * math.pi * i / n
            dirv = u * math.cos(th) + r * math.sin(th)
            c = centre + u * (math.cos(th) * rz) + r * (math.sin(th) * rx)
            row = []
            for k in range(m):
                ph = 2 * math.pi * k / m
                row.append(self.vert(c + (dirv * math.cos(ph) + axis * math.sin(ph)) * minor, bone))
            rings.append(row)
        for i in range(n):
            for k in range(m):
                a, b = rings[i], rings[(i + 1) % n]
                self.face((a[k], b[k], b[(k + 1) % m], a[(k + 1) % m]))

    def ellipsoid(self, centre, radii, bone, up=(0, 0, 1), forward=(0, 1, 0), segs=16, rings=10):
        """A squashed sphere (a stone): radii along its right, forward and up."""
        made = bmesh.ops.create_uvsphere(self.bm, u_segments=segs, v_segments=rings, radius=1.0)
        f = Vector(forward).normalized()
        u = (Vector(up) - f * Vector(up).dot(f)).normalized()
        r = f.cross(u)
        for v in made["verts"]:
            v.co = self.place(Vector(centre) + r * (v.co.x * radii[0]) + f * (v.co.y * radii[1]) + u * (v.co.z * radii[2]))
            v[self.deform][self.groups.setdefault(bone, len(self.groups))] = 1.0
        for face in {f for v in made["verts"] for f in v.link_faces}:
            face.smooth = True

    def band(self, a, b, up, profile, bone, power=2.0, lift=0.0, thick=THICK, half=math.pi, t0=0.0, t1=1.0,
             rings=6, around=24, flare=0.0):
        """
        A plate that fits a loft exactly: the loft's own cross-section (profile, power) offset out by `lift`, from t0
        to t1 along it and `half` radians either side of `up`, `thick` thick, flaring out by `flare` toward t1. A
        closed solid, so it can be any part of the way round, or all of it (half = pi).
        """
        a, b = Vector(a), Vector(b)
        f = (b - a).normalized()
        u = (Vector(up) - f * Vector(up).dot(f)).normalized()
        r = f.cross(u)
        full = half >= math.pi - 1e-6
        n = around if full else around + 1

        def ring(t, off):
            rx, rz = profile(t)
            grow = flare * ((t - t0) / max(1e-6, t1 - t0)) ** 2
            rx, rz = rx + off + grow, rz + off + grow
            c = a.lerp(b, t)
            pts = []
            for i in range(n):
                th = (2 * math.pi * i / around) if full else (-half + 2 * half * i / around)
                cs, sn = math.cos(th), math.sin(th)
                e = 2.0 / power
                x = math.copysign(abs(sn) ** e, sn) * rx
                z = math.copysign(abs(cs) ** e, cs) * rz
                pts.append(self.vert(c + u * z + r * x, bone))
            return pts

        ts = [mix(t0, t1, j / rings) for j in range(rings + 1)]
        outer = [ring(t, lift) for t in ts]
        inner = [ring(t, lift - thick) for t in ts]
        segs = around if full else around
        for j in range(rings):
            for i in range(segs):
                i1 = (i + 1) % n
                self.face((outer[j][i], outer[j][i1], outer[j + 1][i1], outer[j + 1][i]))
                self.face((inner[j][i1], inner[j][i], inner[j + 1][i], inner[j + 1][i1]))
        if not full:
            for j in range(rings):
                self.face((outer[j][0], outer[j + 1][0], inner[j + 1][0], inner[j][0]))
                self.face((outer[j + 1][-1], outer[j][-1], inner[j][-1], inner[j + 1][-1]))
        for i in range(segs):
            i1 = (i + 1) % n
            self.face((outer[0][i1], outer[0][i], inner[0][i], inner[0][i1]))
            self.face((outer[-1][i], outer[-1][i1], inner[-1][i1], inner[-1][i]))

    def cone(self, base, tip, radius, bone, around=10):
        """A point (a claw tip): a cone from a round base to a tip, closed."""
        base, tip = Vector(base), Vector(tip)
        axis = (tip - base).normalized()
        side = axis.orthogonal().normalized()
        up = axis.cross(side)
        ring = [
            self.vert(base + (side * math.cos(2 * math.pi * k / around) + up * math.sin(2 * math.pi * k / around)) * radius, bone)
            for k in range(around)
        ]
        t = self.vert(tip, bone)
        b = self.vert(base, bone)
        for k in range(around):
            self.face((ring[k], ring[(k + 1) % around], t))
            self.face((ring[(k + 1) % around], ring[k], b))


# ---------- The hand ----------


def finger_points(name):
    x, back, lengths = FINGERS[name]
    k = Vector((x, PALM - back, 0.004))
    pts = [k]
    for L in lengths:
        pts.append(pts[-1] + Vector((0, L, 0)))
    return pts


def thumb_points():
    pts = [THUMB_BASE.copy()]
    for L in THUMB:
        pts.append(pts[-1] + THUMB_DIR * L)
    return pts


def tapered(r0, r1, flat=0.88):
    """A finger's cross-section: from r0 to r1, a little flatter top to bottom than wide."""
    return lambda t: (mix(r0, r1, t), mix(r0, r1, t) * flat)


def build_hand(m, side):
    """One hand into the builders `m` (by material), for side 1 (right) or -1 (left)."""
    S = "R" if side > 0 else "L"
    for b in m.values():
        b.side = side
    leather, lacquer, gold, jade, cord = m["leather"], m["lacquer"], m["gold"], m["jade"], m["cord"]
    up = (0, 0, 1)
    fore = f"forearm_{S}"
    hand = f"hand_{S}"

    # The forearm: the glove's sleeve, and over it a bracer of three overlapping lames, each gold-rimmed at its
    # wrist end, open in a narrow slot underneath where the sleeve shows; a jade stone set on top.
    a, b = (0, -FOREARM, 0), (0, 0.004, 0)

    def sleeve(t):
        return mix(0.04, 0.029, t ** 0.8), mix(0.035, 0.024, t ** 0.8)

    leather.loft(a, b, up, sleeve, fore, rings=10, around=24)
    for t0, t1 in ((0.0, 0.45), (0.42, 0.72), (0.69, 0.93)):
        lacquer.band(a, b, up, sleeve, fore, lift=0.0026, half=math.radians(158), t0=t0, t1=t1, rings=5, flare=0.0035)
        gold.band(a, b, up, sleeve, fore, lift=0.0026 + 0.0035 + 0.0012, thick=0.0026, half=math.radians(159),
                  t0=t1 - 0.012, t1=t1, rings=1)
    jade.ellipsoid((0, -0.19, 0.0405), (0.0105, 0.023, 0.0055), fore)
    gold.torus((0, -0.19, 0.0383), (0, 0, 1), 0.0122, 0.0248, 0.0017, fore, n=32, m=6, up=(0, 1, 0))

    # The wrist: cinnabar cord bound round the sleeve, and its knot on the outside.
    for k in range(3):
        y = -0.016 + k * 0.0056
        cord.torus((0, y, 0.0), (0, 1, 0), 0.0315, 0.0262, 0.0029, hand, n=32, m=7)
    cord.ellipsoid((0.034, -0.01, 0.0), (0.0045, 0.0065, 0.0065), hand)

    # The palm: the glove narrow at the wrist, broad at the knuckles; over its back a lacquer plate that fits it,
    # gold-rimmed at the knuckles, with a jade stone; then the knuckle guard.
    pa, pb = (0, -0.002, -0.003), (0, PALM, -0.003)

    def palm(t):
        w = mix(0.03, 0.046, min(1.0, t * 1.5))
        return w, mix(0.016, 0.0165, t)

    leather.loft(pa, pb, up, palm, hand, rings=10, around=28, power=2.6)
    lacquer.band(pa, pb, up, palm, hand, power=2.6, lift=0.0022, half=math.radians(80), t0=0.06, t1=0.8, rings=7)
    gold.band(pa, pb, up, palm, hand, power=2.6, lift=0.0042, thick=0.0024, half=math.radians(81), t0=0.76, t1=0.8, rings=1)
    jade.ellipsoid((0, 0.04, 0.0178), (0.0085, 0.011, 0.004), hand)
    gold.torus((0, 0.04, 0.0162), (0, 0, 1), 0.0094, 0.0119, 0.0015, hand, n=32, m=6, up=(0, 1, 0))
    lacquer.band(pa, pb, up, palm, hand, power=2.6, lift=0.0024, half=math.radians(76), t0=0.83, t1=1.0, rings=3,
                 flare=0.0012)

    # Fingers: glove segments, each with a lacquer plate over its back that fits it and a gold rim at its end;
    # gold claw tips curving down a little.
    for name in FINGERS:
        pts = finger_points(name)
        scale = 0.86 if name == "little" else 1.0
        for seg in range(3):
            bone = f"{name}_{S}_{seg + 1}"
            a, b = pts[seg], pts[seg + 1]
            r0 = FINGER_R[seg] * scale
            r1 = (FINGER_R[seg + 1] if seg < 2 else FINGER_R[2] * 0.82) * scale
            leather.capsule(a, b, r0, r1, bone, flat=0.88)
            shape = tapered(r0, r1)
            end = 0.86 if seg < 2 else 0.8
            lacquer.band(a, b, up, shape, bone, lift=0.0018, half=math.radians(82), t0=0.08, t1=end, rings=4, around=14,
                         flare=0.0008)
            gold.band(a, b, up, shape, bone, lift=0.0036, thick=0.0022, half=math.radians(83), t0=end - 0.07, t1=end,
                      rings=1, around=14)
            if seg == 2:
                d = (Vector(b) - Vector(a)).normalized()
                base = Vector(b) + Vector((0, -0.006, r1 * 0.6))
                gold.cone(base, base + d * 0.019 + Vector((0, 0, -0.008)), 0.0072 * scale, bone)

    # The thumb, the same way.
    pts = thumb_points()
    tup = Vector((0.35 * 1.0, 0.0, 1.0)).normalized()
    for seg in range(3):
        bone = f"thumb_{S}_{seg + 1}"
        a, b = pts[seg], pts[seg + 1]
        r0 = THUMB_R[seg]
        r1 = THUMB_R[seg + 1] if seg < 2 else THUMB_R[2] * 0.82
        leather.capsule(a, b, r0, r1, bone, up=tup, flat=0.9)
        shape = tapered(r0, r1, 0.9)
        end = 0.86 if seg < 2 else 0.8
        lacquer.band(a, b, tup, shape, bone, lift=0.0018, half=math.radians(82), t0=0.1, t1=end, rings=4, around=14,
                     flare=0.0008)
        gold.band(a, b, tup, shape, bone, lift=0.0036, thick=0.0022, half=math.radians(83), t0=end - 0.07, t1=end,
                  rings=1, around=14)
        if seg == 2:
            d = (Vector(b) - Vector(a)).normalized()
            base = Vector(b) - d * 0.006 + tup * (r1 * 0.6)
            gold.cone(base, base + d * 0.02 - tup * 0.008, 0.0078, bone)


# ---------- The skeleton ----------


def build_armature():
    data = bpy.data.armatures.new("hands")
    arm = bpy.data.objects.new("hands", data)
    bpy.context.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    eb = data.edit_bones

    def bone(name, head, tail, parent=None, connect=False, roll=0.0):
        e = eb.new(name)
        e.head = head
        e.tail = tail
        e.roll = roll
        if parent:
            e.parent = eb[parent]
            e.use_connect = connect
        return e

    for side in (1, -1):
        S = "R" if side > 0 else "L"

        def at(p):
            return Vector((p[0] * side + side * HAND_X, p[1], p[2]))

        bone(f"forearm_{S}", at((0, -FOREARM, 0)), at((0, 0, 0)))
        bone(f"hand_{S}", at((0, 0, 0)), at((-0.009, PALM, 0.004)), f"forearm_{S}", True)
        for name in FINGERS:
            pts = finger_points(name)
            for seg in range(3):
                bone(f"{name}_{S}_{seg + 1}", at(pts[seg]), at(pts[seg + 1]), f"hand_{S}" if seg == 0 else f"{name}_{S}_{seg}", seg > 0)
        pts = thumb_points()
        for seg in range(3):
            bone(f"thumb_{S}_{seg + 1}", at(pts[seg]), at(pts[seg + 1]), f"hand_{S}" if seg == 0 else f"thumb_{S}_{seg}", seg > 0, roll=side * 0.9)
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


# ---------- Materials ----------


def material(name, colour, metallic, roughness, emission=None, strength=0.0, coat=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*colour, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if coat:
        bsdf.inputs["Coat Weight"].default_value = coat
    if emission:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = strength
    return mat


MATERIALS = {
    # Dark, soft leather.
    "leather": dict(colour=(0.028, 0.02, 0.017), metallic=0.0, roughness=0.72),
    # Deep teal-black lacquer, glossy.
    "lacquer": dict(colour=(0.008, 0.03, 0.034), metallic=0.0, roughness=0.22, coat=0.6),
    # Gold, the HUD's pale gold warmed.
    "gold": dict(colour=(0.86, 0.62, 0.26), metallic=1.0, roughness=0.3),
    # Jade, with the faint glow of the HUD's jade.
    "jade": dict(colour=(0.09, 0.5, 0.33), metallic=0.0, roughness=0.12, emission=(0.22, 0.9, 0.6), strength=0.35),
    # Cinnabar cord.
    "cord": dict(colour=(0.5, 0.045, 0.025), metallic=0.0, roughness=0.65),
}


def to_object(builder, name, arm, mat):
    bmesh.ops.recalc_face_normals(builder.bm, faces=builder.bm.faces)
    mesh = bpy.data.meshes.new(name)
    builder.bm.to_mesh(mesh)
    builder.bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for group, index in sorted(builder.groups.items(), key=lambda g: g[1]):
        made = obj.vertex_groups.new(name=group)
        assert made.index == index
    obj.data.materials.append(mat)
    obj.parent = arm
    mod = obj.modifiers.new("skin", "ARMATURE")
    mod.object = arm
    return obj


def triangles(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def main():
    out_path = sys.argv[sys.argv.index("--") + 1 :][0]
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    arm = build_armature()

    builders = {name: Builder() for name in MATERIALS}
    for side in (1, -1):
        build_hand(builders, side)
    parts = []
    for name, spec in MATERIALS.items():
        parts.append(to_object(builders[name], f"hands_{name}", arm, material(f"hands_{name}", **spec)))
    for o in parts:
        print(o.name, triangles(o), "triangles", flush=True)
    print(f"hands: {sum(triangles(o) for o in parts)} triangles", flush=True)

    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_skins=True,
        export_animations=False,
        export_apply=False,
    )
    print("exported", out_path, flush=True)
    args = sys.argv[sys.argv.index("--") + 1 :]
    if len(args) > 1:
        preview(arm, args[1])


def pose(arm, side, curl, spread=0.0):
    """Curl a hand's fingers (radians a joint) and spread them a little; the thumb folds in less."""
    S = "R" if side > 0 else "L"
    for name, (x, _, _) in FINGERS.items():
        for seg in range(3):
            pb = arm.pose.bones[f"{name}_{S}_{seg + 1}"]
            pb.rotation_mode = "XYZ"
            pb.rotation_euler = (-curl * (1.0 if seg else 0.8), 0, (spread * x / 0.03) * side if seg == 0 else 0)
    for seg in range(3):
        pb = arm.pose.bones[f"thumb_{S}_{seg + 1}"]
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = (-curl * 0.5, 0, 0)


def preview(arm, path):
    """Render the hands posed, from where the player's eyes are and from close by."""
    base = path.rsplit(".", 1)[0]
    pose(arm, 1, 0.75)
    pose(arm, -1, 0.22, spread=0.08)
    # Wrists turned in a little, as hands held out in front.
    for S, turn in (("R", -0.35), ("L", 0.35)):
        pb = arm.pose.bones[f"forearm_{S}"]
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = (0.15, turn, 0)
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
    bg.inputs[1].default_value = 0.9
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 4.0
    sun.data.color = (1.0, 0.78, 0.55)
    sun.rotation_euler = (math.radians(70), math.radians(-25), math.radians(35))
    bpy.context.collection.objects.link(sun)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.lens = 24
    cam.data.clip_start = 0.01
    bpy.context.collection.objects.link(cam)
    scene.camera = cam
    views = {
        "first-person": ((0, -0.2, 0.17), (0, 0.12, -0.05)),
        "close": ((0.33, 0.1, 0.12), (0.2, 0.02, 0.0)),
        "side": ((0.42, -0.1, 0.04), (0.2, -0.06, 0.0)),
    }
    for name, (eye, target) in views.items():
        cam.location = Vector(eye)
        cam.rotation_euler = (Vector(target) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = f"{base}-{name}.png"
        bpy.ops.render.render(write_still=True)
        print("rendered", scene.render.filepath, flush=True)


main()
