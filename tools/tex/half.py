"""The half-size copy every texture needs. (Planned as Julius's exercise; written during the spike because the
first real texture needed it. Compare with your own version if you write one.)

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

from PIL import Image


def make_half(src: Path) -> Path:
    src = Path(src)
    out = src.with_name(f"{src.stem}@half.webp")
    with Image.open(src) as im:
        half = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)  # resize keeps the mode
    half.save(out, "WEBP", quality=88)
    return out
