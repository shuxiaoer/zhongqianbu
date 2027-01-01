#!/usr/bin/env python3
"""打新日历 · 数据后端

- 启动时运行 fetch_calendar.py 刷新 calendar.json
- 每 REFRESH_HOURS 小时自动刷新
- 服务 web/dist/（构建产物）+ calendar.json
- POST /refresh 手动触发刷新

用法:
    python data/serve.py [port]   # 默认 8080
"""
from __future__ import annotations

import http.server
import os
import shutil
import socketserver
import subprocess
import sys
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FETCH = ROOT / "data" / "fetch_calendar.py"
PUBLIC_JSON = ROOT / "web" / "public" / "calendar.json"
DIST = ROOT / "web" / "dist"
DIST_JSON = DIST / "calendar.json"
PY = os.environ.get("PY", sys.executable)
REFRESH_HOURS = 6


def refresh() -> bool:
    """Run fetch_calendar.py and copy the result into dist/."""
    ok = subprocess.run([str(PY), str(FETCH)], cwd=str(ROOT), check=False).returncode == 0
    if ok and PUBLIC_JSON.exists() and DIST.exists():
        shutil.copy(PUBLIC_JSON, DIST_JSON)
    return ok


def refresh_loop() -> None:
    while True:
        time.sleep(REFRESH_HOURS * 3600)
        refresh()


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST), **kwargs)

    def do_POST(self) -> None:
        if self.path == "/refresh":
            threading.Thread(target=refresh, daemon=True).start()
            self.send_response(202)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.end_headers()
            self.wfile.write(b"refresh started")
        else:
            self.send_response(404)
            self.end_headers()

    def log_message(self, fmt, *args):  # noqa: A003 - quiet access log
        pass


def main() -> None:
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    if not DIST.exists():
        print("web/dist missing; run `cd web && npm run build` first", file=sys.stderr)
        sys.exit(1)
    print("refreshing calendar.json ...")
    ok = refresh()
    print("refresh " + ("ok" if ok else "FAILED"))
    threading.Thread(target=refresh_loop, daemon=True).start()
    with socketserver.TCPServer(("127.0.0.1", port), Handler) as httpd:
        print(f"打新日历 serving on http://127.0.0.1:{port}  (auto-refresh every {REFRESH_HOURS}h)")
        httpd.serve_forever()


if __name__ == "__main__":
    main()
