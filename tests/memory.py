"""One active editor, lightweight duplicates, tray and sign-in preferences.

Start Studio first. No physical keyboard or registry access is required.
"""
import os
from playwright.sync_api import sync_playwright, expect
from desktop import MOCK, URL

HOME = URL.split("?")[0]


def run(browser):
    context = browser.new_context(viewport={"width": 1430, "height": 960})
    errors = []
    context.on("weberror", lambda error: errors.append(str(error.error)))
    context.add_init_script(script="if(location.origin==='http://127.0.0.1:17876'){" + MOCK + ";hid.getDevices=async()=>[keyboard]}")
    context.set_default_timeout(6000)
    state = dict(windows=True, tray=True, startup=False, minimized=False, trayOnly=False, other=False)
    requests = []
    command = {"open": False}

    def system(route):
        req = route.request.post_data_json
        action = req["action"]
        requests.append(action)
        if action == "updatesRequested":
            route.fulfill(json=command.copy())
            command["open"] = False
            return
        if action != "status":
            state[action] = req["value"]
        route.fulfill(json=state)

    context.route("**/api/system", system)
    context.route("**/api/update", lambda r: r.fulfill(json={"install": True, "rollback": False}))
    first = context.new_page()
    first.goto(HOME + "?studio=app", wait_until="networkidle")
    expect(first.locator("#status.online")).to_be_visible()
    assert first.evaluate("testKeyboard.reports.length") == 1
    assert not first.evaluate(r"""performance.getEntriesByType('resource').some(
        r=>/\/(english|chinese)\.js$/.test(r.name))""")
    first.click("#settings")
    first.click("#systemPage")
    expect(first.locator("#startup")).to_be_enabled()
    expect(first.locator("#trayOnly")).to_be_disabled()
    first.click("#startup")
    first.click("#minimized")
    first.click("#trayOnly")
    expect(first.locator("#minimized")).to_be_disabled()
    expect(first.locator("#trayOnly")).to_have_attribute("aria-checked","true")
    first.click("#trayOnly")
    expect(first.locator("#minimized")).to_have_attribute("aria-checked","true")
    expect(first.locator("#minimized")).to_be_enabled()
    first.keyboard.press("Escape")
    command["open"] = True
    first.evaluate("window.dispatchEvent(new Event('focus'))")
    expect(first.locator("#checkNow")).to_be_visible()
    assert len(context.pages) == 1
    first.keyboard.press("Escape")

    waiting = context.new_page()
    before = len(requests)
    waiting.goto(HOME, wait_until='networkidle')
    expect(waiting.locator("#standby")).to_be_visible()
    assert not waiting.evaluate("testKeyboard.reports.length")
    assert len(requests) == before
    assert not waiting.evaluate(r"""performance.getEntriesByType('resource').some(
        r=>r.name.endsWith('/dashboard.js'))""")
    first.close()
    waiting.bring_to_front()
    expect(waiting.locator("#status.online")).to_be_visible()
    assert waiting.evaluate("testKeyboard.reports.length") == 1

    extra = context.new_page()
    extra.goto(HOME + '?home=1')
    extra.click("#openExtra")
    expect(extra.locator("#ksConnect")).to_be_visible()
    assert not extra.evaluate("testKeyboard.reports.length")
    assert not errors, errors
    context.close()
    print("One editor, no duplicate USB probes, activation, update routing and tray options OK")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        run(browser)
        browser.close()
