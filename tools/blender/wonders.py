# Builds the four Wonder landmarks as stylised low-poly GLBs.
# Run: blender -b --factory-startup --python tools/blender/wonders.py -- <out_dir> [preview_dir]
import math
import os
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
OUT = argv[0] if argv else os.path.join(os.path.dirname(__file__), "out")
PREVIEW = argv[1] if len(argv) > 1 else None
os.makedirs(OUT, exist_ok=True)

MATS = {}


def mat(name, hex_color, rough=0.85, metal=0.0, emit=0.0):
    key = name
    if key in MATS:
        return MATS[key]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    h = hex_color.lstrip("#")
    rgb = [((int(h[i : i + 2], 16) / 255.0) ** 2.2) for i in (0, 2, 4)]
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emit:
        bsdf.inputs["Emission Color"].default_value = (*rgb, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit
    MATS[key] = m
    return m


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()


def finish(obj, material, bevel=0.0, smooth=False):
    obj.data.materials.append(material)
    if bevel:
        mod = obj.modifiers.new("bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"
    for poly in obj.data.polygons:
        poly.use_smooth = smooth
    return obj


def box(name, size, loc, material, bevel=0.012, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    return finish(o, material, bevel)


def cone(name, r1, r2, depth, loc, material, verts=4, rot=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    return finish(o, material, bevel)


def cyl(name, r, depth, loc, material, verts=12, rot=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    return finish(o, material, bevel)


def blob(name, radius, loc, material, scale=(1, 1, 1), subdiv=1, seed=0):
    """Lumpy low-poly rock or hill."""
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdiv, radius=radius, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    import random

    rnd = random.Random(seed)
    for v in o.data.vertices:
        v.co *= 0.85 + rnd.random() * 0.3
    bpy.ops.object.transform_apply(scale=True)
    return finish(o, material)


def base_disc(material, radius=0.48, height=0.06):
    return cyl("base", radius, height, (0, 0, height / 2), material, verts=10, bevel=0.015)


def export(name):
    for o in bpy.context.scene.objects:
        o.select_set(o.type == "MESH")
    bpy.context.view_layer.objects.active = next(o for o in bpy.context.scene.objects if o.type == "MESH")
    path = os.path.join(OUT, f"{name}.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True)
    print("exported", path)
    if PREVIEW:
        render_preview(name)


def render_preview(name):
    scene = bpy.context.scene
    bpy.ops.object.camera_add(location=(2.2, -2.2, 1.9))
    cam = bpy.context.active_object
    direction = Vector((0, 0, 0.3)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = 50
    scene.camera = cam
    bpy.ops.object.light_add(type="SUN", location=(3, -2, 5))
    bpy.context.active_object.data.energy = 4
    bpy.context.active_object.rotation_euler = (math.radians(40), math.radians(20), math.radians(30))
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.78, 0.86, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.9
    scene.world = world
    scene.render.engine = "BLENDER_EEVEE" if "BLENDER_EEVEE" in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items] else "BLENDER_WORKBENCH"
    scene.render.resolution_x = scene.render.resolution_y = 360
    scene.render.filepath = os.path.join(PREVIEW, f"{name}.png")
    bpy.ops.render.render(write_still=True)


# ---------------------------------------------------------------- Pyramids of Giza
def pyramids():
    reset()
    sand = mat("sand", "#f0cf8a")
    stone = mat("stone", "#e2b46a")
    shade = mat("stone_dark", "#c9934c")
    gold = mat("gold", "#ffd25a", rough=0.35, metal=0.6)
    base_disc(sand)
    # Each pyramid is a stack of slightly inset tiers for a stepped, hand-made look.
    for name, x, y, size, tiers in (("great", -0.08, 0.06, 0.62, 7), ("mid", 0.26, -0.2, 0.36, 5), ("small", -0.3, -0.26, 0.22, 4)):
        h = size * 0.78
        step = h / tiers
        for i in range(tiers):
            w = size * (1 - i / tiers)
            box(f"{name}_{i}", (w, w, step), (x, y, 0.06 + step * (i + 0.5)), stone if i % 2 == 0 else shade, bevel=0.006)
        cone(f"{name}_cap", size / tiers * 0.75, 0, step * 1.2, (x, y, 0.06 + h + step * 0.5), gold, rot=(0, 0, math.pi / 4))
    # Sphinx: a lying body and raised head.
    box("sphinx_body", (0.08, 0.2, 0.06), (0.3, 0.2, 0.09), shade)
    box("sphinx_head", (0.07, 0.07, 0.08), (0.3, 0.3, 0.15), stone)
    for i, (x, y) in enumerate(((0.38, 0.32), (-0.38, 0.28), (0.1, -0.4))):
        blob(f"dune_{i}", 0.08, (x, y, 0.06), sand, scale=(1.4, 1, 0.35), seed=i)
    export("pyramids")


# ---------------------------------------------------------------- Machu Picchu
def machu_picchu():
    reset()
    grass = mat("grass", "#6cc35a")
    dark = mat("grass_dark", "#3f9a4c")
    rock = mat("rock", "#9a9488")
    wall = mat("wall", "#c9c0ad")
    thatch = mat("thatch", "#d9a441")
    base_disc(grass)
    # Huayna Picchu, the steep peak behind the citadel.
    blob("peak", 0.26, (0.16, 0.22, 0.3), dark, scale=(0.9, 0.9, 1.9), subdiv=1, seed=3)
    cone("peak_tip", 0.12, 0.02, 0.22, (0.17, 0.23, 0.72), dark, verts=6)
    # Terraces climbing toward the peak.
    for i in range(4):
        w = 0.78 - i * 0.14
        box(f"terrace_{i}", (w, 0.5 - i * 0.08, 0.06), (-0.05, -0.05 - i * 0.02, 0.09 + i * 0.06), grass if i % 2 else rock, bevel=0.008)
    # Stone houses with thatched roofs.
    for i, (x, y) in enumerate(((-0.25, -0.12), (-0.08, -0.2), (-0.2, 0.08), (0.04, -0.02))):
        z = 0.33
        box(f"house_{i}", (0.1, 0.08, 0.07), (x, y, z), wall, bevel=0.006)
        cone(f"roof_{i}", 0.085, 0.0, 0.09, (x, y, z + 0.08), thatch, verts=4, rot=(0, 0, math.pi / 4))
    export("machu-picchu")


# ---------------------------------------------------------------- Great Wall
def great_wall():
    reset()
    grass = mat("grass", "#77c45e")
    hill = mat("hill", "#5aa94f")
    wall = mat("wall", "#bfb39b")
    top = mat("wall_top", "#9c907b")
    roof = mat("roof", "#c8463d")
    base_disc(grass)
    blob("hill_a", 0.24, (-0.22, 0.1, 0.06), hill, scale=(1.3, 1, 0.5), seed=5)
    blob("hill_b", 0.2, (0.24, -0.12, 0.06), hill, scale=(1.2, 1, 0.45), seed=9)
    # The wall snakes across the hills as short tilted segments.
    path = [(-0.44, 0.22, 0.16), (-0.22, 0.12, 0.3), (0.0, 0.0, 0.22), (0.22, -0.1, 0.28), (0.42, -0.24, 0.15)]
    for i in range(len(path) - 1):
        a, b = Vector(path[i]), Vector(path[i + 1])
        mid = (a + b) / 2
        d = b - a
        length = d.length
        yaw = math.atan2(d.y, d.x)
        pitch = -math.atan2(d.z, math.hypot(d.x, d.y))
        box(f"seg_{i}", (length + 0.02, 0.08, 0.1), (mid.x, mid.y, mid.z), wall, rot=(0, pitch, yaw), bevel=0.006)
        for k in range(4):
            t = (k + 0.5) / 4
            p = a + d * t
            box(f"merlon_{i}_{k}", (0.03, 0.09, 0.03), (p.x, p.y, p.z + 0.065), top, bevel=0.0)
    for i, p in enumerate(path[1:-1]):
        x, y, z = p
        box(f"tower_{i}", (0.14, 0.14, 0.2), (x, y, z + 0.04), wall, bevel=0.008)
        cone(f"tower_roof_{i}", 0.13, 0.0, 0.1, (x, y, z + 0.19), roof, verts=4, rot=(0, 0, math.pi / 4))
    export("great-wall")


# ---------------------------------------------------------------- Moai
def moai():
    reset()
    grass = mat("grass", "#86c766")
    stone = mat("moai", "#7f786e")
    dark = mat("moai_dark", "#5d5750")
    hat = mat("pukao", "#b5523b")
    base_disc(grass)
    box("ahu", (0.78, 0.22, 0.08), (0, 0.06, 0.1), dark, bevel=0.01)
    for i, x in enumerate((-0.26, 0.0, 0.26)):
        h = 0.42 if i == 1 else 0.36
        z0 = 0.14
        box(f"body_{i}", (0.15, 0.12, h * 0.45), (x, 0.06, z0 + h * 0.225), stone, bevel=0.012)
        box(f"head_{i}", (0.13, 0.12, h * 0.55), (x, 0.05, z0 + h * 0.45 + h * 0.275), stone, bevel=0.012)
        box(f"brow_{i}", (0.14, 0.04, 0.035), (x, -0.02, z0 + h * 0.83), dark, bevel=0.006)
        box(f"nose_{i}", (0.035, 0.05, 0.11), (x, -0.025, z0 + h * 0.7), stone, bevel=0.006)
        box(f"chin_{i}", (0.1, 0.03, 0.04), (x, -0.015, z0 + h * 0.5), dark, bevel=0.006)
        if i != 2:
            cyl(f"hat_{i}", 0.06, 0.06, (x, 0.05, z0 + h + 0.03), hat, verts=10, bevel=0.008)
    for i, (x, y) in enumerate(((0.38, -0.25), (-0.36, -0.3))):
        blob(f"rock_{i}", 0.06, (x, y, 0.08), dark, scale=(1.3, 1, 0.7), seed=i + 20)
    export("moai")


pyramids()
machu_picchu()
great_wall()
moai()
