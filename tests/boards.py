"""Browser integration for the device selector and capability-based UI.

Start the local server. Run with python tests/boards.py. Every context uses an
in-memory USB implementation. No interaction with the computer's keyboards.
"""
import os
from playwright.sync_api import sync_playwright, expect
from desktop import MOCK

URL = "http://127.0.0.1:17876/"
EMULATOR = """
const dev=window.fake=new EventTarget()
const report=(reportId,reportCount)=>[{reportId,items:[{reportSize:8,reportCount}]}]
Object.assign(dev,{
 opened:false,writes:[],reads:[],serialNumber:'PRIVATE',
 async open(){this.opened=true},async close(){this.opened=false}
})
const hid=window.fakeBus=new EventTarget()
hid.getDevices=async()=>[dev]
hid.requestDevice=hid.getDevices
Object.defineProperty(navigator,'hid',{value:hid})
localStorage.setItem('dd31.auto','0')
"""
ALU = """
Object.assign(dev,{
 vendorId:0x342d,productId:0xe40f,productName:'DPKB_BUSHIDO_87_ANSI',
 collections:[{usagePage:0xff01,usage:1,featureReports:report(7,255)}],
 settings:new Uint8Array(255),mapping:new Uint8Array(255),
 async sendFeatureReport(id,data){
   this.request=data.slice()
   if(data[0]>=128){this.reads.push(data[0]);return}
   this.writes.push(data[0])
   if(data[0]===2)this.settings.set(data.slice(1),1)
   if(data[0]===3)this.mapping.set(data.slice(7),7)
 },
 async receiveFeatureReport(){
   const b=this.request.slice()
   if(b[0]===0x81)b[1]=2
   if(b[0]===0x88)b[14]=21
   if(b[0]===0x82)b.set(this.settings)
   if(b[0]===0x83)b.set(this.mapping)
   return new DataView(new Uint8Array([7,...b]).buffer)
 }
})
dev.settings.set([0x82,2])
dev.settings[8]=5
dev.settings[14]=4
dev.settings[23]=4
dev.settings[58]=18
dev.settings[66]=52
dev.settings[74]=86
dev.mapping.set([0x83,2,1])
dev.mapping[7]=41
dev.mapping[103]=1
"""
NUC = """
Object.assign(dev,{
 vendorId:0x0416,productId:0xb23c,productName:'Gaming Keyboard',
 collections:[{usagePage:0xff1b,usage:145,inputReports:report(1,63),outputReports:report(1,63)}],
 async sendReport(id,b){
   if(b[0]!==13){this.writes.push([...b]);return}
   this.reads.push(b[0])
   const event=new Event('inputreport')
   event.reportId=id
   const frame=new Uint8Array(63)
   frame.set([13,0,0,0,50,...new TextEncoder().encode(version)],0)
   event.data=new DataView(frame.buffer)
   this.dispatchEvent(event)
 }
})
"""
VIA = """
Object.assign(dev,{
 vendorId:0x320f,productId:0x5055,productName:'CIDOO V65 V3',
 collections:[{usagePage:0xff60,usage:97,inputReports:report(0,32),outputReports:report(0,32)}],
 async sendReport(id,buf){
   const b=buf.slice()
   if(b[0]===1)b[2]=9
   else if(b[0]===17)b[1]=2
   else if(b[0]===4)b[5]=20
   else if(b[0]===8)b[2]=b[1]===129?1:80
   else this.writes.push([...b])
   const event=new Event('inputreport')
   event.reportId=id
   event.data=new DataView(b.buffer)
   this.dispatchEvent(event)
 }
})
"""


def run(browser):
    errors = []

    def start(mock, width=1360):
        p = browser.new_page(viewport={"width": width, "height": 850})
        p.set_default_timeout(6500)
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.add_init_script(script=mock)
        p.goto(URL, wait_until='networkidle')
        return p

    p = start(EMULATOR + NUC + "const version='UNKNOWN'")
    expect(p.locator('#ksHint')).to_contain_text("не распознана")
    assert p.evaluate("!fake.opened && !fake.writes.length")
    p.click('#ksRequest')
    assert "PRIVATE" not in p.inner_text("#ksReport")
    assert "0x0416" in p.inner_text("#ksReport")
    p.keyboard.press("Escape")
    p.click('#ksTest')
    p.keyboard.press("a")
    expect(p.locator("#ksTestKey")).to_have_text("KeyA")
    p.keyboard.press("Escape")
    p.keyboard.press("b")
    assert p.inner_text("#ksTestKey") == "…"
    p.close()

    for identity, total in [("K180ZETRGB,V1.05.03", 104), ("K210ZETRGB,V1.05.02", 87)]:
        p = start(EMULATOR + NUC + "const version='NUC,01,KB,FL," + identity + "'")
        expect(p.locator('[data-ks-key]')).to_have_count(total)
        assert not p.locator('#ksMap,#ksRead').count()
        assert not p.is_visible('#actRange')
        p.select_option('#ksEffect', 'custom')
        p.click('[data-ks-key="1"]')
        p.click('#ksErase')
        p.click('[data-ks-key="1"]')
        p.click('#ksUndo')
        assert p.locator('[data-ks-key="1"]').get_attribute('title').endswith('#00bcec')
        p.once('dialog', lambda d: d.accept('Night'))
        p.click('#ksStore')
        assert not p.evaluate('fake.writes.length')
        p.once('dialog', lambda d: d.accept())
        p.click('#ksWrite')
        expect(p.locator('#ksProgress')).to_be_hidden()
        assert p.evaluate('fake.writes.length') > 1
        p.click('#ksDisconnect')
        expect(p.locator('#ksConnect')).to_be_visible()
        assert not p.evaluate('fake.opened')
        p.close()
    print('Unknown model, USB request, consent, keyboard test, ZET and ARDOR OK')

    p = start(EMULATOR + ALU)
    expect(p.locator('#ksEffect option')).to_have_count(15)
    assert p.input_value('#ksBase') == '#123456'
    assert not p.evaluate("fake.writes.length")
    expect(p.locator('#ksPresets button')).to_have_count(5)
    expect(p.locator('#ksBoard .key span')).to_have_count(87)
    assert p.locator('#ksBoard .key span').evaluate_all(
        'spans => spans.every(s=>s.scrollWidth<=s.clientWidth+1)')
    p.click('#ksMode')
    assert p.evaluate("document.documentElement.classList.contains('dark')")
    p.click('#ksMode')
    p.locator('#ksPresets button').filter(has_text='MOBA').click()
    expect(p.locator('#ksEffect')).to_have_value('custom')
    for key in ['Q', 'W', 'E', 'R', 'D', 'F', '1', 'Z', 'X', 'C', 'Space']:
        color = '#9d4cff' if key in ['Q', 'W', 'E', 'R', 'D', 'F'] else '#ffd037'
        assert p.locator(f'[data-shown="{key}"]').first.get_attribute('title').endswith(color)
    p.click('#ksDrop')
    p.click('[data-shown="D"]')
    expect(p.locator('#ksInk')).to_have_value('#9d4cff')
    p.locator('#ksPresets button').first.click()
    assert not p.evaluate('fake.writes.length')
    expect(p.locator('#ksSlot option')).to_have_count(5)
    assert not p.locator('#ksLevel').count()
    p.select_option('#ksEffect','static')
    p.once('dialog', lambda d: d.accept())
    p.click('#ksWrite')
    expect(p.locator('#ksProgress')).to_be_hidden()
    assert p.evaluate('fake.writes') == [2]
    p.click('#ksMap')
    p.click('#ksReadMap')
    p.select_option('#ksNewKey','5')
    p.once('dialog',lambda d:d.accept())
    p.click('#ksAssign')
    expect(p.locator('#ksProgress')).to_be_hidden()
    assert p.evaluate('fake.writes') == [2,3]
    assert p.evaluate('fake.mapping[7]') == 5
    p.click('[data-ks-key="1"]')
    assert not p.locator('#ksAssign').count()
    p.evaluate("fakeBus.dispatchEvent(Object.assign(new Event('disconnect'),{device:fake}))")
    expect(p.locator('#ksConnect')).to_be_visible()
    p.close()
    print('Dark Project reads, writes with confirmation, key protection and disconnect OK')

    p = start(EMULATOR + VIA + "localStorage.setItem('dd31.lang','zh')",390)
    expect(p.locator('#ksName')).to_contain_text('CIDOO')
    expect(p.locator('#ksMap')).to_have_text('按键映射')
    assert p.locator('#ksEffect option').count() == 25
    assert not p.locator('#ksBase,#ksSpeed').count()
    assert p.evaluate('document.documentElement.scrollWidth') == 390
    assert not p.evaluate("fake.writes.length")
    p.close()
    p = start(MOCK+"hid.getDevices=async()=>[keyboard]")
    expect(p.locator('#status.online')).to_be_visible()
    assert p.evaluate('testKeyboard.reports.length') == 1
    assert not p.locator('.ksShell').count()
    p.click('header .brand')
    expect(p.locator('#ksConnect')).to_be_visible()
    p.close()
    assert not errors, errors
    print('Chinese interface, mobile CIDOO layout and automatic DrunkDeer connection OK')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        run(browser)
        browser.close()
