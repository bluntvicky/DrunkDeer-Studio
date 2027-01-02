"""Manual profile changes in a simulated A75 editor. No physical keyboard."""
import os

from desktop import MOCK, URL, expect, sync_playwright
from profile_tabs import KEY, change, editors, save, select, stored


def current(page, profile, value):
    expect(page.locator(f'[data-profile="{profile}"].current')).to_have_count(1)
    expect(page.locator("#actRange")).to_have_value(str(value))


def switch_draft(page):
    page.click("#connect")
    expect(page.locator("#status.online")).to_be_visible()
    current(page, "b2", 1.2)
    change(page, 1.4)
    select(page, "b3")
    assert page.input_value("#actRange") == "1.4", "Selection lost the Balance draft"
    page.keyboard.press("Escape")
    current(page, "b2", 1.4)
    page.click("#undo")
    current(page, "b2", 1.2)
    page.click("#redo")
    page.keyboard.press("Alt+Shift+1")
    current(page, "b2", 1.4)
    page.keyboard.press("Alt+Shift+2")
    page.click("#draftStay")
    current(page, "b2", 1.4)
    select(page, "b3")
    page.click("#draftSave")
    current(page, "b3", 0.8)
    assert stored(page)["builtIns"]["b2"]["keys_array"][44]["action_point"] == 1.4
    change(page, 1.5)
    page.keyboard.press("Alt+Shift+1")
    page.click("#draftDiscard")
    current(page, "b2", 1.4)
    assert "b3" not in stored(page)["builtIns"]
    assert page.evaluate("testKeyboard.reports.map(p=>p[0])") == [160]
    print("A75 list, keyboard shortcuts, stay, undo, local save and discard OK")


def menu_and_model(page):
    with page.expect_download() as exported:
        page.click("#export")
    page.click("#create")
    page.fill("#name", "W" * 40)
    page.click("#accept")
    page.wait_for_selector("#custom .current")
    select(page, "b2")
    change(page, 1.4)
    page.click("#custom .icon")
    page.click("#draftStay")
    current(page, "b2", 1.4)
    page.click("#device")
    page.click('[data-model="754"]')
    current(page, "b2", 1.4)
    assert page.evaluate("localStorage['ks5:studio.model']") == "75"
    page.set_input_files("#file", exported.value.path())
    page.click("#accept")
    expect(page.locator("#custom .prof")).to_have_count(2)
    current(page, "b2", 1.4)
    page.locator("#custom .icon").first.click()
    page.click("#draftSave")
    expect(page.locator("#name")).to_be_visible()
    page.keyboard.press("Escape")
    change(page, 1.3)
    select(page, "b2")
    expect(page.locator("#draftName")).to_have_text("W" * 40)
    page.set_viewport_size({"width": 430, "height": 735})
    assert page.locator("#modal").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    page.click("#draftDiscard")
    page.set_viewport_size({"width": 1366, "height": 768})
    page.click("#device")
    page.click('[data-model="754"]')
    assert page.evaluate("localStorage['ks5:studio.model']") == "754"
    page.click("#device")
    page.click('[data-model="75"]')
    current(page, "b2", 1.4)
    assert not page.evaluate("testKeyboard.reports.length")
    print("User menu waits for confirmation, model change and import preserve draft")


def quota(page):
    change(page, 1.4)
    page.evaluate("""key=>{
        const set=Storage.prototype.setItem
        Storage.prototype.setItem=function(k,v){
            if(k===key)throw new DOMException('Full','QuotaExceededError')
            set.call(this,k,v)
        }
    }""", KEY)
    select(page, "b3")
    page.click("#draftSave")
    expect(page.locator("#toast")).to_contain_text("не смог сохранить")
    current(page, "b2", 1.4)
    expect(page.locator("#undo")).to_be_enabled()
    assert not page.evaluate("testKeyboard.reports.length")
    print("Quota error kept the original editor, draft and undo stack")


def live(page):
    page.click("#connect")
    expect(page.locator("#status.online")).to_be_visible()
    page.click("#sync")
    page.click("#accept")
    expect(page.locator("#syncText")).to_have_text("Live-режим · Вкл.")
    change(page, 1.4)
    expect(page.locator("#syncText")).to_have_text("Live-режим · Вкл.")
    before = page.evaluate("testKeyboard.reports.length")
    assert before > 1
    select(page, "b3")
    page.keyboard.press("Alt+Shift+2")
    current(page, "b2", 1.4)
    page.wait_for_timeout(300)
    assert page.evaluate("testKeyboard.reports.length") == before
    assert page.evaluate("!!localStorage['ks5:studio.rollback.75']")
    page.click("#syncText")
    page.click("#accept")
    expect(page.locator("#sync")).to_have_attribute("aria-checked", "false")
    current(page, "b2", 1.2)
    assert not page.evaluate("localStorage['ks5:studio.rollback.75']")
    print("Live kept the draft and USB baseline until explicit cancellation")


def game(page):
    change(page, 1.4)
    page.click("#games")
    page.click("#autoSwitch")
    page.keyboard.press("Escape")
    page.wait_for_timeout(3500)
    current(page, "b2", 1.4)
    assert not page.evaluate("testKeyboard.reports.length")
    page.click("#state .restore")
    expect(page.locator('[data-profile="b4"].current')).to_have_count(1, timeout=8000)
    print("A game rule did not replace an unsaved draft")


def game_write(page):
    select(page, "b4")
    change(page, 1.1)
    select(page, "b2")
    page.click("#draftSave")
    current(page, "b2", 1.2)
    page.click("#connect")
    expect(page.locator("#status.online")).to_be_visible()
    # Start a local edit just as an authorized automatic transfer starts.
    page.evaluate("""()=>{
        const send=testKeyboard.sendReport.bind(testKeyboard)
        testKeyboard.sendReport=(id,packet)=>{
            if(testKeyboard.reports.length===1){
                const slider=document.getElementById("actRange")
                slider.value="1.4"
                for(const t of ["input","change"])slider.dispatchEvent(new Event(t))
            }
            return send(id,packet)
        }
    }""")
    page.click("#games")
    page.click("#autoSwitch")
    page.click("#autoWrite")
    page.click("#accept")
    page.keyboard.press("Escape")
    expect(page.locator("#toast")).to_contain_text("сохранённая версия", timeout=9000)
    assert page.evaluate("async()=>(await import('./js/usb.js')).device.lastSent.sense.values[44].action_point") == 1.1
    current(page, "b2", 1.4)
    page.click("#undo")
    current(page, "b2", 1.2)
    print("Game applied the saved profile and kept edits started during the transfer")


def conflict(browser):
    first, other, errors = editors(browser)
    change(first, 1.4)
    change(other, 1.6)
    save(first)
    select(other, "b3")
    other.click("#draftSave")
    other.wait_for_selector("#conflictCopy")
    other.keyboard.press("Escape")
    current(other, "b2", 1.6)
    assert stored(first)["builtIns"]["b2"]["keys_array"][44]["action_point"] == 1.4
    assert not errors, errors
    first.context.close()
    print("A cross-tab conflict cancelled the requested switch")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        for scenario in [switch_draft, menu_and_model, quota, live, game, game_write]:
            page = browser.new_page(viewport={"width": 1366, "height": 768})
            page.set_default_timeout(6000)
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.add_init_script(script=MOCK)
            if scenario in (game, game_write):
                page.route("**/api/desktop", lambda route: route.fulfill(json=dict(windows=True, paused=False, index=0)))
            page.goto(URL, wait_until="networkidle")
            scenario(page)
            assert not errors, errors
            page.close()
        conflict(browser)
        browser.close()
