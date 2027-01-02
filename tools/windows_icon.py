"""Verify the embedded Studio icon without executing the Windows binary."""
from pathlib import Path
from struct import unpack_from


ICON = Path(__file__).resolve().parents[1] / "assets/studio.ico"
RT_ICON, RT_GROUP_ICON = 3, 14


def resources(exe):
    """Resolve resource ids in our x64 PE, including when packaging on Linux."""
    pe, = unpack_from("<I", exe, 60)
    if exe[:2] != b"MZ" or exe[pe:pe+6] != b"PE\0\0\x64\x86":
        raise ValueError("Expected a Windows x64 executable")
    count, = unpack_from("<H", exe, pe + 6)
    size, = unpack_from("<H", exe, pe + 20)
    header = pe + 24
    if size < 136 or exe[header:header+2] != b"\x0b\x02":
        raise ValueError("Expected a PE32+ optional header")
    # IMAGE_DIRECTORY_ENTRY_RESOURCE is the third PE32+ data directory.
    rva, length = unpack_from("<II", exe, header + 112 + 2 * 8)
    if not rva or not length:
        raise ValueError("Missing PE resources (RT_GROUP_ICON 101 and RT_ICON)")

    def offset(address, length):
        for i in range(count):
            section = header + size + 40 * i
            start, raw_size, raw = unpack_from("<III", exe, section + 12)
            delta = address - start
            if 0 <= delta and delta + length <= raw_size and raw + delta + length <= len(exe):
                return raw + delta
        raise ValueError("Invalid PE resource address")

    root = offset(rva, length)
    tree = memoryview(exe)[root:root+length]

    def entry(directory, key, subdirectory):
        named, ids = unpack_from("<HH", tree, directory + 12)
        for i in range(named, named + ids):
            name, target = unpack_from("<II", tree, directory + 16 + 8 * i)
            if key is None or name == key:
                if bool(target & 0x80000000) != subdirectory:
                    raise ValueError("Invalid PE resource hierarchy")
                return target & 0x7fffffff
        raise ValueError(f"Missing PE resource entry {key}")

    def read(kind, number):
        names = entry(0, kind, True)
        languages = entry(names, number, True)
        leaf = entry(languages, None, False)
        address, size = unpack_from("<II", tree, leaf)
        start = offset(address, size)
        return exe[start:start+size]

    return read


def check_icon(path):
    read = resources(Path(path).read_bytes())
    group = read(RT_GROUP_ICON, 101)
    ico = ICON.read_bytes()
    reserved, kind, count = unpack_from("<HHH", ico)
    if (reserved, kind) != (0, 1) or not count or group[:6] != ico[:6] or len(group) != 6 + count * 14:
        raise ValueError("Invalid RT_GROUP_ICON 101")
    for i in range(count):
        # An ICO offset becomes a 16-bit RT_ICON id in GRPICONDIRENTRY.
        src, dst = 6 + 16 * i, 6 + 14 * i
        size, start = unpack_from("<II", ico, src + 8)
        number, = unpack_from("<H", group, dst + 12)
        if not size or start + size > len(ico) or ico[src:src+12] != group[dst:dst+12]:
            raise ValueError(f"Invalid RT_GROUP_ICON 101 entry {i}")
        if read(RT_ICON, number) != ico[start:start+size]:
            raise ValueError(f"RT_ICON {number} differs from assets/studio.ico")
    print(f"{Path(path).name}: RT_GROUP_ICON 101 and {count} RT_ICON images match studio.ico")
