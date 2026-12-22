"""Renders the loading screen's scenes: the crew sailing to a theme's island.

blender -b --factory-startup --python voyage.py -- <raw_glb_dir> <out_dir> <theme> <wide|tall> [scale] [samples] [layers]

Two pictures per scene: <theme>-<shape>.png is the sea, sky and island with the boat's reflection and shadow,
<theme>-<shape>-boat.png the boat alone on a transparent ground, so the page can rock it on the waves.
"""
import math
import os
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from crew import crew  # noqa: E402
from scene import N, camera, grade, hexc, lin, link, nodes, render, reset, sky, sun  # noqa: E402

args = sys.argv[sys.argv.index("--") + 1 :]
RAW, OUT, THEME, SHAPE = args[:4]
SCALE = float(args[4]) if len(args) > 4 else 1.0
SAMPLES = int(args[5]) if len(args) > 5 else 160
LAYERS = args[6].split(",") if len(args) > 6 else ["scene", "boat"]

# elev/azim: the sun (azimuth 0 is straight ahead, behind the island). shallow/deep: colours of the water.
LOOK = dict(
    nusantara=dict(elev=36, azim=-128, clouds=0.62, seed=2.0, air=1.0, shallow="#2fd0c0", deep="#0a6a86", size=8.2, turn=0, sun=(1, 0.93, 0.8), exp=0.3),
    sakura=dict(elev=30, azim=-122, clouds=0.55, seed=7.4, air=1.0, shallow="#4fc9d6", deep="#136a94", size=8.0, turn=0, sun=(1, 0.9, 0.82), exp=0.3),
    mediterranean=dict(elev=34, azim=-125, clouds=0.45, seed=4.1, air=0.9, shallow="#25c4d8", deep="#075c94", size=7.6, turn=0, sun=(1, 0.92, 0.76), exp=0.3),
    alpine=dict(elev=38, azim=-130, clouds=0.6, seed=9.3, air=0.8, shallow="#46c8c4", deep="#0f6088", size=8.0, turn=0, sun=(1, 0.95, 0.88), exp=0.3),
    volcano=dict(elev=9, azim=-104, clouds=0.6, seed=5.2, air=1.3, shallow="#35b9b0", deep="#0b5674", size=8.4, turn=0, sun=(1, 0.72, 0.46), exp=0.55),
)[THEME]
WIDE = SHAPE == "wide"
ISLAND = np.array([11.0, 50.0]) if WIDE else np.array([1.0, 54.0])


# ------------------------------------------------------------------ the island, with the surfaces the game draws in its shaders
def island():
    bpy.ops.import_scene.gltf(filepath=f"{RAW}/{THEME}.glb")
    o = next(x for x in bpy.data.objects if x.type == "MESH" and x.data.color_attributes)
    leaves = bpy.data.images.load(os.path.join(HERE, "leaves.png"))
    for slot in o.material_slots:
        slot.material = island_material(slot.material.name.split(".")[0], leaves)
    top = o
    while top.parent:
        top = top.parent
    top.scale = (LOOK["size"],) * 3
    top.location = (*ISLAND, 0)
    top.rotation_mode = "XYZ"
    top.rotation_euler = (*top.rotation_euler[:2], math.radians(LOOK["turn"]))


def island_material(kind, leaves):
    m, t = nodes("isle " + kind)
    a = N(t, "Attribute", attribute_name="Color")
    p = N(t, "BsdfPrincipled", inp={"Roughness": {"gloss": 0.25, "gold": 0.25}.get(kind, 0.8), "Specular IOR Level": 0.3, "Metallic": 0.9 if kind == "gold" else 0.0})
    out = N(t, "OutputMaterial")
    col = a.outputs["Color"]
    tc = N(t, "TexCoord")

    def times(fac_socket, lo, hi, source):
        mr = N(t, "MapRange", inp={1: 0.3, 2: 0.7, 3: lo, 4: hi})
        link(t, fac_socket, mr.inputs[0])
        mx = N(t, "VectorMath", operation="SCALE")
        link(t, source, mx.inputs[0])
        link(t, mr.outputs[0], mx.inputs["Scale"])
        return mx.outputs[0]

    if kind == "leaf":
        im = N(t, "TexImage", image=leaves)
        mul = N(t, "Mix", data_type="RGBA", blend_type="MULTIPLY")
        mul.inputs[0].default_value = 1
        link(t, col, mul.inputs[6])
        link(t, im.outputs["Color"], mul.inputs[7])
        sc = N(t, "VectorMath", operation="SCALE", inp={"Scale": 2.9})
        link(t, mul.outputs[2], sc.inputs[0])
        link(t, sc.outputs[0], p.inputs["Base Color"])
        tr = N(t, "BsdfTranslucent")
        link(t, sc.outputs[0], tr.inputs[0])
        mix = N(t, "MixShader", inp={0: 0.5})
        link(t, p.outputs[0], mix.inputs[1])
        link(t, tr.outputs[0], mix.inputs[2])
        clear = N(t, "BsdfTransparent")
        cut = N(t, "MixShader")
        ge = N(t, "Math", operation="GREATER_THAN", inp={1: 0.45})
        link(t, im.outputs["Alpha"], ge.inputs[0])
        link(t, ge.outputs[0], cut.inputs[0])
        link(t, clear.outputs[0], cut.inputs[1])
        link(t, mix.outputs[0], cut.inputs[2])
        link(t, cut.outputs[0], out.inputs[0])
        return m
    if kind in ("ground", "matte", "roof"):
        n = N(t, "TexNoise", inp={"Scale": {"ground": 5.0, "matte": 14.0, "roof": 30.0}[kind], "Detail": 9.0, "Roughness": 0.68})
        link(t, tc.outputs["Object"], n.inputs["Vector"])
        col = times(n.outputs["Fac"], 0.72, 1.24, col)
        height = n.outputs["Fac"]
        if kind == "roof":
            sep = N(t, "SeparateXYZ")
            link(t, tc.outputs["Object"], sep.inputs[0])
            w = N(t, "Math", operation="MULTIPLY", inp={1: 45.0})
            fr = N(t, "Math", operation="FRACT")
            link(t, sep.outputs[2], w.inputs[0])
            link(t, w.outputs[0], fr.inputs[0])
            col = times(fr.outputs[0], 0.78, 1.12, col)
            height = fr.outputs[0]
        b = N(t, "Bump", inp={"Strength": 0.7, "Distance": {"ground": 0.05, "matte": 0.01, "roof": 0.012}[kind]})
        link(t, height, b.inputs["Height"])
        link(t, b.outputs[0], p.inputs["Normal"])
    link(t, col, p.inputs["Base Color"])
    if kind == "glow":
        # Lamps and lava shine; the waterfall shares the material but is bluish, and gets streaks instead.
        rgb = N(t, "SeparateColor")
        link(t, a.outputs["Color"], rgb.inputs[0])
        warm = N(t, "Math", operation="GREATER_THAN")
        link(t, rgb.outputs[0], warm.inputs[0])
        link(t, rgb.outputs[2], warm.inputs[1])
        power = N(t, "Math", operation="MULTIPLY", inp={1: 2.2})
        link(t, warm.outputs[0], power.inputs[0])
        link(t, a.outputs["Color"], p.inputs["Emission Color"])
        link(t, power.outputs[0], p.inputs["Emission Strength"])
        mp = N(t, "Mapping")
        mp.inputs["Scale"].default_value = (60, 6, 6)
        link(t, tc.outputs["Object"], mp.inputs[0])
        n = N(t, "TexNoise", inp={"Scale": 1.0, "Detail": 4.0})
        link(t, mp.outputs[0], n.inputs["Vector"])
        link(t, times(n.outputs["Fac"], 0.3, 1.0, col), p.inputs["Base Color"])
    link(t, p.outputs[0], out.inputs[0])
    return m


# ------------------------------------------------------------------ the sea
def sea(boat):
    me = bpy.data.meshes.new("sea")
    o = bpy.data.objects.new("sea", me)
    bpy.context.collection.objects.link(o)
    m = o.modifiers.new("ocean", "OCEAN")
    m.geometry_mode = "GENERATE"
    m.spatial_size, m.resolution, m.viewport_resolution = 26, 20, 20
    m.repeat_x, m.repeat_y = 5, 6
    m.wave_scale, m.wave_scale_min, m.choppiness = 0.34, 0.01, 1.25
    m.wind_velocity, m.wave_alignment, m.wave_direction = 5.2, 0.5, math.radians(200)
    m.depth, m.random_seed, m.time = 60, 4, 2.2
    m.use_foam, m.foam_coverage, m.foam_layer_name = True, 0.12, "foam"
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    co = np.empty(len(ev.vertices) * 3)
    ev.vertices.foreach_get("co", co)
    lo, hi = co.reshape(-1, 3).min(0), co.reshape(-1, 3).max(0)
    # Centred ahead of the camera, whatever corner Blender grows it from.
    o.location = (-(lo[0] + hi[0]) / 2, 118 - hi[1], 0)
    print("== sea", lo, hi)
    far = bpy.data.objects.new("far", bpy.data.meshes.new("far"))
    far.data.from_pydata([(-6000, 104, 0.12), (6000, 104, 0.12), (6000, 12000, 0.12), (-6000, 12000, 0.12)], [], [(0, 1, 2, 3)])
    sides = bpy.data.objects.new("sides", bpy.data.meshes.new("sides"))
    sides.data.from_pydata([(-6000, -30, -0.02), (-64, -30, -0.02), (-64, 130, -0.02), (-6000, 130, -0.02), (64, -30, -0.02), (6000, -30, -0.02), (6000, 130, -0.02), (64, 130, -0.02)], [], [(0, 1, 2, 3), (4, 5, 6, 7)])
    mat = water(boat)
    for x in (o, far, sides):
        if x is not o:
            bpy.context.collection.objects.link(x)
        x.data.materials.append(mat)
    return [o, far, sides]


def water(boat):
    m, t = nodes("sea")
    geo = N(t, "NewGeometry")
    sep = N(t, "SeparateXYZ")
    link(t, geo.outputs["Position"], sep.inputs[0])
    # Shallows: turquoise around the island, fading into the deep in an uneven edge.
    off = N(t, "VectorMath", operation="SUBTRACT")
    off.inputs[1].default_value = (*ISLAND, 0)
    link(t, geo.outputs["Position"], off.inputs[0])
    flat = N(t, "VectorMath", operation="MULTIPLY")
    flat.inputs[1].default_value = (1, 1, 0)
    link(t, off.outputs[0], flat.inputs[0])
    dist = N(t, "VectorMath", operation="LENGTH")
    link(t, flat.outputs[0], dist.inputs[0])
    wob = N(t, "TexNoise", inp={"Scale": 0.09, "Detail": 4.0})
    link(t, geo.outputs["Position"], wob.inputs["Vector"])
    wm = N(t, "Math", operation="MULTIPLY_ADD", inp={1: 26.0, 2: -13.0})
    link(t, wob.outputs["Fac"], wm.inputs[0])
    d = N(t, "Math", operation="ADD")
    link(t, dist.outputs["Value"], d.inputs[0])
    link(t, wm.outputs[0], d.inputs[1])
    r = LOOK["size"] * 2.6
    near = N(t, "MapRange", inp={1: r, 2: r + 34, 3: 1.0, 4: 0.0})
    near.interpolation_type = "SMOOTHSTEP"
    link(t, d.outputs[0], near.inputs[0])
    tone = N(t, "Mix", data_type="RGBA")
    tone.inputs[6].default_value, tone.inputs[7].default_value = lin(LOOK["deep"]), lin(LOOK["shallow"])
    link(t, near.outputs[0], tone.inputs[0])
    # Sunlight coming through the thin tops of the waves.
    crest = N(t, "MapRange", inp={1: 0.0, 2: 0.42, 3: 0.0, 4: 0.7})
    link(t, sep.outputs[2], crest.inputs[0])
    lit = N(t, "Mix", data_type="RGBA")
    lit.inputs[7].default_value = lin(LOOK["shallow"])
    link(t, crest.outputs[0], lit.inputs[0])
    link(t, tone.outputs[2], lit.inputs[6])
    foam = N(t, "Attribute", attribute_name="foam")
    lace = N(t, "TexNoise", inp={"Scale": 5.0, "Detail": 8.0, "Roughness": 0.7})
    link(t, geo.outputs["Position"], lace.inputs["Vector"])
    fm = N(t, "Math", operation="MULTIPLY")
    link(t, foam.outputs["Fac"], fm.inputs[0])
    link(t, lace.outputs["Fac"], fm.inputs[1])
    fr = N(t, "MapRange", inp={1: 0.12, 2: 0.42, 3: 0.0, 4: 0.9})
    link(t, fm.outputs[0], fr.inputs[0])
    # Foam along the hull and a wake behind it, in the boat's own coordinates.
    tc = N(t, "TexCoord", object=boat)
    bs = N(t, "SeparateXYZ")
    link(t, tc.outputs["Object"], bs.inputs[0])

    def math_(op, a, b=None, c=None):
        n = N(t, "Math", operation=op)
        for i, x in enumerate((a, b, c)):
            if x is None:
                continue
            if isinstance(x, (int, float)):
                n.inputs[i].default_value = x
            else:
                link(t, x, n.inputs[i])
        return n.outputs[0]

    def ramp_(x, a, b, lo=0.0, hi=1.0):
        n = N(t, "MapRange", inp={1: a, 2: b, 3: lo, 4: hi})
        n.interpolation_type = "SMOOTHSTEP"
        link(t, x, n.inputs[0])
        return n.outputs[0]

    bx, by = bs.outputs[0], math_("ABSOLUTE", bs.outputs[1])
    e = math_("SQRT", math_("ADD", math_("POWER", math_("ABSOLUTE", math_("DIVIDE", bx, 2.5)), 2.6), math_("POWER", math_("DIVIDE", by, 0.84), 2.0)))
    ring = math_("MULTIPLY", ramp_(e, 1.0, 1.34, 1.0, 0.0), ramp_(bx, -3.2, 2.0, 0.55, 1.0))
    back = math_("SUBTRACT", -2.1, bx)
    half = math_("MULTIPLY_ADD", back, 0.2, 0.5)
    trail = math_("MULTIPLY", ramp_(math_("SUBTRACT", half, by), -0.25, 0.3), math_("MULTIPLY", ramp_(back, 0.0, 0.5), ramp_(back, 1.0, 9.0, 0.8, 0.0)))
    boil = math_("MULTIPLY", math_("MAXIMUM", ring, trail), ramp_(lace.outputs["Fac"], 0.3, 0.52))
    froth = math_("MAXIMUM", fr.outputs[0], boil)
    white = N(t, "Mix", data_type="RGBA")
    white.inputs[7].default_value = (0.9, 0.96, 1, 1)
    link(t, froth, white.inputs[0])
    link(t, lit.outputs[2], white.inputs[6])
    ripple = N(t, "TexNoise", inp={"Scale": 2.6, "Detail": 9.0, "Roughness": 0.66, "Distortion": 0.5})
    link(t, geo.outputs["Position"], ripple.inputs["Vector"])
    b = N(t, "Bump", inp={"Strength": 0.62, "Distance": 0.12})
    link(t, ripple.outputs["Fac"], b.inputs["Height"])
    rough = N(t, "Mix", data_type="FLOAT")
    rough.inputs[2].default_value, rough.inputs[3].default_value = 0.06, 0.7
    link(t, froth, rough.inputs[0])
    p = N(t, "BsdfPrincipled", inp={"IOR": 1.33, "Specular IOR Level": 0.5})
    link(t, white.outputs[2], p.inputs["Base Color"])
    link(t, rough.outputs[0], p.inputs["Roughness"])
    link(t, b.outputs[0], p.inputs["Normal"])
    # A little of its own light, as real sea water scatters the sun back.
    link(t, lit.outputs[2], p.inputs["Emission Color"])
    p.inputs["Emission Strength"].default_value = 0.16
    link(t, p.outputs[0], N(t, "OutputMaterial").inputs[0])
    return m


# ------------------------------------------------------------------ clouds you could bounce on
def puffs(name, balls, at, size, colour, shade, glow=0.25):
    """Balls melted into one billowing shape."""
    from crew import ball
    from scene import join, obj

    m, t = nodes(name)
    p = N(t, "BsdfPrincipled", inp={"Base Color": lin(colour), "Roughness": 1.0, "Specular IOR Level": 0.0, "Subsurface Weight": 0.6, "Subsurface Scale": 0.3})
    p.inputs["Emission Color"].default_value = lin(shade)
    p.inputs["Emission Strength"].default_value = glow
    link(t, p.outputs[0], N(t, "OutputMaterial").inputs[0])
    o = obj(join([ball(c, q, n=16) for c, q in balls]), m, name=name)
    r = o.modifiers.new("r", "REMESH")
    r.mode, r.voxel_size, r.use_smooth_shade = "VOXEL", 0.045, True
    for k, (scale, amount) in enumerate(((0.55, 0.32), (0.24, 0.1), (0.1, 0.022))):
        tex = bpy.data.textures.new(f"{name}{k}", "CLOUDS")
        tex.noise_scale, tex.noise_depth = scale, 3
        d = o.modifiers.new(f"d{k}", "DISPLACE")
        d.texture, d.strength, d.mid_level, d.texture_coords = tex, amount, 0.45, "LOCAL"
    o.location, o.scale = at, (size,) * 3
    return o


def cumulus(seed, wide):
    rng = np.random.default_rng(seed)
    out = []
    n = 11
    for i in range(n):
        u = i / (n - 1) * 2 - 1
        h = (1 - u * u) ** 0.7
        r = 0.22 + 0.34 * h * (0.7 + rng.random() * 0.5)
        out.append(((u * wide, rng.normal() * 0.12, r * 0.75), r))
        if h > 0.5:
            out.append(((u * wide * 0.72 + rng.normal() * 0.1, rng.normal() * 0.15, 0.45 + 0.5 * h * rng.random() + r * 0.6), r * 0.82))
    return out


def clouds():
    warm = THEME == "volcano"
    white, shade = ("#ffe3cf", "#c98a9c") if warm else ("#ffffff", "#a9c4e6")
    spots = [(-92, 230, 9, 24, 1), (118, 260, 12, 27, 2), (-20, 330, 4, 26, 3), (62, 340, 4, 22, 4), (-150, 300, 26, 22, 5)] if WIDE else [(-46, 230, 12, 21, 1), (48, 260, 34, 20, 2), (-30, 300, 70, 22, 6), (30, 330, 4, 24, 4)]
    for x, y, z, size, seed in spots:
        puffs(f"cloud{seed}", cumulus(seed + int(LOOK["seed"] * 10), 1.25), (x, y, z), size, white, shade, 0.34)
    if warm:
        rng = np.random.default_rng(5)
        balls = []
        for i in range(15):
            k = i / 14
            balls.append(((k**1.5 * 1.5 + rng.normal() * 0.09 * (1 + k), rng.normal() * 0.1, k * 2.0), 0.13 + 0.36 * k**0.8 * (0.8 + 0.4 * rng.random())))
        s = LOOK["size"]
        puffs("smoke", balls, (ISLAND[0] + 0.05 * s, ISLAND[1] + 0.55 * s, 1.5 * s), s * 0.62, "#8d7f86", "#7a4a48", 0.25)


# ------------------------------------------------------------------ the picture
def family(o):
    yield o
    for c in o.children:
        yield from family(c)


reset()
sky(LOOK["elev"], LOOK["azim"], 0.13, LOOK["clouds"], cloud_scale=0.8, air=LOOK["air"], seed=LOOK["seed"], cloud_power=1.15)
sun(LOOK["elev"], LOOK["azim"], 4.2, LOOK["sun"])
island()
clouds()
boat = crew(-26)
waters = sea(boat)
if WIDE:
    boat.location, boat.rotation_euler = (-2.35, 2.5, 0.0), (math.radians(1.5), math.radians(-3), math.radians(24))
    camera((0, -8.8, 2.5), (0.6, 40, 3.1), 32)
    w, h = 1600, 900
else:
    boat.location, boat.rotation_euler = (0.1, 0.4, 0.0), (math.radians(1.5), math.radians(-3), math.radians(30))
    camera((0, -11.2, 3.1), (0, 40, 5.4), 33)
    w, h = 900, 1700
w, h = int(w * SCALE), int(h * SCALE)
name = f"{OUT}/{THEME}-{SHAPE}"
scene = bpy.context.scene
if "all" in LAYERS:
    render(f"{name}-all.png", w, h, SAMPLES, LOOK["exp"])
if "scene" in LAYERS:
    for o in family(boat):
        o.visible_camera = False
    render(f"{name}.png", w, h, SAMPLES, LOOK["exp"])
if "boat" in LAYERS:
    for o in family(boat):
        o.visible_camera = True
    for o in bpy.data.objects:
        if o.type == "MESH" and o not in waters and o not in set(family(boat)):
            o.visible_camera = False
    for o in waters:
        o.is_holdout = True
    scene.render.film_transparent = True
    render(f"{name}-boat.png", w, h, SAMPLES, LOOK["exp"])
