"""Launch a built server and check its bundled resources and request boundary."""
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
            assert b'DrunkDeer Studio' in urlopen(origin+'/',timeout=2).read()
            break
        except OSError:
            pass
    else:
        raise SystemExit('Server did not start')
    for asset in ('js/settings.js','js/builtins.js','js/help.js','js/examples.js','css/help.css','js/live.js','js/lighting.js','js/picker.js','js/spectrum.js','css/lighting.css','js/trigger.js','js/protocol.js','js/english.js','fonts/Onest.ttf','images/mark.svg','NOTICES.txt'):
        assert len(urlopen(origin+'/'+asset,timeout=3).read()) > 60
    for endpoint in ('update', 'system'):
        for site, code in [(origin, 200), ('https://example.org', 403)]:
            req = Request(origin+'/api/'+endpoint, data=b'{"action":"status"}',
                          headers={'X-Studio':'desktop-3','Origin':site})
            try:
                with urlopen(req, timeout=3) as res:
                    assert res.status == code
                    status = json.load(res)
                    if endpoint == 'update':
                        assert status['version']
                    else:
                        assert status['windows'] == (sys.platform == 'win32')
            except HTTPError as err:
                assert err.code == code
    print('Local assets and origin checks OK')
finally:
    proc.terminate()
    proc.wait(5)
