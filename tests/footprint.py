"""Compare local Studio builds in separate, clean Chromium sessions.

Set CHROMIUM_PATH to an installed browser. With the server stopped, run
python tests/footprint.py OLD_EXE NEW_EXE. Requires playwright and psutil.
The A75 is simulated. The measurements are private resident memory (MiB),
not the sum of RSS values, which would count shared pages more than once.
"""
import json
import os
from pathlib import Path
import subprocess
import sys
import time

import psutil
from playwright.sync_api import sync_playwright
from desktop import MOCK, URL

HOME = URL.split("?")[0]


def private(pid):
    return psutil.Process(pid).memory_full_info().uss / (1024 * 1024)


def measure(pw, path):
    with subprocess.Popen([Path(path).resolve(), "--server-only"], stdout=subprocess.DEVNULL) as server:
        try:
            time.sleep(.5)
            if server.poll() is not None:
                raise RuntimeError("Close the existing Studio before sampling.")
            results = {"server": round(private(server.pid), 1)}
            browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
            system = browser.new_browser_cdp_session()
            context = browser.new_context(viewport={"width": 1430, "height": 960})
            context.add_init_script(script="if(location.origin==='http://127.0.0.1:17876'){" +
                                    MOCK + ";hid.getDevices=async()=>[keyboard]}")
            page = context.new_page()

            def sample():
                page.wait_for_timeout(900)
                pids = {p["id"] for p in system.send("SystemInfo.getProcessInfo")["processInfo"]}
                total = 0
                for pid in pids:
                    if pid > 0:
                        try:
                            total += private(pid)
                        except psutil.NoSuchProcess:
                            pass
                return round(total)

            results["blank"] = sample()
            page.goto(HOME + "?studio=app", wait_until="networkidle")
            page.wait_for_selector("#status.online", timeout=8000)
            results["editor"] = sample()
            # Close just Studio, keeping the same browser and a blank tab alive.
            blank_tab = context.new_page()
            page.close()
            page = blank_tab
            results["closed"] = sample()
            tab = context.new_cdp_session(page)
            page.goto(HOME + "?studio=app", wait_until="networkidle")
            page.wait_for_selector("#status.online", timeout=8000)
            for _ in range(3):
                page.evaluate("""() => {
                  for(let i=0;i<5;i++)
                    for(const t of ['light','map','stats','sense'])
                      document.querySelector('[data-tab='+t+']').click()
                }""")
                page.wait_for_timeout(800)
            tab.send("HeapProfiler.collectGarbage")
            results["switch60"] = sample()
            for _ in range(4):
                extra = context.new_page()
                extra.goto(HOME, wait_until="domcontentloaded")
                extra.wait_for_selector("#standby,#status.online,#ksConnect", timeout=8000)
                extra.wait_for_timeout(750)
            results["five"] = sample()
            for extra in context.pages[1:]:
                extra.close()
            page.bring_to_front()
            results["again"] = sample()
            results["browser"] = browser.version
            browser.close()
            results["serverAfter"] = round(private(server.pid), 1)
            return results
        finally:
            server.terminate()


if __name__ == "__main__":
    if len(sys.argv) < 2:
        raise SystemExit("Pass one or more Studio executable paths.")
    with sync_playwright() as pw:
        for path in sys.argv[1:]:
            results = measure(pw, path)
            # A hosted runner may lack a Windows Explorer shell. Never
            # start the interactive tray on a user's machine in this test.
            if sys.platform == "win32" and os.getenv("RUNNER_ENVIRONMENT") == "github-hosted":
                from urllib.request import Request, urlopen
                proc = subprocess.Popen([Path(path).resolve(), "--no-browser"])
                try:
                    time.sleep(2)
                    req = Request(HOME + "api/tray", data=b'{"action":"status"}',
                                  headers={"Origin": HOME.rstrip("/"), "X-Studio":"desktop-3"})
                    with urlopen(req, timeout=3) as response:
                        if json.load(response).get("available"):
                            results["idleTray"] = round(private(proc.pid), 1)
                except OSError:
                    pass
                finally:
                    if proc.poll() is None:
                        proc.terminate()
                    proc.wait(5)
            print(json.dumps(results), flush=True)
