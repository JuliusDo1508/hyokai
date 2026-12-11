import unittest
from pathlib import Path

from tools.blender.run import BLENDER, blender_cmd


class BlenderCmdTest(unittest.TestCase):
    def test_paths_with_spaces_stay_single_arguments(self):
        cmd = blender_cmd(Path("D:/Claude/Browser Game/x.py"), ["--out", Path("D:/a b/hero.glb")])
        self.assertEqual(cmd[:4], [BLENDER, "-b", "--factory-startup", "--python"])
        self.assertEqual(cmd[4], str(Path("D:/Claude/Browser Game/x.py")))
        self.assertEqual(cmd[5:], ["--", "--out", str(Path("D:/a b/hero.glb"))])


if __name__ == "__main__":
    unittest.main()
