"""Shared bits for the API clients: keys from the environment, errors, atomic file writes."""
from __future__ import annotations

import os
import sys
from pathlib import Path


class MissingKey(RuntimeError):
    def __init__(self, name: str):
        super().__init__(f"{name} is not set. Set it as a user environment variable, then try again.")


class ApiError(RuntimeError):
    """An API said no. The message carries the service's reason, never the key."""


def _user_env(name: str) -> str | None:
    """A user-scope variable set after this process started (Windows keeps those in the registry)."""
    if sys.platform != "win32":
        return None
    import winreg

    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment") as k:
            return winreg.QueryValueEx(k, name)[0] or None
    except OSError:
        return None


def env_key(name: str) -> str:
    # strip: a pasted key with a trailing newline would make requests print it in an InvalidHeader error
    value = (os.environ.get(name) or "").strip() or (_user_env(name) or "").strip()
    if not value:
        raise MissingKey(name)
    return value


def write_atomic(out: Path, data: bytes) -> Path:
    """Write to <out>.part first, then rename, so a crash never leaves a half-written asset."""
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = out.with_name(out.name + ".part")
    tmp.write_bytes(data)
    os.replace(tmp, out)
    return out


def reason(resp) -> str:
    """The error text a service returned (never includes our request headers)."""
    try:
        body = resp.json()
    except Exception:
        return (resp.text or "")[:300]
    err = body.get("error") or body.get("detail") or body
    if isinstance(err, dict):
        return str(err.get("message") or err)[:300]
    return str(err)[:300]
