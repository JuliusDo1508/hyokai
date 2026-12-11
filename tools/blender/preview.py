"""Render quick look-dev previews of a cast GLB: front, three-quarter and top, flat vertex colours + outline.

Run: python -m tools.blender.run tools/blender/preview.py --glb public/assets/models/hero.glb --out art/previews/hero
Writes <out>_front.png, <out>_34.png, <out>_top.png.
"""
import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Vector


def setup_scene() -> None:
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sh = sc.display.shading
    sh.light = "STUDIO"
    sh.color_type = "VERTEX"
    sh.show_object_outline = True
    sh.object_outline_color = (0.035, 0.03, 0.045)
    sh.show_cavity = False
    sh.background_type = "VIEWPORT"
    sh.background_color = (0.62, 0.70, 0.74)
    sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x, sc.render.resolution_y = 600, 720
    sc.render.film_transparent = False


def bounds() -> tuple[Vector, Vector]:
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for ob in bpy.context.scene.objects:
        if ob.type != "MESH":
            continue
        for c in ob.bound_box:
            w = ob.matrix_world @ Vector(c)
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
    return lo, hi


def render(out: Path) -> None:
    lo, hi = bounds()
    centre = (lo + hi) / 2
    size = max(hi - lo) * 1.15
    cam_data = bpy.data.cameras.new("cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = size
    cam = bpy.data.objects.new("cam", cam_data)
    bpy.context.scene.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    # glTF +Z (the model's front) is Blender -Y after import.
    views = {
        "front": Euler((math.radians(90), 0, 0)),
        "34": Euler((math.radians(80), 0, math.radians(35))),
        "top": Euler((math.radians(35), 0, math.radians(20))),
    }
    for name, rot in views.items():
        cam.rotation_euler = rot
        back = rot.to_matrix() @ Vector((0, 0, 1))
        cam.location = centre + back * 10
        bpy.context.scene.render.filepath = str(out.parent / f"{out.name}_{name}.png")
        bpy.ops.render.render(write_still=True)
        print("RENDERED", bpy.context.scene.render.filepath)


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--glb", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args(argv)
    setup_scene()
    bpy.ops.import_scene.gltf(filepath=str(Path(a.glb).resolve()))
    out = Path(a.out).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    render(out)
