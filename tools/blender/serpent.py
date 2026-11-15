"""Builds one segment of the serpent's body in Blender, as a GLB.

The serpent is colossal: the player runs along its back. The game repeats this segment along the serpent's path
and bends it to the path on the GPU (src/game/Serpent.ts), so the segment is built straight and made to tile:
its two ends match, and its textures repeat seamlessly along it.

What is in it:
- serpent_body: a light tube (about 2,000 triangles), its look baked from a heavy copy with real scales carved
  into it (overlapping, rounded scales like a carp's, rising toward their free edge, with bronze-gold rims) and
  long plates under the belly. Baked: base colour, roughness and a tangent-space normal map.
- serpent_spikes: golden spikes along both flanks, swept back toward the tail, as real geometry.

Run it headless:

    blender -b --factory-startup --python tools/blender/serpent.py -- public/models/serpent-segment.glb

Blender's axes: x right, y toward the head (the way the player runs), z up. The export turns y into the game's -z.
The segment's length and radius are written into the GLB (the body's extras), so the game reads them from here.
"""

import math
import random
import sys

import bmesh
import bpy
from mathutils import Vector

# ---------- Size (metres) ----------

RADIUS = 5.5
LENGTH = 8.0
# The light tube: sides round it and rings along it.
SIDES = 64
RINGS = 16
# The heavy copy the scales are carved into, and baked from.
HIGH_SIDES = 720
HIGH_RINGS = 240

# Scales: rows along the segment (so the pattern repeats exactly each segment) and scales round the body.
ROWS = 10
AROUND = 36
# How high a scale stands at its free edge, in metres.
SCALE_HEIGHT = 0.07
# Scales cover the back and flanks up to this angle from the top; below that, the belly's plates.
BELLY_FROM = math.radians(118)

# Spikes: on each flank at this angle from the top, this many a segment, this tall.
SPIKE_ANGLE = math.radians(64)
SPIKE_AT = (2.0, 6.0)
SPIKE_HEIGHT = 3.3
SPIKE_WIDTH = 2.3
SPIKE_THICKNESS = 0.42

# Textures: across (round the body) and along.
BAKE_SIZE = (2048, 512)
ROUGH_SIZE = (1024, 256)


def smoothstep(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def hash01(*ints):
    """A repeatable random number in [0, 1) for a scale."""
    h = 2166136261
    for i in ints:
        h = ((h ^ (i & 0xFFFFFFFF)) * 16777619) & 0xFFFFFFFF
    h ^= h >> 13
    h = (h * 1274126177) & 0xFFFFFFFF
    return (h & 0xFFFFFF) / float(0x1000000)


# ---------- The scales, as a height over the body's surface ----------

ROW = LENGTH / ROWS
WIDTH = 2 * math.pi * RADIUS / AROUND


def scale_at(theta, y):
    """
    The scale over the point `theta` radians round from the top, `y` along the segment.

    Each scale is a rounded plate: tucked under the row ahead at its root (head side), rising toward its free edge
    (tail side), domed across. Where plates overlap, the higher one shows. Returns (height 0..1, rim 0..1, id),
    where rim is 1 on a plate's raised edge, and id picks the plate's own shade; height 0 is the gap between plates.
    """
    a = theta * RADIUS
    best = (0.0, 0.0, 0.0)
    r0 = math.floor(y / ROW)
    for r in (r0 - 1, r0, r0 + 1):
        offset = WIDTH * 0.5 if r % 2 else 0.0
        # Root on the head side (tucked under the row ahead), free edge on the tail side.
        root = (r + 1) * ROW + 0.35 * ROW
        edge = r * ROW - 0.12 * ROW
        t = (root - y) / (root - edge)
        if t < 0.0 or t > 1.0:
            continue
        c0 = math.floor((a - offset) / WIDTH)
        for c in (c0 - 1, c0, c0 + 1):
            centre = offset + (c + 0.5) * WIDTH
            s = (a - centre) / (WIDTH * 0.64)
            # The free edge is round; the rest of the plate is straight-sided.
            lim = 1.0 if t < 0.4 else math.sqrt(max(0.0, 1.0 - ((t - 0.4) / 0.6) ** 2))
            margin = lim - abs(s)
            if margin <= 0.0:
                continue
            h = (0.3 + 0.7 * t) * (1.0 - 0.3 * s * s)
            bevel = smoothstep(0.0, 0.16, margin)
            h *= 0.55 + 0.45 * bevel
            if h > best[0]:
                rim = (1.0 - smoothstep(0.02, 0.2, margin)) * smoothstep(0.35, 0.75, t)
                # Rows repeat every segment, and columns every turn, so the pattern tiles.
                best = (h, rim, hash01(r % ROWS, c % AROUND))
    return best


def belly_at(theta, y):
    """Under the belly: long smooth plates across it, one a row. Returns (height, rim, id)."""
    r = math.floor(y / ROW)
    t = (y - r * ROW) / ROW
    h = 0.35 + 0.4 * smoothstep(0.0, 0.85, t) - 0.75 * smoothstep(0.88, 1.0, t)
    rim = smoothstep(0.82, 0.95, t)
    return max(0.0, h), rim * 0.5, hash01(r % ROWS, 977)


def surface_at(theta, y):
    if abs(theta) < BELLY_FROM:
        return scale_at(theta, y)
    return belly_at(theta, y)


# ---------- Geometry ----------


def ring_point(theta, y, r=RADIUS):
    """A point on the body: theta from the top, toward +x first."""
    return Vector((r * math.sin(theta), y, r * math.cos(theta)))


def build_tube(sides, rings, carve):
    """
    The body's tube, open at both ends, with a seam under the belly. UVs: u round the body (0 and 1 under the
    belly), v along it (0 to 1 over the segment), so the textures repeat from one segment to the next.
    If `carve`, the scales are carved into it and their colours and roughness are stored on its vertices.
    """
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    grid = []
    colours = []
    rough = []
    for j in range(rings + 1):
        y = LENGTH * j / rings
        row = []
        for i in range(sides + 1):
            u = i / sides
            theta = (u - 0.5) * 2 * math.pi
            if carve:
                h, rim, pick = surface_at(theta, y)
                v = bm.verts.new(ring_point(theta, y, RADIUS + h * SCALE_HEIGHT))
                colours.append(scale_colour(theta, h, rim, pick))
                rough.append(scale_roughness(h, rim))
            else:
                v = bm.verts.new(ring_point(theta, y))
            row.append(v)
        grid.append(row)
    for j in range(rings):
        for i in range(sides):
            a, b = grid[j][i], grid[j][i + 1]
            c, d = grid[j + 1][i + 1], grid[j + 1][i]
            f = bm.faces.new((a, b, c, d))
            f.smooth = True
            for loop, (ii, jj) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                loop[uv].uv = (ii / sides, jj / rings)
    bm.normal_update()
    return bm, colours, rough


# Colours, in linear space: deep sea-blue and teal scales with a sheen, bronze-gold rims, dark gaps, a pale belly.
BLUE = (0.022, 0.075, 0.20)
TEAL = (0.025, 0.14, 0.17)
SLATE = (0.045, 0.07, 0.12)
GOLD = (0.62, 0.40, 0.10)
GAP = (0.006, 0.008, 0.014)
BELLY = (0.30, 0.25, 0.16)


def mix(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def scale_colour(theta, h, rim, pick):
    if abs(theta) >= BELLY_FROM:
        c = mix(BELLY, GOLD, 0.15 * pick)
        c = mix(c, mix(BELLY, GAP, 0.6), rim)
    else:
        c = mix(BLUE, TEAL, pick)
        c = mix(c, SLATE, max(0.0, pick - 0.7) * 1.5)
        # Brighter toward the plate's raised edge, as it catches the light.
        c = mix(c, mix(c, TEAL, 0.5), min(1.0, h))
        c = mix(c, GOLD, rim * 0.85)
    # Dark in the gaps between plates.
    return mix(GAP, c, smoothstep(0.0, 0.35, h))


def scale_roughness(h, rim):
    r = 0.38 - 0.18 * rim
    return r + (0.75 - r) * (1.0 - smoothstep(0.0, 0.35, h))


def to_object(bm, name):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def build_spikes():
    """Golden spikes on both flanks: a blade swept back toward the tail, curling at its tip."""
    bm = bmesh.new()
    steps, around = 14, 10
    for y0 in SPIKE_AT:
        for side in (-1, 1):
            theta = side * SPIKE_ANGLE
            base = ring_point(theta, y0, RADIUS - 0.15)
            out = Vector((math.sin(theta), 0.0, math.cos(theta)))
            back = Vector((0.0, -1.0, 0.0))
            rings = []
            for k in range(steps + 1):
                f = k / steps
                # Out from the body, sweeping back more and more toward the tip.
                centre = base + out * (SPIKE_HEIGHT * f) + back * (1.9 * f ** 1.7)
                w = SPIKE_WIDTH * (1 - f) ** 0.85 * 0.5 + 0.02
                t = SPIKE_THICKNESS * (1 - f) * 0.5 + 0.012
                # The blade's long axis leans with its sweep, so it stays a fin rather than a post.
                along = (back * 1.0 + out * (0.6 * f)).normalized()
                across = out.cross(along).normalized()
                ring = []
                for i in range(around):
                    a = 2 * math.pi * i / around
                    p = centre + along * (math.cos(a) * w) + across * (math.sin(a) * t)
                    ring.append(bm.verts.new(p))
                rings.append(ring)
            for k in range(steps):
                for i in range(around):
                    a, b = rings[k][i], rings[k][(i + 1) % around]
                    c, d = rings[k + 1][(i + 1) % around], rings[k + 1][i]
                    bm.faces.new((a, b, c, d)).smooth = True
            tip = bm.verts.new(rings[-1][0].co.lerp(rings[-1][around // 2].co, 0.5))
            for i in range(around):
                bm.faces.new((rings[-1][i], rings[-1][(i + 1) % around], tip)).smooth = True
    bm.normal_update()
    return bm


# ---------- Materials and baking ----------


def carved_material():
    """The heavy copy's look: its vertices' colours and roughness, as stored when it was carved."""
    mat = bpy.data.materials.new("serpent_carved")
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    links.new(bsdf.outputs[0], out.inputs[0])
    col = nodes.new("ShaderNodeVertexColor")
    col.layer_name = "colour"
    links.new(col.outputs["Color"], bsdf.inputs["Base Color"])
    rough = nodes.new("ShaderNodeAttribute")
    rough.attribute_name = "rough"
    links.new(rough.outputs["Fac"], bsdf.inputs["Roughness"])
    return mat


def body_material():
    mat = bpy.data.materials.new("serpent_body")
    mat.use_nodes = True
    return mat


def spike_material():
    mat = bpy.data.materials.new("serpent_spikes")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.85, 0.58, 0.20, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.85
    bsdf.inputs["Roughness"].default_value = 0.36
    return mat


def store_attributes(obj, colours, rough):
    mesh = obj.data
    col = mesh.color_attributes.new("colour", "FLOAT_COLOR", "POINT")
    flat = []
    for c in colours:
        flat.extend((c[0], c[1], c[2], 1.0))
    col.data.foreach_set("color", flat)
    attr = mesh.attributes.new("rough", "FLOAT", "POINT")
    attr.data.foreach_set("value", rough)


def bake_from(high, low, mat):
    """Bake the heavy copy's colour, roughness and relief onto the light tube, and give it those images."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 2
    nodes = mat.node_tree.nodes
    images = {}

    for o in bpy.context.selected_objects:
        o.select_set(False)
    high.select_set(True)
    low.select_set(True)
    bpy.context.view_layer.objects.active = low

    def run(kind, name, size, non_color, **kw):
        img = bpy.data.images.new(name, size[0], size[1])
        if non_color:
            img.colorspace_settings.name = "Non-Color"
        node = nodes.new("ShaderNodeTexImage")
        node.image = img
        nodes.active = node
        node.select = True
        bpy.ops.object.bake(
            type=kind,
            margin=8,
            use_clear=True,
            use_selected_to_active=True,
            cage_extrusion=0.12,
            max_ray_distance=0.3,
            **kw,
        )
        img.pack()
        nodes.remove(node)
        images[name] = img
        print("baked", name, flush=True)

    run("DIFFUSE", "serpent_base_color", BAKE_SIZE, False, pass_filter={"COLOR"})
    run("ROUGHNESS", "serpent_roughness", ROUGH_SIZE, True)
    run("NORMAL", "serpent_normal", BAKE_SIZE, True, normal_space="TANGENT")

    nodes.clear()
    links = mat.node_tree.links
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    links.new(bsdf.outputs[0], out.inputs[0])

    def tex(name):
        t = nodes.new("ShaderNodeTexImage")
        t.image = images[name]
        return t

    links.new(tex("serpent_base_color").outputs[0], bsdf.inputs["Base Color"])
    links.new(tex("serpent_roughness").outputs[0], bsdf.inputs["Roughness"])
    nmap = nodes.new("ShaderNodeNormalMap")
    links.new(tex("serpent_normal").outputs[0], nmap.inputs["Color"])
    links.new(nmap.outputs[0], bsdf.inputs["Normal"])
    # The scales are not metal: their sheen is their low roughness.
    bsdf.inputs["Metallic"].default_value = 0.0


def triangles(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def main():
    args = sys.argv[sys.argv.index("--") + 1 :]
    out_path = args[0]
    random.seed(7)

    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()

    print("carving the scales…", flush=True)
    bm, colours, rough = build_tube(HIGH_SIDES, HIGH_RINGS, carve=True)
    high = to_object(bm, "serpent_carved")
    store_attributes(high, colours, rough)
    high.data.materials.append(carved_material())

    bm, _, _ = build_tube(SIDES, RINGS, carve=False)
    body = to_object(bm, "serpent_body")
    mat = body_material()
    body.data.materials.append(mat)
    bake_from(high, body, mat)
    bpy.data.objects.remove(high, do_unlink=True)

    spikes = to_object(build_spikes(), "serpent_spikes")
    spikes.data.materials.append(spike_material())

    body["length"] = LENGTH
    body["radius"] = RADIUS
    print(f"body {triangles(body)} triangles, spikes {triangles(spikes)} triangles", flush=True)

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
