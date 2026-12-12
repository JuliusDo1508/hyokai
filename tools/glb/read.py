"""Read a binary glTF (.glb): returns its JSON document and its binary chunk."""
from __future__ import annotations

import json
import struct
from pathlib import Path


def read_glb(path: Path) -> tuple[dict, bytes]:
    data = Path(path).read_bytes()
    magic, version, length = struct.unpack_from("<4sII", data, 0)
    if magic != b"glTF" or version != 2:
        raise ValueError(f"{path}: not a glTF 2 binary")
    doc, binary, off = None, b"", 12
    while off < min(length, len(data)):
        size, kind = struct.unpack_from("<I4s", data, off)
        chunk = data[off + 8 : off + 8 + size]
        if kind == b"JSON":
            doc = json.loads(chunk.decode("utf8"))
        elif kind == b"BIN\0":
            binary = chunk
        off += 8 + size
    if doc is None:
        raise ValueError(f"{path}: no JSON chunk")
    return doc, binary
