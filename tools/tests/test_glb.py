import json
import struct
import tempfile
import unittest
from pathlib import Path

from tools.glb.check import check_glb
from tools.glb.read import read_glb

PARTS = ["body", "wing_L", "wing_R"]


def _make_glb(path: Path, nodes: list[dict], *, colour_type: str | None = "VEC4", pos_min=(-0.1, -0.2, -0.1), pos_max=(0.1, 0.2, 0.1)) -> Path:
    """A tiny but well-formed GLB: every node with "mesh": True gets one primitive sharing the same accessors."""
    accessors = [{"componentType": 5126, "count": 3, "type": "VEC3", "min": list(pos_min), "max": list(pos_max)}]
    attributes = {"POSITION": 0}
    if colour_type:
        accessors.append({"componentType": 5123, "normalized": True, "count": 3, "type": colour_type})
        attributes["COLOR_0"] = 1
    gltf_nodes = []
    for n in nodes:
        g = {k: v for k, v in n.items() if k != "mesh"}
        if n.get("mesh"):
            g["mesh"] = 0
        gltf_nodes.append(g)
    doc = {
        "asset": {"version": "2.0"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": gltf_nodes,
        "meshes": [{"primitives": [{"attributes": attributes}]}],
        "accessors": accessors,
        "buffers": [{"byteLength": 4}],
    }
    js = json.dumps(doc).encode()
    js += b" " * (-len(js) % 4)
    binary = b"\0\0\0\0"
    total = 12 + 8 + len(js) + 8 + len(binary)
    data = struct.pack("<4sII", b"glTF", 2, total) + struct.pack("<I4s", len(js), b"JSON") + js + struct.pack("<I4s", len(binary), b"BIN\0") + binary
    path.write_bytes(data)
    return path


def gnat(**override) -> list[dict]:
    nodes = [
        {"name": "gnat", "children": [1]},
        {"name": "gnat_body", "translation": [0, 0.2, 0], "children": [2, 3], "mesh": True},
        {"name": "gnat_wing_L", "translation": [0.1, 0.2, 0], "mesh": True},
        {"name": "gnat_wing_R", "translation": [-0.1, 0.2, 0], "mesh": True},
    ]
    for i, extra in override.items():
        nodes[int(i[1:])].update(extra)
    return nodes


class GlbCheckTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def run_check(self, nodes, **kw):
        glb_kw = {k: kw.pop(k) for k in ("colour_type", "pos_min", "pos_max") if k in kw}
        path = _make_glb(self.dir / "m.glb", nodes, **glb_kw)
        kw.setdefault("grounded", True)  # the fixture is named gnat, but these tests exercise the floor rule
        return check_glb(path, "gnat", parts=PARTS, **kw)

    def test_read_glb_returns_json_and_bin(self):
        doc, binary = read_glb(_make_glb(self.dir / "r.glb", gnat()))
        self.assertEqual(doc["nodes"][0]["name"], "gnat")
        self.assertEqual(binary, b"\0\0\0\0")

    def test_valid_model_passes(self):
        # lowest point: body at y .2 + min -.2 = 0; highest: wings .2+.2 + max .2 = .6
        self.assertEqual(self.run_check(gnat(), height=0.6), [])

    def test_vec3_colour_flagged(self):
        problems = self.run_check(gnat(), colour_type="VEC3")
        self.assertTrue(any("COLOR_0" in p and "VEC4" in p for p in problems), problems)

    def test_missing_colour_flagged(self):
        problems = self.run_check(gnat(), colour_type=None)
        self.assertTrue(any("no COLOR_0" in p for p in problems), problems)

    def test_rotation_flagged(self):
        problems = self.run_check(gnat(n2={"rotation": [0, 0.7071, 0, 0.7071]}))
        self.assertTrue(any("gnat_wing_L" in p and "rotation" in p for p in problems), problems)

    def test_identity_rotation_allowed(self):
        self.assertEqual(self.run_check(gnat(n2={"rotation": [0, 0, 0, 1]})), [])

    def test_nonunit_scale_flagged(self):
        problems = self.run_check(gnat(n3={"scale": [2, 2, 2]}))
        self.assertTrue(any("gnat_wing_R" in p and "scale" in p for p in problems), problems)

    def test_bad_prefix_flagged(self):
        problems = self.run_check(gnat(n3={"name": "wing_R"}))
        self.assertTrue(any("'wing_R'" in p and "gnat_" in p for p in problems), problems)

    def test_missing_root_flagged(self):
        problems = self.run_check(gnat(n0={"name": "Scene"}))
        self.assertTrue(any("no node named 'gnat'" in p for p in problems), problems)

    def test_missing_required_part_flagged(self):
        path = _make_glb(self.dir / "m.glb", gnat())
        problems = check_glb(path, "gnat", parts=PARTS + ["eye"])
        self.assertTrue(any("missing part" in p and "eye" in p for p in problems), problems)

    def test_feet_below_floor_flagged(self):
        problems = self.run_check(gnat(), pos_min=(-0.1, -0.3, -0.1))
        self.assertTrue(any("below the floor" in p for p in problems), problems)

    def test_floating_model_flagged(self):
        problems = self.run_check(gnat(), pos_min=(-0.1, -0.1, -0.1))
        self.assertTrue(any("floats" in p for p in problems), problems)

    def test_airborne_kinds_skip_the_floor_check(self):
        # flyers, the hovering boss and spinning pickups are lifted by the game, so their model space may go below 0
        path = _make_glb(self.dir / "f.glb", gnat(), pos_min=(-0.1, -0.9, -0.1))
        self.assertEqual(check_glb(path, "gnat", parts=PARTS, grounded=False), [])
        self.assertTrue(check_glb(path, "gnat", parts=PARTS, grounded=True))

    def test_known_flyers_default_to_airborne(self):
        from tools.glb.check import is_grounded
        self.assertFalse(is_grounded("kite"))
        self.assertFalse(is_grounded("pk_health"))
        self.assertTrue(is_grounded("hero"))
        self.assertTrue(is_grounded("warden"))

    def test_height_out_of_tolerance_flagged(self):
        problems = self.run_check(gnat(), height=1.94)
        self.assertTrue(any("height" in p for p in problems), problems)


if __name__ == "__main__":
    unittest.main()
