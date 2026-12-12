"""Blender-side kit for building cast models from simple shapes, the way the game wants them.

Runs inside Blender (imported by tools/blender/<kind>.py). Everything here is in glTF/game axes:
x = the model's left, y = up, z = forward (the model faces +Z). Shapes are converted to Blender's
axes (x, -z, y) once, when a part is finished, and the glTF exporter (Y-up) converts them back.

What the game needs (src/render/cast.ts rig()):
  - one root node named <kind>, then parts named <kind>_<part>
  - each part's origin at its joint; parts carry translation only (no rotation, no scale)
  - a COLOR_0 RGBA on every mesh: RGB is the colour, alpha the material code
UVs and materials are thrown away by the game, so none are made.

Usage inside Blender:
    from tools.blender import kit
    kit.new_scene()
    root = kit.root("hero")
    hips = kit.Part("hero", "hips", root, (0, 0.93, 0)).box((0.3, 0.18, 0.2), (0, -0.03, 0), NAVY).done()
    kit.export_glb(root, path)
"""
from __future__ import annotations

import math
from pathlib import Path
from typing import Sequence

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

Vec3 = Sequence[float]
RGB = Sequence[float]

# Vertex alpha -> material in the game's paint shader (src/render/cast.ts PAINT_FRAG).
CODES = {"glow": 0.2, "metal": 0.5, "gloss": 0.75, "hair": 0.95, "matte": 1.0}

# glTF/game axes -> Blender axes. A proper rotation (det +1), so face winding is kept.
TO_BLENDER = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgb(h: str) -> tuple[float, float, float]:
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) / 255 for i in (0, 2, 4))


def new_scene() -> None:
    """Empty the factory scene (cube, camera, light) and any leftover data."""
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for me in list(bpy.data.meshes):
        bpy.data.meshes.remove(me)


def root(kind: str) -> bpy.types.Object:
    ob = bpy.data.objects.new(kind, None)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _world(ob: bpy.types.Object) -> Vector:
    """Joint position of a part in game axes (sum of offsets up to the root)."""
    return Vector(ob.get("joint_world", (0.0, 0.0, 0.0)))


class Part:
    """One rigid part: shapes are added in the part's local game space (origin = its joint)."""

    def __init__(self, kind: str, name: str, parent: bpy.types.Object, joint: Vec3):
        self.kind, self.name, self.parent = kind, name, parent
        self.joint = Vector(joint)
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.float_color.new("Color")

    # -- shapes -------------------------------------------------------------------------------
    def _finish(self, verts, at: Vec3, rgb: RGB, code: str, rot: Vec3, smooth: bool) -> "Part":
        m = Matrix.Translation(Vector(at)) @ Euler([math.radians(a) for a in rot], "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(self.bm, matrix=m, verts=verts)
        lin = [srgb_to_linear(c) for c in rgb]
        rgba = (lin[0], lin[1], lin[2], CODES[code])
        faces = {f for v in verts for f in v.link_faces}
        for f in faces:
            f.smooth = smooth
            for loop in f.loops:
                loop[self.col] = rgba
        return self

    def box(self, size: Vec3, at: Vec3, rgb: RGB, code: str = "matte", rot: Vec3 = (0, 0, 0)) -> "Part":
        r = bmesh.ops.create_cube(self.bm, size=1.0)
        bmesh.ops.scale(self.bm, vec=Vector(size), verts=r["verts"])
        return self._finish(r["verts"], at, rgb, code, rot, smooth=False)

    def cyl(self, r: float, h: float, at: Vec3, rgb: RGB, code: str = "matte", r2: float | None = None,
            rot: Vec3 = (0, 0, 0), segs: int = 12) -> "Part":
        """Cylinder (or cone when r2 is given) along +y, centred on `at`; r is the bottom radius."""
        res = bmesh.ops.create_cone(self.bm, cap_ends=True, segments=segs, radius1=r,
                                    radius2=r if r2 is None else r2, depth=h)
        # create_cone runs along z; turn it so it runs along y (bottom radius r at -h/2).
        bmesh.ops.rotate(self.bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(-90), 3, "X"), verts=res["verts"])
        return self._finish(res["verts"], at, rgb, code, rot, smooth=True)

    def sphere(self, r: float, at: Vec3, rgb: RGB, code: str = "matte", squash: Vec3 = (1, 1, 1),
               rot: Vec3 = (0, 0, 0), segs: int = 16, rings: int = 10) -> "Part":
        res = bmesh.ops.create_uvsphere(self.bm, u_segments=segs, v_segments=rings, radius=r)
        bmesh.ops.scale(self.bm, vec=Vector(squash), verts=res["verts"])
        return self._finish(res["verts"], at, rgb, code, rot, smooth=True)

    # -- finish -------------------------------------------------------------------------------
    def done(self) -> bpy.types.Object:
        bmesh.ops.transform(self.bm, matrix=TO_BLENDER, verts=self.bm.verts)
        me = bpy.data.meshes.new(f"{self.kind}_{self.name}")
        self.bm.to_mesh(me)
        self.bm.free()
        me.color_attributes.active_color_name = "Color"
        me.color_attributes.render_color_index = me.color_attributes.active_color_index
        ob = bpy.data.objects.new(f"{self.kind}_{self.name}", me)
        bpy.context.scene.collection.objects.link(ob)
        ob.parent = self.parent
        ob.matrix_parent_inverse = Matrix.Identity(4)
        ob.location = (TO_BLENDER @ self.joint.to_4d()).to_3d()
        ob["joint_world"] = list(_world(self.parent) + self.joint)
        return ob


def mirror(v: Vec3) -> tuple[float, float, float]:
    """The same point on the model's other side (x flipped)."""
    return (-v[0], v[1], v[2])


def descendants(ob: bpy.types.Object) -> list[bpy.types.Object]:
    out = [ob]
    for c in ob.children:
        out += descendants(c)
    return out


def export_glb(root_ob: bpy.types.Object, path: Path) -> None:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for ob in descendants(root_ob):
        ob.select_set(True)
    bpy.context.view_layer.objects.active = root_ob
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        use_selection=True,
        export_vertex_color="ACTIVE",
        export_all_vertex_colors=False,
        export_materials="NONE",
        export_texcoords=False,
        export_normals=True,
        export_tangents=False,
        export_yup=True,
        export_apply=True,
        export_animations=False,
        export_skins=False,
        export_morph=False,
        export_extras=False,
    )
