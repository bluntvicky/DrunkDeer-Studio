"""Проверка собранной Studio без подключения клавиатуры.

Закрой Studio и передай путь к программе, например
python tools/smoke.py target/release/DrunkDeer-Studio.exe
Тест сам запустит сервер, проверит файлы и доступ к нему, затем остановит его.
"""
import json
from pathlib import Path
import socket
import subprocess
import sys
import time
from urllib.request import Request, urlopen
from urllib.error import HTTPError

origin = 'http://127.0.0.1:17876'
with socket.socket() as sock:
    if sock.connect_ex(('127.0.0.1',17876)) == 0:
        raise SystemExit('Stop any other Studio process before this test')
proc = subprocess.Popen([str(Path(sys.argv[1]).resolve()),'--server-only'])
try:
    for _ in range(50):
        time.sleep(.15)
        assert proc.poll() is None
        try:
            assert b'Keyboard Studio' in urlopen(origin+'/',timeout=2).read()
            break
        except OSError:
            pass
    else:
        raise SystemExit('Server did not start')
    for asset in ('js/entry.js','js/tray.js','js/filters.js','js/dashboard.js','js/panel.js','js/workbench.js','js/devices.js','js/storage.js','js/zet.js','js/darkproject.js','js/cidoo.js','css/devices.css','js/settings.js','js/builtins.js','js/help.js','js/examples.js','css/help.css','js/live.js','js/lighting.js','js/picker.js','js/spectrum.js','css/lighting.css','js/trigger.js','js/protocol.js','js/readback.js','js/english.js','js/chinese.js','fonts/Onest.ttf','images/mark.svg','NOTICES.txt'):
        assert len(urlopen(origin+'/'+asset,timeout=3).read()) > 60
    license_text = (Path(__file__).resolve().parents[1] / "LICENSE").read_bytes()
    with urlopen(origin + '/NOTICES.txt', timeout=3) as notices:
        assert notices.read().startswith(license_text), "Bundled Studio license differs from LICENSE"
    for endpoint in ('update', 'system', 'keyboards', 'tray'):
        for site, code in [(origin, 200), ('https://example.org', 403)]:
            req = Request(origin+'/api/'+endpoint, data=b'{"action":"status"}',
                          headers={'X-Studio':'desktop-3','Origin':site})
            try:
                with urlopen(req, timeout=3) as res:
                    assert res.status == code
                    status = json.load(res)
                    if endpoint == 'update':
                        assert status['version']
                    elif endpoint == 'tray':
                        assert status['available'] is False
                    elif endpoint == 'keyboards':
                        assert isinstance(status, list)
                        assert all(len(pair) == 2 and all(isinstance(v,int) and 0<v<65536 for v in pair) for pair in status)
                    else:
                        assert status['windows'] == (sys.platform == 'win32')
            except HTTPError as err:
                assert err.code == code
    # A full set of rules can exceed the old 6 KB API limit. Server-only
    # startup must never grant native access even for a request from Studio.
    for prefix in [b'{"action":"status"}', b'{"action":"start","plan":{}}']:
        req = Request(origin+'/api/tray',data=prefix+b' '*60000,
                      headers={'X-Studio':'desktop-3','Origin':origin})
        with urlopen(req,timeout=3) as res:
            assert not json.load(res).get("started")
    # Only the opted-in, currently pinned rule may trigger a process check.
    for hold in (None, '0', '1'):
        headers = {'X-Studio': 'desktop-3', 'Origin': origin, 'X-Studio-Menu': 'zh-dark'}
        if hold is not None:
            headers['X-Studio-Hold'] = hold
        names = Path(sys.executable).name + ',studio-absent-game-135-438.exe'
        req = Request(origin+'/api/desktop', data=names.encode(), headers=headers)
        with urlopen(req, timeout=3) as res:
            match = json.load(res)
        assert set(match) == {'windows','index','running','paused'}
        if not match['windows'] or hold is None or match['index'] == int(hold):
            assert match['running'] is None
        else:
            assert match['running'] == (hold == '0')
    print('Local assets, origin checks and pinned game detection OK')
finally:
    proc.terminate()
    proc.wait(5)
