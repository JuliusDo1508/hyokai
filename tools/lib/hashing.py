"""Git blob hashes, so a file can be matched against any git tree (ours or Hollowcore's)."""
import hashlib


def blob_sha(data: bytes) -> str:
    """The SHA-1 git gives this content as a blob: sha1(b"blob <len>\0" + data)."""
    return hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()
