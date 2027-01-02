"""Regression for a Windows build that silently dropped its icon."""
from pathlib import Path
import struct
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
from windows_icon import check_icon


def without_icon(source, destination):
    # Clear the resource directory in a disposable copy. Keep all raw icon
    # bytes in place so a substring check cannot satisfy this regression.
    data = bytearray(source.read_bytes())
    pe, = struct.unpack_from("<I", data, 60)
    struct.pack_into("<II", data, pe + 24 + 112 + 16, 0, 0)
    destination.write_bytes(data)


if __name__ == "__main__":
    binary = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "target/release/DrunkDeer-Studio.exe"
    check_icon(binary)
    with tempfile.TemporaryDirectory() as work:
        broken = Path(work) / "missing-icon.exe"
        without_icon(binary, broken)
        try:
            check_icon(broken)
        except ValueError as error:
            if "Missing PE resources" not in str(error):
                raise
            print("Rejected an EXE without a resource directory")
        else:
            raise AssertionError("An EXE without a usable icon was accepted")
