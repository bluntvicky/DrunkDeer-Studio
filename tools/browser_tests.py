"""Run UI tests on one local Python server. Studio must be closed first."""
from contextlib import ExitStack
from functools import partial
from http.server import ThreadingHTTPServer
from socket import create_connection
import subprocess
import sys
from threading import Thread
from urllib.request import urlopen

import server


SCENARIOS = (
    "desktop", "painting", "sharing", "help", "memory", "tray", "boards", "diagnostics",
    "profile_tabs", "backup_restore", "drafts", "zet_idle", "zet_connect",
)


class TestServer(ThreadingHTTPServer):
    # On Windows, don't share the port with an already running Studio.
    allow_reuse_address = False
    # Python 3.12 defaults to five pending TCP connections. Allow bursts
    # from parallel imports and reloads without changing client timeouts.
    request_queue_size = 64


def check_import_burst(handler):
    # Model a paused accept loop. The editor can fetch six modules at once
    # after loading the dashboard. No other Studio or browser is contacted.
    with TestServer((server.HOST, 0), handler) as probe, ExitStack() as clients:
        for i in range(6):
            try:
                clients.enter_context(create_connection(probe.server_address, timeout=1))
            except OSError as error:
                raise RuntimeError(f"Only {i}/6 editor connections queued") from error
    print("Test server queued six simultaneous connections", flush=True)


def main():
    failed = []
    handler = partial(server.LocalFiles, directory=str(server.SITE))
    check_import_burst(handler)
    with TestServer((server.HOST, server.PORT), handler) as httpd:
        thread = Thread(target=httpd.serve_forever)
        thread.start()
        try:
            with urlopen(server.URL, timeout=5) as response:
                if response.read() != (server.SITE / "index.html").read_bytes():
                    raise SystemExit("Unexpected Studio page")
            for name in SCENARIOS:
                script = server.SITE.parent / "tests" / f"{name}.py"
                print(f"Running tests/{script.name}", flush=True)
                if subprocess.run([sys.executable, "-u", str(script)], timeout=180).returncode:
                    failed.append(script.name)
        finally:
            httpd.shutdown()
            thread.join()
    if failed:
        raise SystemExit("Failed: " + ", ".join(failed))


if __name__ == "__main__":
    main()
