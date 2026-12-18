"""Проверка ярлыков, автозапуска и удаления Studio.

Тест меняет настройки Windows в одноразовой среде GitHub Actions.
Параметр --packaged выбирает готовый установщик из dist.
"""
import ctypes
import filecmp
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
from urllib.request import Request, urlopen

if sys.platform != "win32" or os.getenv("RUNNER_ENVIRONMENT") != "github-hosted":
    raise SystemExit("Run this installation test only on a fresh Windows GitHub runner.")

import winreg

ORIGIN = "http://127.0.0.1:17876"
RUN = r"Software\Microsoft\Windows\CurrentVersion\Run"
PREFS = r"Software\DrunkDeer Studio"
UNINSTALL = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\DrunkDeerStudio"
NAME = "DrunkDeerStudio"
APP = "DrunkDeer-Studio.exe"
SETUP = Path("dist/DrunkDeer-Studio-Setup-x64.exe").resolve()


def read(key, name):
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, key) as handle:
            return winreg.QueryValueEx(handle, name)[0]
    except FileNotFoundError:
        return None


def shortcut(folder):
    buf = ctypes.create_unicode_buffer(260)
    assert ctypes.windll.shell32.SHGetFolderPathW(0, folder, 0, 0, buf) == 0
    return Path(buf.value) / "Keyboard Studio.lnk"


def system(action="status", value=None):
    req = Request(ORIGIN + "/api/system",
                  headers={"Origin": ORIGIN, "X-Studio": "desktop-3", "Content-Type": "application/json"},
                  data=json.dumps(dict(action=action, value=value)).encode())
    with urlopen(req, timeout=3) as reply:
        return json.load(reply)


def exercise(exe):
    proc = subprocess.Popen([exe, "--server-only"])
    try:
        for _ in range(60):
            time.sleep(.15)
            assert proc.poll() is None
            try:
                state = system()
                break
            except OSError:
                continue
        else:
            raise TimeoutError("Studio did not start")
        assert state == dict(windows=True, tray=True, trayOnly=False, startup=False, minimized=False, other=False), state
        assert system("updatesRequested") == {"open":False}
        assert system("trayOnly", True)["error"] == "inactive"
        assert system("minimized", True)["error"] == "inactive"
        assert system("startup", True)["startup"]
        assert read(RUN, NAME) == f'"{exe}" --autostart'
        assert system("minimized", True)["minimized"]
        assert system("startup", False)["minimized"] is False
        assert read(RUN, NAME) is None
        assert system("startup", True)["startup"]
        assert system("minimized", True)["minimized"]
        assert system("trayOnly", True)["trayOnly"]
        assert read(PREFS, "TrayOnlyAtLogin") == 1
        assert not system("trayOnly", False)["trayOnly"]
        assert system("trayOnly", True)["trayOnly"]
        assert system("tray", False)["tray"] is False
        assert read(PREFS, "CloseToTray") == 0
    finally:
        proc.terminate()
        proc.wait(10)


def run(command):
    subprocess.run(command, timeout=45, check=True)


desktop, menu = shortcut(0x10), shortcut(2)
assert not desktop.exists() and not menu.exists()
assert read(RUN, NAME) is None and read(PREFS, "CloseToTray") is None
assert read(UNINSTALL, "DisplayName") is None
if sys.argv[1:] != ["--packaged"]:
    SETUP.parent.mkdir(exist_ok=True)
    shutil.copyfile(Path("target/release") / APP, SETUP.parent / APP)
    run([r"C:\Program Files (x86)\NSIS\makensis.exe", "/V2", "installer/installer.nsi"])
with tempfile.TemporaryDirectory() as temp:
    folder = Path(temp) / "Studio test"
    exe = folder / APP
    # NSIS expects /D and _?= last in the command line, without quotes.
    run(f'"{SETUP}" /S /D={folder}')
    assert desktop.is_file() and menu.is_file() and exe.is_file()
    assert read(UNINSTALL, "DisplayName") == "Keyboard Studio"
    assert read(RUN, NAME) is None
    assert filecmp.cmp(exe, SETUP.parent / APP, shallow=False)
    exercise(exe)
    assert read(RUN, NAME) == f'"{exe}" --autostart --minimized'
    run(f'"{SETUP}" /S')
    assert read(RUN, NAME) == f'"{exe}" --autostart --minimized'
    assert read(PREFS, "CloseToTray") == 0
    assert read(PREFS, "TrayOnlyAtLogin") == 1
    assert desktop.is_file() and menu.is_file()
    run(f'"{folder / "Uninstall.exe"}" /S _?={folder}')
    assert not exe.exists() and not desktop.exists() and not menu.exists()
    assert read(RUN, NAME) is None and read(PREFS, "CloseToTray") is None
    assert read(PREFS, "TrayOnlyAtLogin") is None
    assert read(UNINSTALL, "DisplayName") is None
    # A previous installer stored the path only in DisplayIcon.
    shutil.copyfile(SETUP.parent / APP, exe)
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, UNINSTALL) as key:
        winreg.SetValueEx(key, "DisplayIcon", 0, winreg.REG_SZ, str(exe))
        winreg.SetValueEx(key, "DisplayName", 0, winreg.REG_SZ, "DrunkDeer Studio")
    run(f'"{SETUP}" /S')
    assert read(UNINSTALL, "InstallLocation") == str(folder)
    assert desktop.is_file() and menu.is_file()
    # An existing 4.1 installation has two registered shortcuts.
    old_menu = menu.with_name("DrunkDeer Studio.lnk")
    old_desktop = desktop.with_name("DrunkDeer Studio.lnk")
    menu.rename(old_menu)
    desktop.rename(old_desktop)
    run(f'"{SETUP}" /S')
    assert desktop.is_file() and menu.is_file()
    assert not old_menu.exists() and not old_desktop.exists()
    # A reinstall should respect the user's saved choice of either shortcut.
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, UNINSTALL, 0, winreg.KEY_SET_VALUE) as key:
        winreg.SetValueEx(key, "DesktopShortcut", 0, winreg.REG_DWORD, 0)
    desktop.unlink()
    run(f'"{SETUP}" /S')
    assert not desktop.exists() and menu.is_file()
    run(f'"{folder / "Uninstall.exe"}" /S _?={folder}')
    assert not menu.exists() and not exe.exists()
    print("Windows shortcuts, sign-in, tray preferences, legacy upgrade and uninstall passed")
