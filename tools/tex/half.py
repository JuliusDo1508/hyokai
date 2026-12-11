"""Julius's exercise: the half-size copy every texture needs.

On phones (and on the FAST picture setting) the game loads only `<name>@half.webp`, never the full file,
so each texture needs a copy at exactly half the width and height, next to the original.

make_half(Path(".../tex/market/02.webp")) must:
  - open the image,
  - resize it to (width // 2, height // 2) with a good filter (Image.LANCZOS),
  - save it as WebP (quality 88) next to the source, named "02@half.webp",
  - return that new path.
Keep the image mode as it is (RGB stays RGB).

Run `npm run test:tools`: test_make_half is skipped until this works, then it must pass.
"""
from pathlib import Path


def make_half(src: Path) -> Path:
    raise NotImplementedError("Julius: implement make_half (see the docstring above)")
