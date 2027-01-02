"""Run with the local server and Playwright. USB replies are simulated by desktop.MOCK."""
from desktop import MOCK, URL, expect, sync_playwright
import json
import os


def run(page):
    page.add_init_script(script=MOCK)
    page.goto(URL)
    get = page.locator
    click = page.click
    key = lambda i: get(f'#keyboard .key[data-id="{i}"]')
    color = lambda i: key(i).evaluate('b=>b.style.getPropertyValue("--led")')
    colors = lambda: [color(i) for i in range(43, 47)]
    keymap = lambda: page.eval_on_selector_all('#keyboard .key','keys=>keys.map(k=>k.style.getPropertyValue("--led"))')
    page.set_default_timeout(4500)

    expect(get('#syncText')).to_have_text('Live-режим · Выкл.')
    assert get('#syncText').evaluate('el => getComputedStyle(el).textDecorationStyle')=='dotted'
    get('#syncText').hover()
    expect(get('#syncHint')).to_be_visible()
    expect(get('#syncHint')).to_contain_text('сразу передаются на клавиатуру')
    page.keyboard.press('Escape')
    expect(get('#syncHint')).to_be_hidden()
    click('#connect')
    expect(get('#status.online')).to_be_visible()
    click('#settings')
    click('#deviceReport')
    with page.expect_download() as dl:
        click('#exportReport')
    report = json.loads(dl.value.path().read_text())
    assert report['firmware'] == '0.35' and not report['modes']['Turbo']
    assert len(report['modes']) == 4 and 'paint' not in report
    page.keyboard.press('Escape')
    click('[data-tab="light"]')
    expect(get('[data-scene]')).to_have_count(16)
    samples=[]
    for i in range(12,16):
        click(f'[data-scene="{i}"]')
        samples.append(keymap())
    assert len(set(map(tuple,samples)))==4
    click('[data-scene="2"]')
    base = keymap()
    original = colors()
    get('[data-ink]').nth(2).click()
    click('#editInk')
    page.fill('#rgbHEX', '#09FCB1')
    click('#rgbApply')
    expect(get('[data-tool="brush"]')).to_have_attribute('aria-pressed','true')
    assert keymap()==base
    a,b = [key(i).bounding_box() for i in [43,46]]
    page.mouse.move(a['x']+16,a['y']+16)
    page.mouse.down()
    page.mouse.move(b['x']+16,b['y']+16,steps=1)
    page.mouse.up()
    assert colors()==['#09fcb1']*4, colors()
    page.keyboard.press('Control+z')
    assert colors()==original
    page.keyboard.press('Control+y')
    assert colors()==['#09fcb1']*4
    click('[data-tool="eraser"]')
    key(44).click()
    assert colors()==['#09fcb1',original[1],'#09fcb1','#09fcb1']
    click('[data-tool="dropper"]')
    key(44).click()
    assert get('#brushColor').inner_text().lower()==original[1]
    key(45).focus()
    page.keyboard.press('Enter')
    assert color(45)==original[1]
    scene=keymap()
    click('#resetPalette')
    assert keymap()==scene
    assert get('[data-ink]').nth(2).get_attribute('data-ink')!='#09fcb1'
    click('#undo')
    assert get('[data-ink]').nth(2).get_attribute('data-ink')=='#09fcb1'
    assert len(page.evaluate("testKeyboard.reports"))==1
    print('Local identity report, picker, fast stroke, keyboard input, undo and palette reset OK')

    click('[data-stop="0"]')
    page.fill('#rgbHEX','#0045fa')
    click('#rgbApply')
    scene=keymap()
    click('#updateScene')
    click('#accept')
    expect(get('[data-scene="2"] b')).to_be_visible()
    click('#saveStyle')
    page.fill('#styleName','Дождь <3')
    click('#accept')
    click('[data-tool="eraser"]')
    key(43).click()
    own = keymap()
    assert own!=scene
    click('#updateScene')
    click('#accept')
    assert len(page.evaluate("testKeyboard.reports"))==1
    click('#connect')
    expect(get('#state .restore')).to_be_visible()
    click('#save')
    expect(get('#state .restore')).to_have_count(0)
    page.reload()
    page.wait_for_selector("html:not(.launch)")
    click('[data-tab="light"]')
    assert keymap()==own
    assert get('[data-ink]').nth(2).get_attribute('data-ink')=='#09fcb1'
    click('[data-scene="2"]')
    assert keymap()==scene
    click('#resetScene')
    page.keyboard.press('Escape')
    assert keymap()==scene
    click('#resetScene')
    click('#accept')
    assert keymap()==base
    expect(get('[data-scene="2"] b')).to_have_count(0)
    click('#myStyles')
    click('#styleList .pickGroup')
    assert keymap()==own
    page.reload()
    page.wait_for_selector("html:not(.launch)")
    click('[data-tab="light"]')
    assert keymap()==own
    print('Preset edits and restore, independent saved scene, profile and palette reload OK')

    page.evaluate("""() => {
      localStorage.removeItem('ks5:dd31.before4')
      localStorage.setItem('ks5:games.75',JSON.stringify({enabled:true,hardware:true,rules:[]}))
    }""")
    page.reload()
    page.wait_for_selector("html:not(.launch)")
    backup=page.evaluate("JSON.parse(localStorage['ks5:dd31.before4'])")
    assert set(['studio.a75.ansi.v1','games.75','studio.rgb.scenes.75'])<=set(backup['map'])
    for _ in range(11):
        page.evaluate("async()=>{(await import('./js/settings.js')).snapshot('save')}")
    assert backup==page.evaluate("JSON.parse(localStorage['ks5:dd31.before4'])")
    click('#settings')
    click('#backups')
    get('#copyList button').first.click()
    click('#accept')
    page.wait_for_load_state('networkidle')
    assert not page.evaluate("JSON.parse(localStorage['ks5:games.75']).enabled")
    print('Pinned snapshot and safe restore OK')


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page=browser.new_page(viewport={'width':1440,'height':900})
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        run(page)
        browser.close()
        assert not errors,errors
