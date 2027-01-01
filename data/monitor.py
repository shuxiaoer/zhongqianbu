#!/usr/bin/env python3
"""打新日历 · 数据源健康监控（7×24 巡检）

- 检查 calendar.json 新鲜度（generated_at 距今）
- 检查 akshare 接口可用性（stock_ipo_ths / bond_zh_cov）
- 结果追加写入 data/monitor.log

用法:
    python data/monitor.py            # 单次巡检
    launchd/cron 每 6 小时运行一次
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CAL = ROOT / "web" / "public" / "calendar.json"
LOG = ROOT / "data" / "monitor.log"
PY = os.environ.get("PY", sys.executable)
MAX_AGE_HOURS = 24


def check_freshness() -> str:
    if not CAL.exists():
        return "FAIL: calendar.json missing"
    d = json.loads(CAL.read_text())
    gen = d.get("generated_at", "")
    if not gen:
        return "FAIL: generated_at missing"
    dt = datetime.fromisoformat(gen)
    age = (datetime.now(timezone.utc) - dt).total_seconds() / 3600
    if age > MAX_AGE_HOURS:
        return f"WARN: calendar.json is {age:.1f}h old (>{MAX_AGE_HOURS}h)"
    return f"OK: calendar.json fresh ({age:.1f}h), {len(d.get('issues', []))} issues"


def check_sources() -> str:
    code = (
        "import akshare as ak\n"
        "df = ak.stock_ipo_ths(symbol='全部A股')\n"
        "print('stock_ipo_ths rows:', 0 if df is None else len(df))\n"
        "df2 = ak.bond_zh_cov()\n"
        "print('bond_zh_cov rows:', 0 if df2 is None else len(df2))\n"
    )
    try:
        r = subprocess.run([PY, "-c", code], capture_output=True, text=True, timeout=120)
    except subprocess.TimeoutExpired:
        return "FAIL: akshare check timed out"
    if r.returncode != 0:
        return f"FAIL: akshare error: {r.stderr.strip()[:200]}"
    return "OK: " + " | ".join(r.stdout.strip().splitlines())


def main() -> None:
    lines = [f"[{datetime.now().isoformat()}] 打新数据源监控"]
    lines.append("- freshness: " + check_freshness())
    lines.append("- sources: " + check_sources())
    out = "\n".join(lines)
    print(out)
    LOG.parent.mkdir(parents=True, exist_ok=True)
    with open(LOG, "a") as f:
        f.write(out + "\n")


if __name__ == "__main__":
    main()
