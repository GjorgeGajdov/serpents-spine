"""Builds the obstacles on the serpent's back in Blender, as one GLB: parts of the statue itself.

- rib_ring: a ring of carved stone round the whole body, like a bracelet, built as masonry: wedge-shaped blocks
  (voussoirs, as in an arch), each with worn, rounded edges and its own shade, with joints between them, the
  keystone at the crown a little proud. It rests on the belly underneath and arches over the road on top, high
  enough to slide under and too low to run under.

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
from stone_bake import bake, baking_material, smart_unwrap  # noqa: E402

# Must match serpent.py.
RADIUS = 5.5

# The ring: the gap under its crown over the road, its thickness (out from the body) and its width (along it).
RING_CLEARANCE = 1.2
RING_THICK = 0.6
RING_WIDTH = 0.9
# How far the ring's centre sits above the body's centre line, so it rests on the belly and arches over the road.
RING_LIFT = 0.45
# Its blocks: how many round it, the joint between them, how round their edges are worn.
BLOCKS = 30
JOINT = 0.035
ROUND = 0.06
TEXTURE_SIZE = 1024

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


def worn(p, amount, seed):
    """Nudge a point by noise, so the stone looks worn and chipped rather than machined."""
    off = Vector((seed * 7.1, seed * 3.3, seed * 5.7))
    q = p * 3.0 + off
    return p + Vector((noise.noise(q), noise.noise(q + Vector((19, 0, 0))), noise.noise(q + Vector((0, 23, 0))))) * amount


def rib_ring(rng):
    bm = bmesh.new()
    colour = bm.loops.layers.float_color.new("colour")
    rough = bm.loops.layers.float.new("rough")
    inner = RADIUS + RING_CLEARANCE - RING_LIFT
    mid = inner + RING_THICK / 2
    centre = Vector((0, 0, RING_LIFT))
    span = 2 * math.pi / BLOCKS
    joint = JOINT / mid
    for k in range(BLOCKS):
        # The keystone stands at the crown (k = 0), a little proud and wider.
        key = k == 0
        phi_mid = k * span
        half = span / 2 - joint / 2 + (0.02 / mid if key else 0.0)
        out_extra = 0.08 if key else rng.uniform(-0.015, 0.02)
        hw = RING_WIDTH / 2 + (0.05 if key else rng.uniform(-0.02, 0.015))
        ht = RING_THICK / 2 + out_extra / 2
        shift_r = out_extra / 2 + rng.uniform(-0.01, 0.01)
        shift_y = rng.uniform(-0.02, 0.02)
        # Along the block: its ends drawn in, so they round off like its edges.
        steps = [(-half, ROUND * 0.7), (-half + ROUND * 0.35 / mid, ROUND * 0.15), (-half + ROUND / mid, 0.0)]
        inner_steps = 4
        for i in range(1, inner_steps):
            steps.append((-half + ROUND / mid + (2 * half - 2 * ROUND / mid) * i / inner_steps, 0.0))
        steps += [(half - ROUND / mid, 0.0), (half - ROUND * 0.35 / mid, ROUND * 0.15), (half, ROUND * 0.7)]
        rings = []
        seed = k + 1
        for dphi, inset in steps:
            phi = phi_mid + dphi
            out = Vector((math.sin(phi), 0, math.cos(phi)))
            ring = []
            for dy, dr in section(hw - inset, ht - inset, ROUND):
                p = centre + out * (mid + shift_r + dr) + Vector((0, shift_y + dy, 0))
                ring.append(bm.verts.new(worn(p, 0.012, seed)))
            rings.append(ring)
        n = len(rings[0])
        faces = []
        for a in range(len(rings) - 1):
            for i in range(n):
                j = (i + 1) % n
                faces.append(bm.faces.new((rings[a][i], rings[a][j], rings[a + 1][j], rings[a + 1][i])))
        for end, flip in ((rings[0], True), (rings[-1], False)):
            mid_v = bm.verts.new(sum((v.co for v in end), Vector()) / n)
            for i in range(n):
                j = (i + 1) % n
                tri = (mid_v, end[j], end[i]) if flip else (mid_v, end[i], end[j])
                faces.append(bm.faces.new(tri))
        # This block's look.
        shade = SHADES[int(rng.random() * len(SHADES))]
        shade = mix(shade, SHADES[int(rng.random() * len(SHADES))], rng.random() * 0.3)
        bm.normal_update()
        for f in faces:
            f.smooth = True
            c = f.calc_center_median()
            radial = (c - centre)
            radial.y = 0
            up = f.normal.z
            # How near the block's end (the joint) this face is.
            phi = math.atan2(radial.x, radial.z)
            d = abs(((phi - phi_mid + math.pi) % (2 * math.pi)) - math.pi)
            at_joint = smoothstep(half - ROUND * 1.5 / mid, half, d)
            col = mix(shade, STONE_DARK, at_joint * 0.35 + smoothstep(0.2, -0.9, up) * 0.45)
            moss = smoothstep(0.35, 0.85, up) * smoothstep(0.45, 0.68, noise.noise(c * 1.1) * 0.5 + 0.5)
            moss = max(moss, at_joint * smoothstep(0.0, 0.6, up) * 0.7)
            col = mix(col, mix(MOSS, GRASS, smoothstep(0.55, 0.8, noise.noise(c * 2.7) * 0.5 + 0.5)), moss)
            for loop in f.loops:
                loop[colour] = (*col, 1.0)
                loop[rough] = 0.86 + 0.1 * moss
    bm.normal_update()
    mesh = bpy.data.meshes.new("rib_ring")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("rib_ring", mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def main():
    out_path = sys.argv[sys.argv.index("--") + 1 :][0]
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    ring = rib_ring(random.Random(5))
    mat = baking_material("obstacle_stone", 0.22, 14.0, (0.9, 1.08))
    ring.data.materials.append(mat)
    smart_unwrap(ring)
    bake(ring, mat, (TEXTURE_SIZE, TEXTURE_SIZE), "ring")
    print(ring.name, sum(len(p.vertices) - 2 for p in ring.data.polygons), "triangles", flush=True)
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ring.select_set(True)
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
