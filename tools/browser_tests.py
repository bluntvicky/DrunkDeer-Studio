"""Run UI tests on one local Python server. Studio must be closed first."""
from functools import partial
from http.server import ThreadingHTTPServer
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


def main():
    failed = []
    handler = partial(server.LocalFiles, directory=str(server.SITE))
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
