"""Verify the tested Windows binary, installer and portable ZIP before signing."""
import hashlib
import json
from pathlib import Path
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import package


def check():
    out = package.OUT
    if any((out / name).exists() for name in ("update.sig", "SHA256SUMS.txt")):
        raise SystemExit("Use a fresh build directory. Refusing to modify a signed package.")
    app = (out / package.APP).read_bytes()
    assert app == (ROOT / "target/release" / package.APP).read_bytes()
    assert app.startswith(b"MZ") and (out / package.SETUP).read_bytes().startswith(b"MZ")
    files, meta = package.archive_and_manifest()
    with zipfile.ZipFile(out / package.PORTABLE) as archive:
        assert archive.testzip() is None
        assert archive.read(package.APP) == app
        assert archive.read("docs/RELEASE.md") == (ROOT / "docs/RELEASE.md").read_bytes()
    manifest = json.loads(meta.read_bytes())
    assert manifest["version"] == package.VERSION
    assert manifest["target"] == "windows-x64" and manifest["project"] == package.REPO
    assert manifest["asset"] == package.APP and manifest["bytes"] == len(app)
    assert manifest["sha256"] == hashlib.sha256(app).hexdigest()
    assert manifest["distributions"] == {
        name: hashlib.sha256((out / name).read_bytes()).hexdigest()
        for name in (package.PORTABLE, package.SETUP)
    }
    for path in [*files, meta]:
        print(package.sha(path), path.name)


if __name__ == "__main__":
    check()
