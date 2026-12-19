"""Exercise sensor diagnostics using the simulated A75 in a running Studio."""
import os
import re
from playwright.sync_api import sync_playwright, expect
from desktop import MOCK, URL


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
    page = browser.new_page(viewport={"width": 1440, "height": 940})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script(script=MOCK)
    page.set_default_timeout(5000)
    page.goto(URL, wait_until='networkidle')
    get = page.locator
    page.click('#connect')
    expect(get('#status.online')).to_be_visible()
    page.evaluate("""async() => {
        const {device} = await import('./js/usb.js')
        window.starts=0
        device.track = cb => {
            starts++
            window.sample = depth => {
                const frame = new Float32Array(128)
                frame[44]=depth
                cb(frame)
            }
        }
        device.stop = async () => {}
    }""")
    page.click('[data-tab=stats]')
    page.click('#keyboard .key[data-id="44"]')
    expect(get('#displayMode,#sumCount,#shortCount')).to_have_count(0)
    expect(get('#travelThreshold')).to_have_text(re.compile(r'\d,\d мм'))
    expect(get('#travelNow')).to_have_text('—')
    expect(get('#maxDepth')).to_have_text('—')
    page.click('#aux')
    page.select_option('#scope', 'window')
    expect(get('#accept')).to_be_disabled()
    assert page.evaluate('starts') == 0
    page.check('#consent')
    page.click('#accept')
    page.wait_for_function('starts === 1')
    page.evaluate('sample(0); sample(.2); sample(0)')
    expect(get('#travelNow')).to_have_text('0,0 мм')
    expect(get('#maxDepth')).to_have_text('0,2 мм')
    page.evaluate('sample(1.2)')
    expect(get('#travelNow')).to_have_text('1,2 мм')
    page.evaluate('sample(0)')
    expect(get('#travelNow')).to_have_text('0,0 мм')
    expect(get('#maxDepth')).to_have_text('1,2 мм')
    page.click('#aux')
    page.evaluate('sample(1.8)')
    expect(get('#travelNow')).to_have_text('—')
    expect(get('#maxDepth')).to_have_text('1,2 мм')
    page.click('#clearStats')
    expect(get('#maxDepth')).to_have_text('—')
    expect(get('#clearStats')).to_be_disabled()
    page.click('[data-tab=sense]')
    page.click('#keyboard .key[data-id="44"]')
    page.click('#watch')
    page.check('#consent')
    page.click('#accept')
    # Very short taps can cross both thresholds inside one display interval.
    assert page.evaluate('''() => {
        sample(0)
        sample(2)
        const pressed=document.querySelector('#travel').classList.contains('fired')
        sample(0)
        return pressed && !document.querySelector('#travel').classList.contains('fired')
    }''')
    expect(get('#depthPeak')).to_contain_text('2,0')
    page.click('#watch')
    assert not errors, errors
    browser.close()
    print('A75 diagnostics consent, depth, peak, stop and clear OK')
