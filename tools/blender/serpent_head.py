"""Builds the serpent's head in Blender, as a GLB: a Chinese dragon's head at the end of the body, carved in stone.

A long scaled skull and snout, heavy brows over smooth dark eyes, flared nostrils, two antler horns sweeping
back, a mane down the neck, long whiskers trailing from the lip, teeth, and a lower jaw with a beard; all
weathered stone, mossy where it faces the sky. The jaw is its own node, hinged where it meets the skull, so the
game can set how far it is open.

Run it headless:

    blender -b --factory-startup --python tools/blender/serpent_head.py -- public/models/serpent-head.glb

Blender's axes: x right, y toward the snout (the way the player runs), z up. The neck is at y = 0, a circle of the
body's radius, so the head joins the last segment of the body (tools/blender/serpent.py) without a seam. The export
turns y into the game's -z.

Nodes: "head" (skull, eyes, teeth, horns, mane, whiskers) and its child "jaw" (at the hinge: jaw, its teeth and the
beard). Rotating "jaw" about its x axis opens the mouth (negative opens).
"""

import math
import sys

import bmesh
import bpy
from mathutils import Vector

# ---------- Size (metres) ----------

# The body's radius, where the head joins it (must match RADIUS in serpent.py).
NECK_R = 5.5
LENGTH = 24.0
# The mouth's line, below the skull's centre, and where the jaw hinges (fraction of the length).
MOUTH_Z = -1.2
HINGE_T = 0.33

# Parts, for the skin's colours (stored on the vertices as "part").
SKIN, MOUTH, BELLY = 0.0, 1.0, 2.0


def smoothstep(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t


class Builder:
    """A bmesh with a per-vertex "part"."""

    def __init__(self):
        self.bm = bmesh.new()
        self.part = self.bm.verts.layers.float.new("part")

    def loft(self, rings, around, ring_at, part_at=None, cap_end=True, cap_start=False):
        """
        A skin through rings of points: ring_at(t, a) gives the point at t (0 to 1 along) and angle a (0 at the top,
        round toward +x). part_at(t, a) gives each vertex's part.
        """
        grid = []
        for j in range(rings + 1):
            t = j / rings
            row = []
            for i in range(around):
                a = 2 * math.pi * i / around
                v = self.bm.verts.new(ring_at(t, a))
                v[self.part] = part_at(t, a) if part_at else SKIN
                row.append(v)
            grid.append(row)
        for j in range(rings):
            for i in range(around):
                f = self.bm.faces.new(
                    (grid[j][i], grid[j][(i + 1) % around], grid[j + 1][(i + 1) % around], grid[j + 1][i])
                )
                f.smooth = True
        if cap_start:
            self.bm.faces.new(list(reversed(grid[0]))).smooth = True
        if cap_end:
            end = grid[-1]
            centre = sum((v.co for v in end), Vector()) / len(end)
            tip = self.bm.verts.new(centre)
            tip[self.part] = end[0][self.part]
            for i in range(around):
                self.bm.faces.new((end[i], end[(i + 1) % around], tip)).smooth = True
        return grid

    def tube(self, points, radius, around=8, part=SKIN, flat=1.0):
        """A tapered tube through points (a Catmull-Rom curve); radius(t) for t in 0..1; flat squashes it."""
        pts = [Vector(p) for p in points]
        steps = max(8, 4 * (len(pts) - 1))
        samples = []
        for r in range(steps + 1):
            t = r / steps * (len(pts) - 1)
            i = min(int(t), len(pts) - 2)
            f = t - i
            a, b = pts[i], pts[i + 1]
            p0 = pts[max(i - 1, 0)]
            p3 = pts[min(i + 2, len(pts) - 1)]
            samples.append(
                0.5
                * (
                    2 * a
                    + (b - p0) * f
                    + (2 * p0 - 5 * a + 4 * b - p3) * f * f
                    + (3 * a - p0 - 3 * b + p3) * f * f * f
                )
            )
        side = Vector((1, 0, 0))
        rings = []
        for n, p in enumerate(samples):
            ahead = (samples[min(n + 1, steps)] - samples[max(n - 1, 0)]).normalized()
            up = ahead.cross(side)
            if up.length < 1e-4:
                up = ahead.orthogonal()
            up.normalize()
            side = up.cross(ahead).normalized()
            r = radius(n / steps)
            ring = []
            for k in range(around):
                ang = 2 * math.pi * k / around
                v = self.bm.verts.new(p + (side * math.cos(ang) * flat + up * math.sin(ang)) * r)
                v[self.part] = part
                ring.append(v)
            rings.append(ring)
        for a, b in zip(rings, rings[1:]):
            for k in range(around):
                self.bm.faces.new((a[k], a[(k + 1) % around], b[(k + 1) % around], b[k])).smooth = True
        tip = self.bm.verts.new(samples[-1] + (samples[-1] - samples[-2]).normalized() * radius(1.0))
        tip[self.part] = part
        for k in range(around):
            self.bm.faces.new((rings[-1][k], rings[-1][(k + 1) % around], tip)).smooth = True
        self.bm.faces.new(list(reversed(rings[0])))

    def cone(self, base, tip, r, around=6, part=SKIN):
        """A tooth: a cone from base to tip."""
        base, tip = Vector(base), Vector(tip)
        axis = (tip - base).normalized()
        side = axis.orthogonal().normalized()
        up = axis.cross(side)
        ring = []
        for k in range(around):
            ang = 2 * math.pi * k / around
            v = self.bm.verts.new(base + (side * math.cos(ang) + up * math.sin(ang)) * r)
            v[self.part] = part
            ring.append(v)
        t = self.bm.verts.new(tip)
        t[self.part] = part
        for k in range(around):
            self.bm.faces.new((ring[k], ring[(k + 1) % around], t)).smooth = True
        self.bm.faces.new(list(reversed(ring)))

    def blade(self, base, out, back, height, width, thick, part=SKIN, curl=1.6):
        """A fin like the body's spikes: out from base along `out`, swept toward `back`."""
        out, back = Vector(out).normalized(), Vector(back).normalized()
        steps, around = 10, 8
        rings = []
        for k in range(steps + 1):
            f = k / steps
            centre = Vector(base) + out * (height * f) + back * (curl * f**1.7)
            w = width * (1 - f) ** 0.85 * 0.5 + 0.015
            t = thick * (1 - f) * 0.5 + 0.01
            along = (back + out * (0.6 * f)).normalized()
            across = out.cross(along).normalized()
            ring = []
            for i in range(around):
                a = 2 * math.pi * i / around
                v = self.bm.verts.new(centre + along * (math.cos(a) * w) + across * (math.sin(a) * t))
                v[self.part] = part
                ring.append(v)
            rings.append(ring)
        for a, b in zip(rings, rings[1:]):
            for i in range(around):
                self.bm.faces.new((a[i], a[(i + 1) % around], b[(i + 1) % around], b[i])).smooth = True
        tip = self.bm.verts.new(rings[-1][0].co.lerp(rings[-1][around // 2].co, 0.5))
        tip[self.part] = part
        for i in range(around):
            self.bm.faces.new((rings[-1][i], rings[-1][(i + 1) % around], tip)).smooth = True
        self.bm.faces.new(list(reversed(rings[0])))


# ---------- The skull ----------


def width(t):
    """Half the skull's width at t: full at the neck, broad cheeks, a long narrowing snout."""
    w = mix(NECK_R, 6.0, smoothstep(0.0, 0.35, t))
    w = mix(w, 2.6, smoothstep(0.42, 0.9, t))
    return mix(w, 1.6, smoothstep(0.9, 1.0, t))


def top(t):
    """The skull's height above the centre at t: the brow highest, sloping down the snout."""
    h = mix(NECK_R, 6.2, smoothstep(0.0, 0.42, t))
    h = mix(h, 2.2, smoothstep(0.5, 0.92, t))
    return mix(h, 1.4, smoothstep(0.92, 1.0, t))


def underside(t):
    """How far below the centre the skull goes at t: the neck's full circle, then the palate above the jaw."""
    return mix(NECK_R, -MOUTH_Z, smoothstep(HINGE_T - 0.08, HINGE_T + 0.1, t))


def skull_point(t, a):
    y = t * LENGTH
    s, c = math.sin(a), math.cos(a)
    # Squarer toward the snout, round at the neck.
    p = mix(1.0, 0.7, smoothstep(0.3, 0.9, t))
    sx = math.copysign(abs(s) ** p, s)
    x = width(t) * sx
    if c >= 0:
        z = top(t) * math.copysign(abs(c) ** p, c)
        # Brows: ridges over the eyes.
        from_top = a if a < math.pi else 2 * math.pi - a
        brow = math.exp(-(((t - 0.48) / 0.08) ** 2)) * math.exp(-(((from_top - 0.95) / 0.3) ** 2))
        z += 2.4 * brow
        x += math.copysign(0.8 * brow, s)
        # Nostrils: two swellings on the snout's top.
        nose = math.exp(-(((t - 0.9) / 0.035) ** 2)) * math.exp(-(((abs(math.atan2(s, c))) - 0.45) / 0.18) ** 2)
        z += 0.6 * nose
    else:
        z = -underside(t) * abs(c) ** p
    return Vector((x, y, z))


def skull_part(t, a):
    if math.cos(a) < -0.2 and t > HINGE_T:
        return MOUTH
    return SKIN


# ---------- The jaw (in the hinge's own space) ----------

HINGE = Vector((0.0, HINGE_T * LENGTH, MOUTH_Z))


def jaw_point(t, a):
    """The jaw from the hinge (t = 0) to the chin (t = 1), as a slab under the mouth's line."""
    span = (1.0 - HINGE_T - 0.04) * LENGTH
    y = t * span
    w = width(HINGE_T + t * (1 - HINGE_T - 0.04)) * 0.9
    depth = mix(3.2, 1.3, smoothstep(0.0, 1.0, t))
    s, c = math.sin(a), math.cos(a)
    x = w * math.copysign(abs(s) ** 0.8, s)
    # Flat on top (the mouth), round underneath.
    z = -depth * 0.5 * (1 - c) if c < 0 else -0.15 * (1 - c)
    return Vector((x, y, z))


def jaw_part(t, a):
    if math.cos(a) > 0.2:
        return MOUTH
    if math.cos(a) < -0.5:
        return BELLY
    return SKIN


# ---------- Building ----------


def build_skull():
    b = Builder()
    b.loft(56, 48, skull_point, skull_part, cap_start=True)
    return b


def build_eyes():
    b = Builder()
    for side in (-1, 1):
        t = 0.5
        # On the skull's side, under the brow, standing half out of it.
        centre = Vector((side * width(t) * 0.92, t * LENGTH, 2.1))
        made = bmesh.ops.create_uvsphere(b.bm, u_segments=16, v_segments=10, radius=0.85)
        for v in made["verts"]:
            v.co = Vector((v.co.x * 0.8, v.co.y, v.co.z * 0.75)) + centre
    for f in b.bm.faces:
        f.smooth = True
    return b


def build_teeth():
    b = Builder()
    for side in (-1, 1):
        for k in range(9):
            t = mix(0.5, 0.93, k / 8)
            x = side * width(t) * 0.82
            base = (x, t * LENGTH, MOUTH_Z + 0.2)
            long = 1.9 if k == 7 else 0.9
            b.cone(base, (x * 0.97, t * LENGTH + 0.1, MOUTH_Z - long), 0.28 if k == 7 else 0.2)
    return b


def build_gold():
    """Horns, mane and whiskers."""
    b = Builder()
    for side in (-1, 1):
        # Antler horns: from the back of the skull, sweeping back and up, with a tine part way.
        root = Vector((side * 2.3, 0.36 * LENGTH, top(0.36) - 0.4))
        horn = [
            root,
            root + Vector((side * 0.8, -2.0, 2.6)),
            root + Vector((side * 1.6, -5.5, 4.6)),
            root + Vector((side * 2.0, -9.5, 5.6)),
            root + Vector((side * 2.2, -13.0, 5.4)),
        ]
        b.tube(horn, lambda t: mix(0.75, 0.08, t), around=10)
        fork = root + Vector((side * 1.3, -4.5, 4.1))
        b.tube([fork, fork + Vector((side * 1.2, -0.5, 2.6)), fork + Vector((side * 1.6, -1.8, 4.2))], lambda t: mix(0.4, 0.05, t))
        # Whiskers: from the upper lip, out to the side and trailing back, drooping.
        lip = Vector((side * width(0.9) * 0.95, 0.9 * LENGTH, 0.0))
        whisker = [
            lip,
            lip + Vector((side * 3.0, -1.5, -0.6)),
            lip + Vector((side * 6.5, -5.0, -2.0)),
            lip + Vector((side * 8.5, -10.0, -3.6)),
            lip + Vector((side * 9.0, -15.0, -4.2)),
        ]
        b.tube(whisker, lambda t: mix(0.32, 0.04, t), around=7)
        # Cheek frills: fins swept back from the cheeks.
        for k in range(3):
            t = 0.3 - 0.06 * k
            base = Vector((side * width(t) * 0.92, t * LENGTH, 1.0 - 0.6 * k))
            b.blade(base, (side * 1.0, 0.0, 0.25), (0, -1, 0), 3.4 - 0.4 * k, 2.0, 0.35, curl=2.4)
    # The mane: blades down the top of the skull and the neck.
    for k in range(7):
        t = 0.42 - 0.06 * k
        y = t * LENGTH
        z = top(t) - 0.25
        b.blade((0, y, z), (0, -0.25, 1), (0, -1, 0), 3.6 + 0.3 * k, 2.4, 0.4, curl=2.6)
        for side in (-1, 1):
            b.blade((side * 2.0, y - 0.5, z - 0.8), (side * 0.6, -0.2, 1), (0, -1, 0), 2.8, 1.8, 0.32, curl=2.2)
    return b


def build_jaw():
    b = Builder()
    b.loft(36, 36, jaw_point, jaw_part)
    return b


def build_jaw_teeth():
    b = Builder()
    span = (1.0 - HINGE_T - 0.04) * LENGTH
    for side in (-1, 1):
        for k in range(8):
            f = mix(0.3, 0.93, k / 7)
            w = width(HINGE_T + f * (1 - HINGE_T - 0.04)) * 0.9 * 0.8
            y = f * span
            long = 1.5 if k == 6 else 0.75
            b.cone((side * w, y, -0.1), (side * w * 0.96, y + 0.1, long), 0.24 if k == 6 else 0.18)
    return b


def build_beard():
    b = Builder()
    span = (1.0 - HINGE_T - 0.04) * LENGTH
    for k in range(5):
        f = 0.55 + 0.1 * k
        y = f * span
        for side in (-1, 0, 1):
            depth = mix(3.2, 1.3, f)
            base = (side * 1.0, y, -depth * 0.95)
            b.blade(base, (side * 0.3, -0.3, -1), (0, -1, 0), 2.6 + 0.3 * k, 1.6, 0.3, curl=2.0)
    return b


def to_object(builder, name, parent=None):
    mesh = bpy.data.meshes.new(name)
    builder.bm.to_mesh(mesh)
    builder.bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


# ---------- Materials ----------


def skin_material(name):
    """
    Carved stone scales over the whole skin: weathered grey plates with worn, paler edges, a darker belly and mouth,
    and moss on the surfaces that face the sky, like the body's (tools/blender/serpent.py).
    """
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    links.new(bsdf.outputs[0], out.inputs[0])
    coord = nodes.new("ShaderNodeTexCoord")

    cells = nodes.new("ShaderNodeTexVoronoi")
    cells.feature = "F1"
    cells.inputs["Scale"].default_value = 1.9
    links.new(coord.outputs["Object"], cells.inputs["Vector"])
    edges = nodes.new("ShaderNodeTexVoronoi")
    edges.feature = "DISTANCE_TO_EDGE"
    edges.inputs["Scale"].default_value = 1.9
    links.new(coord.outputs["Object"], edges.inputs["Vector"])

    # Each plate's own shade of weathered stone, cool grey to warm.
    shade = nodes.new("ShaderNodeMix")
    shade.data_type = "RGBA"
    links.new(cells.outputs["Color"], shade.inputs[0])
    shade.inputs[6].default_value = (0.19, 0.19, 0.18, 1)
    shade.inputs[7].default_value = (0.29, 0.25, 0.20, 1)

    # Worn, paler edges where plates meet.
    rim = nodes.new("ShaderNodeMapRange")
    rim.clamp = True
    links.new(edges.outputs["Distance"], rim.inputs["Value"])
    rim.inputs["From Min"].default_value = 0.0
    rim.inputs["From Max"].default_value = 0.05
    rim.inputs["To Min"].default_value = 0.45
    rim.inputs["To Max"].default_value = 0.0
    worn = nodes.new("ShaderNodeMix")
    worn.data_type = "RGBA"
    links.new(rim.outputs[0], worn.inputs[0])
    links.new(shade.outputs[2], worn.inputs[6])
    worn.inputs[7].default_value = (0.40, 0.38, 0.34, 1)

    # Moss where the stone faces the sky, in patches.
    normal = nodes.new("ShaderNodeNewGeometry")
    up = nodes.new("ShaderNodeSeparateXYZ")
    links.new(normal.outputs["Normal"], up.inputs[0])
    patches = nodes.new("ShaderNodeTexNoise")
    patches.inputs["Scale"].default_value = 0.45
    patches.inputs["Detail"].default_value = 6.0
    links.new(coord.outputs["Object"], patches.inputs["Vector"])
    facing = nodes.new("ShaderNodeMath")
    facing.operation = "MULTIPLY_ADD"
    links.new(up.outputs["Z"], facing.inputs[0])
    facing.inputs[1].default_value = 0.35
    links.new(patches.outputs["Fac"], facing.inputs[2])
    moss_amount = nodes.new("ShaderNodeMapRange")
    moss_amount.clamp = True
    links.new(facing.outputs[0], moss_amount.inputs["Value"])
    moss_amount.inputs["From Min"].default_value = 0.68
    moss_amount.inputs["From Max"].default_value = 0.82
    moss = nodes.new("ShaderNodeMix")
    moss.data_type = "RGBA"
    links.new(moss_amount.outputs[0], moss.inputs[0])
    links.new(worn.outputs[2], moss.inputs[6])
    moss.inputs[7].default_value = (0.08, 0.12, 0.02, 1)

    # Parts: the mouth and the belly darker stone.
    part = nodes.new("ShaderNodeAttribute")
    part.attribute_name = "part"
    is_mouth = nodes.new("ShaderNodeMath")
    is_mouth.operation = "COMPARE"
    links.new(part.outputs["Fac"], is_mouth.inputs[0])
    is_mouth.inputs[1].default_value = MOUTH
    is_mouth.inputs[2].default_value = 0.5
    is_belly = nodes.new("ShaderNodeMath")
    is_belly.operation = "COMPARE"
    links.new(part.outputs["Fac"], is_belly.inputs[0])
    is_belly.inputs[1].default_value = BELLY
    is_belly.inputs[2].default_value = 0.5
    belly = nodes.new("ShaderNodeMix")
    belly.data_type = "RGBA"
    links.new(is_belly.outputs[0], belly.inputs[0])
    links.new(moss.outputs[2], belly.inputs[6])
    belly.inputs[7].default_value = (0.14, 0.135, 0.12, 1)
    mouth = nodes.new("ShaderNodeMix")
    mouth.data_type = "RGBA"
    links.new(is_mouth.outputs[0], mouth.inputs[0])
    links.new(belly.outputs[2], mouth.inputs[6])
    mouth.inputs[7].default_value = (0.05, 0.045, 0.04, 1)
    links.new(mouth.outputs[2], bsdf.inputs["Base Color"])

    rough = nodes.new("ShaderNodeMapRange")
    rough.clamp = True
    links.new(rim.outputs[0], rough.inputs["Value"])
    rough.inputs["To Min"].default_value = 0.9
    rough.inputs["To Max"].default_value = 0.78
    links.new(rough.outputs[0], bsdf.inputs["Roughness"])

    # Relief: each plate domed, sunk at its edges.
    height = nodes.new("ShaderNodeMapRange")
    height.clamp = True
    links.new(edges.outputs["Distance"], height.inputs["Value"])
    height.inputs["From Min"].default_value = 0.0
    height.inputs["From Max"].default_value = 0.25
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.9
    bump.inputs["Distance"].default_value = 0.08
    links.new(height.outputs[0], bump.inputs["Height"])
    links.new(bump.outputs[0], bsdf.inputs["Normal"])
    return mat


def plain_material(name, colour, metallic, roughness, emission=None, strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*colour, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = strength
    return mat


def unwrap(obj):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004)
    bpy.ops.object.mode_set(mode="OBJECT")


def bake(obj, mat, size):
    """Bake the skin's procedural look into images (colour, roughness, normals) and use those instead."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 2
    nodes = mat.node_tree.nodes
    for o in bpy.context.selected_objects:
        o.select_set(False)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    images = {}

    def run(kind, name, px, non_color, **kw):
        img = bpy.data.images.new(name, px, px)
        if non_color:
            img.colorspace_settings.name = "Non-Color"
        node = nodes.new("ShaderNodeTexImage")
        node.image = img
        nodes.active = node
        node.select = True
        bpy.ops.object.bake(type=kind, margin=8, use_clear=True, **kw)
        img.pack()
        nodes.remove(node)
        images[name] = img
        print("baked", name, flush=True)

    run("DIFFUSE", f"{mat.name}_base_color", size, False, pass_filter={"COLOR"})
    run("ROUGHNESS", f"{mat.name}_roughness", size // 2, True)
    run("NORMAL", f"{mat.name}_normal", size, True, normal_space="TANGENT")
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
    bsdf.inputs["Metallic"].default_value = 0.0


def triangles(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def main():
    out_path = sys.argv[sys.argv.index("--") + 1 :][0]
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()

    head = bpy.data.objects.new("head", None)
    bpy.context.collection.objects.link(head)
    jaw = bpy.data.objects.new("jaw", None)
    bpy.context.collection.objects.link(jaw)
    jaw.parent = head
    jaw.location = HINGE

    # All stone: the horns, mane and beard a darker carving, the teeth paler, the eyes smooth dark stone.
    gold = plain_material("head_gold", (0.17, 0.16, 0.14), 0.0, 0.88)
    ivory = plain_material("head_teeth", (0.36, 0.34, 0.30), 0.0, 0.8)
    eye = plain_material("head_eyes", (0.07, 0.065, 0.06), 0.0, 0.45)

    skull = to_object(build_skull(), "head_skin", head)
    skin = skin_material("head_skin")
    skull.data.materials.append(skin)
    unwrap(skull)
    bake(skull, skin, 2048)

    jaw_skin = to_object(build_jaw(), "jaw_skin", jaw)
    jaw_mat = skin_material("jaw_skin")
    jaw_skin.data.materials.append(jaw_mat)
    unwrap(jaw_skin)
    bake(jaw_skin, jaw_mat, 1024)

    parts = [skull, jaw_skin]
    for builder, name, mat, parent in (
        (build_eyes(), "head_eyes", eye, head),
        (build_teeth(), "head_teeth", ivory, head),
        (build_gold(), "head_gold", gold, head),
        (build_jaw_teeth(), "jaw_teeth", ivory, jaw),
        (build_beard(), "jaw_gold", gold, jaw),
    ):
        obj = to_object(builder, name, parent)
        obj.data.materials.append(mat)
        parts.append(obj)

    for o in parts:
        print(o.name, triangles(o), "triangles", flush=True)
    print(f"head: {sum(triangles(o) for o in parts)} triangles", flush=True)

    bpy.ops.object.select_all(action="SELECT")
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


main()
