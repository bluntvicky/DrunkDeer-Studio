"""Reproduce the reported five-minute interval with simulated ZET devices.

Run against tools/server.py with Playwright. This checks Studio's outgoing
traffic and local scenes. Firmware timers and physical LEDs are not simulated.
"""
import os

from boards import EMULATOR, NUC, URL, expect, sync_playwright


K180 = NUC + "const version='NUC,01,KB,FL,K180ZETRGB,V1.05.03'"
OPTICAL = """
Object.assign(dev,{
 vendorId:0x2ea8,productId:0x2125,productName:'ZET Gaming Blade Optical',
 collections:[{usagePage:0xff00,usage:0,inputReports:report(4,63),outputReports:report(4,63)}],
 async sendReport(id,b){
   if(id!==4 || b.length!==63)throw Error('Unexpected optical report')
   this.writes.push([...b])
 }
})
"""


def run(browser, device, model, effect, expected):
    page = browser.new_page(viewport={"width": 1366, "height": 768})
    page.set_default_timeout(6000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.install()
    page.add_init_script(script=EMULATOR + device)
    page.goto(URL)
    expect(page.locator("#ksName")).to_contain_text(model)
    assert page.evaluate("navigator.hid===fakeBus && fake.opened")

    page.select_option("#ksEffect", effect)
    if effect == "custom":
        page.click('[data-ks-key="1"]')
    page.once("dialog", lambda d: d.accept("Night"))
    page.click("#ksStore")
    assert page.evaluate("fake.writes.length") == 0
    page.once("dialog", lambda d: d.accept())
    page.click("#ksWrite")
    expect(page.locator("#ksProgress")).to_be_hidden()
    assert page.evaluate("fake.writes.map(packet=>packet[0])") == expected
    reads = page.evaluate("fake.reads.length")

    # Execute every pending timer through and beyond the reported reset.
    page.clock.run_for(6 * 60 * 1000)
    expect(page.locator("#ksEffect")).to_have_value(effect)
    assert page.evaluate("fake.opened")
    assert page.evaluate("fake.reads.length") == reads
    assert page.evaluate("fake.writes.map(packet=>packet[0])") == expected
    page.click("#ksDisconnect")
    page.click("#ksConnect")
    expect(page.locator("#ksName")).to_contain_text(model)
    page.locator("#ksScene button").filter(has_text="Night").click()
    expect(page.locator("#ksEffect")).to_have_value(effect)
    assert page.evaluate("fake.writes.map(packet=>packet[0])") == expected
    assert not errors, errors
    page.close()
    print(model, effect, "no additional writes after 6 virtual minutes, reconnect or local scene selection")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        run(browser, K180, "Blade (K180)", "static", [7])
        run(browser, K180, "Blade (K180)", "custom", [9] * 8 + [7])
        run(browser, OPTICAL, "Blade Optical", "static", [0xAE])
        run(browser, OPTICAL, "Blade Optical", "custom", [0xAE] * 9)
        browser.close()
