"""Handle failures before, during and after a Blade identity check without writing."""
import os

from zet_idle import EMULATOR, K180, OPTICAL, URL, expect, sync_playwright


def replug_during_probe(browser):
    p = browser.new_page()
    p.add_init_script(script=EMULATOR + K180 + """
        const send=dev.sendReport
        dev.sendReport=async(id,b)=>{
            dev.reads.push(b[0])
            dev.sendReport=send
        }
    """)
    p.goto(URL + "?home=1")
    p.click("#ksConnect")
    p.wait_for_function("()=>fake.reads.length===1")
    p.evaluate("fakeBus.dispatchEvent(Object.assign(new Event('disconnect'),{device:fake}))")
    expect(p.locator("#ksHint")).to_contain_text("отключена")
    p.evaluate("fakeBus.dispatchEvent(new Event('connect'))")
    expect(p.locator("#ksName")).to_contain_text("K180")
    assert p.evaluate("fake.reads") == [13, 13]
    assert p.evaluate("fake.opened && !fake.writes.length")
    p.close()
    print("Replugged during the version request, one probe per connection, no writes")


def check(browser, device, model, fault="", message="", reads=0):
    p = browser.new_page(viewport={"width": 1366, "height": 768})
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.set_default_timeout(6000)
    p.add_init_script(script=EMULATOR + device + """
        const open=dev.open, send=dev.sendReport, request=hid.requestDevice
        window.repair=()=>{
            dev.open=open
            dev.sendReport=send
            hid.requestDevice=request
        }
    """ + fault)
    p.goto(URL + "?home=1")
    p.click("#ksConnect")
    if message:
        expect(p.locator("#ksHint")).to_contain_text(message)
        expect(p.locator("#ksConnect")).to_be_enabled()
        expect(p.locator("#ksWrite")).to_have_count(0)
        assert p.evaluate("!fake.opened && !fake.writes.length")
        assert p.evaluate("fake.reads.length") == reads
        p.click("#ksRequest")
        assert "PRIVATE" not in p.inner_text("#ksReport")
        p.keyboard.press("Escape")
        p.evaluate("repair()")
        p.click("#ksConnect")
    expect(p.locator("#ksName")).to_contain_text(model)
    p.evaluate("fakeBus.dispatchEvent(Object.assign(new Event('disconnect'),{device:fake}))")
    expect(p.locator("#ksHint")).to_contain_text("отключена")
    p.evaluate("fakeBus.dispatchEvent(new Event('connect'))")
    expect(p.locator("#ksName")).to_contain_text(model)
    assert p.evaluate("fake.opened && !fake.writes.length")
    assert not errors, errors
    p.close()
    print(model, message or "identification", "and reconnect OK, no USB writes")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        replug_during_probe(browser)
        for device, model in [(K180, "Blade (K180)"), (OPTICAL, "Blade Optical")]:
            check(browser, device, model, """
                dev.open=async()=>{throw new DOMException('Denied','NotAllowedError')}
            """, "Не удалось открыть USB")
        check(browser, K180, "K180", """
            hid.requestDevice=async()=>{throw new DOMException('Blocked','SecurityError')}
        """, "Доступ к USB")
        check(browser, K180, "K180", """
            dev.sendReport=async()=>{throw new Error('transfer failed')}
        """, "Не удалось запросить версию")
        check(browser, K180, "K180", """
            dev.sendReport=async(id,b)=>{dev.reads.push(b[0])}
        """, "не ответила", 1)
        check(browser, K180, "K180", """
            dev.sendReport=async(id,b)=>{
                dev.reads.push(b[0])
                const frame=new Uint8Array(63)
                frame.set([13,0,0,0,7,...new TextEncoder().encode('UNKNOWN')])
                dev.dispatchEvent(Object.assign(new Event('inputreport'),{reportId:id,data:new DataView(frame.buffer)}))
            }
        """, "не распознана", 1)
        check(browser, K180, "K180", """
            dev.sendReport=async(id,b)=>{setTimeout(()=>send.call(dev,id,b),1100)}
        """)
        browser.close()
