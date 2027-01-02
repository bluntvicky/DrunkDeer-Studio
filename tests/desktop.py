"""Profile switching, lighting and saving changes to a simulated A75.

Start Studio first, then run python tests/desktop.py with Playwright Chromium.
CHROMIUM_PATH selects a locally installed Chromium browser. The test simulates
the foreground window and USB device, so it leaves the physical keyboard alone.
"""
import json
import os
import re
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

URL = "http://127.0.0.1:17876/?editor=drunkdeer"


def observe_startup(events):
    """Keep CI diagnostics limited to local static files and error types."""
    def asset(url):
        path = urlsplit(url).path
        return path if re.fullmatch(r"/(?:js/[a-zA-Z0-9_-]+\.js)?", path) else "<other>"

    def request_error(request, reason):
        if request.resource_type in ("document", "script"):
            print("Load failed:", asset(request.url), reason, flush=True)

    def console_error(message):
        if message.type != "error":
            return
        location = message.location
        kind = re.match(r"[A-Za-z]*Error\b", message.text)
        print("Browser error:", asset(location.get("url", "")), location.get("lineNumber"),
              kind.group() if kind else "console.error", flush=True)

    events.on("requestfailed", lambda r: request_error(r, r.failure))
    events.on("response", lambda r: request_error(r.request, r.status) if r.status >= 400 else None)
    events.on("console", console_error)


MOCK = """
class Keyboard extends EventTarget {
    vendorId=13613
    productId=9091
    collections=[{usagePage:0xff00,usage:0}]
    reports=[]
    opened=false
    rt=0
    async open(){this.opened=true}
    async close(){this.opened=false}
    async sendReport(id, packet){
        if(id!==4 || packet.length!==63)throw Error("unexpected report")
        this.reports.push([...packet])
        const answer=new Uint8Array(63)
        if(packet[0]===160&&packet[2]===0){
            answer.set([160,2,0,0,11,4,1,5,3])
            answer[16]=this.rt
        }else{
            if(this.fail) throw Error("USB test")
            if(packet[0]===181)this.rt=packet[8]
            answer.set(packet)
        }
        const event=new Event('inputreport')
        event.data=new DataView(answer.buffer)
        event.reportId=4
        setTimeout(()=>this.dispatchEvent(event),4)
    }
}
const keyboard=window.testKeyboard=new Keyboard()
const hid=new EventTarget()
hid.requestDevice=async ()=>[keyboard]
Object.defineProperty(navigator,'hid',{value:hid})
localStorage.setItem('finish.75','1')
localStorage.setItem('dd31.auto','0')
"""


def test_desktop(page):
    game = {"index": -1, "running": False}
    checks = []

    def desktop(route):
        req = route.request
        headers = req.headers
        rule = headers.get("x-studio-hold")
        checks.append((rule, headers.get("x-studio-menu")))
        if rule is not None:
            assert req.post_data.split(",")[int(rule)] == "dota2.exe"
        route.fulfill(json=dict(windows=True, paused=False, index=game["index"],
                                running=game["running"] if rule is not None else None))

    page.add_init_script(script=MOCK)
    page.route("**/api/desktop", desktop)
    page.goto(URL, wait_until="networkidle")
    get = page.locator
    click = page.click
    key = "studio.a75.ansi.v1"
    reports = "testKeyboard.reports"
    def storage():
        return json.loads(page.evaluate("k=>localStorage.getItem('ks5:'+k)", key))
    def change(mm):
        get("#actRange").evaluate("""(el,value)=>{
           el.value=value
           for(const type of ['input','change'])el.dispatchEvent(new Event(type))
        }""", str(mm))
    def save():
        expect(get("#state .restore")).to_be_visible()
        click("#save")
        expect(get("#state .restore")).to_have_count(0)
        expect(get("#save")).to_have_attribute("aria-busy", "false")
        expect(get("#toast")).to_contain_text("применён на клавиатуре")
    click("#connect")
    expect(get("#status.online")).to_be_visible()
    change(1.4)
    page.wait_for_timeout(250)
    assert len(page.evaluate(reports)) == 1
    save()
    assert storage()["builtIns"]["b2"]["keys_array"][44]["action_point"] == 1.4
    expected = page.evaluate("""async() => {
        const {device,plan}=await import('./js/usb.js')
        const p=JSON.parse(localStorage.getItem('ks5:studio.a75.ansi.v1')).builtIns.b2
        p.caseIndex=1
        return plan(p,{...device.info,rt:false},{sense:true,light:true}).packets.map(v=>[...v])
    }""")
    assert page.evaluate(reports)[2:-1] == expected
    print("Manual Save applied sensitivity and RGB without preview")

    click("#sync")
    get('[data-section="sense"]').uncheck()
    click("#accept")
    expect(get("#syncText")).to_have_text("Применится при сохранении")
    count = len(page.evaluate(reports))
    change(1.1)
    page.wait_for_timeout(250)
    assert count == len(page.evaluate(reports))
    save()
    assert count < len(page.evaluate(reports))
    assert storage()["builtIns"]["b2"]["keys_array"][44]["action_point"] == 1.1
    click("#sync")
    expect(get("#sync")).to_have_attribute("aria-checked","false")
    print("Excluded preview section still applied on Save")

    click("#games")
    expect(get("#holdGame")).to_have_attribute("aria-checked","false")
    click("#autoSwitch")
    click("#holdGame")
    click("#autoWrite")
    click("#accept")
    page.keyboard.press("Escape")
    assert page.evaluate("JSON.parse(localStorage.getItem('ks5:games.75')).hold")
    game.update(index=0, running=True)
    expect(get('[data-profile="b4"].current')).to_be_visible(timeout=9000)
    count = len(page.evaluate(reports))
    game.update(index=-1)
    page.wait_for_timeout(6800)
    assert checks[-1][0] == "0"
    expect(get('[data-profile="b4"].current')).to_be_visible()
    assert count == len(page.evaluate(reports))
    game.update(running=False)
    expect(get('[data-profile="b2"].current')).to_be_visible(timeout=12000)
    assert count < len(page.evaluate(reports))
    click("#games")
    click("#autoSwitch")
    page.keyboard.press("Escape")
    print("Dota 2 stayed active in background without extra writes, restored on exit")

    previous = storage()["builtIns"]["b2"]
    page.evaluate("testKeyboard.fail=true")
    change(1.6)
    click("#save")
    expect(get("#modalHeading")).to_have_text("Не удалось записать профиль на клавиатуру")
    assert previous == storage()["builtIns"]["b2"]
    page.keyboard.press("Escape")
    expect(get(".restore")).to_be_visible()
    click("#save")
    expect(get("#toast")).to_have_text("Профиль сохранён на компьютере")
    print("Failed USB left the previous profile and draft intact, offline Save worked")

    click("#settings")
    page.select_option("#lang", "zh")
    expect(get("html")).to_have_attribute("lang", "zh-CN")
    expect(get("#save")).to_have_text("保存")
    for section in ("sense", "light", "map", "extra", "stats"):
        click(f'[data-tab="{section}"]')
        expect(get("body")).not_to_contain_text(re.compile("[а-яё]", re.I))
    click("#theme")
    click("#games")
    expect(get("#holdGame")).to_have_attribute("aria-checked","true")
    expect(get("#modal")).to_contain_text("另一台显示器")
    assert checks and checks[-1][1] == "zh-dark"
    print("Simplified Chinese tabs, settings and tray theme passed")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        errors = []
        page = browser.new_page(viewport={"width":1440, "height":900})
        page.on("pageerror", lambda e: errors.append(str(e)))
        test_desktop(page)
        browser.close()
        assert not errors, errors
