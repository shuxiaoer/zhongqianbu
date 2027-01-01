#!/bin/sh
# 打新日历 · 容器入口
# 启动时刷新一次 calendar.json，之后每 REFRESH_HOURS 小时刷新一次，
# 同时用 python -m http.server 静态服务 web/dist（不依赖 serve.py 的 /refresh）。
set -eu

PYTHON="${PYTHON:-python}"
PORT="${PORT:-8000}"
REFRESH_HOURS="${REFRESH_HOURS:-6}"
FETCH="/app/data/fetch_calendar.py"
PUBLIC_JSON="/app/web/public/calendar.json"
DIST_JSON="/app/web/dist/calendar.json"
DIST_DIR="/app/web/dist"

refresh() {
  if "$PYTHON" "$FETCH"; then
    if [ -f "$PUBLIC_JSON" ]; then
      cp "$PUBLIC_JSON" "$DIST_JSON"
      echo "[refresh] calendar.json updated"
    fi
  else
    echo "[refresh] fetch failed; serving last-known calendar.json" >&2
  fi
}

# 后台：先尽力刷新一次，之后每 REFRESH_HOURS 小时刷新（容器停止时由运行时回收）。
# 前台 http.server 立即服务已提交进镜像的 calendar.json（离线可用），数据随后在后台更新。
(
  refresh
  while true; do
    sleep "$((REFRESH_HOURS * 3600))"
    refresh
  done
) &

# 前台静态服务 web/dist（容器主进程，退出即容器停止）
exec "$PYTHON" -m http.server "$PORT" --directory "$DIST_DIR"
