"""Builds the sunglasses the runner puts on and takes off, in Blender, as a GLB: sport wraparound shades with dark smoked
lenses and a thin matte-black frame.

- glasses_frame: the rims round the lenses, the bridge between them, the hinges and the two temples (the arms).
- glasses_lens: the two curved lenses (wrapping a little round the face), dark and glossy. The game draws them see-through.

As worn: the lenses face the world, the temples run back to the ears. Blender's axes: x to the wearer's right, y out toward
the world (so the temples run toward -y), z up; the origin is the middle of the bridge. The glTF export turns y into the
game's -z, so in the game the lenses face away from the wearer and the temples point toward them.

Run it headless:

    blender -b --factory-startup --python tools/blender/glasses.py -- public/models/glasses.glb
"""

import math
import sys

import bmesh
import bpy
from mathutils import Vector

# Sizes, in metres: the sport shades are about 14.5 cm across.
LENS_WIDTH = 0.064
LENS_HEIGHT = 0.047
LENS_GAP = 0.008  # the bridge: the space between the two lenses
WRAP = 0.095  # the radius the lenses curve round the face with
LENS_THICK = 0.0018
RIM = 0.0017  # the rim's tube radius
TEMPLE_LENGTH = 0.135
TEMPLE_THICK = 0.0026
SQUARE = 2.6  # how square the lens outline is (2 is an ellipse)


def smooth_square(angle, hw, hh):
    """A point on a rounded-rectangle outline (a superellipse), half sizes hw by hh, at `angle`."""
    c, s = math.cos(angle), math.sin(angle)
    p = 2.0 / SQUARE
    return (hw * math.copysign(abs(c) ** p, c), hh * math.copysign(abs(s) ** p, s))


def wrap(x, z):
    """Where a point (x across, z up) sits on the lens's curved surface: it falls back away from the world as it goes out."""
    return Vector((x, -(x * x) / (2 * WRAP), z))


def lens_outline(side, steps=64):
    """The points round one lens's edge on its curved surface. The outer edge is a little taller and sweeps back."""
    cx = side * (LENS_GAP / 2 + LENS_WIDTH / 2)
    pts = []
    for i in range(steps):
        a = 2 * math.pi * i / steps
        x, z = smooth_square(a, LENS_WIDTH / 2, LENS_HEIGHT / 2)
        # A sport lens drops lower on its outer side, and its inner top is cut for the brow.
        z -= 0.006 * max(0.0, side * x / (LENS_WIDTH / 2)) * (1 if z < 0 else 0.3)
        pts.append(wrap(cx + x, z))
    return pts


def make_object(name, mesh):
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def lens_mesh(side, steps=64, rings=5):
    """One lens: a curved plate with a little thickness."""
    bm = bmesh.new()
    outline = lens_outline(side, steps)
    centre = sum(outline, Vector()) / len(outline)
    grid = []
    for r in range(rings + 1):
        f = 1.0 - r / rings
        grid.append([bm.verts.new(centre + (p - centre) * f) if r < rings else None for p in outline])
    middle = bm.verts.new(centre)
    for r in range(rings):
        for i in range(steps):
            j = (i + 1) % steps
            if r < rings - 1:
                bm.faces.new((grid[r][i], grid[r][j], grid[r + 1][j], grid[r + 1][i]))
            else:
                bm.faces.new((grid[r][i], grid[r][j], middle))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(f"lens_{side}")
    bm.to_mesh(mesh)
    bm.free()
    obj = make_object(f"lens_{side}", mesh)
    solid = obj.modifiers.new("solid", "SOLIDIFY")
    solid.thickness = LENS_THICK
    solid.offset = 0.0
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=solid.name)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def tube(name, points, radius, closed=False, resolution=3, scale_z=1.0):
    """A thin tube along a polyline, as a mesh."""
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    curve.bevel_resolution = resolution
    curve.use_fill_caps = True
    spline = curve.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for point, p in zip(spline.points, points):
        point.co = (p.x, p.y, p.z, 1.0)
    spline.use_cyclic_u = closed
    obj = make_object(name, curve)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.view_layer.objects.active
    obj.scale.z = scale_z
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def frame_parts():
    parts = []
    for side in (-1, 1):
        rim = lens_outline(side)
        # The rim sits just outside the lens edge, a touch proud of it.
        parts.append(tube(f"rim_{side}", [p + Vector((0, 0.0006, 0)) for p in rim], RIM, closed=True))
        # The temple: out from the lens's outer edge, along the head, then bending down behind the ear.
        outer = side * (LENS_GAP / 2 + LENS_WIDTH - 0.001)
        hinge = wrap(outer, 0.011)
        pts = [
            hinge,
            hinge + Vector((side * 0.002, -0.012, 0)),
            Vector((side * 0.0715, -0.06, 0.011)),
            Vector((side * 0.0705, -0.1, 0.009)),
            Vector((side * 0.0685, -TEMPLE_LENGTH + 0.01, 0.0)),
            Vector((side * 0.0665, -TEMPLE_LENGTH, -0.012)),
        ]
        parts.append(tube(f"temple_{side}", pts, TEMPLE_THICK, scale_z=1.5))
        # The hinge: a small round barrel at the corner.
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=0.0027, radius2=0.0027, depth=0.011)
        bmesh.ops.translate(bm, vec=hinge + Vector((side * 0.0012, -0.003, 0)), verts=bm.verts)
        mesh = bpy.data.meshes.new(f"hinge_{side}")
        bm.to_mesh(mesh)
        bm.free()
        parts.append(make_object(f"hinge_{side}", mesh))
    # The bridge: an arch between the lenses, high.
    top = LENS_HEIGHT / 2 - 0.004
    arch = [wrap(x, top + 0.003 * math.cos(x / (LENS_GAP / 2 + 0.004) * math.pi / 2)) for x in
            [(-1 + 2 * i / 8) * (LENS_GAP / 2 + 0.004) for i in range(9)]]
    parts.append(tube("bridge", arch, 0.0019))
    return parts


def material(name, colour, rough, metal=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*colour, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Alpha"].default_value = alpha
    return mat


def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = obj.data.name = name
    return obj


def main():
    out = sys.argv[sys.argv.index("--") + 1]
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    lenses = join([lens_mesh(-1), lens_mesh(1)], "glasses_lens")
    frame = join(frame_parts(), "glasses_frame")
    frame.data.materials.append(material("frame", (0.018, 0.018, 0.02), 0.42, 0.0))
    # Smoked glass with a faint blue-green coating, glossy; the game draws it see-through.
    lenses.data.materials.append(material("lens", (0.02, 0.035, 0.04), 0.06, 0.35, 0.78))
    tris = sum(len(p.vertices) - 2 for o in (frame, lenses) for p in o.data.polygons)
    print("glasses:", tris, "triangles", flush=True)
    bpy.ops.object.select_all(action="DESELECT")
    frame.select_set(True)
    lenses.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=out,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
    )
    print("exported", out, flush=True)


main()
