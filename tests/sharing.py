"""Run against the local Studio server. No keyboard or USB access is needed."""
import json
import os
from desktop import MOCK, URL, expect, observe_startup, sync_playwright


def report(page):
    with page.expect_download() as download:
        page.click('#exportReport')
    return json.loads(download.value.path().read_text())


def profiles(page):
    page.add_init_script(script=MOCK)
    page.goto(URL, wait_until="networkidle")
    click, get = page.click, page.locator
    switch=lambda n:click(f'[data-profile="{n}"] button:first-child')
    bind=lambda n:click(f'[data-cmd="{n}"]')
    def key(i):
        return get(f'#keyboard .key[data-id="{i}"]')
    def state():
        return page.evaluate("JSON.parse(localStorage['ks5:studio.a75.ansi.v1'])")
    def save_local():
        expect(get('#state .restore')).to_be_visible()
        click('#save')
        expect(get('#state .restore')).to_have_count(0)
    click('[data-tab="map"]')
    switch('b4')
    key(9).click()
    bind('1:5')
    save_local()
    switch('b2')
    get('#layer').select_option('1')
    key(9).click()
    bind('1:3')
    click('#mediaFn')
    expect(get('#modal')).to_contain_text('Оставить как есть')
    click('#accept')
    click('#shareMap')
    click('#include')
    save_local()
    original=state()['sharedMap']
    assert original['enabled']
    assert original['layers'][1]=={'8':'6:2','9':'1:3','10':'6:3','11':'6:4','12':'6:1','13':'6:0'}
    switch('b4')
    expect(get('#shareMap')).to_have_attribute('aria-checked','true')
    expect(key(13)).to_have_attribute('title','F12 → Громче')
    click('#bindingList summary')
    get('#bindingList button').last.click()
    bind('6:4')
    save_local()
    page.reload()
    click('[data-tab="map"]')
    switch('b2')
    get('#layer').select_option('1')
    expect(key(13)).to_have_attribute('title','F12 → Без звука')
    click('#create')
    click('#accept')
    expect(get('#shareMap')).to_have_attribute('aria-checked','true')
    expect(key(13)).to_have_attribute('title','F12 → Без звука')
    with page.expect_download() as exported:
        click('#export')
    standalone=json.loads(exported.value.path().read_text())['studio']['map']
    assert 'shared' not in standalone and standalone['layers'][1]['13']=='6:4'
    click('#device')
    click('[data-model="754"]')
    click('[data-tab="map"]')
    expect(get('#shareMap')).to_have_attribute('aria-checked','false')
    expect(get('#mediaFn')).to_have_count(0)
    click('#device')
    click('[data-model="75"]')
    switch('b4')
    click('[data-tab="map"]')
    click('#shareMap')
    page.keyboard.press('Control+z')
    expect(get('#shareMap')).to_have_attribute('aria-checked','true')
    click('#shareMap')
    save_local()
    assert not state()['sharedMap']
    assert state()['builtIns']['b4']['studio']['map']['layers'][0]['9']=='1:5'
    click('#connect')
    expect(get('#status.online')).to_be_visible()
    click('#save')
    expect(get('#save')).to_have_attribute('aria-busy','false')
    click('#settings')
    click('#deviceReport')
    expect(get('[id^="read-"]')).to_have_count(0)
    data=report(page)
    assert not data['readings']
    sent=data['lastSent']
    assert sent['sense']['source']=='studio-sent'
    assert len(sent['rgb']['values'])==82
    expected={str(i):{k:v for k,v in x.items() if k!='keyname'}
        for i,x in enumerate(state()['builtIns']['b4']['keys_array']) if str(i) in sent['rgb']['values']}
    # High-resolution A75 packets clamp even inactive RT fields to the
    # smallest encoded step. Report the wire values rather than the draft.
    for values in expected.values():
        for field in ('downstroke','upstroke'):
            values[field]=max(.01,values[field])
    assert sent['sense']['values']==expected
    assert not page.evaluate('testKeyboard.reports.some(p=>p[0]===85||p[0]===253&&p[1]===7)')
    print('Shared, private, copied and exported bindings, Fn protection and A75 history OK')


ULTRA=MOCK.replace('11,4,1,5,3','11,4,4,5,3').replace("finish.75","finish.756").replace(
    'if(packet[0]===160',"""if(packet[0]===253 && packet[1]===7){
        for(const n of [4,2,1,0,3]){
            const b=new Uint8Array(63)
            b.set([253,7+packet[2],n])
            for(let k=0;k<30;k++)new DataView(b.buffer).setUint16(3+2*k,packet[2]*40+30*n+k,true)
            const e=new Event('inputreport')
            e.data=new DataView(b.buffer)
            e.reportId=4
            setTimeout(()=>this.dispatchEvent(e),8)
        }
        return
    }else if(packet[0]===85){
        answer[0]=170
        const addr=packet[5]+256*packet[6]
        if(packet[1]===222)for(let i=0;i<packet[4];i++)answer[8+i]=i+addr
        if(packet[1]===4)answer[8]=1
        if(packet[1]===5)answer.set([7,6,2,1,0,0,120,240,255],16)
    }else if(packet[0]===160""").replace('event.data=new DataView(answer.buffer)',
    'event.data=new DataView(answer.buffer,0,this.short && packet[0]===85?12:63)')


def readout(page):
    page.add_init_script(script=ULTRA)
    page.goto(URL, wait_until="networkidle")
    click, get=page.click,page.locator
    click('#connect')
    expect(get('#status.online')).to_be_visible()
    click('#settings')
    click('#deviceReport')
    assert len(page.evaluate('testKeyboard.reports'))==1
    before=page.evaluate("localStorage['ks5:studio.profile.756']")
    for kind in ['sense','rgb','effect']:
        click('#read-'+kind)
        expect(get('#exportReport')).to_be_enabled()
    data=report(page)
    assert data['lastSent']=={}
    assert data['readings']['sense']['values']['44']==dict(action_point=.42,downstroke=.82,upstroke=1.02)
    assert data['readings']['rgb']['values']['44']=='#848586'
    assert data['readings']['effect']['values']['slot']==2
    assert data['readings']['effect']['values']['color']=='#78f0ff'
    assert before==page.evaluate("localStorage['ks5:studio.profile.756']")
    page.keyboard.press('Escape')
    click('#settings')
    click('#deviceReport')
    page.evaluate('testKeyboard.short=true')
    click('#read-rgb')
    expect(get('#readStatus')).to_contain_text('полный ответ')
    assert report(page)['readings']=={}
    assert all(r[:3]==[160,2,0] or r[0]==85 and r[1] in (4,5,222) or
        r[:2]==[253,7] and r[2] in (1,3,4) for r in page.evaluate('testKeyboard.reports'))
    print('A75 Ultra read-only mode, all three queries and truncated response OK')


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        errors=[]
        for test in (profiles,readout):
            page=browser.new_page(viewport=dict(width=1366,height=890))
            observe_startup(page)
            page.set_default_timeout(4800)
            page.on('pageerror',lambda e: errors.append(str(e)))
            test(page)
            assert not errors,errors
            page.close()
        browser.close()
