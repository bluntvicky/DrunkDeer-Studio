"""Exercise the actual Beta 5 editor and the current editor in one browser profile.

Run with Python 3.11+ and Playwright. No server, real USB, GitHub or installer
is used. The simulated Windows update API switches which site Chromium loads.
For shallow CI checkouts set KS5_BETA5_ROOT to a separate Beta 5 checkout.
"""
import io
import json
import os
from pathlib import Path
import subprocess
import tomllib
from urllib.parse import urlsplit
import zipfile

from desktop import MOCK, URL, expect, sync_playwright
from profile_tabs import KEY, change, save, select, stored

ROOT = Path(__file__).resolve().parents[1]
OLD = "5.0.0-beta.5"
NEW = tomllib.loads((ROOT / "Cargo.toml").read_text(encoding="utf-8"))["package"]["version"]
MIME = {".html": "text/html", ".js": "text/javascript", ".css": "text/css",
        ".svg": "image/svg+xml", ".ttf": "font/ttf", ".txt": "text/plain"}


def site(root):
    return {f.relative_to(root).as_posix(): f.read_bytes()
            for f in (root / "site").rglob("*") if f.suffix in MIME and f.is_file()}


def beta5():
    if source := os.getenv("KS5_BETA5_ROOT"):
        return site(Path(source))
    archive = subprocess.check_output(
        ["git", "archive", "--format=zip", "v" + OLD, "site"], cwd=ROOT)
    with zipfile.ZipFile(io.BytesIO(archive)) as files:
        return {name: files.read(name) for name in files.namelist() if Path(name).suffix in MIME}


def run(browser):
    assert NEW != OLD, "The candidate must have its own version"
    sites = {OLD: beta5(), NEW: site(ROOT)}
    for version, assets in sites.items():
        assert version.encode() in assets["site/index.html"]
        assert version.encode() in assets["site/js/settings.js"]
        release, _, beta = version.partition("-beta.")
        if beta:
            short = release.rsplit(".", 1)[0]
            for name in ("Бета", "Beta", "测试版"):
                assert f"{short} · {name} {beta}".encode() in assets["site/js/dashboard.js"]
            assert f"Studio {short} Beta {beta}".encode() in assets["site/js/workbench.js"]
    assert f'VERSION = "{NEW}"' in (ROOT / "tools/server.py").read_text(encoding="utf-8")
    assert NEW in (ROOT / "docs/RELEASE.md").read_text(encoding="utf-8").splitlines()[0]
    current = OLD
    actions, errors = [], []

    def serve(route):
        nonlocal current
        req = route.request
        if not req.url.startswith(URL.split("?")[0]):
            return route.abort()
        path = urlsplit(req.url).path
        if path == "/api/update":
            data = req.post_data_json
            action = data["action"]
            actions.append((current, action))
            assert data["channel"] == "beta"
            if action == "status":
                return route.fulfill(json=dict(version=current, install=True, rollback=False))
            if action == "check":
                return route.fulfill(json=dict(version=NEW, current=current == NEW,
                                               notes="Simulated update", size=1048576))
            assert action == "install" and current == OLD and data["version"] == NEW
            current = NEW
            return route.fulfill(json={"restart": True})
        if path.startswith("/api/"):
            return route.fulfill(json={"open": False, "available": False, "index": -1})
        name = "site" + ("/index.html" if path == "/" else path)
        if name not in sites[current]:
            return route.fulfill(status=404)
        route.fulfill(body=sites[current][name], content_type=MIME[Path(name).suffix])

    context = browser.new_context(viewport={"width": 1366, "height": 768})
    context.set_default_timeout(10000)
    context.on("weberror", lambda e: errors.append(str(e.error)))
    p = context.new_page()
    p.route("**/*", serve)
    p.add_init_script(script=MOCK + """
        addEventListener('pagehide', () => {
            if(testKeyboard.reports.length) sessionStorage.usbDuringUpdate='1'
        })
    """)
    p.goto(URL)
    expect(p.locator("#versionText")).to_have_text("Studio " + OLD)
    change(p, 1.4)
    save(p)
    select(p, "b3")
    change(p, 1.5)
    save(p)
    before = stored(p)
    assert before["id"] == "b3"
    p.click("#version")
    expect(p.locator("#channel")).to_have_value("beta")
    p.click("#checkNow")
    expect(p.locator("#changeNotes")).to_contain_text("Simulated update")
    p.click("#install")
    with p.expect_navigation():
        p.click("#accept")

    expect(p.locator("#versionText")).to_have_text("Studio " + NEW)
    expect(p.locator("#actRange")).to_have_value("1.5")
    assert stored(p) == before
    snapshot = p.evaluate("JSON.parse(localStorage['ks5:dd31.copies'])[0]")
    assert snapshot["reason"] == "update" and json.loads(snapshot["map"][KEY[4:]]) == before
    select(p, "b2")
    expect(p.locator("#actRange")).to_have_value("1.4")
    change(p, 1.6)
    save(p)
    p.reload()
    expect(p.locator("#actRange")).to_have_value("1.6")
    select(p, "b3")
    expect(p.locator("#actRange")).to_have_value("1.5")
    p.click("#version")
    p.click("#checkNow")
    expect(p.locator("#feedback")).to_have_text("Установлена актуальная версия")
    assert actions.count((OLD, "install")) == 1
    assert (OLD, "check") in actions and (NEW, "check") in actions
    assert p.evaluate("!sessionStorage.usbDuringUpdate && testKeyboard.reports.length===0")
    assert not errors, errors
    context.close()
    print(f"Simulated {OLD} -> {NEW}: selection, update snapshot, both profiles and next save OK")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        run(browser)
        browser.close()
