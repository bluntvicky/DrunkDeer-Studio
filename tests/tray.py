"""Browser handoff to a simulated Windows tray. No real device or registry."""
import os
from playwright.sync_api import sync_playwright,expect
from desktop import MOCK,URL


def test(browser):
    context=browser.new_context(viewport={"width":1430,"height":960})
    context.add_init_script(script="if(location.origin==='http://127.0.0.1:17876'){"+MOCK+";hid.getDevices=async()=>[keyboard]}")
    errors=[]
    context.on("weberror",lambda e: errors.append(str(e.error)))
    page=context.new_page()
    page.set_default_timeout(6500)
    state={"running":False,"cancel":True,"mode":None,"actions":[]}
    def service(route):
        req=route.request.post_data_json
        action=req["action"]
        state["actions"].append(action)
        if action=="start":
            plan=req["plan"]
            assert plan["product"]==9091 and plan["firmware"]==[5,3]
            assert plan["model"]==75 and plan["hold"] and plan["restore"]
            assert len(plan["profiles"])==3
            assert plan["profiles"][1]["keys"][43][0]<10
            assert len(plan["profiles"][1]["light"]["rgb"])==82
            assert set(plan["profiles"][1])=={"keys","light"}
            assert plan["rules"][0]=={"name":"dota2.exe","profile":1}
            if state["cancel"]:
                route.fulfill(json={"error":"cancelled"})
                return
            state.update(mode=plan,running=True)
            route.fulfill(json={"started":True})
        elif action=="status":
            route.fulfill(json={"available":True,"active":state["running"]})
        else:
            assert action=="take"
            resume=None
            if state["running"]:
                resume={"token":state["mode"]["token"],"current":1,"prior":0,"applied":0}
            state["running"]=False
            route.fulfill(json={"available":True,"resume":resume})
    page.route("**/api/tray",service)
    page.route("**/api/desktop",lambda r:r.fulfill(json=dict(windows=True,index=-1,running=True,paused=False)))
    page.goto(URL,wait_until="networkidle")
    get=page.locator
    expect(get("#status.online")).to_be_visible()
    assert not page.evaluate(r"""performance.getEntriesByType('resource').some(
      e=>/\/(panel|darkproject|workbench|zet|cidoo|tray)\.js$/.test(e.name))""")
    page.click("#games")
    expect(get("#playInTray")).to_have_count(0)
    for key in ["autoSwitch","holdGame","autoWrite","accept","playInTray"]:
        page.click("#"+key)
    expect(get("#modal")).not_to_be_visible()
    expect(get("#status.online")).to_be_visible()
    assert state["actions"]==["take","start","take"]
    assert page.evaluate("testKeyboard.opened && testKeyboard.reports.every(p=>p[0]===160)")
    state["cancel"]=False
    page.click("#games")
    page.click("#playInTray")
    expect(get("#returnEditor")).to_be_visible()
    assert state["running"] and not page.evaluate("testKeyboard.opened")
    assert not page.evaluate("performance.getEntriesByType('resource').some(e=>e.name.endsWith('studio.js'))")
    page.click("#returnEditor")
    expect(get("#status.online")).to_be_visible()
    expect(get('[data-profile="b4"].current')).to_be_visible()
    assert not state["running"] and state["actions"][-3:]==["start","status","take"]
    page.wait_for_timeout(3400)
    assert page.evaluate("testKeyboard.reports.length")==1
    assert not page.evaluate("localStorage.getItem('ks5:tray.session')")
    assert not errors,errors
    context.close()
    print("A75 tray cancellation, handoff, lightweight page, MOBA resume with no repeated writes OK")


if __name__=="__main__":
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        test(browser)
        browser.close()
