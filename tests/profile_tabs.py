"""Two editors in one browser profile. All USB traffic goes to the A75 simulator."""
import json
import os

from desktop import MOCK, URL, expect, observe_startup, sync_playwright

KEY = "ks5:studio.a75.ansi.v1"


def editors(browser, locks=True, setup=""):
    ctx = browser.new_context(viewport={"width": 1366, "height": 768})
    observe_startup(ctx)
    ctx.set_default_timeout(6000)
    if not locks:
        setup += ";Object.defineProperty(navigator,'locks',{value:undefined})"
    ctx.add_init_script(script="if(location.origin==='http://127.0.0.1:17876'){" + MOCK + setup + "}")
    errors = []
    ctx.on("weberror", lambda e: errors.append(str(e.error)))
    first, other = ctx.new_page(), ctx.new_page()
    first.goto(URL)
    first.wait_for_selector("#actRange")
    other.goto(URL)
    if locks:
        other.click("#openExtra")
    other.wait_for_selector("#actRange")
    return first, other, errors


def stored(page):
    return json.loads(page.evaluate("k => localStorage.getItem(k)", KEY))


def change(page, value):
    page.locator("#actRange").evaluate("""(el,value) => {
        el.value = value
        for(const t of ['input','change']) el.dispatchEvent(new Event(t))
    }""", str(value))


def select(page, profile):
    page.click(f'[data-profile="{profile}"] button:first-child')


def save(page):
    page.click("#save")
    expect(page.locator("#state .restore")).to_have_count(0)


def check_local(first, other, errors):
    for page in [first, other]:
        assert page.evaluate("testKeyboard.reports.length") == 0
    assert not errors, errors
    first.context.close()


def different_profiles(browser, locks):
    first, other, errors = editors(browser, locks)
    change(first, 1.4)
    save(first)
    before = stored(first)
    assert before["builtIns"]["b2"]["keys_array"][44]["action_point"] == 1.4
    select(other, "b3")
    assert "b2" in stored(other)["builtIns"], "Selecting Shooters erased the saved Balance profile"
    assert stored(other) == before, "Selection rewrote the profile collection"
    change(other, 1.5)
    save(other)
    for page in [other, first]:
        page.reload()
        page.wait_for_selector("#actRange,#openExtra")
        if page.locator("#openExtra").is_visible():
            page.click("#openExtra")
        page.wait_for_selector("#actRange")
        select(page, "b2")
        expect(page.locator("#actRange")).to_have_value("1.4")
        select(page, "b3")
        expect(page.locator("#actRange")).to_have_value("1.5")
    check_local(first, other, errors)
    print("Different profiles survived selection, save and both reloads, Web Locks =", locks)


def simultaneous(browser, locks):
    first, other, errors = editors(browser, locks)
    select(other, "b3")
    other.evaluate("""()=>{
        window.startSave=new BroadcastChannel('test-save')
        startSave.onmessage=()=>document.getElementById('save').click()
    }""")
    first.evaluate("()=>{window.startSave=new BroadcastChannel('test-save')}")
    for a, b in [(1.4, 1.5), (1.3, 1.1)] * 3:
        change(first, a)
        change(other, b)
        first.evaluate("()=>{startSave.postMessage(1);document.getElementById('save').click()}")
        for page in [first, other]:
            expect(page.locator("#state .restore")).to_have_count(0)
            page.wait_for_function("""([key,a,b])=>{
                const profiles=JSON.parse(localStorage[key]).builtIns
                return profiles.b2?.keys_array[44].action_point===a &&
                       profiles.b3?.keys_array[44].action_point===b
            }""", arg=[KEY, a, b])
    check_local(first, other, errors)
    print("Simultaneous saves preserved both profiles, Web Locks =", locks)


def conflict(browser, locks):
    first, other, errors = editors(browser, locks)
    change(first, 1.4)
    change(other, 1.6)
    save(first)
    # Reserve the default copy name in the other tab without updating its peer.
    first.click("#create")
    first.click("#accept")
    first.wait_for_selector("#custom .prof")
    other.click("#save")
    other.wait_for_selector("#conflictCopy")
    other.keyboard.press("Escape")
    expect(other.locator("#actRange")).to_have_value("1.6")
    expect(other.locator("#undo")).to_be_enabled()
    other.click("#save")
    other.click("#conflictCopy")
    other.wait_for_selector("#custom .prof")
    result = stored(first)
    assert result["builtIns"]["b2"]["keys_array"][44]["action_point"] == 1.4
    assert len({v["profile"]["showname"] for v in result["user"]}) == 2
    assert result["user"][1]["profile"]["keys_array"][44]["action_point"] == 1.6
    check_local(first, other, errors)
    print("Conflict retained history, original and separate copy, Web Locks =", locks)


def deleted(browser):
    first, other, errors = editors(browser)
    first.click("#create")
    first.click("#accept")
    first.wait_for_selector("#custom .prof")
    uid = stored(first)["user"][0]["id"]
    other.reload()
    other.click("#openExtra")
    select(other, uid)
    change(other, 1.5)
    first.click("#custom .icon")
    first.click("#delete")
    first.click("#accept")
    expect(first.locator("#custom .prof")).to_have_count(0)
    other.click("#save")
    other.wait_for_selector("#conflictReload")
    assert stored(first)["user"] == []
    other.click("#conflictReload")
    expect(other.locator("#custom .prof")).to_have_count(0)
    expect(other.locator('[data-profile="b2"].current')).to_have_count(1)
    assert stored(other)["user"] == []
    check_local(first, other, errors)
    print("Deleted ID was not resurrected, reload opened Balance")


def queued_save(browser):
    first, other, errors = editors(browser)
    change(first, 1.4)
    save(first)
    change(other, 1.6)
    other.click("#connect")
    expect(other.locator("#status.online")).to_be_visible()
    other.click("#save")
    other.wait_for_selector("#conflictReload")
    assert other.evaluate("testKeyboard.reports.length") == 1
    other.click("#conflictReload")
    expect(other.locator("#actRange")).to_have_value("1.4")
    change(other, 1.6)
    # Delay the second save until a writer has finished changing the same
    # profile. A check performed only before requesting the lock misses this.
    lock = "ks5:profiles:studio.a75.ansi.v1"
    first.evaluate("""name=>{
        const request=navigator.locks.request.bind(navigator.locks)
        navigator.locks.request=(key,fn)=>request(key,async lock=>{
            if(key===name)await new Promise(resolve=>window.unlockProfiles=resolve)
            return fn(lock)
        })
    }""", lock)
    change(first, 1.5)
    first.click("#save")
    first.wait_for_function("()=>!!window.unlockProfiles")
    other.click("#save")
    first.wait_for_function("async name=>(await navigator.locks.query()).pending.some(l=>l.name===name)", arg=lock)
    first.evaluate("unlockProfiles()")
    other.wait_for_selector("#conflictReload")
    assert stored(first)["builtIns"]["b2"]["keys_array"][44]["action_point"] == 1.5
    assert other.evaluate("testKeyboard.reports.length") == 1
    assert not errors, errors
    first.context.close()
    print("Both immediate and queued conflicts blocked writes before USB")


def interrupted_marker(browser):
    first, other, errors = editors(browser)
    change(first, 1.4)
    save(first)
    first.evaluate("""()=>{
        const put=IDBObjectStore.prototype.put
        IDBObjectStore.prototype.put=function(...args){
            const request=put.apply(this,args)
            if(this.name==='lock')this.transaction.abort()
            return request
        }
    }""")
    change(first, 1.3)
    first.click("#save")
    expect(first.locator("#toast")).to_contain_text("Не удалось подтвердить синхронизацию")
    select(other, "b3")
    change(other, 1.5)
    save(other)
    assert stored(other)["builtIns"]["b2"]["keys_array"][44]["action_point"] == 1.3
    check_local(first, other, errors)
    print("Interrupted marker commit did not block the next save or roll back the profile")


def quota_and_migration(browser):
    setup = """;if(!localStorage.getItem('ks5:migrated')){
        localStorage['studio.a75.ansi.v1']=JSON.stringify({id:'b3',user:[],builtIns:{}})
        localStorage['games.75']=JSON.stringify({enabled:true,hardware:true,rules:[]})
    }"""
    first, other, errors = editors(browser, setup=setup)
    expect(first.locator('[data-profile="b3"].current')).to_have_count(1)
    before = stored(first)
    change(first, 1.5)
    first.evaluate("""key=>{
        const set=Storage.prototype.setItem
        Storage.prototype.setItem=function(k,v){
            if(k===key)throw new DOMException('Full','QuotaExceededError')
            set.call(this,k,v)
        }
    }""", KEY)
    first.click("#save")
    expect(first.locator("#toast")).to_contain_text("не смог сохранить")
    assert stored(first) == before
    expect(first.locator("#actRange")).to_have_value("1.5")
    expect(first.locator("#undo")).to_be_enabled()
    select(other, "b2")
    change(other, 1.4)
    save(other)
    other.reload()
    other.click("#openExtra")
    expect(other.locator('[data-profile="b2"].current')).to_have_count(1)
    assert other.evaluate("JSON.parse(localStorage['studio.a75.ansi.v1'])") == before
    rules = other.evaluate("JSON.parse(localStorage['ks5:games.75'])")
    assert not rules["enabled"] and not rules["hardware"]
    check_local(first, other, errors)
    print("Quota preserved the draft, 4.1 data stayed intact and automation stayed off")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        for has_locks in [True, False]:
            different_profiles(browser, has_locks)
            simultaneous(browser, has_locks)
            conflict(browser, has_locks)
        deleted(browser)
        queued_save(browser)
        interrupted_marker(browser)
        quota_and_migration(browser)
        browser.close()
