"""Use the simulated A75 in a fresh browser profile, never a user's backups."""
import json
import os

from desktop import MOCK, URL, expect, observe_startup, sync_playwright
from profile_tabs import KEY, change, save


def prepare(browser):
    ctx = browser.new_context(viewport={"width": 1366, "height": 768})
    observe_startup(ctx)
    ctx.set_default_timeout(6000)
    ctx.add_init_script(script="if(location.origin==='http://127.0.0.1:17876'){" + MOCK + "}")
    errors = []
    ctx.on("weberror", lambda e: errors.append(str(e.error)))
    p = ctx.new_page()
    p.goto(URL)
    change(p, 1.4)
    save(p)
    p.evaluate("""async()=>{
        localStorage['ks5:games.75']=JSON.stringify({enabled:true,hardware:true,rules:[]})
        localStorage['ks5:studio.rgb.favorites']='["#abcdef"]'
        localStorage['ks5:studio.rollback.754']='existing'
        localStorage['studio.a75.ansi.v1']='legacy'
        const {snapshot}=await import('./js/settings.js')
        snapshot('manual')
        localStorage.testBackup=JSON.parse(localStorage['ks5:dd31.copies'])[0].map['studio.a75.ansi.v1']
        localStorage.removeItem('ks5:games.75')
        localStorage['ks5:studio.rgb.favorites']='["#c0ffee"]'
        localStorage['ks5:studio.rgb.recent']='["#424242"]'
    }""")
    change(p, 1.5)
    save(p)
    assert p.evaluate("testKeyboard.reports.length") == 0
    return p, errors


def contents(p):
    return p.evaluate("""()=>Object.fromEntries(Object.keys(localStorage)
        .filter(k=>k.startsWith('ks5:')||k==='studio.a75.ansi.v1').map(k=>[k,localStorage[k]]))""")


def start(p):
    p.click("#settings")
    p.click("#backups")
    p.locator("#copyList button").filter(has_text="Вручную").first.click()
    p.click("#accept")


def failed(p, before, errors):
    p.wait_for_function("""key=>!!document.getElementById('backupError') ||
        (!localStorage.getItem(key) && !document.querySelector('#modal[open]'))""", arg=KEY)
    assert contents(p).get(KEY) == before[KEY], "Restore lost the working A75 profile"
    expect(p.locator("#backupError")).to_be_visible()
    assert contents(p) == before
    assert p.evaluate("testKeyboard.reports.length") == 0
    p.reload()
    expect(p.locator("#actRange")).to_have_value("1.5")
    assert contents(p) == before
    assert not errors, errors
    p.context.close()


def quota(browser, key):
    p, errors = prepare(browser)
    before = contents(p)
    p.evaluate("""bad=>{
        const original=Storage.prototype.setItem
        Storage.prototype.setItem=function(k,v){
            if(k===bad)throw new DOMException('Test quota','QuotaExceededError')
            original.call(this,k,v)
        }
    }""", key)
    start(p)
    failed(p, before, errors)
    print("Kept working data after quota failure on", key)


def malformed(browser, key, value):
    p, errors = prepare(browser)
    p.evaluate("""([k,v])=>{
        const list=JSON.parse(localStorage['ks5:dd31.copies'])
        list.find(c=>c.reason==='manual').map[k]=v
        localStorage['ks5:dd31.copies']=JSON.stringify(list)
    }""", [key, value])
    before = contents(p)
    start(p)
    failed(p, before, errors)
    print("Rejected corrupt data in", key)


def renamed_profile(browser):
    p, errors = prepare(browser)
    p.evaluate("""()=>{
        const list=JSON.parse(localStorage['ks5:dd31.copies'])
        const map=list.find(c=>c.reason==='manual').map
        map['studio.profile.75']=map['studio.a75.ansi.v1']
        delete map['studio.a75.ansi.v1']
        localStorage['ks5:dd31.copies']=JSON.stringify(list)
    }""")
    before = contents(p)
    start(p)
    failed(p, before, errors)
    print("Rejected a profile stored under the wrong key for A75")


def interrupted(browser):
    p, errors = prepare(browser)
    before = contents(p)
    # Persist a changed value, then stop allowing writes, including an
    # immediate rollback. Only a fresh document can finish recovery.
    p.evaluate("""key=>{
        const put=Storage.prototype.setItem
        let stopped=false
        Storage.prototype.setItem=function(k,v){
            if(!stopped)put.call(this,k,v)
            if(k===key)stopped=true
            if(stopped)throw new DOMException('Interrupted','QuotaExceededError')
        }
    }""", KEY)
    start(p)
    expect(p.locator("#backupError")).to_be_visible()
    assert contents(p)[KEY] != before[KEY]
    assert "ks5:restore.pending" in contents(p)
    p.keyboard.press("Escape")
    expect(p.locator("#retryRecovery")).to_be_visible()
    assert p.evaluate("testKeyboard.reports.length") == 0
    for _ in range(2):
        p.reload()
        expect(p.locator("#actRange")).to_have_value("1.5")
        assert contents(p) == before
        assert p.evaluate("testKeyboard.reports.length") == 0
    assert not errors, errors
    p.context.close()
    print("Interrupted replacement recovered the original set on restart")


def committed(browser):
    p, errors = prepare(browser)
    # Crash just after saving the undo snapshot, before deleting the journal.
    p.evaluate("""()=>{
        const remove=Storage.prototype.removeItem
        Storage.prototype.removeItem=function(key){
            if(key!=='ks5:restore.pending')remove.call(this,key)
        }
    }""")
    with p.expect_navigation():
        start(p)
    expect(p.locator("#actRange")).to_have_value("1.4")
    after = contents(p)
    assert "ks5:restore.pending" not in after
    assert json.loads(after["ks5:dd31.copies"])[0]["reason"] == "restore"
    assert not errors, errors
    p.context.close()
    print("Kept committed restore when interrupted during journal cleanup")


def other_editor(browser):
    p, errors = prepare(browser)
    other = p.context.new_page()
    other.goto(URL)
    other.click("#openExtra")
    change(other, 1.6)
    p.bring_to_front()
    before = contents(p)
    start(p)
    expect(p.locator("#backupError")).to_contain_text("другие редакторы")
    assert contents(p) == before
    other.bring_to_front()
    expect(other.locator("#actRange")).to_have_value("1.6")
    save(other)
    assert p.evaluate("testKeyboard.reports.length") == other.evaluate("testKeyboard.reports.length") == 0
    assert not errors, errors
    p.context.close()
    print("A second editor blocked replacement without losing either tab's data")


def restore(browser):
    p, errors = prepare(browser)
    p.evaluate("""()=>{
        const list=JSON.parse(localStorage['ks5:dd31.copies'])
        const copy=list.find(c=>c.reason==='manual')
        copy.map['studio.rollback.75']='from backup'
        copy.map['tray.session']='from backup'
        localStorage['ks5:dd31.copies']=JSON.stringify(list)
    }""")
    before = contents(p)
    with p.expect_navigation():
        start(p)
    expect(p.locator("#actRange")).to_have_value("1.4")
    after = contents(p)
    assert after[KEY] == p.evaluate("localStorage.testBackup")
    assert after["ks5:studio.rgb.favorites"] == '["#abcdef"]'
    assert "ks5:studio.rgb.recent" not in after
    assert after["studio.a75.ansi.v1"] == "legacy"
    assert after["ks5:studio.rollback.754"] == "existing"
    assert "ks5:studio.rollback.75" not in after and "ks5:tray.session" not in after
    rules = json.loads(after["ks5:games.75"])
    assert not rules["enabled"] and not rules["hardware"]
    saved = json.loads(after["ks5:dd31.copies"])[0]
    assert saved["reason"] == "restore" and saved["map"][KEY[4:]] == before[KEY]
    assert p.evaluate("testKeyboard.reports.length") == 0
    change(p, 1.6)
    save(p)
    p.reload()
    expect(p.locator("#actRange")).to_have_value("1.6")
    assert not errors, errors
    p.context.close()
    print("Restored complete snapshot and retained previous copy, no automation or session import")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        renamed_profile(browser)
        for key in [KEY, "ks5:restore.pending", "ks5:studio.rgb.favorites", "ks5:dd31.copies"]:
            quota(browser, key)
        malformed(browser, "games.75", "{")
        malformed(browser, KEY[4:], '{"builtIns":{"b2":{"keys_array":[]}}}')
        committed(browser)
        interrupted(browser)
        other_editor(browser)
        restore(browser)
        browser.close()
