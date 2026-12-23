"""Brings the game's own models (raw, before packing) into a render, with the surfaces the game draws in its shaders."""
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "landmarks"))
from scene import N, link, nodes  # noqa: E402


def load(path, grain=1.0, shine=2.2):
    """Imports a model under one empty and returns that."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    leaves = bpy.data.images.load(os.path.join(HERE, "leaves.png"), check_existing=True)
    made = {}
    for o in new:
        for slot in o.material_slots if o.type == "MESH" else ():
            kind = slot.material.name.split(".")[0]
            if kind not in made:
                made[kind] = game_material(kind, leaves, grain, shine)
            slot.material = made[kind]
    root = bpy.data.objects.new("model", None)
    bpy.context.collection.objects.link(root)
    for o in new:
        if o.parent is None:
            o.parent = root
    return root


def game_material(kind, leaves=None, grain=1.0, shine=2.2):
    """One of the game's materials for Cycles, coloured by the model's vertices. `grain` scales its texture, `shine` its lamps."""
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
        n = N(t, "TexNoise", inp={"Scale": {"ground": 5.0, "matte": 14.0, "roof": 30.0}[kind] * grain, "Detail": 9.0, "Roughness": 0.68})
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
        b = N(t, "Bump", inp={"Strength": 0.7, "Distance": {"ground": 0.05, "matte": 0.01, "roof": 0.012}[kind] / grain})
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
        power = N(t, "Math", operation="MULTIPLY", inp={1: shine})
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
