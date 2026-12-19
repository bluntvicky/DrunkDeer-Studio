"""Локальная версия Studio для Chrome и Edge.

Из корня проекта запусти python tools/server.py (Python 3.8 или новее).
Редактор откроется в браузере. Чтобы остановить сервер, нажми Ctrl+C.
Для запуска без открытия вкладки добавь --no-browser.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import webbrowser
import sys
import json
import re
from urllib.request import Request, urlopen

VERSION = "5.0.0-beta.5"


def release_info(beta):
    url = 'https://api.github.com/repos/bluntvicky/DrunkDeer-Studio/releases?per_page=50'
    with urlopen(Request(url, headers={'User-Agent':'DrunkDeer-Studio'}), timeout=12) as result:
        releases = json.loads(result.read(3_000_001))
    def rank(version):
        stable, _, pre = version.partition('-')
        tokens = tuple((0, int(x)) if x.isdigit() else (1, x) for x in pre.split('.'))
        return tuple(map(int, stable.split('.'))), not pre, tokens
    latest = {'version': VERSION, 'current': True}
    for release in releases:
        tag = release.get('tag_name', '')
        if not re.fullmatch(r'v[0-9]+[.][0-9]+[.][0-9]+(?:-[a-zA-Z0-9.-]+)?', tag) or len(tag)>48:
            continue
        if release.get('draft') or (not beta and (release.get('prerelease') or '-' in tag)):
            continue
        files = {f['name']:f['size'] for f in release.get('assets', [])}
        if not {'DrunkDeer-Studio.exe', 'update.sig', 'update.json'} <= set(files):
            continue
        if rank(tag[1:])>rank(latest['version']):
            latest = {'version':tag[1:], 'notes':(release.get('body') or '')[:2500],
                      'size':files['DrunkDeer-Studio.exe']}
    return latest


HOST, PORT = '127.0.0.1', 17876
SITE = Path(__file__).resolve().parents[1] / 'site'
URL = f'http://{HOST}:{PORT}/'


class LocalFiles(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript', '.css': 'text/css'}

    def do_POST(self):
        if (self.path not in ('/api/desktop','/api/update','/api/keyboards','/api/tray') or
            self.headers.get('Host')!=f'{HOST}:{PORT}' or
            self.headers.get('Origin')!=URL[:-1] or
            self.headers.get('X-Studio')!='desktop-3'):
            self.send_error(403)
            return
        data = {"windows":False, "paused":False, "index":-1}
        if self.path=='/api/tray':
            data = {'available':False}
        if self.path=='/api/keyboards':
            data = []
        if self.path=='/api/update':
            try:
                length = int(self.headers.get('Content-Length',0))
                if not 0 < length < 1024:
                    self.send_error(400)
                    return
                request = json.loads(self.rfile.read(length))
                action = request.get('action')
                if action=='status':
                    data = {'version':VERSION, 'install':False, 'rollback':False}
                elif action=='check':
                    data = release_info(request.get('channel')=='beta')
                else:
                    data = {'error':'request'}
            except (OSError,ValueError,TypeError,AttributeError,KeyError):
                data = {'error':'network'}
        self.send_response(200)
        self.send_header('Content-Type','application/json')
        self.end_headers()
        self.wfile.write(json.dumps(data).encode('utf-8'))

    def send_head(self):
        if self.headers.get('Host') != f'{HOST}:{PORT}':
            self.send_error(403)
            return
        path = Path(self.translate_path(self.path)).resolve()
        if path != SITE and SITE not in path.parents:
            self.send_error(403)
            return
        return super().send_head()

    def list_directory(self, path):
        self.send_error(404)

    def end_headers(self):
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('Cache-Control', 'no-cache')
        self.send_header('Referrer-Policy', 'no-referrer')
        super().end_headers()

    def log_message(self, fmt, *args):
        pass


if __name__ == '__main__':
    if not (SITE / 'index.html').is_file():
        sys.exit('Распакуйте исходный код целиком. В папке проекта должны быть каталоги site и tools.')
    try:
        with ThreadingHTTPServer((HOST, PORT), partial(LocalFiles, directory=str(SITE))) as server:
            print(f'Keyboard Studio   {URL}\nОткройте в Chrome или Edge. Для остановки нажмите Ctrl+C.', flush=True)
            if '--no-browser' not in sys.argv:
                webbrowser.open(URL)
            server.serve_forever()
    except KeyboardInterrupt:
        print('Сервер остановлен.')
    except OSError as error:
        sys.exit(f'Не удалось запустить сервер. Проверьте, свободен ли порт {PORT}. {error}')
