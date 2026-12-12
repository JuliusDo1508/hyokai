import unittest
from pathlib import Path

from tools.blender.run import BLENDER, blender_cmd


class BlenderCmdTest(unittest.TestCase):
    def test_paths_with_spaces_stay_single_arguments(self):
        cmd = blender_cmd(Path("D:/Claude/Browser Game/x.py"), ["--out", Path("D:/a b/hero.glb")])
        self.assertEqual(cmd[:6], [BLENDER, "-b", "--factory-startup", "--python-exit-code", "1", "--python"])
        self.assertEqual(cmd[6], str(Path("D:/Claude/Browser Game/x.py")))
        self.assertEqual(cmd[7:], ["--", "--out", str(Path("D:/a b/hero.glb"))])

    def test_script_errors_fail_the_run(self):
        # Blender exits 0 when a --python script raises, unless --python-exit-code comes BEFORE --python
        cmd = blender_cmd(Path("x.py"))
        self.assertLess(cmd.index("--python-exit-code"), cmd.index("--python"))


if __name__ == "__main__":
    unittest.main()
