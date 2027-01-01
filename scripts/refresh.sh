#!/usr/bin/env bash
# 打新日历 · 数据刷新 + 前端重建
# 运行后 web/public/calendar.json 与 web/dist/calendar.json 均为最新。
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PY="${PY:-python3}"
"$PY" "$ROOT/data/fetch_calendar.py"
(cd "$ROOT/web" && npm run build)
echo "refreshed: $(date '+%Y-%m-%d %H:%M:%S')"
