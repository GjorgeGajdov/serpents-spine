"""Shared by the stone models' scripts (serpent.py, obstacles.py): baking a stone look into textures.

A model is coloured on its corners (a "colour" and a "rough" attribute) by its own script; baking_material adds a fine
grain and a bump of grain and pitting over that, and bake turns it all into images in the model's own UVs (base
colour, roughness, tangent-space normals), so the game draws it with plain textures.
"""

import math

import bpy

# The roughness image is this many times smaller than the others (roughness has little fine detail).
ROUGH_SCALE = 2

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
