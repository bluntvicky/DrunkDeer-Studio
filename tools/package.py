"""Установщик Windows, архив ZIP и подпись обновления.

Инструкция и список файлов для публикации находятся в docs/PUBLISH.md.
Подробности о параметрах доступны по команде python tools/package.py --help.
Для сборки нужны Python 3.11 или новее, NSIS 3 и OpenSSL 3.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import tomllib
import zipfile

from windows_icon import check_icon

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "dist"
APP = "DrunkDeer-Studio.exe"
VERSION = tomllib.loads((ROOT / "Cargo.toml").read_text(encoding="utf-8"))["package"]["version"]
REPO = "bluntvicky/DrunkDeer-Studio"
PORTABLE = "DrunkDeer-Studio-Portable-x64.zip"
SETUP = "DrunkDeer-Studio-Setup-x64.exe"


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def run(*args, **kw):
    return subprocess.run(args, cwd=ROOT, check=True, **kw)


def package(binary, signing_key):
    check_icon(binary)
    OUT.mkdir(exist_ok=True)
    for f in ["site/js/settings.js", "tools/server.py"]:
        if ("'" + VERSION + "'") not in (ROOT / f).read_text(encoding="utf-8").replace('"', "'"):
            raise SystemExit(f"Synchronize version {VERSION} in {f}")
    if os.getenv("GITHUB_REF_TYPE") == "tag" and os.getenv("GITHUB_REF_NAME") != "v" + VERSION:
        raise SystemExit("Tag does not match Cargo.toml")
    public = run("openssl", "pkey", "-in", signing_key, "-pubout", "-outform", "DER", stdout=subprocess.PIPE).stdout
    if public[:12].hex() != "302a300506032b6570032100" or public[12:].hex() != (ROOT/"src/update-public-key.hex").read_text().strip():
        raise SystemExit("Signing key does not match pinned public key")
    if binary.resolve() != (OUT/APP).resolve():
        shutil.copyfile(binary, OUT/APP)
    nsis = shutil.which("makensis") or r"C:\Program Files (x86)\NSIS\makensis.exe"
    run(nsis, "/V2" if os.name == "nt" else "-V2", "installer/installer.nsi")
    files, meta = archive_and_manifest()
    signature = OUT/"update.sig"
    run("openssl","pkeyutl","-sign","-rawin","-inkey",signing_key,"-in",meta,"-out",signature)
    with tempfile.TemporaryDirectory() as work:
        der=Path(work)/'public.der'
        der.write_bytes(public)
        run("openssl","pkeyutl","-verify","-rawin","-pubin","-keyform","DER","-inkey",der,
            "-in",meta,"-sigfile",signature)
    (OUT/"SHA256SUMS.txt").write_bytes("".join(f"{sha(f)}  {f.name}\n" for f in [*files,meta,signature]).encode())


def archive_and_manifest():
    """Package the Windows files already in dist, including during unsigned CI checks."""
    with zipfile.ZipFile(OUT/PORTABLE, "w", zipfile.ZIP_DEFLATED, compresslevel=8) as z:
        z.write(OUT/APP, APP)
        for f in ["README.md", "LICENSE", "SECURITY.md", "site/NOTICES.txt", "site/fonts/Onest-LICENSE.txt",
                  "docs/README.ru.md", "docs/README.en.md", "docs/README.zh-CN.md",
                  "docs/PRIVACY.md", "docs/PUBLISH.md", "docs/ZET-ARDOR.md",
                  "docs/CIDOO.md", "docs/DARK-PROJECT.md", "docs/RELEASE.md"]:
            z.write(ROOT/f, f)
        for language in ("ru", "en", "zh-CN"):
            screenshots = ROOT / "docs/screenshots" / language
            for screenshot in sorted(screenshots.glob("*.png")):
                z.write(screenshot, screenshot.relative_to(ROOT))
    with zipfile.ZipFile(OUT/PORTABLE) as z:
        if z.read(APP) != (OUT/APP).read_bytes():
            raise SystemExit("Portable executable differs from the Windows build")
    files = [OUT/name for name in [APP, PORTABLE, SETUP]]
    manifest = {
        "project":REPO, "target":"windows-x64", "version":VERSION,
        "asset":APP, "bytes":(OUT/APP).stat().st_size,"sha256":sha(OUT/APP),
        "distributions":{f.name:sha(f) for f in files[1:]}
    }
    meta = OUT/"update.json"
    meta.write_bytes((json.dumps(manifest,indent=2,sort_keys=True)+"\n").encode())
    return files, meta


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description="Сборка установщика, архива ZIP и подписи обновления Studio.")
    cli.add_argument("--binary", type=Path, default=ROOT/"target"/"release"/APP,
                     help="Путь к собранной Studio (по умолчанию target/release/DrunkDeer-Studio.exe)")
    cli.add_argument("--key", type=Path, help="Путь к закрытому ключу подписи вне папки проекта")
    args = cli.parse_args()
    secret = os.environ.pop("STUDIO_SIGNING_KEY", "")
    with tempfile.TemporaryDirectory() as tmp:
        if args.key:
            key = args.key.resolve()
        elif secret:
            key = Path(tmp)/"studio.pem"
            key.write_bytes(secret.strip().encode("ascii")+b"\n")
        else:
            raise SystemExit("Supply --key outside this repository or a protected STUDIO_SIGNING_KEY.")
        if key.is_relative_to(ROOT):
            raise SystemExit("Keep private keys outside the repository.")
        package(args.binary, key)
